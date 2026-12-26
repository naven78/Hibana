import 'server-only';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { toHiragana } from 'wanakana';
import type { VietnameseLookup } from './vietnameseDictionaryTypes';

export function lookupDefaults(
  raw: string,
  rawReading: string,
  primary: boolean,
): VietnameseLookup[] {
  const file = join(process.cwd(), '.local-dictionary', 'dictionaries.sqlite');
  if (!existsSync(file)) return [];
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const term = raw.trim().normalize('NFKC');
    const reading = toHiragana(rawReading.trim().split(/\s+/).at(-1) ?? '');
    const kana = /^[ぁ-ヿー]+$/u.test(term) ? toHiragana(term) : '';
    const sql =
      'SELECT DISTINCT term,reading,tags,definitions FROM entries WHERE source=? AND ' +
      (kana ? '(term=? OR term=? OR reading=?)' : 'term=?') +
      ' ORDER BY (term=?) DESC,(reading=?) DESC LIMIT 12';
    const query = db.prepare(sql);
    const sources = db
      .prepare(
        'SELECT id,title FROM sources WHERE ' +
          (primary ? 'id=1' : 'id IN (2,3)') +
          ' ORDER BY id',
      )
      .all();
    return sources.map(({ id, title }) => ({
      title: String(title),
      entries: query
        .all(
          ...(kana
            ? [id, term, kana, kana, term, reading]
            : [id, term, term, reading]),
        )
        .map(row => ({
          term: String(row.term),
          reading: String(row.reading),
          tags: String(row.tags),
          definitions: JSON.parse(String(row.definitions)) as string[],
        })),
    }));
  } finally {
    db.close();
  }
}
