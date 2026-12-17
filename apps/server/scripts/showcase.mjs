import {existsSync,readFileSync as read,writeFileSync as write,mkdirSync,readdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {z} from 'zod';

const root=resolve(process.argv[2]||'output/phase8');
for(const f of ['reports','replays','showcase','screenshots'])mkdirSync(root+'/'+f,{recursive:true});
const save=(name,text)=>write(root+'/reports/'+name+'.md','# '+name+'\n\n'+text+'\n');
const sum=(list,fn)=>list.reduce((s,x)=>s+fn(x),0);
const ids=['line-two','midnight-archive','reunion'];
const picks=process.argv.slice(3);
const notes=existsSync(root+'/annotations.json')?JSON.parse(read(root+'/annotations.json','utf8')):{};
const games=[],runs=[];
for(const [index,id] of ids.entries()){
 const dir=root+'/traces/'+id;
 for(const f of readdirSync(dir).filter(x=>x.endsWith('.sqlite.jsonl')).sort()){
  const e=read(dir+'/'+f,'utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x));
  const all=k=>e.filter(x=>x.kind===k);
  const selected=f===(picks[index]||[3,4,2][index])+'.sqlite.jsonl';
  const requests=all('payload');
  const stats=pred=>{
   const usage=all('provider').filter(pred).map(x=>x.data.usage).filter(Boolean);
   const input=sum(usage,u=>u.prompt_tokens),output=sum(usage,u=>u.completion_tokens);
   return {calls:requests.filter(pred).length,input,output,total:input+output,receipts:usage.length};
  };
  const p=stats(x=>x.actor!=='engine'),s=stats(x=>x.actor==='engine');
  const m=all('settle').map(x=>x.data.monitor);
  const run={id,f,selected,p,s,rounds:m.length,ms:sum(m,x=>x.durationMs),elapsed:e.at(-1).at-e[0].at,
    fall:m.filter(x=>x.mode==='fallback').length,rev:sum(m,x=>x.revisions),memory:all('memory').length};
  runs.push(run);
  if(!selected)continue;
  const a=JSON.parse(read(dir+'/'+f.slice(0,-1)));
  const r=a.recaps[0],name=r.scenarioTitle.replaceAll(' ','');
  assert.equal(m.length,a.turn);
  assert.equal(a.recaps.length,4);
  assert(e.every((x,i)=>x.seq===i+1&&x.room===a.room));
  assert.equal(requests.length,all('request').length);
  for(const x of all('request')){
    const raw=e.find(y=>y.call===x.call&&y.kind==='provider')?.data.content;
    try{x.check=z.fromJSONSchema(x.data.schema).safeParse(JSON.parse(raw)).success?'通过':'未通过'}catch(err){x.check=err instanceof SyntaxError?'非 JSON 或无响应':'无法重检'}
  }
  for(let i=1;i<=a.turn;i++){
   const row=e.filter(x=>x.turn===i);
   const actions=row.find(x=>x.kind==='actions').data;
   assert.equal(actions.length,4);
   a.recaps.forEach((r,j)=>{
    assert.equal(r.turns[i-1].ownAction,actions[j].text);
    assert.equal(r.turns[i-1].text,row.find(x=>x.kind==='after').data[j].history.at(-1).text);
   });
  }
  write(root+'/replays/'+name+'.json',JSON.stringify(a,null,2));
  const [marks,note,question,key,reading]=notes[a.room]||[[],'新导入，尚未人工评分',name,[1,Math.ceil(m.length/2),m.length]];
  const score=sum(marks.map((v,i)=>v*[20,20,15,15,15,15][i]),x=>x)/10;
  const roles=a.players.map(p=>a.roles.find(x=>x.id===p.roleId));
  const quests=all('settle').at(-1).data.nextState.dynamic?.events||[];
  games.push({...run,name,room:a.room,roles,recaps:a.recaps,ending:r.ending,quests,marks,note,score,question,key,reading,e});
 }
}
assert.equal(games.length,3);
games.sort((a,b)=>b.score-a.score);
const summary=rows=>['p','s'].map(k=>['calls','input','output','total','receipts'].map(j=>sum(rows,r=>r[k][j])).join(' / ')).join(' ｜ ');
const perf='依次为请求数、输入、输出、合计 Token、用量回执数。分隔线左为模拟玩家，右为引擎。仅统计供应商回执，不推测缺失计费。耗时为结算监控累计和首末事件跨度，含并行调用。未取得合同单价与账单。\n\n'+
runs.map(r=>'- '+r.id+' / '+r.f+' '+(r.selected?'入选':'试跑')+' · '+r.rounds+' 轮 · '+summary([r])+' · '+r.ms+' / '+r.elapsed+' ms · 降级 '+r.fall).join('\n')+
'\n\n入选合计 '+summary(games)+'\n\n全部合计 '+summary(runs)+'\n\n'+games.map(g=>g.name+' · 引擎平均 '+Math.round(g.ms/g.rounds)+' ms · 修订 '+g.rev+' · 记忆 '+g.memory+' · 降级 '+g.fall+'/'+g.rounds).join('\n\n');
save('模型调用与性能分析',perf);
console.log(perf);
save('三局对局质量评估','人工评分，按协作、支线、连贯、记忆、审校与冲突、结局顺序，每项十分，权重 20/20/15/15/15/15%。优先展示高分场次。评价反映可讲解性，未做盲测。\n\n'+games.map(g=>'## '+g.name+' · '+g.score+' 分\n\n'+g.marks.join(' / ')+'。'+g.note+'\n\n'+g.quests.map(q=>q.title+'（'+q.status+'，'+q.participants.length+' 人）').join('、')+'\n\n'+g.ending.text).join('\n\n'));
const payload=JSON.stringify({games,runs},(k,v)=>['code','requestId','token','password','authorization','apiKey'].includes(k)?undefined:v);
assert(!/sk-[a-zA-Z0-9]{15,}|BEGIN [\w ]*PRIVATE KEY|Bearer [\w.-]{12,}/i.test(payload));
const html=read(new URL('./showcase.html',import.meta.url),'utf8');
write(root+'/showcase/织叙_多智能体叙事系统_实战展示.html',html.replace('DATA_GZIP',gzipSync(payload).toString('base64')));
import {fileURLToPath} from 'node:url';

// Public export uses only counts and durations. Never serialize trace objects here.
const metrics=ids.map(id=>{
 const game=games.find(g=>g.id===id);
 return Array.from({length:game.rounds},(_,i)=>{
  const events=game.e.filter(x=>x.turn===i+1);
  const count=k=>events.filter(x=>x.kind===k).length;
  const {monitor:m,nextState}=events.find(x=>x.kind==='settle').data;
  const quests=nextState.dynamic?.events||[];
  const values=[m.durationMs,count('memory'),m.revisions,Number(m.mode==='fallback'),
    quests.length,quests.filter(q=>q.status==='completed').length,
    sum(events.filter(x=>x.kind==='provider'),x=>x.data.usage?.total_tokens||0),
    ...['player','story_action|midnight_narrative_v3','consistency_critic_v3','scene|midnight_scene_v3','story_director','side_quest_critic','side_quest_progress'].map(names=>
      events.filter(x=>x.kind==='request'&&names.split('|').includes(x.data.name)).length)];
  assert(values.every(v=>Number.isSafeInteger(v)&&v>=0));
  assert.equal(sum(values.slice(7),v=>v),count('payload'));
  return values;
 });
});
const publicFile=fileURLToPath(new URL('../../../docs/phase8.html',import.meta.url));
const template=read(new URL('./public-showcase.html',import.meta.url),'utf8');
write(publicFile,template.replace('/*METRICS*/[]',JSON.stringify(metrics)));
