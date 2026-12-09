import assert from 'node:assert/strict';
import test from 'node:test';
import { createV3Adjudicator, createV3Narrator } from '../src/story/v3-model.js';
import { settleV3 } from '../src/story/v3-rules.js';
import { initialV3 } from '../src/story/v3-state.js';
import { initialStoryState, type EngineInput } from '../src/story/rules.js';

const options = {
  baseUrl: 'https://example.invalid/compatible-mode/v1',
  apiKey: 'fixture',
  model: 'fixture',
  jsonMode: 'schema' as const,
};

function input(): EngineInput {
  return {
    state: { ...initialStoryState(), v3: initialV3(['archivist', 'reporter']) },
    turnNumber: 1,
    actions: [
      { roleId: 'archivist', text: '我把封条和旧拓片并排举到灯下，比较墨点方向。' },
      { roleId: 'reporter', text: '我去阅览室核对借阅凭条上的编号。' },
    ],
  };
}

function response(body: unknown) {
  return Response.json({
    choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(body) } }],
    usage: { prompt_tokens: 100, completion_tokens: 50 },
  });
}

test('v1 adjudication understands free actions and filters protected facts', async () => {
  const engineInput = input();
  const adjudicate = createV3Adjudicator({ ...options, fetch: async () => response({ entries: [
    {
      roleId: 'archivist', understood: '比较封条与留档拓片的墨点方向', outcome: 'accept',
      privateText: '两张红纸的墨点方向相异，柜上的封条不是最初那张。',
      publicBeat: '林把旧拓片和柜门封条并排放在灯下。',
      learnedFactIds: ['F3', 'F11'], gainedEvidenceIds: ['seal-rubbing'], moveTo: null,
      decision: null, irreversible: false, observation: null,
    },
    {
      roleId: 'reporter', understood: '在阅览室核对借阅凭条编号', outcome: 'accept',
      privateText: '调阅编号在公开目录里能对上，来源的身份仍然不需要出现。',
      publicBeat: '周在阅览桌边复核了一张临时借阅凭条。',
      learnedFactIds: ['F13'], gainedEvidenceIds: [], moveTo: 'reading',
      decision: null, irreversible: false, observation: null,
    },
  ] }) });
  const interpretation = await adjudicate(engineInput);
  assert.equal(interpretation.downgradeReason, null);
  assert.equal(interpretation.entries[0].learnedFactIds.includes('F3'), true);
  assert.equal(interpretation.entries[0].learnedFactIds.includes('F11'), false);
  const settled = settleV3(engineInput, 'model', null, interpretation);
  assert.ok(settled.state.v3?.world.facts.F3);
});

test('v1 narrator turns confirmed beats into grounded prose', async () => {
  const narrate = createV3Narrator({ ...options, fetch: async (_url, init) => {
    const request = JSON.parse(String(init?.body));
    const payload = JSON.parse(request.messages.at(-1).content);
    assert.deepEqual(payload.publicBeats, ['柜门封条与留档墨点方向不同。']);
    return response({ text: '应急灯把柜门照成一块暗绿色。两张红纸被并排压平，墨点一左一右，谁都没有先说话。' });
  } });
  const result = await narrate({
    act: 2, turn: 1, publicBeats: ['柜门封条与留档墨点方向不同。'], isEnding: false,
  });
  assert.match(result.text ?? '', /两张红纸/u);
  assert.equal(result.downgradeReason, null);
});
