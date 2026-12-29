import { CLEANERS, REQUEST_STAGES } from './team.mjs';
import { randomUUID } from 'node:crypto';
import { sheetRecords } from './sheets.mjs';
import { createStore } from './store.mjs';

export function createIntake({ sync, syncAll = async () => {}, store = createStore(), sleep = ms => new Promise(r => setTimeout(r, ms)), now = () => new Date().toISOString() }) {
  const audit = (state, type, data) => state.events.push({ id: randomUUID(), at: now(), type, ...data });
  const event = (type, data) => store.transaction(state => audit(state, type, data));

  async function synchronize(lead) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      event('integration.attempt', { leadId: lead.id, attempt });
      try {
        // Adapters must upsert by stable lead.id, including ambiguous retries.
        await sync(structuredClone(lead));
      } catch {
        event('integration.failed', { leadId: lead.id, attempt });
        if (attempt < 3) {
          await sleep(100 * 2 ** (attempt - 1));
          continue;
        }
        store.transaction(state => {
          state.leads.find(item => item.id === lead.id).syncState = 'failed';
          audit(state, 'integration.exhausted', { leadId: lead.id });
        });
        return;
      }
      // Storage errors must propagate, not be mistaken for integration failures.
      store.transaction(state => {
        state.leads.find(item => item.id === lead.id).syncState = 'synced';
        audit(state, 'integration.synced', { leadId: lead.id, attempt });
      });
      return;
    }
  }

  return {
    async exportSnapshot() {
      for (let attempt = 1; attempt <= 3; attempt++) {
        event('sheet_export.attempt', { attempt });
        const snapshot = store.read();
        const exportedIds = new Set(snapshot.leads.map(lead => lead.id));
        try {
          await syncAll(sheetRecords(snapshot));
        } catch {
          event('sheet_export.failed', { attempt });
          if (attempt < 3) { await sleep(100 * 2 ** (attempt - 1)); continue; }
          event('sheet_export.exhausted', {});
          return { synced: false };
        }
        store.transaction(state => {
          for (const lead of state.leads) {
            if (exportedIds.has(lead.id) && lead.syncState !== 'synced') {
              lead.syncState = 'synced';
              audit(state, 'integration.recovered', { leadId: lead.id });
            }
          }
          audit(state, 'sheet_export.synced', { attempt });
        });
        return { synced: true };
      }
    },
    updateRequest(id, { cleanerId, stage, amountCents, note }) {
      if (cleanerId !== null && !CLEANERS.some(cleaner => cleaner.id === cleanerId)) throw new Error('Choose a valid cleaner or leave unassigned');
      if (!REQUEST_STAGES.includes(stage)) throw new Error('Invalid request stage');
      if (!Number.isSafeInteger(amountCents) || amountCents < 0 || amountCents > 100000000) throw new Error('Enter a valid amount up to $1,000,000');
      if (stage === 'won' && amountCents === 0) throw new Error('Enter the sale value before marking a request won');
      if (typeof note !== 'string' || note.length > 1000) throw new Error('Notes must be 1000 characters or fewer');
      return store.transaction(state => {
        const lead = state.leads.find(item => item.id === id);
        if (!lead) throw new Error('Unknown request');
        const before = { cleanerId: lead.cleanerId ?? null, stage: lead.stage || 'new', amountCents: lead.amountCents || 0, note: lead.note || '' };
        const after = { cleanerId, stage, amountCents, note: note.trim() };
        if (JSON.stringify(before) === JSON.stringify(after)) return lead;
        Object.assign(lead, after, { revision: randomUUID() });
        audit(state, 'lead.updated', { leadId: id, before, after });
        return lead;
      });
    },
    recordFaq(question, answer) {
      if (!question?.trim() || !answer?.trim()) throw new Error('Question and answer required');
      event('faq.answered', { question, answer });
    },
    async captureLead(input) {
      const email = String(input.email ?? '').trim().toLowerCase();
      const name = String(input.name ?? '').trim();
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Valid name and email required');
      const result = store.transaction(state => {
        const existing = state.leads.find(lead => lead.email === email);
        audit(state, 'lead.dedupe_checked', { duplicate: Boolean(existing), email });
        if (existing) return { duplicate: true, lead: existing };
        const lead = { id: randomUUID(), name, email, details: String(input.details ?? '').trim(), syncState: 'pending', cleanerId: null, stage: 'new', amountCents: 0, note: '' };
        state.leads.push(lead);
        audit(state, 'lead.created', { leadId: lead.id });
        return { duplicate: false, lead };
      });
      if (!result.duplicate) await synchronize(result.lead);
      return { ...result, lead: store.read().leads.find(lead => lead.id === result.lead.id) };
    },
    queueDraft(leadId, text) {
      if (!text?.trim()) throw new Error('Draft text required');
      return store.transaction(state => {
        if (!state.leads.some(lead => lead.id === leadId)) throw new Error('Unknown lead');
        const existing = state.drafts.find(draft => draft.leadId === leadId);
        if (existing) return existing;
        const draft = { id: randomUUID(), leadId, text: text.trim(), state: 'pending_approval' };
        state.drafts.push(draft);
        audit(state, 'draft.pending_approval', { draftId: draft.id, leadId });
        return draft;
      });
    },
    reviewDraft(id, decision) {
      return store.transaction(state => {
        const draft = state.drafts.find(item => item.id === id);
        if (!draft) throw new Error('Unknown draft');
        if (!['approved', 'rejected'].includes(decision)) throw new Error('Invalid decision');
        if (draft.state !== 'pending_approval') throw new Error('Draft already reviewed');
        draft.state = decision;
        audit(state, `draft.${decision}`, { draftId: id, leadId: draft.leadId });
        // Approval records a decision only. There is deliberately no send operation.
        return draft;
      });
    },
    snapshot: () => store.read(),
    close: () => store.close()
  };
}
