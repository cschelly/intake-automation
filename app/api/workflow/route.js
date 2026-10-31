import { getIntake } from '../../../src/runtime.mjs';
import { createAssistant } from '../../../src/assistant.mjs';
import { authorized, workflowStep } from '../../../src/workflow.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request) {
  if (!authorized(request.headers.get('x-workflow-token'), process.env.WORKFLOW_TOKEN)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { step, state } = await request.json();
    return Response.json(await workflowStep(step, state, getIntake(), createAssistant()));
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}
