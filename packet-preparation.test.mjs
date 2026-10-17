import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canExpeditePacket,shouldAdvancePacketScan,packetPreparationMode} from './packet-preparation.mjs';
test('manual packet preparation is independent of listening channel selection',()=>{
 const selected=['7050000-USB','14122000-USB'];assert.equal(packetPreparationMode(selected,'144950000-DATA-FM'),'direct');assert.equal(packetPreparationMode([...selected,'144950000-DATA-FM'],'144950000-DATA-FM'),'scan');assert.deepEqual(selected,['7050000-USB','14122000-USB']);
});
test('a manual packet request may advance the scanner from either HF band while idle',()=>{
 const idle={request:{id:'new'},manualRequestId:null,ptt:false,connections:0,radioState:'Free',users:'',lastPtt:0,now:100000};
 assert.equal(canExpeditePacket(idle),true);assert.equal(canExpeditePacket({...idle,radioPorts:[4,7],users:'Attached to Port 2/1'}),true);assert.equal(canExpeditePacket({...idle,radioPorts:[4,7],users:'Attached to Port 7/1'}),false);
 for(const busy of [{txSuspended:true},{ptt:true},{connections:1},{radioState:'Connecting to remote'},{radioState:'Connected'},{radioState:'Interlocked'},{users:'Attached to Port 1/1'},{users:'TNC Uplink Port 3/1'},{lastPtt:99500},{manualRequestId:'new'},{request:null}])assert.equal(canExpeditePacket({...idle,...busy}),false,JSON.stringify(busy));
 for(const frequency of [7.050,14.122])assert.equal(shouldAdvancePacketScan({packetFrequencyMHz:144.950,frequency,now:100000}),true);
 assert.equal(shouldAdvancePacketScan({packetFrequencyMHz:144.950,frequency:144.950,now:100000}),false);
 assert.equal(shouldAdvancePacketScan({packetFrequencyMHz:144.950,frequency:NaN,now:100000}),false);
});
test('native scan commands wait for a frequency change or a bounded retry interval',()=>{
 assert.equal(shouldAdvancePacketScan({packetFrequencyMHz:144.950,frequency:7.050,lastFrequency:7.050,lastAdvance:10000,now:10500}),false);
 assert.equal(shouldAdvancePacketScan({packetFrequencyMHz:144.950,frequency:14.122,lastFrequency:7.050,lastAdvance:10000,now:10500}),true);
 assert.equal(shouldAdvancePacketScan({packetFrequencyMHz:144.950,frequency:7.050,lastFrequency:7.050,lastAdvance:10000,now:11500}),true);
});
