import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWorkflow, initialStoryState } from '../src/story/index.js';
import { chapter, parts } from '../src/story/editions.js';
import { createHarness } from '../src/story/harness.js';
import { initialV3 } from '../src/story/v3-state.js';

test('Harness rejects out-of-order events and stops before narration at an ending', () => {
  const h = createHarness();
  assert.throws(() => h.advance({ type: 'narrated' }));
  h.advance({ type: 'actions_collected' }).advance({ type: 'resolved' }).advance({ type: 'review_failed' });
  assert.equal(h.phase(), 'resolving');
  h.advance({ type: 'resolved' }).advance({ type: 'review_passed', endingId: 'E1' });
  assert.deepEqual(h.checkEnding(), { reached: true, endingId: 'E1' });
  assert.throws(() => h.advance({ type: 'narrated' }));
});

for (const id of ['line-two', 'reunion'] as const) {
  test(id + ' · 审校纠偏、计费、旁白隔离和审校失败降级', async () => {
    const roleId = parts(id, 2)[0].id;
    const input = {
      state: { ...initialStoryState(), chapter: chapter(id, 2) },
      turnNumber: 1,
      actions: [{ roleId, text: id === 'line-two' ? '辨认玻璃上的影子' : '查看夹层里的牛皮纸套' }],
    };
    const rejected = { violations: [{ dimension: 'fact_consistency', diagnosis: '更正目标' }] };
    const queue: unknown[] = [
      { entries:[{roleId, intent:'inspect',item:0,observation:''}] },
      rejected,
      { entries:[{roleId, intent:'inspect',item:1,observation:''}] },
      { violations: [] },
      { line: '走廊传来一阵轻微的脚步声。' },
    ];
    const requests: string[] = [];
    const flow = buildWorkflow({
      modelOptions: {
        baseUrl: 'https://example.invalid',
        apiKey: 'test',
        model: 'test',
        fetch: async (_, init) => {
          requests.push(String(init?.body));
          return Response.json({
            choices: [{ message: { content: JSON.stringify(queue.shift()) } }],
            usage: { prompt_tokens: 10, completion_tokens: 3 },
          });
        },
      },
    });
    const p = flow.pipelineFor(input);
    const phases: string[] = [];
    const result = await p.run(input, ({ phase }) => {
      phases.push(phase);
      return true;
    });
    assert.equal(result.mode, 'model');
    assert.deepEqual(phases, ['referee', 'referee', 'referee', 'referee', 'narration']);
    assert.deepEqual(result.trace?.stages, ['adjudicate', 'critique', 'adjudicate', 'critique', 'settle', 'narrate']);
    assert.match(requests[2], /更正目标/);
    assert(!requests[4].includes(input.actions[0].text));
    assert.deepEqual(result.state.chapter?.known[roleId], [1]);
    assert.deepEqual(result.usage, { inputTokens: 50, outputTokens: 15 });
    queue.push({ entries:[{roleId, intent:'inspect',item:0,observation:''}] }, rejected,
      { entries:[{roleId, intent:'inspect',item:0,observation:''}] }, rejected,
      { entries:[{roleId, intent:'inspect',item:0,observation:''}] }, rejected);
    const fallback = await p.run(input, () => true);
    assert.equal(fallback.mode, 'fallback');
    assert.deepEqual(fallback.state, p.runMock(input).state);
    assert.equal(requests.length, 11);
    assert.equal(fallback.trace?.revisions, 2);
    queue.push({ entries:[{roleId, intent:'inspect',item:1,observation:''}] }, { violations: [] },
      { line: '她把录音笔举到耳边，听见了一声轻响。' });
    const invented = await p.run(input, () => true);
    assert(!invented.publicText.includes('录音笔'));
    assert.equal(invented.downgradeReason, 'invalid_narration_output');
  });
}
test('午夜档案室 · 未通过复审的裁决不可落库', async () => {
  const input = {
    state: { ...initialStoryState(), v3: initialV3(['archivist', 'reporter']) },
    turnNumber: 1,
    actions: [
      { roleId: 'archivist', text: '检查封条' },
      { roleId: 'reporter', text: '等待' },
    ],
  };
  let calls = 0;
  const pipeline = buildWorkflow({
    adjudicateV3: async (_, __, feedback) => {
      if (calls++) assert.equal(feedback?.[0].dimension, 'privacy_leak');
      return {
        entries: [
          {
            roleId: 'archivist',
            source: 'model',
            understood: '查看',
            outcome: 'accept',
            privateText: '查看',
            publicBeat: '不应公开',
            learnedFactIds: [],
            gainedEvidenceIds: [],
            moveTo: null,
            decision: null,
            irreversible: false,
            observation: null,
          },
        ],
        usage: null,
        downgradeReason: null,
      };
    },
    critic: {
      name: 'test',
      role: 'critique',
      async run() {
        return {
          source: 'model',
          downgradeReason: null,
          value: { violated: true, violations: [{ dimension: 'privacy_leak', diagnosis: '保密' }] },
        };
      },
    },
  }).pipelineFor(input);
  const result = await pipeline.run(input, () => true);
  assert.equal(calls, 3);
  assert.equal(result.trace?.rejected.length, 3);
  assert.equal(result.mode, 'fallback');
  assert(!result.publicText.includes('不应公开'));
});
