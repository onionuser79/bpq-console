import {test} from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';import {EventEmitter} from 'node:events';
import os from 'node:os';import path from 'node:path';
import {PersistentMap} from './persistent-store.mjs';
import {SessionStore,SESSION_MS} from './sessions.mjs';
import {appendLog,installCrashLog,errorLogger,gitCommit} from './crash-log.mjs';
import {journalView,journalSession,slimSession} from './journal.mjs';
import {Forwarding,forwardingHistory,groupByPeer} from './forwarding.mjs';

const tmp=async t=>{const dir=await mkdtemp(path.join(os.tmpdir(),'bpqc-step3-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;};

test('persistent map survives a reload, writes atomically and starts empty on a corrupt file',async t=>{
 const dir=await tmp(t),file=path.join(dir,'m.json');
 const a=new PersistentMap(file,{delay:5});await a.ready;a.set(7,{x:1}).set('8',{x:2});await a.flush();
 const b=new PersistentMap(file);await b.ready;assert.deepEqual(b.get('7'),{x:1});assert.equal(b.size,2);
 assert.equal(b.retain(k=>k==='8'),true);await b.flush();
 const c=new PersistentMap(file);await c.ready;assert.deepEqual([...c.keys()],['8']);
 await writeFile(file,'{not json');const d=new PersistentMap(file);await d.ready;assert.equal(d.size,0);
 await writeFile(file,'[1,2]');const e=new PersistentMap(file);await e.ready;assert.equal(e.size,0);
});

test('sessions survive a restart, store only a token hash and honour expiry and validation',async t=>{
 const dir=await tmp(t),file=path.join(dir,'sessions.json');let now=1_000_000;
 const first=new SessionStore(file,{now:()=>now});await first.restore();
 const {token,session}=first.create({call:'N0CALL',name:'sysop'});const other=first.create({call:'N1CALL',name:'gone'});
 assert.equal(first.get(token),session);await first.flush();
 const raw=await readFile(file,'utf8');assert.ok(!raw.includes(token),'the cookie token must not be stored');assert.ok(raw.includes(session.csrf));
 const second=new SessionStore(file,{now:()=>now});
 assert.equal(await second.restore(async id=>id.name!=='gone'),1,'a user removed from BPQ is dropped');
 const restored=second.get(token);assert.equal(restored.call,'N0CALL');assert.equal(restored.csrf,session.csrf);
 assert.equal(second.get(other.token),null);assert.equal(second.get('ab'.repeat(32)),null);assert.equal(second.get(undefined),null);
 let closed=0;restored.terminal={close:()=>closed++};now+=SESSION_MS+1;
 assert.equal(second.get(token),null,'an expired session is refused');assert.equal(closed,1,'its terminal is closed');
 await second.flush();const third=new SessionStore(file,{now:()=>now});assert.equal(await third.restore(),0);
});

test('session sliding expiry is persisted lazily and logout removes the stored entry',async t=>{
 const dir=await tmp(t),file=path.join(dir,'s.json');let now=0;
 const store=new SessionStore(file,{now:()=>now});await store.restore();const {token}=store.create({call:'N0CALL',name:'u'});await store.flush();
 const before=(await readJson(file));now+=60000;store.get(token);assert.deepEqual(await readJson(file),before,'a one-minute slide does not rewrite the file');
 now+=11*60000;store.get(token);await store.flush();assert.ok(Object.values(await readJson(file))[0].expires>Object.values(before)[0].expires);
 store.delete(token);await store.flush();assert.deepEqual(await readJson(file),{});
});
const readJson=async f=>JSON.parse(await readFile(f,'utf8'));

test('crash log appends with timestamps, rotates and never throws',async t=>{
 const dir=await tmp(t),file=path.join(dir,'logs','console.log');
 appendLog(file,'hello\nworld');const text=await readFile(file,'utf8');assert.match(text,/^\d{4}-\d{2}-\d{2}T\S+ hello\n    world\n$/);
 await writeFile(file,'x'.repeat(1024*1024+10));appendLog(file,'after rotation');
 assert.match(await readFile(file,'utf8'),/after rotation/);assert.equal((await readFile(file+'.1','utf8')).length,1024*1024+10);
 assert.doesNotThrow(()=>appendLog(path.join(dir,'logs','console.log','not-a-dir','x.log'),'lost'));
});

test('fatal errors are logged before exit; rejections are logged without exiting',async t=>{
 const dir=await tmp(t),file=path.join(dir,'c.log'),proc=new EventEmitter();const exits=[];
 installCrashLog(file,{proc,exit:code=>exits.push(code)});
 proc.emit('unhandledRejection',new Error('late promise'));assert.deepEqual(exits,[]);
 proc.emit('uncaughtException',new Error('boom'));assert.deepEqual(exits,[1]);
 const text=await readFile(file,'utf8');assert.match(text,/unhandled rejection: Error: late promise/);assert.match(text,/FATAL uncaught exception: Error: boom/);
});

test('repeated request errors are logged once per window',async t=>{
 const dir=await tmp(t),file=path.join(dir,'e.log');let now=0;const log=errorLogger(file,{windowMs:1000,now:()=>now});
 assert.equal(log('GET /api/x',new Error('BPQ down')),true);assert.equal(log('GET /api/x',new Error('BPQ down')),false);
 assert.equal(log('GET /api/y',new Error('BPQ down')),true);now=1001;assert.equal(log('GET /api/x',new Error('BPQ down')),true);
});

test('git commit is read from loose and packed refs without git',async t=>{
 const dir=await tmp(t);await mkdir(path.join(dir,'.git','refs','heads'),{recursive:true});
 await writeFile(path.join(dir,'.git','HEAD'),'ref: refs/heads/main\n');assert.equal(gitCommit(dir),null);
 await writeFile(path.join(dir,'.git','packed-refs'),'# pack\n0123456789abcdef0123 refs/heads/main\n');assert.equal(gitCommit(dir),'0123456789ab');
 await writeFile(path.join(dir,'.git','refs','heads','main'),'fedcba9876543210\n');assert.equal(gitCommit(dir),'fedcba987654');
 await writeFile(path.join(dir,'.git','HEAD'),'aaaabbbbccccdddd\n');assert.equal(gitCommit(dir),'aaaabbbbcccc');
 assert.equal(gitCommit(path.join(dir,'missing')),null);
});

test('journal list view drops timelines, filters the period and is stable for 304',()=>{
 const now=Date.parse('2026-12-14T12:00:00Z'),mk=(id,daysAgo)=>({id,call:'N0CALL',startedAt:new Date(now-daysAgo*86400000).toISOString(),events:[{at:'x',text:'e'}],messages:[{direction:'RX'}],sources:['BBS'],txBytes:5});
 const snap={updatedAt:'changes',since:'2026-11-14',sessions:[mk('a',0.5),mk('b',3),mk('c',20)],stations:[],own:{},warnings:[],limited:false};
 const week=journalView(snap,'7',now);assert.deepEqual(week.sessions.map(s=>s.id),['a','b']);assert.equal(week.days,7);
 assert.equal(week.sessions[0].events,undefined);assert.equal(week.sessions[0].eventCount,1);assert.equal(week.sessions[0].messageCount,1);assert.equal(week.sessions[0].txBytes,5);
 assert.equal('updatedAt' in week,false);assert.deepEqual(journalView({...snap,updatedAt:'other'},'7',now),week);
 assert.equal(journalView(snap,'30',now).sessions.length,3);assert.equal(journalView(snap,'1',now).sessions.length,1);assert.equal(journalView(snap,'999',now).days,7);
 assert.equal(journalSession(snap,'c').events.length,1);assert.equal(journalSession(snap,'zz'),null);
 assert.deepEqual(slimSession({id:'x',events:undefined}),{id:'x',eventCount:0,messageCount:0});
});

const fwdFixture=`BBSForwarding :\n{\n N0AAA :\n {\n Enabled = 1;\n FwdInterval = 3600;\n ConnectScript = "C 5 N0AAA";\n };\n N0BBB :\n {\n Enabled = 1;\n FwdInterval = 3600;\n ConnectScript = "C 5 N0BBB";\n };\n};\nBBSUsers :\n`;
async function forwardingRig(t,opts={}){
 const root=await tmp(t);await mkdir(path.join(root,'BPQMailChat'));await mkdir(path.join(root,'Logs'));await writeFile(path.join(root,'BPQMailChat','BPQMail.cfg'),fwdFixture);
 const calls=[];let queued=3;
 const native=kind=>async(url,o)=>{calls.push([kind,url,o?.body]);await new Promise(r=>setTimeout(r,2));if(url==='/Mail/Status')return 'href=/Mail/FWD?k';if(url==='/Mail/FWD?k')return 'var Key = "k"';if(url.startsWith('/Mail/FwdDetails'))return `x - ${queued} Messages Queued`;return 'ok';};
 const f=new Forwarding({root,ports:[{id:5,driver:'TELNET'}]},native('fg'),()=>({}),{backgroundBpq:native('bg'),...opts});
 return {f,calls,setQueued:n=>{queued=n;}};
}

test('forwarding queue counts are cached and refreshed in the background',async t=>{
 const {f,calls,setQueued}=await forwardingRig(t,{queueTtl:50});
 const first=await f.snapshot();assert.deepEqual(first.profiles.map(p=>p.queued),[3,3],'the first load waits for real counts');
 assert.ok(calls.every(c=>c[0]==='bg'),'queue reads use background priority');assert.ok(first.queuesUpdatedAt);
 const n=calls.length;f.cached=null;setQueued(9);await f.snapshot();assert.equal(calls.length,n,'a fresh cache needs no BPQ request');
 await new Promise(r=>setTimeout(r,60));f.cached=null;const stale=await f.snapshot();assert.deepEqual(stale.profiles.map(p=>p.queued),[3,3],'a stale cache answers at once');
 await f.queueRefresh;f.cached=null;assert.deepEqual((await f.snapshot()).profiles.map(p=>p.queued),[9,9]);
});

test('a background queue refresh never lands between start FwdDetails and StartForward',async t=>{
 const {f,calls}=await forwardingRig(t,{queueTtl:0});
 await f.snapshot();calls.length=0;
 const refresh=f.refreshQueues(await f.profiles());const started=f.start('N0BBB');await Promise.all([refresh,started]);
 const writes=calls.filter(c=>c[1].startsWith('/Mail/FwdDetails')||c[1].startsWith('/Mail/FWDSave'));
 const i=writes.findIndex(c=>c[0]==='fg'&&c[2]==='N0BBB');assert.ok(i>=0);assert.deepEqual(writes[i+1].slice(0,3),['fg','/Mail/FWDSave?k','StartForward']);
 assert.equal(f.queuesAt,1,'counts read around a start stay stale whichever finishes first');
});

test('unreachable BPQ keeps the last queue counts and reports the error',async t=>{
 const {f}=await forwardingRig(t,{queueTtl:0});await f.snapshot();
 f.backgroundBpq=async()=>{throw new Error('down');};f.cached=null;f.queuesAt=1;await f.snapshot();await f.queueRefresh;f.cached=null;
 const s=await f.snapshot();assert.deepEqual(s.profiles.map(p=>p.queued),[3,3]);assert.match(s.errors.join(),/BPQ non disponibile/);
});

test('per-partner log index gives the same history as a full scan and re-reads only changed files',async t=>{
 const {f}=await forwardingRig(t);const logs=path.join(f.config.root,'Logs');
 const day1=['261212 10:00:00 |N0AAA Connecting to BBS N0AAA','261212 10:00:05 <N0AAA *** Connected to N0AAA','261212 10:00:06 |N0BBB Connecting to BBS N0BBB','noise line','261212 10:00:09 >N0AAA FQ','261212 10:00:10 |N0AAA N0AAA Disconnected'].join('\r\n');
 const day2=['261213 11:00:00 |N0BBB N0BBB Disconnected','261213 12:00:00 |N0AAA Connecting to BBS N0AAA','261213 12:01:00 <N0AAA Failure with N0AAA','261213 12:01:01 |N0AAA N0AAA Disconnected'].join('\n');
 await writeFile(path.join(logs,'log_261212_BBS.txt'),day1);await writeFile(path.join(logs,'log_261213_BBS.txt'),day2);await writeFile(path.join(logs,'other.txt'),'x');
 const full=await f.logs();for(const peer of ['N0AAA','N0BBB','NONE'])assert.deepEqual(forwardingHistory(await f.peerLog(peer),peer),forwardingHistory(full,peer));
 assert.deepEqual([...groupByPeer(day1).keys()],['N0AAA','N0BBB']);
 const cached=f.logFiles.get('log_261212_BBS.txt');await writeFile(path.join(logs,'log_261213_BBS.txt'),day2+'\n261213 13:00:00 |N0BBB Connecting to BBS N0BBB');
 const peers=await f.peerLogs();assert.equal(f.logFiles.get('log_261212_BBS.txt'),cached,'an unchanged file is not re-read');assert.equal(peers.get('N0BBB').length,3);
});
