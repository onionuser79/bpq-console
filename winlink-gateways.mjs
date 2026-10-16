import {readFile,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {locatorPosition} from './journal.mjs';

export const directoryURL='https://cms.winlink.org:444/GatewayChannels.aspx';
const decode=s=>String(s).replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const attr=(s,n)=>decode(s.match(new RegExp('\\b'+n+'="([^"]*)"','i'))?.[1]||'');
export function csvRows(text){const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){row.push(cell.replace(/\r$/,''));cell='';if(c==='\n'){rows.push(row);row=[];}}else cell+=c;}if(quoted)throw new Error('CSV Winlink incompleto');if(cell||row.length){row.push(cell.replace(/\r$/,''));rows.push(row);}return rows;}
export function parsePosted(value){const m=value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})(?::(\d{2}))? (AM|PM)$/i);if(!m)return null;return new Date(Date.UTC(+m[3],+m[1]-1,+m[2],+m[4]%12+(m[7].toUpperCase()==='PM'?12:0),+m[5],+(m[6]||0))).toISOString();}
export function channelOpen(hours,now=new Date()){
 if(String(hours).trim()==='24')return true;const ranges=String(hours).split(',').map(s=>s.trim().match(/^(\d{2})-(\d{2})$/)).filter(Boolean);if(!ranges.length)return null;const h=now.getUTCHours();return ranges.some(m=>+m[1]<=23&&+m[2]<=23&&(+m[1]<=+m[2]?h>=+m[1]&&h<=+m[2]:h>=+m[1]||h<=+m[2]));
}
export function distanceKm(a,b){const rad=x=>x*Math.PI/180,lat=rad(b.lat-a.lat),lon=rad(b.lon-a.lon);return Math.round(6371*2*Math.asin(Math.min(1,Math.sqrt(Math.sin(lat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(lon/2)**2))));}
export function parseChannels(csv,mode){
 const rows=csvRows(csv.replace(/^\uFEFF/,'')),head=rows.shift();if(!['Timestamp','Callsign','GridSquare','Frequency','Mode','Hours'].every(k=>head?.includes(k)))throw new Error('Formato elenco Winlink non riconosciuto');
 const out=new Map();for(const row of rows){const o=Object.fromEntries(head.map((k,i)=>[k,row[i]||''])),match=o.Frequency.match(/^([\d,.]+)\s*(KHz|MHz)$/i),call=o.Callsign.trim().toUpperCase(),position=locatorPosition(o.GridSquare.trim());if(!match||!position||! /^(?=.*\d)[A-Z0-9]{3,7}(?:-\d{1,2})?$/.test(call))continue;const centerHz=Math.round(Number(match[1].replaceAll(',',''))*(match[2].toUpperCase()==='MHZ'?1e6:1e3));if(!Number.isFinite(centerHz)||centerHz<1e6||centerHz>(mode==='Packet'?500e6:30e6))continue;const id=createHash('sha256').update([call,centerHz,o.Mode,o.GridSquare].join('|')).digest('hex').slice(0,24);out.set(id,{id,call,grid:o.GridSquare.trim().toUpperCase(),centerHz,dialHz:mode==='Packet'?centerHz:centerHz-1500,radioMode:mode==='Packet'?'DATA-FM':'USB',baud:mode==='Packet'?Number(o.Mode.match(/\d+/)?.[0])||null:null,mode:o.Mode.trim(),family:mode,hours:o.Hours.trim(),postedAt:parsePosted(o.Timestamp),qth:o.QTH.trim().slice(0,160),position:{lat:position.lat,lon:position.lon}});}
 return [...out.values()];
}
export function modemFamily(driver){return /VARA/i.test(driver)?'VARA':/PACTOR|SCS/i.test(driver)?'Pactor':/ARDOP/i.test(driver)?'ARDOP':null;}
export function directoryModes(config){const hf=modemFamily(config.radio?.driver);return [...new Set([...(hf?[hf]:[]),...(packetPort(config)?['Packet']:[])])];}
export function packetPort(config){return (config.ports||[]).find(p=>p.id===Number(config.winlinkRadio?.packetPort))||(config.ports||[]).find(p=>/UZ7HO|KISS|AX25|AX\.25/i.test(p.driver)&&!/AXIP/i.test(p.driver));}
export function channelSupport(config,channel){
 if(channel.family==='Packet'){
  const port=packetPort(config);if(!port)return {supported:false,reason:'Nessuna porta packet configurata'};
  if(channel.baud!==Number(config.winlinkRadio?.packetBaud||1200))return {supported:false,reason:'Velocità packet non supportata dal modem locale'};
  if(!((channel.dialHz>=144e6&&channel.dialHz<=146e6)||(channel.dialHz>=430e6&&channel.dialHz<=440e6)))return {supported:false,reason:'Frequenza fuori dalle bande packet abilitate (2 m / 70 cm)'};
  return {supported:true,port:port.id,radioMode:'DATA-FM'};
 }
 if(channel.family!==modemFamily(config.radio?.driver))return {supported:false,reason:'Modem non compatibile'};
 return {supported:true,port:config.radio.id,radioMode:'USB'};
}
export class GatewayDirectory{
 constructor(config,dir,fetcher=fetch){this.config=config;this.file=path.join(dir,'winlink-gateways.cache.json');this.fetcher=fetcher;this.cache=null;this.pending=null;this.lastAttempt=0;this.error=null;}
 async refresh(){if(this.pending)return this.pending;this.pending=(async()=>{
  const modes=directoryModes(this.config);if(!modes.length)throw new Error('Nessun modem compatibile con la directory Winlink');const all=[];
  for(const mode of modes){
  this.lastAttempt=Date.now();const page=await this.fetcher(directoryURL,{signal:AbortSignal.timeout(15000)});if(!page.ok)throw new Error('Directory pubblica Winlink non disponibile');const html=await page.text();if(html.length>4e6)throw new Error('Pagina Winlink troppo grande');const form=new URLSearchParams();for(const m of html.matchAll(/<input\b[^>]*>/gi))if(/type="hidden"/i.test(m[0]))form.set(attr(m[0],'name'),attr(m[0],'value'));if(!form.has('__VIEWSTATE'))throw new Error('Modulo pubblico Winlink non riconosciuto');form.set('rblModes',mode);form.set('txtServiceCodes','PUBLIC');form.set('btnCsvFile','CSV File');
  const response=await this.fetcher(directoryURL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:form,signal:AbortSignal.timeout(20000)});if(!response.ok)throw new Error('Download canali Winlink non disponibile');const csv=await response.text();if(csv.length>8e6)throw new Error('Elenco canali troppo grande');const channels=parseChannels(csv,mode);if(!channels.length)throw new Error('Nessun canale valido nel download Winlink');all.push(...channels);}
  this.cache={version:2,fetchedAt:new Date().toISOString(),mode:modes.join(' + '),channels:all};this.error=null;await writeFile(this.file+'.tmp',JSON.stringify(this.cache));await rename(this.file+'.tmp',this.file);return this.cache;
 })().catch(e=>{this.error=e.message;throw e}).finally(()=>this.pending=null);return this.pending;}
 async load(force=false){if(!this.cache)try{const c=JSON.parse(await readFile(this.file,'utf8'));if(c.version===2&&c.mode===directoryModes(this.config).join(' + ')&&Array.isArray(c.channels))this.cache=c;}catch{}if((force||!this.cache||Date.now()-Date.parse(this.cache.fetchedAt)>15*60000)&&Date.now()-this.lastAttempt>60000)try{await this.refresh();}catch(e){if(!this.cache)throw e;}if(!this.cache)throw new Error(this.error||'Elenco gateway non disponibile');return this.cache;}
 async snapshot(force=false){const c=await this.load(force),own=String(this.config.sysop.call).replace(/-\d+$/,''),origin=locatorPosition(this.config.locator),now=Date.now();return {source:directoryURL,fetchedAt:c.fetchedAt,mode:c.mode,error:this.error,stale:now-Date.parse(c.fetchedAt)>30*60000,channels:c.channels.filter(ch=>ch.call.replace(/-\d+$/,'')!==own).map(ch=>({...ch,...channelSupport(this.config,ch),distanceKm:origin?distanceKm(origin,ch.position):null,open:channelOpen(ch.hours),fresh:ch.postedAt&&now-Date.parse(ch.postedAt)<6*3600000&&Date.parse(ch.postedAt)<=now+300000})),station:{grid:this.config.locator,radio:this.config.radio,offsetHz:1500}};}
 async selected(id){const d=await this.snapshot();const ch=d.channels.find(c=>c.id===id);if(!ch||!ch.supported||d.stale||!ch.fresh||ch.open!==true)throw new Error('Canale non disponibile: aggiorna elenco e verifica orari del gateway');return ch;}
}
