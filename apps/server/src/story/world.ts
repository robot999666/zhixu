import { z } from 'zod';
import type { DynamicWorldView } from '@night/shared';
import type { StoryState, StoryResolution } from './rules.js';
import { endings as chapterEndings } from './chapter-rules.js';
import { editions, isEdition } from './editions.js';
import { canonicalTruth, v3ActTitles, v3LocationCopy, v3RoleBrief, v3Scenario, v3FactTitles } from './v3-content.js';
import { v2Evidence, v2Facts, v2Endings, roleIds } from './v2-content.js';

type EventView = DynamicWorldView['events'][number];
type Audience = 'public' | string[];
type Event = Omit<EventView, 'followUp'> & { audience: Audience; plan?: QuestPlan };
export interface DynamicWorld {
  version: 1;
  events: Event[];
  discoveries: (DynamicWorldView['discoveries'][number] & { role: string })[];
}

export function emptyWorld(): DynamicWorld {
  return { version: 1, events: [], discoveries: [] };
}

const key = z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/);
const line = z.string().trim().min(1).max(160);
export const questPlanSchema = z.strictObject({
  completion: line,
  clue: line,
  followUp: line,
});
type QuestPlan = z.infer<typeof questPlanSchema>;

const command = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('propose'), id: key, title: line, objective: line, actor: key,
    audience: z.union([z.literal('public'), z.array(key).min(1).max(4)]),
    ttl: z.union([z.literal(2), z.literal(3)]), requires: z.array(key).max(3),
    plan: questPlanSchema.optional(),
  }),
  z.strictObject({ op: z.enum(['approve', 'reject', 'complete', 'fail']), id: key, note: line }),
  z.strictObject({ op: z.enum(['join', 'finish_quest']), id: key, role: key }),
  z.strictObject({ op: z.literal('progress'), id: key, note: line, clue: line.optional() }),
]);
export type WorldCommand = z.infer<typeof command>;
const batch = z.array(command).max(12);

export function visible(audience: Audience, role: string) {
  return audience === 'public' || audience.includes(role);
}

export function worldView(world?: DynamicWorld, role?: string | null): DynamicWorldView | undefined {
  if (!world || !role) return undefined;
  return structuredClone({
    version: 1 as const,
    discoveries: world.discoveries.filter(d => d.role === role).map(({ role, ...d }) => d),
    events: world.events.filter(e => visible(e.audience, role) &&
      e.status !== 'proposed' && e.status !== 'rejected').map(({ audience, plan, ...e }) =>
        plan && e.status === 'completed' ? { ...e, followUp: plan.followUp } : e),
  });
}

function record(event: Event, turn: number, status: Event['status'], note: string) {
  event.status = status;
  event.history.push({ turn, status, note });
}

export class InvalidWorldChange extends Error {}
function check(ok: unknown): asserts ok {
  if (!ok) throw new InvalidWorldChange('Invalid side quest transition');
}

// One immutable input snapshot per settlement. Discard the whole batch on any violation.
export function advanceWorld(previous: DynamicWorld, turn: number, roles: string[], raw: unknown, ending = false) {
  const parsed = batch.safeParse(raw);
  check(parsed.success);
  const world = structuredClone(previous);
  const events = world.events;
  for (const e of events) {
    if (e.status === 'proposed' && e.turn < turn) record(e, turn, 'rejected', '未在提议回合通过审核');
    if (e.status === 'active' && e.expiresAt <= turn) record(e, turn, 'expired', '已到期');
  }
  for (const c of parsed.data) {
    const e = events.find(x => x.id === c.id);
    if (c.op === 'propose') {
      check(!e && !events.some(x => x.turn === turn) && roles.includes(c.actor));
      const audience = c.audience;
      check(audience === 'public' || (audience.includes(c.actor) && audience.every(r => roles.includes(r))));
      for (const id of c.requires) {
        const parent = previous.events.find(x => x.id === id);
        check(parent?.status === 'completed');
        check(parent.audience === 'public' ||
          (audience !== 'public' && audience.every(r => visible(parent.audience, r))));
      }
      events.push({ id: c.id, title: c.title, objective: c.objective, actor: c.actor,
        audience, turn, expiresAt: turn + c.ttl + (c.plan ? 1 : 0), requires: c.requires, clues: [],
        ...(c.plan ? { plan: c.plan, participants: [c.actor] } : {}),
        status: 'proposed', history: [{ turn, status: 'proposed', note: '提出支线' }] });
    } else if (c.op === 'approve' || c.op === 'reject') {
      check(e?.status === 'proposed');
      if (c.op === 'approve') check(events.filter(x => x.status === 'active').length < 3);
      record(e, turn, c.op === 'approve' ? 'active' : 'rejected', c.op === 'approve' ? '审核通过' : c.note);
    } else if ('role' in c) {
      check(e?.status === 'active' && e.plan && e.participants && e.turn < turn &&
        roles.includes(c.role) && visible(e.audience, c.role));
      if (c.op === 'join') {
        check(!e.participants.includes(c.role));
        e.participants.push(c.role);
        record(e, turn, 'active', '有队友加入调查');
      } else {
        check(e.participants.includes(c.role) && e.clues.length < 2);
        e.clues.push(e.plan.clue);
        record(e, turn, 'completed', '调查完成，可以追查新的方向');
      }
    } else {
      check(e?.status === 'active');
      if (c.op === 'progress' && c.clue) {
        check(e.clues.length < 2 && !e.clues.includes(c.clue));
        e.clues.push(c.clue);
      }
      record(e, turn, c.op === 'progress' ? 'active' : c.op === 'complete' ? 'completed' : 'failed', c.note);
    }
  }
  for (const e of events) {
    if (ending && e.status === 'proposed') record(e, turn, 'rejected', '剧本结束');
    if (e.status === 'active' && (ending || e.expiresAt === turn + 1))
      record(e, turn, 'expired', ending ? '剧本结束' : '已到期');
  }
  return world;
}

function freeze<T>(value: T): Readonly<T> {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

// Server only. Ending predicates stay in the corresponding rule engines.
function definition(id: string) {
  if (isEdition(id)) {
    const d = editions[id];
    const endings = Object.fromEntries(Object.entries(chapterEndings).filter(([key]) =>
      id === 'line-two' ? key.length === 1 : key.length > 1));
    return { endings, kind: 'chapter' as const, id, title: d.title, truth: d.truth, roles: d.cast, locations: [d.place],
      evidence: d.clues, acts: d.acts, endingRules: 'chapter-rules/' + id };
  }
  if (id !== v3Scenario.id) throw new Error('Unknown script');
  return { kind: 'archive' as const, id, title: v3Scenario.title, truth: canonicalTruth, roles: v3RoleBrief,
    locations: v3LocationCopy, evidence: v2Evidence, facts: v2Facts, acts: v3ActTitles,
    endings: Object.fromEntries(Object.entries(v2Endings).filter(([key]) => key !== 'substituted')), endingRules: 'v3-rules/resolveEnding' };
}

const scripts = new Map([...Object.keys(editions), v3Scenario.id].map(id =>
  [id, freeze(structuredClone(definition(id)))] as const));
export function fixedWorld(id: string) {
  const script = scripts.get(id);
  if (!script) throw new Error('Unknown script');
  return script;
}

export function settledState(before: StoryState, result: StoryResolution, turn: number, roles: string[],
  localChanges: WorldCommand[] = []): StoryState {
  const { dynamic: ignored, ...next } = result.state;
  if (!before.chapter && !before.v3) return next;
  const script = fixedWorld(before.chapter?.id ?? v3Scenario.id);
  const previous = before.dynamic ?? emptyWorld();
  let dynamic: DynamicWorld;
  try {
    dynamic = advanceWorld(previous, turn, roles, [...localChanges, ...(result.worldChanges ?? [])], !!result.ending);
  } catch (error) {
    if (!(error instanceof InvalidWorldChange)) throw error;
    console.warn('Rejected side quest batch', script.id, turn);
    dynamic = advanceWorld(previous, turn, roles, localChanges, !!result.ending);
  }
  function remember(role: string, key: string, title: string) {
    if (!dynamic.discoveries.some(d => d.role === role && d.key === key))
      dynamic.discoveries.push({ turn, role, key, title });
  }
  if (before.chapter && next.chapter && script.kind === 'chapter') {
    for (const role of roles) {
      for (const k of next.chapter.known[role] ?? []) {
        if (!before.chapter.known[role]?.includes(k) && script.evidence[k])
          remember(role, String(k), script.evidence[k][1]);
      }
    }
  }
  if (before.v3 && next.v3) {
    for (const role of roleIds) {
      if (!roles.includes(role)) continue;
      for (const k of next.v3.world.knows[role] ?? []) {
        if (!before.v3.world.knows[role]?.includes(k))
          remember(role, k, v3FactTitles[k] ?? `发现 ${k}`);
      }
    }
  }
  return { ...next, dynamic };
}
