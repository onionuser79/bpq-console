import {test} from 'node:test';
import assert from 'node:assert/strict';
import {kissAprs} from './aprs-kiss.mjs';
const address=(call,last)=>Buffer.from([...call.padEnd(6)].map(c=>c.charCodeAt(0)<<1).concat(0x60|Number(last)));
test('receive-only KISS decoder preserves APRS addresses and rejects connected frames',()=>{
 const frame=Buffer.concat([Buffer.from([0]),address('APMI03',false),address('IZ1XBB',true),Buffer.from([3,240]),Buffer.from('T#089,183,050')]);
 assert.equal(kissAprs(frame),'IZ1XBB>APMI03:T#089,183,050');
 const connected=Buffer.from(frame);connected[15]=0;assert.equal(kissAprs(connected),null);
 assert.equal(kissAprs(Buffer.from([0,1,2])),null);
});
