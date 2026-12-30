// Imita la parte de D1 que usa el Worker, sobre SQLite. Solo para desarrollo y pruebas.
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function localD1(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL');
  db.exec(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  const statement = (sql, args = []) => ({
    bind: (...values) => statement(sql, values),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => db.prepare(sql).run(...args),
  });
  return { prepare: sql => statement(sql) };
}
