import { record } from './experiment.js';
import type { EngineInput } from './rules.js';
import { worldView } from './world.js';

const recallPattern = /^(?:我)?(?:想|要|先)?(?:继续|接着)(?:去)?(?:调查|追查|查看|核对|查)(?:(?:一下)?(?:刚才|上次|上一轮|上回|之前)|(?:这|那)(?:条|件|个)|[“「])/u;

export function resolveQuestRecall(input: EngineInput, role: string, text: string) {
  if (!recallPattern.test(text.trim())) return null;
  input.observeStage?.('retrieve');
  const candidates = (worldView(input.state.dynamic, role)?.events ?? []).filter(event =>
    event.status === 'active' && event.expiresAt > input.turnNumber &&
    event.turn < input.turnNumber && event.participants?.includes(role));
  const named = candidates.filter(event => text.includes(event.title));
  const matches = named.length ? named : candidates;
  if (matches.length === 1) return { id: matches[0].id, titles: [] };
  return { id: undefined, titles: matches.slice(0, 3).map(event => event.title) };
}

type MemoryItem = {
  kind: 'event' | 'fact' | 'public' | 'relationship';
  turn: number;
  text: string;
};

const priority: Record<MemoryItem['kind'], number> = { event: 3, fact: 2, relationship: 1, public: 0 };
function grams(text: string) {
  const terms = new Set<string>();
  for (const word of text.normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? []) {
    for (let i = 0; i < word.length - 1; i++) terms.add(word.slice(i, i + 2));
  }
  return terms;
}

export function retrieveMemory(input: EngineInput, role: string, query: string,
  scope: 'actor' | 'public' | 'personal' = 'actor'): MemoryItem[] {
  const view = scope === 'public' ? undefined : worldView(input.state.dynamic, role);
  const publicHistory = scope === 'personal' ? [] : input.memoryPublicSummaries ?? input.recentPublicSummaries ?? [];
  const pool: MemoryItem[] = [
    ...(view?.events ?? []).map(event => ({
      kind: 'event' as const, turn: event.history.at(-1)?.turn ?? event.turn,
      text: [event.title, event.objective, event.history.at(-1)?.note, ...event.clues, event.followUp]
        .filter(Boolean).join('。'),
    })),
    ...(view?.events ?? []).filter(event => event.participants?.includes(role) && event.participants.length > 1)
      .map(event => ({
        kind: 'relationship' as const, turn: event.history.at(-1)?.turn ?? event.turn,
        text: '共同调查“' + event.title + '”的角色有 ' + event.participants!.join('、'),
      })),
    ...(scope === 'public' ? [] : (input.attempts ?? []).filter(a => a.role === role).map(a => ({
      kind: 'fact' as const, turn: a.turn, text: [a.text, a.quest].filter(Boolean).join(' · ') + ' → ' + (a.feedback ?? '未获得回应'),
    }))),
    ...(view?.discoveries ?? []).map(fact => ({ kind: 'fact' as const, turn: fact.turn, text: fact.title })),
    ...publicHistory.map((text, i) => ({
      kind: 'public' as const, turn: input.turnNumber - publicHistory.length + i, text,
    })),
  ];
  const terms = grams(query);
  function score(item: MemoryItem) {
    const relevance = [...grams(item.text)].filter(term => terms.has(term)).length;
    return relevance * 4 + priority[item.kind] * 3 - Math.min(input.turnNumber - item.turn, 8);
  }
  const selected: MemoryItem[] = [];
  let remaining = 560;
  const ranked = pool.map(item => ({ item, rank: score(item) }))
    .sort((a, b) => b.rank - a.rank || b.item.turn - a.item.turn);
  for (const { item } of ranked) {
    if (remaining < 50 || selected.length >= 5) break;
    const text = item.text.slice(0, Math.min(180, remaining));
    if (selected.some(other => other.text === text)) continue;
    selected.push({ ...item, text });
    remaining -= text.length;
  }
  record('memory', { role, query, scope, selected });
  return selected;
}
