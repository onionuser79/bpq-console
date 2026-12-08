import zlib from 'node:zlib';
import {createHash} from 'node:crypto';

// JSON, scripts and styles shrink 5-10x with gzip; images and binaries are sent as they are.
const COMPRESSIBLE=/^(?:application\/json|text\/|application\/javascript)/i;
export const MIN_COMPRESS_BYTES=1024;

export function etagFor(body){return 'W/"'+createHash('sha1').update(body).digest('base64url')+'"';}

export function acceptsGzip(header){
 return String(header||'').split(',').some(part=>{const [name,...params]=part.trim().split(';');const q=params.find(p=>p.trim().startsWith('q='));return /^(?:gzip|\*)$/i.test(name.trim())&&(!q||Number(q.trim().slice(2))>0);});
}

function matches(header,etag){return String(header||'').split(',').some(tag=>tag.trim()===etag||tag.trim()==='*');}

// Sends body with status and headers. With an ETag header, a matching If-None-Match is
// answered 304 without a body. Compression is asynchronous so large replies do not block
// the event loop; a failure falls back to the uncompressed body.
export function deliver(res,status,headers,body){
 const req=res.req,data=Buffer.isBuffer(body)?body:Buffer.from(body);
 const compressible=COMPRESSIBLE.test(headers['Content-Type']||'');
 const out={...headers};if(compressible)out.Vary='Accept-Encoding';
 if(out.ETag&&status===200&&matches(req?.headers['if-none-match'],out.ETag)){res.writeHead(304,{ETag:out.ETag,'Cache-Control':out['Cache-Control'],...(out.Vary?{Vary:out.Vary}:{})});res.end();return;}
 const plain=()=>{if(res.headersSent||res.destroyed)return;res.writeHead(status,{...out,'Content-Length':data.length});res.end(req?.method==='HEAD'?undefined:data);};
 if(!compressible||data.length<MIN_COMPRESS_BYTES||!acceptsGzip(req?.headers['accept-encoding'])){plain();return;}
 zlib.gzip(data,{level:6},(error,zipped)=>{
  if(error){plain();return;}
  if(res.headersSent||res.destroyed)return;
  res.writeHead(status,{...out,'Content-Encoding':'gzip','Content-Length':zipped.length});res.end(zipped);
 });
}
