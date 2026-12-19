import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createModelClient } from '../src/story/model.js';

const input = process.argv[2];
const force = process.argv.includes('--force');
if (!input) throw new Error('Usage: generate-story-ending.ts <story-report.json> [--force]');
const file = resolve(process.env.INIT_CWD ?? process.cwd(), input);

const report = JSON.parse(readFileSync(file, 'utf8')) as {
  model?: string;
  turns: {
    turn: number;
    actions: { actor: string; text: string }[];
    publicText: string;
  }[];
  finalEvents?: unknown[];
  outcome?: { id: string; title: string; text: string } | null;
  roles?: { user: string; roleId: string; roleName: string }[];
  presentationEnding?: { title: string; ending: string; epilogue: string; usage: unknown };
  [key: string]: unknown;
};

if (report.presentationEnding && !force) {
  console.log('The report already contains a generated showcase ending; use --force to replace it.');
  process.exit(0);
}
if (report.outcome?.id !== 'undetermined' && !force) {
  console.log('The engine already produced a non-ambiguous ending; no generated epilogue is needed.');
  process.exit(0);
}

const options = {
  baseUrl: process.env.OPENAI_BASE_URL || 'https://api.deepseek.com',
  apiKey: process.env.OPENAI_API_KEY || '',
  model: process.env.OPENAI_MODEL || 'deepseek-chat',
  jsonMode: 'object' as const,
};
if (!options.apiKey) throw new Error('OPENAI_API_KEY is required in the server process environment.');

const createSession = createModelClient(options);
const session = createSession();
const reply = await session.request('narration', 1, {
  name: 'showcase_epilogue',
  maxCompletionTokens: 1400,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'ending', 'epilogue'],
    properties: {
      title: { type: 'string', minLength: 2, maxLength: 24 },
      ending: { type: 'string', minLength: 80, maxLength: 280 },
      epilogue: { type: 'string', minLength: 180, maxLength: 520 },
    },
  },
  instructions: [
    '你为一次已经完成的多人叙事游戏写展示版收束。',
    '输入只包含实际发生的玩家行动、公开叙事、动态线索和规则引擎结果。',
    '如果规则结果为未决，不要把它写成胜利、失败或系统报错；写成一个故事已经发生并留下余波的结局。',
    '必须忠实于已经发生的动作和结果，不得新增人物、证据、主谋、证词、死亡、恋情或规则结局。',
    '可以写灯光、纸张、沉默、脚步、窗口关闭和人物各自记住了什么。保持克制、有余味。',
    '不要出现“游戏、规则、任务、成功、失败、未决”等系统词。',
    'title 是章节式标题；ending 是两到三个自然段组成的当夜结局；epilogue 是次日或多年后的短尾声。',
    '只返回 JSON 对象，键严格为 title、ending、epilogue。',
  ].join('\n'),
}, {
  roles: (report.roles ?? []).map(role => ({ role: role.roleName })),
  actions: report.turns.map(turn => ({
    act: turn.turn,
    actions: turn.actions.map(action => action.text),
    public: turn.publicText,
  })),
  events: report.finalEvents ?? [],
  engineEnding: report.outcome,
});

function parseObject(text: string | null): Record<string, unknown> | null {
  if (!text) return null;
  const unwrapped = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  try {
    const value = JSON.parse(unwrapped);
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

const parsed = parseObject(reply.content);
if (
  !parsed
  || typeof parsed.title !== 'string'
  || typeof parsed.ending !== 'string'
  || typeof parsed.epilogue !== 'string'
) throw new Error('The model did not return a valid generated ending.');

report.presentationEnding = {
  title: parsed.title.trim().slice(0, 24),
  ending: parsed.ending.trim().slice(0, 280),
  epilogue: parsed.epilogue.trim().slice(0, 520),
  usage: session.usage,
};
writeFileSync(file, JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  generated: true,
  title: report.presentationEnding.title,
  usage: report.presentationEnding.usage,
  engineOutcome: report.outcome?.id ?? null,
}));
