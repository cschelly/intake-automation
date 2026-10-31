import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createStore } from '../src/store.mjs';
import { dispatchWorkflow } from '../src/workflow.mjs';
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const base = process.env.INTAKE_BASE_URL || 'http://127.0.0.1:3000';
const login = await fetch(`${base}/api/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: process.env.OWNER_EMAIL || 'owner@tidyhome.demo', password: process.env.OWNER_PASSWORD || 'TidyHome2026!' }) });
assert.equal(login.status, 200);
const cookie = login.headers.get('set-cookie').split(';')[0];
const snapshot = async () => {
  const response = await fetch(`${base}/api/intake`, { headers: { cookie } });
  assert.equal(response.status, 200); return response.json();
};
const before = new Set((await snapshot()).events.map(event => event.id));
const faq = await dispatchWorkflow({ action: 'faq', question: 'Do you bring cleaning supplies?' });
assert.match(faq.answer, /included/i);
const input = { action: 'lead', name: 'Workflow demo reviewer', email: `workflow-${Date.now()}@example.com`, details: 'Sample two-bedroom deep clean' };
const first = await dispatchWorkflow(input);
assert.equal(first.duplicate, false);
assert.equal(first.draft.state, 'pending_approval');
assert.equal(first.sheetExport.synced, true);
const second = await dispatchWorkflow({ ...input, email: input.email.toUpperCase() });
assert.equal(second.duplicate, true);
assert.equal(second.lead.id, first.lead.id);
assert.equal(second.draft.id, first.draft.id);
assert.equal(second.draft.state, 'pending_approval');
const state = await snapshot();
const fresh = state.events.filter(event => !before.has(event.id));
for (const type of ['faq.answered', 'lead.created', 'lead.dedupe_checked', 'draft.pending_approval']) assert.ok(fresh.some(event => event.type === type), `Missing audit event: ${type}`);
assert.equal(state.leads.filter(lead => lead.id === first.lead.id).length, 1);
assert.equal(state.drafts.filter(draft => draft.leadId === first.lead.id).length, 1);
assert.ok(!fresh.some(event => /sent/.test(event.type)));
if (process.env.EXPECT_SIMULATED_FAILURE === 'true') {
  assert.ok(fresh.some(event => ['integration.failed', 'sheet_export.failed'].includes(event.type)), 'Expected a new simulated failure');
  assert.ok(fresh.some(event => ['integration.synced', 'sheet_export.synced'].includes(event.type) && event.attempt > 1), 'Expected a new successful retry');
}
if (process.env.DEMO_MODE === 'true') {
  const mirror = createStore(process.env.DEMO_SHEETS_PATH || 'data/demo-sheets.sqlite');
  try {
    const records = mirror.read().records || [];
    assert.equal(records.filter(record => record.id === `lead:${first.lead.id}`).length, 1);
    assert.equal(records.filter(record => record.id === `draft:${first.draft.id}:pending_approval`).length, 1);
    for (const event of fresh.filter(event => ['faq.answered', 'lead.created', 'lead.dedupe_checked', 'draft.pending_approval'].includes(event.type))) assert.ok(records.some(record => record.id === `event:${event.id}`), `Audit event not exported: ${event.type}`);
  } finally { mirror.close(); }
}
console.log('PASS: actual authenticated n8n webhook → FAQ → lead/dedupe → draft → human approval queue → sheet export.');
