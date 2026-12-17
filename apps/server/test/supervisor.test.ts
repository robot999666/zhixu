import assert from 'node:assert/strict';
import test from 'node:test';
import { loginResponseSchema, snapshotSchema } from '@night/shared';
import { buildServer } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { buildWorkflow, initialStoryState, type EngineInput } from '../src/story/index.js';
import { chapter, parts } from '../src/story/editions.js';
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

test('仅等候的回合不调模型，正常行动走裁决、审校、修订和旁白', async t => {
  const password = 'local supervisor test only';
  const hash = await hashPassword(password);
  const roles = parts('line-two', 2).map(p => p.id);
  const accounts = [...roles, 'fixture-3', 'fixture-4', 'fixture-5']
    .map(id => ({ id, name: id, username: id, ...hash }));
  const sent: string[] = [];
  const entries = (item: number) => ({
    entries: [
      { roleId: roles[0], intent: 'inspect', item, observation: '' },
      { roleId: roles[1], intent: 'unclear', item: -1, observation: '' },
    ],
  });
  const queued = [
    entries(0), { violations: [{ dimension: 'fact_consistency', diagnosis: '改查车窗' }] },
    entries(1), { violations: [] }, { line: '车窗上映出一阵灯光。' }, { quest: null },
  ];
  const { app, tick } = buildServer({
    databasePath: ':memory:', accounts, mode: 'llm', automaticTicks: false,
    resolveModel: async () => assert.fail('该剧本不应调用旧版裁决器'),
    modelOptions: {
      baseUrl: 'https://example.invalid', apiKey: 'fixture', model: 'fixture',
      fetch: async (_, init) => {
        sent.push(String(init?.body));
        assert(queued.length);
        return Response.json({ choices: [{ message: { content: JSON.stringify(queued.shift()) } }] });
      },
    },
  });
  t.after(() => app.close());
  const tokens: string[] = [];
  async function request(user: number, path: string, payload?: object, status = 200) {
    const response = await app.inject({
      url: '/api/v1' + path, method: payload ? 'POST' : 'GET', payload,
      headers: { 'X-Zhixu-Client-Version': '1.4.0', ...(tokens[user] ? { authorization: 'Bearer ' + tokens[user] } : {}) },
    });
    assert.equal(response.statusCode, status, response.body);
    return response.json();
  }
  for (const [i, username] of roles.entries())
    tokens.push(loginResponseSchema.parse(await request(i, '/auth/login', { username, password })).token);
  const room = snapshotSchema.parse(await request(0, '/rooms', { capacity: 2 }, 201));
  const path = '/rooms/' + room.id;
  await request(0, path + '/script', { scriptId: 'line-two' });
  await request(1, '/rooms/join', { code: room.code });
  for (const [i, roleId] of roles.entries()) await request(i, path + '/role', { roleId });
  await request(0, path + '/start', {});
  const action = '辨认玻璃上的影子';
  for (const turn of [1, 2]) {
    for (const i of [0, 1]) await request(i, path + '/action', {
      turn, requestId: 'supervisor-' + turn + '-' + i, text: turn === 1 || i === 1 ? '等待' : action,
    });
    await tick();
    assert.equal(snapshotSchema.parse(await request(0, path)).turn, turn + 1);
    assert.equal(sent.length, turn === 1 ? 0 : 6);
  }
  assert.match(sent[2], /改查车窗/u);
  assert(!sent[4].includes(action));
  assert.equal(queued.length, 0);
});

test('旁白异常时提交已通过审校的规则结果和回合轨迹', async () => {
  const roleId = parts('line-two', 2)[0].id;
  const input: EngineInput = {
    state: { ...initialStoryState(), chapter: chapter('line-two', 2) },
    turnNumber: 1, actions: [{ roleId, text: '观察车窗' }],
  };
  const replies = [
    { entries: [{ roleId, intent: 'inspect', item: 1, observation: '' }] }, { violations: [] },
  ];
  const supervisor = new TurnSupervisor(buildWorkflow({ modelOptions: {
    baseUrl: 'https://example.invalid', apiKey: 'fixture', model: 'fixture',
    fetch: async () => {
      if (!replies.length) throw new Error('local narration failure');
      return Response.json({ choices: [{ message: { content: JSON.stringify(replies.shift()) } }] });
    },
  } }));
  const result = await supervisor.runModel(input, supervisor.plan(input, 'llm', Date.now()), () => true, Date.now);
  assert.equal(result.mode, 'model');
  assert(result.downgradeReason);
  assert.deepEqual(result.state.chapter?.known[roleId], [1]);
  assert.deepEqual(result.trace?.stages, ['adjudicate', 'critique', 'settle', 'narrate']);
  assert.deepEqual(result.trace?.requests, { referee: 2, narration: 1 });
});
