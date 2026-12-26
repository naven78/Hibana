import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
const repo=process.cwd(),out='public/kanji-details',entries=new Map();
for(let i=0;i<128;i++)for(const [char,details] of Object.entries(JSON.parse(await fs.readFile('data/kanji-base/'+i+'.json','utf8'))))entries.set(char,details);
if(existsSync('.local-dictionary/dictionaries.sqlite')){
const dictionary=new DatabaseSync(path.join(repo,'.local-dictionary/dictionaries.sqlite'),{readOnly:true});
for(const row of dictionary.prepare('SELECT term,reading,definitions FROM entries WHERE source=1 AND length(term) <= 5').iterate()){
 if(!/\p{Script=Han}/u.test(row.term))continue;
 const defs=JSON.parse(row.definitions);const text=defs[0]||'';
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const head=lines[0]||'';
 const hanviet=head&&/^[\p{Lu}\p{M}\s,-]+$/u.test(head)?head:'';
 const gloss=lines.find(line=>/^\d+[.)]\s*/.test(line))?.replace(/^\d+[.)]\s*/,'')||'';
 if(Array.from(row.term).length===1){
  const data=entries.get(row.term);
  if(data&&hanviet&&!data.hanviet){data.hanviet=hanviet;if(gloss)data.vi=lines.slice(1).join('\n');}
  continue;
 }
 if(!gloss)continue;
 for(const char of new Set(Array.from(row.term))){
  const entry=entries.get(char);if(!entry)continue;
  const compounds=entry.compounds??=[];
  if(compounds.length>=10||compounds.some(a=>a[0]===row.term))continue;
  compounds.push([row.term,row.reading,hanviet,gloss.slice(0,220)]);
 }
}
dictionary.close();
}
const shards=Array.from({length:128},()=>Object.create(null));
for(const [char,data] of entries)shards[char.codePointAt(0)%128][char]=data;
await fs.mkdir(out,{recursive:true});
await Promise.all(shards.map((data,n)=>fs.writeFile(path.join(out,n+'.json'),JSON.stringify(data))));
