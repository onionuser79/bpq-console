// Accelerate BPQ's native scanner rather than bypassing its V0 modem interlock.
export function packetPreparationMode(enabled,packetChannelId){return enabled?.includes(packetChannelId)?'scan':'direct';}
export function canExpeditePacket({request,manualRequestId,txSuspended,ptt,connections,radioState,users,radioPorts=null,lastPtt=0,now=Date.now()}){
 const attached=[...(users||'').matchAll(/(?:TNC Uplink Port|Attached to Port)\s+(\d+)\//g)].some(m=>!radioPorts||radioPorts.includes(Number(m[1])));
 return Boolean(request&&request.id!==manualRequestId&&!txSuspended&&!ptt&&!connections&&now-lastPtt>=1000&&!/^(?:connecting|connected|calling|interlocked)\b/i.test(radioState||'')&&!attached);
}
export function shouldAdvancePacketScan({frequency,packetFrequencyMHz,lastFrequency,lastAdvance=0,now=Date.now()}){
 return Number.isFinite(frequency)&&Number.isFinite(packetFrequencyMHz)&&Math.abs(frequency-packetFrequencyMHz)>0.0001&&(frequency!==lastFrequency||now-lastAdvance>=1500);
}
export function canRecoverIdleScan({phase,scanning,txSuspended,ptt,request,manualRequestId,radioState,users,radioPorts=null,lastPtt=0,idleSince=0,now=Date.now()}){
 return Boolean(['hf','waiting'].includes(phase)&&!scanning&&!request&&!manualRequestId&&idleSince&&now-idleSince>=8000&&canExpeditePacket({request:{id:'scan-recovery'},manualRequestId,txSuspended,ptt,connections:0,radioState,users,radioPorts,lastPtt,now}));
}
export function canHoldSingleChannel({channels,frequency,...state}){
 const enabled=(channels||[]).filter(c=>c.enabled);
 return enabled.length===1&&Number.isFinite(Number(frequency))&&Math.abs(Number(frequency)-enabled[0].frequencyMHz)<0.0001&&canExpeditePacket({...state,request:{id:'fixed-listening'},manualRequestId:null,connections:0});
}
