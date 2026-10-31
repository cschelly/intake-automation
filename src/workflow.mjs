import { timingSafeEqual } from 'node:crypto';

export function authorized(actual, expected) {
  if (!actual || !expected) return false;
  const a = Buffer.from(actual), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function validateLead(body) {
  if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 120 || typeof body.email !== 'string' || body.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) || typeof body.details !== 'string' || body.details.length > 2000) throw new Error('Invalid lead fields');
}

// n8n calls these explicit stages in order. No stage can approve or send.
export async function workflowStep(step, state, intake, assistant) {
  if (step === 'faq') {
    const input = state.input;
    if (!input || !['faq', 'lead'].includes(input.action)) throw new Error('Invalid workflow action');
    if (input.action === 'lead') validateLead(input);
    const clean = { input: { action: input.action, question: input.question, name: input.name, email: input.email, details: input.details } };
    if (input.action === 'faq') {
      const answer = await assistant.answer(input.question);
      intake.recordFaq(input.question, answer);
      clean.result = { answer };
    }
    return clean;
  }
  if (!state?.input || !['faq', 'lead'].includes(state.input.action)) throw new Error('Invalid workflow state');
  if (step === 'capture') {
    if (state.input.action === 'lead') state.result = await intake.captureLead(state.input);
    return state;
  }
  if (step === 'draft') {
    if (state.input.action === 'lead') {
      const lead = intake.snapshot().leads.find(lead => lead.id === state.result?.lead?.id);
      if (!lead) throw new Error('Unknown captured lead');
      const existing = intake.snapshot().drafts.find(draft => draft.leadId === lead.id);
      if (existing) state.result.draft = existing;
      else {
        try { state.draftText = await assistant.draft(lead); }
        catch { state.result.draftError = 'Inquiry saved, but draft generation failed. Submit the same email to retry.'; }
      }
    }
    return state;
  }
  if (step === 'queue') {
    if (state.input.action === 'lead' && state.draftText && !state.result.draft) state.result.draft = intake.queueDraft(state.result.lead.id, state.draftText);
    delete state.draftText;
    return state;
  }
  if (step === 'export') return { ...state.result, sheetExport: await intake.exportSnapshot() };
  throw new Error('Unknown workflow step');
}

export async function dispatchWorkflow(input, { url = process.env.N8N_WEBHOOK_URL, token = process.env.WORKFLOW_TOKEN, fetchImpl = fetch } = {}) {
  if (!url || !token) throw new Error('Configure N8N_WEBHOOK_URL and WORKFLOW_TOKEN to enable the workflow.');
  const response = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Workflow-Token': token }, body: JSON.stringify(input), signal: AbortSignal.timeout(180000) });
  if (!response.ok) throw new Error('Intake workflow failed. Please retry; saved leads will be deduplicated.');
  const result = await response.json();
  if (result.error || (input.action === 'faq' ? typeof result.answer !== 'string' : !result.lead?.id)) throw new Error('Workflow returned an invalid result.');
  return result;
}
