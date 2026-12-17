import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { recapSchema, roomsResponseSchema, type Recap } from '@night/shared';
import { GameStore } from '../src/store.js';
import { readAccounts } from '../src/auth.js';

const [target, file, replays] = process.argv.slice(2);
const remote = target.startsWith('https://') && target === process.env.PLAYTEST_ORIGIN && new URL(target).origin === target;
if (target.includes('://') && !remote) throw Error('Unknown server');
const db = remote ? undefined : new GameStore(target);
const expected = replays ? readdirSync(replays).filter(f=>f.endsWith('.json')).map(f=>
  JSON.parse(readFileSync(join(replays,f),'utf8')) as {room:string,recaps:Recap[]}) : [];
if(remote) assert.equal(new Set(expected.map(r=>r.room)).size,3);
const accounts = remote ? [] : readAccounts(file);
try {
 for(let i=0;i<4;i++){
   const username='test0'+(i+1);
   let token='';
   async function api(path:string,body?:object) {
     const res=await fetch(target+'/api/v1'+path,{redirect:'error',signal:AbortSignal.timeout(30000),
       method:body?'POST':'GET',headers:{'X-Zhixu-Client-Version':'1.4.0',
       ...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},
       body:body?JSON.stringify(body):undefined});
     if(!res.ok)throw Error(path+' '+res.status);
     if(res.status!==204)return res.json() as Promise<any>;
   }
   if(remote){
     const password=readFileSync(file,'utf8').split(/\r?\n/).map(s=>s.trim().split(/\s+/)).find(a=>a[0]===username)?.[1];
     assert(password);
     token=(await api('/auth/login',{username,password})).token;
     assert(token);
   } else assert(accounts.some(a=>a.id===username));
   try{
     const list=roomsResponseSchema.parse(db?{rooms:db.listRooms(username)}:await api('/rooms')).rooms;
     const rooms=list.filter(r=>r.phase==='ENDED'&&(!expected.length||expected.some(x=>x.room===r.id)));
     console.log(username,'visible',list.length,'matched',rooms.length);
     assert.equal(new Set(rooms.map(r=>r.scriptId)).size,3);
     for(const room of rooms){
       const r=recapSchema.parse(db?db.recap(room.id,username):await api('/rooms/'+room.id+'/recap'));
       assert(r.actions.length && r.epilogue && r.truth);
       const ref=expected.find(x=>x.room===room.id)?.recaps[i];
       if(ref){
         for(const k of ['role','turns','actions','epilogue','ending','truth','dynamicWorld','reveals'] as const)
           assert(JSON.stringify(r[k])===JSON.stringify(ref[k]),username+' '+room.id+' '+k);
         assert(r.turns.every(t=>t.ownFeedback && t.ownAction));
         assert(r.dynamicWorld?.events.some(q=>q.status==='completed'&&r.epilogue?.includes(q.title)));
       }
       console.log(username,room.id,r.scenarioTitle,r.actions[0].find(a=>a.userId===username)?.roleName,r.turns.length,r.ending.title,'PASS');
     }
   }finally{ if(token)await api('/auth/logout',{}); }
 }
}finally{db?.close()}
