import {readFile,stat} from 'node:fs/promises';

// BPQ32.cfg is read several times per second by pollers and logins but changes rarely.
// Re-read it only when size or mtime changes, and memoise one derived value per text.
const texts=new Map();

export async function readCachedText(file){
 const info=await stat(file),key=info.size+':'+info.mtimeMs,hit=texts.get(file);
 if(hit?.key===key)return hit.text;
 const text=await readFile(file,'utf8');
 texts.set(file,{key,text,derived:new Map()});
 return text;
}

// derive(text) runs once per file version and name; callers must not mutate the result.
export async function readCachedDerived(file,name,derive){
 const text=await readCachedText(file),entry=texts.get(file);
 if(!entry||entry.text!==text)return derive(text);
 if(!entry.derived.has(name))entry.derived.set(name,derive(text));
 return entry.derived.get(name);
}

export function forgetCachedText(file){texts.delete(file);}
