import { getSetting } from "./db.js";
import { DEFAULT_SCHEDULE } from "./seed.js";
import { HttpError } from "./http.js";
import { isValidDate, isValidTime, minutesToTime, timeToMinutes } from "./validate.js";

const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_LABELS = {
  mon: "Segunda",
  tue: "Terça",
  wed: "Quarta",
  thu: "Quinta",
  fri: "Sexta",
  sat: "Sábado",
  sun: "Domingo",
};
const WEEKDAY_BY_NUMBER = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export async function loadSchedule(env) {
  return getSetting(env, "schedule", DEFAULT_SCHEDULE);
}

export function studioNow(timeZone) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = {};
  for (const part of formatter.formatToParts(new Date())) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    date,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    iso: new Date().toISOString(),
  };
}

export function weekdayKey(date) {
  if (!isValidDate(date)) return null;
  const value = new Date(`${date}T12:00:00Z`).getUTCDay();
  return WEEKDAY_BY_NUMBER[value];
}

export function addDays(date, amount) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

export function formatSchedule(schedule = DEFAULT_SCHEDULE) {
  return DAY_KEYS.map((key) => {
    const day = schedule.days[key];
    return {
      key,
      label: DAY_LABELS[key],
      closed: Boolean(day.closed),
      open: day.open,
      close: day.close,
      text: day.closed ? "Fechado" : `${day.open} – ${day.close}`,
    };
  });
}

export async function getAvailability(env, service, date, scheduleOverride = null) {
  if (!isValidDate(date)) {
    throw new HttpError("Data inválida.", 400, "invalid_date");
  }
  if (!service || !service.duration_min) {
    throw new HttpError("Serviço inválido.", 400, "invalid_service");
  }

  const schedule = scheduleOverride || (await loadSchedule(env));
  const now = studioNow(schedule.timezone);
  const dayKey = weekdayKey(date);
  const day = schedule.days[dayKey];
  const maxDate = addDays(now.date, schedule.max_advance_days);

  const base = {
    date,
    weekday: dayKey,
    open: day.open,
    close: day.close,
    closed: Boolean(day.closed),
    slots: [],
    reason: "",
  };

  if (date < now.date) return { ...base, reason: "past" };
  if (date > maxDate) return { ...base, reason: "max_advance" };
  if (day.closed) return { ...base, reason: "closed" };

  const [bookingsResult, blocksResult] = await Promise.all([
    env.DB.prepare(
      "SELECT time, duration_min FROM bookings WHERE date = ? AND status IN ('pending','confirmed')",
    )
      .bind(date)
      .all(),
    env.DB.prepare(
      "SELECT start_time, end_time FROM blocked_slots WHERE date = ?",
    )
      .bind(date)
      .all(),
  ]);

  const bookings = (bookingsResult.results || [])
    .map((row) => {
      const start = timeToMinutes(row.time);
      return start == null
        ? null
        : { start, end: start + Number(row.duration_min) + Number(schedule.buffer_min || 0) };
    })
    .filter(Boolean);

  const blocks = (blocksResult.results || []).map((row) => {
    const start = row.start_time ? timeToMinutes(row.start_time) : 0;
    const end = row.end_time ? timeToMinutes(row.end_time) : 24 * 60;
    return { start, end };
  });

  const open = timeToMinutes(day.open);
  const close = timeToMinutes(day.close);
  const duration = Number(service.duration_min);
  const interval = Math.max(5, Number(schedule.slot_interval) || 30);
  const noticeCutoff =
    date === now.date ? now.minutes + Math.max(0, Number(schedule.min_notice_hours) || 0) * 60 : null;

  const slots = [];
  for (let start = open; start + duration <= close; start += interval) {
    if (noticeCutoff != null && start < noticeCutoff) continue;
    const end = start + duration;
    if (bookings.some((booking) => start < booking.end && end > booking.start)) continue;
    if (blocks.some((block) => start < block.end && end > block.start)) continue;
    slots.push(minutesToTime(start));
  }

  return {
    ...base,
    slots,
    reason: slots.length ? "" : bookings.length || blocks.length ? "unavailable" : "no_slots",
  };
}

export async function findConflict(env, { date, time, durationMin, excludeId = null, scheduleOverride = null }) {
  const schedule = scheduleOverride || (await loadSchedule(env));
  const start = timeToMinutes(time);
  if (start == null) return null;
  const end = start + Number(durationMin) + Number(schedule.buffer_min || 0);
  const rows = await env.DB.prepare(
    `SELECT id, code, time, duration_min, client_name, status
     FROM bookings
     WHERE date = ? AND status IN ('pending','confirmed') ${excludeId ? "AND id <> ?" : ""}
     ORDER BY time ASC`,
  )
    .bind(...(excludeId ? [date, excludeId] : [date]))
    .all();

  for (const row of rows.results || []) {
    const otherStart = timeToMinutes(row.time);
    if (otherStart == null) continue;
    const otherEnd = otherStart + Number(row.duration_min) + Number(schedule.buffer_min || 0);
    if (start < otherEnd && end > otherStart) return row;
  }
  return null;
}

export function bookingDateLabel(date) {
  if (!isValidDate(date)) return date;
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

export function bookingDateLong(date) {
  if (!isValidDate(date)) return date;
  const value = new Date(`${date}T12:00:00Z`);
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    timeZone: "UTC",
  }).format(value);
}

export function isTimeWithinSchedule(schedule, date, time) {
  const dayKey = weekdayKey(date);
  const day = schedule.days[dayKey];
  if (!day || day.closed) return false;
  const minutes = timeToMinutes(time);
  return (
    minutes != null &&
    minutes >= timeToMinutes(day.open) &&
    minutes < timeToMinutes(day.close)
  );
}

export { DAY_KEYS, DAY_LABELS, isValidTime };
