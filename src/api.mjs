// The HTTP API, shared by the Next.js routes (app/api) and the Cloudflare Worker (worker/index.mjs).
import { allowPublicRequest } from './public-limit.mjs';
import { ownerRequest, sessionToken, validCredentials } from './auth.mjs';
import { createAssistant, createService } from './assistant.mjs';
import { dispatchWorkflow, validateLead } from './workflow.mjs';

export async function readWorkspace(request, { getIntake, sessionKey }) {
  if (!ownerRequest(request, sessionKey)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  return Response.json({ ...getIntake().snapshot(), mode: process.env.DEMO_MODE === 'true' ? 'demo' : 'openai' }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function intakeAction(request, { getIntake, sessionKey, allow = allowPublicRequest }) {
  if (request.headers.get('origin') && request.headers.get('origin') !== `${new URL(request.url).protocol}//${request.headers.get('host') || new URL(request.url).host}`) {
    return Response.json({ error: 'Origin not allowed' }, { status: 403 });
  }
  try {
    const text = await request.text();
    if (Buffer.byteLength(text) > 8192) return Response.json({ error: 'Request too large.' }, { status: 413 });
    const body = JSON.parse(text);
    if (!body || typeof body !== 'object') throw new Error('Invalid request');
    if (['review', 'sync', 'update-request'].includes(body.action) && !ownerRequest(request, sessionKey)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (['faq', 'lead'].includes(body.action) && !allow()) return Response.json({ error: 'The demo is busy. Please try again in a minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
    const intake = getIntake();
    const run = async input => {
      if (process.env.DEMO_MODE !== 'true') return dispatchWorkflow(input);
      const service = createService(intake, createAssistant());
      const result = input.action === 'faq' ? await service.faq(input.question) : await service.lead(input);
      return { ...result, sheetExport: await intake.exportSnapshot() };
    };
    const reply = async result => Response.json({ ...result, sheetExport: await intake.exportSnapshot() });
    if (body.action === 'update-request') return reply(intake.updateRequest(body.id, body));
    if (body.action === 'sync') return Response.json(await intake.exportSnapshot());
    if (body.action === 'lead') {
      validateLead(body);
      const result = await run(body);
      return Response.json({ duplicate: result.duplicate, saved: true });
    }
    if (body.action === 'review') return reply(intake.reviewDraft(body.id, body.decision));
    if (body.action === 'faq') return Response.json(await run({ action: 'faq', question: body.question }));
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error instanceof SyntaxError ? 'Invalid JSON' : error.message }, { status: 400 });
  }
}

const attempts = new Map();
function cookie(request, value, age) { return `owner_session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`; }
export async function signIn(request, { sessionKey } = {}) {
  if (request.headers.get('origin') && request.headers.get('origin') !== `${new URL(request.url).protocol}//${request.headers.get('host') || new URL(request.url).host}`) return Response.json({ error: 'Origin not allowed' }, { status: 403 });
  // Bounded per-process throttle for the local portfolio demo.
  const key = 'login';
  const entry = attempts.get(key) || { count: 0, until: Date.now() + 60000 };
  if (entry.until < Date.now()) { entry.count = 0; entry.until = Date.now() + 60000; }
  if (++entry.count > 30) return Response.json({ error: 'Please wait a minute before trying again.' }, { status: 429 });
  attempts.set(key, entry);
  try {
    const body = await request.json();
    if (!validCredentials(body.email, body.password, sessionKey)) return Response.json({ error: 'Email or password is incorrect.' }, { status: 401 });
    return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie(request, sessionToken(sessionKey), 28800), 'Cache-Control': 'no-store' } });
  } catch { return Response.json({ error: 'Unable to sign in.' }, { status: 400 }); }
}
export async function signOut(request) {
  if (request.headers.get('origin') && request.headers.get('origin') !== `${new URL(request.url).protocol}//${request.headers.get('host') || new URL(request.url).host}`) return Response.json({ error: 'Origin not allowed' }, { status: 403 });
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie(request, '', 0) } });
}
