import {safeName,mimeOf,parseAttachments} from './attachments.mjs';
export const uploadLimits={files:10,bytes:64*1024,messageBytes:80*1024,requestBytes:96000};
export async function readSubmission(req){
 const chunks=[];let length=0;
 for await(const chunk of req){length+=chunk.length;if(length>uploadLimits.requestBytes)throw Error('Allegati troppo grandi: massimo 64 KB complessivi');chunks.push(chunk);}
 const bytes=Buffer.concat(chunks),contentType=req.headers['content-type']||'';
 if(!/^multipart\/form-data\s*;/i.test(contentType)){
  if(bytes.length>70000)throw Error('Messaggio troppo grande');
  const data=JSON.parse(bytes.toString()||'{}');if(data.files||data.attachments)throw Error('Usa il caricamento file per gli allegati');return {...data,files:[]};
 }
 const form=await new Request('http://localhost/upload',{method:'POST',headers:{'Content-Type':contentType},body:bytes}).formData();
 const data={},files=[];let total=0;
 for(const [key,value]of form){
  if(typeof value==='string'){if(!['to','subject','text','type'].includes(key)||key in data)throw Error('Campi del messaggio non validi');data[key]=value;continue;}
  if(key!=='files')throw Error('Campo allegato non valido');
  if(files.length>=uploadLimits.files)throw Error('Massimo 10 allegati per messaggio');
  total+=value.size;if(total>uploadLimits.bytes)throw Error('Allegati troppo grandi: massimo 64 KB complessivi');
  const name=safeName(value.name).replace(/[";]/g,'_'),buffer=Buffer.from(await value.arrayBuffer());
  if(files.some(f=>f.name.toLowerCase()===name.toLowerCase()))throw Error('Nomi allegati duplicati: rinomina i file');
  files.push({name,size:buffer.length,data:buffer,mime:mimeOf(buffer,name)});
 }
 return {...data,files};
}
export function outgoingForm({to,subject,text,type,files=[]}){
 const form=new FormData();for(const [key,value]of Object.entries({To:to,Subj:subject,Type:type,BID:'',Msg:text.replace(/\r?\n/g,'\r\n'),Send:'Send'}))form.set(key,value);
 for(const file of files)form.append('myFile[]',new Blob([file.data],{type:'application/octet-stream'}),file.name);
 return form;
}
export function verifySavedAttachments(bytes,expected){
 const actual=parseAttachments(bytes);
 if(actual.length!==expected.length||expected.some((file,i)=>file.name!==actual[i].name||!file.data.equals(actual[i].data)))throw Error('BPQ ha salvato il messaggio ma gli allegati non corrispondono. Controlla la coda prima di riprovare.');
 return actual.map(({data,...file})=>file);
}
