import { existsSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { getAccounts } from '../src/auth.js';
import { GameStore } from '../src/store.js';
import type { EngineInput } from '../src/story/rules.js';
import { settleV3 } from '../src/story/v3-rules.js';
import type { V3Interpretation as NarrativeInterpretation, V3Ruling as NarrativeRuling } from '../src/story/v3-model.js';
import type { RoleId } from '../src/story/v2-content.js';

type Route = 'published' | 'redacted' | 'sealed';
const now = Date.now();
const turnMs = 300_000;
const resolveMs = 30_000;
const databasePath = resolve(process.env.DATABASE_PATH ?? '/data/zhixu.sqlite');
const accountsFile = process.env.ACCOUNTS_FILE ?? '/run/secrets/night-accounts.json';
if (process.env.DEMO_RESET === '1' && existsSync(databasePath)) rmSync(databasePath);
const accounts = getAccounts(JSON.parse(readFileSync(accountsFile, 'utf8')));
const store = new GameStore(databasePath);

const demos: {
  route: Route; suffix: string; roles: [RoleId, RoleId]; players: [typeof accounts[number], typeof accounts[number]];
}[] = [
  {
    route: 'published', suffix: '第七个名字', roles: ['archivist', 'reporter'],
    players: [accounts[0], accounts[1]],
  },
  {
    route: 'redacted', suffix: '不能写出的姓名', roles: ['volunteer', 'reporter'],
    players: [accounts[1], accounts[2]],
  },
  {
    route: 'sealed', suffix: '留给复核的一夜', roles: ['archivist', 'technician'],
    players: [accounts[0], accounts[2]],
  },
];

const privateText: Record<number, string> = {
  1: '你在应急灯下核对封条、登记和纸张。柜里的东西不是停电后才被换走的。',
  2: '阅览室的目录和复写纸领用记录补上了第二层线索。',
  3: '备用记录机仍在独立计时，柜门开启和照明断电的先后终于清楚。',
  4: '库房清单和箱内材料对上了，原件藏在 D-09。',
  5: '补签经过、值班表和当夜空岗者终于连成一条可以复核的链。',
  6: '接收窗口前只剩最后的处理意见。',
};

function ruling(route: Route, input: EngineInput): NarrativeInterpretation {
  const entries = input.actions.flatMap((action, index): NarrativeRuling[] => {
    if (!action.text) return [];
    const act = input.turnNumber;
    const primary = index === 0;
    let learnedFactIds: string[] = [];
    let gainedEvidenceIds: string[] = [];
    let moveTo: NarrativeRuling['moveTo'] = 'archive';
    let decision: NarrativeRuling['decision'] = null;
    if (act === 1) {
      learnedFactIds = primary ? ['F3', 'F4a'] : ['F14'];
      gainedEvidenceIds = primary ? ['seal-rubbing'] : ['register-page'];
    } else if (act === 2) {
      moveTo = 'reading';
      learnedFactIds = primary ? ['F4b'] : ['F13'];
      gainedEvidenceIds = primary ? ['carbon-blank'] : ['source-receipt'];
    } else if (act === 3) {
      moveTo = 'power';
      learnedFactIds = primary ? ['F1', 'F12'] : ['F2'];
      gainedEvidenceIds = primary ? ['backup-clock-key'] : [];
    } else if (act === 4) {
      moveTo = 'vault';
      learnedFactIds = primary ? ['F7', 'F7a'] : ['F6', 'F7b'];
      gainedEvidenceIds = primary ? ['original-dossier'] : ['vault-manifest'];
    } else if (act === 5) {
      moveTo = 'hall';
      learnedFactIds = primary ? ['F9', 'F10'] : ['F9', 'F10', 'F9b', 'F10b'];
    } else {
      moveTo = 'hall';
      decision = route === 'published' ? 'publish' : route === 'sealed' ? 'seal' : 'redacted';
    }
    return [{
      roleId: action.roleId,
      understood: action.text,
      outcome: 'accept',
      privateText: privateText[act],
      publicBeat: primary
        ? ['两组密封记录和纸张被并排核对，细节开始互相印证。', '阅览室的目录补上了缺失批次。',
          '配电设备的时间线被整理出来。', 'D-09 的箱盖被打开。',
          '旧报道、值班副表和证词被摆上同一张桌子。', '接收窗口前的处理意见被写明。'][act - 1]
        : ['登记簿的最后一笔被逐行核对。', '借阅凭条通过公开目录完成复核。',
          '照明回路被确认是手动断开。', '库房门短暂开启的记录被留档。',
          '补签人的证词补上了另一条时间线。', '另一名见证人确认了处理意见。'][act - 1],
      learnedFactIds,
      gainedEvidenceIds,
      moveTo,
      decision,
      irreversible: false,
      observation: null,
      source: 'model',
    }];
  });
  return { entries, usage: null, downgradeReason: null };
}

try {
  for (const demo of demos) {
    const roomId = store.createRoom(demo.players[0], 2, now, 3, 'preset');
    const room = store.snapshot(roomId, demo.players[0].id, now);
    store.join(room.code, demo.players[1], now);
    store.selectScript(roomId, demo.players[0].id, 'midnight-archive', now);
    store.selectRole(roomId, demo.players[0].id, demo.roles[0], now);
    store.selectRole(roomId, demo.players[1].id, demo.roles[1], now);
    store.start(roomId, demo.players[0].id, now, turnMs);
    for (let turn = 1; turn <= 6; turn++) {
      const current = now + turn * 1_000;
      store.submit(
        roomId, demo.players[0].id, turn, `demo-${demo.route}-${turn}-a`,
        turn === 6 ? '我把原件和复核材料提交给接收窗口，并写下最终处理意见。' : '我核对封条、登记和设备记录。',
        current, resolveMs,
      );
      store.submit(
        roomId, demo.players[1].id, turn, `demo-${demo.route}-${turn}-b`, '我补齐材料来源，再和同伴交换发现。',
        current, resolveMs,
      );
      const pending = { roomId, turn, deadlineAt: current + resolveMs };
      const input = store.engineInput(pending);
      if (!input) throw new Error(`Missing engine input for ${demo.route} act ${turn}`);
      const resolution = settleV3(input, 'model', null, ruling(demo.route, input));
      if (!store.settle(pending, resolution, current + 100, turnMs)) {
        throw new Error(`Unable to settle ${demo.route} act ${turn}`);
      }
    }
    store.setTitle(roomId, demo.players[0].id, demo.suffix, now + 10_000);
    const recap = store.recap(roomId, demo.players[0].id);
    console.log(`${demo.suffix}: ${recap.ending.title}`);
  }
  console.log(JSON.stringify({ rooms: store.listRooms(accounts[0].id).length }));
} finally {
  store.close();
}
