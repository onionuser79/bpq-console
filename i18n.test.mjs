import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./public/i18n.js',import.meta.url),'utf8');
function client(languages=['it-IT'],saved=null,defaultLanguage=null){
 const storage=new Map(saved?[['bpq-language',saved]]:[]),events=[];
 const context=vm.createContext({BPQ_DEFAULT_LANGUAGE:defaultLanguage,navigator:{languages},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},document:{documentElement:{lang:''},readyState:'loading',body:null,addEventListener(){},querySelectorAll:()=>[],dispatchEvent:e=>events.push(e)},addEventListener(){},CustomEvent:class{constructor(type,options){Object.assign(this,{type,...options});}}});
 vm.runInContext(source,context);return {api:context.BPQI18n,document:context.document,storage,events};
}
test('first visit chooses a concrete saved language from the browser, with English fallback',()=>{
 for(const [languages,expected]of [[['it-IT','en-US'],'it'],[['en-US','it'],'en'],[['de-DE'],'en'],[[],'en']]){
  const {api,document,storage}=client(languages);assert.equal(api.language,expected);assert.equal(document.documentElement.lang,expected);assert.equal(api.preference,expected);assert.equal(storage.get('bpq-language'),expected);
 }
});
test('explicit language overrides automatic detection and is saved per browser',()=>{
 const {api,storage,document}=client(['en-US'],'it');assert.equal(api.t('Connetti'),'Connetti');
 api.setLanguage('en');assert.equal(api.t('Connetti'),'Connect');assert.equal(storage.get('bpq-language'),'en');assert.equal(document.documentElement.lang,'en');assert.equal(api.locale(),'en-GB');
 api.setLanguage('it');assert.equal(api.t('Connetti'),'Connetti');assert.equal(api.locale(),'it-IT');
 api.setLanguage('auto');assert.equal(api.language,'it');assert.equal(api.preference,'it');
 api.setLanguage('invalid');assert.equal(api.preference,'it');
});
test('UI translations handle counters, statuses, decorative icons and dynamic values',()=>{
 const {api}=client(['en']);
 assert.equal(api.t('↻ Sincronizza ora'),'↻ Sync now');
 assert.equal(api.t('▤ Commenta'),'▤ Comment');
 assert.equal(api.t('▦ Panoramica'),'▦ Overview');
 assert.equal(api.t('⌖ APRS'),'⌖ APRS');
 assert.equal(api.t('≋ Monitor'),'≋ Monitor');
 assert.equal(api.t('◷ Diario'),'◷ Logbook');
 assert.equal(api.t('▸_ Terminale'),'▸_ Terminal');
 assert.equal(api.t('📎 Allegati'),'📎 Attachments');
 assert.equal(api.t('Salva e metti in coda →'),'Save and queue →');
 assert.equal(api.t('12 bollettini · 3 personali'),'12 bulletins · 3 personal');
 assert.equal(api.t('● Connesso · N0TEST'),'● Connected · N0TEST');
 assert.equal(api.t('Stazione / Panoramica'),'Station / Overview');
 assert.equal(api.t('Aggiornato 13:10 · UTC+02:00'),'Updated 13:10 · UTC+02:00');
 assert.equal(api.t('2 nuovi messaggi ↓'),'2 new messages ↓');
 assert.equal(api.t('HB9ON-2'),'HB9ON-2');
 assert.equal(api.t('Custom unknown text'),'Custom unknown text');
});

test('legacy Auto preference migrates to a concrete language',()=>{const {api,storage}=client(['en-US'],'auto');assert.equal(api.preference,'en');assert.equal(storage.get('bpq-language'),'en');});

test('configured default language precedes browser detection, saved choice wins',()=>{assert.equal(client(['it-IT'],null,'en').api.language,'en');assert.equal(client(['en-US'],'it','en').api.language,'it');});

test('English preserves empty HTML text nodes and whitespace instead of inserting undefined',()=>{
 const {api}=client(['en-US']);
 for(const value of ['', ' ', '\n', '\r\n  \t', ' · ', '● ', ' →'])assert.equal(api.t(value),value);
 assert.equal(api.t(null),'');assert.equal(api.t(undefined),'');
 assert.equal(api.t('  Seleziona un messaggio  '),'  Select a message  ');
});

test('live APRS, radio controls, map counters and attachment statuses translate when built dynamically',()=>{
 const {api}=client(['en-US']);
 const labels=[
  ['● APRS in tempo reale','● Live APRS'],
  ['Attività','Activity'],['Configurazione','Configuration'],['Stazioni ricevute','Heard stations'],
  ['Centra stazioni','Fit stations'],['Pausa vista','Pause display'],['Riprendi vista','Resume display'],
  ['Tipo / pacchetto','Type / packet'],['Da → A','From → To'],['Oggetto APRS','APRS object'],
  ['86 sulla mappa · 2 senza posizione','86 on map · 2 without position'],
  ['2000 pacchetti nel registro','2000 packets in the log'],
  ['Posizioni dai locator · UTC+02:00','Positions from locators · UTC+02:00'],
  ['Dal 2026-10-04 · UTC+02:00','Since 2026-10-04 · UTC+02:00'],
  ['● Frequenza fissa','● Fixed frequency'],['＋ Frequenza','＋ Frequency'],['PORTE RADIO','RADIO PORTS'],['Salva','Save'],
  ['Frequenza APRS Port 3','APRS frequency port 3'],
  ['Ricostruito da 3 parti · CRC verificati','Rebuilt from 3 parts · CRCs verified'],
  ['3 parti ricostruite · CRC verificati','3 reconstructed parts · CRCs verified'],
  ['Ricevute 2/3 parti. Mancano: 3.','Received 2/3 parts. Missing: 3.'],
  ['Parte 1/3. Nessun blocco 7plus riconoscibile nel messaggio.','Part 1/3. No recognisable 7plus block in the message.'],
 ];
 for(const [it,en]of labels){assert.equal(api.t(it),en,it);api.setLanguage('it');assert.equal(api.t(it),it);api.setLanguage('en');}
 assert.equal(api.t('image.jpg · 3 parti ricostruite · CRC verificati'),'image.jpg · 3 reconstructed parts · CRCs verified');
});
