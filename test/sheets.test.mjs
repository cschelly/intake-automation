import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createSheets, sheetRecords } from '../src/sheets.mjs';
import { createIntake } from '../src/intake.mjs';

test('simulated outage retries, then exports FAQ, deduped lead, draft and approval', async t => {
  const sheets = createSheets({ demo: true, demoPath: ':memory:', failures: 1 });
  const intake = createIntake({ sync: lead => sheets.write(sheetRecords({ leads: [lead], drafts: [], events: [] })), syncAll: sheets.write, sleep: async () => {} });
  t.after(() => { intake.close(); sheets.close(); });
  intake.recordFaq('Supplies?', 'Included.');
  const input = { name: 'Alex', email: 'alex@example.com' };
  const { lead } = await intake.captureLead(input);
  assert.equal(lead.syncState, 'synced');
  await intake.captureLead(input);
  const draft = intake.queueDraft(lead.id, 'Thanks!');
  await intake.exportSnapshot();
  intake.reviewDraft(draft.id, 'approved');
  await intake.exportSnapshot();
  await intake.exportSnapshot();
  const records = sheets.snapshot();
  assert.equal(records.filter(record => record.kind === 'lead').length, 1);
  assert.equal(records.filter(record => record.id === `draft:${draft.id}:approved`).length, 1);
  for (const type of ['faq.answered', 'lead.dedupe_checked', 'integration.failed', 'integration.synced', 'draft.pending_approval', 'draft.approved']) assert.ok(records.some(record => record.data.type === type), type);
});

test('export exhaustion preserves local state and manual retry recovers', async t => {
  const sheets = createSheets({ demo: true, demoPath: ':memory:', failures: 3 });
  const intake = createIntake({ sync: async () => {}, syncAll: sheets.write, sleep: async () => {} });
  t.after(() => { intake.close(); sheets.close(); });
  intake.recordFaq('Price?', 'Owner quotes.');
  assert.deepEqual(await intake.exportSnapshot(), { synced: false });
  assert.equal(intake.snapshot().events.filter(event => event.type === 'sheet_export.failed').length, 3);
  assert.deepEqual(await intake.exportSnapshot(), { synced: true });
  assert.ok(sheets.snapshot().some(record => record.data.type === 'faq.answered'));
});

test('live adapter sends secret in body and rejects unsuccessful acknowledgements', async () => {
  const sheets = createSheets({ demo: false, url: 'https://script.google.com/macros/s/test/exec', token: 'test-secret', fetchImpl: async (url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.token, 'test-secret');
    assert.equal(body.records.length, 1);
    return Response.json({ ok: false });
  } });
  await assert.rejects(sheets.write([{ id: 'lead:1', kind: 'lead', data: {} }]), /rejected/);
});

test('Apps Script authenticates, locks and deduplicates retry batches', () => {
  const rows = [];
  let locked = false;
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: row => rows.push(row),
    getRange: (row, column, count) => ({ getValues: () => rows.slice(row - 1, row - 1 + count).map(item => [item[column - 1]]), setValues: values => { assert.equal(locked, true); values.forEach((value, index) => { rows[row - 1 + index] = value; }); } })
  };
  const context = {
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ setMimeType: () => JSON.parse(text) }) },
    LockService: { getScriptLock: () => ({ waitLock: () => { locked = true; }, hasLock: () => locked, releaseLock: () => { locked = false; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: name => name === 'INTAKE_TOKEN' ? 'secret' : 'sheet-id' }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }), flush: () => {} }
  };
  runInNewContext(readFileSync(new URL('../integrations/google-sheets.gs', import.meta.url), 'utf8'), context);
  const post = body => context.doPost({ postData: { contents: JSON.stringify(body) } });
  const record = { id: 'lead:123', kind: 'lead', data: { name: '=IMPORTXML("bad")' } };
  assert.equal(post({ token: 'wrong', records: [record] }).ok, false);
  assert.equal(rows.length, 0);
  assert.equal(post({ token: 'secret', records: [record, record] }).inserted, 1);
  assert.equal(post({ token: 'secret', records: [record] }).inserted, 0);
  assert.equal(rows.length, 2);
  assert.ok(rows[1][2].startsWith('{'));
  assert.equal(locked, false);
});


test('successful snapshot replay clears a persisted failed lead state', async t => {
  const sheets = createSheets({ demo: true, demoPath: ':memory:', failures: 3 });
  const intake = createIntake({ sync: lead => sheets.write(sheetRecords({ leads: [lead], drafts: [], events: [] })), syncAll: sheets.write, sleep: async () => {} });
  t.after(() => { intake.close(); sheets.close(); });
  const { lead } = await intake.captureLead({ name: 'Recovery', email: 'recovery@example.com' });
  assert.equal(lead.syncState, 'failed');
  assert.equal((await intake.exportSnapshot()).synced, true);
  assert.equal(intake.snapshot().leads[0].syncState, 'synced');
  assert.ok(intake.snapshot().events.some(event => event.type === 'integration.recovered' && event.leadId === lead.id));
  assert.equal(sheets.snapshot().filter(record => record.kind === 'lead').length, 1);
});
