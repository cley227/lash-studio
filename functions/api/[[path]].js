import { ensureReady, getAdmin, getRawSetting, getSetting, setSetting } from "../_lib/db.js";
import { DEFAULT_CONTENT, DEFAULT_SCHEDULE } from "../_lib/seed.js";
import {
  clientIp,
  fail,
  HttpError,
  isSecureRequest,
  json,
  makeCookie,
  methodNotAllowed,
  notFound,
  readJson,
  requireSameOrigin,
} from "../_lib/http.js";
import {
  changeAdminPassword,
  clearLoginFailures,
  createSession,
  destroySession,
  getSessionToken,
  loginRateLimited,
  publicAdminState,
  recordLoginFailure,
  requireAdmin,
  SESSION_COOKIE,
  SESSION_SECONDS,
  verifyAdminPassword,
} from "../_lib/auth.js";
import {
  addDays,
  bookingDateLabel,
  bookingDateLong,
  findConflict,
  getAvailability,
  loadSchedule,
  studioNow,
} from "../_lib/schedule.js";
import {
  isEmail,
  isValidDate,
  phoneDigits,
  safeInternalOrImage,
  sanitizeBlock,
  sanitizeBooking,
  sanitizeContent,
  sanitizeSchedule,
  sanitizeService,
  sanitizeTelegramSettings,
  sanitizeTestimonial,
  text,
  timeToMinutes,
  waNumber,
} from "../_lib/validate.js";
import { randomBookingCode } from "../_lib/crypto.js";
import { notifyNewBooking, testTelegram } from "../_lib/telegram.js";

export async function onRequest(context) {
  const { request, env } = context;

  try {
    await ensureReady(env);
  } catch (error) {
    console.error("Falha ao iniciar o banco:", error);
    return fail(
      "O banco de dados do site ainda não foi configurado. Confira o guia de publicação.",
      503,
      "database_not_ready",
    );
  }

  try {
    const url = new URL(request.url);
    let path = url.pathname.replace(/^\/api/, "");
    if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
    return await route(context, path, url);
  } catch (error) {
    if (error instanceof HttpError) {
      return fail(error.message, error.status, error.code);
    }
    console.error("Erro na API:", error);
    return fail("Não foi possível concluir agora. Tente novamente em instantes.", 500, "server_error");
  }
}

async function route(context, path, url) {
  const { request, env } = context;
  const method = request.method;

  // ---------- Site público ----------
  if (path === "/site") {
    if (method !== "GET") return methodNotAllowed();
    return getSite(env);
  }

  if (path === "/availability") {
    if (method !== "GET") return methodNotAllowed();
    return getPublicAvailability(env, url);
  }

  if (path === "/bookings") {
    if (method !== "POST") return methodNotAllowed();
    return createPublicBooking(context);
  }

  if (path.startsWith("/img/")) {
    if (method !== "GET" && method !== "HEAD") return methodNotAllowed();
    return serveImage(context, path.slice(5));
  }

  if (path === "/health") {
    return json({ ok: true, time: new Date().toISOString() });
  }

  // ---------- Autenticação do painel ----------
  if (path === "/admin/me") {
    if (method !== "GET") return methodNotAllowed();
    return adminMe(env, request);
  }

  if (path === "/admin/login") {
    if (method !== "POST") return methodNotAllowed();
    return adminLogin(context);
  }

  if (path === "/admin/logout") {
    if (method !== "POST") return methodNotAllowed();
    return adminLogout(context);
  }

  // ---------- Daqui para baixo, tudo exige login ----------
  if (!path.startsWith("/admin/")) return notFound();

  const auth = await requireAdmin(request, env);
  requireSameOrigin(request);

  if (path === "/admin/overview") {
    if (method !== "GET") return methodNotAllowed();
    return adminOverview(env);
  }

  if (path === "/admin/bookings") {
    if (method === "GET") return adminListBookings(env, url);
    if (method === "POST") return adminCreateBooking(context);
    return methodNotAllowed();
  }

  const bookingMatch = path.match(/^\/admin\/bookings\/(\d+)$/);
  if (bookingMatch) {
    const id = Number(bookingMatch[1]);
    if (method === "PATCH") return adminUpdateBooking(context, id);
    if (method === "DELETE") return adminDeleteBooking(env, id);
    return methodNotAllowed();
  }

  if (path === "/admin/services") {
    if (method === "GET") return adminListServices(env);
    if (method === "POST") return adminCreateService(context);
    return methodNotAllowed();
  }

  const serviceMatch = path.match(/^\/admin\/services\/(\d+)$/);
  if (serviceMatch) {
    const id = Number(serviceMatch[1]);
    if (method === "PUT") return adminUpdateService(context, id);
    if (method === "DELETE") return adminDeleteService(env, id);
    return methodNotAllowed();
  }

  if (path === "/admin/gallery") {
    if (method === "GET") return adminListGallery(env);
    if (method === "POST") return adminUploadGallery(context);
    return methodNotAllowed();
  }

  const galleryMatch = path.match(/^\/admin\/gallery\/(\d+)$/);
  if (galleryMatch) {
    const id = Number(galleryMatch[1]);
    if (method === "PATCH") return adminUpdateGallery(context, id);
    if (method === "DELETE") return adminDeleteGallery(env, id);
    return methodNotAllowed();
  }

  if (path === "/admin/testimonials") {
    if (method === "GET") return adminListTestimonials(env);
    if (method === "POST") return adminCreateTestimonial(context);
    return methodNotAllowed();
  }

  const testimonialMatch = path.match(/^\/admin\/testimonials\/(\d+)$/);
  if (testimonialMatch) {
    const id = Number(testimonialMatch[1]);
    if (method === "PUT") return adminUpdateTestimonial(context, id);
    if (method === "DELETE") return adminDeleteTestimonial(env, id);
    return methodNotAllowed();
  }

  if (path === "/admin/content") {
    if (method === "GET") return adminGetContent(env);
    if (method === "PUT") return adminSaveContent(context);
    return methodNotAllowed();
  }

  if (path === "/admin/schedule") {
    if (method === "GET") return adminGetSchedule(env);
    if (method === "PUT") return adminSaveSchedule(context);
    return methodNotAllowed();
  }

  if (path === "/admin/blocks") {
    if (method === "GET") return adminListBlocks(env, url);
    if (method === "POST") return adminCreateBlock(context);
    return methodNotAllowed();
  }

  const blockMatch = path.match(/^\/admin\/blocks\/(\d+)$/);
  if (blockMatch) {
    if (method === "DELETE") return adminDeleteBlock(env, Number(blockMatch[1]));
    return methodNotAllowed();
  }

  if (path === "/admin/password") {
    if (method !== "POST") return methodNotAllowed();
    return adminChangePassword(context, auth);
  }

  if (path === "/admin/settings") {
    if (method === "GET") return adminGetSettings(env);
    if (method === "PUT") return adminSaveSettings(context);
    return methodNotAllowed();
  }

  if (path === "/admin/telegram/test") {
    if (method !== "POST") return methodNotAllowed();
    return adminTestTelegram(context);
  }

  if (path === "/admin/media") {
    if (method !== "POST") return methodNotAllowed();
    return adminUploadMedia(context);
  }

  return notFound();
}

/* =========================================================
   Site público
   ========================================================= */

async function getSite(env) {
  const [rawContent, schedule, servicesResult, galleryResult, testimonialsResult] = await Promise.all([
    getSetting(env, "content", DEFAULT_CONTENT),
    getSetting(env, "schedule", DEFAULT_SCHEDULE),
    env.DB.prepare(
      "SELECT id, name, description, duration_min, price_cents FROM services WHERE active = 1 ORDER BY sort_order ASC, id ASC",
    ).all(),
    env.DB.prepare(
      "SELECT id, image_url, thumb_url, caption FROM gallery WHERE active = 1 ORDER BY sort_order ASC, id ASC",
    ).all(),
    env.DB.prepare(
      "SELECT id, name, text, service, rating FROM testimonials WHERE active = 1 ORDER BY sort_order ASC, id ASC",
    ).all(),
  ]);

  const now = studioNow(schedule.timezone);
  const content = sanitizeContent(rawContent, DEFAULT_CONTENT);

  return json({
    content,
    schedule,
    services: servicesResult.results || [],
    gallery: galleryResult.results || [],
    testimonials: testimonialsResult.results || [],
    today: now.date,
    max_date: addDays(now.date, schedule.max_advance_days),
    timezone: schedule.timezone,
    server_time: now.iso,
  });
}

async function getPublicAvailability(env, url) {
  const serviceId = Number(url.searchParams.get("service_id"));
  const date = url.searchParams.get("date") || "";
  if (!Number.isInteger(serviceId) || serviceId <= 0) {
    throw new HttpError("Escolha um serviço.", 400, "missing_service");
  }
  if (!isValidDate(date)) {
    throw new HttpError("Escolha uma data válida.", 400, "invalid_date");
  }

  const service = await env.DB.prepare(
    "SELECT id, name, duration_min, price_cents FROM services WHERE id = ? AND active = 1",
  )
    .bind(serviceId)
    .first();
  if (!service) throw new HttpError("Serviço não encontrado.", 404, "service_not_found");

  const schedule = await loadSchedule(env);
  const availability = await getAvailability(env, service, date, schedule);
  return json({ ...availability, service });
}

async function createPublicBooking(context) {
  const { request, env } = context;
  const origin = new URL(request.url).origin;
  requireSameOrigin(request);

  const body = await readJson(request);
  if (text(body.website, 100, "")) {
    throw new HttpError("Não foi possível concluir o agendamento.", 400, "spam");
  }

  const ip = clientIp(request);
  const now = Math.floor(Date.now() / 1000);
  const attempts = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM booking_attempts WHERE ip = ? AND created_at > ?",
  )
    .bind(ip, now - 3600)
    .first();
  if ((attempts?.total || 0) >= 8) {
    throw new HttpError(
      "Muitas solicitações em pouco tempo. Aguarde alguns minutos ou fale pelo WhatsApp.",
      429,
      "rate_limited",
    );
  }
  await env.DB.prepare("INSERT INTO booking_attempts (ip, created_at) VALUES (?, ?)")
    .bind(ip, now)
    .run();

  const payload = sanitizeBooking(body, { requireConsent: true });
  const service = await env.DB.prepare(
    "SELECT id, name, duration_min, price_cents FROM services WHERE id = ? AND active = 1",
  )
    .bind(payload.serviceId)
    .first();
  if (!service) throw new HttpError("Serviço não encontrado.", 404, "service_not_found");

  const schedule = await loadSchedule(env);
  const availability = await getAvailability(env, service, payload.date, schedule);
  if (!availability.slots.includes(payload.time)) {
    throw new HttpError(
      "Esse horário acabou de ficar indisponível. Escolha outro, por favor.",
      409,
      "slot_unavailable",
    );
  }

  const { code, id } = await insertBookingRecord(env, {
    service,
    payload,
    status: "pending",
    source: "site",
  });

  const conflict = await findConflict(env, {
    date: payload.date,
    time: payload.time,
    durationMin: service.duration_min,
    excludeId: id,
    scheduleOverride: schedule,
  });
  if (conflict) {
    await env.DB.prepare("DELETE FROM bookings WHERE id = ?").bind(id).run();
    throw new HttpError(
      "Esse horário acabou de ficar indisponível. Escolha outro, por favor.",
      409,
      "slot_unavailable",
    );
  }

  const booking = await getBookingByCode(env, code);
  const content = await getSetting(env, "content", DEFAULT_CONTENT);
  const studioWhatsapp = waNumber(content.brand.whatsapp);
  const message = [
    "Olá! Acabei de solicitar um horário pelo site.",
    "",
    `Código: ${code}`,
    `Serviço: ${service.name}`,
    `Data: ${bookingDateLong(payload.date)} às ${payload.time}`,
    `Nome: ${payload.name}`,
  ].join("\n");

  const whatsappUrl = studioWhatsapp
    ? `https://wa.me/${studioWhatsapp}?text=${encodeURIComponent(message)}`
    : "";

  if (typeof context.waitUntil === "function") {
    context.waitUntil(notifyNewBooking(env, booking, origin).catch(() => {}));
  } else {
    notifyNewBooking(env, booking, origin).catch(() => {});
  }

  return json(
    {
      ok: true,
      booking: publicBookingView(booking),
      whatsapp_url: whatsappUrl,
    },
    201,
  );
}

/* =========================================================
   Imagens
   ========================================================= */

async function serveImage(context, rawKey) {
  const { request, env } = context;
  let key;
  try {
    key = decodeURIComponent(rawKey);
  } catch {
    return notFound();
  }
  if (!/^(g|m)\/[a-f0-9-]{8,80}\.(jpg|jpeg|png|webp)$/i.test(key)) return notFound();

  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) {
    try {
      const cached = await cache.match(request);
      if (cached) return cached;
    } catch {
      // cache indisponível
    }
  }

  const stored = await env.MEDIA.getWithMetadata(key, "arrayBuffer");
  if (!stored || !stored.value) return notFound();

  const contentType =
    stored.metadata?.contentType ||
    (key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg");

  const headers = {
    "content-type": contentType,
    "content-length": String(stored.value.byteLength),
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
  };

  const response = new Response(request.method === "HEAD" ? null : stored.value, { headers });
  if (cache && request.method === "GET") {
    const cacheable = new Response(stored.value, { headers });
    context.waitUntil(cache.put(request, cacheable).catch(() => {}));
  }
  return response;
}

/* =========================================================
   Autenticação
   ========================================================= */

async function adminMe(env, request) {
  const admin = await getAdmin(env);
  let authenticated = false;
  if (admin && getSessionToken(request)) {
    try {
      await requireAdmin(request, env);
      authenticated = true;
    } catch {
      authenticated = false;
    }
  }
  return json({ authenticated, ...publicAdminState(admin) });
}

async function adminLogin(context) {
  const { request, env } = context;
  requireSameOrigin(request);
  const ip = clientIp(request);

  if (await loginRateLimited(env, ip)) {
    throw new HttpError(
      "Muitas tentativas de login. Aguarde 15 minutos e tente novamente.",
      429,
      "rate_limited",
    );
  }

  const body = await readJson(request);
  const password = typeof body.password === "string" ? body.password : "";
  if (!password) throw new HttpError("Informe a senha.", 400, "missing_password");

  const admin = await getAdmin(env);
  if (!admin) {
    throw new HttpError(
      "Painel ainda não configurado. Defina a senha ADMIN_PASSWORD na Cloudflare.",
      503,
      "not_configured",
    );
  }

  const valid = await verifyAdminPassword(env, password);
  if (!valid) {
    await recordLoginFailure(env, ip);
    throw new HttpError("Senha incorreta.", 401, "wrong_password");
  }

  await clearLoginFailures(env, ip);
  const session = await createSession(env);
  const cookie = makeCookie(SESSION_COOKIE, session.token, {
    maxAge: SESSION_SECONDS,
    httpOnly: true,
    secure: isSecureRequest(request),
    sameSite: "Strict",
  });

  return json(
    { ok: true, username: admin.username },
    200,
    { "set-cookie": cookie },
  );
}

async function adminLogout(context) {
  const { request, env } = context;
  requireSameOrigin(request);
  const token = getSessionToken(request);
  await destroySession(env, token);
  const cookie = makeCookie(SESSION_COOKIE, "", {
    maxAge: 0,
    httpOnly: true,
    secure: isSecureRequest(request),
    sameSite: "Strict",
  });
  return json({ ok: true }, 200, { "set-cookie": cookie });
}

/* =========================================================
   Painel — visão geral e agendamentos
   ========================================================= */

async function adminOverview(env) {
  const [schedule, content] = await Promise.all([
    loadSchedule(env),
    getSetting(env, "content", DEFAULT_CONTENT),
  ]);
  const today = studioNow(schedule.timezone).date;
  const month = today.slice(0, 7);

  const results = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS total FROM bookings WHERE status = 'pending'"),
    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM bookings WHERE date = ? AND status IN ('pending','confirmed')",
    ).bind(today),
    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM bookings WHERE substr(date, 1, 7) = ? AND status <> 'cancelled'",
    ).bind(month),
    env.DB.prepare("SELECT COUNT(*) AS total FROM services WHERE active = 1"),
    env.DB.prepare("SELECT COUNT(*) AS total FROM gallery WHERE active = 1"),
    env.DB.prepare(
      `SELECT * FROM bookings WHERE date >= ? AND status IN ('pending','confirmed')
       ORDER BY date ASC, time ASC LIMIT 8`,
    ).bind(today),
    env.DB.prepare(
      "SELECT * FROM bookings WHERE status = 'pending' ORDER BY created_at DESC LIMIT 8",
    ),
  ]);

  const total = (index) => results[index]?.results?.[0]?.total || 0;

  return json({
    today,
    month,
    counts: {
      pending: total(0),
      today: total(1),
      month: total(2),
      services: total(3),
      gallery: total(4),
    },
    upcoming: results[5]?.results || [],
    recent_pending: results[6]?.results || [],
    brand: content.brand,
  });
}

async function adminListBookings(env, url) {
  const status = url.searchParams.get("status") || "all";
  const from = url.searchParams.get("from") || "";
  const to = url.searchParams.get("to") || "";
  const q = text(url.searchParams.get("q") || "", 80, "");
  const sort = url.searchParams.get("sort") === "desc" ? "desc" : "asc";
  const limit = Math.min(300, Math.max(1, Number(url.searchParams.get("limit")) || 200));

  const conditions = [];
  const params = [];
  if (["pending", "confirmed", "completed", "cancelled"].includes(status)) {
    conditions.push("status = ?");
    params.push(status);
  }
  if (isValidDate(from)) {
    conditions.push("date >= ?");
    params.push(from);
  }
  if (isValidDate(to)) {
    conditions.push("date <= ?");
    params.push(to);
  }
  if (q) {
    const like = `%${q}%`;
    conditions.push("(client_name LIKE ? OR client_phone LIKE ? OR code LIKE ? OR service_name LIKE ?)");
    params.push(like, like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const order = sort === "desc" ? "date DESC, time DESC" : "date ASC, time ASC";
  const result = await env.DB.prepare(
    `SELECT * FROM bookings ${where} ORDER BY ${order} LIMIT ?`,
  )
    .bind(...params, limit)
    .all();

  return json({ bookings: result.results || [] });
}

async function adminCreateBooking(context) {
  const { request, env } = context;
  const body = await readJson(request);
  const payload = sanitizeBooking(body, { requireConsent: false });
  const force = body.force === true;

  const service = await env.DB.prepare(
    "SELECT id, name, duration_min, price_cents, active FROM services WHERE id = ?",
  )
    .bind(payload.serviceId)
    .first();
  if (!service) throw new HttpError("Serviço não encontrado.", 404, "service_not_found");

  const schedule = await loadSchedule(env);
  const now = studioNow(schedule.timezone);

  if (!force) {
    if (!service.active) throw new HttpError("Esse serviço está desativado.", 400, "inactive_service");
    const availability = await getAvailability(env, service, payload.date, schedule);
    if (!availability.slots.includes(payload.time)) {
      throw new HttpError(
        "Esse horário não está disponível. Escolha outro ou marque a opção de encaixe.",
        409,
        "slot_unavailable",
      );
    }
  } else {
    if (payload.date < now.date) {
      throw new HttpError("Não é possível agendar no passado.", 400, "date_in_past");
    }
    const conflict = await findConflict(env, {
      date: payload.date,
      time: payload.time,
      durationMin: service.duration_min,
      scheduleOverride: schedule,
    });
    if (conflict) {
      throw new HttpError(
        `Já existe um agendamento nesse intervalo (${conflict.code}, ${conflict.client_name}).`,
        409,
        "booking_conflict",
      );
    }
  }

  const status = body.status === "pending" ? "pending" : "confirmed";
  const { code } = await insertBookingRecord(env, {
    service,
    payload,
    status,
    source: "admin",
  });
  const booking = await getBookingByCode(env, code);
  return json({ ok: true, booking }, 201);
}

async function adminUpdateBooking(context, id) {
  const { request, env } = context;
  const body = await readJson(request);
  const status = text(body.status, 20, "");
  if (!["pending", "confirmed", "completed", "cancelled"].includes(status)) {
    throw new HttpError("Status inválido.", 400, "invalid_status");
  }

  const booking = await env.DB.prepare("SELECT * FROM bookings WHERE id = ?").bind(id).first();
  if (!booking) throw new HttpError("Agendamento não encontrado.", 404, "not_found");

  if (status === "confirmed" || status === "pending") {
    const schedule = await loadSchedule(env);
    const conflict = await findConflict(env, {
      date: booking.date,
      time: booking.time,
      durationMin: booking.duration_min,
      excludeId: id,
      scheduleOverride: schedule,
    });
    if (conflict) {
      throw new HttpError(
        `Esse horário conflita com o agendamento ${conflict.code} (${conflict.client_name}).`,
        409,
        "booking_conflict",
      );
    }
  }

  await env.DB.prepare(
    "UPDATE bookings SET status = ?, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(status, id)
    .run();

  const updated = await env.DB.prepare("SELECT * FROM bookings WHERE id = ?").bind(id).first();
  return json({ ok: true, booking: updated });
}

async function adminDeleteBooking(env, id) {
  const existing = await env.DB.prepare("SELECT id FROM bookings WHERE id = ?").bind(id).first();
  if (!existing) throw new HttpError("Agendamento não encontrado.", 404, "not_found");
  await env.DB.prepare("DELETE FROM bookings WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

/* =========================================================
   Serviços
   ========================================================= */

async function adminListServices(env) {
  const result = await env.DB.prepare(
    "SELECT * FROM services ORDER BY sort_order ASC, id ASC",
  ).all();
  return json({ services: result.results || [] });
}

async function adminCreateService(context) {
  const { request, env } = context;
  const body = await readJson(request);
  const data = sanitizeService(body, {});
  if (!body.sort_order) {
    const max = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), 0) AS value FROM services").first();
    data.sort_order = (max?.value || 0) + 1;
  }
  const result = await env.DB.prepare(
    `INSERT INTO services (name, description, duration_min, price_cents, active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      data.name,
      data.description,
      data.duration_min,
      data.price_cents,
      data.active ? 1 : 0,
      data.sort_order,
    )
    .run();
  const service = await env.DB.prepare("SELECT * FROM services WHERE id = ?")
    .bind(result.meta.last_row_id)
    .first();
  return json({ ok: true, service }, 201);
}

async function adminUpdateService(context, id) {
  const { request, env } = context;
  const existing = await env.DB.prepare("SELECT * FROM services WHERE id = ?").bind(id).first();
  if (!existing) throw new HttpError("Serviço não encontrado.", 404, "not_found");
  const body = await readJson(request);
  const data = sanitizeService(body, existing);
  await env.DB.prepare(
    `UPDATE services SET name = ?, description = ?, duration_min = ?, price_cents = ?,
     active = ?, sort_order = ? WHERE id = ?`,
  )
    .bind(
      data.name,
      data.description,
      data.duration_min,
      data.price_cents,
      data.active ? 1 : 0,
      data.sort_order,
      id,
    )
    .run();
  const service = await env.DB.prepare("SELECT * FROM services WHERE id = ?").bind(id).first();
  return json({ ok: true, service });
}

async function adminDeleteService(env, id) {
  const existing = await env.DB.prepare("SELECT id FROM services WHERE id = ?").bind(id).first();
  if (!existing) throw new HttpError("Serviço não encontrado.", 404, "not_found");
  await env.DB.prepare("DELETE FROM services WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

/* =========================================================
   Galeria
   ========================================================= */

async function adminListGallery(env) {
  const result = await env.DB.prepare(
    "SELECT * FROM gallery ORDER BY sort_order ASC, id ASC",
  ).all();
  return json({ gallery: result.results || [] });
}

async function adminUploadGallery(context) {
  const { request, env } = context;
  requireSameOrigin(request);
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) {
    throw new HttpError("Envie a foto como arquivo.", 415, "invalid_content_type");
  }

  const form = await request.formData();
  const image = form.get("image");
  const thumb = form.get("thumb");
  if (!isFileLike(image)) throw new HttpError("Selecione uma foto.", 400, "missing_image");

  const main = await storeUploadedImage(env, image, "g", 8 * 1024 * 1024);
  let thumbData = main;
  if (isFileLike(thumb) && thumb.size > 0) {
    thumbData = await storeUploadedImage(env, thumb, "g", 3 * 1024 * 1024);
  }

  const caption = text(form.get("caption"), 200, "");
  const max = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), 0) AS value FROM gallery").first();
  const sortOrder = (max?.value || 0) + 1;

  const result = await env.DB.prepare(
    `INSERT INTO gallery (image_url, thumb_url, caption, active, sort_order)
     VALUES (?, ?, ?, 1, ?)`,
  )
    .bind(main.url, thumbData.url, caption, sortOrder)
    .run();

  const item = await env.DB.prepare("SELECT * FROM gallery WHERE id = ?")
    .bind(result.meta.last_row_id)
    .first();
  return json({ ok: true, item }, 201);
}

async function adminUpdateGallery(context, id) {
  const { request, env } = context;
  const existing = await env.DB.prepare("SELECT * FROM gallery WHERE id = ?").bind(id).first();
  if (!existing) throw new HttpError("Foto não encontrada.", 404, "not_found");
  const body = await readJson(request);
  const caption = body.caption === undefined ? existing.caption : text(body.caption, 200, "");
  const active = body.active === undefined ? existing.active : body.active ? 1 : 0;
  const sortOrder =
    body.sort_order === undefined ? existing.sort_order : Math.max(0, Math.min(9999, Number(body.sort_order) || 0));
  await env.DB.prepare(
    "UPDATE gallery SET caption = ?, active = ?, sort_order = ? WHERE id = ?",
  )
    .bind(caption, active, sortOrder, id)
    .run();
  const item = await env.DB.prepare("SELECT * FROM gallery WHERE id = ?").bind(id).first();
  return json({ ok: true, item });
}

async function adminDeleteGallery(env, id) {
  const existing = await env.DB.prepare("SELECT * FROM gallery WHERE id = ?").bind(id).first();
  if (!existing) throw new HttpError("Foto não encontrada.", 404, "not_found");
  await env.DB.prepare("DELETE FROM gallery WHERE id = ?").bind(id).run();
  for (const url of [existing.image_url, existing.thumb_url]) {
    const key = mediaKeyFromUrl(url);
    if (key) env.MEDIA.delete(key).catch(() => {});
  }
  return json({ ok: true });
}

/* =========================================================
   Depoimentos
   ========================================================= */

async function adminListTestimonials(env) {
  const result = await env.DB.prepare(
    "SELECT * FROM testimonials ORDER BY sort_order ASC, id ASC",
  ).all();
  return json({ testimonials: result.results || [] });
}

async function adminCreateTestimonial(context) {
  const { request, env } = context;
  const body = await readJson(request);
  const data = sanitizeTestimonial(body, {});
  if (!body.sort_order) {
    const max = await env.DB.prepare(
      "SELECT COALESCE(MAX(sort_order), 0) AS value FROM testimonials",
    ).first();
    data.sort_order = (max?.value || 0) + 1;
  }
  const result = await env.DB.prepare(
    `INSERT INTO testimonials (name, text, service, rating, active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(data.name, data.text, data.service, data.rating, data.active ? 1 : 0, data.sort_order)
    .run();
  const item = await env.DB.prepare("SELECT * FROM testimonials WHERE id = ?")
    .bind(result.meta.last_row_id)
    .first();
  return json({ ok: true, testimonial: item }, 201);
}

async function adminUpdateTestimonial(context, id) {
  const { request, env } = context;
  const existing = await env.DB.prepare("SELECT * FROM testimonials WHERE id = ?").bind(id).first();
  if (!existing) throw new HttpError("Depoimento não encontrado.", 404, "not_found");
  const body = await readJson(request);
  const data = sanitizeTestimonial(body, existing);
  await env.DB.prepare(
    `UPDATE testimonials SET name = ?, text = ?, service = ?, rating = ?, active = ?, sort_order = ?
     WHERE id = ?`,
  )
    .bind(data.name, data.text, data.service, data.rating, data.active ? 1 : 0, data.sort_order, id)
    .run();
  const item = await env.DB.prepare("SELECT * FROM testimonials WHERE id = ?").bind(id).first();
  return json({ ok: true, testimonial: item });
}

async function adminDeleteTestimonial(env, id) {
  const existing = await env.DB.prepare("SELECT id FROM testimonials WHERE id = ?").bind(id).first();
  if (!existing) throw new HttpError("Depoimento não encontrado.", 404, "not_found");
  await env.DB.prepare("DELETE FROM testimonials WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

/* =========================================================
   Conteúdo, horários e bloqueios
   ========================================================= */

async function adminGetContent(env) {
  const raw = await getSetting(env, "content", DEFAULT_CONTENT);
  const content = sanitizeContent(raw, DEFAULT_CONTENT);
  return json({ content });
}

async function adminSaveContent(context) {
  const { request, env } = context;
  const body = await readJson(request);
  const rawCurrent = await getSetting(env, "content", DEFAULT_CONTENT);
  const current = sanitizeContent(rawCurrent, DEFAULT_CONTENT);
  const content = sanitizeContent(body.content ?? body, current);
  await setSetting(env, "content", content);
  return json({ ok: true, content });
}

async function adminGetSchedule(env) {
  const schedule = await loadSchedule(env);
  return json({ schedule });
}

async function adminSaveSchedule(context) {
  const { request, env } = context;
  const body = await readJson(request);
  const current = await loadSchedule(env);
  const schedule = sanitizeSchedule(body.schedule ?? body, current);
  await setSetting(env, "schedule", schedule);
  return json({ ok: true, schedule });
}

async function adminListBlocks(env, url) {
  const from = url.searchParams.get("from") || "";
  const to = url.searchParams.get("to") || "";
  const conditions = [];
  const params = [];
  if (isValidDate(from)) {
    conditions.push("date >= ?");
    params.push(from);
  }
  if (isValidDate(to)) {
    conditions.push("date <= ?");
    params.push(to);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await env.DB.prepare(
    `SELECT * FROM blocked_slots ${where} ORDER BY date ASC, start_time ASC`,
  )
    .bind(...params)
    .all();
  return json({ blocks: result.results || [] });
}

async function adminCreateBlock(context) {
  const { request, env } = context;
  const body = await readJson(request);
  const data = sanitizeBlock(body);
  const result = await env.DB.prepare(
    "INSERT INTO blocked_slots (date, start_time, end_time, reason) VALUES (?, ?, ?, ?)",
  )
    .bind(data.date, data.start_time, data.end_time, data.reason)
    .run();
  const block = await env.DB.prepare("SELECT * FROM blocked_slots WHERE id = ?")
    .bind(result.meta.last_row_id)
    .first();
  return json({ ok: true, block }, 201);
}

async function adminDeleteBlock(env, id) {
  const existing = await env.DB.prepare("SELECT id FROM blocked_slots WHERE id = ?").bind(id).first();
  if (!existing) throw new HttpError("Bloqueio não encontrado.", 404, "not_found");
  await env.DB.prepare("DELETE FROM blocked_slots WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

/* =========================================================
   Senha, configurações e mídia
   ========================================================= */

async function adminChangePassword(context, auth) {
  const { request, env } = context;
  const body = await readJson(request);
  const currentPassword = typeof body.current_password === "string" ? body.current_password : "";
  const newPassword = typeof body.new_password === "string" ? body.new_password : "";
  if (!currentPassword) throw new HttpError("Informe a senha atual.", 400, "missing_password");
  await changeAdminPassword(env, currentPassword, newPassword, auth.tokenHash);
  return json({ ok: true });
}

async function adminGetSettings(env) {
  const [token, chatId] = await Promise.all([
    getRawSetting(env, "telegram_token", ""),
    getRawSetting(env, "telegram_chat_id", ""),
  ]);
  return json({ settings: { telegram_token: token, telegram_chat_id: chatId } });
}

async function adminSaveSettings(context) {
  const { request, env } = context;
  const body = await readJson(request);
  const data = sanitizeTelegramSettings(body.settings ?? body);
  await Promise.all([
    setSetting(env, "telegram_token", data.telegram_token),
    setSetting(env, "telegram_chat_id", data.telegram_chat_id),
  ]);
  return json({ ok: true, settings: data });
}

async function adminTestTelegram(context) {
  const { request, env } = context;
  const body = await readJson(request);
  let token = text(body.telegram_token, 200, "");
  let chatId = text(body.telegram_chat_id, 80, "");
  if (!token || !chatId) {
    const [savedToken, savedChatId] = await Promise.all([
      getRawSetting(env, "telegram_token", ""),
      getRawSetting(env, "telegram_chat_id", ""),
    ]);
    token = token || savedToken;
    chatId = chatId || savedChatId;
  }
  if (!token || !chatId) {
    throw new HttpError("Preencha o token e o chat ID antes de testar.", 400, "missing_settings");
  }
  const result = await testTelegram(token, chatId);
  if (!result.ok) {
    throw new HttpError(
      `Não foi possível enviar: ${result.error || "verifique os dados"}`,
      400,
      "telegram_error",
    );
  }
  return json({ ok: true });
}

async function adminUploadMedia(context) {
  const { request, env } = context;
  requireSameOrigin(request);
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) {
    throw new HttpError("Envie a imagem como arquivo.", 415, "invalid_content_type");
  }
  const form = await request.formData();
  const file = form.get("file");
  if (!isFileLike(file)) throw new HttpError("Selecione uma imagem.", 400, "missing_file");
  const stored = await storeUploadedImage(env, file, "m", 10 * 1024 * 1024);
  return json({ ok: true, ...stored }, 201);
}

/* =========================================================
   Auxiliares
   ========================================================= */

async function insertBookingRecord(env, { service, payload, status, source }) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = randomBookingCode();
    try {
      const result = await env.DB.prepare(
        `INSERT INTO bookings
          (code, service_id, service_name, duration_min, price_cents, date, time,
           client_name, client_phone, client_email, notes, status, consent, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          code,
          service.id,
          service.name,
          service.duration_min,
          service.price_cents,
          payload.date,
          payload.time,
          payload.name,
          payload.phone,
          payload.email,
          payload.notes,
          status,
          payload.consent ? 1 : 0,
          source,
        )
        .run();
      return { id: result.meta.last_row_id, code };
    } catch (error) {
      const message = String(error?.message || error);
      if (message.includes("bookings.code") || message.includes("UNIQUE constraint failed: bookings.code")) {
        continue;
      }
      if (message.includes("UNIQUE constraint failed: bookings.date, bookings.time")) {
        throw new HttpError(
          "Esse horário já foi reservado. Escolha outro, por favor.",
          409,
          "slot_unavailable",
        );
      }
      throw error;
    }
  }
  throw new HttpError("Não foi possível gerar o código do agendamento.", 500, "code_error");
}

async function getBookingByCode(env, code) {
  return env.DB.prepare("SELECT * FROM bookings WHERE code = ?").bind(code).first();
}

function publicBookingView(booking) {
  return {
    id: booking.id,
    code: booking.code,
    service_name: booking.service_name,
    duration_min: booking.duration_min,
    price_cents: booking.price_cents,
    date: booking.date,
    time: booking.time,
    client_name: booking.client_name,
    client_phone: booking.client_phone,
    status: booking.status,
  };
}

function isFileLike(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.arrayBuffer === "function" &&
    typeof value.size === "number" &&
    value.size > 0
  );
}

const IMAGE_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

async function storeUploadedImage(env, file, prefix, maxBytes) {
  if (file.size > maxBytes) {
    throw new HttpError(
      `A imagem é muito grande. O limite é ${Math.round(maxBytes / 1024 / 1024)} MB.`,
      413,
      "file_too_large",
    );
  }
  const type = String(file.type || "").toLowerCase();
  const ext = IMAGE_EXTENSIONS[type];
  if (!ext) {
    throw new HttpError("Use uma imagem JPG, PNG ou WebP.", 400, "invalid_image_type");
  }
  const key = `${prefix}/${crypto.randomUUID()}.${ext}`;
  const buffer = await file.arrayBuffer();
  if (!buffer.byteLength) throw new HttpError("A imagem está vazia.", 400, "empty_file");
  await env.MEDIA.put(key, buffer, { metadata: { contentType: type } });
  return {
    key,
    url: `/api/img/${key}`,
    contentType: type,
    size: buffer.byteLength,
  };
}

function mediaKeyFromUrl(url) {
  if (typeof url !== "string") return null;
  const prefix = "/api/img/";
  if (!url.startsWith(prefix)) return null;
  const key = url.slice(prefix.length);
  return /^(g|m)\/[a-f0-9-]{8,80}\.(jpg|jpeg|png|webp)$/i.test(key) ? key : null;
}
