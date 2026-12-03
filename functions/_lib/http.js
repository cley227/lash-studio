const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
};

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...SECURITY_HEADERS,
      ...headers,
    },
  });
}

export function fail(message, status = 400, code = "", extra = {}) {
  return json({ error: message, code, ...extra }, status);
}

export async function readJson(request) {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new HttpError("Envie os dados em JSON.", 415, "invalid_content_type");
  }
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("not an object");
    }
    return body;
  } catch {
    throw new HttpError("Dados inválidos.", 400, "invalid_json");
  }
}

export class HttpError extends Error {
  constructor(message, status = 400, code = "") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function parseCookies(request) {
  const header = request.headers.get("cookie") || "";
  const cookies = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) cookies[name] = decodeURIComponent(value);
  }
  return cookies;
}

export function makeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/"];
  if (options.maxAge != null) parts.push(`Max-Age=${options.maxAge}`);
  if (options.httpOnly) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  parts.push(`SameSite=${options.sameSite || "Strict"}`);
  return parts.join("; ");
}

export function isSecureRequest(request) {
  const url = new URL(request.url);
  return url.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
}

export function clientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

export function requireSameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  let requestOrigin;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    return;
  }
  if (origin !== requestOrigin) {
    throw new HttpError("Origem não permitida.", 403, "bad_origin");
  }
}

export function methodNotAllowed() {
  return fail("Método não permitido.", 405, "method_not_allowed");
}

export function notFound() {
  return fail("Rota não encontrada.", 404, "not_found");
}

export function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

export function isoNow() {
  return new Date().toISOString();
}
