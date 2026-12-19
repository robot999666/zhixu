import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWorkflow, initialStoryState, type EngineInput } from '../src/story/index.js';
import { TurnSupervisor } from '../src/story/supervisor.js';

test('总控区分等待和复合动作，过期后丢弃迟到的模型裁决', async () => {
  let now = Date.now();
  const deadlineAt = now + 5000;
  const marker = '核对私密旧账';
  const input: EngineInput = {
    state: initialStoryState(), turnNumber: 1, deadlineAt,
    actions: [{ roleId: 'archivist', text: '等待，' + marker, confirmed: true }],
  };
  const local = buildWorkflow({}).pipelineFor(input);
  const supervisor = new TurnSupervisor(buildWorkflow({
    async resolveModel(game, gate) {
      assert.notEqual(await gate?.({ phase: 'referee', number: 1 }), false);
      now = deadlineAt;
      assert.equal(await gate?.({ phase: 'referee', number: 2 }), false);
      return { ...local.runMock(game), publicText: '迟到的裁决', usage: { inputTokens: 10, outputTokens: 3 } };
    },
  }));
  const idle = { ...input, actions: [{ roleId: 'archivist', text: '我先等待。' }] };
  assert.equal(supervisor.plan(idle, 'llm', now).route, 'idle');
  const plan = supervisor.plan(input, 'llm', now);
  assert.equal(plan.route, 'model');
  assert.equal(supervisor.plan(input, 'mock', now).route, 'mock');
  const quota = supervisor.runLocal(input, plan, 'daily_limit');
  assert.equal(quota.trace?.route, 'daily_limit');
  assert.match(quota.publicText, /今日模型额度/u);
  const result = await supervisor.runModel(input, plan, () => true, () => now);
  assert.equal(result.downgradeReason, 'turn_deadline');
  assert(!result.publicText.includes('迟到的裁决'));
  assert.deepEqual(result.usage, { inputTokens: 10, outputTokens: 3 });
  assert.deepEqual(result.trace?.requests, { referee: 1, narration: 0 });
  assert.deepEqual(result.trace?.actions, { submitted: 1, waiting: 0, confirmed: 1 });
  assert(!JSON.stringify(result.trace).includes(marker));
  assert.equal(supervisor.plan(input, 'llm', now).route, 'deadline');
});
