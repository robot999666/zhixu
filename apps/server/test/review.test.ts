import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWorkflow, initialStoryState } from '../src/story/index.js';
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
