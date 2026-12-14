import {appendFileSync,statSync,renameSync,mkdirSync,readFileSync} from 'node:fs';
import path from 'node:path';

const MAX_BYTES=1024*1024;

// Synchronous on purpose: the last line before a crash must reach the disk before exit.
// One rotation (console.log -> console.log.1) caps the file at about 2 MB in total.
export function appendLog(file,line){
 try{
  mkdirSync(path.dirname(file),{recursive:true});
  try{if(statSync(file).size>MAX_BYTES)renameSync(file,file+'.1');}catch{/* first write */}
  appendFileSync(file,new Date().toISOString()+' '+String(line).replace(/\r?\n/g,'\n    ')+'\n');
 }catch{/* Logging must never take the console down. */}
}

// Records fatal errors before the process exits (the scheduled task's 5-minute watchdog
// restarts it) and unhandled rejections, which are logged but do not stop the server.
export function installCrashLog(file,{exit=code=>process.exit(code),proc=process}={}){
 proc.on('uncaughtException',error=>{appendLog(file,'FATAL uncaught exception: '+(error?.stack||error));exit(1);});
 proc.on('unhandledRejection',reason=>{appendLog(file,'unhandled rejection: '+(reason?.stack||reason));});
}

// Same request error repeated (BPQ down for an hour) is written once per window.
export function errorLogger(file,{windowMs=600000,now=Date.now}={}){
 const seen=new Map();
 return (where,error)=>{const message=String(error?.message||error),key=where+'|'+message,at=seen.get(key);if(at!==undefined&&now()-at<windowMs)return false;seen.set(key,now());if(seen.size>200)seen.delete(seen.keys().next().value);appendLog(file,where+': '+message);return true;};
}

// Commit the clone is on, read from .git without running git (not on PATH for the task).
export function gitCommit(dir){
 try{const head=readFileSync(path.join(dir,'.git','HEAD'),'utf8').trim();if(!head.startsWith('ref: '))return head.slice(0,12);
  const ref=head.slice(5);try{return readFileSync(path.join(dir,'.git',ref),'utf8').trim().slice(0,12);}
  catch{const packed=readFileSync(path.join(dir,'.git','packed-refs'),'utf8').split('\n').find(l=>l.endsWith(' '+ref));return packed?packed.slice(0,12):null;}}
 catch{return null;}
}
