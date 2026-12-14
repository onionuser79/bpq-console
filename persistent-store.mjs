import {readFile,writeFile,rename} from 'node:fs/promises';

// A small JSON map that survives a console restart (login sessions, message metadata).
// Writes are debounced and atomic (temporary file + rename), so a crash or a forced kill
// leaves either the previous or the new file, never half of one. A missing or corrupt file
// starts empty: everything stored here can be rebuilt, only more slowly.
export class PersistentMap {
 constructor(file,{delay=2000,mode=0o600}={}){
  this.file=file;this.delay=delay;this.mode=mode;this.map=new Map();this.timer=null;this.writing=Promise.resolve();
  this.ready=this.load();
 }
 async load(){
  try{const data=JSON.parse(await readFile(this.file,'utf8'));if(data&&typeof data==='object'&&!Array.isArray(data))for(const [k,v] of Object.entries(data))this.map.set(k,v);}
  catch{/* Missing or unreadable: start empty. */}
 }
 get size(){return this.map.size;}
 get(key){return this.map.get(String(key));}
 has(key){return this.map.has(String(key));}
 keys(){return this.map.keys();}
 entries(){return this.map.entries();}
 set(key,value){this.map.set(String(key),value);this.schedule();return this;}
 delete(key){const removed=this.map.delete(String(key));if(removed)this.schedule();return removed;}
 // Remove every entry the predicate rejects; one write for the whole pass.
 retain(keep){let changed=false;for(const [k,v] of this.map)if(!keep(k,v)){this.map.delete(k);changed=true;}if(changed)this.schedule();return changed;}
 schedule(){if(this.timer)return;this.timer=setTimeout(()=>{this.timer=null;this.flush().catch(()=>{});},this.delay);this.timer.unref?.();}
 flush(){
  clearTimeout(this.timer);this.timer=null;
  const body=JSON.stringify(Object.fromEntries(this.map)),tmp=this.file+'.tmp';
  this.writing=this.writing.catch(()=>{}).then(async()=>{await writeFile(tmp,body,{mode:this.mode});await rename(tmp,this.file);});
  return this.writing;
 }
}
