import {test} from 'node:test';import assert from 'node:assert/strict';
import http from 'node:http';import net from 'node:net';import zlib from 'node:zlib';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {RadioPorts,snrValue} from './radio-ports.mjs';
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
