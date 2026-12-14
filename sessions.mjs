import {createHash,randomBytes} from 'node:crypto';
import {PersistentMap} from './persistent-store.mjs';

export const SESSION_MS=8*3600000;
// Sliding expiry is written back only when it has moved this far, not on every request.
const PERSIST_SLACK_MS=10*60000;
const digest=token=>createHash('sha256').update(String(token)).digest('hex');

// Login sessions that survive a console restart. The file holds only a SHA-256 of each
// cookie token, so reading it does not give a usable cookie. Live objects attached to a
// session (an open terminal) are never written and are closed when the session ends.
export class SessionStore {
 constructor(file,{now=Date.now}={}){this.now=now;this.store=new PersistentMap(file);this.live=new Map();this.ready=this.store.ready;}
 // isValid(identity) decides whether a stored login may still be used (e.g. the BPQ user
 // still exists); a rejected or expired entry is dropped.
 async restore(isValid=async()=>true){
  await this.store.ready;const now=this.now();
  for(const [key,s] of [...this.store.entries()]){
   let ok=false;try{ok=s&&s.expires>now&&typeof s.csrf==='string'&&await isValid({call:s.call,name:s.name});}catch{ok=false;}
   if(ok)this.live.set(key,{call:s.call,name:s.name,csrf:s.csrf,expires:s.expires});else this.store.delete(key);
  }
  return this.live.size;
 }
 create(identity){
  const token=randomBytes(32).toString('hex'),csrf=randomBytes(24).toString('hex'),key=digest(token);
  const session={call:identity.call,name:identity.name,csrf,expires:this.now()+SESSION_MS};
  this.live.set(key,session);this.persist(key,session);
  return {token,session};
 }
 get(token){
  if(!token)return null;const key=digest(token),s=this.live.get(key);
  if(s&&s.expires>this.now()){s.expires=this.now()+SESSION_MS;const stored=this.store.get(key);if(!stored||s.expires-stored.expires>PERSIST_SLACK_MS)this.persist(key,s);return s;}
  if(s)this.end(key);
  return null;
 }
 delete(token){if(token)this.end(digest(token));}
 sweep(){const now=this.now();for(const [key,s] of [...this.live])if(s.expires<now)this.end(key);}
 get size(){return this.live.size;}
 flush(){return this.store.flush();}
 end(key){this.live.get(key)?.terminal?.close();this.live.delete(key);this.store.delete(key);}
 persist(key,s){this.store.set(key,{call:s.call,name:s.name,csrf:s.csrf,expires:s.expires});}
}
