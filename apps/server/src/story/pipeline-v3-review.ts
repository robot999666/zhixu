import { settleV3 } from './v3-rules.js';
import type { V3Adjudicator, V3Narrator } from './v3-model.js';
import type { Agent, CritiqueReport } from './agent.js';
import type { DowngradeReason, EngineInput, StoryResolution } from './rules.js';
import type { AttemptGate } from './model.js';
import type { TurnPipeline } from './workflow.js';

type Critic = Agent<{ input: EngineInput; rulings: import('./v3-model.js').V3Ruling[] }, CritiqueReport>;

export function createV3ReviewPipeline(
  adjudicateV3: V3Adjudicator | undefined,
  narrateV3: V3Narrator | undefined,
  critic: Critic | undefined,
  maxReviewRounds = 2,
): TurnPipeline {
  return {
    version: 'v3',
    async run(input: EngineInput, gate: AttemptGate): Promise<StoryResolution> {
      if (!adjudicateV3) return this.fallback(input, 'provider_unavailable');

      let interpreted = await adjudicateV3(input, gate);

      if (critic && interpreted.entries.length) {
        for (let round = 0; round < maxReviewRounds; round++) {
          const review = await critic.run({ input, rulings: interpreted.entries });
          const report = review.value;
          if (!report || !report.violated) break;
          const feedback = report.violations.map(({ dimension, diagnosis }) => ({ dimension, diagnosis }));
          const revised = await adjudicateV3(input, gate, feedback);
          if (!revised.entries.length) break;
          interpreted = revised;
        }
      }

      let resolution: StoryResolution = interpreted.entries.length
        ? settleV3(input, 'model', null, interpreted)
        : this.fallback(input, interpreted.downgradeReason ?? 'provider_unavailable');

      if (resolution.mode === 'model' && !resolution.ending && narrateV3) {
        const narration = await narrateV3({
          act: input.state.v3!.act,
          turn: input.turnNumber,
          deadlineAt: input.deadlineAt,
          publicBeats: resolution.publicText.split('\n\n'),
          isEnding: false,
        }, gate);
        if (narration.text) resolution.publicText = narration.text;
        if (narration.usage) resolution.usage = {
          inputTokens: (resolution.usage?.inputTokens ?? 0) + narration.usage.inputTokens,
          outputTokens: (resolution.usage?.outputTokens ?? 0) + narration.usage.outputTokens,
        };
        resolution.downgradeReason ??= narration.downgradeReason;
      }
      return resolution;
    },
    runMock(input: EngineInput): StoryResolution {
      return settleV3(input, 'mock');
    },
    fallback(input: EngineInput, reason: DowngradeReason | null): StoryResolution {
      return settleV3(input, 'fallback', reason);
    },
  };
}
