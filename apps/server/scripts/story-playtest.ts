import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { z } from 'zod';
import { buildServer } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { experiment, record } from '../src/story/experiment.js';
import { createModelClient, createModelResolver } from '../src/story/model.js';
import { archiveNeedsConfirmation, snapshotSchema, recapSchema, type RoomSnapshot } from '@night/shared';

const [file, script] = process.argv.slice(2);
if (!file || existsSync(file) || !['midnight-archive','line-two','reunion'].includes(script))
  throw Error('Use a new SQLite path and script id');
const dir = dirname(resolve(file));
mkdirSync(dir,{recursive:true});
const trace = file + '.jsonl';
const tracing = process.env.EXPERIMENT_TRACE === '1';
let room = '', turn = 0, seq = 0;
function sink(actor:string) {
  let parent: string | null = null;
  let call: string | null = null;
  return (kind:string, data:unknown) => {
    if (!tracing) return;
    if (kind === 'request') {
      parent = call;
      call = randomUUID();
    }
    appendFileSync(trace, JSON.stringify({seq:++seq, at:Date.now(), room, turn, actor, call, parent, kind, data})+'\n',{mode:0o600});
  };
}
const modelOptions = {
  baseUrl: 'https://api.deepseek.com', apiKey: process.env.OPENAI_API_KEY!, model:'deepseek-flash', jsonMode:'object' as const,
  fetch: async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
    record('payload', JSON.parse(String(init?.body)));
    const response = await fetch(url,init);
    if (tracing && response.ok) {
      const json = await response.clone().json() as any;
      record('provider',{model:json.model, usage:json.usage, content:json.choices?.[0]?.message?.content, finish:json.choices?.[0]?.finish_reason});
    } else if (!response.ok) record('http',response.status);
    return response;
  },
};
const decision = z.object({ talk:z.string().min(1).max(150), action:z.string().min(1).max(480),
  confirm:z.boolean(), investigation:z.string().max(200), questId:z.string(), operation:z.enum(['加入','调查','追查','无']) });
const styles=['理性取证，记录细节和前后差异','谨慎保密，追问矛盾并承担选择','主动组织合作，分配任务并公开合适的发现','怀疑试探，提出可证伪的实验'];
async function decide(v: RoomSnapshot, seat:number) {
  const self=v.players.find(p=>p.id===v.viewerId)!;
  const ctx={role:v.roles.find(r=>r.id===self.roleId), scene:v.scene, turn:v.turn, own:v.v3,
    recent:v.history.slice(-4), discussion:v.comments?.slice(-10), world:v.dynamicWorld};
  const player=createModelClient(modelOptions);
  let feedback = '';
  for(let i=1;i<=4;i++){
    const reply=await player().request('referee',i,{
      name:'player',schema:z.toJSONSchema(decision),maxCompletionTokens:550,
      instructions:'你正在扮演一个真实四人游戏中的角色。'+styles[seat]+'。只能用自己知道的事实，不得读心。用第一人称写一句自然具体的公开交流talk，回应队友，不泄密。action是本轮主行动，简洁可执行，优先达成自己的目标，别重复无效尝试。第一轮根据自己专长选择与其他人不同的细节，例如独立检查场景光线角度或物体磨损、折痕。只做一个有创造性的现场对照实验，提出可与同伴共同验证的具体方法。不要臆造装备，不替别人行动。主行动仅写自己做的事，配合要求只放talk中，尊重他人保管权。主行动控制在60字内。调查时具体落实所有验证步骤，不要只说准备，不推定结果。后续主动分享成果、推进主剧情，末段做出个人决定。不可逆选择由自己决定是否confirm，档案操作单独写报警、提交原件或销毁原件。另有独立免费调查机会：重点查看world.events，第一条active调查是共同目标。若尚未加入请用加入和对应id；已加入则严格逐项落实objective，避免转而调查别的东西。有可见活跃调查就积极加入，已加入者根据目标用“核对”或“比对”开头详细写出调查步骤到investigation，结合队友线索。可追查已完成调查。提供真实questId，没支线就operation无及空字符串。仅返回指定JSON。'
    },{...ctx, feedback});
    const parsed=decision.safeParse(parse(reply.content));
    record('decision',{ok:parsed.success,error:parsed.error?.issues});
    if(!parsed.success) continue;
    const d=parsed.data;
    const risky=v.scriptId==='midnight-archive'?archiveNeedsConfirmation(d.action):/刷票|离场|坦白|承认|拨动|公开/.test(d.action);
    if(risky && !d.confirm) {
      feedback='这项主行动会弹出确认提示。若确实决定执行，confirm填true。否则改写成不含刷票、离场、坦白、承认、拨动、公开等字眼的安全行动。';
      record('cancel',d.action);
      continue;
    }
    const event=v.dynamicWorld?.events.find(e=>e.id===d.questId);
    const joined=event?.participants?.includes(self.roleId!);
    let quest:string|undefined;
    if(event && d.operation!=='无') {
      if(event.status==='active' && !joined) quest='加入支线 #'+event.id;
      else if(event.status==='active' && d.investigation) quest='调查支线 #'+event.id+'：'+d.investigation;
      else if(event.followUp && d.operation==='追查') quest='追查支线 #'+event.id+'：'+(d.investigation||event.followUp);
    }
    return {talk:d.talk,text:d.action,confirmed:risky&&d.confirm,quest};
  }
  throw Error('Player decision unavailable '+seat);
}
function parse(text:string|null){try{return JSON.parse(text??'')}catch{return null}}
const password=randomUUID();
const hash=await hashPassword(password);
const accounts=Array.from({length:5},(_,i)=>{const id='test0'+(i+1);return {id,username:id,name:id,...hash}});
const {app,tick}=buildServer({accounts,mode:'llm',databasePath:file,automaticTicks:false,turnSeconds:300,
  modelOptions,resolveModel:createModelResolver(modelOptions)});
const ids=[0,1,2,3];
const tokens:string[]=[];
async function api(i:number,path:string,payload?:object){
  const res=await app.inject({method:payload?'POST':'GET',url:'/api/v1'+path,payload,
    headers:{'X-Zhixu-Client-Version':'1.4.0',...(tokens[i]?{authorization:'Bearer '+tokens[i]}:{})}});
  if(res.statusCode>=300) throw Error(path+' '+res.statusCode+' '+res.json().code);
  return res.json();
}
try{
  for(const i of ids) tokens[i]=(await api(i,'/auth/login',{username:accounts[i].id,password})).token;
  const created=await api(0,'/rooms',{capacity:4});
  room=created.id;
  const path='/rooms/'+room;
  const selected=await api(0,path+'/script',{scriptId:script});
  for(const i of ids.slice(1)) await api(i,'/rooms/join',{code:created.code});
  for(const i of ids) await api(i,path+'/role',{roleId:selected.roles[i].id});
  await api(0,path+'/start',{});
  const getViews=()=>Promise.all(ids.map(async i=>snapshotSchema.parse(await api(i,path))));
  let views=await getViews();
  while(views[0].phase==='COLLECTING'){
    turn=views[0].turn;
    const log=sink('engine');
    log('views',views);
    const actions=await Promise.all(ids.map(i=>experiment.run(sink(accounts[i].id),()=>decide(views[i],i))));
    log('actions',actions);
    for(const i of ids) await api(i,path+'/comments',{kind:'text',text:actions[i].talk,requestId:randomUUID()});
    await Promise.all(actions.map(({talk,...a},i)=>api(i,path+'/action',{...a,turn,requestId:randomUUID()})));
    await experiment.run(log,tick);
    views=await getViews();
    log('after',views);
    console.log(script,turn,views[0].phase,views[0].dynamicWorld?.events.map(e=>[e.title,e.status,e.participants?.length]));
  }
  if(views[0].phase!=='ENDED') throw Error('not settled');
  const recaps=await Promise.all(ids.map(async i=>recapSchema.parse(await api(i,path+'/recap'))));
  writeFileSync(file+'.json',JSON.stringify({room,script,turn,players:views[0].players,roles:views[0].roles,recaps}),{mode:0o600});
  console.log(room,recaps[0].ending);
} finally { await app.close(); }
