import { settleFallback, settleMock, type DowngradeReason, type EngineInput, type StoryResolution } from './rules.js';
import type { AttemptGate, ModelResolver } from './model.js';
import type { TurnPipeline } from './workflow.js';

export function createV1Pipeline(resolveModel: ModelResolver | undefined): TurnPipeline {
  return {
    version: 'v1',
    async run(input: EngineInput, gate: AttemptGate): Promise<StoryResolution> {
      return resolveModel ? await resolveModel(input, gate) : settleFallback(input, 'provider_unavailable');
    },
    runMock(input: EngineInput): StoryResolution {
      return settleMock(input);
    },
    fallback(input: EngineInput, reason: DowngradeReason | null): StoryResolution {
      return settleFallback(input, reason);
    },
  };
}
