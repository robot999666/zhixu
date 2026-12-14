import { settleV3 } from './v3-rules.js';
import type { V3Adjudicator, V3Narrator } from './v3-model.js';
import type { DowngradeReason, EngineInput, StoryResolution } from './rules.js';
import type { AttemptGate } from './model.js';
import type { TurnPipeline } from './workflow.js';

export function createV3Pipeline(
  adjudicateV3: V3Adjudicator | undefined,
  narrateV3: V3Narrator | undefined,
): TurnPipeline {
  return {
    version: 'v3',
    async run(input: EngineInput, gate: AttemptGate): Promise<StoryResolution> {
      if (!adjudicateV3) return this.fallback(input, 'provider_unavailable');
      const interpreted = await adjudicateV3(input, gate);
      let resolution: StoryResolution = interpreted?.entries.length
        ? settleV3(input, 'model', null, interpreted)
        : this.fallback(input, interpreted?.downgradeReason ?? 'provider_unavailable');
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
