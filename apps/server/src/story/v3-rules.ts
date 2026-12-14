import type { V2ActionResult } from '@night/shared';
import type { DowngradeReason, EngineInput, StoryResolution, StoryState } from './rules.js';
import { v2Evidence, v2Facts, v2Scenario, type FactId, type LocationId, type RoleId } from './v2-content.js';
import {
  addEvidence, asLocation, asRole, evidenceTitle, factStage, factText, knows, roleName, roster, type Stance,
  type V2State,
} from './v2-state.js';
import { settleV2 } from './v2-rules.js';
import { v3ActTitles, v3FactTitles, v3Intro, v3LocationCopy, v3RoleBrief, v3Scenario } from './v3-content.js';
import type { V3Interpretation, V3Ruling } from './v3-model.js';
import { initialV3, v3MaxActs, v3TimeLabel, type V3State } from './v3-state.js';

const irreversibleHint = /(销毁|烧掉|撕碎|破封|开柜|合闸|恢复供电|脱敏|报警|公示|公开.{0,8}(?:姓名|电话|身份))/u;
const submitHint = /(提交|交给接收|移交窗口|送进窗口|向窗口递交)/u;
const policeHint = /(报警|叫警察|联系警方)/u;
const stanceHints: readonly [Stance, RegExp][] = [
  ['publish', /(公开完整记录|公开.{0,6}(?:姓名|原件)|全文公开|署名公开|公之于众)/u],
  ['redacted', /(脱敏公开|公开事实.{0,8}隐去|隐去.{0,6}(?:姓名|身份|电话|住址|联系方式)|匿名公开)/u],
  ['seal', /(签署封存|封存原件|按封存令|如期封存)/u],
];

function v3State(input: EngineInput) {
  if (!input.state.v3) throw new Error('Missing v3 story state');
  return input.state.v3;
}

export function v3Scene(state: StoryState) {
  const current = state.v3 ?? initialV3();
  const location = current.world.locations[roster(current.world)[0] ?? 'archivist'] ?? 'archive';
  return {
    id: `v3-act-${current.act}`,
    title: v3ActTitles[current.act - 1] ?? '天亮之前',
    description: current.act === 1 ? v3Intro : v3LocationCopy[location],
    hints: [],
  };
}

function addFact(state: V3State, role: RoleId, id: FactId, turn: number) {
  const location = state.world.locations[role] ?? 'archive';
  const record = state.world.facts[id] ??= { sources: {}, filed: [], public: false };
  const source = `v3:${location}:${id}`;
  const observers = roster(state.world).filter((other) =>
    other === role || state.world.locations[other] === location);
  record.sources[source] = [...new Set([...(record.sources[source] ?? []), ...observers])];
  for (const observer of observers) {
    const facts = state.world.knows[observer] ??= [];
    if (!facts.includes(id)) facts.push(id);
  }
  if (id === 'F9' || id === 'F10') {
    // Public hall discoveries become usable for the final handover without exposing protected data.
    if (location === 'hall') record.public = true;
  }
  if (knownTitleless(state.world, role, id)) {
    const hint = {
      title: v3FactTitles[id] ?? v2Facts[id].title,
      text: factText(state.world, id, false),
      id: `note-${turn}-${role}-${id}`,
      turn,
      roleId: role,
      public: false,
    };
    state.observations.push(hint);
  }
}

function knownTitleless(world: V2State, role: RoleId, id: FactId) {
  return (world.knows[role] ?? []).includes(id);
}

function applyRuling(
  state: V3State,
  input: EngineInput,
  ruling: V3Ruling,
  confirmed: boolean,
  publicBeats: string[],
) {
  const role = ruling.roleId as RoleId;
  const action = input.actions.find((candidate) => candidate.roleId === role);
  if (!action?.text) return;
  const deferred = ruling.irreversible && !confirmed;
  const canApply = !deferred && ruling.outcome !== 'blocked' && ruling.outcome !== 'defer';
  if (canApply && ruling.moveTo) state.world.locations[role] = ruling.moveTo as LocationId;
  if (canApply) {
    for (const id of ruling.learnedFactIds as FactId[]) {
      if (Object.hasOwn(v2Facts, id)) addFact(state, role, id, input.turnNumber);
    }
    for (const id of ruling.gainedEvidenceIds) {
      if (!Object.hasOwn(v2Evidence, id)) continue;
      const item = addEvidence(state.world, id, role);
      item.holder = role;
      item.viewers = [...new Set([...item.viewers, role])];
      item.facts = [...new Set([...item.facts, ...ruling.learnedFactIds as FactId[]])];
    }
    if (ruling.decision) {
      state.world.stance[role] = ruling.decision as Stance;
    } else {
      let hinted: Stance | undefined;
      for (const [stance, pattern] of stanceHints) {
        if (pattern.test(action.text)) {
          hinted = stance;
          break;
        }
      }
      if (hinted) state.world.stance[role] = hinted;
    }
    if (ruling.observation) {
      state.observations.push({
        id: `observe-${input.turnNumber}-${role}-${state.observations.length + 1}`,
        turn: input.turnNumber,
        roleId: role,
        text: ruling.observation,
        public: false,
      });
    }
    if (submitHint.test(action.text) && state.world.evidence['original-dossier']?.holder === role) {
      state.world.evidence['original-dossier'].holder = 'window';
      state.world.submitted = 'original-dossier';
    }
    if (policeHint.test(action.text)) {
      state.world.policeCalled = true;
      state.world.policeQualified = factStage(state.world.facts.F9) === 'established'
        && factStage(state.world.facts.F10) === 'established'
        && !!state.world.evidence['original-dossier']
        && !state.world.evidence['original-dossier'].destroyed;
    }
    if (/(销毁|烧掉|撕碎)/u.test(action.text) && state.world.evidence['original-dossier']?.holder === role) {
      state.world.evidence['original-dossier'].destroyed = true;
      state.world.evidence['original-dossier'].holder = null;
    }
  }
  const kind: V2ActionResult['kind'] = deferred ? 'defer'
    : ruling.outcome === 'partial' ? 'partial' : ruling.outcome === 'blocked' ? 'blocked'
      : ruling.outcome === 'defer' ? 'defer' : 'accept';
  state.world.result ??= {};
  state.world.result[role] = {
    kind,
    text: deferred
      ? `${ruling.privateText}\n\n这件事会改变现场留下的材料或记录。如果你已经想清楚，请在下一轮明确写下“确认执行”。`
      : ruling.privateText,
  };
  if(deferred)publicBeats.push(roleName(role)+'停下来，等最后一次确认。');
  else if (ruling.publicBeat) publicBeats.push(ruling.publicBeat);
  if (!ruling.publicBeat && ruling.moveTo && canApply) {
    publicBeats.push(`${roleName(role)}走到了${v3LocationCopy[ruling.moveTo].split('。')[0]}。`);
  }
}

function resolveEnding(state: V2State) {
  const established = (id: FactId) => factStage(state.facts[id]) === 'established';
  const exact = (route: Stance) => Object.values(state.stance).filter((stance) => stance === route).length;
  const original = state.evidence['original-dossier'];
  if (state.policeQualified) return v2Scenario.endings.registered;
  if (state.policeCalled) return v2Scenario.endings.undetermined;
  if (established('F9') && established('F10') && exact('publish') >= 2
    && state.submitted === 'original-dossier' && original && !original.destroyed) return v2Scenario.endings.published;
  if (established('F9') && exact('redacted') >= 2) return v2Scenario.endings.redacted;
  if (exact('seal') >= 2 && (original && !original.destroyed || state.evidence['cabinet-copy'])) return v2Scenario.endings.sealed;
  if (original?.destroyed && !established('F9') && !established('F10')) return v2Scenario.endings.ash;
  const missing=[
    !established('F9') && '当年的责任还缺独立佐证',
    !established('F10') && '换册时间线未能交叉核实',
    !state.submitted && '窗口没有收到原件',
    Math.max(exact('seal'),exact('publish'),exact('redacted'))<2 && '还没有两人提出一致的处理意见'
  ].filter(Boolean);
  const ending=v2Scenario.endings.undetermined;
  return {...ending,text:ending.text+'\n\n这一局留下的缺口：'+(missing.join('，')||'证物和处理意见尚不能相互印证')+'。'};
}

function endingReveals(endingId: string) {
  const ending = Object.values(v2Scenario.endings).find((item) => item.id === endingId);
  return (ending?.reveals ?? []).flatMap((id) => {
    const fact = v2Facts[id];
    return fact ? [{ id, title: v3FactTitles[id] ?? fact.title, text: fact.publicText ?? fact.text }] : [];
  });
}

export function settleV3(
  input: EngineInput,
  mode: 'model' | 'fallback' | 'mock',
  reason: DowngradeReason | null = null,
  interpreted?: V3Interpretation,
) {
  const current = v3State(input);
  const state = structuredClone(current);
  if (mode !== 'model' || !interpreted?.entries.length) {
    return settleFallbackV3(input, mode === 'mock' ? 'mock' : 'fallback', reason);
  }
  const publicBeats: string[] = [];
  for (const ruling of interpreted.entries) {
    const action = input.actions.find((candidate) => candidate.roleId === ruling.roleId);
    applyRuling(state, input, ruling, Boolean(action?.confirmed), publicBeats);
  }
  for (const action of input.actions) {
    if (action.text !== null) continue;
    const role = asRole(action.roleId);
    if (!role) continue;
    state.world.result ??= {};
    state.world.result[role] = {
      kind: 'accept',
      text: '你这次没有留下行动。现场仍在继续，眼前的人和材料都保持着刚才的样子。',
    };
  }
  const ended = state.act >= v3MaxActs || state.world.policeCalled;
  const ending = ended ? resolveEnding(state.world) : null;
  const reveals = ending ? endingReveals(ending.id) : [];
  if (ending) publicBeats.push(ending.text);
  const nextAct = ending ? state.act : Math.min(v3MaxActs, state.act + 1);
  const next: StoryState = {
    ...input.state,
    sceneId: `v3-act-${nextAct}`,
    v2: undefined,
    v3: { ...state, act: nextAct, maxActs: v3MaxActs },
  };
  return {
    state: next,
    scene: v3Scene(next),
    publicText: publicBeats.length ? publicBeats.join('\n\n') : '灯下的纸张轻轻响了一下。窗口还在等，几个人都没有离开。',
    privateClues: [],
    ending: ending ? { id: ending.id, title: ending.title, description: ending.text, text: ending.text } : null,
    reveals,
    actionResults: interpreted.entries.map((ruling) => {
      const result = state.world.result?.[ruling.roleId as RoleId];
      return {
        roleId: ruling.roleId,
        result: result ?? {
          kind: 'accept' as const,
          text: ruling.privateText,
        },
        missed: false,
      };
    }),
    mode,
    usage: interpreted.usage,
    downgradeReason: interpreted.downgradeReason,
  } satisfies StoryResolution;
}

function settleFallbackV3(input: EngineInput, mode: 'fallback' | 'mock', reason: DowngradeReason | null) {
  const current = v3State(input);
  const v2Input: EngineInput = { ...input, state: { ...input.state, v2: structuredClone(current.world) } };
  const fallback = settleV2(v2Input, mode, reason);
  const world = fallback.state.v2 ?? current.world;
  const ended = fallback.ending !== null || current.act >= v3MaxActs || world.policeCalled;
  const ending = ended ? resolveEnding(world) : null;
  const nextAct = ending ? current.act : Math.min(v3MaxActs, current.act + 1);
  const next: StoryState = {
    ...input.state,
    sceneId: `v3-act-${nextAct}`,
    v2: undefined,
    v3: { ...current, world, act: nextAct, maxActs: v3MaxActs },
  };
  const beats = input.actions.flatMap((action) => {
    const role = asRole(action.roleId);
    if (!role || action.text === null) return [];
    const place = v2Scenario.locations[world.locations[role] ?? 'archive'].title;
    // Only name a public location. Findings and methods belong in the actor's feedback.
    return [roleName(role) + '在' + place];
  });
  const atmosphere = [
    '应急灯亮了一格，又暗下去。纸页上那道细细的影子，原来是柜门的缝。',
    '墙里的水管响了两声。第二声过去，才听清走廊尽头的钟还在走。',
    '白光沿着柜门滑过。那一排旧标签在暗处泛黄，只有靠近门把手的一块被磨得发亮。',
    '纸角擦过桌面，沙沙声在空荡的楼道里传得格外远。',
    '远处传来电流的嗡鸣。灯没亮，墙上那只钟的分针却又往前跳了一格。',
    '一股潮气从门底钻进来。纸张和旧浆糊的味道一下子近了。',
  ];
  const publicText = beats.length
    ? beats.join('，') + '。\n\n' + atmosphere[(current.act - 1) % atmosphere.length]
    : '应急灯下没有人立刻离开。纸页轻轻响了一声，窗口还在等。';
  return {
    ...fallback,
    state: next,
    scene: v3Scene(next),
    publicText,
    ending: ending ? { id: ending.id, title: ending.title, description: ending.text, text: ending.text } : null,
    reveals: ending ? endingReveals(ending.id) : [],
    downgradeReason: reason ?? fallback.downgradeReason,
    mode,
  } satisfies StoryResolution;
}

export function v3EngineState(input: EngineInput) {
  return v3State(input);
}

export function v3Metadata() {
  return {
    title: v3Scenario.title,
    time: v3TimeLabel(1),
    maxActs: v3MaxActs,
    roles: Object.keys(v3RoleBrief),
  };
}
