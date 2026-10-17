import {test} from 'node:test';import assert from 'node:assert/strict';
import {packetChannels,packetStats,RadioPorts} from './radio-ports.mjs';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
test('packet scan channels validate real frequencies, dwell, duplicates and input types',()=>{
 const channel={frequencyMHz:144.95,dwellSeconds:15,enabled:true};assert.equal(packetChannels([channel])[0].id,'144950000-FM');
 for(const rows of [[],[channel,channel],[{...channel,frequencyMHz:7.05}],[{...channel,dwellSeconds:0}],[{...channel,enabled:'false'}]])assert.throws(()=>packetChannels(rows));
 assert.equal(packetChannels([{...channel,frequencyMHz:433.5}])[0].mode,'FM');
 assert.deepEqual(packetStats('<td>L2 Frames Sent</td><td>5</td> L2 Frames Received 3 L2 Timeouts 1'),{txFrames:5,rxFrames:3,timeouts:1});
});
test('radio ports preserve independent policies and keep telemetry isolated, generic ports remain read-only',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'ports-')),file=path.join(dir,'request.json'),status=path.join(dir,'status.json');
 const channels=packetChannels([{frequencyMHz:144.95,dwellSeconds:15,enabled:true}]);
 const config={radio:{id:1},radioPorts:[{id:1,driver:'VARA',name:'HF'},{id:3,driver:'KISS',name:'VHF'},{id:5,driver:'PACTOR',name:'Other'}],radioPortsControl:{requestFile:file,ports:[{port:1,kind:'native'},{port:3,kind:'packet',statusFile:status,channels}]}};
 const global={supported:true,txSuspended:false,channels:[{id:'7050000-USB',enabled:true,frequencyMHz:7.05,mode:'USB',dwellSeconds:15}]};const control={txSuspended:false,snapshot:async()=>global,update:async d=>assert.equal(d.txSuspended,false)};
 const ports=new RadioPorts(config,control,async()=>'',()=>({current:{frequency:'7.050',available:true,sent:100,received:20}}));
 try{await writeFile(status,JSON.stringify({at:new Date().toISOString(),phase:'vhf',frequency:144.95,pttReady:true,connections:1,txBytes:50,rxBytes:15}));await ports.sample();assert.equal(ports.state.ports[0].current.frequency,'7.050');assert.equal(ports.state.ports[1].current.frequency,144.95);assert.equal(ports.state.ports[2].supported,false);
  await Promise.all([ports.update(1,{txSuspended:true,listening:true,channels:global.channels}),ports.update(3,{txSuspended:false,listening:false,channels})]);
  const saved=JSON.parse(await readFile(file));assert.equal(saved.ports[1].txSuspended,true);assert.equal(saved.ports[3].listening,false);assert.equal(ports.paused(3),true);assert.equal(ports.paused(5),false);
  await assert.rejects(ports.update(3,{txSuspended:false,listening:true,channels:channels.map(c=>({...c,enabled:false}))}));await assert.rejects(ports.update(5,{txSuspended:true,listening:false,channels}));
 }finally{await rm(dir,{recursive:true,force:true});}
});
