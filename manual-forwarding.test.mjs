import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';
import {ManualForwarding,manualRoutes} from './manual-forwarding.mjs';
import {Forwarding} from './forwarding.mjs';
import {rawProfile,profilePayload} from './winlink-radio.mjs';
const original={ConnectScript:'ATTACH 1|RADIO 14.122 USB|C N0TEST-8',Enabled:'1',FwdInterval:'3600',FWDNewImmediately:'1',HRoutes:'WW',HRoutesP:'WW',RequestReverse:'1'};
const text=fields=>'BBSForwarding : { N0TEST : { '+Object.entries(fields).map(([k,v])=>`${k} = "${v}";`).join(' ')+' } }';
const route={id:'N0TEST-VHF',peer:'N0TEST',port:3,frequencyMHz:144.825,mode:'DATA-FM',connectCall:'N0TEST-8'};
test('manual routes validate radio ports and expose the alternate DATA-FM script',()=>{
 const config={ports:[{id:3,driver:'UZ7HO'}],manualForwardingRoutes:[route]};
 assert.equal(manualRoutes(config)[0].script,'ATTACH 3|RADIO 144.825000 DATA-FM|PAUSE 2|C N0TEST-8');
 for(const bad of [{port:2},{connectCall:'BAD|CALL'},{id:'N0TEST'},{frequencyMHz:NaN}])assert.throws(()=>manualRoutes({...config,manualForwardingRoutes:[{...route,...bad}]}));
 assert.throws(()=>manualRoutes({...config,ports:[{id:3,driver:'TELNET'}]}));
 assert.deepEqual(manualRoutes({ports:[]}),[]);
});
test('native KISS routes can enter a node application after connecting',()=>{
 const config={ports:[{id:3,driver:'KISS'}],manualForwardingRoutes:[{...route,nativeKiss:true,controller:{independent:true,requestFile:path.resolve('request.json'),statusFile:path.resolve('status.json')}}]};
 assert.equal(manualRoutes(config)[0].script,'C 3 !N0TEST-8');
 const applicationRoute={...config.manualForwardingRoutes[0],connectCall:'N0TEST-15',application:'BBS'};
 assert.equal(manualRoutes({...config,manualForwardingRoutes:[applicationRoute]})[0].script,'C 3 !N0TEST-15|PAUSE 3|BBS');
 for(const application of ['BBS|BYE','BBS\r\nBYE','',' BBS',null])assert.throws(()=>manualRoutes({...config,manualForwardingRoutes:[{...applicationRoute,application}]}));
 assert.throws(()=>manualRoutes({...config,manualForwardingRoutes:[{...applicationRoute,nativeKiss:false}]}));
});
test('manual HF forwarding keeps digital USB and has no implicit controller or timer',()=>{
 const config={ports:[{id:1,driver:'VARA'}],manualForwardingRoutes:[{id:'N0TEST-HF',peer:'N0TEST',connectCall:'N0TEST-8',port:1,frequencyMHz:14.115,mode:'PKTUSB'}]};
 const [r]=manualRoutes(config);assert.equal(r.script,'ATTACH 1|RADIO 14.115000 PKTUSB|PAUSE 2|C N0TEST-8');assert.equal(r.controller,undefined);
 assert.throws(()=>manualRoutes({...config,manualForwardingRoutes:[{...config.manualForwardingRoutes[0],mode:'PKTUSB|PTT'}]}));
});
test('manual forwarding shares the queue, disables timers only during use and restores the exact HF profile',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'manual-fwd-'));await mkdir(path.join(dir,'BPQMailChat'));const file=path.join(dir,'BPQMailChat','BPQMail.cfg');await writeFile(file,text(original));
 const config={root:dir,ports:[{id:1,driver:'VARA'},{id:3,driver:'UZ7HO'}],manualForwardingRoutes:[route]};let client,starts=0,occupied=false;
 const fw=new Forwarding(config,async(url,opts)=>{
  if(url==='/Mail/Status')return `href=/Mail/FWD?fixture <option value=1>${occupied?'Connected':'Idle'}</option>`;
  if(url.startsWith('/Mail/FWD?'))return 'var Key = "fixture"';
  if(url.startsWith('/Mail/FWDSave')){if(opts.body==='StartForward')starts++;else await writeFile(file,text(opts.body===profilePayload(original)?original:client.job.temporary));}
  return 'ok';
 },()=>({available:true,at:Date.now(),active:false,connecting:false}));fw.logs=async()=>'';
 client=new ManualForwarding(config,dir,fw);let prepared=0;client.prepare=async()=>{prepared++;assert.equal(rawProfile(await readFile(file,'utf8'),'N0TEST').Enabled,'0');};
 try{
  await client.init;const [row]=client.profiles([{call:'N0TEST',queued:7,history:[],configured:true,enabled:true,interval:3600}]);
  assert.equal(row.queued,7);assert.equal(row.enabled,false);assert.equal(row.manualOnly,true);assert.equal(row.interval,0);assert.ok(row.script.includes('RADIO 144.825000 DATA-FM'));assert.equal(starts,0);
  occupied=true;await assert.rejects(client.startRoute(route.id),/sessioni BBS/);assert.equal(prepared,0);occupied=false;
  const prepare=client.prepare;client.prepare=async()=>{throw Error('Modem non pronto');};
  await assert.rejects(client.startRoute(route.id),/Modem non pronto/);assert.equal(starts,0);assert.equal(client.job.restoring,false);assert.equal(fw.lockedPeers.has('N0TEST'),false);assert.deepEqual(rawProfile(await readFile(file,'utf8'),'N0TEST'),original);client.prepare=prepare;
  await client.startRoute(route.id);assert.equal(starts,1);assert.equal(prepared,1);assert.equal(client.job.temporary.HRoutes,'WW');assert.equal(client.job.temporary.FWDNewImmediately,'0');assert.equal(client.job.temporary.ConnectScript,manualRoutes(config)[0].script);
  await assert.rejects(fw.start('N0TEST'),/Inoltro manuale/);await assert.rejects(client.startRoute(route.id),/già in corso/);
  client.job.startedAt=new Date(Date.now()-60000).toISOString();await client.tick();
  assert.equal(client.job.restoring,false);assert.deepEqual(rawProfile(await readFile(file,'utf8'),'N0TEST'),original);assert.equal(fw.lockedPeers.has('N0TEST'),false);
 }finally{clearInterval(client.timer);await rm(dir,{recursive:true,force:true});}
});

test('a manual VHF session occupies one route and reserves its HF partner',()=>{
 const client={job:{peer:'N0TEST',channel:{id:'N0TEST-VHF'},original,startedAt:'2026-10-16T22:00:00Z',restoring:true},config:{ports:[{id:1,driver:'VARA'}]},profiles:()=>[{call:'N0TEST-VHF',active:true}]};
 const rows=ManualForwarding.prototype.displayProfiles.call(client,[{call:'N0TEST',active:true,history:[{startedAt:'2026-10-16T22:00:01Z'}]}]);
 assert.equal(rows.filter(p=>p.active).length,1);assert.equal(rows[0].port,1);assert.equal(rows[0].reservedBy,'N0TEST-VHF');assert.equal(rows[0].history.length,0);
});
