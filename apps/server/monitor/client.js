'use strict';
const byId = id => document.getElementById(id);
const stages = {
  plan: '总控规划', retrieve: '检索记忆', adjudicate: '行动裁决', critique: '裁决审查',
  review_rejected: '审查驳回', settle: '规则结算', narrate: '生成旁白', fallback: '本地规则回退',
  director: '剧情导演', quest_rules: '支线规则检查', quest_critique: '支线语义审查',
};
const phases = { WAITING: '等待开局', COLLECTING: '收集行动', RESOLVING: '结算中', ENDED: '对局已结束' };
const status = { proposed: '提议', active: '调查中', completed: '已完成', failed: '已失败', expired: '已过期' };
const routes = { mock: '模拟回合', idle: '本地等待', model: '模型回合', deadline: '超时回退', daily_limit: '每日额度回退' };
const dimensions = {
  fact_consistency: '事实一致性', authority_overreach: '权限越权', fabricated_evidence: '凭空造证',
  timeline: '时间线矛盾', privacy_leak: '隐私泄露', causal_conflict: '因果冲突', world_boundary: '世界边界',
};
const reasons = {
  turn_deadline: '回合超时', resolver_exception: '服务异常', attempt_denied: '调用额度受限',
  provider_timeout: '模型响应超时', provider_rate_limited: '模型服务限流',
  provider_http_error: '模型服务请求失败', provider_unavailable: '模型暂不可用',
  invalid_referee_output: '裁决或审查结果不可用', invalid_narration_output: '旁白输出不可用',
};

let token = '';
let epoch = 0;
let timer;
let snapshot;
const roomSelect = byId('rooms');
const turnSelect = byId('turns');

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function option(value, text) {
  const item = node('option', text);
  item.value = value;
  return item;
}
async function request(path, body) {
  const version = document.querySelector('meta[name="zhixu-client-version"]').content;
  const headers = { 'X-Zhixu-Client-Version': version };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api/v1' + path, {
    method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store', signal: AbortSignal.timeout(6500),
  });
  if (response.status === 204) return {};
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.message || '暂时无法获取对局'), { status: response.status });
  return data;
}
function empty(text) { return node('p', text, 'empty'); }
function reset(message) {
  token = '';
  epoch++;
  clearTimeout(timer);
  snapshot = undefined;
  byId('board').hidden = true;
  byId('login-panel').hidden = false;
  byId('login-error').textContent = message ?? '';
  byId('connection').textContent = '待登录';
  for (const id of ['summary', 'stages', 'quests', 'diagnosis', 'turns', 'rooms']) byId(id).replaceChildren();
}
function render(room) {
  byId('title').textContent = room?.title ?? '对局观测';
  byId('subtitle').textContent = room ? phases[room.phase] + ' · 第 ' + room.turn + ' 回合 · ' + room.scene
    : '暂无已选房间。用同一房主账号开局后，刷新房间列表。';
  const selected = turnSelect.value || 'latest';
  const choices = [option('latest', '自动跟随')];
  for (const turn of room?.turns ?? []) choices.push(option(String(turn.turn), '第 ' + turn.turn + ' 回合'));
  if (Array.from(turnSelect.options).map(x => x.value).join(',') !== choices.map(x => x.value).join(',')) {
    turnSelect.replaceChildren(...choices);
    turnSelect.value = choices.some(x => x.value === selected) ? selected : 'latest';
  }
  const follow = turnSelect.value === 'latest';
  const live = follow ? room?.live : null;
  const run = live ?? (follow ? room?.turns[0] : room?.turns.find(t => String(t.turn) === turnSelect.value));
  const statsLabel = run ? '第 ' + run.turn + ' 回合' : '回合';
  byId('workflow-title').textContent = run ? statsLabel + '工作流' : '回合工作流';
  const values = [
    ['本轮行动', room ? room.submitted + ' / ' + room.seats : '—'],
    [statsLabel + '调用次数', run ? run.requests.referee + run.requests.narration : '—'],
    [statsLabel + '耗时', run ? (run.durationMs / 1000).toFixed(1) + ' 秒' : '—'],
    [statsLabel + ' Token', run?.usage ? (run.usage.inputTokens + run.usage.outputTokens).toLocaleString() : '—'],
  ];
  byId('summary').replaceChildren(...values.map(([title, value]) => {
    const item = node('div', undefined, 'metric');
    item.append(node('span', title), node('strong', String(value)));
    return item;
  }));
  const timeline = (run?.stages ?? []).map((stage, i, all) =>
    node('li', stages[stage] ?? '执行阶段', live && i === all.length - 1 ? 'stage current' : 'stage'));
  if (!timeline.length) timeline.push(node('li', '暂无执行记录', 'empty'));
  byId('stages').replaceChildren(...timeline);

  const quests = (room?.quests ?? []).slice().reverse().map(quest => {
    const item = node('article', undefined, 'quest');
    item.append(node('h3', quest.title),
      node('p', (status[quest.status] ?? '已记录') + ' · ' + quest.participants + ' 人参与', 'muted'),
      node('p', quest.history.map(event => '第 ' + event.turn + ' 回合 ' + (status[event.status] ?? '更新')).join(' → ')));
    return item;
  });
  byId('quests').replaceChildren(...(quests.length ? quests : [empty('本局暂无公开支线')]));

  const diagnosis = [];
  if (live) diagnosis.push(empty('当前回合结算后显示审查摘要。'));
  else if (run) {
    diagnosis.push(node('p', '第 ' + run.turn + ' 回合 · ' + (routes[run.route] ?? '规则结算') +
      ' · 修订 ' + run.revisions + ' 次 · 重新规划 ' + run.replans + ' 次'));
    if (run.results?.applied !== null && run.results?.applied !== undefined) {
      diagnosis.push(node('p', '已处理 ' + run.results.applied + ' 项 · 拦截或待确认 ' + run.results.blocked + ' 项', 'muted'));
    }
    if (run.rejected.length) diagnosis.push(node('p', '驳回类别　' +
      run.rejected.map(group => group.map(item => dimensions[item]).filter(Boolean).join('、')).filter(Boolean).join(' / '), 'muted'));
    if (run.downgradeReason) diagnosis.push(node('p', '降级原因　' + (reasons[run.downgradeReason] ?? '执行异常'), 'muted'));
  } else diagnosis.push(empty('暂无审查记录'));
  byId('diagnosis').replaceChildren(...diagnosis);
}

async function poll(serial) {
  if (!token || serial !== epoch) return;
  const room = roomSelect.value;
  try {
    const value = room ? await request('/monitor/rooms/' + encodeURIComponent(room)) : undefined;
    if (serial !== epoch) return;
    snapshot = value;
    render(snapshot);
    byId('board-error').textContent = '';
    byId('connection').textContent = room ? '已同步' : '等待选房';
  } catch (error) {
    if (serial !== epoch) return;
    if (error.status === 401) {
      reset('登录已失效，请重新登录。');
      return;
    }
    if (error.status === 404) {
      snapshot = undefined;
      render(undefined);
      byId('board-error').textContent = '房间已不可访问，请刷新房间列表。';
      byId('connection').textContent = '访问失效';
      return;
    }
    byId('connection').textContent = '正在重连';
    byId('board-error').textContent = '同步暂时失败，正在重试。';
  }
  if (serial === epoch) timer = setTimeout(() => void poll(serial), 1150);
}
async function loadRooms() {
  const requestEpoch = ++epoch;
  clearTimeout(timer);
  const previous = roomSelect.value;
  try {
    const data = await request('/monitor/rooms');
    if (requestEpoch !== epoch) return;
    roomSelect.replaceChildren(...data.rooms.map(room => option(room.id, room.title + ' · ' + room.code)));
    if (data.rooms.some(room => room.id === previous)) roomSelect.value = previous;
  } catch (error) {
    if (requestEpoch !== epoch) return;
    if (error.status === 401) { reset('登录已失效，请重新登录。'); return; }
    byId('board-error').textContent = '未能刷新房间列表。';
    if (!roomSelect.value) return;
  }
  void poll(requestEpoch);
}
byId('login').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = new FormData(form);
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const result = await request('/auth/login', {
      username: String(fields.get('username')).trim(), password: String(fields.get('password')),
    });
    token = result.token;
    form.reset();
    byId('login-panel').hidden = true;
    byId('board').hidden = false;
    await loadRooms();
  } catch (error) {
    byId('login-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
byId('logout').addEventListener('click', () => {
  void request('/auth/logout', {}).catch(() => undefined);
  reset();
});
byId('refresh-rooms').addEventListener('click', () => void loadRooms());
roomSelect.addEventListener('change', () => {
  clearTimeout(timer);
  snapshot = undefined;
  turnSelect.value = 'latest';
  render(undefined);
  void poll(++epoch);
});
turnSelect.addEventListener('change', () => render(snapshot));
