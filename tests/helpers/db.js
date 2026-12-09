import Database from 'better-sqlite3';
import { runMigrations } from '@/lib/migrations';
import { createSqliteClient } from '@/lib/database/client';

/** Fresh in-memory database with every SQLite migration applied. */
export function createTestDb() {
  const raw = new Database(':memory:');
  raw.pragma('foreign_keys = ON');
  runMigrations(raw);
  return createSqliteClient(raw);
}

export async function seedUserAndSite(db, { domain = 'example.com', kind } = {}) {
  const user = await db
    .prepare("INSERT INTO users (email, password_hash, name) VALUES (?, 'x', 'Test')")
    .run(`${domain}@test.local`);
  const cols = kind ? '(user_id, domain, name, kind)' : '(user_id, domain, name)';
  const vals = kind ? '(?, ?, ?, ?)' : '(?, ?, ?)';
  const params = kind ? [user.lastInsertRowid, domain, domain, kind] : [user.lastInsertRowid, domain, domain];
  const site = await db.prepare(`INSERT INTO sites ${cols} VALUES ${vals}`).run(...params);
  return { userId: Number(user.lastInsertRowid), siteId: Number(site.lastInsertRowid) };
}

/** Minimal req/res pair for calling Next.js API route handlers directly. */
export function mockReqRes({ method = 'GET', query = {}, headers = {}, body } = {}) {
  const req = { method, query, headers, body, socket: {} };
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; return this; },
    end() { return this; },
  };
  return { req, res };
}
