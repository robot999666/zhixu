import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinRoomSchema } from '@night/shared';
import { chapter, type Chapter } from '../src/story/editions.js';
import { settleChapter } from '../src/story/chapter-rules.js';
import { initialStoryState } from '../src/story/index.js';
import { GameStore } from '../src/store.js';

function turn(c: Chapter, text: string) {
  return settleChapter({
    state: { ...initialStoryState(), chapter: c },
    turnNumber: c.turn,
    actions: [{ roleId: c.id === 'line-two' ? 'shen' : 'zhou', text }],
  });
}
test('录像在重置时有验证结果且不向同伴泄漏', () => {
  let c = chapter('line-two', 2);
  for (const t of ['我想试试，手机能录下这次报站吗？我按下录像', '我看看自己的怀表', '我在原地等灯暗下来']) {
    const result = turn(c, t);
    c = result.state.chapter!;
    assert(!result.publicText.includes('相册'));
  }
  assert(c.log.shen.some((line) => line.includes('相册')));
});
test('否定句保留可行的试探，不代替玩家承认或道歉', () => {
  const c = chapter('reunion', 2);
  for (const text of [
    '我不想承认，先看林夏听到准考证三个字是什么反应',
    '我问她能不能替我道歉？',
    '我暂时不公开，核实一下群聊',
  ]) {
    const out = turn(c, text);
    assert.deepEqual(out.state.chapter?.confessed, []);
    assert.deepEqual(out.state.chapter?.apologies, []);
    assert.deepEqual(out.state.chapter?.open, []);
    assert(out.actionResults![0].result.text.length > 10);
  }
  const out = turn(c, '我先向陈默道歉');
  const later = turn(out.state.chapter!, '我承认是我先提议藏东西的');
  assert.deepEqual(later.state.chapter?.apologies, ['zhou']);
  assert.deepEqual(turn(c, '拆开那封信封').state.chapter?.open, [4]);
});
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
