import assert from 'node:assert/strict';
import test from 'node:test';
import type { EngineInput } from '../src/story/rules.js';
import { initialStoryState } from '../src/story/index.js';
import { advanceWorld, emptyWorld, type WorldCommand } from '../src/story/world.js';
import { resolveQuestRecall, retrieveMemory } from '../src/story/memory.js';
import { mainQuestInput, questReceipts } from '../src/story/side-quests.js';

const actor = 'archivist';
const guest = 'reporter';
const roles = [actor, guest];
const phrase = '继续调查上次发现的东西';
function proposal(id: string, title: string, audience: 'public' | string[], requires: string[] = []): WorldCommand[] {
  return [
    { op: 'propose', id, title, objective: '比对桌角形状', actor, audience,
      ttl: 3, requires, plan: { completion: '比对格线', clue: '辅助线索', followUp: '查看方格纸' } },
    { op: 'approve', id, note: '通过' },
  ];
}

test('先授权再检索，回合泛指可解析，多个候选需要玩家选择', () => {
  const privateWorld = advanceWorld(emptyWorld(), 1, roles, proposal('q1', '未公开的压痕', [actor]));
  privateWorld.discoveries.push({ role: actor, turn: 1, key: 'F9', title: '本人已知的事实' });
  const input: EngineInput = {
    state: { ...initialStoryState(), dynamic: privateWorld }, turnNumber: 2,
    actions: [{ roleId: actor, text: phrase }, { roleId: guest, text: phrase }],
    recentPublicSummaries: ['桌上摞着文件夹。'.repeat(200)],
  };
  assert.equal(resolveQuestRecall(input, actor, phrase)?.id, 'q1');
  assert.equal(resolveQuestRecall(input, guest, phrase)?.id, undefined);
  const guestMemory = JSON.stringify(retrieveMemory(input, guest, phrase));
  assert(!guestMemory.includes('未公开的压痕') && !guestMemory.includes('本人已知的事实'));
  assert(retrieveMemory(input, actor, '压痕').some(row => row.text.includes('未公开的压痕')));
  assert(!JSON.stringify(retrieveMemory(input, actor, phrase, 'public')).includes('未公开的压痕'));
  assert(retrieveMemory(input, actor, phrase).reduce((len, row) => len + row.text.length, 0) <= 560);
  // A player who cannot see the private quest keeps their ordinary main action.
  assert.deepEqual(mainQuestInput(input).actions.map(a => a.text), [null, phrase]);

  const active = advanceWorld(privateWorld, 2, roles, proposal('q2', '公开调查', 'public'));
  input.state.dynamic = active;
  input.turnNumber = 3;
  assert.deepEqual(resolveQuestRecall(input, actor, phrase)?.titles, ['未公开的压痕', '公开调查']);
  assert.equal(resolveQuestRecall(input, actor, '继续查刚才的“公开调查”')?.id, 'q2');
  assert.match(questReceipts(input, input.state)[0].result.text, /多条调查/u);
  assert.deepEqual(questReceipts(input, input.state).map(row => row.roleId), [actor]);
  input.turnNumber = 4;
  assert.equal(resolveQuestRecall(input, actor, phrase)?.titles.length, 2);
  input.turnNumber = 5;
  assert.equal(resolveQuestRecall(input, actor, phrase)?.id, 'q2');
});

test('前置事件只能来自已结算历史，失败不会改动同批状态', () => {
  const first = advanceWorld(emptyWorld(), 1, roles, proposal('q1', '第一项调查', 'public'));
  const finish = { op: 'finish_quest', id: 'q1', role: actor } as const;
  assert.throws(() => advanceWorld(first, 2, roles, [finish, ...proposal('q2', '后续方向', 'public', ['q1'])]));
  assert.equal(first.events[0].status, 'active');
  assert.deepEqual(first.events[0].clues, []);
  const settled = advanceWorld(first, 2, roles, [finish]);
  const followUp = advanceWorld(settled, 3, roles, proposal('q2', '后续方向', 'public', ['q1']));
  assert.deepEqual(followUp.events[1].requires, ['q1']);
});
