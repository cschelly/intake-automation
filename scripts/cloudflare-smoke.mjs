// Checks the Cloudflare build end to end. Start it first: npm run preview
import assert from 'node:assert/strict';
const base = process.env.INTAKE_BASE_URL || 'http://localhost:4500';
const visitor = () => {
  const jar = new Map();
  return async (path, options = {}) => {
    const response = await fetch(base + path, { redirect: 'manual', ...options, headers: { origin: base, 'Content-Type': 'application/json', cookie: [...jar].map(pair => pair.join('=')).join('; '), ...options.headers } });
    for (const cookie of response.headers.getSetCookie()) { const [, name, value] = cookie.match(/^([^=]+)=([^;]*)/); jar.set(name, value); }
    return response;
  };
};
const post = (call, path, body) => call(path, { method: 'POST', body: JSON.stringify(body) });
const login = call => post(call, '/api/session', { email: 'owner@tidyhome.demo', password: 'TidyHome2026!' });
const a = visitor(), b = visitor();

assert.match(await (await a('/')).text(), /Life gets busy/);
assert.equal((await a('/api/intake')).status, 401);
for (const path of ['/owner', '/owner/', '/owner.html']) assert.match((await a(path)).headers.get('location'), /\/owner\/login$/, path);
assert.equal((await post(a, '/api/session', { email: 'owner@tidyhome.demo', password: 'wrong' })).status, 401);
assert.equal((await a('/api/intake', { method: 'POST', body: '{}', headers: { origin: 'https://other.example' } })).status, 403);
assert.equal((await post(a, '/api/workflow', { step: 'faq' })).status, 404);

assert.match((await (await post(a, '/api/intake', { action: 'faq', question: 'Do you bring supplies?' })).json()).answer, /included/);
const lead = { action: 'lead', name: 'Demo reviewer', email: 'reviewer@example.com', details: 'Deep clean' };
assert.deepEqual(await (await post(a, '/api/intake', lead)).json(), { duplicate: false, saved: true });
assert.equal((await (await post(a, '/api/intake', lead)).json()).duplicate, true);
assert.equal((await a('/api/intake')).status, 401, 'a visitor who has not signed in cannot read the workspace');
assert.equal((await login(a)).status, 200);
assert.equal((await a('/owner')).status, 200);
const mine = await (await a('/api/intake')).json();
assert.equal(mine.leads.length, 4); assert.equal(mine.mode, 'demo');
assert.ok(mine.events.some(event => event.type.endsWith('.failed')) && mine.leads.every(item => item.syncState === 'synced'), 'the simulated outage recovers');
const saved = mine.leads.find(item => item.email === lead.email);
const draft = mine.drafts.find(item => item.leadId === saved.id);
assert.equal((await (await post(a, '/api/intake', { action: 'review', id: draft.id, decision: 'approved' })).json()).state, 'approved');
assert.equal((await (await post(a, '/api/intake', { action: 'update-request', id: saved.id, cleanerId: 'maya', stage: 'won', amountCents: 18000, note: '' })).json()).stage, 'won');

assert.equal((await login(b)).status, 200);
const theirs = await (await b('/api/intake')).json();
assert.equal(theirs.leads.length, 3, 'another visitor sees only the sample data');
assert.ok(!JSON.stringify(theirs).includes(lead.email));

await a('/api/session', { method: 'DELETE' });
assert.equal((await a('/api/intake')).status, 401);
console.log('PASS: pages, owner gate, sign-in, FAQ, lead, dedupe, retry, approval, triage, visitors kept apart.');
