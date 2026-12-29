import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createStore } from '../src/store.mjs';
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const base = process.env.INTAKE_BASE_URL || 'http://127.0.0.1:3000';
const publicPage = await (await fetch(base)).text();
assert.match(publicPage, /Life gets busy/);
assert.ok(!publicPage.includes('href="/owner'));
assert.equal((await fetch(`${base}/api/intake`)).status, 401);
assert.match((await fetch(`${base}/owner`)).url, /owner\/login/);
const login = await fetch(`${base}/api/session`, { method: 'POST', headers: { 'Content-Type': 'application/json', origin: base }, body: JSON.stringify({ email: process.env.OWNER_EMAIL || 'owner@tidyhome.demo', password: process.env.OWNER_PASSWORD || 'TidyHome2026!' }) });
assert.equal(login.status, 200, await login.clone().text());
const cookie = login.headers.get('set-cookie').split(';')[0];
async function post(body, owner = false) {
  const response = await fetch(`${base}/api/intake`, { method: 'POST', headers: { 'Content-Type': 'application/json', origin: base, ...(owner ? { cookie } : {}) }, body: JSON.stringify(body) });
  const data = await response.json(); assert.equal(response.status, 200, JSON.stringify(data)); return data;
}
const question = `Do you bring supplies? Reference ${Date.now()}`;
assert.match((await post({ action: 'faq', question })).answer, /included/);
const email = `smoke-${Date.now()}@example.com`;
const input = { action: 'lead', name: 'Demo reviewer', email, details: 'Deep clean, 2 bedrooms' };
assert.equal((await post(input)).saved, true);
assert.equal((await post(input)).duplicate, true);
const snapshot = await (await fetch(`${base}/api/intake`, { headers: { cookie } })).json();
const lead = snapshot.leads.find(lead => lead.email === email);
const draft = snapshot.drafts.find(draft => draft.leadId === lead.id);
assert.equal(draft.state, 'pending_approval');
assert.equal((await post({ action: 'review', id: draft.id, decision: 'approved' }, true)).state, 'approved');
const triaged = await post({ action: 'update-request', id: lead.id, cleanerId: 'maya', stage: 'won', amountCents: 18000, note: 'Demo handoff to Maya' }, true);
assert.equal(triaged.stage, 'won');
assert.equal(triaged.cleanerId, 'maya');
assert.equal(triaged.amountCents, 18000);
const after = await (await fetch(`${base}/api/intake`, { headers: { cookie } })).json();
const businessEvents = after.events.filter(event => event.leadId === lead.id || event.email === email || event.question === question);
for (const type of ['faq.answered', 'lead.created', 'lead.dedupe_checked', 'draft.pending_approval', 'draft.approved', 'lead.updated']) assert.ok(businessEvents.some(event => event.type === type), `Missing ${type}`);
if (process.env.DEMO_MODE === 'true') {
  const mirror = createStore(process.env.DEMO_SHEETS_PATH || 'data/demo-sheets.sqlite');
  try {
    const records = mirror.read().records || [];
    for (const event of businessEvents) assert.ok(records.some(record => record.id === `event:${event.id}`), `Missing exported audit: ${event.type}`);
    assert.equal(records.filter(record => record.id === `lead:${lead.id}`).length, 1);
    for (const state of ['pending_approval', 'approved']) assert.equal(records.filter(record => record.id === `draft:${draft.id}:${state}`).length, 1);
  } finally { mirror.close(); }
}
console.log('PASS: customer site, hidden owner URL, login gate, authenticated owner API, FAQ, lead, dedupe, pending draft, approval.');
