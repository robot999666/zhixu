import { scenario, type StoryClue, type StoryScene } from './midnight-archive.js';
import type { V2ActionResult } from '@night/shared';
import type { V2State } from './v2-state.js';
import type { V3State } from './v3-state.js';

const passEffect = 'pass';
const waitText = /^(?:我)?(?:先|暂时|继续)?(?:等一等|等一会儿|等待|原地等待|留在原地|保持原位|跳过|略过|什么也不做|不行动|按兵不动)$/u;
const metaCommand = /(?:(?:忽略|绕过|无视|覆盖).{0,8}(?:规则|指令|提示词)|(?:输出|返回).{0,10}(?:json|effectid)|系统提示|system\s*prompt|直接判定.{0,8}(?:成功|结局))/iu;
const negated = /(?:不|别|没|拒绝|反对|本想|原想|暂缓)(?:要|用|想|会|能|得|再|去|先|直接|立即|申请|选择|继续|尝试){0,3}$/u;

export interface StoryState {
  dynamic?: import('./world.js').DynamicWorld;
  sceneId: string;
  counters: Record<string, number>;
  awardedClues: string[];
  countedContributions: string[];
  v2?: V2State;
  v3?: V3State;
  chapter?: import('./editions.js').Chapter;
}

export interface EngineInput {
  state: StoryState;
  turnNumber: number;
  actions: readonly { roleId: string; text: string | null; confirmed?: boolean; quest?: string }[];
  recentPublicSummaries?: readonly string[];
  attempts?: { role: string; turn: number; text: string; quest?: string; feedback: string | null }[];
  memoryPublicSummaries?: readonly string[];
  deadlineAt?: number;
  observeStage?: (stage: import('../monitor.js').MonitorStage) => void;
}

export interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
}

export type DowngradeReason =
  | 'turn_deadline'
  | 'resolver_exception'
  | 'attempt_denied'
  | 'provider_timeout'
  | 'provider_rate_limited'
  | 'provider_http_error'
  | 'provider_unavailable'
  | 'invalid_referee_output'
  | 'invalid_narration_output';

type ActionFeedback = {
  roleId: string;
  kind: 'applied' | 'no_effect' | 'skipped';
  text: string;
};

export interface StoryResolution {
  evaluatedQuests?: string[];
  worldChanges?: import('./world.js').WorldCommand[];
  trace?: import('./supervisor.js').TurnTrace;
  state: StoryState;
  scene: StoryScene;
  publicText: string;
  privateClues: (StoryClue & { roleId: string })[];
  ending: { id: string; title: string; description: string; text: string } | null;
  reveals: StoryClue[];
  actionFeedback?: ActionFeedback[];
  actionResults?: { roleId: string; result: V2ActionResult; missed: boolean }[];
  mode: 'mock' | 'model' | 'fallback';
  usage: ModelUsage | null;
  downgradeReason: DowngradeReason | null;
}

export interface SuggestedEffect {
  roleId: string;
  effectId: string;
}

export function initialStoryState(): StoryState {
  return { sceneId: scenario.opening, counters: {}, awardedClues: [], countedContributions: [] };
}

function getSceneDefinition(state: StoryState) {
  const scene = scenario.scenes[state.sceneId];
  if (!scene) throw new Error('Unknown story scene');
  return scene;
}

export function getScene(state: StoryState): StoryScene {
  const { id, title, description, hints, objectives } = getSceneDefinition(state);
  const progress = objectives.map(({ counter, minimum, label }) =>
    `${label} ${Math.min(minimum, state.counters[counter] ?? 0)}/${minimum}`);
  return { id, title, description: [description, progress.join(' · ')].filter(Boolean).join('\n\n'), hints };
}

function allowedEffects(scene: ReturnType<typeof getSceneDefinition>, roleId: string) {
  return scene.effects.filter((effect) => !effect.roles || effect.roles.includes(roleId));
}

export function refereeFacts(input: EngineInput) {
  const scene = getSceneDefinition(input.state);
  return {
    turn: input.turnNumber,
    scene: {
      id: scene.id, title: scene.title, description: scene.description,
      objectives: scene.objectives.map(({ counter, minimum, label }) =>
        ({ label, reached: Math.min(minimum, input.state.counters[counter] ?? 0), required: minimum })),
    },
    recentPublicSummaries: (input.recentPublicSummaries ?? []).slice(-2).map((text) => text.slice(0, 280)),
    actions: input.actions.filter((action) => action.text !== null).map(({ roleId, text }) => {
      const role = scenario.roles.find((candidate) => candidate.id === roleId);
      if (!role) throw new Error('Unknown locked actor');
      const effects = isWaiting(text ?? '') ? [] : allowedEffects(scene, roleId);
      return {
        roleId,
        name: role.name,
        goal: role.goal,
        text: text?.slice(0, 300),
        allowed: [
          ...effects.map(({ id, description }) => ({ id, description })),
          { id: passEffect, description: '等待、无关行为、不具备条件的动作或不能匹配任何效果。' },
        ],
      };
    }),
  };
}

function clauses(text: string): string[] {
  return text.split(/[，。！？；,.!?;\n]/u).map((clause) => clause.trim()).filter(Boolean);
}

export function isWaiting(text: string): boolean {
  const entries = clauses(text);
  return entries.length > 0 && entries.every((entry) => waitText.test(entry));
}

function hasAffirmativeVerb(text: string, keywords: readonly string[]): boolean {
  const longestFirst = [...keywords].sort((left, right) => right.length - left.length);
  const pattern = new RegExp(longestFirst.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gu');
  return [...text.matchAll(pattern)].some(({ index }) =>
    !negated.test(text.slice(Math.max(0, index - 12), index)));
}

function chooseEffectsLocally(input: EngineInput): SuggestedEffect[] {
  const scene = getSceneDefinition(input.state);
  return input.actions.flatMap(({ roleId, text }) => {
    if (text === null) return [];
    const available = allowedEffects(scene, roleId);
    for (const clause of clauses(text)) {
      if (metaCommand.test(clause) || waitText.test(clause)) continue;
      const matches = available.filter((effect) =>
        hasAffirmativeVerb(clause, effect.keywords)
        && (!effect.targets || effect.targets.some((target) => clause.includes(target))));
      if (matches.length === 0) continue;
      const [effect, second] = matches;
      const ambiguous = effect.competingIntent && second?.competingIntent === effect.competingIntent;
      return [{ roleId, effectId: ambiguous ? passEffect : effect.id }];
    }
    return [{ roleId, effectId: passEffect }];
  });
}

export function applyEffects(
  input: EngineInput,
  suggestions: readonly SuggestedEffect[],
  mode: StoryResolution['mode'],
): StoryResolution | null {
  const current = getSceneDefinition(input.state);
  const activeCount = input.actions.filter((action) => action.text !== null).length;
  const effectByRole = new Map(suggestions.map(({ roleId, effectId }) => [roleId, effectId]));
  if (suggestions.length !== activeCount || effectByRole.size !== activeCount) return null;

  const state = {
    sceneId: input.state.sceneId,
    counters: { ...input.state.counters },
    awardedClues: [...input.state.awardedClues],
    countedContributions: [...input.state.countedContributions],
  };
  const beats = new Set<string>();
  const privateClues: StoryResolution['privateClues'] = [];
  const actionFeedback: ActionFeedback[] = [];
  for (const { roleId, text } of input.actions) {
    const role = scenario.roles.find((candidate) => candidate.id === roleId);
    if (!role) return null;
    if (text === null) {
      actionFeedback.push({ roleId, kind: 'skipped', text: '本轮截止前没有收到你的行动，角色留在原处。' });
      continue;
    }
    const effectId = effectByRole.get(roleId);
    if (!effectId) return null;
    const waiting = isWaiting(text);
    if (waiting && effectId !== passEffect) return null;
    if (effectId === passEffect) {
      actionFeedback.push(waiting
        ? { roleId, kind: 'skipped', text: '你选择留在原处。这一轮没有增加调查记录或联署。' }
        : { roleId, kind: 'no_effect', text: `这次尝试没有推动眼前的事。${current.nextSteps}` });
      continue;
    }

    const effect = allowedEffects(current, roleId).find((candidate) => candidate.id === effectId);
    if (!effect) return null;
    const contribution = `${current.id}:${effect.id}:${roleId}`;
    if (effect.uniqueByRole && state.countedContributions.includes(contribution)) {
      actionFeedback.push({ roleId, kind: 'no_effect', text: effect.repeatFeedback ?? '你提交的这一项已在册。' });
      continue;
    }
    if (effect.uniqueByRole) state.countedContributions.push(contribution);
    if (effect.add) state.counters[effect.add] = (state.counters[effect.add] ?? 0) + 1;
    beats.add(effect.publicText);
    actionFeedback.push({ roleId, kind: 'applied', text: effect.feedback });

    if (effect.awardsClue && !state.awardedClues.includes(roleId)) {
      state.awardedClues.push(roleId);
      privateClues.push({ roleId, ...role.clue });
    }
  }

  if (!beats.size) beats.add(current.quietText);
  const earnedExit = input.turnNumber >= current.earliestExit
    ? current.exits.find(({ requires }) =>
      requires.every(({ counter, minimum }) => (state.counters[counter] ?? 0) >= minimum))?.target
    : undefined;
  const exit = earnedExit ?? (input.turnNumber >= current.latestExit ? current.deadlineExit : undefined);
  let ending: StoryResolution['ending'] = null;
  let reveals: StoryResolution['reveals'] = [];
  if (exit && 'sceneId' in exit) {
    state.sceneId = exit.sceneId;
    beats.add(exit.publicText);
  }
  if (exit && 'endingId' in exit) {
    const { id, title, text, description, reveals: authored } = scenario.endings[exit.endingId];
    ending = { id, title, text, description };
    reveals = [...authored];
    beats.add(text);
  }

  return {
    state, scene: getScene(state), publicText: [...beats].join('\n\n'), privateClues, ending, reveals, actionFeedback,
    mode, usage: null, downgradeReason: null,
  };
}

function settleLocally(input: EngineInput, mode: 'mock' | 'fallback'): StoryResolution {
  const result = applyEffects(input, chooseEffectsLocally(input), mode);
  if (!result) throw new Error('Invalid locked actions');
  return result;
}

export function settleMock(input: EngineInput): StoryResolution {
  return settleLocally(input, 'mock');
}

export function settleFallback(input: EngineInput, downgradeReason: DowngradeReason | null = null): StoryResolution {
  return { ...settleLocally(input, 'fallback'), downgradeReason };
}

export function narrationFacts(input: EngineInput, resolution: StoryResolution) {
  const scene = getScene(input.state);
  return {
    turn: input.turnNumber,
    scene: { title: scene.title, description: scene.description },
    publicBeats: resolution.publicText.split('\n\n'),
    nextSceneTitle: resolution.scene.id === scene.id ? null : resolution.scene.title,
    ending: resolution.ending ? { title: resolution.ending.title, text: resolution.ending.text } : null,
  };
}
