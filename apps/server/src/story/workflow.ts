import type { StoryResolution, EngineInput } from './rules.js';
import type { AttemptGate } from './model.js';

export interface TurnPipeline {
  readonly version: string;
  readonly reviewed?: true;
  run(input: EngineInput, gate: AttemptGate): Promise<StoryResolution>;
  runMock(input: EngineInput): StoryResolution;
  fallback(input: EngineInput, reason: import('./rules.js').DowngradeReason | null): StoryResolution;
}

export function storyVersion(input: EngineInput): string {
  if (input.state.chapter) return input.state.chapter.id;
  if (input.state.v3) return 'v3';
  if (input.state.v2) return 'v2';
  return 'v1';
}

export class Workflow {
  private readonly pipelines = new Map<string, TurnPipeline>();

  register(pipeline: TurnPipeline): this {
    this.pipelines.set(pipeline.version, pipeline);
    return this;
  }

  pipelineFor(input: EngineInput): TurnPipeline {
    const version = storyVersion(input);
    const pipeline = this.pipelines.get(version);
    if (!pipeline) throw new Error(`No pipeline registered for story version: ${version}`);
    return pipeline;
  }
}
