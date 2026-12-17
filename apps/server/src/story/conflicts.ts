import { record } from './experiment.js';
import { archiveHesitation, archiveNeedsConfirmation, archiveOperation } from '@night/shared';
import type { EngineInput } from './rules.js';
import { v2Evidence, type RoleId } from './v2-content.js';
import { type V2State, knows } from './v2-state.js';
import { v3EvidenceLocations } from './v3-content.js';
import { mayReadContact, type V3Ruling } from './v3-model.js';

export function isProxyAction(text: string): boolean {
  return /^(?:我)?(?:想|要|先|直接)?\s*(?:替|代替|代).{1,20}(?:签字|签名|作决定|做决定|授权|确认)/u.test(text.trim());
}

export type Guard = { kind: 'blocked' | 'defer'; text: string };

// Resolve competing claims from one immutable snapshot. An existing owner retains
// possession. A tie on an unowned object leaves it in place for the next turn.
export function guardArchiveRulings(world: V2State, input: EngineInput, entries: V3Ruling[]) {
  const guards = new Map<string, Guard>();
  const claims = new Map<string, Set<string>>();
  for (const r of entries) {
    const action = input.actions.find(a => a.roleId === r.roleId);
    if (!action?.text || r.outcome === 'blocked' || r.outcome === 'defer') continue;
    const op = archiveOperation(action.text);
    const block = (text: string) => guards.set(r.roleId, { kind: 'blocked', text });
    if (isProxyAction(action.text)) {
      block('该操作需要本人完成。');
      continue;
    }
    if ((r.operation ?? null) !== op || (op && r.outcome !== 'accept')) {
      block('未能核实这项操作，现场保持原状。请单独写明要执行的动作和对象。');
      continue;
    }
    if (r.irreversible && archiveHesitation(action.text)) {
      block('没有收到明确的执行指令，保留当前状态。');
      continue;
    }
    if ((r.irreversible || archiveNeedsConfirmation(action.text)) && !action.confirmed) {
      guards.set(r.roleId, { kind: 'defer', text: '尚未执行。请在下一轮单独重述该操作，并在提示中选择“确定执行”。' });
      continue;
    }
    const original = world.evidence['original-dossier'];
    if ((op === 'submit' || op === 'destroy') && (original?.holder !== r.roleId || original.destroyed)) {
      block('你目前没有持有可处理的原件。请先核对保管情况。');
      continue;
    }
    if (r.learnedFactIds.includes('F11') && !knows(world, r.roleId as RoleId, 'F11')
        && !mayReadContact(world, r.roleId as RoleId)) {
      block('需要先在库房取得查看原件的权限。');
      continue;
    }
    if (r.gainedEvidenceIds.some(id => {
      const item = world.evidence[id];
      return !Object.hasOwn(v2Evidence, id) || item?.destroyed || (item?.holder && item.holder !== r.roleId);
    })) {
      block('材料已不可领取，本次行动未执行。请先核对保管情况。');
      continue;
    }
    const location = world.locations[r.roleId as RoleId] ?? 'archive';
    if (r.gainedEvidenceIds.some(id => !v3EvidenceLocations[id]?.includes(location))) {
      block('材料不在你本轮开始时所在的地点。请先前往对应位置。');
      continue;
    }
    for (const id of r.gainedEvidenceIds) {
      const candidates = claims.get(id) ?? new Set<string>();
      candidates.add(r.roleId);
      claims.set(id, candidates);
    }
  }
  for (const candidates of claims.values()) {
    if (candidates.size < 2) continue;
    for (const id of candidates) guards.set(id, {
      kind: 'blocked', text: '多人同时领取同一份材料，本次行动暂停，材料留在原处。请协商由一人领取。',
    });
  }
  record('conflicts', { claims: [...claims].map(([id, roles]) => [id, [...roles]]), guards: [...guards] });
  return guards;
}
