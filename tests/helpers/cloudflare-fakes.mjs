// Dobles de prueba para D1 (sobre SQLite real) y R2 (en memoria), con la misma forma de API que usa el Worker.
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';

export async function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../../migrations/0001_disenos.sql', import.meta.url), 'utf8'));
  const statement = (sql, args = []) => ({
    bind: (...values) => statement(sql, values),
    async run() { const info = db.prepare(sql).run(...args); return { success: true, meta: { changes: Number(info.changes) } }; },
    async all() { return { success: true, results: db.prepare(sql).all(...args).map(row => ({ ...row })) }; },
    async first() { const row = db.prepare(sql).get(...args); return row ? { ...row } : null; }
  });
  return { prepare: sql => statement(sql), raw: db };
}

export function fakeR2() {
  const objects = new Map();
  return {
    objects,
    async put(key, body, options = {}) { objects.set(key, { body: String(body), options }); },
    async get(key) { const item = objects.get(key); return item ? { json: async () => JSON.parse(item.body), text: async () => item.body } : null; },
    async delete(key) { objects.delete(key); }
  };
}

export function limiter(allowed = Infinity) {
  let count = 0;
  return { keys: [], async limit({ key }) { this.keys.push(key); count++; return { success: count <= allowed }; } };
}
