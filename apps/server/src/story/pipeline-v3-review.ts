import { reviewedTurn } from './reviewed-turn.js';
import { settleV3 } from './v3-rules.js';
import type { V3Adjudicator, V3Narrator } from './v3-model.js';
import type { Agent, CritiqueReport } from './agent.js';
import type { EngineInput } from './rules.js';
import type { AttemptGate } from './model.js';
import type { TurnPipeline } from './workflow.js';

type Critic = Agent<
  { input: EngineInput; gate?: AttemptGate; rulings: import('./v3-model.js').V3Ruling[] },
  CritiqueReport
>;

export function createV3ReviewPipeline(
  adjudicateV3: V3Adjudicator | undefined,
  narrateV3: V3Narrator | undefined,
  critic: Critic | undefined,
  maxReviewRounds?: number,
): TurnPipeline {
  return reviewedTurn<import('./v3-model.js').V3Ruling[]>(
    'v3',
    {
      judge: {
        role: 'adjudicate',
        name: 'archive-referee',
        async run({ input, gate, feedback }) {
          const result = await adjudicateV3?.(input, gate, feedback.length ? feedback : undefined);
          return {
            value: result?.entries.length ? result.entries : null,
            source: 'model',
            usage: result?.usage,
            downgradeReason: result ? result.downgradeReason : 'provider_unavailable',
          };
        },
      },
      critic,
      settle: (input, entries) =>
        entries
          ? settleV3(input, 'model', null, { entries, usage: null, downgradeReason: null })
          : settleV3(input, 'mock'),
      narrator: narrateV3 && {
        role: 'narrate',
        name: 'archive-narrator',
        async run({ input, gate, resolution }) {
          const result = await narrateV3(
            {
              act: input.state.v3!.act,
              turn: input.turnNumber,
              deadlineAt: input.deadlineAt,
              publicBeats: resolution.publicText.split('\n\n'),
              isEnding: false,
            },
            gate,
          );
          return { ...result, source: 'model', value: result.text };
        },
      },
    },
    maxReviewRounds,
  );
}
