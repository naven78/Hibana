import { mkdir, readFile, readdir, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/import-vietnamese-dictionary.mjs <extracted Yomitan dictionary>');

const metadata = JSON.parse(await readFile(join(source, 'index.json'), 'utf8'));
const banks = (await readdir(source)).filter(name => /^term_bank_\d+\.json$/.test(name));
if (metadata.format !== 3 || !banks.length) {
  throw new Error('Expected a Yomitan format 3 dictionary with term banks.');
}

const directory = resolve('.local-dictionary');
await mkdir(directory, { recursive: true });
const temporaryFile = join(directory, `vietnamese-${process.pid}.sqlite`);
const destination = join(directory, 'vietnamese.sqlite');

try {
  const db = new DatabaseSync(temporaryFile);
  let count = 0;
  try {
    db.exec(`
      CREATE TABLE metadata (title TEXT NOT NULL);
      CREATE TABLE terms (
        term TEXT NOT NULL, reading TEXT NOT NULL, tags TEXT NOT NULL,
        score INTEGER NOT NULL, definitions TEXT NOT NULL
      );
      BEGIN;
    `);
    db.prepare('INSERT INTO metadata VALUES (?)').run(metadata.title);
    const insert = db.prepare('INSERT INTO terms VALUES (?, ?, ?, ?, ?)');
    for (const bank of banks.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
      const entries = JSON.parse(await readFile(join(source, bank), 'utf8'));
      for (const [term, reading, tags, , score, glossary] of entries) {
        const definitions = glossary.filter(value => typeof value === 'string' && value.trim()).map(value => value.trim());
        if (!definitions.length) continue;
        insert.run(term.normalize('NFKC'), reading.normalize('NFKC'), tags ?? '', score, JSON.stringify(definitions));
        count++;
      }
    }
    if (!count) throw new Error('The dictionary has no plain-text definitions.');
    db.exec('CREATE INDEX terms_term ON terms(term); CREATE INDEX terms_reading ON terms(reading); COMMIT;');
  } finally {
    db.close();
  }
  await rename(temporaryFile, destination);
  console.log(`Imported ${count} entries from ${metadata.title}.`);
} finally {
  await rm(temporaryFile, { force: true });
}
