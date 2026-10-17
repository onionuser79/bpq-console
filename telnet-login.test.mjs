import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {once} from 'node:events';
import {Terminal} from './terminal.mjs';
import {Chat} from './chat.mjs';
import {TelnetLogin} from './telnet-login.mjs';
import {parseConfig} from './config.mjs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn){for(let n=0;n<200&&!fn();n++)await sleep(10);assert.ok(fn(),'Expected Telnet state was not reached');}
async function fixture(t,Class,{login='Login:',password='Password:',reject=null,prompts={},brace=false}={}){
 const sockets=new Set(),commands=[];let lastBanner=0,chatAt=0;
 const server=net.createServer(socket=>{
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});
  socket.write(login.slice(0,2));setImmediate(()=>socket.write(login.slice(2)));
  let stage=0,buffer='';socket.on('data',chunk=>{
   buffer+=chunk;let end;while((end=buffer.indexOf('\r'))>=0){const line=buffer.slice(0,end);buffer=buffer.slice(end+1);commands.push(line);
    if(stage++===0)socket.write(password);
    else if(stage===2){
     socket.write('fixture-');setTimeout(()=>{
      if(socket.destroyed)return;socket.write('secret\r\n');
      if(reject){socket.write(reject);return;}
      socket.write('Custom station banner\r\n');
      setTimeout(()=>{if(!socket.destroyed){lastBanner=Date.now();socket.write(brace?'BOLHF:IW2OHX-15}':'IW2OHX-5 Idle\r\n');}},35);
     },20);
    }else if(line==='CHAT'){chatAt=Date.now();socket.write('[BPQChatServer-6.0]\r\n');}
   }
  });
 });server.listen(0,'127.0.0.1');await once(server,'listening');
 const client=new Class(async()=>({user:'fixture',password:'fixture-secret'}),{port:server.address().port,...prompts});
 t.after(async()=>{if(Class===Terminal)client.close();else{client.disconnect();clearInterval(client.timer);}for(const socket of sockets)socket.destroy();await new Promise(resolve=>server.close(resolve));});
 return {client,commands,get lastBanner(){return lastBanner},get chatAt(){return chatAt}};
}

for(const Class of [Terminal,Chat])for(const login of ['Username:','Login:','User:'])test(`${Class.name} accepts ${login} and a custom CTEXT without Welcome or a prompt`,async t=>{
 const f=await fixture(t,Class,{login});await f.client.connect();await until(()=>f.client.state==='online');
 assert.deepEqual(f.commands.slice(0,2),['fixture','fixture-secret']);
 const events=JSON.stringify(f.client.snapshot().events);assert.ok(!events.includes('fixture-secret'));assert.ok(!events.includes('fixture-'));
 if(Class===Chat){assert.ok(f.chatAt-f.lastBanner>=380);assert.ok(!events.includes('Custom station banner'));assert.ok(!events.includes('Idle'));}
 else assert.ok(events.includes('Custom station banner'));
});
test('terminal accepts a BPQ node prompt ending with a closing brace',async t=>{
 const {client}=await fixture(t,Terminal,{brace:true});await client.connect();await until(()=>client.state==='online');assert.ok(client.events.some(e=>e.text.includes('BOLHF:IW2OHX-15}')));
});
for(const Class of [Terminal,Chat])for(const reject of ['Login:','Password:','Invalid password'])test(`${Class.name} rejects a repeated credential prompt or explicit denial: ${reject}`,async t=>{
 const {client,commands}=await fixture(t,Class,{reject});await client.connect();await until(()=>client.state==='error');assert.equal(commands.includes('CHAT'),false);assert.ok(!JSON.stringify(client.snapshot()).includes('fixture-secret'));
});
test('both clients use literal configured prompts, including regex punctuation',async t=>{
 for(const Class of [Terminal,Chat]){
  const {client}=await fixture(t,Class,{login:'Identita [nodo]? ',password:'Chiave (accesso)? ',prompts:{loginPrompt:'Identita [nodo]?',passwordPrompt:'Chiave (accesso)?'}});
  await client.connect();await until(()=>client.state==='online');
 }
});
test('password echo alone and fragmented secret prefixes cannot confirm login or leak output',async()=>{
 const writes=[],socket={destroyed:false,write:s=>writes.push(s),destroy(){this.destroyed=true}},ready=[];
 const login=new TelnetLogin(socket,{user:'demo',password:'fixture-secret'},{},text=>ready.push(text));
 try{login.read('Login:');login.read('Password:');login.read('fixture-');await sleep(430);assert.equal(ready.length,0);login.read('secret\r\n');await sleep(430);assert.equal(ready.length,0);login.read('Custom banner');await sleep(430);assert.deepEqual(ready,['Custom banner']);}
 finally{login.close();}
});
test('closing during the banner prevents a delayed CHAT command',async t=>{
 const {client,commands}=await fixture(t,Chat);await client.connect();await until(()=>commands.includes('fixture-secret'));client.disconnect();await sleep(500);assert.equal(commands.includes('CHAT'),false);
});
test('Telnet prompts are read from the Telnet port only; PASSWORD is not a prompt',()=>{
 const cfg=parseConfig('PORT\nDRIVER=OTHER\nLOGINPROMPT=wrong\nENDPORT\nPORT\nDRIVER=Telnet.dll\nLOGINPROMPT=Identita [nodo]?\nPASSWORDPROMPT=Chiave (accesso)?\nPASSWORD=not-a-prompt\nENDPORT');
 assert.deepEqual(cfg.telnetPrompts,{loginPrompt:'Identita [nodo]?',passwordPrompt:'Chiave (accesso)?'});
});
