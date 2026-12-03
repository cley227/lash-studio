import { DEFAULT_CONTENT, DEFAULT_SCHEDULE, SEED_GALLERY, SEED_SERVICES, SEED_TESTIMONIALS } from "./seed.js";
import { hashPassword, PASSWORD_ITERATIONS, randomSalt } from "./crypto.js";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  username TEXT NOT NULL DEFAULT 'admin',
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  iterations INTEGER NOT NULL DEFAULT 100000,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_attempts ON login_attempts(ip, created_at);

CREATE TABLE IF NOT EXISTS booking_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_booking_attempts ON booking_attempts(ip, created_at);

CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_min INTEGER NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS gallery (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  image_url TEXT NOT NULL,
  thumb_url TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS testimonials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  service TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL DEFAULT 5,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  service_id INTEGER,
  service_name TEXT NOT NULL,
  duration_min INTEGER NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  client_name TEXT NOT NULL,
  client_phone TEXT NOT NULL,
  client_email TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','completed','cancelled')),
  consent INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'site',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(date, time);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_code ON bookings(code);
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_active_slot
  ON bookings(date, time) WHERE status IN ('pending','confirmed');

CREATE TABLE IF NOT EXISTS blocked_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_blocks_date ON blocked_slots(date);
`;

let initPromise = null;

export async function ensureReady(env) {
  if (!initPromise) {
    initPromise = initialize(env).catch((error) => {
      initPromise = null;
      throw error;
    });
  }
  return initPromise;
}

async function initialize(env) {
  if (!env.DB) {
    throw new Error("Binding DB não configurado.");
  }

  // O D1 exec() do ambiente local separa por linhas; usamos batch com
  // comandos individuais para funcionar igual no local e na Cloudflare.
  const schemaStatements = SCHEMA.split(/;\s*\n/)
    .map((statement) => statement.trim())
    .filter(Boolean)
    .map((statement) => `${statement};`);
  await env.DB.batch(schemaStatements.map((statement) => env.DB.prepare(statement)));
  await seedContent(env);
  await seedAdmin(env);

  // Limpeza leve de registros antigos (não bloqueia se falhar).
  const cutoff = Math.floor(Date.now() / 1000) - 60 * 60 * 24 * 30;
  try {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(Math.floor(Date.now() / 1000)),
      env.DB.prepare("DELETE FROM login_attempts WHERE created_at < ?").bind(cutoff),
      env.DB.prepare("DELETE FROM booking_attempts WHERE created_at < ?").bind(cutoff),
    ]);
  } catch {
    // melhor seguir com o site do que falhar por causa da limpeza
  }
}

async function seedContent(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'content'").first();
  if (row) return;

  const nowStatements = [
    env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)").bind(
      "content",
      JSON.stringify(DEFAULT_CONTENT),
    ),
    env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)").bind(
      "schedule",
      JSON.stringify(DEFAULT_SCHEDULE),
    ),
    env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)").bind("telegram_token", ""),
    env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)").bind("telegram_chat_id", ""),
  ];

  for (const service of SEED_SERVICES) {
    nowStatements.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO services (id, name, description, duration_min, price_cents, active, sort_order)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
      ).bind(
        service.id,
        service.name,
        service.description,
        service.duration_min,
        service.price_cents,
        service.sort_order,
      ),
    );
  }

  for (const item of SEED_GALLERY) {
    nowStatements.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO gallery (id, image_url, thumb_url, caption, active, sort_order)
         VALUES (?, ?, ?, ?, 1, ?)`,
      ).bind(item.id, item.image, item.image, item.caption, item.id),
    );
  }

  for (const item of SEED_TESTIMONIALS) {
    nowStatements.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO testimonials (id, name, text, service, rating, active, sort_order)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
      ).bind(item.id, item.name, item.text, item.service, item.rating, item.sort_order),
    );
  }

  await env.DB.batch(nowStatements);
}

async function seedAdmin(env) {
  const existing = await env.DB.prepare("SELECT id FROM admin WHERE id = 1").first();
  if (existing) return;

  const password = env.ADMIN_PASSWORD;
  if (!password) {
    // Sem senha configurada, o painel mostra instruções de configuração.
    return;
  }

  const salt = randomSalt();
  const hash = await hashPassword(password, salt, PASSWORD_ITERATIONS);
  await env.DB.prepare(
    `INSERT OR IGNORE INTO admin (id, username, password_hash, salt, iterations)
     VALUES (1, 'admin', ?, ?, ?)`,
  )
    .bind(hash, salt, PASSWORD_ITERATIONS)
    .run();
}

export async function getSetting(env, key, fallback) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first();
  if (!row) return clone(fallback);
  try {
    return JSON.parse(row.value);
  } catch {
    return clone(fallback);
  }
}

export async function getRawSetting(env, key, fallback = "") {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first();
  return row ? row.value : fallback;
}

export async function setSetting(env, key, value) {
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
  )
    .bind(key, serialized)
    .run();
}

export async function getAdmin(env) {
  return env.DB.prepare(
    "SELECT id, username, password_hash, salt, iterations FROM admin WHERE id = 1",
  ).first();
}

export function parseJsonSetting(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return clone(fallback);
  }
}

function clone(value) {
  return typeof structuredClone === "function"
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value));
}
