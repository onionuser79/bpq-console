import {test} from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import http from 'node:http';
import {spawn} from 'node:child_process';
import {applyStationGuard} from './config.mjs';
import {Forwarding,forwardingHistory,peerSessions} from './forwarding.mjs';

test('stationGuard off or absent leaves the configuration untouched',()=>{
 const saved={forwardingSchedules:[{peer:'N0AAA'}],manualForwardingRoutes:[{peer:'N0BBB'}],winlinkRadio:{catControl:true}};
 for(const s of [saved,{...saved,stationGuard:false}]){const r=applyStationGuard(s);assert.equal(r.saved,s);assert.deepEqual(r.guard,{enabled:false,ignored:[]});}
});

test('stationGuard drops self-started forwarding, profile rewrites and CAT, and names what it ignored',()=>{
 const saved={stationGuard:true,port:8090,forwardingSchedules:[{peer:'N0AAA'}],manualForwardingRoutes:[{peer:'N0BBB'}],winlinkRadio:{catControl:true,other:1}};
 const {saved:out,guard}=applyStationGuard(saved);
 assert.equal('forwardingSchedules' in out,false);assert.equal('manualForwardingRoutes' in out,false);
 assert.deepEqual(out.winlinkRadio,{catControl:false,other:1});assert.equal(out.port,8090);
 assert.deepEqual(guard,{enabled:true,ignored:['forwardingSchedules','manualForwardingRoutes','winlinkRadio.catControl']});
 assert.equal(saved.winlinkRadio.catControl,true,'the caller object is not mutated');
 assert.deepEqual(applyStationGuard({stationGuard:true,forwardingSchedules:[],winlinkRadio:{catControl:false}}).guard.ignored,[]);
 assert.throws(()=>applyStationGuard({stationGuard:'yes'}),/stationGuard/);
});

test('history cache matches a fresh parse, re-parses only changed partners and keeps status time-dependent',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'bpqc-guard-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const f=new Forwarding({root,ports:[]},async()=>'',()=>({}));
 const a=['261212 10:00:00 |N0AAA Connecting to BBS N0AAA','261212 10:00:05 <N0AAA *** Connected to N0AAA','261212 10:00:09 >N0AAA FQ','261212 10:00:10 |N0AAA N0AAA Disconnected'];
 const b=['261212 11:00:00 |N0BBB Connecting to BBS N0BBB'];
 const start=Date.parse('2026-12-12T11:00:00Z');
 assert.deepEqual(f.history('N0AAA',a,start),forwardingHistory(a.join('\n'),'N0AAA',start));
 assert.equal(f.history('N0BBB',b,start+60000)[0].status,'calling');
 const cachedA=f.histories.get('N0AAA').sessions,cachedB=f.histories.get('N0BBB').sessions;
 assert.equal(f.history('N0BBB',b,start+31*60000)[0].status,'unknown','an open session ages without a re-parse');
 assert.equal(f.histories.get('N0BBB').sessions,cachedB);
 const b2=[...b,'261212 11:00:04 <N0BBB *** Connected to N0BBB'];
 assert.equal(f.history('N0BBB',b2,start+60000)[0].status,'connected');assert.notEqual(f.histories.get('N0BBB').sessions,cachedB);
 f.history('N0AAA',a,start);assert.equal(f.histories.get('N0AAA').sessions,cachedA,'an unchanged partner is not parsed again');
 assert.equal('endedStatus' in f.history('N0AAA',a,start)[0],false);
 assert.deepEqual(peerSessions('','NONE'),[]);
});

test('server with stationGuard refuses APRS save, marks the page locked and reports the guard in deep health',async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'bpqc-guard-srv-'));
 const upstream=http.createServer((req,res)=>{res.end('BPQ Ports Comms State Connected to PACTOR TNC TNC State Free Mode PACTOR Channel State Clear');});
 await new Promise(r=>upstream.listen(0,'127.0.0.1',r));const httpPort=upstream.address().port,port=18993;
 const cfg=['NODECALL=N9DEMO-7','NODEALIAS=DEMO','PORT','PORTNUM=3','ID=PACTOR modem','DRIVER=SCSPACTOR','ENDPORT','PORT','PORTNUM=5','DRIVER=TELNET','HTTPPORT='+httpPort,'USER=admin,fixture,N9DEMO,sysop','ENDPORT'].join('\n');
 await fs.writeFile(path.join(tmp,'BPQ32.cfg'),cfg);
 await fs.writeFile(path.join(tmp,'console.config.json'),JSON.stringify({bpqRoot:tmp,httpPort,port,language:'en',stationGuard:true,forwardingSchedules:[{peer:'N0AAA'}],winlinkRadio:{catControl:true}}));
 const child=spawn(process.execPath,['server.mjs'],{cwd:process.cwd(),env:{...process.env,BPQ_ROOT:tmp,BPQ_CONSOLE_CONFIG:path.join(tmp,'console.config.json'),BPQ_CONSOLE_PORT:String(port),BPQ_CONSOLE_STATE_DIR:tmp},windowsHide:true,stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Server fixture timeout')),8000);child.stdout.once('data',()=>{clearTimeout(timer);resolve();});child.once('exit',code=>{clearTimeout(timer);reject(new Error('Server fixture exited '+code));});});
  const base='http://127.0.0.1:'+port;
  const login=await fetch(base+'/api/login',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({user:'admin',password:'fixture'})});assert.equal(login.status,200);
  const {csrf}=await login.json(),headers={Cookie:login.headers.get('set-cookie').split(';')[0]};
  const view=await fetch(base+'/api/aprs/settings',{headers});assert.equal(view.status,200);assert.equal((await view.json()).locked,true);
  const save=await fetch(base+'/api/aprs/settings',{method:'POST',headers:{...headers,Origin:base,'Content-Type':'application/json','X-CSRF-Token':csrf||''},body:'{}'});
  assert.equal(save.status,403);assert.match((await save.json()).error,/stationGuard/);
  assert.equal(await fs.readFile(path.join(tmp,'BPQ32.cfg'),'utf8'),cfg,'BPQ32.cfg is untouched');
  const health=await (await fetch(base+'/health?deep=1')).json();
  assert.deepEqual(health.guard,{enabled:true,ignored:['forwardingSchedules','winlinkRadio.catControl']});
  const log=await fs.readFile(path.join(tmp,'logs','console.log'),'utf8');assert.match(log,/stationGuard on: ignored forwardingSchedules, winlinkRadio\.catControl/);
 }finally{child.kill();await new Promise(r=>child.once('exit',r));await new Promise(r=>upstream.close(r));await fs.rm(tmp,{recursive:true,force:true});}
});
