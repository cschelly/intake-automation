import { createStore } from './store.mjs';

// Immutable records avoid stale retries overwriting a newer draft decision.
export function sheetRecords(snapshot) {
  return [
    ...snapshot.leads.map(lead => ({ id: lead.revision ? `lead:${lead.id}:${lead.revision}` : `lead:${lead.id}`, kind: 'lead', data: { id: lead.id, name: lead.name, email: lead.email, details: lead.details, cleanerId: lead.cleanerId ?? null, stage: lead.stage || 'new', amountCents: lead.amountCents || 0, note: lead.note || '' } })),
    ...snapshot.drafts.map(draft => ({ id: `draft:${draft.id}:${draft.state}`, kind: 'draft', data: draft })),
    ...snapshot.events.map(event => ({ id: `event:${event.id}`, kind: 'audit', data: event }))
  ];
}

export function createSheets({ demo = process.env.DEMO_MODE === 'true', url = process.env.GOOGLE_SHEETS_WEBHOOK_URL, token = process.env.GOOGLE_SHEETS_TOKEN, demoPath = process.env.DEMO_SHEETS_PATH || 'data/demo-sheets.sqlite', failures = Number(process.env.SIMULATE_SHEETS_FAILURES || 0), fetchImpl = fetch } = {}) {
  const mirror = demo ? createStore(demoPath) : null;
  let remainingFailures = failures;
  return {
    async write(records) {
      if (remainingFailures > 0) { remainingFailures--; throw new Error('Simulated Sheets outage'); }
      if (demo) {
        mirror.transaction(state => {
          state.records ||= [];
          const ids = new Set(state.records.map(record => record.id));
          for (const record of records) if (!ids.has(record.id)) { state.records.push(record); ids.add(record.id); }
        });
        return;
      }
      if (!url || !token) throw new Error('Google Sheets configuration missing');
      const endpoint = new URL(url);
      if (endpoint.protocol !== 'https:' || endpoint.hostname !== 'script.google.com' || !endpoint.pathname.endsWith('/exec')) throw new Error('Expected a deployed Google Apps Script HTTPS URL');
      const response = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, records }), signal: AbortSignal.timeout(30000), redirect: 'follow' });
      if (!response.ok) throw new Error('Google Sheets request failed');
      const result = await response.json();
      if (result.ok !== true) throw new Error('Google Sheets rejected the write');
    },
    snapshot: () => mirror?.read().records || [],
    close: () => mirror?.close()
  };
}
