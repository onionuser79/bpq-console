import {test} from 'node:test';import assert from 'node:assert/strict';import {SingleFlight} from './single-flight.mjs';
test('simultaneous mail readers share one native session and list, without caching stale results',async()=>{
 const flights=new SingleFlight();let opened=0,lists=0;const context=()=>flights.run('session',async()=>{await new Promise(r=>setTimeout(r,5));return ++opened;});const read=()=>flights.run('messages',async()=>{const key=await context();lists++;await new Promise(r=>setTimeout(r,5));assert.equal(key,opened);return [{id:lists}];});
 const results=await Promise.all([read(),read(),read(),read()]);assert.equal(opened,1);assert.equal(lists,1);assert.ok(results.every(v=>v===results[0]));await read();assert.equal(opened,2);assert.equal(lists,2);
});
test('failed metadata requests can retry and separate messages never share fields',async()=>{
 const flights=new SingleFlight();let attempts=0;const work=()=>flights.run(1,async()=>{attempts++;throw new Error('native offline');});await Promise.all([assert.rejects(work()),assert.rejects(work())]);assert.equal(attempts,1);await assert.rejects(work());assert.equal(attempts,2);assert.deepEqual(await Promise.all([flights.run(1,()=>({id:1})),flights.run(2,()=>({id:2}))]),[{id:1},{id:2}]);
});
test('writes invalidate pending reads without letting an old reader remove a newer operation',async()=>{
 const flights=new SingleFlight();let releaseOld,releaseNew;const old=flights.run('messages',()=>new Promise(r=>releaseOld=r));await Promise.resolve();flights.invalidate('messages');const current=flights.run('messages',()=>new Promise(r=>releaseNew=r));await Promise.resolve();releaseOld('before write');assert.equal(await old,'before write');assert.equal(flights.run('messages',()=>{throw new Error('duplicate reader');}),current);releaseNew('after write');assert.equal(await current,'after write');assert.equal(await flights.run('messages',()=> 'fresh'),'fresh');
});
