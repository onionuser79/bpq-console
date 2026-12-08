// BPQ's HTTP server is single-threaded, so requests stay strictly serial: one at a time.
// Interactive work (a sysop clicking) always runs before queued background polling, so a
// click waits for at most the one request already in flight instead of a whole poll cycle.
export class UpstreamQueue {
 constructor(){this.interactive=[];this.background=[];this.running=false;}
 run(work,{background=false}={}){
  return new Promise((resolve,reject)=>{(background?this.background:this.interactive).push({work,resolve,reject});this.pump();});
 }
 get depth(){return {interactive:this.interactive.length,background:this.background.length,running:this.running};}
 pump(){
  if(this.running)return;
  const job=this.interactive.shift()||this.background.shift();if(!job)return;
  this.running=true;
  Promise.resolve().then(job.work).then(job.resolve,job.reject).finally(()=>{this.running=false;this.pump();});
 }
}
