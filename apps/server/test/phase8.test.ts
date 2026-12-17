import assert from 'node:assert/strict';
import test from 'node:test';
import { chapter, scene } from '../src/story/editions.js';
import { initialStoryState, type EngineInput } from '../src/story/rules.js';
import { createStoryDirector } from '../src/story/side-quests.js';
import { advanceWorld, emptyWorld, worldView } from '../src/story/world.js';
import { retrieveMemory, resolveQuestRecall } from '../src/story/memory.js';
import { initialV3 } from '../src/story/v3-state.js';
import { guardArchiveRulings } from '../src/story/conflicts.js';

test('档案室四人同时领取无主原件，禁止先到者绕过竞争保护',()=>{
 const roles=['archivist','reporter','technician','volunteer'] as const;
 const v3=initialV3([...roles]);
 for(const id of roles)v3.world.locations[id]='vault';
 const actions=roles.map(roleId=>({roleId,text:'取出原件'}));
 const guards=guardArchiveRulings(v3.world,{actions,turnNumber:1,state:{...initialStoryState(),v3}},
   roles.map(roleId=>({roleId,source:'model',understood:'领取',outcome:'accept',publicBeat:'',privateText:'',
    gainedEvidenceIds:['original-dossier'],learnedFactIds:[],decision:null,moveTo:null,observation:null,irreversible:false})));
 assert.equal(guards.size,4);
 for(const guard of guards.values())assert.match(guard.text,/多人同时领取/);
});

for(const id of ['line-two','reunion'] as const)test(id+' · 生成、私密隔离、协作、追查、失败、过期和跨幕记忆',async()=>{
 const roles=id==='line-two'?['shen','lin','xu','zhao']:['zhou','xia','liu','yan'];
 const [actor,guest]=roles;
 const c=chapter(id,4);
 const plan={completion:'核对两处不同角度的格线',clue:'两条格线并不平行',followUp:'核对下一页格线'};
 const director=createStoryDirector({baseUrl:'https://example.invalid',model:'test',apiKey:'test',jsonMode:'schema',
   fetch:async(_,init)=>{
     const body=JSON.parse(String(init?.body)),name=body.response_format.json_schema.name;
     const data=JSON.parse(body.messages[1].content);
     const value=name==='story_director'?{quest:{title:data.prior?'后页的格线':'格线对照',objective:plan.completion,ttl:2,plan}}:
       name==='side_quest_progress'?{status:data.contributions.length===2?'complete':'failed'}:{violations:[]};
     return Response.json({choices:[{message:{content:JSON.stringify(value)}}]});
   }});
 async function run(turn:number,texts:string[],dynamic=emptyWorld()){
   const state={...initialStoryState(),chapter:c,dynamic};
   const input={turnNumber:turn,state,actions:roles.map((roleId,i)=>({roleId,text:texts[i]??null}))};
   const result=await director(input,{state,scene:scene(c),ending:null,privateClues:[],reveals:[],publicText:'',mode:'model',usage:null,downgradeReason:null},
     async()=>true,{pipeline:id,stages:[],requests:{referee:0,narration:0},revisions:0,rejected:[]});
   return advanceWorld(dynamic,turn,roles,result.commands);
 }
 const hidden=await run(1,['私下检查格线的角度']);
 assert.equal(worldView(hidden,guest)?.events.length,0);
 const active=await run(1,['核对格线的角度']);
 assert.equal(active.events[0].status,'active');
 const joined=advanceWorld(active,2,roles,[{op:'join',id:'quest-1',role:guest}]);
 const action='调查支线 #quest-1：核对格线方向';
 assert.equal((await run(3,[action],joined)).events[0].status,'failed');
 assert.equal(advanceWorld(joined,3,roles,[]).events[0].status,'expired');
 const input:EngineInput={turnNumber:3,state:{...initialStoryState(),chapter:c,dynamic:joined},actions:[],
   attempts:[{role:actor,text:'角度',turn:1,feedback:'私密失败原因'},{role:guest,text:'角度',turn:1,feedback:'别人秘密'}]};
 assert.equal(resolveQuestRecall(input,actor,'继续调查上次的事情')?.id,'quest-1');
 const done=await run(3,[action,action],joined);
 assert.equal(done.events[0].status,'completed');
 const next=await run(4,['追查支线 #quest-1：核对下一页格线'],done);
 assert.deepEqual(next.events[1].requires,['quest-1']);
 const later={...input,turnNumber:5,state:{...input.state,chapter:{...c,turn:5},dynamic:done}};
 const memory=JSON.stringify(retrieveMemory(later,actor,'格线角度','personal'));
 assert.match(memory,/私密失败原因/);
 assert.match(memory,/并不平行/);
 assert.doesNotMatch(memory,/别人秘密/);
 assert.doesNotMatch(JSON.stringify(retrieveMemory(later,actor,'角度','public')),/私密失败原因/);
 assert.equal((await run(id==='line-two'?11:15,['核对格线角度'])).events.length,0);
});
