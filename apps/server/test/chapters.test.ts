import { io } from 'socket.io-client';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { snapshotSchema, recapSchema, actArchiveSchema } from '@night/shared';
import { GameStore } from '../src/store.js';
import { chapter, parts, suggestions, type Edition } from '../src/story/editions.js';
import { settleChapter } from '../src/story/chapter-rules.js';
import { buildWorkflow, initialStoryState, type EngineInput } from '../src/story/index.js';
import { chapterPipeline } from '../src/story/chapter-pipeline.js';

for (const id of ['line-two', 'reunion'] as const)
  for (const n of [2, 3, 4] as const) {
    test(id + ' · ' + n + ' 人，从换本到重启、超时与个人复盘', (t) => {
      const dir = mkdtempSync(join(tmpdir(), 'zhixu-')),
        file = join(dir, 'room.db');
      let db = new GameStore(file);
      t.after(() => {
        db.close();
        rmSync(dir, { recursive: true, force: true });
      });
      const players = parts(id, n).map(({ id, name }) => ({ id, name }));
      const host = players[0].id,
        room = db.createRoom(players[0], n, 1, 3);
      const view = (user = host) => snapshotSchema.parse(db.snapshot(room, user, 100));
      db.selectScript(room, host, 'midnight-archive', 2);
      db.selectRole(room, host, 'archivist', 3);
      db.selectScript(room, host, id, 4);
      assert.equal(view().players[0].roleId, null);
      assert.match(view().code, /^\d{4}$/);
      for (const [j, p] of players.entries()) {
        if (j) db.join(view().code, p, 5);
        if (j) assert.throws(() => db.selectRole(room, p.id, host, 6));
        db.selectRole(room, p.id, p.id, 6);
      }
      db.start(room, host, 10, 1000);
      assert.throws(() => db.selectScript(room, host, 'midnight-archive', 10));
      const other = view(players[1].id).v3!.role.secret;
      assert(!JSON.stringify(view()).includes(other));
      const workflow = buildWorkflow({});
      for (let turn = 1; turn <= 16; turn++) {
        if (view().phase === 'ENDED') break;
        for (const [j, p] of players.entries()) {
          const hints = view(p.id).scene.hints!;
          assert.equal(hints.length, 3);
          if (turn === 2) continue;
          const text = turn === 1 ? (id === 'line-two' ? '观察车窗' : '翻查群聊') : hints[0];
          db.submit(room, p.id, turn, 'request-' + turn + '-' + j, text, 20, 500);
        }
        if (turn === 2) db.expireCollecting(2000, 500);
        if (turn === 3) {
          db.close();
          db = new GameStore(file);
        }
        const pending = db.pending()[0],
          input = db.engineInput(pending)!;
        const result = workflow.pipelineFor(input).runMock(input);
        assert(db.settle(pending, result, 40, 1000));
        assert(!db.settle(pending, result, 40, 1000));
        const archive = actArchiveSchema.parse(db.acts(room, host).at(-1));
        assert.equal(archive.actions.length, 1);
        assert.equal(archive.actions[0].userId, host);
        if (turn === 1) assert(!view().history[0].text.includes('仅你知道'));
      }
      assert.equal(view().phase, 'ENDED');
      const recap = recapSchema.parse(db.recap(room, host));
      assert.equal(recap.scriptId, id);
      assert.equal(recap.actions[0].length, n);
      assert.equal(recap.truth.secrets.length, n);
      assert(recap.epilogue);
    });
  }
function game(id: Edition, n: number, turns: Partial<Record<number, string[]>>) {
  let state: EngineInput['state'] = { ...initialStoryState(), chapter: chapter(id, n) };
  for (let t = 1; t <= 16; t++) {
    const result = settleChapter({
      state,
      turnNumber: t,
      actions: parts(id, n).map(({ id }, j) => ({ roleId: id, text: turns[t]?.[j] ?? null })),
    });
    if (result.ending) return result.ending.id;
    state = result.state;
  }
  throw Error('没有结局');
}
test('地铁 · 互斥出口、重置、错过窗口和分离', () => {
  assert.equal(game('line-two', 2, { 4: ['坦白', '站在门边'], 5: ['调表'] }), 'A');
  assert.equal(game('line-two', 2, { 4: ['拉下车头拉手', '拉下车尾拉手'] }), 'B');
  assert.equal(game('line-two', 2, { 5: ['', '拾起旧票'], 6: ['', '刷票'] }), 'C');
  assert.equal(game('line-two', 2, { 2: ['', '拾起旧票'], 6: ['', '刷票'] }), 'D');
  assert.equal(game('line-two', 2, { 4: ['坦白'], 5: ['调表'] }), 'E');
  assert.equal(game('line-two', 3, { 4: ['坦白'], 5: ['调表', '拉下车尾拉手', '拉下车头拉手'] }), 'E');
});
test('同学会 · 八条实际行动路径', () => {
  const four = { 1: ['承认', '承认'], 2: ['寻找文件袋'], 3: ['公开文件袋'], 9: ['拆开信封'] };
  const five = { ...four, 4: ['检查闹钟'], 5: ['公开闹钟'] };
  const ends = [
    { ...four, 13: ['道歉', '道歉'] },
    { ...four, 2: [], 3: [], 13: ['道歉', '道歉'] },
    five,
    { 1: ['寻找文件袋', '检查闹钟'], 2: ['公开文件袋', '公开闹钟'], 9: ['拆开信封'] },
    four,
    {},
    { 16: ['离场'] },
    { 16: ['离场', '离场'] },
  ];
  ends.forEach((turns, j) => assert.equal(game('reunion', 2, turns), 'E' + (j + 1)));
});
test('模型审校、公开旁白和超时降级', async () => {
  const s = chapter('line-two', 2);
  assert.equal(suggestions(s, 'shen').length, 3);
  const input = {
    turnNumber: 1,
    state: { ...initialStoryState(), chapter: s },
    actions: [{ roleId: 'shen', text: '辨认玻璃上的影子' }],
  };
  const options = { baseUrl: 'https://example.org', apiKey: 'test', model: 'test' };
  let count = 0;
  const pipeline = chapterPipeline(s.id, {
    ...options,
    fetch: async () =>
      Response.json({
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify(++count === 2 ? { violations: [] } : count === 3 ? { line: '车灯照亮一排毫无变化的侧脸。' } : { entries:[{ roleId:'shen', intent:'inspect', item:1, observation:'' }] }),
            },
          },
        ],
      }),
  });
  const output = await pipeline.run(input, () => true);
  assert.equal(output.mode, 'model');
  assert.match(output.publicText, /侧脸/);
  assert.deepEqual(output.state.chapter?.known.shen, [1]);
  assert.equal(count, 3);
  const slow = chapterPipeline(s.id, { ...options, fetch: async () => new Response('', { status: 408 }) });
  const fallback = await slow.run(input, () => true);
  assert.equal(fallback.mode, 'fallback');
  assert.equal(fallback.state.chapter?.turn, 2);
});

import { buildServer } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
test('新版 HTTP 双人联机，旧客户端隔离和并发行动', async (t) => {
  const password = 'local test only',
    hash = await hashPassword(password);
  const accounts = Array.from({ length: 5 }, (_, i) => ({
    id: 'p' + i,
    name: 'p' + i,
    username: 'p' + i,
    ...hash,
  }));
  const { app, tick } = buildServer({ accounts, databasePath: ':memory:', mode: 'mock', automaticTicks: false });
  t.after(() => app.close());
  const url = await app.listen({ host: '127.0.0.1', port: 0 });
  const tokens: string[] = [];
  async function request(
    user: number,
    path: string,
    body?: Record<string, unknown>,
    legacy = false,
    status = 200,
  ) {
    const response = await app.inject({
      method: body ? 'POST' : 'GET',
      url: '/api/v1' + path,
      headers: {
        'X-Zhixu-Client-Version': legacy ? '1.3.0' : '1.4.0',
        authorization: 'Bearer ' + tokens[user],
      },
      payload: body,
    });
    assert.equal(response.statusCode, status, response.body);
    return response.json();
  }
  for (let i = 0; i < 4; i++)
    tokens.push((await request(i, '/auth/login', { username: 'p' + i, password })).token);
  assert.equal((await request(0, '/scripts')).scripts.length, 3);
  for (const [i, id] of (['line-two', 'reunion'] as const).entries()) {
    const host = 2 * i,
      guest = host + 1;
    const room = await request(host, '/rooms', { capacity: 2 }, false, 201),
      path = '/rooms/' + room.id;
    await request(host, path + '/script', { scriptId: id });
    await request(guest, '/rooms/join', { code: room.code }, true, 426);
    await request(guest, '/rooms/join', { code: room.code });
    await request(host, path, undefined, true, 426);
    const socket = io(url, {
      auth: { token: tokens[guest], clientVersion: '1.4.0' },
      transports: ['websocket'],
      reconnection: false,
    });
    t.after(() => {
      socket.disconnect();
    });
    const sub = await socket.timeout(5000).emitWithAck('room:subscribe', { roomId: room.id });
    assert.equal(sub.ok, true);
    const revision = new Promise<number>((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('missing revision')), 5000);
      socket.once('room:revision', (msg) => {
        clearTimeout(timeout);
        resolve(msg.revision);
      });
    });
    await Promise.all(parts(id, 2).map((p, j) => request(host + j, path + '/role', { roleId: p.id })));
    assert((await revision) > sub.revision);
    socket.disconnect();
    const start = snapshotSchema.parse(await request(host, path + '/start', {}));
    assert.equal(start.v3?.act, 1);
    await Promise.all(
      [host, guest].map((u) =>
        request(u, path + '/action', {
          turn: 1,
          text: i ? '翻查群聊' : '查看检修牌',
          requestId: 'submit-000' + u,
        }),
      ),
    );
    await tick();
    const next = snapshotSchema.parse(await request(host, path));
    assert.equal(next.turn, 2);
    assert(next.v3!.notes.length >= 1);
    assert.equal((await request(guest, path + '/acts/1')).actions.length, 1);
  }
});
