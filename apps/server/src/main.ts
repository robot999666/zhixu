import { loadEnvFile } from 'node:process';
import { buildServer } from './app.js';
import { hashPassword, readAccounts } from './auth.js';
import { createModelResolver, createCriticAgent, initialStoryState, scenario } from './story/index.js';
import { createV2ModelInterpreter, createV2PublicNarrator } from './story/v2-model.js';
import { createV3Adjudicator, createV3Narrator } from './story/v3-model.js';
import { settleV2, v2InterpretationInput } from './story/v2-rules.js';
import { initialV2 } from './story/v2-state.js';
import { settleV3 } from './story/v3-rules.js';
import { initialV3 } from './story/v3-state.js';

function integer(setting: string, value: string, minimum: number, maximum: number) {
  const result = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(result) || result < minimum || result > maximum) {
    throw new Error(`${setting} must be an integer between ${minimum} and ${maximum}`);
  }
  return result;
}

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

async function readPassword() {
  const chunks: string[] = [];
  let length = 0;
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin as AsyncIterable<string>) {
    length += chunk.length;
    if (length > 258) throw new Error('Password must have 1–256 characters');
    chunks.push(chunk);
  }
  return chunks.join('').replace(/\r?\n$/, '');
}

async function main() {
  if (process.argv[2] === 'hash-password') {
    process.stdout.write(`${JSON.stringify(await hashPassword(await readPassword()))}\n`);
    return;
  }
  const probe = process.argv[2] === 'probe-model';
  const probeV2 = process.argv[2] === 'probe-model-v2';
  const probeV3 = process.argv[2] === 'probe-model-v3';
  if (process.argv[2] && !probe && !probeV2 && !probeV3) throw new Error('Unknown server command');

  try {
    loadEnvFile(process.env.ENV_FILE ?? '.env');
  } catch (error) {
    if (process.env.ENV_FILE || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const mode = process.env.GAME_MODE ?? 'mock';
  if (mode !== 'mock' && mode !== 'llm') throw new Error('GAME_MODE must be mock or llm');
  const jsonMode = process.env.OPENAI_JSON_MODE || undefined;
  if (jsonMode !== undefined && jsonMode !== 'schema' && jsonMode !== 'object') throw new Error('OPENAI_JSON_MODE must be schema or object');
  const modelOptions = probe || probeV2 || probeV3 || mode === 'llm' ? {
    baseUrl: required('OPENAI_BASE_URL'), apiKey: required('OPENAI_API_KEY'), model: required('OPENAI_MODEL'), jsonMode,
  } as const : undefined;
  const resolveModel = modelOptions && createModelResolver(modelOptions);
  const interpretV2 = modelOptions && createV2ModelInterpreter(modelOptions);
  const narrateV2 = modelOptions && createV2PublicNarrator(modelOptions);
  const adjudicateV3 = modelOptions && createV3Adjudicator(modelOptions);
  const narrateV3 = modelOptions && createV3Narrator(modelOptions);
  const critic = modelOptions && createCriticAgent(modelOptions);
  if (probeV2 && interpretV2 && narrateV2) {
    const start = Date.now();
    const input = {
      state: { ...initialStoryState(), v2: initialV2('preset', ['archivist', 'reporter']) },
      turnNumber: 1,
      actions: [
        { roleId: 'archivist', text: '我把柜门红纸和旧拓印并排举到灯下，比较墨点方向。' },
        { roleId: 'reporter', text: '我走去阅览室，把临时调阅编号的签收联走公开渠道核对一下，然后复制签收联。' },
      ],
    };
    const interpretation = await interpretV2(v2InterpretationInput(input));
    const result = settleV2(input, 'model', null, interpretation);
    const narration = await narrateV2({ turn: 1, publicBeats: result.publicText.split('\n\n') });
    const entries = interpretation.entries.map(({ source, main, auxiliary }) =>
      ({ source, main: main?.actionId, auxiliary: auxiliary?.actionId }));
    const ok = result.downgradeReason === null && narration.downgradeReason === null
      && entries.length === 2 && entries.every(({ source, main }) => source === 'model' && !!main)
      && Boolean(result.state.v2?.facts.F3 && result.state.v2?.facts.F13 && narration.text);
    console.log(JSON.stringify({ ok, entries, elapsedMs: Date.now() - start, usage: result.usage,
      narrationUsage: narration.usage, reason: result.downgradeReason ?? narration.downgradeReason }));
    if (!ok) process.exitCode = 1;
    return;
  }
  if (probeV3 && adjudicateV3 && narrateV3) {
    const start = Date.now();
    const input = {
      state: { ...initialStoryState(), v3: initialV3(['archivist', 'reporter']) },
      turnNumber: 1,
      actions: [
        { roleId: 'archivist', text: '我把柜门上的封条和旧拓片举到应急灯下，比较两处墨点的方向。' },
        { roleId: 'reporter', text: '我先绕到后门，看门锁和登记板，再回档案室告诉大家有没有人从这里离开。' },
      ],
    };
    const adjudication = await adjudicateV3(input);
    const settled = adjudication.entries.length ? settleV3(input, 'model', null, adjudication) : null;
    const narration = settled ? await narrateV3({
      act: 1, turn: 1, publicBeats: settled.publicText.split('\n\n'), isEnding: false,
    }) : null;
    const ok = Boolean(settled && narration?.text && adjudication.downgradeReason === null
      && narration.downgradeReason === null);
    console.log(JSON.stringify({
      ok, results: adjudication.entries.length, elapsedMs: Date.now() - start,
      usage: adjudication.usage, narrationUsage: narration?.usage,
      reason: adjudication.downgradeReason ?? narration?.downgradeReason ?? null,
    }));
    if (!ok) process.exitCode = 1;
    return;
  }
  if (probe && resolveModel) {
    const start = Date.now();
    const result = await resolveModel({
      state: initialStoryState(), turnNumber: 1,
      actions: [
        { roleId: scenario.roles[0].id, text: '在档案室检查登记簿和封条。' },
        { roleId: scenario.roles[1].id, text: '我先观察现场。' },
      ],
    });
    const ok = result.mode === 'model' && result.downgradeReason === null;
    console.log(JSON.stringify({ ok, elapsedMs: Date.now() - start, usage: result.usage, reason: result.downgradeReason }));
    if (!ok) process.exitCode = 1;
    return;
  }
  const proxy = process.env.TRUST_PROXY ?? 'false';
  if (proxy !== 'true' && proxy !== 'false') throw new Error('TRUST_PROXY must be true or false');
  const host = process.env.HOST ?? '127.0.0.1';
  const port = integer('PORT', process.env.PORT ?? '3000', 1, 65535);
  const turnSeconds = integer('TURN_SECONDS', process.env.TURN_SECONDS ?? '300', 1, 900);
  const webOrigins = (process.env.WEB_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  const { app } = buildServer({
    mode, accounts: readAccounts(required('ACCOUNTS_FILE')),
    databasePath: process.env.DATABASE_PATH ?? './data/game.sqlite3',
    turnSeconds, trustProxy: proxy === 'true', logger: true, webOrigins,
    modelOptions, resolveModel, interpretV2, narrateV2, adjudicateV3, narrateV3, critic,
  });
  try {
    await app.listen({ host, port });
  } catch (error) {
    await app.close();
    throw error;
  }
  for (const name of ['SIGTERM', 'SIGINT'] as const) {
    process.once(name, () => { void app.close().catch(() => { process.exitCode = 1; }); });
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'Server startup failed'}\n`);
  process.exitCode = 1;
});
