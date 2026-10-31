import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssistant, createService } from '../src/assistant.mjs';
import { createIntake } from '../src/intake.mjs';

const response = (name, args) => ({ status: 'completed', output: [{ type: 'function_call', name, arguments: JSON.stringify(args) }] });
test('live requests force strict mini-model tool calls and validate returned content', async () => {
  const requests = [];
  const assistant = createAssistant({ apiKey: 'test-only', demo: false, fetchImpl: async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(options.body); requests.push(body);
    const name = body.tools[0].name;
    return Response.json(response(name, name === 'record_faq_answer' ? { answer: 'Supplies are included.' } : { text: 'Thanks for your inquiry.' }));
  } });
  assert.equal(await assistant.answer('Supplies?'), 'Supplies are included.');
  assert.equal(await assistant.draft({ name: 'Alex', details: 'Deep clean' }), 'Thanks for your inquiry.');
  for (const body of requests) {
    assert.equal(body.model, 'gpt-4.1-mini');
    assert.equal(body.tools[0].strict, true);
    assert.equal(body.tools[0].parameters.additionalProperties, false);
    assert.equal(body.tool_choice.name, body.tools[0].name);
    assert.equal(body.parallel_tool_calls, false);
    assert.equal(body.store, false);
  }
});

test('malformed, incomplete, unauthorized and multiple tool calls are rejected', async () => {
  for (const payload of [response('send_message', { answer: 'Sent!' }), response('record_faq_answer', { answer: '', approved: true }), { status: 'incomplete', output: [] }, { status: 'completed', output: [] }, { status: 'completed', output: [{ type: 'function_call', name: 'record_faq_answer', arguments: '{bad' }] }, { status: 'completed', output: [...response('record_faq_answer', { answer: 'Yes' }).output, ...response('record_faq_answer', { answer: 'No' }).output] }]) {
    const assistant = createAssistant({ apiKey: 'test-only', demo: false, fetchImpl: async () => Response.json(payload) });
    await assert.rejects(assistant.answer('Supplies?'), /OpenAI/);
  }
  await assert.rejects(createAssistant({ apiKey: '', demo: false }).answer('Supplies?'), /OPENAI_API_KEY/);
});

test('failed generation keeps the lead; duplicate retry queues exactly one pending draft', async t => {
  const intake = createIntake({ sync: async () => {} }); t.after(() => intake.close());
  let attempts = 0;
  const service = createService(intake, { draft: async () => { if (++attempts === 1) throw new Error('timeout'); return 'Thanks!'; } });
  const input = { name: 'Alex', email: 'alex@example.com' };
  assert.ok((await service.lead(input)).draftError);
  assert.equal(intake.snapshot().leads.length, 1);
  const retried = await service.lead(input);
  assert.equal(retried.duplicate, true);
  assert.equal(retried.draft.state, 'pending_approval');
  await service.lead(input);
  assert.equal(attempts, 2);
  assert.equal(intake.snapshot().drafts.length, 1);
});
