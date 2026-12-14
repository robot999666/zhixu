import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWorkflow } from '../src/story/pipelines.js';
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

test('the production V3 workflow sends only adjudication and narration requests', async () => {
  const requests: string[] = [];
  const attemptPhases: string[] = [];
  const narration = '林在灯下把拓片和封条并排摆好。';
  const fetch: typeof globalThis.fetch = async (_url, init) => {
    const request = JSON.parse(String(init?.body));
    const schema = request.response_format.json_schema.name;
    requests.push(schema);
    if (schema === 'midnight_narrative_v3') {
      return response({ entries: [{
        roleId: 'archivist', understood: '比较封条', outcome: 'accept',
        privateText: '你可以查看拓片，但不能替另一人作决定。',
        publicBeat: '林比对了封条和拓片。',
        learnedFactIds: ['F3'], gainedEvidenceIds: [], moveTo: null,
        decision: null, irreversible: false, observation: null,
      }] });
    }
    assert.equal(schema, 'midnight_scene_v3');
    return response({ text: narration });
  };
  const engineInput = input();
  engineInput.actions = engineInput.actions.slice(0, 1);
  const workflow = buildWorkflow({
    adjudicateV3: createV3Adjudicator({ ...options, fetch }),
    narrateV3: createV3Narrator({ ...options, fetch }),
  });
  const result = await workflow.pipelineFor(engineInput).run(engineInput, ({ phase }) => {
    attemptPhases.push(phase);
  });

  assert.equal(result.mode, 'model');
  assert.equal(result.publicText, narration);
  assert.deepEqual(result.usage, { inputTokens: 200, outputTokens: 100 });
  assert.deepEqual(requests, ['midnight_narrative_v3', 'midnight_scene_v3']);
  assert.deepEqual(attemptPhases, ['referee', 'narration']);
});

test('the production V3 workflow falls back when the adjudication provider fails', async () => {
  const requests: string[] = [];
  const fetch: typeof globalThis.fetch = async (_url, init) => {
    const request = JSON.parse(String(init?.body));
    requests.push(request.response_format.json_schema.name);
    return new Response(null, { status: 503 });
  };
  const engineInput = input();
  const workflow = buildWorkflow({
    adjudicateV3: createV3Adjudicator({ ...options, fetch }),
    narrateV3: createV3Narrator({ ...options, fetch }),
  });
  const result = await workflow.pipelineFor(engineInput).run(engineInput, () => true);

  assert.equal(result.mode, 'fallback');
  assert.equal(result.downgradeReason, 'provider_http_error');
  assert.deepEqual(requests, ['midnight_narrative_v3', 'midnight_narrative_v3']);
});
