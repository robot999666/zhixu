import { record } from './story/experiment.js';
import type { MonitorTurn } from './monitor.js';
import { emptyWorld, settledState, worldView } from './story/world.js';
import { sideInput, joinQuestCommands, questEpilogue, questReceipts } from './story/side-quests.js';
import { modelAttemptLimit } from './story/turn-budget.js';
import {chapter,chapterView,editions,isEdition,parts,personName,scene as chapterScene,suggestions,truth as chapterTruth} from './story/editions.js';
import {epilogue as chapterEpilogue} from './story/chapter-rules.js';
import { randomInt, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import type {
  ActArchive, ActionFeedback, Capacity, Clue, Outcome, Recap, RoomComment, RoomRevision, RoomSnapshot, RoomSummary,
  SharedAction, TruthView, TurnView, V2ActionResult,
} from '@night/shared';
import type { PlayerIdentity } from './auth.js';
import { getScene, initialStoryState, scenario, type EngineInput, type StoryResolution, type StoryState } from './story/index.js';
import { v2Facts, v2Scenario } from './story/v2-content.js';
import { asRole, epilogue, initialV2, projectV2, roleName, type HandlerMode } from './story/v2-state.js';
import { v2Scene } from './story/v2-rules.js';
import { epilogueV3, initialV3, projectV3, v3MaxActs } from './story/v3-state.js';
import { v3Scene } from './story/v3-rules.js';
import {
  v3ActTitles, v3ClockLabels, v3DecisionLabels, v3FactTitles, v3Intro, v3LocationCopy, v3RoleBrief, v3Scenario,
} from './story/v3-content.js';

type Phase = RoomSummary['phase'];
type AttemptPhase = 'referee' | 'narration';

interface RoomRow {
  id: string;
  code: string;
  capacity: Capacity;
  host_id: string;
  scenario_id: string;
  scenario_title: string;
  scenario_version: number;
  default_subtitle: string;
  script_selected_at: number | null;
  phase: Phase;
  revision: number;
  turn: number;
  deadline: number | null;
  resolve_by: number | null;
  story_state: string;
  outcome: string | null;
  reveals: string | null;
  updated_at: number;
  player_count: number;
}

interface MemberRow {
  user_id: string; name: string; role_id: string | null;
  title_suffix: string | null; hidden_at: number | null;
}
interface ActionRow { user_id: string; text: string | null; request_id: string | null; turn: number; confirmed: number }
interface ClueRow extends Clue { turn: number }
interface TurnRow {
  turn: number;
  scene: string;
  text: string;
  own_action: string | null;
  feedback_kind: ActionFeedback['kind'] | null;
  feedback_text: string | null;
  result_json: string | null;
  state_json: string | null;
}
interface CommentRow {
  id: number;
  turn: number;
  user_id: string;
  user_name: string;
  role_id: string | null;
  kind: RoomComment['kind'];
  text: string;
  quick_id: RoomComment['quickId'] | null;
  sticker_id: RoomComment['stickerId'] | null;
  target_user_id: string | null;
  target_name: string | null;
  created_at: number;
}

export type CommentInput =
  | { kind: 'text'; text: string; requestId: string }
  | { kind: 'quick'; quickId: NonNullable<RoomComment['quickId']>; requestId: string }
  | { kind: 'sticker'; stickerId: NonNullable<RoomComment['stickerId']>; requestId: string }
  | { kind: 'nudge'; targetId: string; requestId: string };

export interface PendingTurn { roomId: string; turn: number; deadlineAt: number }

export class GameError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

const notFound = () => new GameError(404, 'ROOM_NOT_FOUND', '找不到该房间。');
const conflict = (code: string, message: string) => new GameError(409, code, message);
const roomColumns = `r.*, (SELECT count(*) FROM members WHERE room_id = r.id AND hidden_at IS NULL) AS player_count`;
const migrations = [
  '001-initial.sql', '002-action-feedback.sql', '003-v2-action-results.sql', '004-room-comments.sql',
  '005-v1-records.sql', '006-turn-budget.sql',
];
const rolls = () => String(randomInt(10000)).padStart(4,'0');
const subtitleFirst = '墨夜笺灯微纸旧雨尘灯影';
const subtitleSecond = '澜笺灯序烬语雾迹卷案';
const subtitlePairs = new Set([
  '墨夜', '墨笺', '墨灯', '墨序', '夜笺', '夜灯', '夜序', '灯影', '灯语', '灯迹',
  '微澜', '微灯', '微语', '纸灯', '纸迹', '旧案', '旧笺', '雨灯', '雨迹', '尘笺',
]);
function randomSubtitle() {
  for (let attempt = 0; attempt < 64; attempt++) {
    const value = subtitleFirst[randomInt(subtitleFirst.length)] + subtitleSecond[randomInt(subtitleSecond.length)];
    if (subtitlePairs.has(value)) return value;
  }
  return '微澜';
}
const fromJson = <T>(value: string): T => JSON.parse(value) as T;
const storyState = (room: RoomRow) => fromJson<StoryState>(room.story_state);
const quickText: Record<NonNullable<RoomComment['quickId']>, string> = {
  agree: '我同意。',
  wait: '等一下，我还在想。',
  hold: '先别动，等我来看。',
  here: '我在这边。',
  noticed: '我有发现。',
  submit: '快提交，时间要到了。',
  ready: '我已经好了。',
  thanks: '辛苦了。',
  question: '这里是不是不太对？',
  disagree: '我不同意。',
};
const stickerText: Record<NonNullable<RoomComment['stickerId']>, string> = {
  received: '收到',
  waiting: '再等等',
  clue: '发现线索',
  hurry: '来不及了',
  confused: '有点不对',
  agree: '同意',
  refuse: '先不要',
  tired: '喘口气',
  look: '看这边',
  quiet: '先别声张',
  warning: '小心',
  done: '好了',
};

export class GameStore {
  private readonly db: Database.Database;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path, { timeout: 1000 });
    try {
      this.db.pragma('foreign_keys = ON');
      this.db.transaction(() => {
        const version = this.db.pragma('user_version', { simple: true });
        // The standalone Phase 7 preview numbered only the optional monitor table as v7.
        const preview = version === 7 && this.db.prepare(
          "SELECT 1 FROM sqlite_schema WHERE type='table' AND name='turn_monitor'").get();
        if (!preview && (typeof version !== 'number' || version < 0 || version > migrations.length)) {
          throw new Error(`Unsupported database schema version: ${String(version)}`);
        }
        for (const name of migrations.slice(Number(version))) {
          const sql = readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8');
          this.db.exec(sql);
        }
        this.db.exec(readFileSync(new URL('../migrations/optional-tables.sql', import.meta.url), 'utf8'));
        if (preview) this.db.pragma('user_version = 6');
      }).immediate();
      if (this.db.prepare(`SELECT 1 FROM rooms WHERE phase != 'ENDED' AND NOT ((scenario_id = ? AND scenario_version IN (?, ?, ?)) OR (scenario_id IN ('line-two','reunion') AND scenario_version=3))`)
        .get(scenario.id, scenario.version, v2Scenario.version, 3)) {
        throw new Error('The database contains an active room with an unsupported story version');
      }
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  close() { this.db.close(); }
  health() { return this.db.prepare('SELECT 1').pluck().get() === 1; }

  saveSession(digest: string, userId: string, expiresAt: number, now: number) {
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
      this.db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
        .run(digest, userId, expiresAt);
    }).immediate();
  }

  getSessionUser(digest: string, now: number) {
    return this.db.prepare('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?')
      .pluck().get(digest, now) as string | undefined;
  }

  deleteSession(digest: string) { this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(digest); }

  private room(id: string) {
    return this.db.prepare(`SELECT ${roomColumns} FROM rooms r WHERE id = ?`).get(id) as RoomRow | undefined;
  }

  private member(roomId: string, userId: string) {
    return this.db.prepare(`SELECT user_id, name, role_id, title_suffix, hidden_at
      FROM members WHERE room_id = ? AND user_id = ?`)
      .get(roomId, userId) as MemberRow | undefined;
  }

  isMember(roomId: string, userId: string) {
    const member = this.member(roomId, userId);
    return Boolean(member && member.hidden_at === null);
  }

  private roomForMember(roomId: string, userId: string): RoomRow {
    const room = this.room(roomId);
    if (!room || !this.isMember(roomId, userId)) throw notFound();
    return room;
  }

  private members(roomId: string) {
    return this.db.prepare(`SELECT user_id, name, role_id, title_suffix, hidden_at
      FROM members WHERE room_id = ? AND hidden_at IS NULL ORDER BY rowid`)
      .all(roomId) as MemberRow[];
  }

  private allMembers(roomId: string) {
    return this.db.prepare(`SELECT user_id, name, role_id, title_suffix, hidden_at
      FROM members WHERE room_id = ? ORDER BY rowid`).all(roomId) as MemberRow[];
  }

  private summary(room: RoomRow, viewerId: string): RoomSummary {
    const member = this.member(room.id, viewerId);
    const suffix = member?.title_suffix ?? room.default_subtitle;
    return {
      id: room.id, code: room.code, capacity: room.capacity, phase: room.phase,
      scenarioTitle: room.scenario_title, playerCount: room.player_count, updatedAt: room.updated_at,
      scriptId: room.scenario_id, scriptTitle: room.scenario_title,
      displayTitle: `${room.scenario_title} · ${suffix}`, titleSuffix: member?.title_suffix ?? null,
      scriptSelected: room.script_selected_at !== null,
      canExport: room.phase === 'ENDED', canDelete: room.phase === 'ENDED',
    };
  }

  monitorRooms(userId: string) {
    const rooms = this.db.prepare(`SELECT ${roomColumns} FROM rooms r JOIN members m ON m.room_id = r.id
      WHERE m.user_id = ? AND r.host_id = m.user_id AND m.hidden_at IS NULL
      ORDER BY (r.phase = 'ENDED'), r.updated_at DESC LIMIT 30`).all(userId) as RoomRow[];
    return rooms.map(room => ({ id: room.id, code: room.code, title: room.scenario_title, phase: room.phase }));
  }

  roomMonitor(roomId: string, viewerId: string) {
    const room = this.roomForMember(roomId, viewerId);
    if (room.host_id !== viewerId) throw notFound();
    const state = storyState(room);
    const submitted = this.db.prepare('SELECT COUNT(*) FROM actions WHERE room_id = ? AND turn = ? AND text IS NOT NULL')
      .pluck().get(roomId, room.turn) as number;
    const turns = (this.db.prepare('SELECT summary FROM turn_monitor WHERE room_id = ? ORDER BY turn DESC LIMIT 20')
      .pluck().all(roomId) as string[]).map(json => fromJson<MonitorTurn>(json));
    const quests = (state.dynamic?.events ?? []).filter(event => event.audience === 'public' &&
      event.status !== 'proposed' && event.status !== 'rejected').map(event => ({
        id: event.id, title: event.title, status: event.status, turn: event.turn,
        participants: event.participants?.length ?? 0,
        history: event.history.map(entry => ({ turn: entry.turn, status: entry.status })),
      }));
    const scene = state.chapter ? chapterScene(state.chapter) : state.v3 ? v3Scene(state) : state.v2 ? v2Scene(state) : getScene(state);
    return { title: room.scenario_title, phase: room.phase, turn: room.turn, scene: scene.title,
      submitted, seats: room.player_count, turns, quests };
  }

  listRooms(userId: string): RoomSummary[] {
    const rooms = this.db.prepare(`SELECT ${roomColumns} FROM rooms r JOIN members m ON m.room_id = r.id
      WHERE m.user_id = ? AND m.hidden_at IS NULL
      ORDER BY (r.phase = 'ENDED'), r.updated_at DESC, r.id`).all(userId) as RoomRow[];
    return rooms.map((room) => this.summary(room, userId));
  }

  private requireNoActiveRoom(userId: string) {
    if (this.db.prepare(`SELECT 1 FROM rooms JOIN members ON members.room_id = rooms.id
      WHERE members.user_id = ? AND members.hidden_at IS NULL AND rooms.phase != 'ENDED'`).get(userId)) {
      throw conflict('ACTIVE_ROOM', '你已有一个进行中的房间。');
    }
  }

  private insertMember(roomId: string, user: PlayerIdentity) {
    this.db.prepare('INSERT INTO members (room_id, user_id, name) VALUES (?, ?, ?)').run(roomId, user.id, user.name);
  }

  private bump(roomId: string, now: number) {
    this.db.prepare('UPDATE rooms SET revision = revision + 1, updated_at = ? WHERE id = ?').run(now, roomId);
  }

  revision(roomId: string): RoomRevision | null {
    const revision = this.db.prepare('SELECT revision FROM rooms WHERE id = ?').pluck().get(roomId);
    return typeof revision === 'number' ? { roomId, revision } : null;
  }

  createRoom(user: PlayerIdentity, capacity: Capacity, now: number, version?: 2 | 3, mode: HandlerMode = 'preset') {
    return this.db.transaction(() => {
      if (mode === 'variable' && capacity < 3) throw new GameError(400, 'MODE_UNAVAILABLE', '变动经手人模式适用于三至四人。');
      this.requireNoActiveRoom(user.id);
      const id = randomUUID();
      const insert = this.db.prepare(`INSERT INTO rooms
        (id, code, host_id, capacity, scenario_id, scenario_version, scenario_title, default_subtitle,
          phase, story_state, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'WAITING', ?, ?) ON CONFLICT DO NOTHING`);
      const story = version === 3 ? v3Scenario
        : version === 2 ? v2Scenario : scenario;
      const state = JSON.stringify({
        ...initialStoryState(),
        ...(version === 2 ? { v2: initialV2(mode) } : {}),
        ...(version === 3 ? { v3: initialV3() } : {}),
      });
      for (let tries = 0; tries < 16; tries++) {
        if (insert.run(
          id, rolls(), user.id, capacity, story.id, story.version, story.title, randomSubtitle(), state, now,
        ).changes) {
          this.insertMember(id, user);
          return id;
        }
      }
      throw new Error('Unable to allocate a room code');
    }).immediate();
  }

  isNewRoom(id:string){return isEdition(this.room(id)?.scenario_id??'');}

  join(code: string, user: PlayerIdentity, now: number) {
    return this.db.transaction(() => {
      const room = this.db.prepare(`SELECT ${roomColumns} FROM rooms r WHERE code = ? AND phase != 'ENDED'`).get(code) as RoomRow | undefined;
      if (!room) throw notFound();
      if (this.isMember(room.id, user.id)) return { roomId: room.id, changed: false };
      if (room.phase !== 'WAITING' || room.player_count >= room.capacity) {
        throw conflict('ROOM_UNAVAILABLE', '房间已满或对局已开始。');
      }
      this.requireNoActiveRoom(user.id);
      this.insertMember(room.id, user);
      this.bump(room.id, now);
      return { roomId: room.id, changed: true };
    }).immediate();
  }

  selectRole(roomId: string, userId: string, roleId: string, now: number) {
    return this.db.transaction(() => {
      const room = this.roomForMember(roomId, userId);
      if (room.phase !== 'WAITING') throw conflict('ROLE_LOCKED', '开局后不能更换角色。');
      if (room.script_selected_at === null) throw conflict('SCRIPT_REQUIRED', '请先确认本局剧本。');
      const roles = isEdition(room.scenario_id)?parts(room.scenario_id,room.capacity):room.scenario_version >= 2 ? Object.values(v2Scenario.roles) : scenario.roles;
      if (!roles.some((role) => role.id === roleId)) throw new GameError(400, 'ROLE_INVALID', '该角色不存在。');
      const holder = this.members(roomId).find((member) => member.role_id === roleId);
      if (holder?.user_id === userId) return false;
      if (holder) throw conflict('ROLE_TAKEN', '该角色已被其他玩家选择。');
      this.db.prepare('UPDATE members SET role_id = ? WHERE room_id = ? AND user_id = ?').run(roleId, roomId, userId);
      this.bump(roomId, now);
      return true;
    }).immediate();
  }

  selectScript(roomId: string, userId: string, scriptId: string, now: number) {
    return this.db.transaction(() => {
      const room = this.roomForMember(roomId, userId);
      if (room.host_id !== userId) throw new GameError(403, 'HOST_ONLY', '只有房主可以确认剧本。');
      if (room.phase !== 'WAITING') throw conflict('SCRIPT_LOCKED', '开局后不能更换剧本。');
      if (!isEdition(scriptId) && scriptId !== v3Scenario.id) throw new GameError(400, 'SCRIPT_INVALID', '该剧本暂不可用。');
      if (room.script_selected_at !== null && room.scenario_id === scriptId) return false;
      this.db.prepare(`UPDATE rooms SET scenario_id = ?, scenario_version = ?, scenario_title = ?,
        script_selected_at = ?, story_state = ? WHERE id = ?`)
        .run(scriptId, 3, isEdition(scriptId)?editions[scriptId].title:v3Scenario.title, now,
          JSON.stringify({...initialStoryState(),...(isEdition(scriptId)?{chapter:chapter(scriptId,room.capacity)}:{v3:initialV3()})}),roomId);
      this.db.prepare('UPDATE members SET role_id = NULL WHERE room_id = ?').run(roomId);
      this.bump(roomId, now);
      return true;
    }).immediate();
  }

  setTitle(roomId: string, userId: string, suffix: string | null, now: number) {
    return this.db.transaction(() => {
      this.roomForMember(roomId, userId);
      const value = suffix?.normalize('NFKC').trim() || null;
      if (value && (Array.from(value).length > 24 || /[\r\n]/u.test(value))) {
        throw new GameError(400, 'TITLE_INVALID', '个人对局名需为 1–24 个字符。');
      }
      this.db.prepare('UPDATE members SET title_suffix = ? WHERE room_id = ? AND user_id = ?')
        .run(value, roomId, userId);
      this.bump(roomId, now);
      return value;
    }).immediate();
  }

  deleteRecord(roomId: string, userId: string, now: number) {
    return this.db.transaction(() => {
      const room = this.roomForMember(roomId, userId);
      if (room.phase !== 'ENDED') throw conflict('RECORD_ACTIVE', '进行中的对局不能删除记录。');
      const result = this.db.prepare('UPDATE members SET hidden_at = ? WHERE room_id = ? AND user_id = ? AND hidden_at IS NULL')
        .run(now, roomId, userId);
      if (!result.changes) return false;
      const remaining = this.db.prepare('SELECT count(*) FROM members WHERE room_id = ? AND hidden_at IS NULL')
        .pluck().get(roomId) as number;
      if (remaining === 0) this.db.prepare('DELETE FROM rooms WHERE id = ?').run(roomId);
      else this.bump(roomId, now);
      return true;
    }).immediate();
  }

  start(roomId: string, userId: string, now: number, turnMs: number) {
    return this.db.transaction(() => {
      const room = this.roomForMember(roomId, userId);
      if (room.host_id !== userId) throw new GameError(403, 'HOST_ONLY', '只有房主可以开始对局。');
      if (room.phase !== 'WAITING') return false;
      if (room.script_selected_at === null) throw conflict('SCRIPT_REQUIRED', '请先确认本局剧本。');
      const players = this.members(roomId);
      if (players.length !== room.capacity || players.some((player) => !player.role_id)) {
        throw conflict('PLAYERS_NOT_READY', '请等所有席位加入并选好角色。');
      }
      const state = storyState(room);
      if (state.v2) {
        const roles = players.flatMap(({ role_id }) => asRole(role_id) ?? []);
        const handler = state.v2.mode === 'variable' ? roles[randomInt(roles.length)] : 'technician';
        state.v2 = initialV2(state.v2.mode, roles, handler);
      }
      if (state.v3) {
        const roles = players.flatMap(({ role_id }) => asRole(role_id) ?? []);
        state.v3 = initialV3(roles);
      }
      if (state.chapter || state.v3) state.dynamic = emptyWorld();
      this.db.prepare(`UPDATE rooms SET phase = 'COLLECTING', turn = 1, deadline = ?, story_state = ? WHERE id = ?`)
        .run(now + (state.chapter ? Math.min(turnMs,180000) : turnMs), JSON.stringify(state), roomId);
      this.bump(roomId, now);
      return true;
    }).immediate();
  }

  leave(roomId: string, userId: string, now: number) {
    return this.db.transaction(() => {
      const room = this.roomForMember(roomId, userId);
      if (room.phase !== 'WAITING') throw conflict('GAME_STARTED', '开局后席位将保留到对局结束。');
      this.db.prepare('DELETE FROM members WHERE room_id = ? AND user_id = ?').run(roomId, userId);
      if (room.player_count === 1) {
        this.db.prepare('DELETE FROM rooms WHERE id = ?').run(roomId);
        return;
      }
      if (room.host_id === userId) {
        const [nextHost] = this.members(roomId);
        this.db.prepare('UPDATE rooms SET host_id = ? WHERE id = ?').run(nextHost.user_id, roomId);
      }
      this.bump(roomId, now);
    }).immediate();
  }

  private lock(room: RoomRow, now: number, resolveMs: number) {
    this.db.prepare(`INSERT OR IGNORE INTO actions (room_id, turn, user_id)
      SELECT room_id, ?, user_id FROM members WHERE room_id = ?`).run(room.turn, room.id);
    this.db.prepare(`UPDATE rooms SET phase = 'RESOLVING', deadline = NULL, resolve_by = ?,
      referee_attempts = 0, narration_attempts = 0 WHERE id = ?`).run(now + resolveMs, room.id);
    this.bump(room.id, now);
  }

  submit(roomId: string, userId: string, turn: number, requestId: string, text: string, now: number, resolveMs: number, confirmed = false, quest?: string) {
    return this.db.transaction(() => {
      const room = this.roomForMember(roomId, userId);
      const previous = this.db.prepare('SELECT * FROM actions WHERE room_id = ? AND user_id = ? AND request_id = ?')
        .get(roomId, userId, requestId) as ActionRow | undefined;
      if (previous) {
        const saved = this.db.prepare('SELECT command FROM quest_actions WHERE room_id=? AND turn=? AND user_id=?')
          .pluck().get(roomId, turn, userId);
        if (saved === quest && previous.turn === turn && previous.text === text && Boolean(previous.confirmed) === confirmed) return false;
        throw conflict('REQUEST_CONFLICT', '这次请求已用于另一份行动。');
      }
      if (room.phase !== 'COLLECTING' || room.turn !== turn || room.deadline === null || now >= room.deadline) {
        throw conflict('TURN_CLOSED', '该回合已截止，请刷新房间。');
      }
      const result = this.db.prepare(`INSERT OR IGNORE INTO actions (room_id, turn, user_id, request_id, text, confirmed)
        VALUES (?, ?, ?, ?, ?, ?)`).run(roomId, turn, userId, requestId, text, Number(confirmed));
      if (!result.changes) throw conflict('ACTION_SUBMITTED', '这一回合的行动已经提交。');
      if (quest) {
        if (!storyState(room).v3 && !storyState(room).chapter) throw conflict('QUEST_INVALID', '当前剧本没有可参与的调查。');
        this.db.prepare('INSERT INTO quest_actions (room_id, turn, user_id, command) VALUES (?, ?, ?, ?)')
          .run(roomId, turn, userId, quest);
      }
      const submitted = this.db.prepare('SELECT count(*) FROM actions WHERE room_id = ? AND turn = ?')
        .pluck().get(roomId, turn);
      if (submitted === room.player_count) this.lock(room, now, resolveMs);
      else this.bump(roomId, now);
      return true;
    }).immediate();
  }

  addComment(roomId: string, userId: string, input: CommentInput, now: number): RoomComment {
    return this.db.transaction(() => {
      const room = this.roomForMember(roomId, userId);
      if (room.phase === 'ENDED') throw conflict('ROOM_ENDED', '对局结束后评论区只可查看。');
      const member = this.member(roomId, userId);
      if (!member) throw notFound();
      let text = '';
      let targetUserId: string | null = null;
      if (input.kind === 'text') text = input.text.trim();
      else if (input.kind === 'quick') text = quickText[input.quickId];
      else if (input.kind === 'sticker') text = stickerText[input.stickerId];
      else {
        targetUserId = input.targetId;
        if (targetUserId === userId) throw conflict('INVALID_NUDGE', '不能催促自己。');
        const target = this.member(roomId, targetUserId);
        if (!target) throw conflict('INVALID_NUDGE', '这名玩家不在房间里。');
        const submitted = this.db.prepare('SELECT text FROM actions WHERE room_id = ? AND turn = ? AND user_id = ?')
          .pluck().get(roomId, room.turn, targetUserId);
        if (typeof submitted === 'string') throw conflict('ALREADY_SUBMITTED', '对方已经提交了行动。');
        if (room.phase !== 'COLLECTING') throw conflict('NUDGE_CLOSED', '本轮已经停止收集行动。');
        const repeated = this.db.prepare(`SELECT 1 FROM room_comments WHERE room_id = ? AND turn = ?
          AND user_id = ? AND kind = 'nudge' AND target_user_id = ?`).get(roomId, room.turn, userId, targetUserId);
        if (repeated) throw conflict('NUDGE_ALREADY_SENT', '这一轮已经催过对方了。');
        text = `提醒 ${target.name} 写下本轮行动。`;
      }
      const existing = this.db.prepare(`SELECT id FROM room_comments
        WHERE room_id = ? AND user_id = ? AND request_id = ?`).pluck().get(roomId, userId, input.requestId) as number | undefined;
      if (existing) {
        const row = this.commentById(roomId, existing);
        if (!row) throw new Error('Stored comment disappeared');
        return row;
      }
      const result = this.db.prepare(`INSERT INTO room_comments
        (room_id, turn, user_id, kind, text, quick_id, sticker_id, target_user_id, request_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        roomId, room.turn, userId, input.kind, text,
        input.kind === 'quick' ? input.quickId : null,
        input.kind === 'sticker' ? input.stickerId : null,
        targetUserId, input.requestId, now,
      );
      this.bump(roomId, now);
      const row = this.commentById(roomId, Number(result.lastInsertRowid));
      if (!row) throw new Error('Unable to read stored comment');
      return row;
    }).immediate();
  }

  comments(roomId: string, userId: string): RoomComment[] {
    this.roomForMember(roomId, userId);
    const rows = this.db.prepare(`SELECT c.id, c.turn, c.user_id, m.name AS user_name, m.role_id,
      c.kind, c.text, c.quick_id, c.sticker_id, c.target_user_id, target.name AS target_name, c.created_at
      FROM room_comments c
      LEFT JOIN members m ON m.room_id = c.room_id AND m.user_id = c.user_id
      LEFT JOIN members target ON target.room_id = c.room_id AND target.user_id = c.target_user_id
      WHERE c.room_id = ? ORDER BY c.id DESC LIMIT 120`).all(roomId) as CommentRow[];
    return rows.reverse().map((row) => ({
      id: row.id,
      turn: row.turn,
      userId: row.user_id,
      userName: row.user_name,
      roleName: asRole(row.role_id) ? roleName(asRole(row.role_id)!) : personName(row.role_id)??null,
      kind: row.kind,
      text: row.text,
      ...(row.quick_id ? { quickId: row.quick_id } : {}),
      ...(row.sticker_id ? { stickerId: row.sticker_id } : {}),
      targetId: row.target_user_id,
      targetName: row.target_name,
      createdAt: row.created_at,
    }));
  }

  private commentById(roomId: string, id: number): RoomComment | undefined {
    const row = this.db.prepare(`SELECT c.id, c.turn, c.user_id, m.name AS user_name, m.role_id,
      c.kind, c.text, c.quick_id, c.sticker_id, c.target_user_id, target.name AS target_name, c.created_at
      FROM room_comments c
      LEFT JOIN members m ON m.room_id = c.room_id AND m.user_id = c.user_id
      LEFT JOIN members target ON target.room_id = c.room_id AND target.user_id = c.target_user_id
      WHERE c.room_id = ? AND c.id = ?`).get(roomId, id) as CommentRow | undefined;
    if (!row) return undefined;
    return {
      id: row.id, turn: row.turn, userId: row.user_id, userName: row.user_name,
      roleName: asRole(row.role_id) ? roleName(asRole(row.role_id)!) : personName(row.role_id)??null,
      kind: row.kind, text: row.text,
      ...(row.quick_id ? { quickId: row.quick_id } : {}),
      ...(row.sticker_id ? { stickerId: row.sticker_id } : {}),
      targetId: row.target_user_id, targetName: row.target_name, createdAt: row.created_at,
    };
  }

  expireCollecting(now: number, resolveMs: number): string[] {
    return this.db.transaction(() => {
      const due = this.db.prepare(`SELECT ${roomColumns} FROM rooms r
        WHERE phase = 'COLLECTING' AND deadline <= ?`).all(now) as RoomRow[];
      for (const room of due) this.lock(room, now, resolveMs);
      return due.map((room) => room.id);
    }).immediate();
  }

  pending(): PendingTurn[] {
    return this.db.prepare(`SELECT id AS roomId, turn, resolve_by AS deadlineAt FROM rooms
      WHERE phase = 'RESOLVING' ORDER BY resolve_by, id`).all() as PendingTurn[];
  }

  engineInput(pending: PendingTurn): EngineInput | null {
    const room = this.room(pending.roomId);
    if (!room || room.phase !== 'RESOLVING' || room.turn !== pending.turn) return null;
    const rows = this.db.prepare(`SELECT m.role_id AS roleId, a.text, a.confirmed, q.command AS quest
      FROM actions a LEFT JOIN quest_actions q USING(room_id, turn, user_id) JOIN members m ON m.room_id = a.room_id AND m.user_id = a.user_id
      WHERE a.room_id = ? AND a.turn = ? ORDER BY m.rowid`).all(room.id, room.turn) as { roleId: string; text: string | null; confirmed: number; quest: string | null }[];
    const actions = rows.map(({ roleId, text, confirmed, quest }) => ({ roleId, text, ...(quest ? { quest } : {}), ...(confirmed ? { confirmed: true } : {}) }));
    const recent = this.db.prepare('SELECT text FROM turns WHERE room_id = ? ORDER BY turn DESC LIMIT 6')
      .pluck().all(room.id) as string[];
    const history = recent.reverse();
    const attempts = this.db.prepare(`SELECT m.role_id role, a.turn, a.text, a.feedback_text feedback, q.command quest
      FROM actions a JOIN members m USING(room_id,user_id) LEFT JOIN quest_actions q USING(room_id,turn,user_id)
      WHERE a.room_id=? AND a.turn < ? AND a.text IS NOT NULL ORDER BY a.turn DESC LIMIT 48`)
      .all(room.id, room.turn) as EngineInput['attempts'];
    return { state: storyState(room), turnNumber: room.turn, actions, attempts,
      recentPublicSummaries: history.slice(-2), memoryPublicSummaries: history, deadlineAt: pending.deadlineAt };
  }

  reserveTurn(pending: PendingTurn, now: number) {
    const day = new Date(now + 8 * 3600000).toISOString().slice(0,10);
    return this.db.transaction(() => {
      if (this.db.prepare('SELECT 1 FROM model_turns WHERE room_id=? AND turn=?').get(pending.roomId,pending.turn)) return true;
      const players = this.members(pending.roomId);
      const used = this.db.prepare('SELECT COUNT(*) FROM model_turns WHERE day=? AND user_id=?').pluck();
      if (Number(used.get(day,'*'))>=600 || players.some(m=>Number(used.get(day,m.user_id))>=100)) return false;
      const add = this.db.prepare('INSERT INTO model_turns VALUES (?,?,?,?)');
      for (const user of ['*',...players.map(m=>m.user_id)]) add.run(day,pending.roomId,pending.turn,user);
      return true;
    }).immediate();
  }

  countAttempt(pending: PendingTurn, phase: AttemptPhase, now: number, reviewed = false) {
    const column = phase === 'referee' ? 'referee_attempts' : 'narration_attempts';
    const limit = modelAttemptLimit(reviewed, phase);
    return this.db.prepare(`UPDATE rooms SET ${column} = ${column} + 1
      WHERE id = ? AND turn = ? AND phase = 'RESOLVING' AND resolve_by > ? AND ${column} < ?`)
      .run(pending.roomId, pending.turn, now, limit).changes > 0;
  }

  settle(pending: PendingTurn, resolution: StoryResolution, now: number, turnMs: number, monitor?: MonitorTurn) {
    return this.db.transaction(() => {
      const room = this.room(pending.roomId);
      if (!room || room.phase !== 'RESOLVING' || room.turn !== pending.turn) return false;
      const state = storyState(room);
      const scene = state.chapter ? chapterScene(state.chapter) : state.v3 ? v3Scene(state) : state.v2 ? v2Scene(state) : getScene(state);
      const input = state.v3 || state.chapter ? this.engineInput(pending) : null;
      const roles = this.members(room.id).flatMap(m => m.role_id ? [m.role_id] : []);
      if (input) input.actions = input.actions.filter(action => roles.includes(action.roleId));
      const nextState = settledState(state, resolution, room.turn, roles, input ? joinQuestCommands(sideInput(input)) : []);
      this.db.prepare('INSERT INTO turns (room_id, turn, scene, text, mode, state_json) VALUES (?, ?, ?, ?, ?, ?)')
        .run(room.id, room.turn, scene.title, resolution.publicText, resolution.mode, JSON.stringify(nextState));
      if (monitor) this.db.prepare('INSERT INTO turn_monitor (room_id, turn, summary) VALUES (?, ?, ?)')
        .run(room.id, room.turn, JSON.stringify(monitor));
      const usersByRole = new Map(this.members(room.id).map((member) => [member.role_id, member.user_id]));
      const insertClue = this.db.prepare('INSERT INTO clues (room_id, turn, user_id, id, title, text) VALUES (?, ?, ?, ?, ?, ?)');
      for (const clue of resolution.privateClues) {
        const userId = usersByRole.get(clue.roleId);
        if (!userId) throw new Error('Private story clue has no matching player');
        insertClue.run(room.id, room.turn, userId, clue.id, clue.title, clue.text);
      }
      const writeFeedback = this.db.prepare(`UPDATE actions SET feedback_kind = ?, feedback_text = ?
        WHERE room_id = ? AND turn = ? AND user_id = ? AND feedback_kind IS NULL`);
      for (const { roleId, kind, text } of resolution.actionFeedback ?? []) {
        const userId = usersByRole.get(roleId);
        if (!userId || writeFeedback.run(kind, text, room.id, room.turn, userId).changes !== 1) {
          throw new Error('Private action feedback has no unique matching action');
        }
      }
      const writeResult = this.db.prepare(`UPDATE actions SET result_json = ?, feedback_kind = ?, feedback_text = ?
        WHERE room_id = ? AND turn = ? AND user_id = ? AND result_json IS NULL`);
      const results = new Map((resolution.actionResults ?? []).map(row => [row.roleId, row]));
      if (input) for (const row of questReceipts(sideInput(input), nextState, resolution.evaluatedQuests ?? [])) {
        const main = results.get(row.roleId);
        if (main && (row.result.text.startsWith('新调查已开启') || input.actions.some(a => a.roleId === row.roleId && a.quest))) {
          main.result = { ...main.result, text: main.result.text + '\n调查 · ' + row.result.text };
        } else results.set(row.roleId, row);
      }
      for (const { roleId, result, missed } of results.values()) {
        const userId = usersByRole.get(roleId);
        const legacyKind = missed ? 'skipped' : result.kind === 'accept' || result.kind === 'partial' ? 'applied' : 'no_effect';
        if (!userId || writeResult.run(JSON.stringify(result), legacyKind, result.text, room.id, room.turn, userId).changes !== 1) {
          throw new Error('Private v2 result has no unique matching action');
        }
      }
      record('settle', { nextState, results: [...results.values()], monitor, ending: resolution.ending });
      const ending = resolution.ending;
      const outcome: Outcome | null = ending && { id: ending.id, title: ending.title, text: ending.text };
      this.db.prepare(`UPDATE rooms SET phase = ?, turn = ?, deadline = ?, resolve_by = NULL,
        story_state = ?, outcome = ?, reveals = ? WHERE id = ?`).run(
        ending ? 'ENDED' : 'COLLECTING', ending ? room.turn : room.turn + 1, ending ? null : now + (state.chapter ? Math.min(turnMs,180000) : turnMs),
        JSON.stringify(nextState), ending ? JSON.stringify(outcome) : null,
        ending ? JSON.stringify(resolution.reveals) : null, room.id,
      );
      this.bump(room.id, now);
      return true;
    }).immediate();
  }

  private privateClues(roomId: string, userId: string) {
    return this.db.prepare('SELECT turn, id, title, text FROM clues WHERE room_id = ? AND user_id = ? ORDER BY turn, id')
      .all(roomId, userId) as ClueRow[];
  }

  private history(roomId: string, userId: string, clues: ClueRow[]): TurnView[] {
    const turns = this.db.prepare(`SELECT t.turn, t.scene, t.text, a.text AS own_action, a.feedback_kind, a.feedback_text, a.result_json
      FROM turns t
      LEFT JOIN actions a ON a.room_id = t.room_id AND a.turn = t.turn AND a.user_id = ?
      WHERE t.room_id = ? ORDER BY t.turn`).all(userId, roomId) as TurnRow[];
    return turns.map(({ turn, scene, text, own_action, feedback_kind, feedback_text, result_json }) => ({
      turn, scene, text, ownAction: own_action,
      ownClues: clues.filter((clue) => clue.turn === turn).map(({ id, title, text }) => ({ id, title, text })),
      ...(feedback_kind !== null && feedback_text !== null ? { ownFeedback: { kind: feedback_kind, text: feedback_text } } : {}),
      ...(result_json ? { ownResult: fromJson<V2ActionResult>(result_json) } : {}),
    }));
  }

  private sharedActions(roomId: string, turn: number): SharedAction[] {
    const rows = this.db.prepare(`SELECT a.user_id, a.text, a.result_json, m.name, m.role_id
      FROM actions a JOIN members m ON m.room_id = a.room_id AND m.user_id = a.user_id
      WHERE a.room_id = ? AND a.turn = ? ORDER BY m.rowid`).all(roomId, turn) as {
        user_id: string; text: string | null; result_json: string | null; name: string; role_id: string | null;
      }[];
    return rows.map((row) => {
      const result = row.result_json ? fromJson<V2ActionResult>(row.result_json) : null;
      const outcome: SharedAction['outcome'] = !row.text ? 'skipped'
        : result?.kind === 'partial' ? 'partial'
          : result?.kind === 'blocked' || result?.kind === 'refuse' || result?.kind === 'defer' ? result.kind
            : 'applied';
      return {
        userId: row.user_id,
        userName: row.name,
        roleName: asRole(row.role_id) ? roleName(asRole(row.role_id)!) : personName(row.role_id)??null,
        action: row.text ?? '本轮没有留下行动。',
        outcome,
      };
    });
  }

  acts(roomId: string, viewerId: string): ActArchive[] {
    this.roomForMember(roomId, viewerId);
    const viewer = this.member(roomId, viewerId);
    const viewerRole = asRole(viewer?.role_id);
    const members = this.allMembers(roomId);
    const rows = this.db.prepare(`SELECT turn, scene, text, state_json FROM turns
      WHERE room_id = ? ORDER BY turn`).all(roomId) as TurnRow[];
    return rows.flatMap((row) => {
      if (!row.state_json) return [];
      const state = fromJson<StoryState>(row.state_json);
      if (!state.v3 && !state.chapter) return [];
      const actions = this.db.prepare('SELECT user_id FROM actions WHERE room_id = ? AND turn = ? AND text IS NOT NULL')
        .pluck().all(roomId, row.turn) as string[];
      const players = members.map((member) => ({
        id: member.user_id, name: member.name, roleId: member.role_id, submitted: actions.includes(member.user_id),
      }));
      const archived = { ...state.v3!, act: Math.max(1, Math.min(row.turn, v3MaxActs)) };
      const view = state.chapter ? chapterView({...state.chapter,turn:row.turn},viewer!.role_id!,players) : projectV3(archived, viewerRole, players, row.turn);
      return [{
        act: row.turn,
        dynamicWorld: worldView(state.dynamic, viewer?.role_id),
        scene: row.scene,
        timeLabel: view.timeLabel,
        locationName: view.locationName,
        publicText: row.text,
        role: view.role,
        objectives: view.objectives,
        openQuestions: view.openQuestions,
        notes: view.notes,
        items: view.items,
        people: view.people,
        actions: this.sharedActions(roomId, row.turn).filter(x=>!state.chapter || x.userId===viewerId),
      }];
    });
  }

  private truth(ending: Outcome): TruthView {
    const timeline = [
      { time: '22:15', title: '借阅凭条被领走', text: '阅览室少了一本复写纸，留下的凭条没有经手人签名。' },
      { time: '22:50', title: '封条贴好', text: '许棠核对封条纹样，把红纸贴在 S-0417 上。' },
      { time: '23:30', title: '最后一笔登记', text: '封存登记写完，留底复写页的签名栏空着。' },
      { time: '23:42', title: '柜门先被打开', text: '备用登记机记录柜门打开，原册在此时被换成新抄本。' },
      { time: '23:47', title: '整层照明被切断', text: '照明不是故障，而是人为拉闸；柜门开启更早。' },
      { time: '23:50', title: '原件进入 D-09', text: '原件被登记为待销毁件，暂时仍留在馆内。' },
      { time: '00:32', title: '交接窗口关闭', text: '你们必须在窗口关闭前决定材料的去向。' },
    ];
    const facts = (Object.keys(v2Facts) as (keyof typeof v2Facts)[]).map((id) => ({
      title: v3FactTitles[id] ?? v2Facts[id].title,
      text: v2Facts[id].text,
    }));
    const secrets = Object.values(v2Scenario.roles).map((role) => ({
      person: role.name,
      title: '只有自己能确认的往事',
      text: v3RoleBrief[role.id].secret,
    }));
    const relationships = Object.values(v2Scenario.roles).flatMap((role) =>
      v3RoleBrief[role.id].relationships.map((relationship) => ({
        from: role.name, to: relationship.name, text: relationship.text,
      })));
    const reasons: Record<string, string> = {
      registered: '警方掌握可复核的补签、空岗与原件材料后，案件转入正式调查。',
      published: '两名以上玩家选择公开，且补签与空岗事实成立、原件在窗口关闭前被提交。',
      redacted: '补签事实成立，两名以上玩家选择公开事实但隐去受保护身份。',
      sealed: '两名以上玩家选择封存，且原件或留存件仍在可交接状态。',
      ash: '原件在关键事实成立前被销毁，纸灰无法组成新的证据链。',
      undetermined: '窗口关闭时，材料、事实和公开选择没有形成足够明确的结果。',
    };
    return {
      summary: `本局以“${ending.title}”结束。以下内容只在结束后开放。`,
      timeline,
      facts,
      secrets,
      relationships,
      endingReason: reasons[ending.id] ?? '本局由窗口关闭时的材料状态与玩家选择共同决定。',
      unresolved: [
        '韩世平是否亲口授意补页，仍没有一份可直接证明的书面材料。',
        '遮盖第七个签名的人是否为陈立言，保留为争议。',
        '三十年后开封时，是否还有人记得这一夜。',
      ],
    };
  }

  snapshot(roomId: string, viewerId: string, now: number): RoomSnapshot {
    const room = this.roomForMember(roomId, viewerId);
    const state = storyState(room);
    const scene = state.chapter ? chapterScene(state.chapter) : state.v3 ? v3Scene(state) : state.v2 ? v2Scene(state) : getScene(state);
    const members = this.members(roomId);
    const actions = this.db.prepare('SELECT user_id, text, request_id, turn FROM actions WHERE room_id = ? AND turn = ?')
      .all(roomId, room.turn) as ActionRow[];
    const clues = this.privateClues(roomId, viewerId);
    const ownId = room.phase === 'WAITING' ? undefined : asRole(members.find((member) => member.user_id === viewerId)?.role_id);
    const chapterRole=state.chapter&&room.phase!=='WAITING'?parts(state.chapter.id,room.capacity).find(r=>r.id===members.find(m=>m.user_id===viewerId)?.role_id):undefined;
    const ownRole = ownId ? scenario.roles.find((role) => role.id === ownId) : undefined;
    const v2Role = state.v2 && ownId ? v2Scenario.roles[ownId] : undefined;
    const players = members.map(({ user_id, name, role_id }) => ({
      id: user_id, name, roleId: role_id,
      submitted: actions.some((action) => action.user_id === user_id && action.text !== null),
    }));
    return {
      ...this.summary(room, viewerId), revision: room.revision, serverTime: now, hostId: room.host_id, viewerId,
      dynamicWorld: worldView(state.dynamic, chapterRole?.id ?? ownId),
      turn: room.turn, deadline: room.deadline,
      storyVersion: room.scenario_version,
      ...(state.v2 ? { handlerMode: state.v2.mode, ...(ownId ? { v2: projectV2(state.v2, ownId, room.turn) } : {}) } : {}),
      ...(state.chapter && chapterRole?{v3:chapterView(state.chapter,chapterRole.id,players)}:{}),
      ...(state.v3 && ownId ? { v3: projectV3(state.v3, ownId, players, room.turn) } : {}),
      comments: this.comments(roomId, viewerId),
      scene: { title: scene.title, description: scene.description, ...(state.chapter && chapterRole ? {hints:suggestions(state.chapter,chapterRole.id)} : scene.hints?.length ? { hints: [...scene.hints] } : {}) },
      players,
      roles: (state.chapter ? parts(state.chapter.id,room.capacity) : state.v2 || state.v3 ? Object.values(v2Scenario.roles) : scenario.roles).map(({ id, name, description }) => ({ id, name, description })),
      roleBrief: chapterRole?{background:chapterRole.background,goal:chapterRole.goal}:state.v3 && ownId ? { background: v3RoleBrief[ownId].background, goal: v3RoleBrief[ownId].goal }
        : v2Role ? { background: v2Role.background, goal: v2Role.goal }
        : ownRole ? { background: ownRole.brief, goal: ownRole.goal } : null,
      myAction: actions.find((action) => action.user_id === viewerId)?.text ?? null,
      clues: clues.map(({ id, title, text }) => ({ id, title, text })), history: this.history(roomId, viewerId, clues),
      outcome: room.outcome ? fromJson<Outcome>(room.outcome) : null,
    };
  }

  recap(roomId: string, viewerId: string): Recap {
    const room = this.roomForMember(roomId, viewerId);
    if (!room.outcome || room.phase !== 'ENDED') throw conflict('RECAP_UNAVAILABLE', '对局结束后可以查看回顾。');
    const ending = fromJson<Outcome>(room.outcome);
    const state = storyState(room);
    const role = asRole(this.member(roomId, viewerId)?.role_id);
    const members = this.allMembers(roomId);
    const chapterId=this.member(roomId,viewerId)?.role_id;
    const finalView = state.chapter && chapterId?chapterView(state.chapter,chapterId,members.map(m=>({id:m.user_id,name:m.name,roleId:m.role_id,submitted:false}))):state.v3
      ? projectV3(state.v3, role, members.map((member) => ({
        id: member.user_id, name: member.name, roleId: member.role_id, submitted: false,
      })), room.turn)
      : undefined;
    const turnNumbers = this.db.prepare('SELECT turn FROM turns WHERE room_id = ? ORDER BY turn')
      .pluck().all(roomId) as number[];
    return {
      roomId, scenarioTitle: room.scenario_title, displayTitle: this.summary(room, viewerId).displayTitle,
      dynamicWorld: worldView(state.dynamic, chapterId),
      scriptId: room.scenario_id, ending, truth: state.chapter?chapterTruth(state.chapter,ending):this.truth(ending),
      actions: turnNumbers.map((turn) => this.sharedActions(roomId, turn)),
      turns: this.history(roomId, viewerId, this.privateClues(roomId, viewerId)),
      reveals: room.reveals ? fromJson<Clue[]>(room.reveals) : [],
      ...(state.v2 && role ? { epilogue: epilogue(state.v2, role, ending.id) } : {}),
      ...(state.chapter && chapterId?{epilogue:[chapterEpilogue(state.chapter,chapterId),questEpilogue(state.dynamic,chapterId)].filter(Boolean).join('\n\n')}:{}),
      ...(state.v3 && role ? { epilogue: [epilogueV3(state.v3, role, ending.id), questEpilogue(state.dynamic, role)].filter(Boolean).join('\n\n') } : {}),
      ...(finalView ? { role: finalView.role, people: finalView.people } : {}),
      comments: this.comments(roomId, viewerId), storyVersion: room.scenario_version,
    };
  }
}
