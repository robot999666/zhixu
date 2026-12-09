import Fastify, { type FastifyRequest } from 'fastify';
import { Server } from 'socket.io';
import type { z } from 'zod';
import {
  createCommentSchema, createRoomSchema, joinRoomSchema, loginSchema, roomIdSchema, roomTitleSchema,
  selectRoleSchema, selectScriptSchema, submitActionSchema,
} from '@night/shared';
import { checkPassword, getAccounts, issueSession, tokenDigest, type Account } from './auth.js';
import { GameError, GameStore, type CommentInput, type PendingTurn } from './store.js';
import { settleFallback, settleMock, type DowngradeReason, type EngineInput, type ModelResolver, type StoryResolution } from './story/index.js';
import { settleV2, v2InterpretationInput } from './story/v2-rules.js';
import type { V2Interpreter, V2PublicNarrator } from './story/v2-model.js';
import { settleV3 } from './story/v3-rules.js';
import type { V3Adjudicator, V3Narrator } from './story/v3-model.js';
import { scriptCatalog } from './story/catalog.js';

const maxConcurrentResolutions = 2;
const clientVersion = '1.0.0';

interface ServerOptions {
  databasePath: string;
  accounts: Account[];
  mode: 'mock' | 'llm';
  resolveModel?: ModelResolver;
  interpretV2?: V2Interpreter;
  narrateV2?: V2PublicNarrator;
  adjudicateV3?: V3Adjudicator;
  narrateV3?: V3Narrator;
  turnSeconds?: number;
  resolveSeconds?: number;
  trustProxy?: boolean;
  webOrigins?: string[];
  clock?: () => number;
  automaticTicks?: boolean;
  logger?: boolean;
}

class RateLimit {
  private minute = -1;
  private readonly counts = new Map<string, number>();

  take(key: string, now: number, limit: number) {
    const minute = Math.floor(now / 60_000);
    if (minute !== this.minute) {
      this.minute = minute;
      this.counts.clear();
    }
    const count = this.counts.get(key) ?? 0;
    if (count === 0 && this.counts.size >= 1024) return false;
    if (count >= limit) return false;
    this.counts.set(key, count + 1);
    return true;
  }
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new GameError(400, 'INVALID_INPUT', '请求内容无效。');
  return parsed.data;
}

const unauthorized = () => new GameError(401, 'AUTH_REQUIRED', '请重新登录。');
const limited = () => new GameError(429, 'RATE_LIMITED', '请求过于频繁，请稍后重试。');

function requestRoomId(request: FastifyRequest) {
  return parse(roomIdSchema, { roomId: (request.params as { id?: string }).id }).roomId;
}

const channel = (roomId: string) => `room:${roomId}`;

export function buildServer(options: ServerOptions) {
  if (options.mode === 'llm' && !options.resolveModel) throw new Error('LLM mode requires a model resolver');
  const accounts = getAccounts(options.accounts);
  const byUsername = new Map(accounts.map((account) => [account.username.toLowerCase(), account]));
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const now = options.clock ?? Date.now;
  const turnMs = (options.turnSeconds ?? 90) * 1000;
  const resolveMs = (options.resolveSeconds ?? 45) * 1000;
  const store = new GameStore(options.databasePath);
  const app = Fastify({
    logger: options.logger ?? false,
    trustProxy: options.trustProxy ? (_address: string, hop: number) => hop === 0 : false,
    bodyLimit: 8192,
  });
  const webOrigins = new Set(options.webOrigins ?? []);
  const io = new Server(app.server, {
    maxHttpBufferSize: 8192, serveClient: false,
    ...(webOrigins.size ? { cors: { origin: [...webOrigins], credentials: false } } : {}),
  });
  const loginLimits = new RateLimit();
  const joinLimits = new RateLimit();
  const subscriptionLimits = new RateLimit();
  const commentLimits = new RateLimit();
  let closed = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  const inFlight = new Map<string, Promise<void>>();

  function identify(raw: unknown) {
    const digest = tokenDigest(raw);
    if (!digest) throw unauthorized();
    const userId = store.getSessionUser(digest, now());
    const account = userId ? byId.get(userId) : undefined;
    if (!account) throw unauthorized();
    return { digest, account };
  }

  function authenticated(request: FastifyRequest) {
    const match = request.headers.authorization?.match(/^Bearer (\S+)$/i);
    return identify(match?.[1]);
  }

  function socketUser(digest: string | undefined) {
    if (!digest) return undefined;
    const userId = store.getSessionUser(digest, now());
    return userId && byId.has(userId) ? userId : undefined;
  }

  function notify(roomId: string) {
    const message = store.revision(roomId);
    const subscribers = io.sockets.adapter.rooms.get(channel(roomId));
    if (!subscribers) return;
    for (const id of subscribers) {
      const socket = io.sockets.sockets.get(id);
      if (!socket) continue;
      const userId = socketUser(socket.data.digest as string | undefined);
      if (!userId) socket.disconnect(true);
      else if (!message || !store.isMember(roomId, userId)) void socket.leave(channel(roomId));
      else socket.emit('room:revision', message);
    }
  }

  io.use((socket, next) => {
    try {
      socket.data.digest = identify(socket.handshake.auth.token).digest;
      if (socket.handshake.auth.clientVersion !== clientVersion) {
        next(Object.assign(new Error('请安装织叙 v1.0.0 后再进入对局。'), {
          data: { code: 'CLIENT_UPDATE_REQUIRED' },
        }));
        return;
      }
      next();
    } catch {
      next(Object.assign(new Error('请重新登录。'), { data: { code: 'AUTH_REQUIRED' } }));
    }
  });

  io.on('connection', (socket) => {
    socket.on('room:subscribe', async (raw: unknown, acknowledge: unknown) => {
      const ack = typeof acknowledge === 'function' ? acknowledge : () => undefined;
      if (closed) return;
      try {
        const userId = socketUser(socket.data.digest as string | undefined);
        if (!userId) throw unauthorized();
        if (!subscriptionLimits.take(userId, now(), 40)) throw limited();
        const { roomId } = parse(roomIdSchema, raw);
        if (!store.isMember(roomId, userId)) throw new GameError(404, 'ROOM_NOT_FOUND', '找不到该房间。');
        for (const current of socket.rooms) {
          if (current.startsWith('room:') && current !== channel(roomId)) await socket.leave(current);
        }
        await socket.join(channel(roomId));
        if (closed) return;
        // A concurrent leave can run between subscription and acknowledgement.
        const revision = store.isMember(roomId, userId) ? store.revision(roomId) : null;
        if (!revision) {
          await socket.leave(channel(roomId));
          throw new GameError(404, 'ROOM_NOT_FOUND', '找不到该房间。');
        }
        ack({ ok: true, ...revision });
      } catch (error) {
        if (error instanceof GameError) ack({ ok: false, code: error.code, message: error.message });
        else ack({ ok: false, code: 'INTERNAL_ERROR', message: '订阅暂时不可用。' });
      }
    });
  });

  function finalize(pending: PendingTurn, resolution: StoryResolution) {
    if (!store.settle(pending, resolution, now(), turnMs)) return;
    app.log.info({
      roomId: pending.roomId, turn: pending.turn, mode: resolution.mode,
      downgradeReason: resolution.downgradeReason, usage: resolution.usage,
      resolveDurationMs: Math.max(0, resolveMs - (pending.deadlineAt - now())),
    }, 'turn settled');
    notify(pending.roomId);
  }

  function fallback(input: EngineInput, reason: DowngradeReason | null = null) {
    return input.state.v3 ? settleV3(input, 'fallback', reason)
      : input.state.v2 ? settleV2(input, 'fallback', reason) : settleFallback(input, reason);
  }

  function runModel(pending: PendingTurn, input: EngineInput) {
    const job = Promise.resolve().then(async () => {
      if (closed) return;
      let resolution: StoryResolution;
      try {
        const gate: Parameters<ModelResolver>[1] = (attempt) => !closed && store.countAttempt(pending, attempt.phase, now());
        if (input.state.v3) {
          const interpreted = await options.adjudicateV3?.(input, gate);
          resolution = interpreted?.entries.length
            ? settleV3(input, 'model', null, interpreted)
            : fallback(input, interpreted?.downgradeReason ?? 'provider_unavailable');
          if (resolution.mode === 'model' && !resolution.ending && options.narrateV3) {
            const narration = await options.narrateV3({
              act: input.state.v3.act,
              turn: input.turnNumber,
              deadlineAt: input.deadlineAt,
              publicBeats: resolution.publicText.split('\n\n'),
              isEnding: false,
            }, gate);
            if (narration.text) resolution.publicText = narration.text;
            if (narration.usage) resolution.usage = {
              inputTokens: (resolution.usage?.inputTokens ?? 0) + narration.usage.inputTokens,
              outputTokens: (resolution.usage?.outputTokens ?? 0) + narration.usage.outputTokens,
            };
            resolution.downgradeReason ??= narration.downgradeReason;
          }
        } else if (input.state.v2) {
          const interpreted = await options.interpretV2?.(v2InterpretationInput(input), gate);
          resolution = interpreted ? settleV2(input, 'model', null, interpreted) : fallback(input, 'provider_unavailable');
          if (resolution.mode === 'model' && interpreted?.usage && !resolution.ending && options.narrateV2) {
            const narration = await options.narrateV2({
              deadlineAt: input.deadlineAt, turn: input.turnNumber, publicBeats: resolution.publicText.split('\n\n'),
            }, gate);
            if (narration.text) resolution.publicText = `${narration.text}\n\n${resolution.publicText}`;
            if (narration.usage) resolution.usage = {
              inputTokens: (resolution.usage?.inputTokens ?? 0) + narration.usage.inputTokens,
              outputTokens: (resolution.usage?.outputTokens ?? 0) + narration.usage.outputTokens,
            };
            resolution.downgradeReason ??= narration.downgradeReason;
          }
        } else {
          resolution = options.resolveModel ? await options.resolveModel(input, gate) : fallback(input, 'provider_unavailable');
        }
      } catch {
        resolution = fallback(input, 'resolver_exception');
      }
      if (!closed) {
        if (now() >= pending.deadlineAt) resolution = { ...fallback(input, 'turn_deadline'), usage: resolution.usage };
        finalize(pending, resolution);
      }
    }).catch(() => app.log.error({ roomId: pending.roomId, turn: pending.turn }, 'turn settlement failed'))
      .finally(() => { inFlight.delete(pending.roomId); });
    inFlight.set(pending.roomId, job);
  }

  async function tick() {
    if (closed) return;
    const time = now();
    for (const roomId of store.expireCollecting(time, resolveMs)) notify(roomId);
    for (const pending of store.pending()) {
      const input = store.engineInput(pending);
      if (!input) continue;
      if (time >= pending.deadlineAt) {
        finalize(pending, fallback(input, 'turn_deadline'));
      } else if (input.actions.every((action) => action.text === null)) {
        finalize(pending, fallback(input));
      } else if (options.mode === 'mock') {
        finalize(pending, input.state.v3 ? settleV3(input, 'mock') : input.state.v2 ? settleV2(input, 'mock') : settleMock(input));
      } else if (inFlight.size < maxConcurrentResolutions && !inFlight.has(pending.roomId)) {
        runModel(pending, input);
      }
    }
    for (const socket of io.sockets.sockets.values()) {
      if (!socketUser(socket.data.digest as string | undefined)) socket.disconnect(true);
    }
    await Promise.all(inFlight.values());
  }

  function kick() {
    void tick().catch(() => app.log.error('room timer failed'));
  }

  app.get('/healthz', async (_request, reply) => {
    try {
      if (store.health()) return { status: 'ok' };
    } catch { /* readiness is reported through the response status */ }
    return reply.code(503).send({ status: 'unavailable' });
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof GameError) return reply.code(error.status).send({ code: error.code, message: error.message });
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status >= 400 && status < 500) return reply.code(status).send({ code: 'INVALID_INPUT', message: '请求内容无效。' });
    request.log.error({ errorType: error instanceof Error ? error.name : 'unknown' }, 'request failed');
    return reply.code(500).send({ code: 'INTERNAL_ERROR', message: '服务暂时不可用。' });
  });

  app.addHook('onRequest', async (request, reply) => {
    const requestOrigin = request.headers.origin;
    if (!requestOrigin || !webOrigins.has(requestOrigin)) return;
    reply.header('Access-Control-Allow-Origin', requestOrigin);
    reply.header('Vary', 'Origin');
    if (request.method === 'OPTIONS') {
      reply.header('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Zhixu-Client-Version');
      reply.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      return reply.code(204).send();
    }
  });

  void app.register(async (api) => {
    api.addHook('onRequest', async (_request, reply) => { reply.header('Cache-Control', 'no-store'); });
    api.addHook('preHandler', async (request) => {
      if (request.url.startsWith('/auth/')) return;
      if (request.headers['x-zhixu-client-version'] !== clientVersion) {
        throw new GameError(426, 'CLIENT_UPDATE_REQUIRED', '请安装织叙 v1.0.0 后再继续。');
      }
    });

    api.post('/auth/login', async (request) => {
      const { username, password } = parse(loginSchema, request.body);
      const normalizedName = username.toLowerCase();
      const account = byUsername.get(normalizedName);
      const time = now();
      if (!loginLimits.take(`ip:${request.ip}`, time, 12) || !loginLimits.take('global', time, 40)
        || (account && !loginLimits.take(`user:${account.id}`, time, 8))) throw limited();
      if (!(await checkPassword(account, password)) || !account) {
        throw new GameError(401, 'BAD_CREDENTIALS', '账号或密码不正确。');
      }
      const issuedAt = now();
      const { token, digest, expiresAt } = issueSession(issuedAt);
      store.saveSession(digest, account.id, expiresAt, issuedAt);
      return { userId: account.id, token, expiresAt };
    });

    api.post('/auth/logout', async (request, reply) => {
      const { digest } = authenticated(request);
      store.deleteSession(digest);
      for (const socket of io.sockets.sockets.values()) {
        if (socket.data.digest === digest) socket.disconnect(true);
      }
      return reply.code(204).send();
    });

    api.get('/rooms', async (request) => ({ rooms: store.listRooms(authenticated(request).account.id) }));
    api.get('/scripts', async () => ({ scripts: scriptCatalog }));

    api.post('/rooms', async (request, reply) => {
      const { account } = authenticated(request);
      const { capacity } = parse(createRoomSchema, request.body);
      const roomId = store.createRoom(account, capacity, now(), 3, 'preset');
      return reply.code(201).send(store.snapshot(roomId, account.id, now()));
    });

    api.post('/rooms/:id/script', async (request) => {
      const { account } = authenticated(request);
      const roomId = requestRoomId(request);
      const { scriptId } = parse(selectScriptSchema, request.body);
      if (store.selectScript(roomId, account.id, scriptId, now())) notify(roomId);
      return store.snapshot(roomId, account.id, now());
    });

    api.post('/rooms/join', async (request) => {
      const { account } = authenticated(request);
      const { code } = parse(joinRoomSchema, request.body);
      if (!joinLimits.take(account.id, now(), 24)) throw limited();
      const { roomId, changed } = store.join(code, account, now());
      if (changed) notify(roomId);
      return store.snapshot(roomId, account.id, now());
    });

    api.get('/rooms/:id', async (request) => store.snapshot(requestRoomId(request), authenticated(request).account.id, now()));

    api.post('/rooms/:id/role', async (request) => {
      const { account } = authenticated(request);
      const roomId = requestRoomId(request);
      const { roleId } = parse(selectRoleSchema, request.body);
      if (store.selectRole(roomId, account.id, roleId, now())) notify(roomId);
      return store.snapshot(roomId, account.id, now());
    });

    api.patch('/rooms/:id/title', async (request) => {
      const { account } = authenticated(request);
      const roomId = requestRoomId(request);
      const { suffix } = parse(roomTitleSchema, request.body);
      store.setTitle(roomId, account.id, suffix, now());
      return store.snapshot(roomId, account.id, now());
    });

    api.delete('/rooms/:id/record', async (request, reply) => {
      const { account } = authenticated(request);
      const roomId = requestRoomId(request);
      store.deleteRecord(roomId, account.id, now());
      notify(roomId);
      return reply.code(204).send();
    });

    api.post('/rooms/:id/start', async (request) => {
      const { account } = authenticated(request);
      const roomId = requestRoomId(request);
      if (store.start(roomId, account.id, now(), turnMs)) notify(roomId);
      return store.snapshot(roomId, account.id, now());
    });

    api.post('/rooms/:id/action', async (request) => {
      const { account } = authenticated(request);
      const roomId = requestRoomId(request);
      const { turn, requestId, text, confirmed } = parse(submitActionSchema, request.body);
      if (store.submit(roomId, account.id, turn, requestId, text, now(), resolveMs, confirmed)) {
        notify(roomId);
        if (options.automaticTicks !== false) kick();
      }
      return { turn, requestId };
    });

    api.post('/rooms/:id/comments', async (request) => {
      const { account } = authenticated(request);
      const roomId = requestRoomId(request);
      if (!commentLimits.take(account.id, now(), 30)) throw limited();
      const input = parse(createCommentSchema, request.body) as CommentInput;
      store.addComment(roomId, account.id, input, now());
      notify(roomId);
      return store.snapshot(roomId, account.id, now());
    });

    api.post('/rooms/:id/leave', async (request, reply) => {
      const { account } = authenticated(request);
      const roomId = requestRoomId(request);
      store.leave(roomId, account.id, now());
      notify(roomId);
      return reply.code(204).send();
    });

    api.get('/rooms/:id/recap', async (request) => store.recap(requestRoomId(request), authenticated(request).account.id));

    api.get('/rooms/:id/acts/:act', async (request) => {
      const roomId = requestRoomId(request);
      const act = Number((request.params as { act?: string }).act);
      if (!Number.isInteger(act) || act < 1 || act > 6) throw new GameError(400, 'ACT_INVALID', '幕数无效。');
      const value = store.acts(roomId, authenticated(request).account.id).find((entry) => entry.act === act);
      if (!value) throw new GameError(404, 'ACT_NOT_FOUND', '这一幕还没有留下记录。');
      return value;
    });
  }, { prefix: '/api/v1' });

  app.addHook('onReady', async () => {
    if (options.automaticTicks !== false) {
      timer = setInterval(kick, 500);
      timer.unref();
      kick();
    }
  });
  app.addHook('preClose', async () => {
    closed = true;
    if (timer) clearInterval(timer);
    io.disconnectSockets(true);
    io.engine.close();
  });
  app.addHook('onClose', async () => { store.close(); });

  return { app, tick };
}
