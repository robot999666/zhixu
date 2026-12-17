import { turnBudget } from './turn-budget.js';
import { record } from './experiment.js';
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

export function reviewedTurn<T>(version: string, agents: Agents<T>, revisions: number = turnBudget.revisions): TurnPipeline {
  return {
    version,
    reviewed: true,
    runMock: (input) => agents.settle(input),
    fallback(input, reason) {
      const out = agents.settle(input);
      for (const row of out.actionResults ?? []) row.result.degraded = true;
      return { ...out, mode: 'fallback', downgradeReason: reason };
    },
    async run(input, upstream) {
      const stages: import('./supervisor.js').TurnStage[] = [];
      const step = (stage: typeof stages[number]) => {
        stages.push(stage);
        input.observeStage?.(stage);
      };
      const trace: NonNullable<StoryResolution['trace']> = {
        stages,
        pipeline: version, revisions: 0, rejected: [], requests: { referee: 0, narration: 0 },
      };
      const deadlineAt = Math.min(input.deadlineAt ?? Infinity, Date.now() + turnBudget.seconds * 1000);
      input = { ...input, deadlineAt };
      const gate: AttemptGate = async attempt => {
        const phase = attempt.phase;
        if (Date.now() >= deadlineAt || trace.requests[phase] >= turnBudget[phase]) return false;
        trace.requests[phase]++;
        if (await upstream(attempt) === false) {
          trace.requests[phase]--;
          return false;
        }
        return true;
      };
      const harness = createHarness().advance({ type: 'actions_collected' });
      const limit = Number.isInteger(revisions) ? Math.min(revisions, turnBudget.revisions) : 0;
      let usage: ModelUsage | null = null;
      let feedback: CritiqueReport['violations'] = [];
      const reject = (reason: DowngradeReason | null) => {
        step('fallback');
        const fallback = this.fallback(input, reason ?? 'invalid_referee_output');
        harness.advance({ type: 'review_exhausted', endingId: fallback.ending?.id });
        return { ...fallback, usage, trace };
      };
      while (harness.phase() === 'resolving') {
        if (Date.now() >= deadlineAt) {
          step('fallback');
          return { ...this.fallback(input, 'turn_deadline'), trace, usage };
        }
        step('adjudicate');
        harness.advance({ type: 'resolved' });
        const judged = await agents.judge.run({ input, gate, feedback }).catch(() => null);
        if (!judged) return reject('resolver_exception');
        usage = mergeUsage(usage, judged.usage);
        if (Date.now() >= deadlineAt) return reject('turn_deadline');
        record('judge', judged);
        if (!judged.value) return reject(judged.downgradeReason);
        if (agents.critic) {
          step('critique');
          const review = await agents.critic.run({ input, gate, rulings: judged.value }).catch(() => null);
          if (!review) return reject('resolver_exception');
          usage = mergeUsage(usage, review.usage);
          if (Date.now() >= deadlineAt) return reject('turn_deadline');
          record('critic', review);
          if (!review.value) return reject(review.downgradeReason);
          if (review.value.violated || review.value.violations.length) {
            feedback = review.value.violations;
            trace.rejected.push(feedback.map(issue => issue.dimension));
            input.observeStage?.('review_rejected');
            if (trace.revisions >= limit) return reject('invalid_referee_output');
            trace.revisions++;
            harness.advance({ type: 'review_failed' });
            continue;
          }
        }
        step('settle');
        const resolution = agents.settle(input, judged.value);
        record('rules', resolution);
        harness.advance({ type: 'review_passed', endingId: resolution.ending?.id });
        if (!harness.isSettled()) {
          if (agents.narrator && resolution.mode === 'model' && deadlineAt - Date.now() > 1_000) {
            step('narrate');
            const narration = await agents.narrator.run({ input: { ...input, deadlineAt: Math.min(deadlineAt - 500, Date.now() + 6_000) }, gate, resolution }).catch(() => null);
            record('narrator', narration);
            if (narration?.value) resolution.publicText = narration.value;
            usage = mergeUsage(usage, narration?.usage);
            resolution.downgradeReason ??= narration ? narration.downgradeReason : 'resolver_exception';
          }
          harness.advance({ type: 'narrated' });
        }
        return { ...resolution, usage, trace };
      }
      throw new Error('Unexpected turn state');
    },
  };
}
