import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {MessageReadState} from './message-read-state.mjs';

test('reading persists independently of delivery status, including concurrent opens',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'bpq-read-'));
 try{
  const file=path.join(dir,'read.json'),store=new MessageReadState(file);await store.ready;
  const first={id:1,from:'N0ABC',to:'N0TEST',subject:'Hello',status:'N'};
  const queued={...first,id:2};
  assert.equal(store.decorate([first])[0].read,false);
  await Promise.all([store.mark(first),store.mark(queued)]);
  const reloaded=new MessageReadState(file);await reloaded.ready;
  const results=reloaded.decorate([first,{...queued,status:'F'}]);
  assert.deepEqual(results.map(m=>[m.read,m.status]),[[true,'N'],[true,'F']]);
  assert.equal(first.read,undefined);
  assert.equal(reloaded.decorate([{...first,subject:'Different message'}])[0].read,false);
  assert.equal(reloaded.decorate([{...first,id:3,status:'Y'}])[0].read,true);
 }finally{await rm(dir,{recursive:true,force:true});}
});
