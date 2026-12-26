import { DatabaseSync } from 'node:sqlite';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import JSZip from 'jszip';
import { glossaryText } from '../features/Vocabulary/lib/importedDictionaries.ts';
const [jitendexPath,jlptPath,output]=process.argv.slice(2);
if(!jitendexPath||!jlptPath||!output)throw Error('Usage: node scripts/setup-public-dictionaries.mjs jitendex.zip jlpt.zip output.sqlite');
if(await stat(output).then(()=>true,()=>false))throw Error('Output exists; choose a new file');
await mkdir(dirname(output),{recursive:true});const db=new DatabaseSync(output);
db.exec('CREATE TABLE sources(id INTEGER PRIMARY KEY,title TEXT UNIQUE NOT NULL);CREATE TABLE entries(source INTEGER NOT NULL,term TEXT NOT NULL,reading TEXT NOT NULL,tags TEXT NOT NULL,definitions TEXT NOT NULL);BEGIN');
const source=db.prepare('INSERT INTO sources VALUES (?,?)'), insert=db.prepare('INSERT INTO entries VALUES (?,?,?,?,?)');
source.run(1,'Vietnamese dictionary (import separately)');
for(const [i,file] of [jitendexPath,jlptPath].entries()){
 const zip=await JSZip.loadAsync(await readFile(file));const meta=JSON.parse(await zip.file('index.json').async('string'));
 if(![/^Jitendex\b/i,/^JLPT\b/i][i].test(meta.title)||!String(meta.attribution||'').includes('CC BY-SA 4.0'))throw Error('Unexpected dictionary or missing open-license attribution');
 const id=i+2;source.run(id,meta.title);let count=0;
 for(const bank of zip.file(i===1?/^term_meta_bank_\d+\.json$/:/^term_bank_\d+\.json$/)){
 for(const row of JSON.parse(await bank.async('string'))){
 const term=row[0].normalize('NFKC');
 if(i===1){if(row[1]!=='freq')continue;const raw=row[2],freq=raw?.frequency??raw,value=freq?.displayValue??freq?.value??freq;if(typeof value!=='number'&&typeof value!=='string')continue;insert.run(id,term,raw?.reading??'','',JSON.stringify([String(value)]));}
 else{const defs=row[5].map(value=>glossaryText(value)).map(v=>v.trim().replace(/\n{3,}/g,'\n\n')).filter(Boolean);if(!defs.length)continue;insert.run(id,term,(row[1]??'').normalize('NFKC'),row[2]??'',JSON.stringify(defs));}count++;
 }}
 if(!count)throw Error('Empty dictionary');console.log(meta.title,count);
}
db.exec('CREATE INDEX entries_term ON entries(source,term);CREATE INDEX entries_reading ON entries(source,reading);COMMIT');
console.log(db.prepare('PRAGMA integrity_check').get());console.log(db.prepare('SELECT s.id,s.title,count(e.term) n FROM sources s LEFT JOIN entries e ON s.id=e.source GROUP BY s.id ORDER BY s.id').all());db.close();
