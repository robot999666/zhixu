import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loginResponseSchema, snapshotSchema } from '@night/shared';
import { buildServer } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { parts } from '../src/story/editions.js';

test('房主看板实时读取执行节点，结算后保存统计且不暴露行动原文', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'zhixu-monitor-'));
  const file = join(dir, 'game.db');
  const password = 'local dashboard fixture';
  const hash = await hashPassword(password);
  const accounts = Array.from({ length: 5 }, (_, i) => ({
    id: 'test' + i, username: 'test' + i, name: '测试' + i, ...hash,
  }));
  const roles = parts('line-two', 2).map(role => role.id);
  let enter!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const paused = new Promise<void>(resolve => { release = resolve; });
  const entries = { entries: [
    { roleId: roles[0], intent: 'inspect', item: 0, observation: '' },
    { roleId: roles[1], intent: 'unclear', item: -1, observation: '' },
  ] };
  const replies = [entries, { violations: [] }, { line: '车窗外传来一阵响动。' }, { quest: null }];
  let calls = 0;
  const make = () => buildServer({
    accounts, databasePath: file, mode: 'llm', automaticTicks: false,
    resolveModel: async () => assert.fail('unexpected legacy resolver'),
    modelOptions: {
      baseUrl: 'https://example.invalid', apiKey: 'fixture', model: 'fixture',
      fetch: async () => {
        if (++calls === 2) { enter(); await paused; }
        const content = JSON.stringify(replies.shift());
        return Response.json({ choices: [{ message: { content } }],
          usage: { prompt_tokens: 10, completion_tokens: 2 } });
      },
    },
  });
  let server = make();
  t.after(async () => { release(); await server.app.close(); rmSync(dir, { recursive: true, force: true }); });
  const tokens: string[] = [];
  async function request(user: number, path: string, payload?: object, status = 200) {
    const response = await server.app.inject({
      method: payload ? 'POST' : 'GET', url: '/api/v1' + path, payload,
      headers: { 'X-Zhixu-Client-Version': '1.4.0',
        ...(tokens[user] ? { authorization: 'Bearer ' + tokens[user] } : {}) },
    });
    assert.equal(response.statusCode, status, response.body);
    return response.json();
  }
  const page = await server.app.inject('/monitor');
  assert.equal(page.statusCode, 200);
  assert.match(page.body, /对局观测/u);
  assert.match(String(page.headers['content-security-policy']), /frame-ancestors 'none'/u);
  assert.equal((await server.app.inject('/monitor/client.js')).statusCode, 200);
  assert.equal((await server.app.inject('/monitor/style.css')).statusCode, 200);
  for (let user = 0; user < 3; user++) {
    const session = loginResponseSchema.parse(await request(user, '/auth/login', { username: 'test' + user, password }));
    tokens.push(session.token);
  }
  // A second host session leaves the first session available to a phone.
  const desktop = loginResponseSchema.parse(await request(3, '/auth/login', { username: 'test0', password }));
  tokens[3] = desktop.token;
  const room = snapshotSchema.parse(await request(0, '/rooms', { capacity: 2 }, 201));
  const path = '/rooms/' + room.id;
  const monitorPath = '/monitor/rooms/' + room.id;
  await request(0, path + '/script', { scriptId: 'line-two' });
  await request(1, '/rooms/join', { code: room.code });
  for (const [i, roleId] of roles.entries()) await request(i, path + '/role', { roleId });
  await request(0, path + '/start', {});

  await request(4, monitorPath, undefined, 401);
  await request(1, monitorPath, undefined, 404);
  await request(2, monitorPath, undefined, 404);
  assert.deepEqual((await request(1, '/monitor/rooms')).rooms, []);
  assert.equal((await request(3, '/monitor/rooms')).rooms[0].id, room.id);

  const privateAction = '我独自检查车窗里的特定记号。';
  await request(0, path + '/action', { turn: 1, requestId: 'monitor-action-0', text: privateAction });
  await request(1, path + '/action', { turn: 1, requestId: 'monitor-action-1', text: '等待' });
  const settling = server.tick();
  await Promise.race([entered, settling.then(() => assert.fail('未进入预期的实时审查'))]);
  const observed = await request(3, monitorPath);
  assert.equal(observed.phase, 'RESOLVING');
  assert.equal(observed.live.turn, 1);
  assert.deepEqual(observed.live.stages, ['plan', 'adjudicate', 'critique']);
  assert.deepEqual(observed.live.requests, { referee: 2, narration: 0 });
  assert.equal(observed.submitted, 2);
  assert(!JSON.stringify(observed).includes(privateAction));
  release();
  await settling;
  const persisted = await request(3, monitorPath);
  assert.equal(persisted.live, null);
  assert.deepEqual(persisted.turns[0].stages, ['plan', 'adjudicate', 'critique', 'settle', 'narrate', 'director']);
  assert.deepEqual(persisted.turns[0].usage, { inputTokens: 40, outputTokens: 8 });
  assert(!JSON.stringify(persisted).includes(privateAction));
  await server.app.close();
  server = make();
  assert.deepEqual((await request(3, monitorPath)).turns, persisted.turns);
});
