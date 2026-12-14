import { settleV2, v2InterpretationInput } from './v2-rules.js';
import type { V2Interpreter, V2PublicNarrator } from './v2-model.js';
import type { DowngradeReason, EngineInput, StoryResolution } from './rules.js';
import type { AttemptGate } from './model.js';
import type { TurnPipeline } from './workflow.js';

export function createV2Pipeline(
  interpretV2: V2Interpreter | undefined,
  narrateV2: V2PublicNarrator | undefined,
): TurnPipeline {
  return {
    version: 'v2',
    async run(input: EngineInput, gate: AttemptGate): Promise<StoryResolution> {
      if (!interpretV2) return this.fallback(input, 'provider_unavailable');
      const interpreted = await interpretV2(v2InterpretationInput(input), gate);
      let resolution: StoryResolution = interpreted
        ? settleV2(input, 'model', null, interpreted)
        : this.fallback(input, 'provider_unavailable');
      if (resolution.mode === 'model' && interpreted?.usage && !resolution.ending && narrateV2) {
        const narration = await narrateV2({
          deadlineAt: input.deadlineAt, turn: input.turnNumber, publicBeats: resolution.publicText.split('\n\n'),
        }, gate);
        if (narration.text) resolution.publicText = `${narration.text}\n\n${resolution.publicText}`;
        if (narration.usage) resolution.usage = {
          inputTokens: (resolution.usage?.inputTokens ?? 0) + narration.usage.inputTokens,
          outputTokens: (resolution.usage?.outputTokens ?? 0) + narration.usage.outputTokens,
        };
        resolution.downgradeReason ??= narration.downgradeReason;
      }
      return resolution;
    },
    runMock(input: EngineInput): StoryResolution {
      return settleV2(input, 'mock');
    },
    fallback(input: EngineInput, reason: DowngradeReason | null): StoryResolution {
      return settleV2(input, 'fallback', reason);
    },
  };
}
