import { GameStore } from '../src/store.js';
import { buildWorkflow } from '../src/story/index.js';
import { createModelClient } from '../src/story/model.js';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { RoomSnapshot } from '@night/shared';

const file = process.argv[2];
if (!file || existsSync(file)) throw Error('Use a fresh playtest database');
const db = new GameStore(file);
const modelOptions = {
  model: process.env.PLAY_MODEL || process.env.OPENAI_MODEL || 'deepseek-flash',
  baseUrl: process.env.OPENAI_BASE_URL!,
  apiKey: process.env.OPENAI_API_KEY!,
  jsonMode: 'object' as const,
};
const workflow = buildWorkflow({ modelOptions });
const player = createModelClient({ ...modelOptions, model: process.env.PLAYER_MODEL || modelOptions.model });
// The player is given only its own client view. Never pass EngineInput to it.
async function decide(v: RoomSnapshot, style: string) {
  const { scene, v3, history, players, viewerId, roles } = v;
  const actor = roles.find((r) => r.id === players.find((p) => p.id === viewerId)?.roleId);
  for (let trial = 0; trial < 3; trial++) {
    const reply = await player().request(
      'referee',
      1,
      {
        name: 'play',
        instructions:
          '你是桌游玩家。只使用本人的可见信息，以第一人称写一个能推动当前目标的具体自由行动。尝试自己的方法，不重复，不替别人决定，不把猜测当真。可以承认、向同伴展示证据、道歉或做最终选择。只写自己想做的一个动作，限15到45字。禁止替场景或同伴编写结果。只输出 JSON 对象 {"action":"我…"}，禁止照抄提示。' +
          style,
        schema: { type: 'object', properties: { action: { type: 'string' } } },
        maxCompletionTokens: 520,
      },
      {
        actor,
        scene,
        role: v3?.role,
        notes: v3?.notes,
        turn: v.turn,
        progress: v3?.act,
        remaining: v3 && v3.maxActs - v3.act + 1,
        goals: v3?.objectives,
        items: v3?.items,
        people: v3?.people,
        history: history.slice(-4),
        time: v3?.timeLabel,
        questions: v3?.openQuestions,
      },
    );
    try {
      const action = JSON.parse(reply.content ?? '{}').action;
      if (typeof action === 'string' && action.length >= 3 && action.length <= 480)
        return action.trim().slice(0, 100);
    } catch {}
  }
  throw Error('Missing player decision');
}
async function game(pair: number, id: string) {
  const users = [pair, pair + 1].map((n) => {
    const name = 'test' + String(n).padStart(2, '0');
    return { id: name, name };
  });
  const host = users[0].id,
    room = db.createRoom(users[0], 2, Date.now(), 3);
  const view = (u = host) => db.snapshot(room, u, Date.now());
  db.selectScript(room, host, id, Date.now());
  db.join(view().code, users[1], Date.now());
  const roles = view().roles;
  users.forEach(({ id: u }, i) => db.selectRole(room, u, roles[pair === 1 ? i : 1 - i].id, Date.now()));
  db.start(room, host, Date.now(), 300000);
  while (view().phase !== 'ENDED') {
    const turn = view().turn;
    const actions = await Promise.all(
      users.map(({ id: u }) =>
        decide(
          view(u),
          pair === 1
            ? '优先合作，轮流公开查到的材料，对自己的责任坦诚。有出口就一起走，尽量主动解决自己的秘密，不重复已经尝试过的行动。'
            : '偏好独自寻找出口，试探他人说法，保留决定权，避免重复。',
        ),
      ),
    );
    users.forEach(({ id: u }, j) => db.submit(room, u, turn, randomUUID(), actions[j], Date.now(), 45000));
    const pending = db.pending().find((p) => p.roomId === room)!;
    const input = db.engineInput(pending)!;
    const result = await workflow
      .pipelineFor(input)
      .run(input, ({ phase }) => db.countAttempt(pending, phase, Date.now(), true));
    if (!db.settle(pending, result, Date.now(), 300000)) throw Error('settle');
    console.log(
      pair,
      id,
      turn,
      result.mode,
      result.downgradeReason,
      result.actionResults?.map((x) => x.result.kind).join(','),
      result.ending?.id || '-',
    );
  }
  users.forEach((u) => db.recap(room, u.id));
}
await Promise.all(
  [1, 3].map(async (p) => {
    for (const id of process.argv.slice(3).length
      ? process.argv.slice(3)
      : ['line-two', 'reunion', 'midnight-archive'])
      await game(p, id);
  }),
);
db.close();
console.log('COMPLETE');
