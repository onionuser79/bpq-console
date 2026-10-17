(() => {
 const form=document.querySelector('#compose-form'),panel=document.createElement('section');panel.className='compose-attachments';panel.hidden=true;
 panel.innerHTML='<div class="compose-attachments-heading"><div><b>Allegati</b><small id="compose-file-total">0 / 64 KB</small></div><button type="button" class="secondary" id="compose-file-add">＋ Allega file</button></div><input id="compose-files" type="file" multiple hidden aria-label="Seleziona allegati"><div id="compose-file-list" class="compose-file-list"></div><p class="compose-file-help">Trascina qui i file oppure selezionali. Massimo 10 file e 64 KB complessivi. Via radio, i file piccoli riducono il tempo di collegamento.</p><p id="compose-file-error" class="error" role="alert"></p>';
 form.querySelector('.compose-help').before(panel);
 const scrollBody=document.createElement('div');scrollBody.className='compose-scroll-body';const heading=form.querySelector('.dialog-heading'),footer=form.querySelector('footer');
 while(heading.nextSibling&&heading.nextSibling!==footer)scrollBody.append(heading.nextSibling);heading.after(scrollBody);
 const input=panel.querySelector('input'),list=panel.querySelector('#compose-file-list');let files=[],sending=false;
 const total=()=>files.reduce((sum,item)=>sum+item.file.size,0);
 function render(){
  panel.hidden=!wlCompose;panel.querySelector('#compose-file-total').textContent=files.length+' / 10 · '+size(total())+' / 64 KB';panel.querySelector('#compose-file-add').disabled=sending||files.length>=10;input.disabled=sending;
  list.innerHTML=files.map((item,i)=>'<div class="compose-file"><span class="compose-file-icon">'+(item.url?'<img src="'+item.url+'" alt="">':'📎')+'</span><div><b data-no-i18n>'+esc(item.file.name)+'</b><small>'+size(item.file.size)+'</small></div><button type="button" class="compose-file-remove" data-remove-file="'+i+'" aria-label="Rimuovi allegato" '+(sending?'disabled':'')+'>×</button></div>').join('');
 }
 function add(incoming){
  if(sending)return;const candidate=[...incoming],error=panel.querySelector('#compose-file-error');error.textContent='';
  if(files.length+candidate.length>10){error.textContent='Massimo 10 allegati per messaggio';return;}
  if(total()+candidate.reduce((sum,file)=>sum+file.size,0)>64*1024){error.textContent='Allegati troppo grandi: massimo 64 KB complessivi';return;}
  const names=new Set(files.map(item=>item.file.name.toLowerCase()));
  for(const file of candidate){if(names.has(file.name.toLowerCase())){error.textContent='Nomi allegati duplicati: rinomina i file';return;}names.add(file.name.toLowerCase());}
  files.push(...candidate.map(file=>({file,url:/^image\/(png|jpeg|gif|webp)$/.test(file.type)?URL.createObjectURL(file):null})));render();
 }
 panel.querySelector('#compose-file-add').onclick=()=>input.click();input.onchange=()=>{add(input.files);input.value='';};
 list.onclick=e=>{const button=e.target.closest('[data-remove-file]');if(!button||sending)return;const [removed]=files.splice(Number(button.dataset.removeFile),1);if(removed.url)URL.revokeObjectURL(removed.url);panel.querySelector('#compose-file-error').textContent='';render();};
 for(const name of ['dragenter','dragover'])panel.addEventListener(name,e=>{e.preventDefault();if(!sending)panel.classList.add('dragging');});
 panel.addEventListener('dragleave',e=>{if(!panel.contains(e.relatedTarget))panel.classList.remove('dragging');});panel.addEventListener('drop',e=>{e.preventDefault();panel.classList.remove('dragging');add(e.dataTransfer.files);});
 window.bpqComposeAttachments={count:()=>files.length,reset(){files.forEach(item=>{if(item.url)URL.revokeObjectURL(item.url);});files=[];sending=false;input.value='';panel.querySelector('#compose-file-error').textContent='';render();},form(data){const textBytes=new TextEncoder().encode(String(data.text||'').replace(/\r?\n/g,'\r\n')).length;if(textBytes+total()>80*1024)throw new Error(BPQI18n.t('Testo e allegati superano 80 KB complessivi'));const payload=new FormData();for(const [key,value]of Object.entries(data))payload.set(key,value);for(const item of files)payload.append('files',item.file,item.file.name);return payload;},busy(value){sending=value;render();}};
 document.querySelector('#compose').addEventListener('cancel',e=>{if((form.elements.text.value||form.elements.subject.value||files.length)&&!bpqConfirm('Chiudere e scartare questa bozza?'))e.preventDefault();});
 document.addEventListener('bpq-languagechange',render);
})();
