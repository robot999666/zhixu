import assert from 'node:assert/strict';
import test from 'node:test';
import { loginResponseSchema, snapshotSchema } from '@night/shared';
import { buildServer } from '../src/app.js';
import { hashPassword } from '../src/auth.js';

test('房主看板实时读取结算阶段，且不暴露玩家行动原文', async t => {
  const password = 'local dashboard fixture';
  const hash = await hashPassword(password);
  const accounts = ['host', 'guest', 'outsider', 'unused-4', 'unused-5'].map(id => ({
    id, username: id, name: id, ...hash,
  }));
  let enter!: () => void;
  let release!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const paused = new Promise<void>(resolve => { release = resolve; });
  let adjudications = 0;
  const server = buildServer({
    accounts, databasePath: ':memory:', mode: 'llm', automaticTicks: false,
    resolveModel: async () => assert.fail('午夜档案室应使用 v3 裁决'),
    adjudicateV3: async (input, gate) => {
      assert.notEqual(await gate?.({ phase: 'referee', number: 1 }), false);
      if (++adjudications === 1) {
        enter();
        await paused;
      }
      return {
        usage: null,
        downgradeReason: null,
        entries: input.actions.filter(action => action.text !== null).map(action => ({
          roleId: action.roleId,
          source: 'model' as const,
          understood: '核对档案',
          outcome: 'partial' as const,
          privateText: '你确认了一处尚未公开的纸面痕迹。',
          publicBeat: '',
          learnedFactIds: [],
          gainedEvidenceIds: [],
          moveTo: null,
          decision: null,
          irreversible: false,
          observation: null,
        })),
      };
    },
    critic: {
      name: 'fixture', role: 'critique',
      async run() {
        return { value: { violated: false, violations: [] }, source: 'fallback', downgradeReason: null };
      },
    },
    narrateV3: async () => ({ text: null, usage: null, downgradeReason: null }),
  });
  t.after(async () => {
    release();
    await server.app.close();
  });
  const tokens: string[] = [];
  async function request(user: number, path: string, payload?: object, status = 200) {
    const response = await server.app.inject({
      method: payload ? 'POST' : 'GET',
      url: '/api/v1' + path,
      payload,
      headers: {
        'X-Zhixu-Client-Version': '1.3.0',
        ...(tokens[user] ? { authorization: 'Bearer ' + tokens[user] } : {}),
      },
    });
    assert.equal(response.statusCode, status, response.body);
    return response.json();
  }
  for (let i = 0; i < 3; i++) {
    tokens.push(loginResponseSchema.parse(await request(i, '/auth/login', {
      username: accounts[i].username, password,
    })).token);
  }
  const room = snapshotSchema.parse(await request(0, '/rooms', { capacity: 2 }, 201));
  const path = '/rooms/' + room.id;
  await request(0, path + '/script', { scriptId: 'midnight-archive' });
  await request(1, '/rooms/join', { code: room.code });
  await request(0, path + '/role', { roleId: 'archivist' });
  await request(1, path + '/role', { roleId: 'reporter' });
  await request(0, path + '/start', {});

  const privateAction = '我独自检查封条背面的特定折痕。';
  await request(0, path + '/action', { turn: 1, requestId: 'monitor-0', text: privateAction });
  await request(1, path + '/action', { turn: 1, requestId: 'monitor-1', text: '等待' });
  const settling = server.tick();
  await Promise.race([entered, settling.then(() => assert.fail('未进入预期的裁决阶段'))]);

  const monitorPath = '/monitor/rooms/' + room.id;
  await request(2, monitorPath, undefined, 404);
  const observed = await request(0, monitorPath);
  assert.equal(observed.phase, 'RESOLVING');
  assert.equal(observed.live.turn, 1);
  assert(observed.live.stages.includes('adjudicate'));
  assert.equal(observed.live.requests.referee, 1);
  assert(!JSON.stringify(observed).includes(privateAction));

  release();
  await settling;
  const persisted = await request(0, monitorPath);
  assert.equal(persisted.live, null);
  assert.equal(persisted.turns.length, 1);
  assert(persisted.turns[0].stages.includes('settle'));
  assert(!JSON.stringify(persisted).includes(privateAction));
});
