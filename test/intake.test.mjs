import test from 'node:test';
import assert from 'node:assert/strict';
import { createIntake } from '../src/intake.mjs';

const input = { name: 'Alex', email: 'Alex@example.com', details: 'Two bedroom cleaning' };

test('concurrent normalized leads sync once and record duplicate checks', async () => {
  const writes = [];
  const app = createIntake({ sync: async lead => writes.push(lead) });
  const results = await Promise.all([app.captureLead(input), app.captureLead({ ...input, email: ' alex@EXAMPLE.com ' })]);
  assert.equal(writes.length, 1);
  assert.deepEqual(results.map(r => r.duplicate), [false, true]);
  assert.equal(results[0].lead.id, results[1].lead.id);
  assert.equal(app.snapshot().events.filter(e => e.type === 'lead.dedupe_checked').length, 2);
});

test('transient integration failure retries with a stable id and backoff', async () => {
  const ids = [], delays = [];
  const app = createIntake({ sync: async lead => { ids.push(lead.id); if (ids.length < 3) throw new Error('simulated outage'); }, sleep: async ms => delays.push(ms) });
  const result = await app.captureLead(input);
  assert.equal(result.lead.syncState, 'synced');
  assert.equal(new Set(ids).size, 1);
  assert.equal(ids.length, 3);
  assert.deepEqual(delays, [100, 200]);
});

test('exhausted integration retains lead without crashing', async () => {
  const app = createIntake({ sync: async () => { throw new Error('offline'); }, sleep: async () => {} });
  assert.equal((await app.captureLead(input)).lead.syncState, 'failed');
  assert.equal(app.snapshot().events.at(-1).type, 'integration.exhausted');
  assert.equal(app.snapshot().leads.length, 1);
});

test('FAQ and every draft transition are audited; approval never syncs or sends', async () => {
  let writes = 0;
  const app = createIntake({ sync: async () => writes++ });
  app.recordFaq('Do you bring supplies?', 'Yes, supplies are included.');
  const { lead } = await app.captureLead(input);
  const draft = app.queueDraft(lead.id, 'Thanks Alex! The owner will confirm availability.');
  assert.equal(draft.state, 'pending_approval');
  assert.equal(app.queueDraft(lead.id, 'duplicate').id, draft.id);
  assert.throws(() => app.reviewDraft(draft.id, 'sent'), /Invalid/);
  assert.equal(app.reviewDraft(draft.id, 'approved').state, 'approved');
  assert.equal(writes, 1);
  assert.throws(() => app.reviewDraft(draft.id, 'rejected'), /already reviewed/);
  const types = app.snapshot().events.map(e => e.type);
  for (const type of ['faq.answered', 'lead.created', 'draft.pending_approval', 'draft.approved']) assert.ok(types.includes(type));
  const snapshot = app.snapshot();
  snapshot.drafts[0].state = 'sent';
  assert.equal(app.snapshot().drafts[0].state, 'approved');
});

test('invalid leads do not write and rejection is audited', async () => {
  const app = createIntake({ sync: async () => {} });
  await assert.rejects(app.captureLead({ name: 'Alex', email: 'bad' }), /Valid/);
  assert.equal(app.snapshot().leads.length, 0);
  const { lead } = await app.captureLead(input);
  const draft = app.queueDraft(lead.id, 'Follow up');
  app.reviewDraft(draft.id, 'rejected');
  assert.equal(app.snapshot().events.at(-1).type, 'draft.rejected');
});
