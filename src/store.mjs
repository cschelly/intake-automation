import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function createStore(path = ':memory:') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
  db.exec('CREATE TABLE IF NOT EXISTS intake_state (id INTEGER PRIMARY KEY CHECK(id = 1), data TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO intake_state VALUES (1, ?)').run(JSON.stringify({ leads: [], drafts: [], events: [] }));
  const read = () => JSON.parse(db.prepare('SELECT data FROM intake_state WHERE id = 1').get().data);
  return {
    read,
    transaction(update) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const state = read();
        const result = update(state);
        if (result?.then) throw new Error('Storage transactions must be synchronous');
        db.prepare('UPDATE intake_state SET data = ? WHERE id = 1').run(JSON.stringify(state));
        db.exec('COMMIT');
        return structuredClone(result);
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close()
  };
}
