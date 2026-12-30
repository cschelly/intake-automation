const LIMIT = 1_500_000; // A stored value can be at most 2 MB.

/** The same interface as src/store.mjs, kept in a Durable Object's own SQLite storage. */
export function createWorkspaceStore(storage, name) {
  const { sql } = storage;
  sql.exec('INSERT OR IGNORE INTO state VALUES (?, ?)', name, JSON.stringify({ leads: [], drafts: [], events: [] }));
  const read = () => JSON.parse(sql.exec('SELECT data FROM state WHERE name = ?', name).one().data);
  return {
    read,
    transaction(update) {
      return storage.transactionSync(() => {
        const state = read();
        const result = update(state);
        if (result?.then) throw new Error('Storage transactions must be synchronous');
        const data = JSON.stringify(state);
        if (data.length > LIMIT) throw new Error('This demo workspace is full. It resets within a day.');
        sql.exec('UPDATE state SET data = ? WHERE name = ?', data, name);
        return structuredClone(result);
      });
    },
    close() {}
  };
}
