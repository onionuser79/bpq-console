import {Terminal} from './terminal.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function reconfigureAprs(credentials,config){
 const terminal=new Terminal(credentials,{port:config.telnetPort,...config.telnetPrompts});
 try{await terminal.connect();for(let i=0;i<60&&terminal.state==='connecting';i++)await sleep(100);if(terminal.state!=='online')throw Error('Telnet BPQ non disponibile');terminal.send('PASSWORD');await sleep(700);const after=terminal.seq;terminal.send('APRS RECONFIG');
  for(let i=0;i<60;i++){await sleep(100);const output=terminal.events.filter(e=>e.id>after).map(e=>e.text).join('');if(/Reconfiguration requested/i.test(output))return;if(/check failed|invalid|denied|not permitted|password|sysop/i.test(output))throw Error('BPQ ha rifiutato la configurazione APRS');}
  throw Error('BPQ non ha confermato la configurazione APRS');
 }finally{terminal.close();}
}
