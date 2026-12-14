import { createV3ReviewPipeline } from './pipeline-v3-review.js';
import type { V3Adjudicator, V3Narrator } from './v3-model.js';

export function createV3Pipeline(adjudicate?: V3Adjudicator, narrate?: V3Narrator) {
  return createV3ReviewPipeline(adjudicate, narrate, undefined);
}
