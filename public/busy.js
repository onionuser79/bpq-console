(() => {
 let pending=0,showTimer,hideTimer,shownAt=0,indicator;
 function mount(){
  if(indicator)return;
  indicator=document.createElement('div');indicator.className='bpq-busy';indicator.hidden=true;
  indicator.setAttribute('role','status');indicator.setAttribute('aria-live','polite');
  indicator.innerHTML='<span class="busy-orbit" aria-hidden="true"></span><span>Elaborazione BPQ</span><span class="busy-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
  document.body.append(indicator);
 }
 window.BPQBusy={
  start(){
   pending++;clearTimeout(hideTimer);
   if(pending===1){showTimer=setTimeout(()=>{if(!pending)return;mount();shownAt=Date.now();indicator.hidden=false;document.documentElement.classList.add('bpq-working');},300);}
   let finished=false;
   return ()=>{
    if(finished)return;finished=true;pending=Math.max(0,pending-1);
    if(pending)return;
    clearTimeout(showTimer);
    hideTimer=setTimeout(()=>{if(pending)return;if(indicator)indicator.hidden=true;document.documentElement.classList.remove('bpq-working');},Math.max(0,650-(Date.now()-shownAt)));
   };
  }
 };
})();
