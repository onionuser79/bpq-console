// Return the native message list immediately; enrich optional fields serially.
export class ProgressiveMetadata {
 constructor(load){this.load=load;this.values=new Map();this.pending=new Map();this.running=false;this.generation=new Map();}
 enrich(items){
  const result=items.map(item=>({...item,...this.values.get(item.id)}));
  for(const item of items)if(!this.values.has(item.id)&&!this.pending.has(item.id))this.pending.set(item.id,{item,generation:this.generation.get(item.id)||0});
  if(!this.running&&this.pending.size){this.running=true;setImmediate(()=>this.drain());}
  return result;
 }
 invalidate(id){this.values.delete(id);this.pending.delete(id);this.generation.set(id,(this.generation.get(id)||0)+1);}
 async drain(){
  while(this.pending.size){
   const [id,job]=this.pending.entries().next().value;
   try{const fields=await this.load(job.item);if((this.generation.get(id)||0)===job.generation)this.values.set(id,fields);}catch{/* A later refresh retries unavailable metadata. */}
   if(this.pending.get(id)===job)this.pending.delete(id);
   await new Promise(resolve=>setImmediate(resolve));
  }
  this.running=false;
 }
}
