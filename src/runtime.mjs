import { createIntake } from './intake.mjs';
import { createSheets, sheetRecords } from './sheets.mjs';
import { createStore } from './store.mjs';
import { seedDemo } from './demo-seed.mjs';

export function getIntake() {
  if (!globalThis.cleaningIntake) {
    const sheets = createSheets();
    globalThis.cleaningIntake = createIntake({
      store: createStore(process.env.INTAKE_DB_PATH || 'data/intake.sqlite'),
      sync: lead => sheets.write(sheetRecords({ leads: [lead], drafts: [], events: [] })),
      syncAll: records => sheets.write(records)
    });
  }
  if (process.env.DEMO_MODE === 'true' && process.env.DEMO_SEED !== 'false' && globalThis.cleaningIntake.snapshot().leads.length === 0) {
    const store = createStore(process.env.INTAKE_DB_PATH || 'data/intake.sqlite');
    seedDemo(store);
    store.close();
  }
  return globalThis.cleaningIntake;
}
