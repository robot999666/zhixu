import { record } from './experiment.js';
import type { AttemptGate } from './model.js';
import { isWaiting, type DowngradeReason, type EngineInput, type StoryResolution } from './rules.js';
import { modelAttemptLimit, turnBudget } from './turn-budget.js';
import { sideInput, mainQuestInput, type createStoryDirector } from './side-quests.js';
import { mergeUsage } from './agent.js';
import type { TurnPipeline, Workflow } from './workflow.js';

export type TurnRoute = 'mock' | 'idle' | 'model' | 'deadline' | 'daily_limit';
export type TurnStage = 'adjudicate' | 'critique' | 'settle' | 'narrate' | 'fallback' | 'director' | 'quest_rules' | 'quest_critique';

export interface TurnTrace {
  pipeline: string;
  route?: TurnRoute;
  actions?: { submitted: number; waiting: number; confirmed: number };
  stages?: TurnStage[];
  revisions: number;
  replans?: number;
  rejected: string[][];
  requests: { referee: number; narration: number };
}

interface TurnPlan {
  route: Exclude<TurnRoute, 'daily_limit'>;
  pipeline: TurnPipeline;
  actions: NonNullable<TurnTrace['actions']>;
  deadlineAt: number;
}

const dailyLimitNotice = '本局已达到今日模型额度，接下来由本地规则继续推演。';

export class TurnSupervisor {
  constructor(
    private readonly workflow: Workflow,
    private readonly director?: ReturnType<typeof createStoryDirector>,
  ) {}

  plan(input: EngineInput, mode: 'mock' | 'llm', now: number): TurnPlan {
    const submitted = input.actions.filter(action => action.text !== null);
    const actions = {
      submitted: submitted.length,
      waiting: submitted.filter(action => action.text !== null && isWaiting(action.text)).length,
      confirmed: submitted.filter(action => action.confirmed === true).length,
    };
    const deadlineAt = Math.min(input.deadlineAt ?? Infinity, now + turnBudget.seconds * 1000);
    let route: TurnPlan['route'] = 'model';
    if (now >= deadlineAt) route = 'deadline';
    else if (!actions.submitted || (mode === 'llm' && actions.waiting === actions.submitted && !submitted.some(a => a.quest && !a.quest.startsWith("加入支线")))) route = 'idle';
    else if (mode === 'mock') route = 'mock';
    const pipeline = this.workflow.pipelineFor(input);
    record('plan', { pipeline: pipeline.version, route, actions, deadlineAt, state: input.state });
    return { pipeline, route, actions, deadlineAt };
  }

  runLocal(input: EngineInput, plan: TurnPlan, route: Exclude<TurnRoute, 'model'>): StoryResolution {
    const useLocalRules = route === 'mock' || (route === 'idle' && plan.actions.submitted > 0);
    const trace: TurnTrace = {
      pipeline: plan.pipeline.version, route, actions: plan.actions,
      stages: [useLocalRules ? 'settle' : 'fallback'],
      revisions: 0, rejected: [], requests: { referee: 0, narration: 0 },
    };
    const mainInput = (input.state.v3 || input.state.chapter) ? mainQuestInput(input) : input;
    if (useLocalRules) return { ...plan.pipeline.runMock(mainInput), trace };
    const reason = route === 'deadline' ? 'turn_deadline' : route === 'daily_limit' ? 'attempt_denied' : null;
    const result = plan.pipeline.fallback(mainInput, reason);
    if (route === 'daily_limit') result.publicText += '\n\n' + dailyLimitNotice;
    return { ...result, trace };
  }

  async runModel(input: EngineInput, plan: TurnPlan, reserveAttempt: AttemptGate, now: () => number) {
    input = { ...input, deadlineAt: plan.deadlineAt };
    const director = (input.state.v3 || input.state.chapter) ? this.director : undefined;
    const mainInput = (input.state.v3 || input.state.chapter) ? mainQuestInput(input) : input;
    const requests = { referee: 0, narration: 0 };
    // Only attempts admitted by the SQLite quota count as model requests.
    const gate: AttemptGate = async attempt => {
      if (now() >= plan.deadlineAt ||
          requests[attempt.phase] >= modelAttemptLimit(plan.pipeline.reviewed === true, attempt.phase)) return false;
      requests[attempt.phase]++;
      try {
        if (await reserveAttempt(attempt) !== false) return true;
        requests[attempt.phase]--;
        return false;
      } catch (error) {
        requests[attempt.phase]--;
        throw error;
      }
    };
    const finish = (result: StoryResolution): StoryResolution => ({
      ...result,
      trace: {
        revisions: 0, rejected: [], ...result.trace,
        pipeline: plan.pipeline.version, route: 'model', actions: plan.actions, requests,
      },
    });
    const fallback = (reason: DowngradeReason, previous?: StoryResolution) => {
      const result = plan.pipeline.fallback(mainInput, reason);
      const stages = previous?.trace?.stages ?? [];
      return finish({
        ...result, usage: previous?.usage ?? result.usage,
        trace: {
          pipeline: plan.pipeline.version, revisions: 0, rejected: [],
          ...previous?.trace, stages: [...stages, 'fallback'], requests,
        },
      });
    };
    if (now() >= plan.deadlineAt) return this.runLocal(input, plan, 'deadline');
    try {
      const questOnly = director && mainInput.actions.every(a => a.text === null || isWaiting(a.text));
      if (questOnly) input.observeStage?.('settle');
      const result = questOnly ? plan.pipeline.runMock(mainInput) : await plan.pipeline.run(mainInput, gate);
      const finalInvestigation = input.actions.some(a => a.quest?.startsWith('调查支线') || a.text?.startsWith('调查支线'));
      if (director && (!result.ending || finalInvestigation) && (questOnly || result.mode === 'model' || finalInvestigation) && now() < plan.deadlineAt) {
        const trace: TurnTrace = result.trace ?? {
          pipeline: plan.pipeline.version, revisions: 0, rejected: [], stages: ['settle'], requests,
        };
        result.trace = trace;
        // Leave room to publish the already reviewed main result if the optional task stalls.
        const cutoff = Math.min(plan.deadlineAt - 1_000, now() + turnBudget.directorMs);
        if (cutoff >= now() + 1_000 && requests.referee < turnBudget.referee) {
          const side = await director({ ...sideInput(input), deadlineAt: cutoff }, result, gate, trace).catch(() => null);
          if (side) {
            result.worldChanges = side.commands;
            result.evaluatedQuests = side.evaluated;
            result.usage = mergeUsage(result.usage, side.usage);
          }
        }
      }
      const alreadyTimedOut = result.mode === 'fallback' && result.downgradeReason === 'turn_deadline';
      if (now() >= plan.deadlineAt && !alreadyTimedOut) return fallback('turn_deadline', result);
      return finish(result);
    } catch {
      return fallback(now() >= plan.deadlineAt ? 'turn_deadline' : 'resolver_exception');
    }
  }
}
