import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { recapSchema, snapshotSchema, type RoomSnapshot } from '@night/shared';
import { buildServer } from '../src/app.js';
import type { Account } from '../src/auth.js';
import type { EngineInput, StoryResolution } from '../src/story/rules.js';
import type { V3Adjudicator, V3Interpretation, V3Ruling } from '../src/story/v3-model.js';

type Route = 'published' | 'redacted' | 'sealed';
type Demo = {
  route: Route;
  suffix: string;
  roles: [string, string];
  accounts: [Account, Account];
  password: (index: number) => string;
};

const root = fileURLToPath(new URL('../../../', import.meta.url));
const accounts = JSON.parse(readFileSync(join(root, 'data/dev-accounts.json'), 'utf8')) as Account[];
const output = join(root, 'artifacts/v1-demo-records');
const databasePath = resolve(process.env.DEMO_DATABASE_PATH ?? join(root, 'data/v1.sqlite3'));
const password = (index: number) => `ArchiveDev-${String(index + 1).padStart(2, '0')}`;

const demos: Demo[] = [
  { route: 'published', suffix: '第七个名字', roles: ['archivist', 'reporter'], accounts: [accounts[0], accounts[1]], password },
  { route: 'redacted', suffix: '不能写出的姓名', roles: ['volunteer', 'reporter'], accounts: [accounts[1], accounts[2]], password },
  { route: 'sealed', suffix: '留给复核的一夜', roles: ['archivist', 'technician'], accounts: [accounts[0], accounts[2]], password },
];

const privateText: Record<number, string> = {
  1: '你在应急灯下逐项核对，柜门封条、登记簿和纸张的细节开始对上了。至少可以确认，柜里的东西不是停电后才被换走的。',
  2: '阅览室的旧目录和复写纸领用记录补上了第二层线索。现在你知道替代件来自哪里，也知道旧事故还有一份没被找到的记录。',
  3: '配电间里，备用记录机仍在独立计时。灯灭和柜门开启的先后终于有了清楚的时间差。',
  4: '库房的待销毁清单和箱内材料对上了。原件没有离开档案馆，它就藏在 D-09。',
  5: '交接大厅里，旧事故的补签经过和当夜空岗者终于连成一条可以复核的链。窗口仍在等你们写下最终处理意见。',
  6: '接收员把窗口前的灯调亮了一格。你们已经知道这份材料意味着什么，现在只剩下如何让它离开档案馆。',
};

const publicBeat: Record<number, [string, string]> = {
  1: ['封条与留档拓片被并排放在柜前，两处墨点的方向不一样。', '登记簿最后一笔和留底复写页被逐行核对，签名栏的空白被圈了出来。'],
  2: ['旧目录和复写纸领用记录在阅览桌上摊开，缺失的批次被标了出来。', '一张匿名借阅凭条通过公开目录完成复核。'],
  3: ['配电箱和备用登记机同时亮起小灯，两组时间被写在纸上。', '照明回路的闸刀被确认是手动拉下的。'],
  4: ['D-09 箱盖被掀开，一册带褪色红签的旧册露了出来。', '温湿度曲线证明库房门在登记前后短暂开启过。'],
  5: ['旧报道、值班表副页和补签人的证词被摆到同一张桌上。', '老周回忆起楼梯口的手电光，陈立言承认那一页是后来补的。'],
  6: ['接收窗口前，最后一份处理意见被写明。', '窗口外的脚步慢了下来，所有人都在等材料被放进哪一只袋子里。'],
};

function adjudicator(route: Route): V3Adjudicator {
  return async (input: EngineInput): Promise<V3Interpretation> => {
    const entries: V3Ruling[] = input.actions.flatMap((action, index) => {
      if (!action.text) return [];
      const act = input.turnNumber;
      const role = action.roleId;
      const primary = index === 0;
      let learnedFactIds: string[] = [];
      let gainedEvidenceIds: string[] = [];
      let moveTo: 'archive' | 'reading' | 'power' | 'vault' | 'hall' = 'archive';
      let decision: V3Ruling['decision'] = null;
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
        roleId: role,
        understood: action.text,
        outcome: 'accept',
        privateText: privateText[act],
        publicBeat: publicBeat[act][primary ? 0 : 1],
        learnedFactIds,
        gainedEvidenceIds,
        moveTo,
        decision,
        irreversible: false,
        observation: act === 5 ? '旧记录与现场人的证词终于在同一时刻对上了。' : null,
        source: 'model',
      }];
    });
    return { entries, usage: null, downgradeReason: null };
  };
}

async function main() {
  if (process.env.DEMO_RESET === '1' && existsSync(databasePath)) rmSync(databasePath);
  mkdirSync(output, { recursive: true });
  const sessionAccounts = [...new Map(accounts.map((account) => [account.id, account])).values()];
  let activeAdjudicator: V3Adjudicator = adjudicator('published');
  const { app } = buildServer({
    databasePath,
    accounts: sessionAccounts,
    mode: 'llm',
    resolveModel: async (input): Promise<StoryResolution> => {
      throw new Error(`Unexpected legacy resolver: ${input.turnNumber}`);
    },
    adjudicateV3: (input, gate) => activeAdjudicator(input, gate),
    turnSeconds: 20,
    resolveSeconds: 2,
    automaticTicks: true,
    logger: false,
  });
  const origin = await app.listen({ host: '127.0.0.1', port: 0 });
  const request = async (path: string, token?: string, body?: object, method?: string) => {
    const response = await fetch(`${origin}/api/v1${path}`, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const raw = await response.text();
    const json = raw ? JSON.parse(raw) as unknown : undefined;
    if (!response.ok) throw new Error(`${path}: ${response.status} ${raw}`);
    return json;
  };

  try {
    for (const demo of demos) {
      activeAdjudicator = adjudicator(demo.route);
      const accountIndexes = demo.accounts.map((account) => accounts.findIndex((candidate) => candidate.id === account.id));
      const tokens = await Promise.all(demo.accounts.map(async (account, index) => {
        const login = await request('/auth/login', undefined, {
          username: account.username, password: demo.password(accountIndexes[index]),
        }) as { token: string };
        return login.token;
      }));
      let room = snapshotSchema.parse(await request('/rooms', tokens[0], { capacity: 2 }));
      await request('/rooms/join', tokens[1], { code: room.code });
      room = snapshotSchema.parse(await request(`/rooms/${room.id}/script`, tokens[0], { scriptId: 'midnight-archive' }));
      await request(`/rooms/${room.id}/role`, tokens[0], { roleId: demo.roles[0] });
      await request(`/rooms/${room.id}/role`, tokens[1], { roleId: demo.roles[1] });
      room = snapshotSchema.parse(await request(`/rooms/${room.id}/start`, tokens[0], {}));

      for (let turn = 1; turn <= 6; turn++) {
        const texts = [
          turn === 6
            ? '我把原件和复核材料提交给接收窗口，并写下最终处理意见。'
            : `第${turn}幕，我在档案室核对封条、登记簿和设备记录，并把能互相印证的线索整理出来。`,
          `第${turn}幕，我沿阅览室、配电间和库房补齐时间和材料来源，再和同伴交换发现。`,
        ];
        await Promise.all(tokens.map((token, index) => request(`/rooms/${room.id}/action`, token, {
          turn, requestId: `demo-${demo.route}-${turn}-${index}`, text: texts[index],
        })));
        room = await waitForAdvance(room.id, tokens[0], turn);
      }
      if (room.phase !== 'ENDED') throw new Error(`${demo.route} did not end`);
      await request(`/rooms/${room.id}/title`, tokens[0], { suffix: demo.suffix }, 'PATCH');
      const recap = recapSchema.parse(await request(`/rooms/${room.id}/recap`, tokens[0]));
      writeFileSync(join(output, `${demo.route}.json`), `${JSON.stringify(recap, null, 2)}\n`);
      writeFileSync(join(output, `${demo.route}.md`), markdown(recap));
      console.log(`${demo.suffix}: ${recap.ending.title}, ${recap.turns.length} acts`);
    }
  } finally {
    await app.close();
  }

  async function waitForAdvance(roomId: string, token: string, previous: number): Promise<RoomSnapshot> {
    for (let poll = 0; poll < 120; poll++) {
      const current = snapshotSchema.parse(await request(`/rooms/${roomId}`, token));
      if (current.phase === 'ENDED' || (current.phase === 'COLLECTING' && current.turn > previous)) return current;
      await sleep(100);
    }
    throw new Error(`Room ${roomId} did not advance after act ${previous}`);
  }
}

function markdown(recap: ReturnType<typeof recapSchema.parse>) {
  return [
    `# ${recap.displayTitle}`,
    '',
    `结局：${recap.ending.title}`,
    '',
    recap.ending.text,
    '',
    ...recap.turns.flatMap((turn, index) => [
      `## 第 ${turn.turn} 幕 · ${turn.scene}`,
      '',
      turn.text,
      '',
      ...(recap.actions[index] ?? []).map((action) => `- **${action.roleName ?? action.userName}**：${action.action}`),
      '',
    ]),
    '## 局后真相',
    '',
    recap.truth.summary,
    '',
    ...recap.truth.facts.map((fact) => `- **${fact.title}**：${fact.text}`),
    '',
    `结局原因：${recap.truth.endingReason}`,
    '',
  ].join('\n');
}

void main();
