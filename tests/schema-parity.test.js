import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { runMigrations } from '@/lib/migrations';

const D1_DIR = path.resolve(import.meta.dirname, '../d1/migrations');

function schemaOf(raw) {
  const tables = raw
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != '_migrations' ORDER BY name")
    .all()
    .map((r) => r.name);
  const out = {};
  for (const t of tables) {
    out[t] = raw.prepare(`PRAGMA table_info(${t})`).all().map((c) => `${c.name}:${c.type}`).sort();
  }
  return out;
}

describe('schema parity', () => {
  it('D1 migrations and SQLite migrations produce the same tables and columns', () => {
    const d1 = new Database(':memory:');
    for (const file of fs.readdirSync(D1_DIR).filter((f) => f.endsWith('.sql')).sort()) {
      d1.exec(fs.readFileSync(path.join(D1_DIR, file), 'utf8'));
    }
    const sqlite = new Database(':memory:');
    runMigrations(sqlite);
    expect(schemaOf(d1)).toEqual(schemaOf(sqlite));
  });
});
