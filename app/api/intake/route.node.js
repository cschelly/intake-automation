import { intakeAction, readWorkspace } from '../../../src/api.mjs';
import { getIntake } from '../../../src/runtime.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = request => readWorkspace(request, { getIntake });
export const POST = request => intakeAction(request, { getIntake });
