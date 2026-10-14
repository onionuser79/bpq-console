import dgram from 'node:dgram';

export function parseVaraRate(text){
 const line=String(text).match(/\bBITRATE\s+([^\r\n\x00]+)/i)?.[1];if(!line)return null;
 const direction=line.match(/\b(TX|RX)\b/i)?.[1]?.toUpperCase()||String(text).slice(0,String(text).search(/\bBITRATE\b/i)).match(/\b(TX|RX)\b(?=[^\w]*$)/i)?.[1]?.toUpperCase()||null;
 const explicit=line.match(/\b(\d+(?:[.,]\d+)?)\s*(?:BPS|BIT\/S)\b/i);
 const plain=line.replace(/\([^)]*\)/g,'').match(/^\s*(\d+(?:[.,]\d+)?)(?:\s+(?:TX|RX))?\s*$/i);
 const bps=Number((explicit||plain)?.[1]?.replace(',','.'));if(!Number.isFinite(bps)||bps<0||bps>50000)return null;
 return {bps,direction,level:Number(line.match(/\((\d+)\)/)?.[1])||null};
}
export class VaraRate {
 constructor(port=18514){this.lastPacket=0;this.lastRate=null;this.tx=null;this.rx=null;this.error=null;this.listening=false;this.socket=dgram.createSocket('udp4');this.socket.on('listening',()=>{this.listening=true});this.socket.on('error',()=>{this.error='Logging VARA non disponibile';this.listening=false});this.socket.on('message',(packet,remote)=>{if(remote.address!=='127.0.0.1')return;this.lastPacket=Date.now();const text=packet.toString('utf8');const rate=parseVaraRate(text);if(rate){const sample={...rate,at:this.lastPacket};this.lastRate=sample;if(rate.direction==='TX')this.tx=sample;if(rate.direction==='RX')this.rx=sample;}else if(/\bDISCONNECTED\b|\bDisconnected\b/.test(text)){this.lastRate=null;this.tx=null;this.rx=null;}});this.socket.bind(port,'127.0.0.1');this.socket.unref();}
 snapshot(active){return {listening:this.listening,lastPacket:this.lastPacket||null,error:this.error,at:active?this.lastRate?.at||null:null,bps:active?this.lastRate?.bps??null:null,direction:active?this.lastRate?.direction||null:null,level:active?this.lastRate?.level??null:null,tx:active?this.tx?.bps??null:null,rx:active?this.rx?.bps??null:null};}
}
