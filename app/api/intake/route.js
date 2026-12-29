import { allowPublicRequest } from '../../../src/public-limit.mjs';
import { ownerRequest } from '../../../src/auth.mjs';
import { createAssistant, createService } from '../../../src/assistant.mjs';
import { dispatchWorkflow, validateLead } from '../../../src/workflow.mjs';
import { getIntake } from '../../../src/runtime.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  if (!ownerRequest(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  return Response.json({ ...getIntake().snapshot(), mode: process.env.DEMO_MODE === 'true' ? 'demo' : 'openai' }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  if (request.headers.get('origin') && request.headers.get('origin') !== `${new URL(request.url).protocol}//${request.headers.get('host') || new URL(request.url).host}`) {
    return Response.json({ error: 'Origin not allowed' }, { status: 403 });
  }
  try {
    const text = await request.text();
    if (Buffer.byteLength(text) > 8192) return Response.json({ error: 'Request too large.' }, { status: 413 });
    const body = JSON.parse(text);
    if (!body || typeof body !== 'object') throw new Error('Invalid request');
    if (['review', 'sync', 'update-request'].includes(body.action) && !ownerRequest(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (['faq', 'lead'].includes(body.action) && !allowPublicRequest()) return Response.json({ error: 'The demo is busy. Please try again in a minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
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
