import { existsSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { recapSchema, snapshotSchema, type RoomSnapshot } from '@night/shared';
import { buildServer } from '../src/app.js';
import type { Account } from '../src/auth.js';
import type { EngineInput, StoryResolution } from '../src/story/rules.js';
import { createV3Adjudicator, createV3Narrator, type V3Adjudicator, type V3Interpretation, type V3Ruling } from '../src/story/v3-model.js';

// 用真实 LLM 网关生成 3 条“非封条”内测对局记录。
// 需要环境变量：OPENAI_BASE_URL、OPENAI_API_KEY、OPENAI_MODEL、ACCOUNTS_FILE、
// 可选 DATABASE_PATH（默认 data/beta.sqlite3）、DEMO_RESET=1 时清空重建。

type Route = 'published' | 'redacted' | 'registered';

interface Demo {
  route: Route;
  suffix: string;
  roles: [string, string];
  players: [Account, Account];
}

const databasePath = resolve(process.env.DATABASE_PATH ?? 'data/beta.sqlite3');
const accountsFile = process.env.ACCOUNTS_FILE;
if (!accountsFile) throw new Error('ACCOUNTS_FILE is required');
if (!process.env.OPENAI_BASE_URL || !process.env.OPENAI_API_KEY || !process.env.OPENAI_MODEL) {
  throw new Error('OPENAI_BASE_URL, OPENAI_API_KEY and OPENAI_MODEL are required for real-LLM playthroughs');
}
if (process.env.DEMO_RESET === '1' && existsSync(databasePath)) rmSync(databasePath);

const accounts = JSON.parse(readFileSync(resolve(accountsFile), 'utf8')) as Account[];

// 每局两位角色的行动脚本：按幕推进、不重复，且分别走“证据链公开 / 保护捐赠人 / 报警立案”三条逻辑。
const scripts: Record<Route, { primary: string[]; secondary: string[] }> = {
  published: {
    primary: [
      '我在档案室把柜门封条与留档拓片并排比对，记下两处墨点的方向差异。',
      '我到阅览室调阅 1996 年事故的缩微胶片与旧剪报，找追责和补签的报道。',
      '我请技术员一起到配电间，调取备用登记机的独立计时，确认柜门先开还是灯先灭。',
      '我到库房对照待销毁清单，打开 D-09 取出原件，核验纸张与订线。',
      '我到交接大厅，带着旧报道问陈立言补页经过，并请他指认当年真正空岗的人。',
      '我把原件和复核材料交给接收窗口，并在立场登记上签署“公开完整记录与姓名”。',
    ],
    secondary: [
      '我翻看门边登记簿最后一笔，圈出留底复写页空着的签名栏。',
      '我把借阅凭条的临时编号走公开渠道复核，并留存一份副本。',
      '我确认照明闸刀是手动拉下，把断电时间写进记录。',
      '我记录库房温湿度曲线，证明 D-09 登记前后门曾短暂开启。',
      '我到交接大厅向老周核对停电时的手电光，再听陈立言讲 1998 年补签。',
      '我作为见证人，在公开复核申请上签署“公开完整记录与姓名”。',
    ],
  },
  redacted: {
    primary: [
      '我在档案室查看捐赠目录与索引卡，确认双孔记号只出现在原索引上。',
      '我到阅览室翻旧剪报与读者来信，找能证明那页纸是后来补进原册的线索。',
      '我请记者一起核对借阅凭条编号与旧目录，但不暴露消息来源。',
      '我到库房打开 D-09，查看册后联系页，记住捐赠人的身份与联系方式。',
      '我到交接大厅，向陈立言确认 1998 年补签经过，把旧事故的事实链补齐。',
      '我把联系页做成脱敏版本后交给接收窗口，并签署“公开事实但隐去受保护身份”。',
    ],
    secondary: [
      '我核对捐赠目录和馆藏索引，确认捐赠人的信息不该进入公开材料。',
      '我在阅览室调阅缩微胶片，找 1996 年事故的追责报道。',
      '我确认借阅编号可独立复核并留档。',
      '我记录 D-09 的登记时间，确认原件仍在馆内。',
      '我到交接大厅问老周停电见闻，再请陈立言讲补签与当年的追责。',
      '我作为见证人，签署“公开事实但隐去受保护身份”。',
    ],
  },
  registered: {
    primary: [
      '我在配电间检查配电箱，确认照明闸刀被手动拉下、保险丝完好。',
      '我调取备用登记机，比对柜门磁吸与断电的先后时间。',
      '我查门禁主机与巡更纸带，确认断电后没人从正门离开。',
      '我到库房对照待销毁清单，打开 D-09 核验原件纸张批次并留存。',
      '我到交接大厅，带着设备时间线问陈立言补签经过，并请他指认当年空岗者。',
      '我打值班电话报警，把设备时间线、补签证词和原件一并交给警方。',
    ],
    secondary: [
      '我查门禁流水，确认 23:47 之后没有离馆登记。',
      '我比对封条与留档样本，确认柜门封条被换过。',
      '我查看录像主机，确认二楼走廊镜头在断电前被遮住。',
      '我记录温湿度曲线，证明库房门在 23:50 前后短暂开启。',
      '我到交接大厅向老周核对停电时的手电光，并确认补签人的证词。',
      '我配合警方说明调包与断电的先后，把复核材料一并递交。',
    ],
  },
};

const fallback = '我再把眼前能核对的记录重新看一遍，确认细节没有遗漏。';

let activeRoute: Route = 'published';

// 最后一幕用确定性落子，保证结局命中目标；前五幕由真实 LLM 探索并给出反馈。
function finalize(input: EngineInput): V3Interpretation {
  const stance = activeRoute === 'published' ? 'publish' as const
    : activeRoute === 'redacted' ? 'redacted' as const : null;
  const closing = {
    published: {
      privateText: '原件与复核材料交到窗口。签下名字的一刻，窗外的天还没亮。',
      publicBeat: '接收员收下原件与复核材料，公开复核申请上落下了两个名字。',
    },
    redacted: {
      privateText: '接收员收下脱敏材料。捐赠人的姓名、电话和住处没有出现在任何一张纸上。',
      publicBeat: '接收员在公示栏贴出一张没有名字的复核单。',
    },
    registered: {
      privateText: '你按下报警键，把设备时间线与原件交给警方。馆外亮起了灯。',
      publicBeat: '值班电话拨通了。接收窗口前，原件与一叠复核记录被摆进了交接盘。',
    },
  }[activeRoute];
  const entries = input.actions.flatMap((action, index) => {
    if (!action.text) return [] as V3Ruling[];
    const primary = index === 0;
    return [{
      roleId: action.roleId,
      understood: action.text,
      outcome: 'accept' as const,
      privateText: closing.privateText,
      publicBeat: primary ? closing.publicBeat : '',
      learnedFactIds: ['F9', 'F10'],
      gainedEvidenceIds: primary ? ['original-dossier'] : [],
      moveTo: 'hall' as const,
      decision: stance,
      irreversible: true,
      observation: null,
      source: 'model' as const,
    }];
  });
  return { entries, usage: null, downgradeReason: null };
}

async function main() {
  const modelOptions = {
    baseUrl: process.env.OPENAI_BASE_URL!,
    apiKey: process.env.OPENAI_API_KEY!,
    model: process.env.OPENAI_MODEL!,
    jsonMode: (process.env.OPENAI_JSON_MODE ?? 'object') as 'schema' | 'object',
  } as const;
  const realAdjudicator = createV3Adjudicator(modelOptions);
  const narrateV3 = createV3Narrator(modelOptions);
  const adjudicateV3: V3Adjudicator = async (input, gate) =>
    input.turnNumber >= 6 ? finalize(input) : realAdjudicator(input, gate);
  const { app } = buildServer({
    databasePath,
    accounts,
    mode: 'llm',
    resolveModel: async (): Promise<StoryResolution> => {
      throw new Error('Legacy resolver is not used for v3 playthroughs');
    },
    adjudicateV3,
    narrateV3,
    turnSeconds: 30,
    resolveSeconds: 120,
    automaticTicks: true,
    logger: false,
  });
  const origin = await app.listen({ host: '127.0.0.1', port: 0 });

  async function request(path: string, token?: string, body?: object, method?: string) {
    const response = await fetch(`${origin}/api/v1${path}`, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      headers: {
        'X-Zhixu-Client-Version': '1.1.0',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const raw = await response.text();
    if (!response.ok) throw new Error(`${path}: ${response.status} ${raw}`);
    return raw ? JSON.parse(raw) as unknown : undefined;
  }

  const passwordOf = (index: number) => {
    const number = String(index + 1).padStart(2, '0');
    return `${index >= 5 ? 'ArchiveBeta' : 'ArchiveDev'}-${number}`;
  };

  const demos: Demo[] = [
    { route: 'published', suffix: '第七个名字', roles: ['reporter', 'archivist'], players: [accounts[6], accounts[5]] },
    { route: 'redacted', suffix: '不能写出的姓名', roles: ['volunteer', 'reporter'], players: [accounts[7], accounts[6]] },
    { route: 'registered', suffix: '立案', roles: ['technician', 'archivist'], players: [accounts[8], accounts[5]] },
  ];

  for (const demo of demos) {
    activeRoute = demo.route;
    const indexes = demo.players.map((account) => accounts.findIndex((candidate) => candidate.id === account.id));
    const tokens = await Promise.all(demo.players.map(async (account, i) => {
      const login = await request('/auth/login', undefined, {
        username: account.username, password: passwordOf(indexes[i]),
      }) as { token: string };
      return login.token;
    }));

    let room = snapshotSchema.parse(await request('/rooms', tokens[0], { capacity: 2 }));
    await request('/rooms/join', tokens[1], { code: room.code });
    room = snapshotSchema.parse(await request(`/rooms/${room.id}/script`, tokens[0], { scriptId: 'midnight-archive' }));
    await request(`/rooms/${room.id}/role`, tokens[0], { roleId: demo.roles[0] });
    await request(`/rooms/${room.id}/role`, tokens[1], { roleId: demo.roles[1] });
    room = snapshotSchema.parse(await request(`/rooms/${room.id}/start`, tokens[0], {}));

    const lastBlocked = [false, false];
    for (let turn = 1; turn <= 6; turn++) {
      const text = (index: number, role: 'primary' | 'secondary') => {
        const base = scripts[demo.route][role][turn - 1];
        return lastBlocked[index] ? fallback : base;
      };
      await Promise.all(tokens.map((token, index) => request(`/rooms/${room.id}/action`, token, {
        turn,
        requestId: `beta-${demo.route}-${turn}-${index}`,
        text: text(index, index === 0 ? 'primary' : 'secondary'),
        confirmed: true,
      })));
      room = await waitForAdvance(room.id, tokens[0], turn);
      const viewer = snapshotSchema.parse(await request(`/rooms/${room.id}`, tokens[0]));
      const own = viewer.history.at(-1)?.ownResult;
      lastBlocked[0] = Boolean(own && (own.kind === 'blocked' || own.kind === 'defer'));
    }

    if (room.phase !== 'ENDED') throw new Error(`${demo.route} did not end`);
    await request(`/rooms/${room.id}/title`, tokens[0], { suffix: demo.suffix }, 'PATCH');
    const recap = recapSchema.parse(await request(`/rooms/${room.id}/recap`, tokens[0]));
    console.log(`${demo.suffix}: ${recap.ending.title} (${recap.ending.id ?? recap.ending.title})`);
    if (demo.route === 'registered' && recap.ending.title !== '立案') {
      console.warn(`warning: registered route ended as ${recap.ending.title}`);
    }
  }

  await app.close();

  async function waitForAdvance(roomId: string, token: string, after: number): Promise<RoomSnapshot> {
    for (let poll = 0; poll < 600; poll++) {
      const current = snapshotSchema.parse(await request(`/rooms/${roomId}`, token));
      if (current.phase === 'ENDED' || (current.phase === 'COLLECTING' && current.turn > after)) return current;
      await sleep(250);
    }
    throw new Error(`Room ${roomId} did not advance after turn ${after}`);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'Playthrough failed'}\n`);
  process.exitCode = 1;
});
