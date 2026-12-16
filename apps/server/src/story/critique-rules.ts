import type { CritiqueDimension, CritiqueReport, CritiqueViolation } from './agent.js';
import type { EngineInput } from './rules.js';
import { mayReadContact, type V3Ruling } from './v3-model.js';
import { knows, type V2State } from './v2-state.js';
import { v2Evidence, v2Facts, type EvidenceId, type FactId, type LocationId, type RoleId } from './v2-content.js';
import { v3EvidenceLocations, v3FactLocations } from './v3-content.js';

export interface DeterministicReview {
  violated: boolean;
  violations: CritiqueViolation[];
}

function visibleFacts(world: V2State, role: RoleId): Set<FactId> {
  const result = new Set<FactId>();
  for (const id of Object.keys(v2Facts) as FactId[]) {
    if (knows(world, role, id)) result.add(id);
  }
  return result;
}

function evidenceAt(world: V2State, role: RoleId, location: LocationId): Set<string> {
  const locationEvidence = new Set<string>(Object.keys(v2Evidence).filter((id) =>
    (v3EvidenceLocations[id] ?? []).includes(location)));
  for (const [id, item] of Object.entries(world.evidence)) {
    if (!item.destroyed && (item.holder === role || item.viewers.includes(role))) locationEvidence.add(id);
  }
  return locationEvidence;
}

export function deterministicReview(
  input: EngineInput,
  rulings: readonly V3Ruling[],
): DeterministicReview {
  const state = input.state.v3;
  if (!state) return { violated: false, violations: [] };
  const world = state.world;
  const violations: CritiqueViolation[] = [];

  for (const ruling of rulings) {
    const role = ruling.roleId as RoleId;
    const location = world.locations[role] ?? 'archive';
    const visible = visibleFacts(world, role);
    const reachableEvidence = evidenceAt(world, role, location);

    for (const factId of ruling.learnedFactIds as FactId[]) {
      const atLocation = (v3FactLocations[factId] ?? []).includes(location);
      const known = visible.has(factId);
      const protectedFact = v2Facts[factId]?.protected === true;
      if (protectedFact && !known && !(factId === 'F11' && mayReadContact(world, role))) {
        violations.push({
          dimension: 'fact_consistency',
          diagnosis: `授予了受保护事实 ${factId}（${v2Facts[factId]?.title ?? ''}），但角色 ${role} 尚未实际查看。`,
        });
      } else if (!atLocation && !known) {
        violations.push({
          dimension: 'fabricated_evidence',
          diagnosis: `learnedFactIds 含 ${factId}（${v2Facts[factId]?.title ?? ''}），但该事实不在角色 ${role} 当前地点，且角色并未已知此事实。`,
        });
      }
    }

    for (const evidenceId of ruling.gainedEvidenceIds) {
      const base = evidenceId.split(':')[0];
      if (!reachableEvidence.has(evidenceId) && !reachableEvidence.has(base)) {
        violations.push({
          dimension: 'fabricated_evidence',
          diagnosis: `gainedEvidenceIds 含 ${evidenceId}，但角色 ${role} 在当前地点（${location}）无法取得该证据。`,
        });
      }
    }

    const protectedLeak = ruling.publicBeat && /周小满|联系方式|电话|住址|身份/.test(ruling.publicBeat);
    if (protectedLeak && !world.facts.F11?.public) {
      violations.push({
        dimension: 'privacy_leak',
        diagnosis: `publicBeat 疑似泄露受保护信息（捐赠人身份/联系方式），但该事实未公开。`,
      });
    }
  }

  return { violated: violations.length > 0, violations };
}

export function needsSemanticReview(input: EngineInput, rulings: readonly V3Ruling[]): boolean {
  return rulings.some((ruling) =>
    ruling.irreversible || !!ruling.operation
    || /替|代|替.{0,6}签|替.{0,6}同意|替.{0,6}决定|替.{0,6}销毁|替.{0,6}报警/.test(ruling.privateText)
    || /替|代/.test(ruling.understood));
}

export function mergeReview(...reports: CritiqueReport[]): CritiqueReport {
  const violations = reports.flatMap((report) => report.violations);
  return { violated: violations.length > 0, violations };
}

export const critiqueDimensionLabels: Record<CritiqueDimension, string> = {
  fact_consistency: '事实一致性',
  authority_overreach: '权限越权',
  fabricated_evidence: '凭空造证',
  timeline: '时间线',
  privacy_leak: '隐私边界',
};
