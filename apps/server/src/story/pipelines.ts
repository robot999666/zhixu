import { chapterPipeline } from './chapter-pipeline.js';
import { Workflow } from './workflow.js';
import { createV1Pipeline } from './pipeline-v1.js';
import { createV2Pipeline } from './pipeline-v2.js';
import { createCriticAgent } from './critique-agent.js';
import { createV3Adjudicator, createV3Narrator } from './v3-model.js';
import { createV3ReviewPipeline } from './pipeline-v3-review.js';
import type { Agent, CritiqueReport } from './agent.js';
import type { ModelResolver } from './model.js';
import type { V2Interpreter, V2PublicNarrator } from './v2-model.js';
import type { V3Adjudicator, V3Narrator, V3Ruling } from './v3-model.js';
import type { EngineInput } from './rules.js';

export interface PipelineDeps {
  modelOptions?: import('./model.js').ModelResolverOptions;
  resolveModel?: ModelResolver;
  interpretV2?: V2Interpreter;
  narrateV2?: V2PublicNarrator;
  adjudicateV3?: V3Adjudicator;
  narrateV3?: V3Narrator;
  critic?: Agent<{ input: EngineInput; rulings: V3Ruling[] }, CritiqueReport>;
}

export function buildWorkflow(deps: PipelineDeps): Workflow {
  const model = deps.modelOptions;
  return new Workflow()
    .register(chapterPipeline('line-two',deps.modelOptions))
    .register(chapterPipeline('reunion',deps.modelOptions))
    .register(createV1Pipeline(deps.resolveModel))
    .register(createV2Pipeline(deps.interpretV2, deps.narrateV2))
    .register(createV3ReviewPipeline(
      // The registered game path must never run an unreviewed judge.
      (deps.critic || model) ? deps.adjudicateV3 ?? (model && createV3Adjudicator(model)) : undefined,
      deps.narrateV3 ?? (model && createV3Narrator(model)),
      deps.critic ?? (model && createCriticAgent(model)),
    ));
}
