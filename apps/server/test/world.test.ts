import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { snapshotSchema, actArchiveSchema, recapSchema } from '@night/shared';
import { GameStore } from '../src/store.js';
import { parts } from '../src/story/editions.js';
import { buildWorkflow } from '../src/story/index.js';
import { advanceWorld, emptyWorld, fixedWorld, InvalidWorldChange, worldView } from '../src/story/world.js';

const roles = ['alice', 'bob'];
const proposal = (id = 'ticket', actor = 'alice') => ({
  op: 'propose' as const, id, title: '折角车票', objective: '确认座位号',
  ttl: 3 as const, actor, audience: [actor], requires: [] as string[],
});
const approve = { op: 'approve', id: 'ticket', note: '内部审核记录' } as const;
const progress = { op: 'progress', id: 'ticket', note: '看清了字迹', clue: '靠窗' } as const;
const active = () => advanceWorld(emptyWorld(), 1, roles, [proposal(), approve]);

test('固定层只读，动态命令不得修改证据、角色、真相或结局', () => {
  for (const id of ['midnight-archive', 'line-two', 'reunion']) {
    const script = fixedWorld(id);
    assert.equal(Object.keys(script.endings).length, id === 'line-two' ? 5 : id === 'reunion' ? 8 : 6);
    assert(Object.isFrozen(script) && Object.isFrozen(script.roles) && Object.isFrozen(script.evidence));
    assert.throws(() => Object.assign(script, { truth: '篡改' }));
  }
  for (const field of ['truth', 'roles', 'evidence', 'ending', 'status'])
    assert.throws(() => advanceWorld(emptyWorld(), 1, roles, [{ ...proposal(), [field]: '篡改' }]), InvalidWorldChange);
});

test('审核、拒绝、可见性、失败与过期', () => {
  const pending = advanceWorld(emptyWorld(), 1, roles, [proposal()]);
  assert.equal(worldView(pending, 'alice')!.events.length, 0);
  const rejected = advanceWorld(pending, 1, roles, [{ ...approve, op: 'reject' }]);
  assert.equal(worldView(rejected, 'alice')!.events.length, 0);
  assert.throws(() => advanceWorld(rejected, 2, roles, [approve]));
  const w = active();
  assert(!JSON.stringify(worldView(w, 'alice')).includes(approve.note));
  assert.equal(worldView(w, 'bob')!.events.length, 0);
  assert.equal(advanceWorld(w, 2, roles, [{ ...approve, op: 'fail' }]).events[0].status, 'failed');
  assert.equal(advanceWorld(w, 2, roles, [], true).events[0].status, 'expired');
  assert.equal(advanceWorld(w, 3, roles, []).events[0].status, 'expired');
  assert.throws(() => advanceWorld(w, 4, roles, [progress]));
});

test('限制每回合提案、持续时间和补充线索，非法批次不留部分结果', () => {
  for (const invalid of [[proposal(), proposal('two')], [{ ...proposal(), ttl: 4 }],
    [proposal('x', 'stranger')], [proposal(), progress]])
    assert.throws(() => advanceWorld(emptyWorld(), 1, roles, invalid));
  const w = active();
  const two = [progress, { ...progress, clue: '第三排' }];
  assert.throws(() => advanceWorld(w, 2, roles, [...two, { ...progress, clue: '多余' }]));
  assert.deepEqual(w.events[0].clues, []);
  assert.equal(advanceWorld(w, 2, roles, two).events[0].clues.length, 2);
});

test('因果前置必须完成，私密依赖不可扩散到公开事件', () => {
  const w = active();
  const child = { ...proposal('next'), requires: ['ticket'] };
  assert.throws(() => advanceWorld(w, 2, roles, [child]));
  const done = advanceWorld(w, 2, roles, [{ ...approve, op: 'complete' }]);
  assert.throws(() => advanceWorld(done, 3, roles, [{ ...child, audience: 'public' }]));
  assert.throws(() => advanceWorld(done, 3, roles, [progress]));
  const next = advanceWorld(done, 3, roles, [child, { ...approve, id: 'next' }]);
  assert.deepEqual(next.events[1].requires, ['ticket']);
});

test('旧库续玩、事务回滚、重复结算、重启、分房和逐幕隐私', t => {
  const dir = mkdtempSync(join(tmpdir(), 'world-'));
  const file = join(dir, 'game.db');
  let db = new GameStore(file);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  const players = parts('line-two', 2).map(({ id, name }) => ({ id, name }));
  const [host, guest] = players.map(p => p.id);
  function create(prefix = '') {
    const users = players.map(p => ({ ...p, id: prefix + p.id }));
    const owner = users[0].id;
    const room = db.createRoom(users[0], 2, 1, 3);
    db.selectScript(room, owner, 'line-two', 2);
    db.join(db.snapshot(room, owner, 3).code, users[1], 4);
    for (const [j,p] of users.entries()) db.selectRole(room, p.id, players[j].id, 5);
    db.start(room, owner, 10, 1000);
    return room;
  }
  const room = create();
  const other = create('other-');
  const view = (user: string = host, id = room) => snapshotSchema.parse(db.snapshot(id, user, 100));
  const sql = new Database(file);
  t.after(() => { if (sql.open) sql.close(); });
  sql.prepare("UPDATE rooms SET story_state = json_remove(story_state, '$.dynamic') WHERE id = ?").run(room);
  assert.equal(view().dynamicWorld, undefined);
  const workflow = buildWorkflow({});
  for (let turn = 1; turn <= 16 && view().phase !== 'ENDED'; turn++) {
    for (const [j,p] of players.entries())
      db.submit(room, p.id, turn, 'request-' + turn + '-' + j,
        turn === 1 ? '观察车窗' : view(p.id).scene.hints![0], 20, 500);
    const pending = db.pending()[0];
    const input = db.engineInput(pending)!;
    const result = workflow.pipelineFor(input).runMock(input);
    result.state.dynamic = emptyWorld();
    if (turn === 1) {
      result.worldChanges = [proposal('ticket', host), approve];
      sql.exec("CREATE TRIGGER force_failure BEFORE UPDATE ON rooms BEGIN SELECT RAISE(ABORT, 'rollback'); END");
      assert.throws(() => db.settle(pending, result, 40, 1000), /rollback/);
      sql.exec('DROP TRIGGER force_failure');
      assert.equal(db.acts(room, host).length, 0);
      assert.equal(view().dynamicWorld, undefined);
    }
    if (turn === 2) result.worldChanges = [progress, { ...approve, op: 'complete' }];
    if (turn === 3) result.worldChanges = [proposal('invalid', host), progress];
    assert(db.settle(pending, result, 40, 1000));
    assert(!db.settle(pending, result, 40, 1000));
    if (turn === 1) { sql.close(); db.close(); db = new GameStore(file); }
    assert.equal(view().dynamicWorld!.events.length, 1);
    assert.equal(view().dynamicWorld!.events[0].status, turn === 1 ? 'active' : 'completed');
    assert.equal(view(guest).dynamicWorld!.events.length, 0);
    assert.deepEqual(view('other-' + host, other).dynamicWorld, emptyWorld());
    assert.equal(actArchiveSchema.parse(db.acts(room, host)[0]).dynamicWorld!.events[0].status, 'active');
    assert.equal(actArchiveSchema.parse(db.acts(room, guest)[0]).dynamicWorld!.events.length, 0);
  }
  assert(view().dynamicWorld!.discoveries.length > 0);
  assert.equal(recapSchema.parse(db.recap(room, host)).dynamicWorld!.events[0].clues[0], '靠窗');
  assert.equal(recapSchema.parse(db.recap(room, guest)).dynamicWorld!.events.length, 0);
});

test('公开事件可共享，三条并行时旧事件按时结束，不向玩家暴露审核对象', () => {
  let w = emptyWorld();
  for (let turn = 1; turn <= 4; turn++) {
    const id = 'task-' + turn;
    w = advanceWorld(w, turn, roles, [{ ...proposal(id), audience: 'public' }, { ...approve, id }]);
  }
  const view = worldView(w, 'bob')!;
  assert.equal(view.events.length, 4);
  assert.deepEqual(view.events.map(e => e.status), ['expired', 'expired', 'active', 'active']);
  assert.equal('audience' in view.events[0], false);
  view.events[0].clues.push('修改副本');
  assert.deepEqual(w.events[0].clues, []);
});

test('附加表可重复创建，保留 v1.3 数据库版本和房间，未知版本仍拒绝打开', t => {
  const dir = mkdtempSync(join(tmpdir(), 'extension-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'room.db');
  const db = new GameStore(file);
  const id = db.createRoom({ id: 'owner', name: '房主' }, 2, 1, 3);
  db.close();
  const sql = new Database(file);
  try {
    assert.equal(sql.pragma('user_version', { simple: true }), 6);
    sql.exec('DROP TABLE quest_actions; DROP TABLE turn_monitor');
    for (const version of [6, 7, 6]) {
      sql.pragma('user_version = ' + version);
      const reopened = new GameStore(file);
      try {
        assert.equal(reopened.snapshot(id, 'owner', 2).id, id);
        assert.equal(sql.pragma('user_version', { simple: true }), 6);
        assert.deepEqual(sql.pragma('foreign_key_check'), []);
        assert.equal(sql.pragma('quick_check', { simple: true }), 'ok');
      } finally { reopened.close(); }
    }
    sql.pragma('user_version = 8');
    assert.throws(() => new GameStore(file), /Unsupported database schema/);
  } finally { sql.close(); }
});
