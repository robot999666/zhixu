import { createHarness } from './harness.js';
import { mergeUsage, type Agent, type CritiqueReport } from './agent.js';
import type { AttemptGate } from './model.js';
import type { DowngradeReason, EngineInput, ModelUsage, StoryResolution } from './rules.js';
import type { TurnPipeline } from './workflow.js';

type Context = { input: EngineInput; gate: AttemptGate };
type Agents<T> = {
  judge: Agent<Context & { feedback: CritiqueReport['violations'] }, T>;
  critic?: Agent<Context & { rulings: T }, CritiqueReport>;
  narrator?: Agent<Context & { resolution: StoryResolution }, string>;
  settle(input: EngineInput, rulings?: T): StoryResolution;
};

export function reviewedTurn<T>(version: string, agents: Agents<T>, revisions = 1): TurnPipeline {
  return {
    version,
    runMock: (input) => agents.settle(input),
    fallback(input,reason) {
      const out=agents.settle(input);
      for (const row of out.actionResults??[]) row.result.degraded=true;
      return {...out,mode:'fallback',downgradeReason:reason};
    },
    async run(input, gate) {
      const harness = createHarness().advance({ type: 'actions_collected' });
      let revisionsLeft = revisions;
      let usage: ModelUsage | null = null;
      let feedback: CritiqueReport['violations'] = [];
      const reject = (reason: DowngradeReason | null) => {
        const fallback = this.fallback(input, reason ?? 'invalid_referee_output');
        harness.advance({ type: 'review_exhausted', endingId: fallback.ending?.id });
        return { ...fallback, usage };
      };
      while (harness.phase() === 'resolving') {
        const judged = await agents.judge.run({ input, gate, feedback });
        usage = mergeUsage(usage, judged.usage);
        harness.advance({ type: 'resolved' });
        if (!judged.value) return reject(judged.downgradeReason);
        if (agents.critic) {
          const review = await agents.critic.run({ input, gate, rulings: judged.value });
          usage = mergeUsage(usage, review.usage);
          if (!review.value) return reject(review.downgradeReason);
          if (review.value.violated) {
            if (revisionsLeft-- <= 0) return reject('invalid_referee_output');
            feedback = review.value.violations;
            harness.advance({ type: 'review_failed' });
            continue;
          }
        }
        const resolution = agents.settle(input, judged.value);
        harness.advance({ type: 'review_passed', endingId: resolution.ending?.id });
        if (!harness.isSettled()) {
          if (agents.narrator && resolution.mode === 'model') {
            const narration = await agents.narrator.run({ input, gate, resolution });
            if (narration.value) resolution.publicText = narration.value;
            usage = mergeUsage(usage, narration.usage);
            resolution.downgradeReason ??= narration.downgradeReason;
          }
          harness.advance({ type: 'narrated' });
        }
        return { ...resolution, usage };
      }
      throw new Error('Unexpected turn state');
    },
  };
}
