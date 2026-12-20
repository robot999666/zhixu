import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  actArchiveSchema, loginResponseSchema, recapSchema, roomsResponseSchema, scriptsResponseSchema,
  snapshotSchema, type RoomSnapshot,
} from '@night/shared';
import { buildServer } from '../src/app.js';
import { hashPassword } from '../src/auth.js';

test('v1 rooms expose script selection, private titles, archives, truth and per-user deletion', { timeout: 25_000 }, async (t) => {
  const password = 'Zhixu v1 fixture password';
  const accounts = await Promise.all(['one', 'two', 'three', 'four', 'five'].map(async (id) => ({
    id, username: id, name: id === 'one' ? '林' : id === 'two' ? '周' : `玩家${id}`,
    ...await hashPassword(password),
  })));
  const { app } = buildServer({
    databasePath: ':memory:', accounts, mode: 'mock', turnSeconds: 60, resolveSeconds: 20,
  });
  t.after(() => app.close());
  const origin = await app.listen({ host: '127.0.0.1', port: 0 });

  async function request(path: string, token?: string, body?: object, method?: string) {
    const response = await fetch(origin + '/api/v1' + path, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      headers: {
        'X-Zhixu-Client-Version': '1.5.0',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(3_000),
    });
    const raw = await response.text();
    return { status: response.status, raw, json: raw ? JSON.parse(raw) as unknown : undefined };
  }
  async function login(username: string) {
    const response = await request('/auth/login', undefined, { username, password });
    assert.equal(response.status, 200, response.raw);
    return loginResponseSchema.parse(response.json);
  }

  const [one, two] = await Promise.all([login('one'), login('two')]);
  const legacy = await fetch(origin + '/api/v1/rooms', {
    headers: { Authorization: `Bearer ${one.token}` }, signal: AbortSignal.timeout(3_000),
  });
  assert.equal(legacy.status, 426);
  assert.equal((await legacy.json() as { code: string }).code, 'CLIENT_UPDATE_REQUIRED');
  const scripts = scriptsResponseSchema.parse((await request('/scripts', one.token)).json);
  assert.equal(scripts.scripts.length, 1);
  assert.equal(scripts.scripts[0].title, '午夜档案室');
  assert.equal(scripts.scripts[0].theme.key, 'midnight-archive');

  let room = snapshotSchema.parse((await request('/rooms', one.token, { capacity: 2 })).json);
  assert.equal(room.scriptSelected, false);
  assert.match(room.displayTitle, /^午夜档案室 · [\u4e00-\u9fff]{2}$/u);
  const subtitle = room.displayTitle.split(' · ')[1];
  await request('/rooms/join', two.token, { code: room.code });
  const unavailableScript = await request(`/rooms/${room.id}/script`, one.token, { scriptId: 'unknown-script' });
  assert.equal(unavailableScript.status, 400);
  const unauthorizedScript = await request(`/rooms/${room.id}/script`, two.token, { scriptId: 'midnight-archive' });
  assert.equal(unauthorizedScript.status, 403);
  room = snapshotSchema.parse((await request(`/rooms/${room.id}/script`, one.token, {
    scriptId: 'midnight-archive',
  })).json);
  assert.equal(room.scriptSelected, true);

  await request(`/rooms/${room.id}/role`, one.token, { roleId: 'archivist' });
  await request(`/rooms/${room.id}/role`, two.token, { roleId: 'reporter' });
  room = snapshotSchema.parse((await request(`/rooms/${room.id}/start`, one.token, {})).json);
  assert.equal(room.phase, 'COLLECTING');
  assert.ok(room.v3?.objectives.length);
  assert.ok(room.v3?.glossary.some(({ term }) => term === '借阅凭条'));
  assert.ok(room.v3?.people.some(({ name }) => name === '老周'));
  assert.ok(room.v3?.storyBackground);
  assert.ok(room.v3?.cast.some(({ name }) => name === '周启明'));
  assert.ok(room.v3?.objects.length);
  assert.ok(!room.scene.title.startsWith('第'));

  for (let turn = 1; turn <= 6; turn++) {
    await Promise.all([one, two].map((player) => request(`/rooms/${room.id}/action`, player.token, {
      turn,
      requestId: `v1-${turn}-${player.userId}`,
      text: player === one ? '我核对封条和登记记录。' : '我去阅览室和库房查旧记录。',
    })));
    room = await waitForAdvance(room.id, one.token, turn);
  }
  assert.equal(room.phase, 'ENDED');

  const recap = recapSchema.parse((await request(`/rooms/${room.id}/recap`, one.token)).json);
  assert.equal(recap.actions.length, 6);
  assert.ok(recap.truth.timeline.length >= 6);
  assert.ok(recap.truth.facts.length >= 10);
  assert.ok(recap.role?.secret);
  assert.equal(recap.displayTitle, room.displayTitle);

  const act = actArchiveSchema.parse((await request(`/rooms/${room.id}/acts/1`, one.token)).json);
  assert.equal(act.act, 1);
  assert.equal(act.actions.length, 2);

  const renamed = snapshotSchema.parse((await request(`/rooms/${room.id}/title`, one.token, {
    suffix: '只属于我的名字',
  }, 'PATCH')).json);
  assert.equal(renamed.displayTitle, '午夜档案室 · 只属于我的名字');
  const teammate = snapshotSchema.parse((await request(`/rooms/${room.id}`, two.token)).json);
  assert.equal(teammate.displayTitle, `午夜档案室 · ${subtitle}`);
  const reset = snapshotSchema.parse((await request(`/rooms/${room.id}/title`, one.token, {
    suffix: null,
  }, 'PATCH')).json);
  assert.equal(reset.displayTitle, `午夜档案室 · ${subtitle}`);

  assert.equal((await request(`/rooms/${room.id}/record`, one.token, undefined, 'DELETE')).status, 204);
  const mine = roomsResponseSchema.parse((await request('/rooms', one.token)).json);
  const theirs = roomsResponseSchema.parse((await request('/rooms', two.token)).json);
  assert.equal(mine.rooms.length, 0);
  assert.equal(theirs.rooms.length, 1);
  assert.equal((await request(`/rooms/${room.id}/recap`, one.token)).status, 404);
  assert.equal((await request(`/rooms/${room.id}/record`, two.token, undefined, 'DELETE')).status, 204);
  assert.equal((await request(`/rooms/${room.id}`, two.token)).status, 404);

  async function waitForAdvance(roomId: string, token: string, after: number): Promise<RoomSnapshot> {
    for (let poll = 0; poll < 100; poll++) {
      const current = snapshotSchema.parse((await request(`/rooms/${roomId}`, token)).json);
      if (current.phase === 'ENDED' || (current.phase === 'COLLECTING' && current.turn > after)) return current;
      await sleep(30);
    }
    throw new Error(`Room did not advance after turn ${after}`);
  }
});
