import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ProgressiveMetadata} from './progressive-metadata.mjs';
const turn=()=>new Promise(resolve=>setImmediate(resolve));
test('message rows are available while optional metadata is blocked, without duplicate work',async()=>{
 let release;const gate=new Promise(resolve=>release=resolve),calls=[];
 const reader=new ProgressiveMetadata(async item=>{calls.push(item.id);await gate;return {receivedAt:'2026-10-17T07:00:00Z'};});
 const rows=[{id:1,subject:'Bulletin'},{id:2,subject:'Mail'}];
 assert.deepEqual(reader.enrich(rows),rows);await turn();assert.deepEqual(calls,[1]);
 assert.deepEqual(reader.enrich(rows),rows);release();for(let i=0;i<5;i++)await turn();
 assert.deepEqual(calls,[1,2]);assert.equal(reader.enrich(rows)[0].receivedAt,'2026-10-17T07:00:00Z');
 assert.equal(rows[0].receivedAt,undefined);
});
test('failed metadata can retry and deleted messages cannot repopulate the cache',async()=>{
 let attempts=0;const reader=new ProgressiveMetadata(async()=>{if(!attempts++)throw Error('BPQ starting');return {createdAt:'ready'};});
 reader.enrich([{id:3}]);for(let i=0;i<3;i++)await turn();reader.enrich([{id:3}]);for(let i=0;i<3;i++)await turn();assert.equal(reader.enrich([{id:3}])[0].createdAt,'ready');
 let release;const other=new ProgressiveMetadata(()=>new Promise(resolve=>release=resolve));other.enrich([{id:4}]);await turn();other.invalidate(4);release({createdAt:'stale'});for(let i=0;i<3;i++)await turn();assert.equal(other.values.has(4),false);
});
