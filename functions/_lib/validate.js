import { HttpError } from "./http.js";

const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export function text(value, max, fallback = "") {
  if (typeof value !== "string") return fallback;
  return value.trim().slice(0, max);
}

export function multiline(value, max, fallback = "") {
  if (typeof value !== "string") return fallback;
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function bool(value, fallback = false) {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true") return true;
  if (value === 0 || value === "0" || value === "false") return false;
  return fallback;
}

export function integer(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

export function phoneDigits(value) {
  return String(value ?? "").replace(/\D/g, "").slice(0, 15);
}

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(value);
}

export function hexColor(value, fallback) {
  return /^#[0-9a-f]{6}$/i.test(String(value)) ? String(value).toLowerCase() : fallback;
}

export function safeInternalOrImage(value, fallback = "") {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().slice(0, 500);
  if (!trimmed) return "";
  if (trimmed.startsWith("/images/") || trimmed.startsWith("/api/img/")) {
    if (trimmed.includes("..") || /[\s"'<>]/.test(trimmed)) return fallback;
    return trimmed;
  }
  return fallback;
}

export function safeExternalUrl(value, fallback = "") {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().slice(0, 600);
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
  } catch {
    // url inválida
  }
  return fallback;
}

export function instagramHandle(value, fallback = "") {
  if (typeof value !== "string") return fallback;
  let handle = value.trim().slice(0, 80);
  handle = handle.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "");
  handle = handle.replace(/[/?#].*$/, "").replace(/^@/, "").trim();
  if (!/^[A-Za-z0-9._]{1,40}$/.test(handle)) return fallback;
  return handle;
}

export function waNumber(value) {
  let digits = phoneDigits(value);
  if (!digits) return "";
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith("55")) {
    digits = `55${digits}`;
  }
  return digits.length >= 10 && digits.length <= 15 ? digits : "";
}

export function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isValidTime(value) {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [hours, minutes] = value.split(":").map(Number);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

export function timeToMinutes(value) {
  if (!isValidTime(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(total) {
  const normalized = ((total % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function sanitizeContent(input, fallback) {
  const data = input && typeof input === "object" ? input : {};
  const brand = data.brand && typeof data.brand === "object" ? data.brand : {};
  const hero = data.hero && typeof data.hero === "object" ? data.hero : {};
  const about = data.about && typeof data.about === "object" ? data.about : {};
  const contact = data.contact && typeof data.contact === "object" ? data.contact : {};
  const booking = data.booking && typeof data.booking === "object" ? data.booking : {};
  const sections = data.sections && typeof data.sections === "object" ? data.sections : {};
  const footer = data.footer && typeof data.footer === "object" ? data.footer : {};
  const seo = data.seo && typeof data.seo === "object" ? data.seo : {};

  const section = (key) => {
    const source = sections[key] && typeof sections[key] === "object" ? sections[key] : {};
    const base = fallback.sections[key];
    return {
      eyebrow: text(source.eyebrow, 100, base.eyebrow),
      title: text(source.title, 120, base.title),
      subtitle: multiline(source.subtitle, 400, base.subtitle),
    };
  };

  const stats = Array.isArray(about.stats) ? about.stats : fallback.about.stats;
  const badges = Array.isArray(hero.badges) ? hero.badges : fallback.hero.badges;

  return {
    brand: {
      name: text(brand.name, 40, fallback.brand.name) || fallback.brand.name,
      suffix: text(brand.suffix, 40, fallback.brand.suffix),
      tagline: text(brand.tagline, 140, fallback.brand.tagline),
      logoUrl: safeInternalOrImage(brand.logoUrl, ""),
      primaryColor: hexColor(brand.primaryColor, fallback.brand.primaryColor),
      accentColor: hexColor(brand.accentColor, fallback.brand.accentColor),
      whatsapp: phoneDigits(brand.whatsapp) || fallback.brand.whatsapp,
      instagram: instagramHandle(brand.instagram, fallback.brand.instagram),
      email: text(brand.email, 120, fallback.brand.email),
    },
    hero: {
      eyebrow: text(hero.eyebrow, 100, fallback.hero.eyebrow),
      title: text(hero.title, 90, fallback.hero.title),
      highlight: text(hero.highlight, 90, fallback.hero.highlight),
      subtitle: multiline(hero.subtitle, 500, fallback.hero.subtitle),
      imageUrl: safeInternalOrImage(hero.imageUrl, fallback.hero.imageUrl),
      ctaPrimary: text(hero.ctaPrimary, 50, fallback.hero.ctaPrimary),
      ctaSecondary: text(hero.ctaSecondary, 50, fallback.hero.ctaSecondary),
      badges: badges
        .slice(0, 4)
        .map((item) => text(item, 60, ""))
        .filter(Boolean),
    },
    about: {
      eyebrow: text(about.eyebrow, 100, fallback.about.eyebrow),
      title: text(about.title, 120, fallback.about.title),
      text: multiline(about.text, 2500, fallback.about.text),
      imageUrl: safeInternalOrImage(about.imageUrl, fallback.about.imageUrl),
      signature: text(about.signature, 100, fallback.about.signature),
      stats: stats
        .slice(0, 4)
        .map((item) => ({
          value: text(item?.value, 24, ""),
          label: text(item?.label, 50, ""),
        }))
        .filter((item) => item.value || item.label),
    },
    contact: {
      address: text(contact.address, 220, fallback.contact.address),
      mapsUrl: safeExternalUrl(contact.mapsUrl, ""),
      hoursNote: text(contact.hoursNote, 220, ""),
      whatsappMessage: multiline(contact.whatsappMessage, 600, fallback.contact.whatsappMessage),
    },
    booking: {
      eyebrow: text(booking.eyebrow, 100, fallback.booking.eyebrow),
      title: text(booking.title, 120, fallback.booking.title),
      subtitle: multiline(booking.subtitle, 600, fallback.booking.subtitle),
      notice: multiline(booking.notice, 1200, fallback.booking.notice),
    },
    sections: {
      services: section("services"),
      gallery: section("gallery"),
      testimonials: section("testimonials"),
      contact: section("contact"),
    },
    footer: {
      text: text(footer.text, 300, fallback.footer.text),
    },
    seo: {
      title: text(seo.title, 140, fallback.seo.title),
      description: text(seo.description, 320, fallback.seo.description),
    },
  };
}

export function sanitizeSchedule(input, fallback) {
  const data = input && typeof input === "object" ? input : {};
  let timezone = text(data.timezone, 60, fallback.timezone);
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
  } catch {
    timezone = fallback.timezone;
  }

  const daysInput = data.days && typeof data.days === "object" ? data.days : {};
  const days = {};
  for (const key of DAY_KEYS) {
    const source = daysInput[key] && typeof daysInput[key] === "object" ? daysInput[key] : {};
    const base = fallback.days[key];
    const open = text(source.open, 5, base.open);
    const close = text(source.close, 5, base.close);
    const openMinutes = timeToMinutes(open);
    const closeMinutes = timeToMinutes(close);
    if (openMinutes == null || closeMinutes == null || closeMinutes <= openMinutes) {
      throw new HttpError("Confira os horários de abertura e fechamento.", 400, "invalid_hours");
    }
    days[key] = {
      closed: bool(source.closed, base.closed),
      open,
      close,
    };
  }

  return {
    timezone,
    slot_interval: integer(data.slot_interval, 5, 120, fallback.slot_interval),
    buffer_min: integer(data.buffer_min, 0, 120, fallback.buffer_min),
    min_notice_hours: integer(data.min_notice_hours, 0, 168, fallback.min_notice_hours),
    max_advance_days: integer(data.max_advance_days, 1, 365, fallback.max_advance_days),
    days,
  };
}

export function sanitizeService(input, existing = {}) {
  const data = input && typeof input === "object" ? input : {};
  const name = text(data.name ?? existing.name, 100, existing.name || "");
  if (!name || name.length < 2) {
    throw new HttpError("Informe o nome do serviço.", 400, "invalid_service_name");
  }
  const duration = integer(data.duration_min ?? existing.duration_min, 10, 600, existing.duration_min || 0);
  if (!duration) {
    throw new HttpError("Informe a duração em minutos.", 400, "invalid_duration");
  }
  return {
    name,
    description: multiline(data.description ?? existing.description, 600, existing.description || ""),
    duration_min: duration,
    price_cents: integer(data.price_cents ?? existing.price_cents, 0, 10000000, existing.price_cents || 0),
    active: bool(data.active ?? existing.active, true),
    sort_order: integer(data.sort_order ?? existing.sort_order, 0, 9999, existing.sort_order || 0),
  };
}

export function sanitizeTestimonial(input, existing = {}) {
  const data = input && typeof input === "object" ? input : {};
  const name = text(data.name ?? existing.name, 80, existing.name || "");
  const message = multiline(data.text ?? existing.text, 1000, existing.text || "");
  if (!name || !message) {
    throw new HttpError("Informe o nome e o depoimento.", 400, "invalid_testimonial");
  }
  return {
    name,
    text: message,
    service: text(data.service ?? existing.service, 100, existing.service || ""),
    rating: integer(data.rating ?? existing.rating, 1, 5, existing.rating || 5),
    active: bool(data.active ?? existing.active, true),
    sort_order: integer(data.sort_order ?? existing.sort_order, 0, 9999, existing.sort_order || 0),
  };
}

export function sanitizeBlock(input) {
  const data = input && typeof input === "object" ? input : {};
  const date = text(data.date, 10, "");
  if (!isValidDate(date)) {
    throw new HttpError("Informe uma data válida para o bloqueio.", 400, "invalid_block_date");
  }
  const start = data.start_time ? text(data.start_time, 5, "") : "";
  const end = data.end_time ? text(data.end_time, 5, "") : "";
  if ((start && !isValidTime(start)) || (end && !isValidTime(end))) {
    throw new HttpError("Informe horários válidos para o bloqueio.", 400, "invalid_block_time");
  }
  if (start && end && timeToMinutes(end) <= timeToMinutes(start)) {
    throw new HttpError("O fim do bloqueio deve ser depois do início.", 400, "invalid_block_range");
  }
  return {
    date,
    start_time: start || null,
    end_time: end || null,
    reason: text(data.reason, 200, ""),
  };
}

export function sanitizeBooking(input, { requireConsent = true } = {}) {
  const data = input && typeof input === "object" ? input : {};
  const serviceId = Number(data.service_id);
  const date = text(data.date, 10, "");
  const time = text(data.time, 5, "");
  const name = text(data.client_name ?? data.name, 90, "");
  const phone = phoneDigits(data.client_phone ?? data.phone);
  const email = text(data.client_email ?? data.email, 120, "");
  const notes = multiline(data.notes, 600, "");
  const website = text(data.website, 100, "");

  if (!Number.isInteger(serviceId) || serviceId <= 0) {
    throw new HttpError("Escolha um serviço.", 400, "missing_service");
  }
  if (!isValidDate(date)) {
    throw new HttpError("Escolha uma data válida.", 400, "invalid_date");
  }
  if (!isValidTime(time)) {
    throw new HttpError("Escolha um horário válido.", 400, "invalid_time");
  }
  if (name.length < 2) {
    throw new HttpError("Informe seu nome completo.", 400, "invalid_name");
  }
  if (phone.length < 10 || phone.length > 15) {
    throw new HttpError("Informe um WhatsApp válido com DDD.", 400, "invalid_phone");
  }
  if (email && !isEmail(email)) {
    throw new HttpError("Informe um e-mail válido ou deixe em branco.", 400, "invalid_email");
  }
  if (requireConsent && data.consent !== true) {
    throw new HttpError("É preciso aceitar o uso dos dados para o agendamento.", 400, "missing_consent");
  }

  return {
    serviceId,
    date,
    time,
    name,
    phone,
    email,
    notes,
    website,
    consent: requireConsent ? Boolean(data.consent) : true,
  };
}

export function sanitizeTelegramSettings(input) {
  const data = input && typeof input === "object" ? input : {};
  const token = text(data.telegram_token, 200, "");
  const chatId = text(data.telegram_chat_id, 80, "");
  if (token && !/^\d{6,12}:[A-Za-z0-9_-]{20,}$/.test(token)) {
    throw new HttpError("O token do bot do Telegram parece inválido.", 400, "invalid_telegram_token");
  }
  if (chatId && !/^-?\d{5,20}$/.test(chatId) && !/^@[A-Za-z0-9_]{3,64}$/.test(chatId)) {
    throw new HttpError("O chat ID do Telegram parece inválido.", 400, "invalid_telegram_chat");
  }
  return { telegram_token: token, telegram_chat_id: chatId };
}
