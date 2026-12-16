import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const tempParent = realpathSync(tmpdir());
const temp = mkdtempSync(join(tempParent, 'zhixu-source-'));
const password = randomUUID();
const accountsFile = join(temp, 'test-accounts.json');
const envFile = join(temp, 'empty.env');
const roles = { 'midnight-archive': ['archivist', 'reporter'], 'line-two': ['shen', 'lin'], reunion: ['zhou', 'xia'] };

let server;
let stopped;
let output = '';
try {
  const accounts = spawnSync(process.execPath, [join(root, 'scripts/dev-accounts.mjs'), accountsFile], {
    cwd: root, env: { ...process.env, ZHIXU_TEST_PASSWORD: password }, encoding: 'utf8',
  });
  assert.equal(accounts.status, 0, accounts.stderr ?? accounts.error?.message);
  writeFileSync(envFile, '# Temporary isolated settings are supplied through the environment.\n');

  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  const origin = 'http://127.0.0.1:' + port;
  server = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
    cwd: join(root, 'apps/server'),
    env: { ...process.env, ENV_FILE: envFile, ACCOUNTS_FILE: accountsFile,
      DATABASE_PATH: join(temp, 'smoke.sqlite3'), HOST: '127.0.0.1', PORT: String(port),
      GAME_MODE: 'mock', TURN_SECONDS: '60', WEB_ORIGINS: '', TRUST_PROXY: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  stopped = once(server, 'close');
  server.stdout.on('data', chunk => { output = (output + chunk).slice(-4500); });
  server.stderr.on('data', chunk => { output = (output + chunk).slice(-4500); });
  let health;
  for (let i = 0; i < 100 && server.exitCode === null; i++) {
    try {
      health = await (await fetch(origin + '/healthz', { signal: AbortSignal.timeout(700) })).json();
      if (health.status === 'ok') break;
    } catch { /* The service may still be starting. */ }
    await sleep(100);
  }
  assert.equal(health?.status, 'ok', output);
  const dashboard = await fetch(origin + '/monitor');
  assert.equal(dashboard.status, 200);
  const page = await dashboard.text();
  assert(page.includes('对局观测'));
  const version = page.match(/name="zhixu-client-version" content="([^"]+)"/)?.[1];
  assert(version);
  for (const asset of ['/monitor/style.css', '/monitor/client.js'])
    assert.equal((await fetch(origin + asset)).status, 200);
  console.log('PASS 应用入口启动、SQLite 迁移、HTTP 健康检查与看板静态资源');

  const tokens = [];
  async function request(user, path, body, status = body ? undefined : 200) {
    const response = await fetch(origin + '/api/v1' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Zhixu-Client-Version': version,
        ...(tokens[user] ? { Authorization: 'Bearer ' + tokens[user] } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(5000),
    });
    if (status !== undefined) assert.equal(response.status, status, path);
    else assert(response.ok, path + ' ' + response.status);
    return response.json();
  }

  for (let i = 0; i < 2; i++) {
    const login = await request(i, '/auth/login', { username: 'test0' + (i + 1), password });
    assert(login.token);
    tokens.push(login.token);
  }
  const { scripts } = await request(0, '/scripts');
  assert.deepEqual(scripts.map(script => script.id).sort(), Object.keys(roles).sort());
  for (const script of scripts) {
    const room = await request(0, '/rooms', { capacity: 2 }, 201);
    const path = '/rooms/' + room.id;
    await request(1, '/rooms/join', { code: room.code });
    await request(0, path + '/script', { scriptId: script.id });
    for (let i = 0; i < 2; i++) await request(i, path + '/role', { roleId: roles[script.id][i] });
    let state = await request(0, path + '/start', {});
    let turns = 0;
    while (state.phase !== 'ENDED') {
      assert.equal(state.phase, 'COLLECTING');
      assert(++turns <= 20);
      const turn = state.turn;
      const guest = await request(1, path);
      const texts = script.id === 'midnight-archive' ? ['核对封条和登记记录', '去阅览室查旧记录']
        : [state.scene.hints[0], guest.scene.hints[0]];
      await Promise.all(texts.map((text, i) => request(i, path + '/action', { turn, text, requestId: randomUUID() })));
      for (let i = 0; i < 80; i++) {
        state = await request(0, path);
        if (state.phase === 'ENDED' || state.turn > turn) break;
        await sleep(50);
      }
      assert(state.phase === 'ENDED' || state.turn > turn, '回合没有推进');
    }
    const recaps = await Promise.all([request(0, path + '/recap'), request(1, path + '/recap')]);
    assert(recaps.every(row => row.scriptId === script.id && row.actions.length === turns && row.truth && row.role));
    assert.deepEqual(recaps[0].ending, recaps[1].ending);
    const monitor = '/monitor/rooms/' + room.id;
    assert.equal((await request(0, monitor)).turns.length, turns);
    await request(1, monitor, undefined, 404);
    console.log(JSON.stringify({ script: script.title, turns, recaps: 2, ending: recaps[0].ending.title }));
  }
} finally {
  if (server) {
    server.kill();
    await stopped.catch(() => undefined);
  }
  assert.equal(dirname(realpathSync(temp)), tempParent);
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
}
