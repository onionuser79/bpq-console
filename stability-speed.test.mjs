import {test} from 'node:test';import assert from 'node:assert/strict';
import http from 'node:http';import net from 'node:net';import zlib from 'node:zlib';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {RadioPorts,snrValue,portsSince} from './radio-ports.mjs';
import {UpstreamQueue} from './upstream-queue.mjs';
import {AprsActivity} from './aprs-activity.mjs';
import {Monitor} from './monitor.mjs';
import {readCachedText,readCachedDerived} from './file-cache.mjs';
import {deliver,etagFor,acceptsGzip,MIN_COMPRESS_BYTES} from './http-delivery.mjs';

test('S/N text from BPQ becomes a number or null, never a string',()=>{
 assert.equal(snrValue('-8,2'),-8.2);assert.equal(snrValue('12.5'),12.5);assert.equal(snrValue('0'),0);
 for(const v of ['—','',' ',null,undefined,'n/a'])assert.equal(snrValue(v),null);
});

test('generic radio ports report numeric S/N so the panel can format it',async()=>{
 const config={radio:{id:1},radioPorts:[{id:1,driver:'VARA',name:'HF'},{id:2,driver:'SCSPactor',name:'Pactor'},{id:3,driver:'KISS',name:'VHF'}]};
 const pages={'/Node/Port?2':'<td>TNC State</td><td>Connected</td> S/N -8,2 Traffic Sent 5 RXed 7','/Node/Port?3':'<td>TNC State</td><td>Free</td>'};
 const control={snapshot:async()=>({supported:false,channels:[],txSuspended:false})};
 const ports=new RadioPorts(config,control,async url=>pages[url]||'',()=>({current:{available:true,snr:3}}));
 await ports.sample();
 const byId=id=>ports.state.ports.find(p=>p.id===id).current;
 assert.equal(byId(2).snr,-8.2);assert.equal(byId(2).lastSnr,-8.2);
 assert.equal(byId(3).snr,null);assert.equal(byId(3).lastSnr,null);
});

test('monitor ignores close events from a replaced socket',async t=>{
 const open=new Set();const server=net.createServer(socket=>{open.add(socket);socket.on('close',()=>open.delete(socket));socket.once('data',()=>socket.write('Connected to TelnetServer\r'));socket.on('error',()=>{});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const monitor=new Monitor(async()=>({user:'u',password:'p'}),{port:server.address().port});
 t.after(()=>{monitor.disconnect();clearInterval(monitor.timer);for(const s of open)s.destroy();return new Promise(r=>server.close(r));});
 await monitor.connect();
 const online=async()=>{for(let i=0;i<50&&monitor.state!=='online';i++)await new Promise(r=>setTimeout(r,20));return monitor.state;};
 assert.equal(await online(),'online');
 monitor.disconnect();await monitor.connect();
 assert.equal(await online(),'online');
 await new Promise(r=>setTimeout(r,100));
 assert.equal(monitor.state,'online','the old socket close must not mark the new session offline');
});

test('cached config text is re-read only when the file changes',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'cfg-cache-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'BPQ32.cfg');await writeFile(file,'NODECALL=N0AAA\n');
 let parses=0;const derive=text=>{parses++;return text.trim();};
 assert.equal(await readCachedDerived(file,'p',derive),'NODECALL=N0AAA');
 assert.equal(await readCachedDerived(file,'p',derive),'NODECALL=N0AAA');
 assert.equal(parses,1);
 await writeFile(file,'NODECALL=N0BBBB\n');
 assert.equal(await readCachedText(file),'NODECALL=N0BBBB\n');
 assert.equal(await readCachedDerived(file,'p',derive),'NODECALL=N0BBBB');
 assert.equal(parses,2);
 await assert.rejects(readCachedText(path.join(dir,'missing.cfg')));
});

test('Accept-Encoding parsing honours q=0',()=>{
 assert.equal(acceptsGzip('gzip, deflate, br'),true);assert.equal(acceptsGzip('br;q=1, gzip;q=0.5'),true);
 assert.equal(acceptsGzip('gzip;q=0'),false);assert.equal(acceptsGzip(''),false);assert.equal(acceptsGzip(undefined),false);assert.equal(acceptsGzip('identity'),false);
});

test('large JSON is gzipped, small replies are not, and a matching ETag answers 304',async t=>{
 const big=Buffer.from(JSON.stringify({rows:Array.from({length:500},(_,i)=>({id:i,text:'hello world '+i}))}));
 const small=Buffer.from('{"ok":true}');assert.ok(big.length>MIN_COMPRESS_BYTES&&small.length<MIN_COMPRESS_BYTES);
 const server=http.createServer((req,res)=>{const body=req.url==='/big'?big:small;deliver(res,200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-cache',ETag:etagFor(body)},body);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const get=(url,headers={})=>new Promise((resolve,reject)=>http.get({host:'127.0.0.1',port:server.address().port,path:url,headers},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({res,body:Buffer.concat(chunks)}));}).on('error',reject));
 const zipped=await get('/big',{'accept-encoding':'gzip'});
 assert.equal(zipped.res.headers['content-encoding'],'gzip');assert.equal(zipped.res.headers.vary,'Accept-Encoding');
 assert.ok(zipped.body.length<big.length/3);assert.deepEqual(zlib.gunzipSync(zipped.body),big);
 const raw=await get('/big');assert.equal(raw.res.headers['content-encoding'],undefined);assert.deepEqual(raw.body,big);
 const tiny=await get('/small',{'accept-encoding':'gzip'});assert.equal(tiny.res.headers['content-encoding'],undefined);assert.deepEqual(tiny.body,small);
 const again=await get('/big',{'accept-encoding':'gzip','if-none-match':zipped.res.headers.etag});
 assert.equal(again.res.statusCode,304);assert.equal(again.body.length,0);assert.equal(again.res.headers.etag,zipped.res.headers.etag);
 const changed=await get('/big',{'if-none-match':'W/"other"'});assert.equal(changed.res.statusCode,200);
});

test('interactive BPQ requests overtake queued background polling, one request at a time',async()=>{
 const queue=new UpstreamQueue(),order=[];let active=0,peak=0;
 const job=(name,ms)=>async()=>{active++;peak=Math.max(peak,active);order.push(name);await new Promise(r=>setTimeout(r,ms));active--;return name;};
 const all=[queue.run(job('bg1',30),{background:true}),queue.run(job('bg2',5),{background:true}),queue.run(job('bg3',5),{background:true})];
 await new Promise(r=>setTimeout(r,5));all.push(queue.run(job('click',5)));
 assert.deepEqual(await Promise.all(all),['bg1','bg2','bg3','click']);
 assert.deepEqual(order,['bg1','click','bg2','bg3']);assert.equal(peak,1);
 await assert.rejects(queue.run(async()=>{throw Error('down');}),/down/);
 assert.equal(await queue.run(async()=>'still serving'),'still serving');
});

const portConfig={radio:{id:1},radioPorts:[{id:1,driver:'VARA',name:'HF'},{id:2,driver:'SCSPactor',name:'Pactor'},{id:3,driver:'KISS',name:'VHF'}]};
const portControl={snapshot:async()=>({supported:false,channels:[],txSuspended:false})};
const portPages={'/Node/Port?2':'<td>TNC State</td><td>Connected</td> S/N 4 Traffic Sent 5 RXed 7','/Node/Port?3':'<td>nothing here</td>'};

test('port polling backs off offline ports and slow counters, and shares the sample in flight',async()=>{
 const calls=[];const ports=new RadioPorts({...portConfig,radioPortsStatsSeconds:60,radioPortsOfflineSeconds:60},portControl,async url=>{calls.push(url);await new Promise(r=>setTimeout(r,2));return portPages[url.split('&')[0]]||'';},()=>({current:{available:true}}));
 const [a,b]=await Promise.all([ports.sample(),ports.sample()]);assert.equal(a,b,'concurrent callers share one sample');
 const first=calls.length;assert.equal(calls.filter(u=>u.startsWith('/Node/Port?')).length,2);assert.equal(calls.filter(u=>u.startsWith('/Node/PortStats?')).length,3);
 await ports.sample();
 assert.deepEqual(calls.slice(first),['/Node/Port?2'],'only the live generic port is re-polled; offline port and counters wait');
 const offline=ports.state.ports.find(p=>p.id===3);assert.equal(offline.current.available,false);assert.equal(offline.history.length,2);
 assert.equal(await ports.fresh(60000),ports.state);
});

test('port polls send only new history samples after a valid cursor',async()=>{
 const ports=new RadioPorts(portConfig,portControl,async url=>portPages[url.split('&')[0]]||'',()=>({current:{available:true}}));
 for(let i=0;i<3;i++)await ports.sample();
 const state=ports.state;assert.equal(state.seq,3);
 const delta=portsSince(state,2);assert.equal(delta.full,false);
 for(const p of delta.ports){assert.equal(p.history.length,1);assert.equal(p.history[0].seq,3);}
 assert.equal(state.ports[0].history.length,3,'the delta must not trim the kept history');
 for(const cursor of [null,'x',0,-1,4,'2.5'])assert.equal(portsSince(state,cursor).full,true,String(cursor));
 assert.equal(portsSince({...state,seq:200},50).full,true,'cursor older than the window');
 assert.equal(portsSince(state,3).ports[0].history.length,0);
});

test('APRS activity sends only events newer than the cursor',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'aprs-delta-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const activity=new AprsActivity({radioPorts:[],sysop:{call:'N0AAA'},locator:'',monitorPort:null},dir,async()=>'',async()=>({}),{snapshot:async()=>({})});
 await activity.init;clearInterval(activity.timer);
 const packet=n=>({from:'N0B'+n,to:'APRS',path:'',body:'>hello '+n,type:'status',packet:'N0B'+n+'>APRS:>hello '+n,at:new Date(Date.now()+n*2000).toISOString(),direction:'RX',transport:'Radio',port:1});
 for(let i=1;i<=3;i++)activity.ingest(packet(i));
 const full=activity.snapshot();assert.equal(full.full,true);assert.equal(full.events.length,3);assert.equal(full.cursor,3);
 const delta=activity.snapshot('2');assert.equal(delta.full,false);assert.deepEqual(delta.events.map(e=>e.id),[3]);
 assert.equal(activity.snapshot('3').events.length,0);
 for(const cursor of ['0','9','x'])assert.equal(activity.snapshot(cursor).full,true,cursor);
});
