import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./public/winlink.js',import.meta.url),'utf8');
function element(){const classes=new Set();return {dataset:{},value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,children:[{},{},{}],classList:{toggle(name,on){on?classes.add(name):classes.delete(name);},contains:name=>classes.has(name)},attributes:{},setAttribute(key,value){this.attributes[key]=value;},addEventListener(){},append(){},insertBefore(){},closest(){return element();}};}
function ui(api){
 const nodes=new Map(),tabs=['inbox','sent','queue','all'].map(folder=>{const e=element();e.dataset.wlfolder=folder;return e;});tabs[0].classList.toggle('active',true);
 const $=selector=>{if(!nodes.has(selector))nodes.set(selector,element());return nodes.get(selector);};
 const context=vm.createContext({$, $$:selector=>selector==='[data-wlfolder]'?tabs:[],document:{body:element(),createElement:()=>element()},window:{},station:{call:'N0TEST'},csrf:'fixture',navigate(){},setInterval(){},setTimeout(){},openCompose(){},readMessage(){},esc:v=>String(v??''),mailTimezone:()=> 'UTC',logTime:v=>v,mailRow:m=>'#'+m.id,api});
 vm.runInContext(source,context);return {context,tabs,$,run:code=>vm.runInContext(code,context)};
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const data=messages=>({messages,sync:{text:'Idle',state:'idle',at:null}});
test('after creating a Winlink email only Queue is selected, and Inbox excludes that message',()=>{
 const view=ui(async()=>data([]));view.run('wlData='+JSON.stringify(data([{id:1,folder:'queue',direction:'outgoing',status:'N',subject:'test'},{id:2,folder:'inbox',direction:'incoming',status:'N',subject:'reply'}]))+';wlFolder="queue";wlRender();');
 assert.deepEqual(view.tabs.filter(t=>t.classList.contains('active')).map(t=>t.dataset.wlfolder),['queue']);assert.equal(view.$('#wl-list').innerHTML,'#1');assert.equal(view.tabs[2].attributes['aria-pressed'],'true');
 view.run('wlFolder="inbox";wlRender();');assert.equal(view.$('#wl-list').innerHTML,'#2');assert.deepEqual(view.tabs.filter(t=>t.classList.contains('active')).map(t=>t.dataset.wlfolder),['inbox']);
});
test('a forced post-save refresh waits for an existing poll, discards its stale result and reloads',async()=>{
 const pending=[],view=ui(()=>{const d=deferred();pending.push(d);return d.promise;});
 const initial=view.run('wlLoad()');const duplicate=view.run('wlLoad()');assert.equal(pending.length,1);
 const fresh=view.run('wlFolder="queue";wlLoad(true)');pending[0].resolve(data([{id:1,folder:'inbox'}]));await initial;await duplicate;await new Promise(setImmediate);assert.equal(pending.length,2);assert.equal(view.run('wlData'),null);
 pending[1].resolve(data([{id:2,folder:'queue',direction:'outgoing',subject:'new',status:'N'}]));await fresh;
 assert.equal(view.$('#wl-list').innerHTML,'#2');assert.equal(view.run('wlData.messages[0].folder'),'queue');assert.equal(view.tabs[2].classList.contains('active'),true);
});
test('simultaneous forced refreshes share the new request and cannot restore a deleted message',async()=>{
 const pending=[],view=ui(()=>{const d=deferred();pending.push(d);return d.promise;});const old=view.run('wlLoad()'),fresh=view.run('wlLoad(true)'),other=view.run('wlLoad(true)');pending[0].resolve(data([{id:7,folder:'inbox'}]));await old;await new Promise(setImmediate);assert.equal(pending.length,2);pending[1].resolve(data([]));await Promise.all([fresh,other]);assert.equal(view.run('wlData.messages.length'),0);assert.equal(view.run('wlLoadTask'),null);
});
