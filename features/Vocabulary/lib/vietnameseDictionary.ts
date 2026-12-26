import 'server-only';
import {lookupDefaults} from './defaultDictionaries';

import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { toHiragana } from 'wanakana';
import type { VietnameseLookup } from '@/features/Vocabulary/lib/vietnameseDictionaryTypes';

export function lookupVietnamese(term: string, rawReading: string): VietnameseLookup {
  const primary=lookupDefaults(term,rawReading,true)[0];
  if(primary)return primary;
  const db = new DatabaseSync(join(process.cwd(), '.local-dictionary', 'vietnamese.sqlite'), {
    readOnly: true,
  });
  try {
    const normalized = term.trim().normalize('NFKC');
    const kana = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(normalized)
      ? toHiragana(normalized)
      : '';
    const reading = toHiragana(rawReading.trim().split(/\s+/).at(-1) ?? '');
    const title = db.prepare('SELECT title FROM metadata').get()?.title as string;
    const rows = db.prepare(`
      SELECT DISTINCT term, reading, tags, definitions, score
      FROM terms
      WHERE term = ? OR term = ? OR reading = ?
      ORDER BY (term = ?) DESC, (reading = ?) DESC, (term = ?) DESC, score DESC, term, reading
      LIMIT 12
    `).all(normalized, kana || normalized, kana || normalized, normalized, reading, kana);
    return {
      title,
      entries: rows.map(row => ({
        term: row.term as string,
        reading: row.reading as string,
        tags: row.tags as string,
        definitions: JSON.parse(row.definitions as string) as string[],
      })),
    };
  } finally {
    db.close();
  }
}
