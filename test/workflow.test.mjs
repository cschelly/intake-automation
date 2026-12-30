import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workflowStep, authorized } from '../src/workflow.mjs';
import { createIntake } from '../src/intake.mjs';
import { createAssistant } from '../src/assistant.mjs';
import { POST } from '../app/api/workflow/route.node.js';

test('workflow stages answer FAQs and queue deduplicated drafts without approval', async t => {
  const intake = createIntake({ sync: async () => {} }); t.after(() => intake.close());
  const assistant = createAssistant({ demo: true });
  const run = async input => {
    let state = { input };
    for (const step of ['faq', 'capture', 'draft', 'queue', 'export']) state = await workflowStep(step, state, intake, assistant);
    return state;
  };
  assert.match((await run({ action: 'faq', question: 'Supplies?' })).answer, /included/);
  const input = { action: 'lead', name: 'Alex', email: 'alex@example.com', details: 'Deep clean' };
  const first = await run(input), second = await run(input);
  assert.equal(first.draft.state, 'pending_approval');
  assert.equal(second.duplicate, true);
  assert.equal(first.draft.id, second.draft.id);
  await assert.rejects(run({ action: 'review' }), /Invalid workflow action/);
  assert.equal(intake.snapshot().events.filter(event => event.type === 'draft.pending_approval').length, 1);
});

test('callback rejects unauthenticated requests and workflow has no send/approve node', async () => {
  assert.equal(authorized('x', 'x'), true);
  assert.equal(authorized('', ''), false);
  assert.equal(authorized('wrong', 'expected'), false);
  assert.equal((await POST(new Request('http://localhost/api/workflow', { method: 'POST', body: '{}' }))).status, 401);
  const workflow = JSON.parse(readFileSync(new URL('../workflows/intake.json', import.meta.url)));
  assert.equal(workflow.nodes[0].parameters.authentication, 'headerAuth');
  assert.equal(workflow.nodes.length, 7);
  assert.ok(workflow.nodes.every(node => ['n8n-nodes-base.webhook', 'n8n-nodes-base.httpRequest', 'n8n-nodes-base.respondToWebhook'].includes(node.type)));
  for (let i = 0; i < workflow.nodes.length - 1; i++) assert.equal(workflow.connections[workflow.nodes[i].name].main[0][0].node, workflow.nodes[i + 1].name);
});
