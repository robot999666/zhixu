import type { StoryResolution } from './story/rules.js';
import type { TurnStage } from './story/supervisor.js';

export type MonitorStage = TurnStage | 'plan' | 'retrieve' | 'review_rejected';

export interface LiveTurn {
  turn: number;
  stages: MonitorStage[];
  startedAt: number;
  requests: { referee: number; narration: number };
}

const dimensions = new Set([
  'fact_consistency', 'authority_overreach', 'fabricated_evidence', 'timeline',
  'privacy_leak', 'causal_conflict', 'world_boundary',
]);

export function monitorTurn(turn: number, result: StoryResolution, durationMs: number, live?: LiveTurn) {
  const trace = result.trace;
  const stages = live?.stages ?? (trace ? ['plan' as const, ...(trace.stages ?? [])] : []);
  const finalStage = trace?.stages?.at(-1);
  return {
    turn, mode: result.mode, route: trace?.route ?? null,
    stages: finalStage === 'fallback' && stages.at(-1) !== 'fallback' ? [...stages, 'fallback' as const] : stages,
    actions: trace?.actions ?? null,
    results: {
      applied: result.actionResults?.filter(row => !row.missed &&
        ['accept', 'partial', 'clue'].includes(row.result.kind)).length ?? null,
      blocked: result.actionResults?.filter(row => !row.missed &&
        ['blocked', 'defer', 'refuse'].includes(row.result.kind)).length ?? null,
    },
    revisions: trace?.revisions ?? 0,
    replans: trace?.replans ?? 0,
    rejected: trace?.rejected.map(group => group.filter(issue => dimensions.has(issue))) ?? [],
    requests: live?.requests ?? trace?.requests ?? { referee: 0, narration: 0 },
    usage: result.usage ? {
      inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens,
    } : null,
    downgradeReason: result.downgradeReason ?? null,
    durationMs: Math.max(0, durationMs),
  };
}

export type MonitorTurn = ReturnType<typeof monitorTurn>;
