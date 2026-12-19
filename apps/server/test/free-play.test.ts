import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinRoomSchema } from '@night/shared';
import { GameStore } from '../src/store.js';
test('四位码保留前导零，拒绝旧码和混合字符', () => {
  assert.equal(joinRoomSchema.parse({ code: '0031' }).code, '0031');
  for (const code of ['123456', 'AB12', '123', '12345']) assert(!joinRoomSchema.safeParse({ code }).success);
});
test('同回合只扣一次额度，次日重新可用', () => {
  const db = new GameStore(':memory:');
  const roomId = db.createRoom({ id: 'u', name: 'u' }, 2, 1, 3);
  const pending = { roomId, deadlineAt: 1000, turn: 1 };
  for (let turn = 1; turn <= 100; turn++)
    for (let n = 0; n < 2; n++) assert(db.reserveTurn({ ...pending, turn }, 1));
  assert(!db.reserveTurn({ ...pending, turn: 101 }, 1));
  assert(db.reserveTurn({ ...pending, turn: 101 }, 86400001));
  db.close();
});

test('官方 Flash 使用非思考模式和 JSON 对象', async () => {
  const { createModelClient } = await import('../src/story/model.js');
  let body: any;
  const client = createModelClient({
    model: 'deepseek-flash', baseUrl: 'https://api.deepseek.com', apiKey: 'mock', jsonMode: 'object',
    fetch: async (url, opts) => {
      body = { ...JSON.parse(String(opts?.body)), endpoint: String(url) };
      return Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] });
    },
  });
  await client().request('referee', 1, { name: 'test', instructions: '输出 JSON', schema: {}, maxCompletionTokens: 80 }, {});
  assert.equal(body.endpoint, 'https://api.deepseek.com/chat/completions');
  assert.deepEqual(body.thinking, { type: 'disabled' });
  assert.equal(body.enable_thinking, undefined);
  assert.equal(body.response_format.type, 'json_object');
});
