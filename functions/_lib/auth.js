import { constantTimeEqual, hashPassword, PASSWORD_ITERATIONS, randomSalt, randomToken, sha256Hex, verifyPassword } from "./crypto.js";
import { getAdmin } from "./db.js";
import { HttpError, parseCookies } from "./http.js";

export const SESSION_COOKIE = "lash_session";
export const SESSION_SECONDS = 60 * 60 * 24 * 7;
const LOGIN_WINDOW_SECONDS = 15 * 60;
const LOGIN_MAX_ATTEMPTS = 8;

export async function createSession(env) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + SESSION_SECONDS;
  await env.DB.prepare(
    "INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)",
  )
    .bind(tokenHash, now, expiresAt)
    .run();
  return { token, tokenHash, expiresAt };
}

export async function destroySession(env, token) {
  if (!token) return;
  const tokenHash = await sha256Hex(token);
  await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
}

export function getSessionToken(request) {
  const cookies = parseCookies(request);
  return cookies[SESSION_COOKIE] || "";
}

export async function requireAdmin(request, env) {
  const token = getSessionToken(request);
  if (!token) {
    throw new HttpError("Faça login para continuar.", 401, "unauthorized");
  }
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  const session = await env.DB.prepare(
    "SELECT token_hash, expires_at FROM sessions WHERE token_hash = ? AND expires_at > ?",
  )
    .bind(tokenHash, now)
    .first();
  if (!session) {
    throw new HttpError("Sua sessão expirou. Entre novamente.", 401, "session_expired");
  }
  const admin = await getAdmin(env);
  if (!admin) {
    throw new HttpError("Painel não configurado.", 503, "not_configured");
  }
  return { username: admin.username, tokenHash, token };
}

export async function verifyAdminPassword(env, password) {
  const admin = await getAdmin(env);
  if (!admin) return false;
  return verifyPassword(password, admin.salt, admin.password_hash, admin.iterations || PASSWORD_ITERATIONS);
}

export async function updateAdminPassword(env, newPassword) {
  const salt = randomSalt();
  const hash = await hashPassword(newPassword, salt, PASSWORD_ITERATIONS);
  await env.DB.prepare(
    `UPDATE admin SET password_hash = ?, salt = ?, iterations = ?, updated_at = datetime('now') WHERE id = 1`,
  )
    .bind(hash, salt, PASSWORD_ITERATIONS)
    .run();
}

export async function changeAdminPassword(env, currentPassword, newPassword, currentTokenHash) {
  const admin = await getAdmin(env);
  if (!admin) throw new HttpError("Painel não configurado.", 503, "not_configured");
  const valid = await verifyPassword(
    currentPassword,
    admin.salt,
    admin.password_hash,
    admin.iterations || PASSWORD_ITERATIONS,
  );
  if (!valid) throw new HttpError("Senha atual incorreta.", 400, "wrong_password");
  if (typeof newPassword !== "string" || newPassword.length < 8) {
    throw new HttpError("A nova senha precisa ter pelo menos 8 caracteres.", 400, "weak_password");
  }
  if (newPassword.length > 200) {
    throw new HttpError("A nova senha é muito longa.", 400, "password_too_long");
  }
  await updateAdminPassword(env, newPassword);
  await env.DB.prepare("DELETE FROM sessions WHERE token_hash <> ?").bind(currentTokenHash).run();
}

export async function loginRateLimited(env, ip) {
  const since = Math.floor(Date.now() / 1000) - LOGIN_WINDOW_SECONDS;
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM login_attempts WHERE ip = ? AND created_at > ?",
  )
    .bind(ip, since)
    .first();
  return (row?.total || 0) >= LOGIN_MAX_ATTEMPTS;
}

export async function recordLoginFailure(env, ip) {
  await env.DB.prepare("INSERT INTO login_attempts (ip, created_at) VALUES (?, ?)")
    .bind(ip, Math.floor(Date.now() / 1000))
    .run();
}

export async function clearLoginFailures(env, ip) {
  await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();
}

export function publicAdminState(admin) {
  return {
    configured: Boolean(admin),
    username: admin?.username || "admin",
  };
}

export { constantTimeEqual };
