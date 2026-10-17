import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./public/winlink.js',import.meta.url),'utf8');
function element(){const classes=new Set();return {dataset:{},value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,children:[{},{},{}],classList:{toggle(name,on){on?classes.add(name):classes.delete(name);},contains:name=>classes.has(name)},attributes:{},open:false,showModal(){this.open=true;},close(){this.open=false;},setAttribute(key,value){this.attributes[key]=value;},addEventListener(){},append(){},insertBefore(){},closest(){return element();}};}
function ui(api){
 const nodes=new Map(),tabs=['inbox','sent','queue','all'].map(folder=>{const e=element();e.dataset.wlfolder=folder;return e;});tabs[0].classList.toggle('active',true);
 const $=selector=>{if(!nodes.has(selector))nodes.set(selector,element());return nodes.get(selector);};
 const context=vm.createContext({$, $$:selector=>selector==='[data-wlfolder]'?tabs:[],document:{body:element(),createElement:()=>element()},window:{},deletedMessageIds:new Set(),allMessages:[],selected:null,loadGeneration:0,AbortSignal,renderMessages(){},loadMessages:async()=>{},loadDashboard(){},toast(){},station:{call:'N0TEST'},csrf:'fixture',navigate(){},setInterval(){},setTimeout(){},openCompose(){},readMessage(){},esc:v=>String(v??''),mailTimezone:()=> 'UTC',logTime:v=>v,mailRow:m=>'#'+m.id,api});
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


test('delete confirmation closes on success without waiting for list refreshes, and removes the row',async()=>{
 const request=deferred();let deletes=0;const view=ui(url=>{if(url.includes('/delete')){deletes++;return request.promise;}return Promise.resolve(data([]));});
 view.run('allMessages=[{id:7},{id:8}];selected=7;askDelete(7,"Test");');const action=view.$('#delete-confirm').onclick();assert.equal(view.run('deleteDialog.open'),true);assert.equal(view.$('#delete-confirm').disabled,true);
 await view.$('#delete-confirm').onclick();assert.equal(deletes,1);request.resolve({ok:true});await action;
 assert.equal(view.run('deleteDialog.open'),false);assert.equal(view.run('deletedMessageIds.has(7)'),true);assert.equal(view.run('allMessages.some(m=>m.id===7)'),false);assert.equal(view.run('selected'),null);assert.equal(view.$('#delete-confirm').disabled,false);
});

test('delete errors remain visible inside the dialog and keep the message and retry controls',async()=>{
 const view=ui(async()=>{throw Error('BPQ did not confirm deletion');});view.run('allMessages=[{id:7}];askDelete(7,"Test");');await view.$('#delete-confirm').onclick();
 assert.equal(view.run('deleteDialog.open'),true);assert.equal(view.$('#delete-error').hidden,false);assert.equal(view.$('#delete-error').textContent,'BPQ did not confirm deletion');assert.equal(view.run('allMessages.length'),1);assert.equal(view.run('deletedMessageIds.has(7)'),false);assert.equal(view.$('#delete-confirm').disabled,false);assert.equal(view.$('#delete-cancel').disabled,false);
});

test('late Winlink list snapshots cannot resurrect a confirmed deleted message',async()=>{
 const view=ui(async()=>data([{id:7,folder:'inbox',subject:'Deleted'}]));view.run('deletedMessageIds.add(7)');await view.run('wlLoad()');assert.equal(view.run('wlData.messages.length'),0);
});
