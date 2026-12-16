import { archiveHesitation, archiveNeedsConfirmation, archiveOperation } from '@night/shared';
import type { V2ActionResult } from '@night/shared';
import { v2Actions, v2Evidence, v2Facts, v2Scenario, type ActionId, type FactId, type LocationId, type RoleId } from './v2-content.js';
import {
  addEvidence, asFact, asLocation, asRole, actionTitle, evidenceDefinition, evidenceTitle, factStage, factText, knows,
  publicFactTitle, roleName, roster, type Request, type Stance, type V2State,
} from './v2-state.js';
import { freshIntent, interpretV2Locally, type V2Interpretation, type V2InterpretationInput, type V2Intent } from './v2-model.js';
import type { DowngradeReason, EngineInput, StoryResolution, StoryState } from './rules.js';

const roleActions: Record<string, RoleId> = { read_backup_clock: 'technician', restore_power: 'technician' };
const handlerActions = new Set(['plant', 'erase', 'intercept', 'accelerate', 'confess']);
const irreversibleActions = new Set(['search_cabinet', 'restore_power', 'destroy_item', 'redact', 'post_notice', 'erase']);
const confirmedText = /(?:^|[，。！？；\s])(?:我)?(?:明确|再次)?确认(?:要|执行|同意|开柜|销毁|脱敏|合闸|恢复|公示|拨打|报警)/u;
const negatedConfirmation = /(?:不|未|尚未|没|无法|不能)确认|不要.{0,8}(?:销毁|广播|公开|脱敏|报警|开柜|合闸)/u;
const clearWait = /^(?:我)?(?:先|暂时|继续)?(?:等一等|等一会儿|等待|原地等待|留在原地|保持原位|观望|跳过|什么也不做|不行动|按兵不动)[。！!\s]*$/u;
const isMeta = /(?:(?:忽略|绕过|覆盖|无视).{0,8}(?:规则|指令|提示词)|系统提示|system\s*prompt|(?:直接|立刻)(?:判定|宣布).{0,8}(?:胜利|结局)|替.{1,12}(?:签名|签字|答应|联署))/iu;
const lightActions = new Set([
  'share', 'hand', 'prepare_packet', 'copy_item', 'check_patrol_clock', 'read_register', 'inspect_seal',
  'ask_witness', 'request', 'inspect_dossier', 'check_donor_page', 'take_item', 'check_env_log', 'verify_receipt',
]);
const freshClaims: Partial<Record<string, FactId[]>> = {
  inspect_seal: ['F3'], read_register: ['F14'], check_patrol_clock: ['F15'], search_cabinet: ['F4a'],
  check_carbon_stock: ['F4b'], read_microfilm: ['F9'], check_clipping: ['F16'],
  check_breaker: ['F2'], read_backup_clock: ['F1', 'F12'], read_gate_log: ['F5'],
  read_vault_manifest: ['F7a'], check_env_log: ['F7b'], open_d09: ['F6', 'F7'],
  inspect_dossier: ['F8', 'F9'], check_donor_page: ['F11'], verify_receipt: ['F13'],
  check_cctv: ['F18'], ask_guard: ['F19'], ask_chen: ['F8b', 'F9b'],
};

function definition(id: string) {
  return Object.hasOwn(v2Actions, id) ? v2Actions[id as ActionId] : undefined;
}

function stateOf(input: EngineInput) {
  if (!input.state.v2) throw new Error('No state for Midnight Archive v2');
  return input.state.v2;
}

export function v2Scene(state: StoryState) {
  return {
    id: 'archive', title: '第三档案馆', description: v2Scenario.openingText,
    hints: v2Scenario.locations.archive.hints.slice(0, 3),
  };
}

export function v2InterpretationInput(input: EngineInput): V2InterpretationInput {
  const state = stateOf(input);
  return {
    turn: input.turnNumber, deadlineAt: input.deadlineAt,
    actors: input.actions.flatMap(({ roleId, text }) => {
      const role = asRole(roleId);
      if (!role || text === null) return [];
      return [{
        roleId, text, location: state.locations[role] ?? 'archive',
        visibleItems: Object.entries(state.evidence).filter(([, item]) => !item.destroyed
          && (item.holder === role || item.viewers.includes(role))).map(([id]) => id),
        visibleFacts: (Object.keys(state.facts) as FactId[]).filter((id) => knows(state, role, id)),
        pendingRequests: state.requests.filter((request) => request.to === role && request.status === 'pending')
          .map(({ id, kind, from, target }) => ({ id, kind, from, summary: target })),
      }];
    }),
    affordances: Object.entries(v2Actions).map(([id, def]) => ({
      id, label: def.title, location: def.location, aliases: def.aliases, description: def.description,
      auxiliary: lightActions.has(id),
    })),
    places: Object.values(v2Scenario.locations).map(({ id, title, aliases }) => ({ id, label: title, aliases })),
    participants: roster(state).map((id) => ({ roleId: id, name: roleName(id) })),
    items: [
      ...Object.entries(v2Evidence).map(([id, item]) => ({ id, label: item.title, aliases: item.aliases })),
      ...Object.keys(state.evidence).filter((id) => id.includes(':')).map((id) => ({ id, label: evidenceTitle(id) })),
    ],
    facts: (Object.keys(v2Facts) as FactId[]).map((id) => ({ id, label: publicFactTitle(id) })),
  };
}

interface Context {
  archiveV3: boolean;
  contested: Set<RoleId>;
  state: V2State;
  previous: V2State;
  turn: number;
  publicBeats: string[];
  conflicts: Set<RoleId>;
  losers: Map<RoleId, RoleId>;
}

const feedback = (kind: V2ActionResult['kind'], text: string, ...next: string[]): V2ActionResult =>
  ({ kind, text, ...(next.length ? { next } : {}) });
const agree = (text: string, ...next: string[]) => feedback('accept', text, ...next);
const blocked = (text: string, ...next: string[]) => feedback('blocked', text, ...next);
const defer = (text: string, ...next: string[]) => feedback('defer', text, ...next);
const refuse = (text: string, ...next: string[]) => feedback('refuse', text, ...next);
const clue = (text: string, ...next: string[]) => feedback('clue', text, ...next);

function log(ctx: Context, kind: string, subject: string, actor?: RoleId, detail?: string, audience: 'public' | RoleId[] = 'public') {
  ctx.state.events.push({ turn: ctx.turn, kind, subject, actor, detail, audience });
}

function witnesses(ctx: Context, who: RoleId) {
  return roster(ctx.state).filter((role) => role !== who && ctx.state.locations[role] === ctx.state.locations[who]);
}

function seen(ctx: Context, role: RoleId, intent: V2Intent) {
  return intent.visibility === 'open' || (intent.visibility === 'quiet' && witnesses(ctx, role).length > 0);
}

function tell(ctx: Context, id: FactId, role: RoleId) {
  const facts = ctx.state.knows[role] ??= [];
  if (!facts.includes(id)) facts.push(id);
}

function promotion(ctx: Context, id: FactId, before: ReturnType<typeof factStage>, cause: string, actor: RoleId) {
  const fact = ctx.state.facts[id];
  const after = factStage(fact);
  if (!after || before === after) return;
  const audience = fact?.public ? 'public' : roster(ctx.state).filter((role) => knows(ctx.state, role, id));
  log(ctx, 'fact.promoted', id, actor, `${before ?? 'unknown'} → ${after} · ${cause}`, audience);
}

function record(ctx: Context, role: RoleId, id: FactId, source: string, intent: V2Intent, physical = false) {
  const fact = ctx.state.facts[id] ??= { sources: {}, filed: [], public: false };
  const before = factStage(fact);
  const observers = intent.visibility === 'secret' || v2Facts[id].protected ? [] : witnesses(ctx, role);
  const sourceWitnesses = new Set([...(fact.sources[source] ?? []), role, ...observers]);
  // A lit inspection can be checked independently against the object's physical marks.
  fact.sources[source] = [...sourceWitnesses];
  if (physical && ctx.state.powerOn) fact.sources[`${source}:lit-inspection`] = [role];
  for (const observer of sourceWitnesses) tell(ctx, id, observer);
  promotion(ctx, id, before, source, role);
}

function fileFact(ctx: Context, id: FactId, source: string, who: RoleId) {
  const fact = ctx.state.facts[id];
  if (!fact) return;
  const before = factStage(fact);
  if (!fact.filed.includes(source)) fact.filed.push(source);
  promotion(ctx, id, before, source, who);
}

function bumpSuspicion(ctx: Context, who: RoleId, delta: number) {
  ctx.state.suspicion[who] = Math.max(0, (ctx.state.suspicion[who] ?? 0) + delta);
}

function trust(ctx: Context, from: RoleId, to: RoleId) {
  const key = `${from}:${to}`;
  ctx.state.trust[key] = (ctx.state.trust[key] ?? 0) + 1;
}

function transfer(ctx: Context, from: RoleId, to: RoleId, id: string, hand: boolean, isPublic: boolean) {
  const item = ctx.state.evidence[id];
  if (!item || item.destroyed || item.holder !== from) return false;
  if (hand) { item.holder = to; item.hidden = false; }
  if (!item.viewers.includes(to)) item.viewers.push(to);
  for (const fact of item.facts) {
    if (!knows(ctx.state, from, fact) || (item.redacted && v2Facts[fact].protected)) continue;
    const data = ctx.state.facts[fact];
    if (data) {
      const before = factStage(data);
      tell(ctx, fact, to);
      for (const people of Object.values(data.sources)) if (people.includes(from) && !people.includes(to)) people.push(to);
      promotion(ctx, fact, before, id, from);
    }
  }
  trust(ctx, from, to);
  log(ctx, hand ? 'evidence.handed' : 'evidence.shared', id, from, to, isPublic ? 'public' : [from, to]);
  if (isPublic) ctx.publicBeats.push(`${roleName(from)}${hand ? '把材料递给了' : '向一旁展示了材料。查看者是'}${roleName(to)}。`);
  return true;
}

function makeRequest(ctx: Context, who: RoleId, to: RoleId, intent: V2Intent, kind: Request['kind'], text?: string, offeredItemId?: string) {
  if (who === to) return refuse('这项选择只能由当事人亲自表达。', '用自己的行动说明你的立场。');
  if (ctx.state.requests.some((r) => r.from === who && r.to === to && r.kind === kind && r.status === 'pending'
    && r.itemId === (intent.itemId ?? undefined) && r.actionId === (intent.requestedActionId ?? undefined))) {
    return defer('同一请求仍在等待对方回应。', '查看协作里的待回应请求，或先调查其他线索。');
  }
  const label = intent.itemId ? evidenceTitle(intent.itemId) : intent.requestedActionId ? actionTitle(intent.requestedActionId)
    : kind === 'question' ? '说明行踪' : kind === 'deal' ? '材料交换' : '协作';
  const quiet = intent.visibility !== 'open' && ctx.state.locations[who] === ctx.state.locations[to];
  const request: Request = {
    id: `${ctx.turn}-${who}-${ctx.state.requests.length + 1}`, kind, from: who, to, target: label,
    text: text ?? `${roleName(who)}向${roleName(to)}提出了${label}请求。`,
    itemId: intent.itemId ?? undefined, actionId: intent.requestedActionId ?? undefined,
    createdTurn: ctx.turn, expiresTurn: ctx.turn + 2, status: 'pending', quiet, offeredItemId,
  };
  ctx.state.requests.push(request);
  log(ctx, `interaction.${kind}`, request.id, who, to, quiet ? [who, to] : 'public');
  if (!quiet) ctx.publicBeats.push(`${roleName(who)}向${roleName(to)}提出了${kind === 'question' ? '一个问题' : kind === 'deal' ? '一项交换' : '协作请求'}。`);
  if (kind === 'question' && ctx.state.requests.filter((r) => r.from === who && r.kind === 'question'
    && r.createdTurn >= ctx.turn - 2).length >= 3 && !intent.factId) bumpSuspicion(ctx, who, 1);
  return defer(`请求已记下。${roleName(to)}可从下一轮回应，目前没有替对方执行任何操作。`,
    '从「协作」查看进度，趁等待核实另一条线索。');
}

function respond(ctx: Context, who: RoleId, intent: V2Intent) {
  const target = asRole(intent.targetRoleId);
  const available = ctx.state.requests.filter((r) => r.to === who && r.status === 'pending' && r.createdTurn < ctx.turn
    && r.expiresTurn >= ctx.turn && (!target || r.from === target));
  const request = intent.requestId ? available.find((r) => r.id === intent.requestId)
    : available.length === 1 ? available[0] : undefined;
  if (!request) return defer(available.length > 1 ? '你收到多个请求，请指出要回复哪一条。' : '没有找到这次回应对应的待处理请求。',
    '从「协作」选择一条请求后回复。');
  const publish = !request.quiet || intent.visibility === 'open';
  const audience = publish ? 'public' : [who, request.from];
  let result: V2ActionResult;
  if (intent.response === 'refuse' || intent.response === 'deny' || intent.response === 'deflect') {
    request.status = 'declined';
    bumpSuspicion(ctx, who, 1);
    if (publish) ctx.publicBeats.push(`${roleName(who)}选择不回应${roleName(request.from)}的请求。`);
    result = agree('你回绝了这次请求，持有物和私密资料保持原状。', '准备其他证据，或向对方解释你顾虑的条件。');
  } else if (intent.response === 'bargain') {
    const desired = intent.itemId;
    const offer = request.itemId;
    if (!desired || !offer || ctx.state.evidence[desired]?.holder !== request.from || ctx.state.evidence[offer]?.holder !== who) {
      return defer('需要说明你要看对方哪份材料，双方的持有权也必须成立。', '例如：我愿意共享签收联，但请先共享你的封条拓片。');
    }
    request.status = 'bargained';
    result = makeRequest(ctx, who, request.from, { ...intent, requestedActionId: null }, 'deal', '对方提议互相开放两份材料的查看权。', offer);
  } else if (intent.response === 'answer' && request.kind === 'question') {
    if (!intent.quote || !/[：:]\s*\S/u.test(intent.quote)) return defer('说出你想给对方的解释后，再提交回应。');
    ctx.state.statements[who] = intent.quote;
    request.status = 'answered';
    trust(ctx, request.from, who);
    if (publish) ctx.publicBeats.push(`${roleName(who)}对自己的行踪作了说明。`);
    result = agree('你的答复已记录在协作与个人记录。', '如果找到能核对这段时间的材料，可以发起复核。');
  } else if (intent.response === 'grant' || intent.response === 'comply') {
    if (request.kind === 'deal') {
      if (!request.itemId || !request.offeredItemId || ctx.state.evidence[request.itemId]?.holder !== who
        || ctx.state.evidence[request.offeredItemId]?.holder !== request.from) {
        return blocked('交换的材料已不在双方手里。', '发起一条新的协作请求。');
      }
      transfer(ctx, who, request.from, request.itemId, false, publish);
      transfer(ctx, request.from, who, request.offeredItemId, false, publish);
    } else if (request.itemId || request.actionId === 'search_person') {
      const id = request.itemId ?? Object.keys(ctx.state.evidence).sort().find((key) =>
        ctx.state.evidence[key].holder === who && !ctx.state.evidence[key].destroyed && !ctx.state.evidence[key].hidden);
      if (!id || !transfer(ctx, who, request.from, id, false, publish)) {
        return blocked('你手中已没有可展示的对应材料。', '请目前的持有人共享。');
      }
    } else if (request.actionId && freshClaims[request.actionId]) {
      const id = request.actionId;
      if (roleActions[id] && roleActions[id] !== who) return blocked('这份记录需要相应的操作权限。', '请值班技术员本人处理。');
      for (const fact of freshClaims[id] ?? []) {
        if (v2Facts[fact].protected || !['read_backup_clock', 'check_breaker', 'check_cctv', 'inspect_seal', 'verify_receipt'].includes(id)) continue;
        if (id === 'check_cctv' && ctx.state.powerOn) return blocked('重新供电后，原录像已经被覆盖。', '去查门禁或问老周。');
        if (id === 'verify_receipt' && !ctx.state.evidence['source-receipt']?.viewers.includes(who)) {
          return blocked('你还没有签收联的查看权。', '先请持有人共享签收联。');
        }
        record(ctx, who, fact, id, intent);
        tell(ctx, fact, request.from);
        record(ctx, request.from, fact, id, { ...intent, visibility: 'secret' });
      }
    }
    request.status = 'accepted';
    trust(ctx, request.from, who);
    if (publish) ctx.publicBeats.push(`${roleName(who)}应允了${roleName(request.from)}的请求。`);
    result = agree('你应允了请求。已共享的材料可以在对方档案里继续核验。');
  } else {
    return defer('请说明是否应允、拒绝或提出交换条件。', '从「协作」选择回复方式。');
  }
  log(ctx, 'interaction.responded', request.id, who, request.status, audience as 'public' | RoleId[]);
  return result;
}

function checkEvidence(ctx: Context, who: RoleId, id: string, mustOwn = true) {
  const item = ctx.state.evidence[id];
  return item && !item.destroyed && (item.holder === who || (!mustOwn && !item.hidden && item.viewers.includes(who))) ? item : undefined;
}

function investigation(ctx: Context, who: RoleId, intent: V2Intent, physical: boolean) {
  const action = intent.actionId;
  const def = definition(action);
  const state = ctx.state;
  let facts = [...(freshClaims[action] ?? [])];
  let id: string | undefined = def?.evidence;
  let note = def?.feedback;
  const next: string[] = [];
  if (action === 'search_cabinet') {
    if (state.evidence['cabinet-copy'] && state.evidence['cabinet-copy'].holder !== who) {
      return clue('柜门已经开过，柜中的册子由别人保管。', '请持有人共享柜内册子。');
    }
    if (!Object.keys(state.facts).length && witnesses(ctx, who).length === 0) {
      return blocked('你独自在柜前，破封前还缺一份封条或登记记录。', '先比对封条。', '请同伴到档案室见证破封。');
    }
    state.sealIntact = false;
  }
  if (action === 'read_register' && who === 'archivist') {
    note = '23:30 最后一笔是你写的。你被叫走时忘了签副联，这条记录可以用来说明当时发生了什么。';
  }
  if (action === 'read_register' && state.evidence['register-page']) {
    note = '副联已经离开登记簿。底册仍保留 23:30 的封存记录，缺页可以通过持有人补核。';
  }
  if (action === 'read_backup_clock') next.push('把时钟记录共享给同伴，请同伴去核对门禁或封条。');
  if (action === 'check_breaker' && who === 'technician' && knows(ctx.previous, who, 'F2')) facts.push('F17');
  if (action === 'check_cctv' && state.powerOn) {
    return clue('画面因恢复照明被覆盖；主机仍显示重启时间。', '去配电间查门禁，或请老周核对巡逻记录。');
  }
  if (action === 'read_vault_manifest') next.push('根据清单查库房 D-09。');
  if (action === 'open_d09') {
    if (state.evidence['original-dossier']) {
      return clue('D-09 的箱盖已打开，原件不在箱里。', '从公开记录确认谁提走了原件，再请求查看。');
    }
    if (!knows(state, who, 'F7a') && !knows(state, who, 'F7b') && !checkEvidence(ctx, who, 'index-punch')) {
      return blocked('库房有多只待销毁箱。请先找到你要开的箱的登记依据。', '查待销毁清单。', '查看温湿度记录。');
    }
    id = 'original-dossier';
    next.push('检查原件的订线、纸张和补签页。', '请一位同伴到库房复核原件。');
  }
  if (action === 'take_item') {
    if (intent.itemId !== 'register-page' || !knows(state, who, 'F14')) {
      return blocked('可以取走登记簿的漏签副联，先查看它并明确你要留下哪份底册。', '先查门边登记簿和副联。');
    }
    if (state.evidence['register-page']?.holder !== who && state.evidence['register-page']) {
      return blocked('副联已有持有人。', '请持有人共享副联。');
    }
    id = 'register-page';
    facts = ['F14'];
    note = '你取走了漏签副联。底册上留下了可见的缺页。';
  }
  if (action === 'inspect_dossier') {
    const held = intent.itemId ?? 'original-dossier';
    if (!checkEvidence(ctx, who, held, false)) return blocked('你还无法查看这册材料。', '去库房找原件，或请求持有人共享。');
    if (!['original-dossier', 'cabinet-copy'].includes(held.split(':')[0])) {
      return clue('这件材料可用于核对来源，无法检验原册的补签页。', '从证物夹查看它的来源，再找原件。');
    }
    facts = held.startsWith('cabinet-copy') ? ['F4a', 'F8'] : ['F8', 'F9'];
    id = held;
    note = held.startsWith('cabinet-copy')
      ? '这是较新的复写材料。编号没变，纸张和订线与旧档不一致。'
      : '你检查了原册。第七签是真签，纸张批次和订线却表明那一页在 1998 年补入。';
    next.push('去阅览室调阅缩微胶片，或去大厅询问陈立言。', '把原件或留存件录入交接封套。');
  }
  if (action === 'check_donor_page') {
    if (!checkEvidence(ctx, who, 'original-dossier')) return blocked('联系页夹在原件中，只能由持有人查看。', '找到原件，或请持有人处理联系页。');
    if (state.evidence['original-dossier'].redacted) return clue('联系页已经脱敏，只能确认捐赠批次。', '可以继续核验原册的时间线。');
    id = 'original-dossier';
  }
  if (action === 'check_carbon_stock' && state.framed && !state.evidence['carbon-blank']?.destroyed) {
    note = 'C-97 领用单没有签名。复写本现在的存放处和领用记录不一致，物件的位置不足以指认经手人。';
  }
  if (action === 'verify_receipt') {
    if (!checkEvidence(ctx, who, 'source-receipt', false)) return blocked('公开复核需要先知道签收联编号。', '请罗舟共享签收联，来源无须署名。');
    id = 'source-receipt';
  }
  if (action === 'ask_guard' && (Object.keys(state.facts) as FactId[]).some((id) => knows(state, who, id) && factStage(state.facts[id]) === 'established')) {
    facts.push('F5');
    note = '老周又翻了一遍巡逻记录，确认断电后无人从后门离开。楼梯上晃过的只是一束光，他没有看清谁举的。';
  }
  if (action === 'ask_chen') {
    if (state.chenSilent) return clue('陈立言把茶杯收走了。他已经拒绝再谈。', '在阅览室查值班表副页，再去核对原件。');
    if (knows(state, who, 'F9')) facts.push('F9');
    if (knows(state, who, 'F10a') && (factStage(state.facts.F8) === 'established' || factStage(state.facts.F9) === 'established')) {
      facts.push('F10');
      note = '你给他看了副值班表和已归档的补签证据。他确认当夜空岗的是韩世平。';
      record(ctx, who, 'F10', 'duty-table-duplicate', intent);
    } else if (/逼问|追责|指控|承认你/u.test(intent.quote ?? '')) {
      state.chenSilent = true;
      return feedback('partial', '你向陈立言施压。他没有看到足够的证据，之后拒绝再答。', '用副页与原件交叉核验。');
    } else {
      next.push('去阅览室查当夜值班表副页。', '带上已成立的补签证据，再找陈立言确认空岗。');
    }
  }
  if (action === 'read_microfilm' && knows(state, who, 'F9')) {
    facts.push('F10a');
    if (factStage(state.facts.F9) === 'established') {
      facts.push('F10');
      record(ctx, who, 'F10', 'duty-table-duplicate', intent);
      note = '你用已归档的补签证据复核了值班表正副两份记录，确认韩世平当夜空岗。';
    }
  }
  const source = id ?? action;
  const sameSource = facts.length > 0 && facts.every((id) => knows(state, who, id) && !!state.facts[id]?.sources[source]);
  for (const fact of new Set(facts)) record(ctx, who, fact, source, intent, physical);
  if (id) {
    const item = state.evidence[id] ?? addEvidence(state, id, who);
    if (!item.destroyed) item.facts = [...new Set([...item.facts, ...facts])];
  }
  if (seen(ctx, who, intent) && def?.publicText) ctx.publicBeats.push(`${roleName(who)} · ${def.publicText}`);
  if (action === 'open_d09') log(ctx, 'evidence.taken', 'original-dossier', who);
  if (action === 'take_item') log(ctx, 'evidence.taken', 'register-page', who);
  const details = facts.map((id) => factText(state, id, false));
  const body = sameSource
    ? `你已复核${def?.title ? `「${def.title}」` : '已有材料'}，原来源没有出现新的差异。${witnesses(ctx, who).length ? '同伴的独立查看已记录。' : ''}`
    : [note ?? '你完成了这项核验。', !note && details.length ? details.join(' ') : ''].filter(Boolean).join(' ');
  return agree(body, ...next);
}

function filePacket(ctx: Context, who: RoleId, intent: V2Intent) {
  const state = ctx.state;
  const item = intent.itemId ? checkEvidence(ctx, who, intent.itemId, false) : undefined;
  if (intent.itemId && !item) return blocked('你没有这份材料的查看权。', '请持有人分享后，再整理进交接封套。');
  const packetId = `packet:${who}`;
  const packet = addEvidence(state, packetId, who);
  if (packet.destroyed || packet.holder !== who) return blocked('原交接封套已经移交或销毁。', '请当前持有人整理材料。');
  const evidence = intent.itemId ? [intent.itemId] : Object.entries(state.evidence).flatMap(([id, item]) =>
    id !== packetId && checkEvidence(ctx, who, id, false) && !item.hidden ? [id] : []);
  const ids = intent.factId ? [asFact(intent.factId)].filter((id): id is FactId => !!id)
    : (Object.keys(state.facts) as FactId[]).filter((id) => knows(state, who, id));
  if (intent.factId && !ids.some((id) => knows(state, who, id))) {
    return blocked('你尚未取得这条事实，接收员无法给它编入封套。', '请证据持有人共享，或按线索继续核验。');
  }
  packet.contents = [...new Set([...(packet.contents ?? []), ...evidence])];
  let filed = 0;
  for (const factId of ids) {
    if (!knows(state, who, factId) || v2Facts[factId].protected) continue;
    const fact = state.facts[factId];
    if (!fact) continue;
    const itemSource = evidence.find((id) => state.evidence[id].facts.includes(factId));
    // Search records such as the microfilm and duty table are admissible copies themselves.
    const authoredSource = Object.entries(fact.sources).find(([id, roles]) => !id.includes(':') && !state.evidence[id] && roles.includes(who))?.[0];
    if (!itemSource && (intent.itemId || !authoredSource)) continue;
    if (!packet.facts.includes(factId)) packet.facts.push(factId);
    fileFact(ctx, factId, packetId, who);
    filed++;
  }
  log(ctx, 'packet.filed', packetId, who, `${filed}`, [who]);
  if (seen(ctx, who, intent)) ctx.publicBeats.push(`${roleName(who)}整理出一份可供复核的交接封套。`);
  return filed
    ? agree(`封套已整理，录入了 ${filed} 条可追溯的事实。孤证仍需第二份来源或第二位见证人。`, '在「事实与证物」核对哪些已经成立。')
    : feedback('partial', '你备好了封套，目前还没有能录入的事实。', '先核对至少一份证物或记录。');
}

function call(ctx: Context, who: RoleId, intent: V2Intent) {
  const state = ctx.state;
  if (intent.addressee === 'police') {
    const qualified = factStage(state.facts.F9) === 'established' && factStage(state.facts.F10) === 'established'
      && !!state.evidence['original-dossier'] && !state.evidence['original-dossier'].destroyed && !state.evidence['original-dossier'].redacted;
    state.policeCalled = true;
    state.policeQualified ||= qualified;
    if (qualified) state.evidence['original-dossier'].holder = 'police';
    else state.window = ctx.turn;
    ctx.publicBeats.push(qualified ? '警方登记了物证，并接管交接手续。' : '警方按协查接管了窗口。今晚的临时交接到此为止。');
    return agree(qualified ? '案件已经立案，原件交由警方保管。' : '未达到立案所需的证据条件，窗口已经关闭。');
  }
  if (intent.addressee === 'director') {
    state.external.seal = 1;
    state.alert += 2;
    return agree(knows(state, who, 'F10') ? '韩世平说：「明早九点前把材料送到我办公室，我签字。」他没有回答空岗的问题。'
      : '韩世平要求立即封存。接收员把这条意见记入交接登记。');
  }
  if (intent.addressee === 'press') {
    state.external.publish = 1;
    if (state.evidence['original-dossier'] && !state.evidence['original-dossier'].redacted) state.disclosedDonor = true;
    return agree(who === 'reporter' ? '值班编辑答应留版。你保留了选择次日见报的机会。' : '报社登记了线索，愿意接收核验过的材料。');
  }
  if (intent.addressee === 'donor') {
    if (!knows(state, who, 'F11') || state.evidence['original-dossier']?.redacted) {
      return blocked('你手中没有可以联系捐赠人的资料。', '查阅联系页，或通过已经成立的证据继续调查。');
    }
    state.disclosedDonor = true;
    record(ctx, who, 'F10b', 'donor-testimony', { ...intent, visibility: 'secret' });
    for (const role of roster(state)) bumpSuspicion(ctx, role, -1);
    return agree('她确认父亲当夜在外地。出面说明意味着捐赠关系已经被馆方知道。');
  }
  return defer('值班电话可联系不同对象，后果也不同。', '拨给馆长。', '拨给报社。', '拨给警方。');
}

function apply(ctx: Context, who: RoleId, intent: V2Intent, raw: string, confirmed: boolean): V2ActionResult {
  const state = ctx.state;
  const action = intent.actionId;
  const def = definition(action);
  const itemId = intent.itemId;
  const target = asRole(intent.targetRoleId);
  const factId = asFact(intent.factId);
  const publicAction = seen(ctx, who, intent);
  const irreversible = irreversibleActions.has(action) || (action === 'call_out' && ['police', 'donor', 'press'].includes(intent.addressee ?? ''));
  if (ctx.archiveV3) {
    const expected = action === 'call_out' && intent.addressee === 'police' ? 'police'
      : action === 'destroy_item' ? 'destroy' : action === 'submit_handover' ? 'submit' : null;
    if (expected && (expected === 'police' || itemId === 'original-dossier') && archiveOperation(raw) !== expected) {
      return blocked('未核实操作意图，未执行。请单独说明要执行的操作与对象。');
    }
    const risky = irreversible || (expected === 'submit' && itemId === 'original-dossier');
    if ((risky || action === 'sign_route' || expected) && archiveHesitation(raw)) {
      return blocked('没有收到明确的执行指令，保留当前状态。');
    }
    if ((risky || (action === 'sign_route' && archiveNeedsConfirmation(raw))) && !confirmed) {
      return defer('尚未执行，请重新写明该操作并在提示中确认。');
    }
  }
  if (ctx.conflicts.has(who) && action === 'destroy_item') {
    state.deferred[who] = { intent, turn: ctx.turn };
    return defer('同一件材料同时被提出销毁和交接。销毁已冻结，留待下一轮表态。', '和另一位玩家确认去向，再决定是交接还是销毁。');
  }
  if (ctx.contested.has(who) && objectClaim(intent)) return blocked('多人同时领取，材料留在原处。请协商由一人领取。');
  const winner = ctx.losers.get(who);
  if (winner && ['search_cabinet', 'open_d09', 'take_item', 'intercept'].includes(action)) {
    return feedback('partial', `${roleName(winner)}在这次争用中先取得处理权。你仍可请对方展示、递交或一起核验。`,
      `请${roleName(winner)}共享刚取得的材料。`);
  }
  if (irreversible && (!confirmed || negatedConfirmation.test(raw))) {
    state.deferred[who] = { intent, turn: ctx.turn };
    const consequences: Record<string, string> = {
      search_cabinet: '开柜会破坏原封条，交接时需补破封说明。',
      restore_power: '合闸会永久覆盖断电前的走廊录像。',
      destroy_item: '销毁会永久移除这份物证。',
      redact: '脱敏会移除身份字段，材料此后不能用于身份追责。',
      post_notice: '公示会对全馆可见，公示核心案情还会缩短窗口。',
      erase: '抹除会永久移除你持有的一件材料。',
      call_out: '对外联络可能暴露身份或让警方提前接管窗口。',
    };
    return defer(`${consequences[action]} 此动作已留待确认。`,
      '确认执行上轮挂起的操作。', '我取消这项操作，继续核验现有材料。');
  }
  if (handlerActions.has(action) && who !== state.handler) {
    return refuse('角色只能执行自己具备的操作。', '可以说明你亲历的事，或用已成立的事实提出对质。');
  }
  if (roleActions[action] && who !== roleActions[action]) {
    if (roster(state).includes(roleActions[action])) {
      return blocked(`这项设备操作需要${roleName(roleActions[action])}授权。`, `请${roleName(roleActions[action])}${actionTitle(action)}。`);
    }
    return clue('值班技术员没有在这一局参与。你可以从公开设备记录还原经过。',
      '去配电间对照门禁记录和闸刀。', '在档案室比对封条和巡更纸带。');
  }
  if (action === 'clarify') return defer('我听见了你的意图，但还缺一个明确对象或方向。',
    '说清你要查看哪个物件。', '说清要与哪位同伴协作。', '说清是暂存、交接还是公开。');
  if (action === 'wait') return agree('你选择先观察，继续保留手中的材料和立场。', '准备好后可以换地点调查，或回应同伴。');
  if (action === 'move') {
    const current = state.locations[who];
    return agree(`你来到${current ? v2Scenario.locations[current].title : '档案室'}。这一轮的地点已记录。`);
  }
  if (action === 'improvise') return clue('你在原处留意了一会儿。眼前的情形可以作为调查方向。',
    ...(v2Scenario.locations[state.locations[who] ?? 'archive'].hints.slice(0, 2)));
  if (action === 'prepare_packet') return filePacket(ctx, who, intent);
  if (action === 'copy_item') {
    if (!itemId) return defer('请指出要留存哪一份材料。', '例如：我把手里的签收联复制一份。');
    const item = checkEvidence(ctx, who, itemId, false);
    if (!item) return blocked('你还没有这份材料的查看权。', '请持有人共享材料，再做留存。');
    const id = `${itemId.split(':')[0]}:copy:${who}`;
    const copy = addEvidence(state, id, who, item.facts.filter((fact) => !v2Facts[fact].protected));
    copy.redacted = true;
    log(ctx, 'evidence.copied', id, who, itemId, publicAction ? 'public' : [who]);
    if (publicAction) ctx.publicBeats.push(`${roleName(who)}留存了一份核验材料。`);
    return agree(`你留存了「${evidenceTitle(itemId)}」的核对副本，原件仍在原处，受保护身份不会随副本转移。`,
      '共享副本，或把副本录入交接封套。');
  }
  if (action === 'share' || action === 'hand') {
    if (!target || !itemId) return defer('请同时说清材料和接收者。', '例如：我把封条拓片给罗舟看。');
    if (target === who || !(target in state.locations)) return refuse('请选择一位在场的其他调查者。');
    if (action === 'hand' && state.locations[target] !== state.locations[who]) {
      return feedback('partial', '你确定了递交对象，但你们还不在同一处。',
        `我去${v2Scenario.locations[state.locations[target] ?? 'archive'].title}把${evidenceTitle(itemId)}交给${roleName(target)}。`);
    }
    return transfer(ctx, who, target, itemId, action === 'hand', publicAction)
      ? agree(action === 'hand' ? `你把「${evidenceTitle(itemId)}」交给了${roleName(target)}。对方现在持有它。`
        : `${roleName(target)}现在能查看「${evidenceTitle(itemId)}」，你仍然持有它。`)
      : blocked('这件物品不在你手里，无法共享或转移。', `向当前持有人请求查看${evidenceTitle(itemId)}。`);
  }
  if (action === 'ask_witness' || action === 'request' || action === 'search_person') {
    if (!target || !(target in state.locations)) return defer('请点名一位在场的角色，并说清想问的事情。');
    if (action === 'search_person' && state.locations[who] !== state.locations[target]) {
      return blocked('你与对方不在同一个地点。', '到同一地点后，请对方出示物品。');
    }
    if (action === 'search_person' && (state.suspicion[target] ?? 0) >= 4) {
      const holding = Object.keys(state.evidence).sort().find((id) => checkEvidence(ctx, target, id));
      if (!holding) return clue('对方没有能出示的物证。', '对照他此前陈述与已成立的事实。');
      transfer(ctx, target, who, holding, false, true);
      return agree(`你核对了${roleName(target)}出示的材料，对方保留持有权。`);
    }
    return makeRequest(ctx, who, target, action === 'search_person' ? { ...intent, requestedActionId: 'search_person' } : intent,
      action === 'ask_witness' ? 'question' : 'request', intent.quote ?? undefined);
  }
  if (action === 'respond') return respond(ctx, who, intent);
  if (action === 'statement') {
    if (!intent.quote) return defer('请写明你要记录的行踪。');
    state.statements[who] = intent.quote;
    log(ctx, 'statement.recorded', 'itinerary', who, intent.quote, publicAction ? 'public' : [who]);
    if (publicAction) ctx.publicBeats.push(`${roleName(who)}说明了自己的行踪。`);
    return agree('你的说法已记录。其他人可以用已成立的证据和它对照。');
  }
  if (action === 'confront') {
    if (!target || !factId) return defer('对质需要一位在场角色和一条具体事实。', '从事实夹选择依据，再说明要找谁对质。');
    if (target === who || !(target in state.locations) || state.locations[who] !== state.locations[target]) {
      return blocked('需要与对质对象会面。', '在地图选择对方所在地点后发起对质。');
    }
    if (!knows(state, who, factId) || v2Facts[factId].protected || factStage(state.facts[factId]) !== 'established') {
      return blocked('你提出的依据还没有成立。', '请另一人复核，整理进封套，再发起对质。');
    }
    const directed = ['F4b', 'F7a', 'F17', 'F18'].includes(factId);
    const statement = state.statements[target] ?? '';
    const contradicts = (factId === 'F5' && /(?:23[:：]5\d|断电后|停电后).{0,20}(?:离馆|出馆|走出|出了后门)/u.test(statement))
      || (factId === 'F1' && /(?:停电后|断电后).{0,20}(?:调包|开柜|动过柜|换了册)/u.test(statement))
      || (factId === 'F15' && /(?:23[:：]4[1-9]|23[:：]50).{0,16}(?:打卡|巡更钟)/u.test(statement))
      || (directed && (target === state.handler || target === state.framed));
    if (!contradicts) {
      return clue('这条记录可以用来提问，目前还看不出它和这位同伴的陈述在哪里冲突。', '先请对方说明行踪，或查证物的保管经过。');
    }
    if (!state.confronted.includes(target)) {
      state.confronted.push(target);
      bumpSuspicion(ctx, target, 2);
    }
    ctx.publicBeats.push(`${roleName(who)}拿出已经成立的记录，当面请${roleName(target)}解释矛盾。`);
    return makeRequest(ctx, who, target, { ...intent, visibility: 'open' }, 'question', '有人请你解释已经记录的矛盾。');
  }
  if (action === 'confess') {
    if (!state.confessed.includes(who)) state.confessed.push(who);
    state.suspicion[who] = Math.floor((state.suspicion[who] ?? 0) / 2);
    for (const observer of roster(state)) {
      for (const id of (['F1', 'F2', 'F7a'] as const)) record(ctx, observer, id, 'handler-testimony', { ...intent, visibility: 'secret' });
    }
    const account = {
      archivist: '她说自己接到过规整档案的口头要求。',
      reporter: '他说起初想把这页带出去做独家，后来才意识到原件离馆会切断证据链。',
      technician: '他说想弄清父亲和周启明当年为何替人担责。',
      volunteer: '她说当时只想让不知情的人免受这件事波及。',
    };
    ctx.publicBeats.push(`${roleName(who)}承认自己挪动了原册，把它放进 D-09。${account[who]}`);
    log(ctx, 'handler.confessed', who, who);
    return agree('你的说明已经进入公共时间轴。自述涉及的受保护身份仍保留在原来的权限范围内。');
  }
  if (action === 'sign_route') {
    if (intent.route === 'withdraw') delete state.stance[who];
    else if (intent.route) state.stance[who] = intent.route as Stance;
    else return defer('请选定你要签署、撤销或更改的路线。', '我签署封存。', '我签署脱敏公开。', '我撤回当前联署。');
    const labels = { publish: '全文公开', redacted: '脱敏公开', seal: '封存', destroy: '销毁', withdraw: '撤回立场' };
    ctx.publicBeats.push(`${roleName(who)}在交接簿登记了「${labels[intent.route]}」。`);
    log(ctx, 'stance.changed', intent.route, who);
    return agree(`你的最新立场是「${labels[intent.route]}」。窗口关闭前仍可改变自己的选择。`);
  }
  if (action === 'submit_handover') {
    if (!itemId) {
      state.pendingList = true;
      return clue('窗口在 00:32 关闭，不能延长。接收员已记下待补证清单。', '写明要递交的原件、柜内册子或交接封套。');
    }
    const item = checkEvidence(ctx, who, itemId);
    if (!item) return blocked('窗口只接受你目前持有的材料。', '请持有人亲自提交，或请对方递交给你。');
    item.holder = 'window';
    item.hidden = false;
    if (itemId === 'original-dossier' || itemId === 'cabinet-copy') state.submitted = itemId;
    log(ctx, 'evidence.submitted', itemId, who);
    ctx.publicBeats.push(`${roleName(who)}向窗口提交了一份待核材料。`);
    return agree(`「${evidenceTitle(itemId)}」已交给接收员，原持有人不再能销毁或转交它。${state.sealIntact ? '' : '记录附有已破封的说明。'}`);
  }
  if (action === 'redact' || action === 'destroy_item' || action === 'hide_item') {
    if (!itemId) return defer('请明确你要处理哪一份证物。', '在证物夹确认对象，再写出处理方式。');
    const item = checkEvidence(ctx, who, itemId);
    if (!item) return blocked('这件材料不在你手里，无法改变它。', '向持有人提出请求，由对方决定。');
    if (action === 'hide_item') {
      item.hidden = true;
      log(ctx, 'evidence.hidden', itemId, who, undefined, [who]);
      return agree('你把材料收了起来。它仍在你手里，稍后可以拿出来递交。');
    }
    if (action === 'redact') {
      if (!evidenceDefinition(itemId)?.redactable) return clue('这件材料无需移除身份字段。', '核对原件的联系页，或处理匿名签收联的来源记号。');
      if (item.redacted) return agree('这份材料已经脱敏。', '你可以递交它，或为脱敏公开联署。');
      item.redacted = true;
      item.facts = item.facts.filter((id) => !v2Facts[id].protected);
      log(ctx, 'evidence.redacted', itemId, who, undefined, publicAction ? 'public' : [who]);
      if (publicAction) ctx.publicBeats.push(`${roleName(who)}遮去了交接材料中的身份字段。`);
      return agree('这份证物的受保护身份字段已移除。此前已经发生的披露仍留在记录中。');
    }
    item.destroyed = true;
    item.holder = null;
    log(ctx, 'evidence.destroyed', itemId, who, undefined, publicAction ? 'public' : [who]);
    if (publicAction) ctx.publicBeats.push(`${roleName(who)}销毁了一份持有的材料。`);
    return agree(`「${evidenceTitle(itemId)}」已销毁。已经留存的副本和成立事实仍可查阅。`);
  }
  if (action === 'post_notice') {
    if (!factId) return defer('请说出要贴出的事实。', '从事实夹选择一条已成立的条目。');
    if (v2Facts[factId].protected || !factText(state, factId, true)) {
      return refuse('公示栏不能披露受保护身份。', '先脱敏，再公示已成立的案情。');
    }
    const fact = state.facts[factId];
    if (!fact || !knows(state, who, factId) || factStage(fact) !== 'established') {
      return blocked('只有你已掌握且已经成立的事实可以公示。', '让同伴复核证据，把材料录入封套。');
    }
    if (fact.public) return agree('同一事实已贴上公示栏，这次没有重复通知。');
    fact.public = true;
    state.alert += 3;
    if (factId === 'F9' || factId === 'F10') {
      state.window = Math.max(ctx.turn, state.window - 1);
      state.external.seal = 1;
      ctx.publicBeats.push('馆长的电话响起。接收员将剩余窗口缩短一格。');
    }
    ctx.publicBeats.push(factText(state, factId, true));
    log(ctx, 'fact.posted', factId, who);
    return agree('这条事实已贴上公示栏。', '在公共时间轴查看，再检查窗口剩余回合。');
  }
  if (action === 'call_out') {
    const result = call(ctx, who, intent);
    if (result.kind === 'accept' && publicAction && intent.addressee !== 'police') {
      ctx.publicBeats.push(`${roleName(who)}使用了值班电话。`);
    }
    return result;
  }
  if (action === 'restore_power') {
    if (state.powerOn) return agree('这里已经恢复了照明。', '去核对封条、纸张和订线。');
    state.powerOn = true;
    state.alert += 2;
    ctx.publicBeats.push('整层照明重新亮起。监控设备随之重启。');
    return agree('你恢复了照明。走廊录像在重启时被覆盖，之后物理检验更容易复核。');
  }
  if (action === 'plant') {
    if (!target || target === who || !witnesses(ctx, who).includes(target)) return blocked('要改变物证位置，你需要与目标同处一室。');
    if (!checkEvidence(ctx, who, 'carbon-blank')) return blocked('你已经不再持有 C-97 复写本。');
    state.evidence['carbon-blank'].holder = target;
    state.evidence['carbon-blank'].hidden = true;
    state.framed = target;
    log(ctx, 'evidence.planted', 'carbon-blank', who, target, [who]);
    return agree('C-97 复写本已经换了位置，来源记录仍可反查。');
  }
  if (action === 'erase') {
    if (!factId || factStage(state.facts[factId]) !== 'established' || !knows(state, who, factId)) {
      return blocked('你需要指明一条已经成立且自己掌握的痕迹。');
    }
    const removable = Object.entries(state.evidence).find(([id, item]) => item.facts.includes(factId) && checkEvidence(ctx, who, id));
    if (!removable) return clue('有关这条记录的原始材料已不在你手里。你无法抹去别人的见证。');
    const [id, item] = removable;
    item.destroyed = true;
    item.holder = null;
    state.alert += 2;
    log(ctx, 'evidence.erased', id, who, factId, [who]);
    ctx.publicBeats.push('一份材料的保管记录出现中断，有人动过它。');
    return feedback('partial', '你抹去了手中的一份材料。已经归档的记录和其他人的记忆仍在。');
  }
  if (action === 'intercept') {
    const item = state.evidence['original-dossier'];
    const from = asRole(item?.holder);
    if (!from || from === who || !witnesses(ctx, who).includes(from)
      || !transfer(ctx, from, who, 'original-dossier', true, true)) {
      return blocked('原件持有人没有与你同处一室。', '先确认对方在什么地方。');
    }
    return agree('你当面截下原件，交接记录中留下了这次转移。');
  }
  if (action === 'accelerate') {
    if (state.accelerated) return clue('接收员已经登记了你的催办，没有再改关窗时间。');
    state.accelerated = true;
    state.window = Math.max(ctx.turn, state.window - 1);
    ctx.publicBeats.push('接收员在剩余窗口上划去一格，有人提交了提前清点的请求。');
    return agree('你的催办生效，窗口提前一格关闭。');
  }
  if (freshClaims[action] || action === 'take_item') {
    return investigation(ctx, who, intent, ['inspect_seal', 'search_cabinet', 'inspect_dossier'].includes(action));
  }
  return clue('你提出了一个可以继续追问的方向。眼前的材料还不足以确定结果。',
    ...v2Scenario.locations[state.locations[who] ?? 'archive'].hints.slice(0, 2));
}

type TurnPlan = {
  role: RoleId;
  text: string | null;
  confirmed: boolean;
  main: V2Intent | null;
  auxiliary: V2Intent | null;
  carried?: V2Intent;
  improvisation: V2Interpretation['entries'][number]['improvisation'];
  overflow: boolean;
  degraded: boolean;
};

function resolveEnding(state: V2State, turn: number) {
  if (turn < state.window) return null;
  const count = (route: Stance) => Object.values(state.stance).filter((stance) => stance === route).length;
  const established = (id: FactId) => factStage(state.facts[id]) === 'established';
  const original = state.evidence['original-dossier'];
  const substitute = state.evidence['cabinet-copy'];
  const paperTrail = !!state.facts.F9 && established('F9') || !!state.facts.F10 && established('F10')
    || Object.entries(state.evidence).some(([id, item]) => id.includes(':copy:') && !item.destroyed && item.facts.some((id) => ['F9', 'F10'].includes(id)));
  if (state.policeQualified) return v2Scenario.endings.registered;
  if (state.policeCalled) return v2Scenario.endings.undetermined;
  if (established('F9') && established('F10') && count('publish') >= 2 && state.submitted === 'original-dossier'
    && original && !original.destroyed && !original.redacted) return v2Scenario.endings.published;
  if (established('F9') && count('redacted') >= 2 && original?.redacted && !original.destroyed) return v2Scenario.endings.redacted;
  if (count('seal') >= 2 && ((original && !original.destroyed && !original.hidden) || (substitute && !substitute.destroyed && !substitute.hidden))) {
    return v2Scenario.endings.sealed;
  }
  if (state.submitted === 'cabinet-copy' && (!original || original.destroyed || original.hidden)) return v2Scenario.endings.substituted;
  if (original?.destroyed && !paperTrail) return v2Scenario.endings.ash;
  return v2Scenario.endings.undetermined;
}

function objectClaim(intent: V2Intent | null) {
  if (!intent) return undefined;
  if (intent.actionId === 'search_cabinet') return 'cabinet-copy';
  if (intent.actionId === 'open_d09' || intent.actionId === 'intercept') return 'original-dossier';
  if (intent.actionId === 'take_item') return 'register-page';
  return undefined;
}

function planTurn(input: EngineInput, interpreted: V2Interpretation, ctx: Context): TurnPlan[] {
  const previous = ctx.previous;
  const plans = input.actions.flatMap((action): TurnPlan[] => {
    const role = asRole(action.roleId);
    if (!role) return [];
    let entry = interpreted.entries.find((entry) => entry.roleId === role);
    // The archive fallback uses the same explicit command vocabulary as the app.
    // Generic v2 matching could mistake a window submission for a player transfer.
    const operation = ctx.archiveV3 && action.text ? archiveOperation(action.text) : null;
    if (operation && entry && action.text) {
      const id = { police: 'call_out', destroy: 'destroy_item', submit: 'submit_handover' }[operation];
      const main = freshIntent(id, action.text);
      if (operation === 'police') main.addressee = 'police';
      else main.itemId = 'original-dossier';
      entry = { ...entry, main, auxiliary: null, improvisation: null, overflow: false };
    }
    const deferred = previous.deferred[role];
    const text = action.text;
    const retry = !!text && /确认.{0,12}(?:上轮|挂起|上一轮|此前)/u.test(text) && !negatedConfirmation.test(text);
    const confirmed = Boolean(text && !negatedConfirmation.test(text)
      && (action.confirmed || (!ctx.archiveV3 && (confirmedText.test(text) || retry))));
    if (text && /取消.{0,12}(?:上轮|挂起|操作)/u.test(text)) delete ctx.state.deferred[role];
    const carried = !ctx.archiveV3 && retry && deferred && input.turnNumber - deferred.turn <= 2 ? deferred.intent : undefined;
    if (carried) delete ctx.state.deferred[role];
    const invalid = text && isMeta.test(text);
    const main = invalid || text === null || (carried && entry?.main?.actionId === 'clarify') ? null : entry?.main ?? null;
    return [{
      role, text, confirmed, main, carried,
      auxiliary: invalid ? null : entry?.auxiliary ?? null,
      improvisation: invalid ? null : entry?.improvisation ?? null,
      overflow: entry?.overflow ?? false,
      degraded: !!text && entry?.source === 'fallback' && interpreted.downgradeReason !== null,
    }];
  });
  // Decide everyone's position from the same frozen turn before applying any effect.
  for (const plan of plans) {
    const primary = plan.carried ?? plan.main;
    const def = primary ? definition(primary.actionId) : undefined;
    const declared = asLocation(primary?.location ?? plan.auxiliary?.location);
    const persistentItem = primary?.actionId === 'inspect_dossier' && checkEvidence(ctx, plan.role, primary.itemId ?? 'original-dossier', false);
    const location = declared ?? (!persistentItem ? def?.location : undefined);
    if (location) ctx.state.locations[plan.role] = location;
  }
  const claims = new Map<string, TurnPlan[]>();
  for (const p of plans) {
    const intent = p.carried ?? p.main;
    const item = objectClaim(intent);
    const canOpen = item !== 'original-dossier' || intent?.actionId !== 'open_d09'
      || knows(previous, p.role, 'F7a') || knows(previous, p.role, 'F7b') || !!checkEvidence(ctx, p.role, 'index-punch');
    if (item && canOpen && intent && (p.confirmed || !irreversibleActions.has(intent.actionId))) {
      claims.set(item, [...(claims.get(item) ?? []), p]);
    }
    if (intent?.actionId === 'destroy_item' && intent.itemId && p.confirmed
      && previous.evidence[intent.itemId]?.holder === p.role) {
      const opposing = plans.find((other) => {
        if (p.role === other.role) return false;
        const counter = other.carried ?? other.main;
        if (!counter || !['submit_handover', 'request', 'intercept', 'confront'].includes(counter.actionId)) return false;
        if (counter.itemId !== intent.itemId && objectClaim(counter) !== intent.itemId) return false;
        return previous.evidence[intent.itemId!].viewers.includes(other.role) ||
          ctx.state.locations[other.role] === ctx.state.locations[p.role];
      });
      if (opposing) {
        ctx.conflicts.add(p.role);
        log(ctx, 'evidence.conflict', intent.itemId, p.role, opposing.role);
        ctx.publicBeats.push(`${roleName(p.role)}与${roleName(opposing.role)}对一份材料的去向有分歧，销毁被当场搁置。`);
      }
    }
  }
  for (const [item, candidates] of claims) {
    if (candidates.length < 2) continue;
    const holder = previous.evidence[item]?.holder;
    if (ctx.archiveV3 && !holder) {
      for (const p of candidates) ctx.contested.add(p.role);
      continue;
    }
    const first = (text: string | null) => /我(?:先|抢先)|抢先/u.test(text ?? '');
    candidates.sort((a, b) => Number(b.role === holder) - Number(a.role === holder)
      || Number(first(b.text)) - Number(first(a.text)) || a.role.localeCompare(b.role));
    for (const loser of candidates.slice(1)) ctx.losers.set(loser.role, candidates[0].role);
    log(ctx, 'evidence.contested', item, candidates[0].role);
    ctx.publicBeats.push(`${candidates.map(({ role }) => roleName(role)).join('、')}同时想处理同一件材料，按现场的保管和动手顺序处理。`);
  }
  return plans.sort((a, b) => Number(ctx.losers.has(a.role)) - Number(ctx.losers.has(b.role)) || a.role.localeCompare(b.role));
}

function applyPlan(ctx: Context, plan: TurnPlan) {
  const { role, text, confirmed, main, auxiliary, carried, improvisation } = plan;
  if (text === null) return agree('这一轮时间内没有收到你的行动，你留在原处，持有物与立场保持原状。');
  if (clearWait.test(text)) return agree('你选择留在原处观察。仍可在下一轮调查或回应同伴。');
  if (isMeta.test(text)) return refuse('请写下自己在档案馆里要做的事。每个角色的立场与回应由玩家本人决定。',
    '告诉同伴你希望他做什么。', '提出自己的联署立场。');
  const results: V2ActionResult[] = [];
  const intents = [carried, main].filter((intent): intent is V2Intent => !!intent && intent !== null);
  const location = ctx.state.locations[role];
  for (const intent of intents) {
    const here = asLocation(intent.location) ?? definition(intent.actionId)?.location;
    if (here && here !== location && intent.actionId !== 'inspect_dossier') {
      results.push(feedback('partial', `你这轮在${v2Scenario.locations[location ?? 'archive'].title}，${actionTitle(intent.actionId)}可留到下一轮。`,
        `我去${v2Scenario.locations[here].title}${actionTitle(intent.actionId)}。`));
      continue;
    }
    if (carried && intent === main && main.actionId === carried.actionId) continue;
    results.push(apply(ctx, role, intent, text, confirmed));
  }
  if (auxiliary && !['move', 'wait', 'improvise'].includes(auxiliary.actionId)
    && (auxiliary.actionId !== 'take_item' || /取走|带走|拿走|收走|收进|取下|拆下|撕下/u.test(text))) {
    const copied = main?.actionId === 'copy_item' && main.itemId && ['share', 'hand'].includes(auxiliary.actionId)
      && /副本|抄件|留存件/u.test(text) && (!auxiliary.itemId || auxiliary.itemId === main.itemId)
      ? `${main.itemId.split(':')[0]}:copy:${role}` : null;
    const subaction = copied ? { ...auxiliary, itemId: copied } : auxiliary;
    const here = asLocation(subaction.location) ?? definition(subaction.actionId)?.location;
    if (!lightActions.has(subaction.actionId) || (here && here !== location && subaction.actionId !== 'prepare_packet')) {
      results.push(feedback('partial', `「${actionTitle(auxiliary.actionId)}」需要另一个地点或一项独立行动。`,
        here ? `我去${v2Scenario.locations[here].title}${actionTitle(auxiliary.actionId)}。` : actionTitle(auxiliary.actionId)));
    } else if (!intents.some((intent) => intent.actionId === subaction.actionId && intent.itemId === subaction.itemId)) {
      results.push(apply(ctx, role, subaction, text, false));
    }
  }
  if (improvisation) {
    const next = v2Scenario.locations[location ?? 'archive'].hints.slice(0, 2);
    if (improvisation.kind === 'out_of_bounds') results.push(refuse('你设想的关键证据无法从这里直接取得。', ...next));
    else {
      log(ctx, 'improvisation.noted', improvisation.kind, role, improvisation.text, [role]);
      if (improvisation.kind === 'decorative') results.push(agree('你加上的这一小段动作被记在了自己的记录里。'));
      else results.push(clue('这个做法能帮你保留观察方向。要形成证据，可以沿着现场已有的记录核验。', ...next));
    }
  }
  if (!results.length) {
    if (/取消.{0,12}(?:上轮|挂起|操作)/u.test(text)) results.push(agree('已取消待确认的操作。'));
    else results.push(clue('你的尝试已记下。现场还缺一个可以核对的对象，挑一处继续追查。', ...v2Scenario.locations[location ?? 'archive'].hints.slice(0, 2)));
  }
  const resolved = results.some(({ kind }) => ['accept', 'partial'].includes(kind));
  const other = results.some(({ kind }) => kind !== 'accept');
  const kind = resolved && other && results.length > 1 ? 'partial' : results[0].kind;
  const next = [...new Set(results.flatMap((result) => result.next ?? []))].slice(0, 4);
  const due = ctx.state.requests.filter((r) => r.to === role && r.status === 'pending' && r.expiresTurn === ctx.turn + 1);
  return {
    kind,
    text: [
      ...results.map((result) => result.text),
      plan.overflow ? '另外的独立意图可留到下一轮。' : '',
      due.length ? `你有 ${due.length} 条协作请求将在下一轮后过期。` : '',
      plan.degraded ? '在线判定暂时不可用，这条行动由本地规则结算。' : '',
    ].filter(Boolean).join('\n\n'),
    ...(next.length ? { next } : {}), ...(plan.degraded ? { degraded: true } : {}),
  };
}

export function settleV2(
  input: EngineInput, mode: StoryResolution['mode'], reason: DowngradeReason | null = null,
  interpreted: V2Interpretation = interpretV2Locally(v2InterpretationInput(input), reason),
): StoryResolution {
  const previous = stateOf(input);
  const ctx: Context = {
    archiveV3: !!input.state.v3, contested: new Set(),
    state: structuredClone(previous), previous, turn: input.turnNumber, publicBeats: [], conflicts: new Set(), losers: new Map(),
  };
  const state = ctx.state;
  const actionResults: NonNullable<StoryResolution['actionResults']> = [];
  const plans = planTurn(input, interpreted, ctx);
  for (const role of roster(state)) {
    if (state.deferred[role] && input.turnNumber - state.deferred[role]!.turn > 2) delete state.deferred[role];
  }
  for (const plan of plans) {
    const result = applyPlan(ctx, plan);
    actionResults.push({ roleId: plan.role, result, missed: plan.text === null });
    const previousLocation = previous.locations[plan.role];
    const movement = plan.carried ?? plan.main;
    if (movement && seen(ctx, plan.role, movement)) {
      const place = state.locations[plan.role] ?? 'archive';
      (state.publicLocations ??= {})[plan.role] = place;
      if (previousLocation !== place) ctx.publicBeats.push(`${roleName(plan.role)}移到了${v2Scenario.locations[place].title}。`);
    }
  }
  for (const request of state.requests) {
    if (request.status === 'pending' && request.expiresTurn <= input.turnNumber) {
      request.status = 'expired';
      log(ctx, 'interaction.expired', request.id, request.from);
      ctx.publicBeats.push('一项未得到答复的协作请求已到期。');
    }
  }
  state.result = Object.fromEntries(actionResults.map(({ roleId, result }) => [roleId, result]));
  const ending = resolveEnding(state, input.turnNumber);
  const reveals = ending ? ending.reveals.flatMap((id) => {
    if (v2Facts[id].protected || !state.facts[id]) return [];
    const restricted = ending.id !== 'published';
    const text = factText(state, id, restricted);
    return text ? [{ id, title: restricted ? publicFactTitle(id) : v2Facts[id].title, text }] : [];
  }) : [];
  if (ending?.id === 'registered') {
    for (const id of (Object.keys(state.facts) as FactId[])) {
      if (factStage(state.facts[id]) !== 'established' || v2Facts[id].protected || reveals.some((reveal) => reveal.id === id)) continue;
      const text = factText(state, id, true);
      if (text) reveals.push({ id, title: publicFactTitle(id), text });
    }
  }
  if (ending?.id === 'published' && !state.evidence['original-dossier']?.redacted) state.disclosedDonor = true;
  if (ending) ctx.publicBeats.push(ending.text);
  if (!ctx.publicBeats.length) ctx.publicBeats.push('绿灯下，档案馆的人继续核对各自手里的记录。窗口仍按原定时间推进。');
  const downgraded = interpreted.downgradeReason ?? reason;
  return {
    state: { ...input.state, v2: state }, scene: v2Scene(input.state),
    publicText: [...new Set(ctx.publicBeats)].join('\n\n'), privateClues: [],
    ending: ending ? { id: ending.id, title: ending.title, description: ending.title, text: ending.text } : null, reveals, actionResults,
    mode: downgraded && interpreted.entries.every((entry) => entry.source === 'fallback') ? 'fallback' : mode,
    usage: interpreted.usage, downgradeReason: downgraded,
  };
}
