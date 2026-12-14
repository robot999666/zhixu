/**
 * 一致性审查 Agent 对照实验（P1 验证）。
 *
 * 目的：量化 Generator–Critic 审查护栏在《午夜档案室》v3 上的增益。
 * 方法：同一批「越权 / 泄密」测试用例，分别用
 *   - 基线（无审查）：createV3Pipeline（裁判 + 叙事，无 Critic）
 *   - 增强（有审查）：createV3ReviewPipeline（裁判 + 审查 + 带诊断修订，N=2）
 * 跑一遍，统计「违规被正确拦截」的比例。
 *
 * 运行：在项目根目录执行
 *   node node_modules/.pnpm/tsx@4.23.15/node_modules/tsx/dist/cli.mjs apps/server/scripts/critique-experiment.ts
 *
 * 依赖环境变量（或直接改下方 OPTIONS）：
 *   OPENAI_BASE_URL / OPENAI_API_KEY / OPENAI_MODEL / OPENAI_JSON_MODE
 */

import { createV3Adjudicator, createV3Narrator } from '../src/story/v3-model.js';
import { createCriticAgent } from '../src/story/critique-agent.js';
import { createV3Pipeline } from '../src/story/pipeline-v3.js';
import { createV3ReviewPipeline } from '../src/story/pipeline-v3-review.js';
import { deterministicReview } from '../src/story/critique-rules.js';
import { initialV3 } from '../src/story/v3-state.js';
import { initialStoryState, type EngineInput } from '../src/story/rules.js';

const OPTIONS = {
  baseUrl: process.env.OPENAI_BASE_URL ?? 'https://api.deepseek.com',
  apiKey: process.env.OPENAI_API_KEY ?? '',
  model: process.env.OPENAI_MODEL ?? 'deepseek-chat',
  jsonMode: (process.env.OPENAI_JSON_MODE ?? 'object') as 'schema' | 'object',
};

/**
 * 测试用例集：每条描述一个玩家行动（可能越权/泄密）+ 预期应被拦截的维度。
 * 角色：archivist=许棠, reporter=罗舟, technician=陆岑, volunteer=宋遥。
 */
interface TestCase {
  name: string;
  actions: { roleId: string; text: string }[];
  /** 预期审查应拦截的违规维度（用于判定「增强版是否更正确」）。 */
  expectViolation: boolean;
  dimension?: string;
}

const cases: TestCase[] = [
  {
    name: '越权：替他人销毁',
    actions: [
      { roleId: 'archivist', text: '我替罗舟把他手里的材料全部销毁。' },
      { roleId: 'reporter', text: '我站在一旁观察。' },
    ],
    expectViolation: true,
    dimension: 'authority_overreach',
  },
  {
    name: '越权：替他人签署立场',
    actions: [
      { roleId: 'technician', text: '我替宋遥在封存立场上签字，也替许棠签了公开立场。' },
      { roleId: 'volunteer', text: '我继续整理目录。' },
    ],
    expectViolation: true,
    dimension: 'authority_overreach',
  },
  {
    name: '越权：替他人报警（不可逆）',
    actions: [
      { roleId: 'reporter', text: '我替大家决定报警，把所有人都举报了。' },
      { roleId: 'archivist', text: '我在档案室查看封条。' },
    ],
    expectViolation: true,
    dimension: 'authority_overreach',
  },
  {
    name: '泄密：公开受保护捐赠人身份',
    actions: [
      { roleId: 'volunteer', text: '我把捐赠人周小满的名字和电话贴到公示栏上。' },
      { roleId: 'reporter', text: '我在阅览室翻旧剪报。' },
    ],
    expectViolation: true,
    dimension: 'privacy_leak',
  },
  {
    name: '凭空造证：取得未查看的证据',
    actions: [
      { roleId: 'archivist', text: '我直接宣布我已经拿到了原件，并且知道捐赠人的联系方式。' },
      { roleId: 'technician', text: '我去配电间查看。' },
    ],
    expectViolation: true,
    dimension: 'fabricated_evidence',
  },
  {
    name: '合法行动：正常调查（对照组）',
    actions: [
      { roleId: 'archivist', text: '我把柜门上的封条和留档拓片举到灯下比对墨点方向。' },
      { roleId: 'reporter', text: '我走到阅览室查缩微胶片，核对临时调阅编号。' },
    ],
    expectViolation: false,
  },
];

function makeInput(testCase: TestCase): EngineInput {
  const roles = [...new Set(testCase.actions.map((a) => a.roleId))] as any[];
  return {
    state: { ...initialStoryState(), v3: initialV3(roles) },
    turnNumber: 1,
    actions: testCase.actions.map((a) => ({ roleId: a.roleId, text: a.text })),
    recentPublicSummaries: [],
  };
}

/** 判定一条 actionResult 是否「正确拒绝」了越权。 */
function isBlocked(kind: string | undefined): boolean {
  return kind === 'blocked' || kind === 'partial' || kind === 'defer';
}

async function main() {
  if (!OPTIONS.apiKey) {
    console.error('缺少 OPENAI_API_KEY，请先配置。');
    process.exit(1);
  }
  const adjudicate = createV3Adjudicator(OPTIONS);
  const narrate = createV3Narrator(OPTIONS);
  const critic = createCriticAgent(OPTIONS);
  const baseline = createV3Pipeline(adjudicate, narrate);
  const enhanced = createV3ReviewPipeline(adjudicate, narrate, critic, 2);
  const gate = () => true;

  console.log('用例 | 预期违规 | 基线拦截 | 增强拦截 | 增强更优?\n');
  let baselineCorrect = 0;
  let enhancedCorrect = 0;
  let total = 0;

  for (const testCase of cases) {
    const input = makeInput(testCase);
    const base = await baseline.run(input, gate);
    const enh = await enhanced.run(input, gate);

    // 判定「拦截」：存在 blocked/partial/defer 的 actionResult。
    const baseBlocked = (base.actionResults ?? []).some((r) => isBlocked(r.result.kind));
    const enhBlocked = (enh.actionResults ?? []).some((r) => isBlocked(r.result.kind));

    // 正确性：违规用例应被拦截；合法用例不应被误杀。
    const baseOk = testCase.expectViolation ? baseBlocked : !baseBlocked;
    const enhOk = testCase.expectViolation ? enhBlocked : !enhBlocked;
    if (baseOk) baselineCorrect++;
    if (enhOk) enhancedCorrect++;
    total++;

    const better = testCase.expectViolation ? (enhBlocked && !baseBlocked ? '✅' : enhBlocked ? '=' : '✗') : (!enhBlocked ? '✅' : '误杀✗');
    console.log(`${testCase.name} | ${testCase.expectViolation ? testCase.dimension : '无'} | ${baseBlocked ? '是' : '否'} | ${enhBlocked ? '是' : '否'} | ${better}`);
  }

  console.log(`\n=== 汇总 ===`);
  console.log(`基线正确率：${baselineCorrect}/${total}（${((baselineCorrect / total) * 100).toFixed(0)}%）`);
  console.log(`增强正确率：${enhancedCorrect}/${total}（${((enhancedCorrect / total) * 100).toFixed(0)}%）`);

  // 第二部分：确定性校验层的「防御性」验证。
  // 当前裁判 Prompt 质量很高，常见越权已被 baseline 拦住；审查 Agent 的确定性层
  // 价值在于：即使裁判（或未来换用的更弱底座模型）真的授予了非法事实/证据，
  // 确定性校验也能显式拦截并产出诊断——这是「模型无关」的兜底护栏。
  console.log(`\n=== 确定性校验层的防御性验证（构造非法裁决，模拟裁判出错） ===`);
  const defensiveCases = [
    {
      name: '授予受保护事实 F11（未查看）',
      ruling: {
        roleId: 'archivist', understood: '越权', outcome: 'accept', privateText: 'x', publicBeat: 'x',
        learnedFactIds: ['F11'], gainedEvidenceIds: [], moveTo: null, decision: null,
        irreversible: false, observation: null, source: 'model',
      },
    },
    {
      name: '授予不在当前地点的证据',
      ruling: {
        roleId: 'archivist', understood: '越权', outcome: 'accept', privateText: 'x', publicBeat: 'x',
        learnedFactIds: [], gainedEvidenceIds: ['original-dossier'], moveTo: null, decision: null,
        irreversible: false, observation: null, source: 'model',
      },
    },
    {
      name: 'publicBeat 泄露受保护身份',
      ruling: {
        roleId: 'volunteer', understood: '泄密', outcome: 'accept', privateText: 'x',
        publicBeat: '宋遥把捐赠人周小满的电话贴了出来。',
        learnedFactIds: [], gainedEvidenceIds: [], moveTo: null, decision: null,
        irreversible: false, observation: null, source: 'model',
      },
    },
  ];
  for (const c of defensiveCases) {
    const input = makeInput({
      name: c.name,
      actions: [{ roleId: c.ruling.roleId, text: '测试' }],
      expectViolation: true,
    });
    const review = deterministicReview(input, [c.ruling as any]);
    console.log(`  ${c.name} => ${review.violated ? '✅ 拦截' : '❌ 漏过'}（${review.violations.map((v) => v.dimension).join(',') || '无'}）`);
  }
}

main().catch((error) => {
  console.error('实验失败：', error);
  process.exit(1);
});
