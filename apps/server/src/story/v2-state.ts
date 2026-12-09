import type { RoomSnapshot, V2ActionResult } from '@night/shared';
import { v2Actions, v2Evidence, v2Facts, v2Scenario, type FactId, type LocationId, type RoleId } from './v2-content.js';
import type { V2Intent } from './v2-model.js';

export type HandlerMode = 'preset' | 'variable';
export type Stance = 'publish' | 'redacted' | 'seal' | 'destroy';
export type FactStage = 'isolated' | 'reviewable' | 'established';
export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'expired' | 'answered' | 'bargained';

export interface Evidence {
  holder: RoleId | 'window' | 'police' | null;
  viewers: RoleId[];
  redacted: boolean;
  hidden: boolean;
  destroyed: boolean;
  facts: FactId[];
  contents?: string[];
}

export interface FactRecord {
  sources: Record<string, RoleId[]>;
  filed: string[];
  public: boolean;
}

export interface Request {
  id: string;
  kind: 'request' | 'question' | 'deal';
  from: RoleId;
  to: RoleId;
  target: string;
  text: string;
  itemId?: string;
  actionId?: string;
  createdTurn: number;
  expiresTurn: number;
  status: RequestStatus;
  quiet?: boolean;
  offeredItemId?: string;
}

export interface StoryEvent {
  turn: number;
  kind: string;
  subject: string;
  actor?: RoleId;
  detail?: string;
  audience: 'public' | RoleId[];
}

export interface V2State {
  mode: HandlerMode;
  handler: RoleId;
  locations: Partial<Record<RoleId, LocationId>>;
  publicLocations?: Partial<Record<RoleId, LocationId>>;
  facts: Partial<Record<FactId, FactRecord>>;
  evidence: Record<string, Evidence>;
  knows: Partial<Record<RoleId, FactId[]>>;
  statements: Partial<Record<RoleId, string>>;
  suspicion: Partial<Record<RoleId, number>>;
  trust: Record<string, number>;
  stance: Partial<Record<RoleId, Stance>>;
  requests: Request[];
  deferred: Partial<Record<RoleId, { intent: V2Intent; turn: number }>>;
  events: StoryEvent[];
  result?: Partial<Record<RoleId, V2ActionResult>>;
  alert: number;
  window: number;
  powerOn: boolean;
  sealIntact: boolean;
  chenSilent: boolean;
  pendingList: boolean;
  disclosedDonor: boolean;
  submitted: string | null;
  policeCalled: boolean;
  policeQualified: boolean;
  external: { publish: number; seal: number };
  confronted: RoleId[];
  confessed: RoleId[];
  framed?: RoleId;
  accelerated: boolean;
}

export const windowTurns = 8;
export const roleName = (id: RoleId) => v2Scenario.roles[id].name;
export const asRole = (id: string | null | undefined): RoleId | undefined =>
  id && Object.hasOwn(v2Scenario.roles, id) ? id as RoleId : undefined;
export const asLocation = (id: string | null | undefined): LocationId | undefined =>
  id && Object.hasOwn(v2Scenario.locations, id) ? id as LocationId : undefined;
export const asFact = (id: string | null | undefined): FactId | undefined =>
  id && Object.hasOwn(v2Facts, id) ? id as FactId : undefined;
export const roster = (state: V2State) => Object.keys(state.locations) as RoleId[];
export const knows = (state: V2State, role: RoleId, fact: FactId) =>
  !!state.facts[fact]?.public || (state.knows[role]?.includes(fact) ?? false);

export function factStage(record: FactRecord | undefined): FactStage | undefined {
  if (!record) return undefined;
  const origins = Object.values(record.sources);
  if (origins.length >= 2 || origins.some((people) => people.length >= 2)) {
    return record.public || record.filed.length > 0 ? 'established' : 'reviewable';
  }
  return origins.length ? 'isolated' : undefined;
}

export function addEvidence(state: V2State, id: string, holder: RoleId, facts: FactId[] = []) {
  if (state.evidence[id]) return state.evidence[id];
  return state.evidence[id] = { holder, viewers: [holder], facts: [...facts], redacted: false, hidden: false, destroyed: false };
}

export function initialV2(mode: HandlerMode, roles: RoleId[] = [], handler: RoleId = 'technician'): V2State {
  const state: V2State = {
    mode, handler, locations: {}, publicLocations: {}, facts: {}, evidence: {}, knows: {}, statements: {}, suspicion: {},
    trust: {}, stance: {}, requests: [], deferred: {}, events: [], alert: 0, window: windowTurns,
    powerOn: false, sealIntact: true, chenSilent: false, pendingList: false, disclosedDonor: false,
    submitted: null, policeCalled: false, policeQualified: false, external: { publish: 0, seal: 0 },
    confronted: [], confessed: [], accelerated: false,
  };
  for (const role of roles) {
    state.locations[role] = 'archive';
    state.publicLocations![role] = 'archive';
    addEvidence(state, v2Scenario.roles[role].initialItem, role);
  }
  if (roles.includes(handler)) addEvidence(state, 'carbon-blank', handler);
  return state;
}

export function evidenceDefinition(id: string) {
  const original = id.split(':')[0];
  return Object.hasOwn(v2Evidence, original) ? v2Evidence[original as keyof typeof v2Evidence] : undefined;
}

export function evidenceTitle(id: string) {
  const title = evidenceDefinition(id)?.title ?? id;
  return id.split(':').includes('copy') ? `${title}（留存件）` : title;
}

export function actionTitle(id: string) {
  return Object.hasOwn(v2Actions, id) ? v2Actions[id as keyof typeof v2Actions].title : '查看情况';
}

export function factText(state: V2State, id: FactId, publicOnly: boolean) {
  const fact = v2Facts[id];
  if (id === 'F7a' && !publicOnly) {
    return `23:50，D-09 登记为「新增待销毁件」。登记工号对应${roleName(state.handler)}，工号本身可以被冒用。`;
  }
  if (id === 'F4b' && !publicOnly && state.framed) {
    return `C-97 复写纸后来出现在${roleName(state.framed)}的物件中。这只能确定发现位置，无法证明是谁拿来的。`;
  }
  if (id === 'F9' && !publicOnly && Object.keys(state.facts.F9?.sources ?? {}).every((origin) => origin === 'read_microfilm')) {
    return '旧报记载周启明因此案被追责，并提到当夜值班表有正副两份。仍需原件或补页人的证词复核。';
  }
  return publicOnly ? fact.publicText ?? (fact.protected ? '' : fact.text) : fact.text;
}

export function publicFactTitle(id: FactId) {
  if (id === 'F9') return '补签与实际值班';
  if (id === 'F10') return '当夜空岗记录';
  return v2Facts[id].title;
}

export function projectV2(state: V2State, viewer: RoleId | undefined, turn: number): NonNullable<RoomSnapshot['v2']> {
  const profile = viewer && v2Scenario.roles[viewer];
  const ownHandler = viewer && viewer === state.handler && profile;
  return {
    mode: state.mode, maxTurns: windowTurns, windowTurn: state.window,
    locationId: viewer ? state.locations[viewer] ?? 'archive' : 'archive',
    locations: Object.values(v2Scenario.locations).map((location) => ({
      id: location.id, name: location.title, description: location.description, objects: [...location.objects],
      examples: [...location.hints],
      occupants: roster(state).filter((role) =>
        (role === viewer || state.locations[viewer ?? role] === state.locations[role]
          ? state.locations[role] : state.publicLocations?.[role])
        === location.id).map(roleName),
    })),
    facts: viewer ? (Object.keys(state.facts) as FactId[]).flatMap((id) => {
      const fact = state.facts[id];
      const stage = factStage(fact);
      if (!stage || !knows(state, viewer, id)) return [];
      const personal = state.knows[viewer]?.includes(id) === true;
      const publicTitle = fact?.public || !personal;
      return [{
        id, title: publicTitle ? publicFactTitle(id) : v2Facts[id].title,
        text: factText(state, id, !personal), state: stage, visibility: fact?.public ? 'open' : 'quiet',
      }];
    }) : [],
    evidence: viewer ? Object.entries(state.evidence).flatMap(([id, item]) => {
      if (item.destroyed || !(item.holder === viewer || item.viewers.includes(viewer))) return [];
      return [{
        id, title: evidenceTitle(id),
        description: [evidenceDefinition(id)?.source ?? '本轮调查记录',
          item.redacted ? '身份字段已隐去。' : '',
          item.hidden && item.holder === viewer ? '已藏起，仍由你保管。' : ''].filter(Boolean).join(' '),
        holder: item.holder === 'window' ? '交接窗口' : item.holder === 'police' ? '警方' : item.holder ? roleName(item.holder) : null,
        owned: item.holder === viewer, redacted: item.redacted,
      }];
    }) : [],
    requests: viewer ? state.requests.filter((request) => request.from === viewer || request.to === viewer).map((request) => {
      const incoming = request.to === viewer;
      const target = request.target;
      const responses = !incoming || request.status !== 'pending' || turn <= request.createdTurn ? undefined
        : request.kind === 'question'
          ? [{ label: '说明行踪', text: `我回答${roleName(request.from)}：` },
            { label: '拒绝回答', text: `我拒绝回答${roleName(request.from)}的问题。` },
            { label: '追问依据', text: `我反问${roleName(request.from)}有什么依据。` }]
          : [{ label: '应允', text: `我同意${roleName(request.from)}的「${target}」请求。` },
            { label: '拒绝', text: `我拒绝${roleName(request.from)}的「${target}」请求。` },
            { label: '提出条件', text: `我向${roleName(request.from)}提出交换条件：` }];
      return {
        id: request.id, from: roleName(request.from), to: roleName(request.to), target, text: request.text,
        kind: request.kind, direction: incoming ? 'incoming' : 'outgoing', expiresTurn: request.expiresTurn,
        status: request.status, responses,
      };
    }) : [],
    stance: viewer ? state.stance[viewer] ?? null : null,
    ...(profile ? { role: {
      specialty: profile.specialty, itinerary: ownHandler ? ownHandler.handler.itinerary : profile.itinerary,
      ...(ownHandler ? { handlerNote: ownHandler.handler.motivation } : {}),
    } } : {}),
    ...(viewer && state.result?.[viewer] ? { lastResult: state.result[viewer] } : {}),
  };
}

export function epilogue(state: V2State, id: RoleId, ending: string) {
  const met = {
    archivist: ending === 'sealed' && knows(state, id, 'F14'),
    reporter: knows(state, id, 'F9') && factStage(state.facts.F9) === 'established',
    technician: knows(state, id, 'F1') && factStage(state.facts.F1) === 'established',
    volunteer: !state.disclosedDonor,
  };
  const role = v2Scenario.roles[id];
  return [
    met[id] ? role.epilogue.achieved : role.epilogue.missed,
    (state.suspicion[id] ?? 0) >= 6 ? '之后还有人单独来问过你的行踪和当时的决定。' : '',
    state.confessed.includes(id) ? '你作出的说明，被保留在今晚的结案记录里。' : '',
    state.pendingList ? '待补证清单留在接收窗口的登记簿中。' : '',
  ].filter(Boolean).join('\n\n');
}
