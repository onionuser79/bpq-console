(()=>{
 const section=$('#aprs'),form=$('#aprs-form'),heading=form.querySelector('.page-heading');section.prepend(heading);$('#aprs-save').setAttribute('form','aprs-form');
 const tabs=document.createElement('div');tabs.className='aprs-view-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Viste APRS');tabs.innerHTML='<button role="tab" aria-selected="true" data-aprs-view="activity">Attività</button><button role="tab" aria-selected="false" data-aprs-view="config">Configurazione</button>';heading.after(tabs);
 const pane=document.createElement('section');pane.className='aprs-activity-pane';pane.innerHTML='<div class="aprs-activity-toolbar"><span id="aprs-live-state" class="tag">Collegamento…</span><select id="aprs-source" aria-label="Origine APRS"><option value="Radio">Radio</option><option value="">Radio + Internet</option><option value="Internet">Internet</option></select><select id="aprs-direction" aria-label="Direzione APRS"><option value="">RX + TX</option><option value="RX">RX</option><option value="TX">TX</option></select><input id="aprs-search" type="search" placeholder="Cerca nominativo o testo…" aria-label="Cerca APRS"><button class="secondary" id="aprs-activity-pause">Pausa vista</button><button class="secondary" id="aprs-activity-refresh">↻ Aggiorna</button></div><div class="aprs-activity-kpis" id="aprs-activity-kpis"></div><div class="aprs-map-layout"><article class="card aprs-map-card"><header><div><h2>Stazioni ricevute</h2><span id="aprs-map-count"></span></div><div class="aprs-map-actions"><button class="secondary" id="aprs-map-fit" aria-pressed="false" title="Inquadra il gruppo più denso, ignorando le stazioni isolate">Centra stazioni</button><button class="secondary" id="aprs-map-local" aria-pressed="true">Zona locale · 30 km</button></div></header><div id="aprs-station-map" aria-label="Mappa stazioni APRS"></div><footer><span class="aprs-legend radio">Radio</span><span class="aprs-legend internet">Internet</span><span class="aprs-legend own">La tua stazione</span></footer></article><aside class="card aprs-stations-card"><header><h2>Ultime ricezioni</h2></header><div id="aprs-received-stations"></div></aside></div><article class="card aprs-traffic-card"><header><h2>Traffico APRS</h2><span id="aprs-traffic-count"></span></header><div class="aprs-traffic-scroll"><table class="aprs-traffic-table"><thead><tr><th>Data e ora</th><th>Direzione</th><th>Trasporto</th><th>Da → A</th><th>Tipo / pacchetto</th></tr></thead><tbody id="aprs-traffic-rows"></tbody></table></div><footer><details><summary>Dettagli del registro</summary><p id="aprs-traffic-scope"></p></details></footer></article><div class="aprs-activity-status" id="aprs-activity-status" role="status"></div>';
 tabs.after(pane);let view='activity',data=null,loading=false,starting=false,paused=false,map=null,layers=null,markers=new Map(),ownMarker=null,fitted=false,selected=null,selectedEvent=null;
 const snapshots=new WeakMap();
 function markup(selector,html){const el=$(selector);if(snapshots.get(el)===html)return;snapshots.set(el,html);el.innerHTML=html;}
 const time=t=>t?new Date(t).toLocaleString(BPQI18n.locale(),{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—';
 const type=t=>({position:'Posizione',message:'Messaggio',status:'Stato',object:'Oggetto APRS',weather:'Meteo',telemetry:'Telemetria','third-party':'Messaggio inoltrato',query:'Richiesta'}[t]||t);
 const source=()=>$('#aprs-source').value,query=()=>$('#aprs-search').value.trim().toUpperCase();
 const stations=()=>data?.stations.filter(s=>(!source()||s.transport===source()||source()==='Radio'&&s.heardRadio)&&(!query()||(s.call+' '+s.status+' '+s.lastBody).toUpperCase().includes(query())))||[];
 function setView(next){view=next;form.hidden=next!=='config';pane.hidden=next!=='activity';$('#aprs-save').hidden=next!=='config';tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.aprsView===next)));if(next==='activity'&&page==='aprs'){start();requestAnimationFrame(()=>map?.invalidateSize({pan:false}));}}
 tabs.onclick=e=>{const next=e.target.closest('[data-aprs-view]')?.dataset.aprsView;if(next)setView(next);};
 function symbolIcon(position,transport='Radio'){
  const info=window.BPQAprsSymbols.decode(position),html=window.BPQAprsSymbols.html(position);
  return L.divIcon({className:'aprs-station-icon '+(transport==='Own'?'own':transport==='Radio'?'radio':'internet'),html,iconSize:[32,32],iconAnchor:[16,16],popupAnchor:[0,-17]});
 }
 const symbolKey=(s)=>JSON.stringify([s.position?.symset,s.position?.symbol,s.transport]);
 function symbolDetail(position){const info=window.BPQAprsSymbols.decode(position);return info?esc(info.name)+' · <code>'+esc(info.code)+'</code>'+(info.overlay?' · '+BPQI18n.t('Sovrapposizione')+' '+esc(info.overlay):''):BPQI18n.t('Simbolo non disponibile');}
 function stationDescription(s){
  const packet=window.BPQAprsPacket.decode(s.lastBody||''),parts=[];
  if(packet.format)parts.push(packet.format==='APRS'?BPQI18n.t('Posizione APRS'):packet.format);
  if(packet.speedKmh!==null)parts.push(packet.speedKmh+' km/h');
  if(packet.course!==null)parts.push(packet.course+'°');
  if(packet.altitudeM!==null)parts.push(BPQI18n.t('Quota')+' '+packet.altitudeM+' m');
  if(packet.device)parts.push(packet.device);
  const status=window.BPQAprsPacket.decode(s.status||'').comment;
  return [parts.join(' · '),status||packet.comment].filter(Boolean).join('\n');
 }
 function rawPacket(s){return s.lastBody?'<details class="aprs-raw-packet"><summary>'+BPQI18n.t('Pacchetto originale')+'</summary><pre>'+esc(s.lastBody.replace(/[\x00-\x1f\x7f-\x9f]/g,c=>String.fromCharCode(92)+'x'+c.charCodeAt(0).toString(16).padStart(2,'0')))+'</pre></details>':'';}
 function popup(s){return '<div class="aprs-map-popup"><b>'+esc(s.call)+'</b><span class="aprs-symbol-detail">'+symbolDetail(s.position)+'</span><span>'+esc(s.transport)+(s.port?' · Port '+s.port:'')+'</span><span>'+esc(time(s.lastAt))+'</span><span>'+s.position.lat.toFixed(5)+', '+s.position.lon.toFixed(5)+'</span><p>'+esc(stationDescription(s))+'</p>'+rawPacket(s)+'<small>'+esc(s.path||'')+'</small></div>';}
 function initMap(){if(map||!window.L)return;map=L.map('aprs-station-map',{zoomControl:true,scrollWheelZoom:true}).setView([25,0],2);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors · <a href="/vendor/aprs-symbols/README.md" target="_blank" rel="noopener">APRS symbols © OH7LZB</a>'}).addTo(map);layers=L.layerGroup().addTo(map);if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{if(page==='aprs'&&view==='activity')map.invalidateSize({pan:false});}).observe($('#aprs-station-map'));}
 const validPosition=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
 function distanceKm(a,b){
  const rad=Math.PI/180,lat=(b.lat-a.lat)*rad,lon=(b.lon-a.lon)*rad;
  const h=Math.sin(lat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(lon/2)**2;
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
 }
 function densePositions(points,own){
  // A fixed neighbourhood prevents chains of scattered stations from expanding the fit.
  points=points.filter(validPosition);let best=[],center=null,tie=Infinity;
  for(const candidate of points){
   const nearby=points.filter(p=>distanceKm(candidate,p)<=100);
   const rank=validPosition(own)?distanceKm(candidate,own):nearby.reduce((n,p)=>n+distanceKm(candidate,p),0);
   if(nearby.length>best.length||nearby.length===best.length&&rank<tie){best=nearby;center=candidate;tie=rank;}
  }
  if(validPosition(own)&&(!center||distanceKm(center,own)<=100))best.push(own);
  return best;
 }
 function localBounds(position,radiusKm=30){
  const latDelta=radiusKm/6371*180/Math.PI,lat=position.lat;
  const lonDelta=Math.abs(lat)+latDelta>=90?180:Math.asin(Math.sin(radiusKm/6371)/Math.cos(lat*Math.PI/180))*180/Math.PI;
  return [[Math.max(-90,lat-latDelta),position.lon-lonDelta],[Math.min(90,lat+latDelta),position.lon+lonDelta]];
 }
 function mapPreset(local){$('#aprs-map-local').setAttribute('aria-pressed',String(local));$('#aprs-map-fit').setAttribute('aria-pressed',String(!local));}
 function fit(){
  if(!map)return;
  const positions=densePositions(stations().map(s=>s.position),data?.own.position);
  if(positions.length){map.fitBounds(L.latLngBounds(positions.map(p=>[p.lat,p.lon])),{padding:[38,38],maxZoom:13});mapPreset(false);}
 }
 function fitLocal(){
  if(!map||!validPosition(data?.own.position))return;
  map.fitBounds(L.latLngBounds(localBounds(data.own.position)),{padding:[20,20]});mapPreset(true);fitted=true;
 }
 function renderMap(){
  if(page!=='aprs'||view!=='activity')return;
  initMap();if(!map)return;$('#aprs-map-local').disabled=!validPosition(data?.own.position);$('#aprs-map-local').title=BPQI18n.t(validPosition(data?.own.position)?'Inquadra un raggio di 30 km dalla tua stazione':'Posizione della tua stazione non disponibile');
  const list=stations(),visible=new Set();
  for(const s of list){
   if(!s.position)continue;
   visible.add(s.call);
   const point=[s.position.lat,s.position.lon],html=popup(s);
   let marker=markers.get(s.call);
   if(!marker){
    marker=L.marker(point,{title:s.call,alt:s.call,icon:symbolIcon(s.position,s.transport)})
     .bindTooltip(esc(s.call),{direction:'top',offset:[0,-6]})
     .bindPopup(html,{autoPan:false});
    marker.on('click',()=>{selected=s.call;renderStations();});
    marker.symbolKey=symbolKey(s);marker.addTo(layers);markers.set(s.call,marker);
   }else{
    const current=marker.getLatLng();
    if(current.lat!==point[0]||current.lng!==point[1])marker.setLatLng(point);
    if(marker.symbolKey!==symbolKey(s)){marker.setIcon(symbolIcon(s.position,s.transport));marker.symbolKey=symbolKey(s);}
    if(marker.getPopup().getContent()!==html)marker.setPopupContent(html);
   }
  }
  for(const [call,marker]of markers)if(!visible.has(call)){layers.removeLayer(marker);markers.delete(call);}
  const own=data?.own;
  if(own?.position){
   const point=[own.position.lat,own.position.lon],label=esc(own.call)+' · '+BPQI18n.t('La tua stazione');
   if(!ownMarker){ownMarker=L.marker(point,{title:own.call,alt:own.call,icon:symbolIcon(own.position,'Own')}).bindTooltip(label).addTo(layers);ownMarker.symbolKey=symbolKey(own);}
   else{if(ownMarker.symbolKey!==symbolKey(own)){ownMarker.setIcon(symbolIcon(own.position,'Own'));ownMarker.symbolKey=symbolKey(own);}const current=ownMarker.getLatLng();if(current.lat!==point[0]||current.lng!==point[1])ownMarker.setLatLng(point);if(ownMarker.getTooltip().getContent()!==label)ownMarker.setTooltipContent(label);}
  }else if(ownMarker){layers.removeLayer(ownMarker);ownMarker=null;}
  $('#aprs-map-count').textContent=visible.size+' '+BPQI18n.t('sulla mappa')+' · '+(list.length-visible.size)+' '+BPQI18n.t('senza posizione');
  if(!fitted&&(visible.size||own?.position)){if(validPosition(own?.position))fitLocal();else fit();fitted=true;}
 }
 function renderStations(){const list=stations();markup('#aprs-received-stations',list.map(s=>'<button data-aprs-station="'+esc(s.call)+'" class="aprs-received-station '+(s.call===selected?'selected':'')+'"><span><span class="aprs-list-symbol">'+window.BPQAprsSymbols.html(s.position)+'</span><b>'+esc(s.call)+'</b><i class="aprs-source-dot '+s.transport.toLowerCase()+'"></i></span><small>'+esc(s.transport)+(s.port?' · Port '+s.port:'')+' · '+esc(time(s.lastAt))+'</small><small class="aprs-symbol-detail">'+symbolDetail(s.position)+'</small><p>'+esc((stationDescription(s)||'—').slice(0,170))+'</p>'+(!s.position?'<small>Senza posizione</small>':'')+'</button>').join('')||'<p class="empty">Nessuna stazione ricevuta con questi filtri.</p>');}
 function render(){if(!data)return;const events=data.events.filter(e=>(!source()||e.transport===source())&&(!$('#aprs-direction').value||e.direction===$('#aprs-direction').value)&&(!query()||(e.packet+' '+e.from).toUpperCase().includes(query()))).slice().reverse();
  $('#aprs-live-state').textContent=paused?'Vista in pausa':data.monitor==='online'?'● APRS in tempo reale':'Monitor '+data.monitor;
  markup('#aprs-activity-kpis',[['Radio RX',data.counts?.radioRx??events.filter(e=>e.transport==='Radio'&&e.direction==='RX').length],['Radio TX · BPQ',data.counts?.radioTx??events.filter(e=>e.transport==='Radio'&&e.direction==='TX').length],['Internet RX',data.counts?.internetRx??events.filter(e=>e.transport==='Internet'&&e.direction==='RX').length],['Internet TX',data.counts?.internetTx??events.filter(e=>e.transport==='Internet'&&e.direction==='TX').length],['Stazioni ricevute',stations().length]].map(([k,v])=>'<article><span>'+esc(k)+'</span><strong>'+v+'</strong></article>').join(''));
  $('#aprs-traffic-count').textContent=events.length+' '+BPQI18n.t('pacchetti nel registro');markup('#aprs-traffic-rows',events.slice(0,400).map(e=>'<tr data-aprs-event="'+e.id+'" tabindex="0" aria-expanded="'+(selectedEvent===e.id)+'"><td>'+esc(time(e.at))+'</td><td><span class="aprs-packet-direction '+e.direction.toLowerCase()+'">'+e.direction+'</span></td><td>'+esc(e.transport)+(e.port?'<small>Port '+e.port+'</small>':'')+'</td><td><b>'+esc(e.from)+'</b><small>→ '+esc(e.to)+'</small></td><td><span class="aprs-packet-type">'+esc(type(e.type))+'</span><span class="aprs-packet-preview">'+esc(e.body.slice(0,180))+'</span></td></tr>'+(selectedEvent===e.id?'<tr class="aprs-packet-detail"><td colspan="5"><pre>'+esc(e.packet)+'</pre><small>'+esc(e.evidence)+'</small></td></tr>':'')).join('')||'<tr><td colspan="5" class="empty">In attesa di pacchetti APRS ricevuti o inviati.</td></tr>');
  $('#aprs-traffic-scope').textContent=BPQI18n.t('Ultimi 2000 pacchetti · TX radio = richieste registrate da BPQ.');$('#aprs-activity-status').textContent=[...data.errors,...(!data.loggingInternet?[BPQI18n.t('Log Internet non disponibile')]:[]),BPQI18n.t('Aggiornato')+' '+time(data.updatedAt)].join(' · ');renderStations();renderMap();
 }
 async function start(){if(!csrf||window.BPQDetached&&!window.BPQDetached.shouldPoll('aprs'))return;if(starting||data?.started){if(data)render();return;}starting=true;try{data=await api('/aprs/activity/start',{method:'POST',body:'{}'});render();}catch(e){$('#aprs-activity-status').textContent=e.message;}finally{starting=false;}}
 async function poll(background=true){if(!csrf||loading||paused||document.hidden||window.BPQDetached&&!window.BPQDetached.shouldPoll('aprs')||page!=='aprs'||view!=='activity')return;loading=true;try{const cursor=data?.epoch&&data.cursor!=null?'?after='+data.cursor+'&epoch='+data.epoch:'';const next=await api('/aprs/activity'+cursor,{busy:!background});if(next.full===false&&data)next.events=data.events.concat(next.events).slice(-(next.limit||2000));data=next;render();if(!data.started)start();}catch(e){$('#aprs-activity-status').textContent=e.message;}finally{loading=false;}}
 $('#aprs-map-fit').onclick=fit;$('#aprs-map-local').onclick=fitLocal;$('#aprs-activity-refresh').onclick=()=>{if(paused){render();return;}poll(false);};$('#aprs-activity-pause').onclick=()=>{paused=!paused;$('#aprs-activity-pause').textContent=paused?'Riprendi vista':'Pausa vista';if(!paused)poll();else render();};for(const id of ['aprs-source','aprs-direction','aprs-search'])$('#'+id).addEventListener(id==='aprs-search'?'input':'change',()=>{render();});
 $('#aprs-received-stations').onclick=e=>{const call=e.target.closest('[data-aprs-station]')?.dataset.aprsStation;if(!call)return;selected=call;const marker=markers.get(call);if(marker){map.setView(marker.getLatLng(),Math.max(map.getZoom(),13));marker.openPopup();}renderStations();};
 $('#aprs-traffic-rows').onclick=e=>{const row=e.target.closest('[data-aprs-event]');if(row){const id=Number(row.dataset.aprsEvent);selectedEvent=selectedEvent===id?null:id;render();}};$('#aprs-traffic-rows').onkeydown=e=>{if(['Enter',' '].includes(e.key)&&e.target.matches('[data-aprs-event]')){e.preventDefault();e.target.click();}};
 const prior=navigate;navigate=function(next){prior(next);if(next==='aprs'&&view==='activity'){start();requestAnimationFrame(()=>map?.invalidateSize({pan:false}));}};document.addEventListener('station-ready',()=>{if(page==='aprs')start();});document.addEventListener('bpq-languagechange',()=>{if(data)render();});setInterval(poll,2000);setView('activity');
})();
