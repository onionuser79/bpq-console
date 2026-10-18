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
