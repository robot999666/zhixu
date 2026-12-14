import { GameStore } from '../src/store.js';
import { readAccounts } from '../src/auth.js';
import { recapSchema, roomsResponseSchema } from '@night/shared';
import assert from 'node:assert/strict';
const db = new GameStore(process.argv[2]);
const accounts = readAccounts(process.argv[3]);
assert.equal(accounts.length,20);
try {
 for (const [i,account] of accounts.entries()) {
   assert.equal(account.username,'test'+String(i+1).padStart(2,'0'));
   assert.equal(account.id,account.username);
   const list=roomsResponseSchema.parse({rooms:db.listRooms(account.id)}).rooms;
   assert.equal(list.length,i<4?3:0);
   if(i<4) assert.equal(new Set(list.map(r=>r.scriptId)).size,3);
   for(const room of list) {
     assert.equal(room.phase,'ENDED');
     const recap=recapSchema.parse(db.recap(room.id,account.id));
     assert(recap.actions.length && recap.epilogue && recap.truth);
   }
 }
 console.log('Verified 20 accounts, three distinct recaps each for 01–04 and 16 empty lobbies');
} finally {db.close();}
