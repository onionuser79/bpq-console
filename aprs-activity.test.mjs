import {test} from 'node:test';import assert from 'node:assert/strict';
import {parseRadioAprs,parseIsAprs,positionOf,parseNativeStations,AprsActivity} from './aprs-activity.mjs';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';import path from 'node:path';import os from 'node:os';
test('APRS monitor parsing separates RF RX/TX and excludes connected traffic and NET/ROM broadcasts',()=>{
 const rx=parseRadioAprs({text:'18:55:01R N0TEST>APBPQ1,WIDE1-1 Port=3 <UI R>:\n!4534.18N/00907.89E]Hello',at:'2026-10-17T18:55:01Z',direction:'RX'});assert.equal(rx.transport,'Radio');assert.equal(rx.port,3);assert.equal(rx.path,'WIDE1-1');assert.equal(rx.type,'position');
 assert.equal(parseRadioAprs({text:'18:55:01R N0TEST>NODES Port=4 <UI C> NODES broadcast\nROUTE',direction:'RX'}),null);assert.equal(parseRadioAprs({text:'18:55:01R N0TEST>N1PEER Port=3 <I>:\n!not-aprs',direction:'RX'}),null);
 const mic=parseRadioAprs({text:'18:55:01T N0TEST>TU3UU1,WIDE1-1 Port=3 <UI R>:\n`abc123',direction:'TX'});assert.equal(mic.type,'position');assert.equal(mic.direction,'TX');
});
test('APRS Internet log parsing never exposes login/passcodes and preserves real transport and date',()=>{
 assert.equal(parseIsAprs('18:00:00T user N0TEST pass 12345 vers BPQ','2026-10-17'),null);assert.equal(parseIsAprs('18:00:00R # server greeting','2026-10-17'),null);
 const p=parseIsAprs('18:00:01T N0TEST>APBPQ1,qAR,N0IGATE:>Online','2026-10-17');assert.equal(p.direction,'TX');assert.equal(p.transport,'Internet');assert.equal(p.at,'2026-10-17T18:00:01Z');assert.equal(p.type,'status');
});
test('positions use packet coordinates or native BPQ Mic-E decoding rather than callsign/locator guesses',()=>{
 const p=positionOf('!4534.18N/00907.89E]Hello');assert.ok(Math.abs(p.lat-45.5696667)<.000001);assert.ok(Math.abs(p.lon-9.1315)<.000001);assert.equal(positionOf('!4599.99N/00907.89E]Bad'),null);assert.equal(positionOf('`MicE'),null);
 const stations=parseNativeStations('A,45.5910,9.0718,N0TEST,TU3UT6&#44;WIDE1-1<br>`MicE<br>Last Heard: 18:56:06 on Port 3<br>,010D@,25\r\n|A,45.6000,9.2000,N1PEER,APRS<br>!position<br>Last Heard: 18:56:06 on Port 0<br>,010D@,5\r\n|',Date.parse('2026-10-17T18:57:00Z'));
 assert.equal(stations.length,2);assert.equal(stations[0].transport,'Radio');assert.equal(stations[0].position.lat,45.591);assert.equal(stations[0].lastAt,'2026-10-17T18:56:35.000Z');assert.equal(stations[1].transport,'Internet');
});
test('activity starts without changing APRS routing, tails native logs and restores its cursor without duplicating history',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'aprs-live-'));await mkdir(path.join(dir,'Logs'));const today=new Date().toISOString().slice(0,10),day=today.replaceAll('-','').slice(2);let logRequests=0;const config={root:dir,sysop:{call:'N0TEST'},locator:'JN45NN'},bpq=async()=>`A,45.5910,9.0718,N1PEER,APRS<br>!pos<br>Last Heard: 18:00:00 on Port 3<br>,010D@,5\r\n|H,45.569667,9.131500,\r\n|`;
 await writeFile(path.join(dir,'Logs','APRS_'+day+'.log'),'18:00:00T user N0TEST pass 12345\n18:00:01R N1PEER>APRS:>Hi\n');const a=new AprsActivity(config,dir,bpq,async()=>({}),{enableLogging:async()=>{logRequests++;}});
 let b;try{await a.start();assert.equal(logRequests,1);assert.equal(a.events.length,1);assert.equal(a.snapshot().stations[0].call,'N1PEER');assert.equal(a.snapshot().own.position.lon,9.1315);await a.readLog();assert.equal(a.events.length,1);const cache=JSON.parse(await readFile(a.file));assert.ok(!JSON.stringify(cache).includes('12345'));clearInterval(a.timer);clearInterval(a.monitor.timer);b=new AprsActivity(config,dir,bpq,async()=>({}),{enableLogging:async()=>{}});await b.init;await b.readLog();assert.equal(b.events.length,1);}finally{clearInterval(a.timer);clearInterval(a.monitor.timer);if(b){clearInterval(b.timer);clearInterval(b.monitor.timer);}await rm(dir,{recursive:true,force:true});}
});
test('cumulative APRS counters survive ring eviction, duplicate events and restart',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'aprs-counts-'));const config={root:dir,sysop:{call:'N0TEST'}};const a=new AprsActivity(config,dir,async()=>'',async()=>({}),{});let b;
 try{await a.init;for(let i=0;i<2005;i++)a.ingest({type:'status',packet:'N1TEST>APRS:>'+i,body:'>'+i,from:'N1TEST',at:new Date(i*2000).toISOString(),transport:'Radio',direction:'RX',port:3});a.ingest({...a.events.at(-1)});a.ingest({type:'status',packet:'N0TEST>APRS:>Hi',body:'>Hi',from:'N0TEST',at:new Date().toISOString(),transport:'Radio',direction:'TX',port:3});assert.equal(a.events.length,2000);assert.equal(a.snapshot().counts.radioRx,2005);assert.equal(a.snapshot().counts.radioTx,1);await a.sample();b=new AprsActivity(config,dir,async()=>'',async()=>({}),{});await b.init;assert.deepEqual(b.snapshot().counts,a.snapshot().counts);}finally{for(const instance of [a,b].filter(Boolean)){clearInterval(instance.timer);clearInterval(instance.monitor.timer);}await rm(dir,{recursive:true,force:true});}
});
