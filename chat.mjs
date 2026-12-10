import net from 'node:net';
import {StringDecoder} from 'node:string_decoder';
import {TelnetText,TelnetLogin} from './telnet-login.mjs';

export function parseUser(line){const m=line.match(/^([A-Z0-9]+(?:-\d+)?)\s+at\s+(\S+)\s+(.+?),\s*(.*?)\s+\[([^\]]+)\] Idle for (\d+) seconds/i);return m?{call:m[1],node:m[2],name:m[3],qth:m[4],topic:m[5],idle:Number(m[6])}:null;}
export class Chat {
 constructor(credentials,options={}){this.options=options;this.call=options.call||'';this.credentials=credentials;this.state='offline';this.events=[];this.seq=0;this.users=[];this.topics=['General'];this.links=[];this.topic='General';this.lastAccess=Date.now();this.timer=setInterval(()=>{if(this.state==='online'&&Date.now()-this.lastAccess>120000)this.disconnect();else if(this.state==='online'&&Date.now()-this.lastRoster>30000)this.roster()},10000);this.timer.unref();}
 event(type,text,sender=null,to=null){this.events.push({id:++this.seq,type,text,sender,to,at:new Date().toISOString()});if(this.events.length>300)this.events.shift();}
 snapshot(){this.lastAccess=Date.now();return {state:this.state,events:this.events,users:this.users,topics:this.topics,links:this.links,topic:this.topic,call:this.call};}
 async connect(){
 if(this.state==='connecting'||this.socket&&!this.socket.destroyed)return this.snapshot();this.state='connecting';
 let credentials;try{credentials=await this.credentials();}catch{this.state='error';throw new Error('Credenziali Telnet BPQ non disponibili');}
 if(this.state!=='connecting')return this.snapshot();clearTimeout(this.commandTimer);this.commandTimer=null;this.commandQueue=[];this.lastCommandAt=0;this.lastChatDataAt=0;this.users=[];this.links=[];this.events=[];this.section='';this.stage=0;this.buffer='';this.decoder=new StringDecoder('utf8');
 const socket=net.createConnection({host:'127.0.0.1',port:this.options.port||8100});this.socket=socket;socket.setNoDelay(true);const telnet=new TelnetText(b=>socket.write(b));socket.setTimeout(15000);
 this.login=new TelnetLogin(socket,credentials,this.options,()=>{if(this.socket!==socket)return;this.stage=3;this.buffer='';this.write('CHAT');});
 socket.on('timeout',()=>{if(this.state!=='online')socket.destroy(new Error('Timeout di accesso chat'));});
 socket.on('error',e=>{if(this.socket!==socket)return;this.state='error';this.event('system','Chat non disponibile: '+e.message)});
 socket.on('close',()=>{if(this.socket!==socket)return;this.login?.close();if(this.state!=='error')this.state='offline';this.event('system','Disconnesso dalla chat')});
 socket.on('data',chunk=>{if(this.socket!==socket)return;const text=this.decoder.write(telnet.read(chunk)).replace(/\x1b\[[0-9;]*m/g,'');
 if(this.stage<3){this.login.read(text);return;}
 this.lastChatDataAt=Date.now();this.buffer+=text.replace(/\r\n/g,'\n').replace(/\r/g,'\n');const lines=this.buffer.split('\n');this.buffer=lines.pop();for(const line of lines)this.line(line.trim());});
 this.lastAccess=Date.now();return this.snapshot();}

 line(line){if(!line)return;if(line.includes('[BPQChatServer-')){this.state='online';this.socket.setTimeout(0);this.event('system','Connesso alla chat come '+this.call);setTimeout(()=>{if(this.state==='online')this.roster()},1000);return;}
 if(/Already connected/i.test(line)){this.event('system','BPQ ha rilevato una precedente sessione. Se la connessione si chiude, premi Connetti.');return;}
 if(/Disconnected from Stream/i.test(line)){this.socket?.end();return;}
 const count=line.match(/^(\d+) Station\(s\) connected:/);if(count){this.users=[];this.remaining=Number(count[1]);this.section='users';return;}
 const user=parseUser(line);if(user){this.users=this.users.filter(u=>u.call!==user.call);this.users.push(user);if(user.call===this.call)this.topic=user.topic;this.remaining--;if(this.remaining<=0)this.section='';return;}
 if(line==='Active Topics are:'){this.topics=[];this.section='topics';return;}
 if(/^\d+ Node\(s\)|^Here |^User [A-Z0-9-]+|^Links Defined:/.test(line)){if(line==='Links Defined:'){this.section='links';this.links=[]}else this.section=/^(?:\d+ Node\(s\)|Here )/.test(line)?'nodes':'';return;}
 if(this.section==='topics'){if(/^[A-Za-z0-9_-]+$/.test(line)&&line!==this.call){this.topics.push(line);}return;}
 if(this.section==='links'){const m=line.match(/^([A-Z0-9]+(?:-\d+)?)\s+(Open|Connect failed|Connecting|Closed|Idle)(.*)$/i);if(m){this.links.push({call:m[1],state:m[2],detail:m[3].trim()});return;}this.section='';}
 if(/^Nodes via /.test(line)){this.section='nodes';return;}
 if(this.section==='nodes'&&/^[A-Z0-9#$][A-Z0-9#$_-]{0,31}(?:\s+[A-Z0-9#$][A-Z0-9#$_-]{0,31})*$/.test(line))return;
 if(/^[A-Z0-9-]+ Chat Server|^Type \/h|^Bringing up links|^This may take|^The \/p|^[A-Z0-9]{1,6}:/.test(line))return;
 const message=line.match(/^(?:\d{2}:\d{2}(?::\d{2})?\s+)?(?:<|\[)?([A-Z0-9]*\d[A-Z0-9]*(?:-\d+)?)(?:>|\])?\s*(?:\([^)]*\))?[: ]+(.+)$/);
 this.event(message?'message':'system',message?message[2]:line,message?message[1]:null);}
 write(text){
  this.commandQueue??=[];this.commandQueue.push(text);this.flushCommands();
 }
 flushCommands(){
  if(this.commandTimer||!this.commandQueue?.length)return;
  const socket=this.socket;
  if(!socket||socket.destroyed){this.commandQueue=[];return;}
  const delay=Math.max(0,1200-(Date.now()-(this.lastCommandAt||0)),500-(Date.now()-(this.lastChatDataAt||0)));
  if(delay){this.commandTimer=setTimeout(()=>{this.commandTimer=null;if(this.socket===socket)this.flushCommands();else this.commandQueue=[];},delay);this.commandTimer.unref();return;}
  socket.write(this.commandQueue.shift()+'\r\n');this.lastCommandAt=Date.now();this.flushCommands();
 }
 roster(){if(this.commandQueue?.length)return;this.lastRoster=Date.now();this.write('/U');this.write('/T');this.write('/P');}
 send(text,to=''){if(this.state!=='online')throw new Error('Connettiti alla chat prima di scrivere');if(typeof text!=='string'||!text.trim()||text.length>500||/[\r\n\x00-\x1f]/.test(text)||text.trim().startsWith('/'))throw new Error('Scrivi un messaggio su una sola riga, massimo 500 caratteri');if(to&&!/^[A-Z0-9]*\d[A-Z0-9]*(?:-\d+)?$/i.test(to))throw new Error('Nominativo non valido');this.write(to?'/S '+to.toUpperCase()+' '+text:text);this.event('message',text,this.call,to?to.toUpperCase():null);this.lastAccess=Date.now();}
 changeTopic(name){if(this.state!=='online')throw new Error('Chat non connessa');if(!/^[A-Za-z0-9_-]{1,24}$/.test(name))throw new Error('Nome stanza non valido');this.write('/T '+name);this.topic=name;this.event('system','Stanza selezionata: '+name);setTimeout(()=>this.state==='online'&&this.roster(),800);}
 disconnect(){clearTimeout(this.commandTimer);this.commandTimer=null;this.commandQueue=[];this.login?.close();if(this.socket&&!this.socket.destroyed){this.socket.end('/QUIT\r\n');}this.state='offline';}
}
