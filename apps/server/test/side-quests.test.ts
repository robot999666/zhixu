import assert from 'node:assert/strict';
import test from 'node:test';
import { loginResponseSchema, recapSchema, snapshotSchema } from '@night/shared';
import { buildServer } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { advanceWorld, emptyWorld, worldView } from '../src/story/world.js';
import { joinQuestCommands, mainQuestInput, sideInput, questReceipts } from '../src/story/side-quests.js';
import { initialStoryState, type EngineInput } from '../src/story/index.js';

const signedPlan = {
  completion: '把得到的形状与桌面的格线对照',
  clue: '留下了不同方向的格线',
  followUp: '比对窗边的方格纸',
};

test('支线信息按角色投影，私密支线拒绝越权加入和直接完成', () => {
  const actor = 'archivist', guest = 'reporter';
  const world = advanceWorld(emptyWorld(), 1, [actor, guest], [
    { op: 'propose', id: 'quest-1', title: '灯下印记', objective: '看清格线',
      actor, audience: [actor], ttl: 3, requires: [], plan: signedPlan },
    { op: 'approve', id: 'quest-1', note: '通过' },
  ]);
  const input: EngineInput = {
    state: { ...initialStoryState(), dynamic: world }, turnNumber: 2,
    actions: [{ roleId: guest, text: '加入支线 #quest-1', confirmed: true }],
  };
  assert.deepEqual(joinQuestCommands(input), []);
  assert.equal(mainQuestInput(input).actions[0].text, null);
  assert.equal(worldView(world, guest)?.events.length, 0);
  assert(!JSON.stringify(worldView(world, actor)).includes(signedPlan.clue));
  assert(!JSON.stringify(worldView(world, actor)).includes(signedPlan.completion));
  assert.throws(() => advanceWorld(world, 2, [actor, guest], [{ op: 'finish_quest', id: 'quest-1', role: guest }]));
  const done = advanceWorld(world, 2, [actor, guest], [{ op: 'finish_quest', id: 'quest-1', role: actor }]);
  assert.equal(worldView(done, actor)?.events[0].followUp, signedPlan.followUp);
  assert(!JSON.stringify(worldView(done, actor)).includes(signedPlan.completion));
});

test('从自由行动生成不同支线，审查后多人参与、完成并开放后续调查', async t => {
  const password = 'test local side quest demo only';
  const hash = await hashPassword(password);
  const roles = ['archivist', 'reporter'];
  const accounts = [...roles, 'fixture-3', 'fixture-4', 'fixture-5'].map(id => ({ id, name: id, username: id, ...hash }));
  const requests: string[] = [];
  let reviewCount = 0;
  let rejectAll = false;
  const { app, tick } = buildServer({
    databasePath: ':memory:', accounts, mode: 'llm', automaticTicks: false,
    resolveModel: async () => assert.fail('旧版裁判不适用'),
    adjudicateV3: async (input, gate) => {
      assert.notEqual(await gate?.({ phase: 'referee', number: 1 }), false);
      return {
        usage: null, downgradeReason: null,
        entries: input.actions.filter(a => a.text !== null).map(a => ({
          roleId: a.roleId, source: 'model', understood: '尝试检查', outcome: 'partial',
          publicBeat: '', privateText: '暂时没有确认新的关键证据。',
          moveTo: null, learnedFactIds: [], gainedEvidenceIds: [], decision: null,
          observation: null, irreversible: false,
        })),
      };
    },
    critic: { name: 'fixture', role: 'critique', async run() {
      return { value: { violated: false, violations: [] }, source: 'fallback', downgradeReason: null };
    } },
    narrateV3: async () => ({ text: null, usage: null, downgradeReason: null }),
    modelOptions: {
      baseUrl: 'https://example.invalid', apiKey: 'test', model: 'test', jsonMode: 'schema',
      fetch: async (_, init) => {
        const payload = JSON.parse(String(init?.body));
        const task: string = payload.response_format.json_schema.name;
        const facts = JSON.parse(payload.messages[1].content);
        requests.push(task);
        let reply: object;
        if (task === 'story_director') {
          const title = facts.prior ? '窗边的方格纸' : facts.action.includes('压痕') ? '纸上的压痕' : '叠起的杯垫';
          reply = { quest: { title, objective: '把发现的形状与桌面的格线对照', ttl: 3, plan: signedPlan } };
        } else if (task === 'side_quest_critic') {
          reviewCount++;
          reply = { violations: rejectAll ? ['privacy_leak'] : reviewCount === 1 ? ['world_boundary'] : [] };
        } else if (task === 'side_quest_progress') {
          reply = { status: facts.action.includes('格线') ? 'complete' : 'none' };
        } else {
          assert.fail('unexpected task ' + task);
        }
        return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] });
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
  async function create() {
    const room = snapshotSchema.parse(await request(0, '/rooms', { capacity: 2 }, 201));
    const path = '/rooms/' + room.id;
    await request(0, path + '/script', { scriptId: 'midnight-archive' });
    await request(1, '/rooms/join', { code: room.code });
    for (const [i, roleId] of roles.entries()) await request(i, path + '/role', { roleId });
    await request(0, path + '/start', {});
    return path;
  }
  async function play(path: string, turn: number, primary: string, teammate = '等待', guestQuest?: string) {
    for (const [i, text] of [primary, teammate].entries())
      await request(i, path + '/action', { turn, requestId: 'questfixture-' + turn + '-' + i, text, ...(i === 1 && guestQuest ? { quest: guestQuest } : {}) });
    await tick();
    return snapshotSchema.parse(await request(0, path));
  }
  const path = await create();
  const started = await play(path, 1, '我用铅笔检查登记页上的压痕');
  assert.deepEqual(requests, ['story_director', 'side_quest_critic', 'story_director', 'side_quest_critic']);
  const quest = started.dynamicWorld!.events[0];
  assert.equal(quest.title, '纸上的压痕');
  const monitor = await request(0, '/monitor/rooms/' + started.id);
  assert.equal(monitor.quests[0].title, quest.title);
  assert.deepEqual(monitor.turns[0].rejected, [['world_boundary']]);
  assert(monitor.turns[0].stages.includes('quest_critique'));
  const projection = JSON.stringify(monitor);
  assert(!projection.includes(signedPlan.completion));
  assert(!projection.includes(signedPlan.clue));
  assert(!projection.includes('我用铅笔检查登记页上的压痕'));
  assert.equal(quest.status, 'active');
  assert.deepEqual(quest.participants, ['archivist']);
  assert(!JSON.stringify(started.dynamicWorld).includes(signedPlan.followUp));
  assert.equal(snapshotSchema.parse(await request(1, path)).dynamicWorld?.events[0].id, quest.id);
  const joined = await play(path, 2, '继续调查刚才发现的东西', '我观察窗口的灯光', '加入支线 #' + quest.id);
  assert.equal(joined.dynamicWorld?.events[0].status, 'active');
  assert.deepEqual(joined.dynamicWorld?.events[0].participants, roles);
  const guest = snapshotSchema.parse(await request(1, path));
  assert.equal(guest.history.at(-1)?.ownAction, '我观察窗口的灯光');
  assert.match(guest.history.at(-1)?.ownResult?.text ?? '', /调查 · /u);
  assert.match(snapshotSchema.parse(await request(1, path)).history.at(-1)?.ownResult?.text ?? '', /已加入调查/u);
  const attempts = requests.length;
  const done = await play(path, 3, '继续调查刚才发现的东西，顺着压痕比对桌面格线',
    '调查支线 #' + quest.id + '：核对压痕与纸上格线');
  assert.deepEqual(requests.slice(attempts), ['side_quest_progress']);
  assert.equal(done.dynamicWorld?.events[0].status, 'completed');
  assert.deepEqual(done.dynamicWorld?.events[0].clues, [signedPlan.clue]);
  assert.equal(done.dynamicWorld?.events[0].followUp, signedPlan.followUp);
  assert.match(done.history.at(-1)?.ownResult?.text ?? '', /调查已完成/u);
  const continued = await play(path, 4, '追查支线 #' + quest.id + '：比对窗边的方格纸');
  assert.equal(continued.dynamicWorld?.events[1].title, '窗边的方格纸');
  assert.deepEqual(continued.dynamicWorld?.events[1].requires, [quest.id]);
  for (let turn = 5; turn <= 6; turn++) await play(path, turn, '等待');
  assert.match(recapSchema.parse(await request(1, path + '/recap')).epilogue ?? '', /纸上的压痕/u);
  const other = await create();
  rejectAll = true;
  const rejected = await play(other, 1, '我观察桌角叠起的杯垫');
  assert.deepEqual(rejected.dynamicWorld?.events, []);
  rejectAll = false;
  const different = await play(other, 2, '我观察桌角叠起的杯垫');
  assert.equal(different.dynamicWorld?.events[0].title, '叠起的杯垫');
});

test('两回合支线允许下一轮加入、再下一轮完成，主线确认与调查相互隔离', () => {
  const roles = ['archivist', 'reporter'];
  const world = advanceWorld(emptyWorld(), 1, roles, [
    { op: 'propose', id: 'q', title: '灯下印记', objective: '核对格线', actor: roles[0],
      audience: 'public', ttl: 2, requires: [], plan: signedPlan },
    { op: 'approve', id: 'q', note: '通过' },
  ]);
  const input: EngineInput = { state: { ...initialStoryState(), dynamic: world }, turnNumber: 2,
    actions: [{ roleId: roles[1], text: '提交原件', confirmed: true, quest: '加入支线 #q' }] };
  assert.deepEqual(mainQuestInput(input).actions, [{ roleId: roles[1], text: '提交原件', confirmed: true }]);
  assert.deepEqual(sideInput(input).actions, [{ roleId: roles[1], text: '加入支线 #q' }]);
  const joined = advanceWorld(world, 2, roles, joinQuestCommands(sideInput(input)));
  assert.equal(joined.events[0].status, 'active');
  const action = { ...input, turnNumber: 3, state: { ...input.state, dynamic: joined },
    actions: [{ roleId: roles[1], text: '调查支线 #q：核对格线' }] };
  assert.equal(questReceipts(action, action.state, [])[0].result.kind, 'defer');
  assert.equal(advanceWorld(joined, 3, roles, []).events[0].status, 'expired');
  assert.equal(advanceWorld(joined, 3, roles, [{ op: 'finish_quest', role: roles[1], id: 'q' }])
    .events[0].status, 'completed');
});
