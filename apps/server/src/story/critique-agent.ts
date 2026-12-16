import { z } from 'zod';
import { createModelClient } from './model.js';
import type { Agent, AgentOutput, CritiqueReport, CritiqueViolation } from './agent.js';
import type { AttemptGate } from './model.js';
import type { EngineInput } from './rules.js';
import { deterministicReview, mergeReview, needsSemanticReview } from './critique-rules.js';
import type { V3Ruling } from './v3-model.js';
import { v2Evidence, v2Facts, type RoleId } from './v2-content.js';
import { roleName } from './v2-state.js';

export const semanticSchema = z.object({
  violations: z.array(z.object({
    dimension: z.enum(['authority_overreach', 'privacy_leak', 'fact_consistency', 'timeline', 'fabricated_evidence']),
    diagnosis: z.string().trim().min(1).max(300),
  })).max(6),
}).strict();

export function providerSchema(schema: z.ZodType) {
  const { $schema: _schema, ...rest } = z.toJSONSchema(schema);
  return rest;
}

const criticPrompt = {
  name: 'consistency_critic_v3',
  maxCompletionTokens: 900,
  schema: providerSchema(semanticSchema),
  instructions: [
    '你是多人叙事悬疑游戏《午夜档案室》的一致性审查员（Critic）。裁判 Agent 已经为一轮玩家行动写出了裁决，你的任务不是重新裁决，而是挑出裁决中「越权」和「泄密」两类错误。',
    '两类需要你判断的错误：',
    '1. authority_overreach（越权替他人决定）：某条裁决让玩家替别人答应、签了字、交了别人的东西、或替别人做了不可逆的选择（销毁/报警/公示/脱敏）。玩家只能决定自己，不能替别人决定。',
    '2. privacy_leak（泄密）：某条裁决的 publicBeat（公开旁白）泄露了玩家的私密目标、未公开材料、或受保护身份（捐赠人周小满的身份与联系方式）。',
    '只有确实存在上述错误才列出 violations；裁决合理时返回空数组。每条 diagnosis 要具体说明「哪条裁决、哪里越权/泄密、建议如何修订」，供裁判 Agent 修订时参考。',
    '不要评判文风、创意或合理性——只挑这两类硬错误。只返回 schema 要求的 JSON。',
  ].join('\n'),
};

function parse(text: string | null) {
  try { return text === null ? undefined : JSON.parse(text) as unknown; }
  catch { return undefined; }
}

export function createCriticAgent(options: import('./model.js').ModelResolverOptions): Agent<{ input: EngineInput; gate?: AttemptGate; rulings: V3Ruling[] }, CritiqueReport> {
  const createSession = createModelClient(options);

  async function semanticReview(
    input: EngineInput,
    rulings: readonly V3Ruling[],
    onAttempt?: AttemptGate,
  ) {
    const session = createSession(input.deadlineAt, onAttempt);
    const payload = {
      turn: input.turnNumber,
      rulings: rulings.map((ruling) => ({
        roleId: ruling.roleId,
        roleName: roleName(ruling.roleId as RoleId),
        understood: ruling.understood,
        operation: ruling.operation ?? null,
        outcome: ruling.outcome,
        publicBeat: ruling.publicBeat,
        decision: ruling.decision,
        irreversible: ruling.irreversible,
      })),
      protectedFacts: Object.keys(v2Facts).filter((id) => v2Facts[id as keyof typeof v2Facts]?.protected)
        .map((id) => ({ id, title: v2Facts[id as keyof typeof v2Facts].title })),
      protectedEvidence: Object.keys(v2Evidence).filter((id) => v2Evidence[id as keyof typeof v2Evidence]?.protected)
        .map((id) => ({ id, title: v2Evidence[id as keyof typeof v2Evidence].title })),
    };
    const result = await session.request('referee', 1, criticPrompt, payload);
    const raw=parse(result.content);
    const parsed = semanticSchema.safeParse(Array.isArray(raw)?{violations:raw}:raw);
    return { violations: parsed.success ? parsed.data.violations : null, usage: session.usage, failure: result.failure };
  }

  return {
    role: 'critique',
    name: 'consistency-critic',
    async run({ input, rulings, gate }): Promise<AgentOutput<CritiqueReport>> {
      const deterministic = deterministicReview(input, rulings);
      let usage;
      let semantic: CritiqueViolation[] = [];
      if (!deterministic.violated && needsSemanticReview(input, rulings)) {
        try {
          const checked = await semanticReview(input, rulings, gate);
          usage = checked.usage;
          if (!checked.violations) return { value: null, source: 'fallback', usage, downgradeReason: checked.failure ?? 'invalid_referee_output' };
          semantic = checked.violations;
        } catch {
          return { value: null, source: 'fallback', downgradeReason: 'provider_unavailable' };
        }
      }
      const report = mergeReview(deterministic, { violated: semantic.length > 0, violations: semantic });
      return {
        value: report, usage,
        source: 'model',
        downgradeReason: null,
      };
    },
  };
}
