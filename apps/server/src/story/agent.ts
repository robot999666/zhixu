import type { DowngradeReason, ModelUsage } from './rules.js';

export type AgentRole = 'interpret' | 'adjudicate' | 'critique' | 'narrate';

export interface AgentOutput<T> {
  value: T | null;
  source: 'model' | 'fallback';
  usage?: ModelUsage | null;
  confidence?: number;
  critique?: CritiqueReport;
  downgradeReason: DowngradeReason | null;
}

export interface CritiqueReport {
  violated: boolean;
  violations: CritiqueViolation[];
}

export type CritiqueDimension =
  | 'fact_consistency'
  | 'authority_overreach'
  | 'fabricated_evidence'
  | 'timeline'
  | 'privacy_leak';

export interface CritiqueViolation {
  dimension: CritiqueDimension;
  diagnosis: string;
}

export interface Agent<TInput, TOutput> {
  readonly role: AgentRole;
  readonly name: string;
  run(input: TInput): Promise<AgentOutput<TOutput>>;
}

export function modelOutput<T>(value: T | null, downgradeReason: DowngradeReason | null, confidence?: number): AgentOutput<T> {
  return { value, source: value === null ? 'fallback' : 'model', confidence, downgradeReason };
}

export function fallbackOutput<T>(downgradeReason: DowngradeReason | null): AgentOutput<T> {
  return { value: null, source: 'fallback', downgradeReason };
}

export function mergeUsage(...usages: (ModelUsage | null | undefined)[]): ModelUsage | null {
  let inputTokens = 0;
  let outputTokens = 0;
  let any = false;
  for (const usage of usages) {
    if (!usage) continue;
    any = true;
    inputTokens += usage.inputTokens;
    outputTokens += usage.outputTokens;
  }
  return any ? { inputTokens, outputTokens } : null;
}
