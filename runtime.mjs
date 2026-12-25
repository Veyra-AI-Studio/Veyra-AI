import { DatabaseSync } from 'node:sqlite';
import { connectPostgresControl } from './storage/postgres-control.mjs';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
mkdirSync('data', { recursive: true });
const db = new DatabaseSync('data/veyra.sqlite');
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS migrations(file TEXT PRIMARY KEY)');
function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = fn();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
for (const file of readdirSync('drizzle')
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  transaction(() => {
    if (db.prepare('SELECT file FROM migrations WHERE file=?').get(file)) return;
    db.exec(readFileSync('drizzle/' + file, 'utf8'));
    db.prepare('INSERT INTO migrations VALUES(?)').run(file);
  });
}
const DB = {
  prepare(query) {
    const stmt = db.prepare(query);
    let args = [];
    return {
      bind(...values) {
        args = values;
        return this;
      },
      first: () => stmt.get(...args) ?? null,
      all: () => ({ results: stmt.all(...args) }),
      run: () => ({ meta: stmt.run(...args) }),
    };
  },
  batch: (items) => transaction(() => items.map((item) => item.run())),
};
const CONTROL = await connectPostgresControl(process.env);
export const env = { ...process.env, DB, CONTROL };
