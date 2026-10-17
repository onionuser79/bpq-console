import {test} from 'node:test';
import assert from 'node:assert/strict';
import {manualRoutes} from './manual-forwarding.mjs';
import {radioProfile} from './winlink-radio.mjs';
import {reservePacketSlot,releasePacketSlot,renewPacketSlot} from './radio-slot.mjs';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';
test('dedicated KISS forwarding connects by native AX25 port without tuning or attaching the HF rig',()=>{
 const route={id:'N0TEST-VHF',peer:'N0TEST',port:3,frequencyMHz:144.825,mode:'FM',connectCall:'N0TEST-8',nativeKiss:true,controller:{independent:true,requestFile:'C:/radio/request.json',statusFile:'C:/radio/status.json'}};
 const config={ports:[{id:3,driver:'KISS'}],manualForwardingRoutes:[route]};
 assert.equal(manualRoutes(config)[0].script,'C 3 !N0TEST-8');
 assert.match(manualRoutes({...config,ports:[{id:3,driver:'UZ7HO'}]})[0].script,/^ATTACH 3\|RADIO/);
 const channel={call:'N0TEST',family:'Packet',dialHz:144950000};
 assert.equal(radioProfile({},channel,3,{nativeKiss:true}).ConnectScript,'C 3 !N0TEST');
 assert.match(radioProfile({},channel,3).ConnectScript,/^ATTACH 3\|RADIO/);
});
test('dedicated packet preparation accepts a fresh hardware bridge acknowledgement without querying the HF modem',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'dedicated-kiss-'));
 const controller={independent:true,requestFile:path.join(dir,'request.json'),statusFile:path.join(dir,'status.json')};
 const client={job:{},persist:async()=>writeFile(controller.statusFile,JSON.stringify({manualRequestId:client.job.controller.id,phase:'vhf',pttReady:true,frequency:144.825,at:new Date().toISOString(),independent:true,connections:1})),fwd:{bpq:async()=>assert.fail('Independent KISS must not query an external HF driver page')}};
 try{await reservePacketSlot(client,controller,144.825,3);assert.ok(client.job.controller.preparationMs>=0);const request=JSON.parse(await readFile(controller.requestFile));request.expiresAt=Date.now()+1000;await writeFile(controller.requestFile,JSON.stringify(request));await renewPacketSlot(client);assert.ok(JSON.parse(await readFile(controller.requestFile)).expiresAt>Date.now()+80000);await releasePacketSlot(client);await renewPacketSlot(client);assert.equal(JSON.parse(await readFile(controller.requestFile)).expiresAt,0);}finally{await rm(dir,{recursive:true,force:true});}
});
