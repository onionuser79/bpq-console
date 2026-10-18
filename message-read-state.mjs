import {readFile,writeFile,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Keep reading separate from BPQ delivery/forwarding flags.
export class MessageReadState {
 constructor(file){this.file=file;this.entries={};this.chain=Promise.resolve();this.ready=readFile(file,'utf8').then(text=>{this.entries=JSON.parse(text);}).catch(error=>{if(error.code!=='ENOENT')throw error;});}
 key(message){return createHash('sha256').update(JSON.stringify([message.id,message.from,message.to,message.subject])).digest('hex');}
 decorate(messages){return messages.map(message=>({...message,read:message.status==='Y'||Boolean(this.entries[this.key(message)]),readAt:this.entries[this.key(message)]||null}));}
 mark(message){const run=this.chain.then(async()=>{await this.ready;const key=this.key(message),at=this.entries[key]||new Date().toISOString();const entries={...this.entries,[key]:at};await writeFile(this.file+'.tmp',JSON.stringify(entries),'utf8');await rename(this.file+'.tmp',this.file);this.entries=entries;return {id:message.id,read:true,readAt:at};});this.chain=run.catch(()=>{});return run;}
}
