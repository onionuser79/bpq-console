import test from 'node:test';
import assert from 'node:assert/strict';
import {Chat} from './chat.mjs';

test('wrapped node lists stay out of chat, including seven character aliases and single trailing nodes',()=>{
 const chat=new Chat(async()=>({}));
 try{
  for(let i=0;i<3;i++){
   chat.line('90 Node(s)');chat.line('Here ALBCHT <- DM4CHT CHTMI');
   chat.line('TSVCHAT KTCHAT NPRCHT CAMCHT TVLCHT UTHCHT KYCHAT JTQSO OCGCHT GYBCHT');
   chat.line('Nodes via DM4CHT(5) - DM4CHT CHTMI');
   chat.line('TSVCHAT');
   chat.line('PBOCHT LNZCHT ONBBS ZTMCHT XTCCHT GYBCHT AGMCHT $RSACHAT LSECHT BSACHT');
   chat.line('$RSACHAT LSECHT BSACHT EKGCHT MJACHT #USECH CMNCHT #USWCH');
   chat.line('$RSACHAT');
   chat.line('IW2OHX : T');
   chat.line('Links Defined:');chat.line('DM4RW-4 Open RTT 1');chat.line('IW2OHX-5 Idle');
  }
  assert.deepEqual(chat.events.map(e=>[e.type,e.sender,e.text]),Array.from({length:3},()=>['message','IW2OHX','T']));
  assert.equal(chat.links.length,2);
  chat.line('IW2OHX : TSVCHAT KTCHAT NPRCHT');
  assert.equal(chat.events.at(-1).text,'TSVCHAT KTCHAT NPRCHT');
  chat.line('IW2OHX : $RSACHAT #USECH');
  assert.equal(chat.events.at(-1).text,'$RSACHAT #USECH');
 }finally{clearInterval(chat.timer);}
});

test('roster commands wait for replies to settle and disconnect cancels pending commands',async()=>{
 const chat=new Chat(async()=>({})),sent=[];chat.state='online';chat.socket={destroyed:false,write:s=>sent.push(s),end:s=>sent.push(s)};
 try{chat.roster();assert.deepEqual(sent,['/U\r\n']);chat.lastChatDataAt=Date.now()+500;await new Promise(r=>setTimeout(r,1300));assert.deepEqual(sent,['/U\r\n','/T\r\n']);chat.disconnect();await new Promise(r=>setTimeout(r,1300));assert.deepEqual(sent,['/U\r\n','/T\r\n','/QUIT\r\n']);}finally{clearInterval(chat.timer);clearTimeout(chat.commandTimer);}
});
