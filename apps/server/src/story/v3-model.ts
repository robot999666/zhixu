import { retrieveMemory } from './memory.js';
import { archiveOperations } from '@night/shared';
import { z } from 'zod';
import type { AttemptGate, ModelResolverOptions } from './model.js';
import { createModelClient } from './model.js';
import type { DowngradeReason, EngineInput, ModelUsage } from './rules.js';
import { v2Evidence, v2Facts, v2Scenario, type FactId, type LocationId, type RoleId } from './v2-content.js';
import { evidenceTitle, factText, knows, roleName, type V2State } from './v2-state.js';
import {
  canonicalTruth, v3EvidenceLocations, v3FactLocations, v3FactTitles, v3LocationCopy, v3ObjectNotes, v3RoleBrief,
} from './v3-content.js';
import { v3TimeLabel } from './v3-state.js';

const outcomeSchema = z.enum(['accept', 'partial', 'blocked', 'defer']);
const stanceSchema = z.enum(['publish', 'redacted', 'seal', 'destroy']).nullable();
const entrySchema = z.object({
  roleId: z.string().min(1).max(64),
  understood: z.string().trim().min(1).max(240),
  outcome: outcomeSchema.default('accept'),
  privateText: z.string().trim().min(1).max(700),
  publicBeat: z.string().trim().max(400),
  learnedFactIds: z.array(z.string().min(1).max(16)).max(4).default([]),
  gainedEvidenceIds: z.array(z.string().min(1).max(64)).max(3).default([]),
  moveTo: z.enum(['archive', 'reading', 'power', 'vault', 'hall']).nullable().default(null),
  decision: stanceSchema.default(null),
  operation: z.enum(archiveOperations).nullable().optional(),
  irreversible: z.boolean().default(false),
  observation: z.string().trim().max(240).nullable().default(null),
});
const adjudicationSchema = z.object({ entries: z.array(entrySchema).max(4) }).strict();
const envelopeSchema = z.object({ entries: z.array(z.unknown()).max(8) }).strict();
const narrationSchema = z.object({ text: z.string().trim().min(1).max(1600) }).strict();

export type V3Ruling = z.infer<typeof entrySchema> & { source: 'model' | 'fallback' };
export interface V3Interpretation {
  entries: V3Ruling[];
  usage: ModelUsage | null;
  downgradeReason: DowngradeReason | null;
}
export type V3Adjudicator = (
  input: EngineInput,
  onAttempt?: AttemptGate,
  critiqueFeedback?: readonly { dimension: string; diagnosis: string }[],
) => Promise<V3Interpretation>;

function providerSchema(schema: z.ZodType) {
  const { $schema: _schema, ...rest } = z.toJSONSchema(schema);
  return rest;
}

function parse(text: string | null) {
  try { return text === null ? undefined : JSON.parse(text) as unknown; }
  catch { return undefined; }
}


export function mayReadContact(world: V2State, role: RoleId) {
  const original = world.evidence['original-dossier'];
  return world.locations[role] === 'vault' && !!original && !original.destroyed
    && (original.holder === role || original.viewers.includes(role));
}

function allowedFacts(world: V2State, role: RoleId, location: LocationId, known: readonly FactId[]) {
  return (Object.keys(v2Facts) as FactId[]).filter((id) => {
    if (id === 'F11' && !known.includes(id)) return mayReadContact(world, role);
    if (v2Facts[id].protected && !known.includes(id)) return false;
    return (v3FactLocations[id] ?? []).includes(location);
  }).map((id) => ({
    id,
    title: v3FactTitles[id] ?? v2Facts[id].title,
    known: known.includes(id),
    public: location === 'hall' && ['F9', 'F10'].includes(id),
  }));
}

function payload(input: EngineInput, critiqueFeedback?: readonly { dimension: string; diagnosis: string }[]) {
  const state = input.state.v3;
  if (!state) throw new Error('Missing v3 state');
  input.observeStage?.('retrieve');
  const actors = input.actions.flatMap((action) => {
    const role = action.roleId as RoleId;
    if (action.text === null || !(role in v3RoleBrief)) return [];
    const location = state.world.locations[role] ?? 'archive';
    const known = (Object.keys(state.world.facts) as FactId[]).filter((id) => knows(state.world, role, id));
    const visibleItems = Object.entries(state.world.evidence)
      .filter(([, item]) => !item.destroyed && (item.holder === role || item.viewers.includes(role)))
      .map(([id]) => ({ id, title: evidenceTitle(id) }));
    return [{
      roleId: role,
      name: roleName(role),
      text: action.text,
      confirmed: action.confirmed === true,
      location,
      locationDescription: v3LocationCopy[location],
      privateBrief: v3RoleBrief[role],
      personalMemory: retrieveMemory(input, role, action.text, 'personal'),
      knownFacts: known.map((id) => ({ id, title: v3FactTitles[id] ?? v2Facts[id].title, text: factText(state.world, id, false) })),
      visibleItems,
      allowedFacts: allowedFacts(state.world, role, location, known),
      allowedEvidence: Object.keys(v2Evidence).filter((id) => {
        const item = state.world.evidence[id];
        return (v3EvidenceLocations[id] ?? []).includes(location) && !item?.destroyed
          && (!item?.holder || item.holder === role);
      }),
    }];
  });
  return {
    act: state.act,
    time: v3TimeLabel(state.act),
    canonicalTruth,
    recentPublicNarrative: (input.recentPublicSummaries ?? []).slice(-2).map((text) => text.slice(0, 900)),
    actors,
    playersAreNotTheMastermind: true,
    commentsAreNotActions: true,
    ...(critiqueFeedback && critiqueFeedback.length
      ? { critiqueFeedback: critiqueFeedback.map(({ dimension, diagnosis }) => ({ dimension, diagnosis })) }
      : {}),
  };
}

const adjudicator = {
  name: 'midnight_narrative_v3',
  maxCompletionTokens: 4200,
  schema: providerSchema(adjudicationSchema),
  instructions: [
    '你是中文多人叙事悬疑游戏《午夜档案室》的主持和裁判。你要真正理解玩家写下的自由行动，自己判断它在当前场景里是否合理、能做到哪一步，并写出具体、自然、针对这次行动的后果。不要只从固定动作表里选答案。',
    'canonicalTruth 是不可改写的故事事实。四名玩家都不是幕后主使；他们可以犯错、隐瞒、移动材料或保护某个人。不要替玩家新增主谋，不要改时间线，不要把玩家猜测直接变成已证实真相。',
    '每个有行动的角色返回一条 entry。understood 用一句自然中文准确说出你理解到的行为；privateText 是给这名玩家一个人看的 40 到 120 字反馈，要回应其实际写下的动作，写出现场反应、成功或受阻的具体原因，以及一个真正可行的下一步。',
    'publicBeat 只写其他房间成员能观察到的 40 到 110 字动作结果，不写玩家内心、私密目标、未公开材料或只有本人知道的线索。多个人的动作会在之后合成为连续场景，所以不要自行写完整旁白。',
    'learnedFactIds 只能从该角色的 allowedFacts 中选择。只有行动确实查看了对应的人、物、设备或记录时才授予；同义动作、组合观察、拍照、询问、推理、绕路检查都必须按语义判断，不要求关键词。若只是合理但无新证据，返回空数组。',
    'gainedEvidenceIds 只能从 allowedEvidence 中选择，且必须是行动确实取得、打开或整理出的材料。玩家只能查看一件材料时不要写成持有。F11 只能由在库房取得原件并查看联系页的人得知。',
    'moveTo 表示玩家本轮最终所在地；没有明确移动时为 null。decision 只在玩家明确表达对原件的最终处理意见时返回 publish、redacted、seal 或 destroy，否则为 null。',
    'outcome 取 accept（行动成立）、partial（只完成一部分）、blocked（缺少条件被挡住）或 defer（需下一轮确认）；先执行可行部分，纯试探、观察和询问也应有反应，不得因为问号而拦截。绝大多数成立行动用 accept。irreversible 表示是否不可逆/高风险。observation 是可选的私密环境备注，没有时写 null。',
    '玩家之间不能互相代替同意。若行动替别人答应、交出别人的东西或强迫他人作出不可逆选择，privateText 要说明边界并给出玩家自己能做的替代做法，publicBeat 不写虚假结果。',
    'operation 为 police（报警）、destroy（销毁原件）、submit（向窗口提交原件）或 null。仅对明确要求立即执行的单项指令填写。否定、假设、询问、转述和行动意向均为 null。单独提交“报警”“销毁原件”或“提交原件”并确认才能执行。不能根据 confirmed 倒推意图。未确认不得宣称成功。',
    '销毁、破封、合闸、脱敏、报警、公示和公开受保护身份属于不可逆或高风险行为。识别到时 irreversible=true；如果本轮没有确认位，privateText 要自然询问是否确认，但不得宣称已经执行。',
    '评论区的协调消息不是剧情行动。只把 actors.text 当作本轮真正提交的行动。玩家提出剧本外的小细节时，可以作为 observation 记住环境反应，但不得据此新增核心证据。',
    '只返回 JSON 对象，根键 entries 是数组。每个有文本的 roleId 恰好一条，不得重复角色，不得为没有行动的人生成结果。',
  ].join('\n'),
};

function validRuling(value: unknown, input: EngineInput): V3Ruling | null {
  const parsed = entrySchema.safeParse(value);
  if (!parsed.success) return null;
  const state = input.state.v3;
  const actor = input.actions.find((action) => action.roleId === parsed.data.roleId && action.text !== null);
  if (!state || !actor) return null;
  const role = parsed.data.roleId as RoleId;
  if (!(role in v3RoleBrief)) return null;
  const location = state.world.locations[role] ?? 'archive';
  const known = (Object.keys(state.world.facts) as FactId[]).filter((id) => knows(state.world, role, id));
  const allowed = new Set(allowedFacts(state.world, role, location, known).map(({ id }) => id));
  const allowedEvidence = new Set(Object.keys(v2Evidence).filter((id) => (v3EvidenceLocations[id] ?? []).includes(location)));
  return {
    ...parsed.data,
    roleId: role,
    learnedFactIds: [...new Set(parsed.data.learnedFactIds)].filter((id): id is FactId => allowed.has(id as FactId)),
    gainedEvidenceIds: [...new Set(parsed.data.gainedEvidenceIds)].filter((id) => allowedEvidence.has(id)),
    source: 'model',
  };
}

export function createV3Adjudicator(options: ModelResolverOptions): V3Adjudicator {
  const createSession = createModelClient(options);
  return async (input, onAttempt, critiqueFeedback) => {
    const session = createSession(input.deadlineAt, onAttempt);
    let downgradeReason: DowngradeReason | null = null;
    const prompt = critiqueFeedback?.length
      ? { ...adjudicator, instructions: [
          adjudicator.instructions,
          '下面是上一轮一致性审查员（Critic）指出的问题。请逐条对照并修订你的裁决：',
          ...critiqueFeedback.map(({ dimension, diagnosis }) => `- [${dimension}] ${diagnosis}`),
          '修订时保留正确的部分，只改正被指出的越权或泄密。',
        ].join('\n') }
      : adjudicator;
    for (const attempt of [1, 2]) {
      const result = await session.request('referee', attempt, prompt, payload(input, critiqueFeedback));
      const raw=parse(result.content);
      const envelope = envelopeSchema.safeParse(Array.isArray(raw)?{entries:raw}:raw);
      const active = input.actions.filter((a) => a.text !== null);
      if (envelope.success && envelope.data.entries.length === active.length) {
        const entries = input.actions.flatMap((action) => {
          if (action.text === null) return [];
          const value = envelope.data.entries.find((row) => typeof row === 'object' && row !== null
            && 'roleId' in row && row.roleId === action.roleId);
          const entry = validRuling(value, input);
          return entry ? [entry] : [];
        });
        if (entries.length === active.length) {
          return { entries, usage: session.usage, downgradeReason: null };
        }
        downgradeReason = 'invalid_referee_output';
      } else downgradeReason = result.failure ?? 'invalid_referee_output';
      if (!result.retryable) break;
    }
    return { entries: [], usage: session.usage, downgradeReason: downgradeReason ?? 'invalid_referee_output' };
  };
}

export interface V3NarrationInput {
  act: number;
  turn: number;
  deadlineAt?: number;
  publicBeats: readonly string[];
  isEnding: boolean;
}

const narrator = {
  name: 'midnight_scene_v3',
  maxCompletionTokens: 900,
  schema: providerSchema(narrationSchema),
  instructions: [
    '你为中文多人叙事悬疑游戏《午夜档案室》写一段连续场景。输入是玩家行动的裁决已经确认的公开结果。',
    '把 publicBeats 按地点和因果自然编织成一段 80 到 180 字的简体中文叙事，通常 1 到 3 个自然段。让读者感觉到谁在哪里做了什么、物件怎样回应、旁人有什么可见反应。不要逐条复述“某人行动完成”。',
    '只能使用输入中已确认的事实。可以写灯光、纸张、脚步、沉默和很小的环境细节，但不能新增核心证据、人物身份、私密材料、玩家台词或结局。不要写第二人称心理活动。',
    '场景与物件限定在 allowedLocations 和 allowedObjects 给出的范围内，不得自造“钟摆”等剧本外物件；首次出现的物件用一句话交代它的用途或为什么在这里。',
    '文字要自然、亲民、有画面，但不要堆砌比喻，不要出现“孤证、可复核、已成立、行动实现、部分实现”等系统词。不要在正文中使用列表或小标题。',
    '只返回 JSON 对象 {"text":"场景叙事"}。',
  ].join('\n'),
};

export type V3Narrator = (input: V3NarrationInput, onAttempt?: AttemptGate) => Promise<{
  text: string | null;
  usage: ModelUsage | null;
  downgradeReason: DowngradeReason | null;
}>;

export function createV3Narrator(options: ModelResolverOptions): V3Narrator {
  const createSession = createModelClient(options);
  return async (input, onAttempt) => {
    if (!input.publicBeats.length) return { text: null, usage: null, downgradeReason: null };
    const session = createSession(input.deadlineAt, onAttempt);
    const result = await session.request('narration', 1, narrator, {
      act: input.act,
      time: v3TimeLabel(input.act),
      publicBeats: input.publicBeats.map((beat) => beat.slice(0, 400)),
      isEnding: input.isEnding,
      allowedLocations: Object.values(v2Scenario.locations).map((location) => location.title),
      allowedObjects: Object.values(v3ObjectNotes).flatMap((notes) => notes.map((note) => note.name)),
    });
    const parsed = narrationSchema.safeParse(parse(result.content));
    if (parsed.success) {
      const text = parsed.data.text;
      const visible = input.publicBeats.join(' ');
      const details = text.match(/周小满|住址|联系方式|电话号码|捐赠人身份|许棠|罗舟|陆岑|宋遥|报警|销毁|移交|取走|拿到|公开原件/gu) ?? [];
      if (details.some(detail => !visible.includes(detail)) || /1[3-9]\d{9}|系统提示|私密目标/u.test(text)) {
        return { text: null, usage: session.usage, downgradeReason: 'invalid_narration_output' };
      }
    }
    return {
      text: parsed.success ? parsed.data.text : null,
      usage: session.usage,
      downgradeReason: parsed.success ? null : result.failure ?? 'invalid_narration_output',
    };
  };
}
