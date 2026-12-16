import assert from 'node:assert/strict';
import test from 'node:test';
import { archiveOperation, archiveNeedsConfirmation } from '@night/shared';
import { buildWorkflow, initialStoryState, type EngineInput } from '../src/story/index.js';
import { initialV3 } from '../src/story/v3-state.js';
import { settleV3 } from '../src/story/v3-rules.js';
import { createV3Adjudicator, createV3Narrator, type V3Ruling } from '../src/story/v3-model.js';
import { addEvidence } from '../src/story/v2-state.js';
import { reviewedTurn } from '../src/story/reviewed-turn.js';
import { turnBudget } from '../src/story/turn-budget.js';

function input(text: string, confirmed = false) {
  const v3 = initialV3(['archivist','reporter']);
  v3.world.locations.archivist = v3.world.locations.reporter = 'vault';
  return { state: { ...initialStoryState(), v3 }, turnNumber: 1,
    actions: [{ roleId: 'archivist', text, confirmed }] };
}

function ruling(overrides: Partial<V3Ruling> = {}): V3Ruling {
  return {
    roleId: 'archivist', source: 'model', outcome: 'accept', understood: '核对',
    publicBeat: '', privateText: '查看记录', moveTo: null, learnedFactIds: [],
    gainedEvidenceIds: [], decision: null, observation: null, irreversible: false, ...overrides,
  };
}

function resolve(game: EngineInput, ...entries: V3Ruling[]) {
  return settleV3(game, 'model', null, {entries, usage: null, downgradeReason: null});
}

test('否定、询问、假设与转述即使带确认位也不能触发报警或改变立场', () => {
  for (const text of ['先不报警，继续核对封条。','如果报警呢？','他叫我报警','我考虑联系警方','别报警','要不要报警？']) {
    assert.equal(archiveOperation(text), null);
    assert.equal(archiveNeedsConfirmation(text), false);
    const game = input(text, true);
    const result = resolve(game, ruling({ operation:'police', publicBeat:'已报警', decision:'publish' }));
    assert.equal(result.ending, null);
    assert.equal(result.state.v3!.world.policeCalled, false);
    assert.equal(result.state.v3!.world.stance.archivist, undefined);
    assert(!result.publicText.includes('已报警'));
    for (const mode of ['mock','fallback'] as const)
      assert.equal(settleV3(game, mode).state.v3!.world.policeCalled, false);
  }
});

test('报警需要明确意图、确认位与有效的模型操作，不能只看关键词', () => {
  for (const text of ['我现在报警。','联系警方','叫警察','拨打110']) {
    assert(archiveNeedsConfirmation(text));
    const op = ruling({operation:'police'});
    const deferred = resolve(input(text),op);
    assert.equal(deferred.actionResults![0].result.kind, 'defer');
    assert(!deferred.state.v3!.world.policeCalled);
    assert(resolve(input(text,true),op).state.v3!.world.policeCalled);
    assert(!resolve(input(text,true),ruling()).state.v3!.world.policeCalled);
    for (const outcome of ['partial','blocked','defer'] as const) {
      assert(!resolve(input(text,true),{...op,outcome}).state.v3!.world.policeCalled);
    }
  }
  assert(!settleV3(input('我确认报警'),'mock').state.v3!.world.policeCalled);
  assert(settleV3(input('报警',true),'mock').state.v3!.world.policeCalled);
});

test('销毁和提交原件均需本人持有并确认，否定句和仅提到清单不改变归属', () => {
  for (const operation of ['destroy','submit'] as const) {
    const text = operation === 'destroy' ? '销毁原件' : '提交原件';
    for (const attempt of [text, '我不'+text,'查看待销毁清单','提交调查报告']) {
      for (const confirmed of [false,true]) {
        const game = input(attempt,confirmed);
        addEvidence(game.state.v3.world, 'original-dossier', 'archivist');
        const world = resolve(game, ruling({operation})).state.v3!.world;
        const done = attempt === text && confirmed;
        assert.equal(world.evidence['original-dossier'].destroyed, done && operation === 'destroy');
        assert.equal(world.submitted, done && operation === 'submit' ? 'original-dossier' : null);
        if (!done) assert.equal(world.evidence['original-dossier'].holder,'archivist');
      }
    }
    const game = input(text,true);
    addEvidence(game.state.v3.world,'original-dossier','reporter');
    assert.equal(resolve(game,ruling({operation})).actionResults![0].result.kind,'blocked');
  }
});

test('同轮争夺原件与裁决顺序无关，禁止虚假回执，下一轮可由一人领取', () => {
  const game = input('从箱中取出原件');
  game.actions.push({...game.actions[0],roleId:'reporter'});
  const claims = game.actions.map(({roleId})=>ruling({roleId, gainedEvidenceIds:['original-dossier'],
    learnedFactIds:['F7'], publicBeat:'拿到了原件', privateText:'拿到了原件'}));
  for (const pair of [claims,[...claims].reverse()]) {
    const result = resolve(game,...pair);
    assert(!result.state.v3!.world.evidence['original-dossier']);
    assert(!result.state.v3!.world.facts.F7);
    assert(!result.publicText.includes('拿到了原件'));
    assert(result.actionResults!.every(r=>r.result.kind==='blocked' && !r.result.text.includes('拿到')));
    const next = resolve({...game,state:result.state,turnNumber:2},claims[0],ruling({roleId:'reporter'}));
    assert.equal(next.state.v3!.world.evidence['original-dossier'].holder,'archivist');
  }
  const sole = resolve(game,claims[0],{...claims[1],outcome:'blocked'});
  assert.equal(sole.state.v3!.world.evidence['original-dossier'].holder,'archivist');
});

test('已被保管、移交或销毁的原件不能被模型重新发放', () => {
  for (const holder of ['reporter','window','police',null] as const) {
    const game = input('拿原件');
    const original = addEvidence(game.state.v3.world,'original-dossier','reporter');
    original.holder = holder;
    original.destroyed = !holder;
    const result = resolve(game,ruling({gainedEvidenceIds:['original-dossier']}));
    assert.equal(result.actionResults![0].result.kind,'blocked');
    assert.deepEqual(result.state.v3!.world.evidence['original-dossier'],original);
  }
});

const provider = (value: unknown) => ({
  baseUrl:'https://example.invalid',apiKey:'fixture',model:'fixture',
  fetch: async () => Response.json({choices:[{message:{content:JSON.stringify(value)}}]}),
});

test('模型输入携带确认位，拒绝重复的角色裁决，拦截旁白新造的身份信息', async () => {
  const row = ruling({operation:'police'});
  const game = input('报警',true);
  const valid = createV3Adjudicator({...provider(null), fetch: async (_, init) => {
    const payload = JSON.parse(JSON.parse(String(init?.body)).messages.at(-1).content);
    assert.equal(payload.actors[0].confirmed,true);
    return provider({entries:[row]}).fetch();
  }});
  assert.equal((await valid(game)).entries[0].operation,'police');
  const duplicate = createV3Adjudicator(provider({entries:[row,row]}));
  assert.equal((await duplicate(game)).entries.length,0);
  const narrator = createV3Narrator(provider({text:'周小满的联系方式写在纸上。'}));
  const line = await narrator({act:1,turn:1,publicBeats:['窗外下起了雨。'],isEnding:false});
  assert.equal(line.text,null);
  assert.equal(line.downgradeReason,'invalid_narration_output');
});

test('回合预算独立限制技术调用与语义修订，超限之前停止调用，不记录私密文本', async () => {
  const game = input('不可记录的私人行动');
  let calls = 0;
  const flow = reviewedTurn<string>('fixture',{
    judge:{role:'adjudicate',name:'test',async run({gate}) {
      for (let i=0;i<12;i++) {
        if (await gate({phase:'referee',number:i+1})===false)
          return {value:null,source:'fallback',downgradeReason:'attempt_denied'};
        calls++;
      }
      throw Error('missing gate');
    }},
    settle:(g)=>settleV3(g,'mock'),
  });
  const result = await flow.run(game,()=>true);
  assert.equal(calls,turnBudget.referee);
  assert.equal(result.trace?.revisions,0);
  assert.equal(result.mode,'fallback');
  assert.equal(result.downgradeReason,'attempt_denied');
  assert(!JSON.stringify(result.trace).includes(game.actions[0].text));
});

test('回合过期或模型不响应时使用本地规则', async () => {
  const game = input('核对封条');
  const flow = buildWorkflow({modelOptions:{...provider(null),fetch:async()=>new Promise<Response>(()=>{})}});
  const pipeline = flow.pipelineFor(game);
  const expired = await pipeline.run({...game,deadlineAt:Date.now()-1},()=>assert.fail('过期后不得请求模型'));
  assert.equal(expired.downgradeReason,'turn_deadline');
  const timed = await pipeline.run({...game,deadlineAt:Date.now()+80},()=>true);
  assert.equal(timed.mode,'fallback');
  assert.equal(timed.downgradeReason,'turn_deadline');
  assert.equal(timed.actionResults?.[0].result.degraded, true);
  assert.deepEqual(timed.state,pipeline.fallback(game,'turn_deadline').state);
});

test('本地降级与模型路径对明确指令采用一致的确认要求', () => {
  for (const text of ['提交原件','销毁原件','联系警方']) {
    for (const confirmed of [true,false]) {
      const g = input(text, confirmed);
      addEvidence(g.state.v3.world,'original-dossier','archivist');
      const world = settleV3(g,'fallback','provider_timeout').state.v3!.world;
      assert.equal(world.submitted,confirmed && text==='提交原件' ? 'original-dossier':null);
      assert.equal(world.policeCalled,confirmed && text==='联系警方');
      assert.equal(world.evidence['original-dossier'].destroyed,confirmed && text==='销毁原件');
    }
  }
});

test('模糊材料不能被当成原件，玩家保留其他证物', () => {
  for (const text of ['销毁那份敏感材料','我不销毁原件','如果销毁原件呢？','检查待销毁箱']) {
    assert.equal(archiveOperation(text),null);
    const game = input(text,true);
    addEvidence(game.state.v3.world,'original-dossier','archivist');
    for (const result of [resolve(game,ruling({operation:'destroy'})),settleV3(game,'mock')]) {
      assert.equal(result.state.v3!.world.evidence['original-dossier'].holder,'archivist');
    }
  }
});

test('查看联系页需要原件权限，私密事实不会传给同地点的队友', async () => {
  const { deterministicReview } = await import('../src/story/critique-rules.js');
  const game = input('查看联系页');
  const inspect = ruling({learnedFactIds:['F11']});
  assert(deterministicReview(game,[inspect]).violated);
  assert.equal(resolve(game,inspect).actionResults![0].result.kind,'blocked');
  addEvidence(game.state.v3.world,'original-dossier','archivist');
  assert(!deterministicReview(game,[inspect]).violated);
  const world = resolve(game,inspect).state.v3!.world;
  assert(world.knows.archivist?.includes('F11'));
  assert(!world.knows.reporter?.includes('F11'));
  assert.deepEqual(Object.values(world.facts.F11!.sources),[['archivist']]);
});

test('跨地点领取与代理签名都不能落实为世界变化或成功回执', () => {
  const remote = input('从库房拿原件');
  remote.state.v3.world.locations.archivist = 'archive';
  const afar = resolve(remote, ruling({ moveTo: 'vault', gainedEvidenceIds: ['original-dossier'],
    publicBeat: '已经取得原件', privateText: '原件交到了你手里' }));
  assert.equal(afar.state.v3!.world.locations.archivist, 'archive');
  assert.equal(afar.state.v3!.world.evidence['original-dossier'], undefined);
  assert.equal(afar.actionResults?.[0].result.kind, 'blocked');
  assert(!afar.publicText.includes('已经取得原件'));

  const proxy = input('我替记者在交接页签字', true);
  const model = resolve(proxy, ruling({
    gainedEvidenceIds: ['original-dossier'], publicBeat: '记者已签字', privateText: '签字成功',
  }));
  for (const result of [model, settleV3(proxy, 'fallback'), settleV3(proxy, 'mock')]) {
    assert.equal(result.actionResults?.[0].result.kind, 'blocked');
    assert(!result.publicText.includes('记者已签字'));
    assert.deepEqual(result.state.v3!.world.evidence, proxy.state.v3.world.evidence);
  }
});
