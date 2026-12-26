import { DatabaseSync } from 'node:sqlite';
import { mkdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import JSZip from 'jszip';
import { glossaryText } from '../features/Vocabulary/lib/importedDictionaries.ts';

const paths = process.argv.slice(2);
if (paths.length !== 3)
  throw Error(
    'Usage: node scripts/setup-dictionaries.mjs mazii.zip jitendex.zip jlpt.zip',
  );
const dir = '.local-dictionary';
await mkdir(dir, { recursive: true });
const tmp = join(dir, 'install-' + process.pid + '.sqlite');
const db = new DatabaseSync(tmp);
try {
  db.exec(
    'CREATE TABLE sources(id INTEGER PRIMARY KEY,title TEXT UNIQUE NOT NULL); CREATE TABLE entries(source INTEGER NOT NULL,term TEXT NOT NULL,reading TEXT NOT NULL,tags TEXT NOT NULL,definitions TEXT NOT NULL);BEGIN',
  );
  const source = db.prepare('INSERT INTO sources VALUES (?,?)');
  const insert = db.prepare('INSERT INTO entries VALUES (?,?,?,?,?)');
  for (const [index, file] of paths.entries()) {
    const zip = await JSZip.loadAsync(await readFile(file));
    const { title } = JSON.parse(await zip.file('index.json').async('string'));
    if (![/^Mazii\b/i, /^Jitendex\b/i, /^JLPT\b/i][index].test(title))
      throw Error('Unexpected dictionary: ' + title);
    const id = index + 1;
    source.run(id, title);
    let count = 0;
    for (const bank of zip.file(
      index === 2 ? /^term_meta_bank_\d+\.json$/ : /^term_bank_\d+\.json$/,
    )) {
      for (const row of JSON.parse(await bank.async('string'))) {
        const term = row[0].normalize('NFKC');
        if (index === 2) {
          if (row[1] !== 'freq') continue;
          const raw = row[2],
            freq = raw?.frequency ?? raw,
            value = freq?.displayValue ?? freq?.value ?? freq;
          if (typeof value !== 'number' && typeof value !== 'string') continue;
          insert.run(
            id,
            term,
            raw?.reading ?? '',
            '',
            JSON.stringify([String(value)]),
          );
        } else {
          const defs = row[5]
            .map(value => glossaryText(value))
            .map(v => v.trim().replace(/\n{3,}/g, '\n\n'))
            .filter(Boolean);
          if (!defs.length) continue;
          insert.run(
            id,
            term,
            (row[1] ?? '').normalize('NFKC'),
            row[2] ?? '',
            JSON.stringify(defs),
          );
        }
        count++;
      }
    }
    if (!count) throw Error('Empty dictionary: ' + title);
    console.log(title, count);
  }
  db.exec(
    'CREATE INDEX entries_term ON entries(source,term); CREATE INDEX entries_reading ON entries(source,reading);COMMIT',
  );
  db.close();
  await rename(tmp, join(dir, 'dictionaries.sqlite'));
} finally {
  if (db.isOpen) db.close();
  await rm(tmp, { force: true });
}

await import('./kanji-local.mjs');
