import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createStore } from '../src/store.mjs';
import { createIntake } from '../src/intake.mjs';

const exec = promisify(execFile);
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'intake-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'intake.sqlite');
}

test('restart preserves FAQ, lead, approval and audit history', async t => {
  const path = fixture(t);
  let app = createIntake({ store: createStore(path), sync: async () => {} });
  app.recordFaq('Do you bring supplies?', 'Yes.');
  const { lead } = await app.captureLead({ name: 'Alex', email: 'alex@example.com' });
  const draft = app.queueDraft(lead.id, 'Thanks for your cleaning inquiry.');
  app.reviewDraft(draft.id, 'approved');
  const before = app.snapshot();
  app.close();
  app = createIntake({ store: createStore(path), sync: async () => { assert.fail('duplicate must not sync'); } });
  t.after(() => app.close());
  assert.deepEqual(app.snapshot(), before);
  assert.equal((await app.captureLead({ name: 'Alex', email: ' ALEX@example.com ' })).duplicate, true);
});

test('failed mutation rolls back state and audit events together', t => {
  const store = createStore(fixture(t));
  t.after(() => store.close());
  assert.throws(() => store.transaction(state => {
    state.leads.push({ id: 'incomplete' });
    state.events.push({ type: 'lead.created' });
    throw new Error('simulated write failure');
  }), /simulated/);
  assert.deepEqual(store.read(), { leads: [], drafts: [], events: [] });
});

test('separate processes share dedupe reservation and approval state', async t => {
  const path = fixture(t);
  const store = createStore(path);
  t.after(() => store.close());
  const moduleUrl = new URL('../src/intake.mjs', import.meta.url).href;
  const storeUrl = new URL('../src/store.mjs', import.meta.url).href;
  const script = `
    import { createIntake } from ${JSON.stringify(moduleUrl)};
    import { createStore } from ${JSON.stringify(storeUrl)};
    const app = createIntake({store: createStore(process.argv[1]), sync: async () => new Promise(r => setTimeout(r, 50))});
    const result = await app.captureLead({name: 'Alex', email: 'alex@example.com'});
    app.queueDraft(result.lead.id, 'Thanks!');
    console.log(JSON.stringify(result));
    app.close();
  `;
  const results = await Promise.all(Array.from({ length: 3 }, () => exec(process.execPath, ['--input-type=module', '-e', script, path])));
  const leads = results.map(result => JSON.parse(result.stdout));
  assert.equal(leads.filter(result => !result.duplicate).length, 1);
  const state = store.read();
  assert.equal(state.leads.length, 1);
  assert.equal(state.drafts.length, 1);
  assert.equal(state.events.filter(event => event.type === 'lead.created').length, 1);
  assert.equal(state.events.filter(event => event.type === 'lead.dedupe_checked').length, 3);
  assert.equal(state.leads[0].syncState, 'synced');
});
