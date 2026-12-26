import { toHiragana } from 'wanakana';
import type { VietnameseLookup } from './vietnameseDictionaryTypes';

interface DictionaryRecord {
  title: string;
  term: string;
  reading: string;
  tags: string;
  definitions: string[];
  metadata: boolean;
}

const normalized = (value: string) => value.trim().normalize('NFKC');

export function glossaryText(value: unknown, preserveRuby = false): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.map(item => glossaryText(item, preserveRuby)).filter(Boolean).join(' ').replace(/ *\n */g, '\n');
  }
  if (!value || typeof value !== 'object') return '';
  const node = value as { tag?: string; content?: unknown; text?: unknown; description?: unknown; data?: { content?: string } };
  if (node.tag === 'rt' || node.data?.content === 'attribution-footnote') return '';
  if (node.tag === 'br') return '\n';
  if (preserveRuby && node.tag === 'ruby' && Array.isArray(node.content)) {
    const base = node.content.map(item => glossaryText(item, true)).join('');
    const reading = node.content.filter(item => item && typeof item === 'object' && item.tag === 'rt')
      .map(item => glossaryText(item.content)).join('');
    return reading ? base + '〔' + reading + '〕' : base;
  }
  const text = glossaryText(node.content ?? node.text ?? node.description, preserveRuby || node.data?.content === 'example-sentence-a');
  if (!text) return '';
  if (node.data?.content === 'example-sentence-a') return '\nVí dụ: ' + text + '\n';
  if (node.data?.content === 'example-sentence-b') return '\n' + text + '\n';
  if (node.data?.content === 'sense') return '\n• ' + text.trim() + '\n';
  if (['div', 'li', 'p', 'tr', 'ul', 'ol'].includes(node.tag ?? '')) return '\n' + text + '\n';
  return text;
}

async function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('kanadojo-yomitan', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('dictionaries', { keyPath: 'title' });
      const entries = db.createObjectStore('entries', { autoIncrement: true });
      entries.createIndex('title', 'title');
      entries.createIndex('term', 'term');
      entries.createIndex('reading', 'reading');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function importYomitanDictionary(file: File) {
  const { default: JSZip } = await import('jszip');
  const archive = await JSZip.loadAsync(await file.arrayBuffer());
  const index = archive.file('index.json');
  if (!index && archive.file(/\.mdx$/i).length) {
    throw new Error('Đây là bản MDict (.mdx). Hãy chọn bản Yomitan (.zip).');
  }
  if (!index) throw new Error('Không tìm thấy index.json trong tệp Yomitan.');
  const info = JSON.parse(await index.async('string'));
  const title = typeof info.title === 'string' ? info.title.trim() : '';
  const banks = archive.file(/^term_(?:meta_)?bank_\d+\.json$/);
  if (![1, 2, 3].includes(info.format ?? info.version) || !title || !banks.length) {
    throw new Error('Tệp cần là từ điển Yomitan có dữ liệu từ vựng.');
  }

  const entries: DictionaryRecord[] = [];
  for (const bank of banks) {
    const rows: unknown[] = JSON.parse(await bank.async('string'));
    const metadata = bank.name.startsWith('term_meta_bank_');
    for (const row of rows) {
      if (!Array.isArray(row) || typeof row[0] !== 'string' || !row[0].trim()) continue;
      const term = normalized(row[0]);
      if (metadata) {
        if (row[1] !== 'freq') continue;
        const raw = row[2];
        const reading = typeof raw?.reading === 'string' ? normalized(raw.reading) : '';
        const frequency = raw?.frequency ?? raw;
        const label = frequency?.displayValue ?? frequency?.value ?? frequency;
        if (typeof label === 'string' || typeof label === 'number') {
          entries.push({ title, term, reading, tags: '', definitions: [String(label)], metadata });
        }
        continue;
      }
      const glossary = Array.isArray(row[5]) ? row[5] : row.slice(5);
      const definitions = glossary.map(item => glossaryText(item)).map(text => text.trim()).filter(Boolean);
      if (!definitions.length) continue;
      const reading = typeof row[1] === 'string' ? normalized(row[1]) : '';
      const tags = typeof row[2] === 'string' ? row[2] : '';
      entries.push({ title, term, reading, tags, definitions, metadata });
    }
  }
  if (!entries.length) throw new Error('Từ điển không có mục từ dạng văn bản hoặc dữ liệu tần suất.');

  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(['entries', 'dictionaries'], 'readwrite');
      const store = transaction.objectStore('entries');
      const cursor = store.index('title').openKeyCursor(IDBKeyRange.only(title));
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      cursor.onsuccess = () => {
        const result = cursor.result;
        if (result) {
          store.delete(result.primaryKey);
          result.continue();
        } else {
          for (const entry of entries) store.add(entry);
          transaction.objectStore('dictionaries').put({ title });
        }
      };
    });
  } finally {
    db.close();
  }
  return { title, count: entries.length };
}

const requestResult = <T,>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export async function lookupImportedDictionaries(text: string, rawReading: string) {
  const db = await openDatabase();
  try {
    const term = normalized(text);
    const kana = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(term)
      ? toHiragana(term)
      : '';
    const reading = toHiragana(rawReading.trim().split(/\s+/).at(-1) ?? '');
    const transaction = db.transaction(['entries', 'dictionaries'], 'readonly');
    const store = transaction.objectStore('entries');
    const requests = [store.index('term').getAll(term)];
    if (kana && kana !== term) requests.push(store.index('term').getAll(kana));
    if (kana) requests.push(store.index('reading').getAll(kana));
    const [dictionaries, results] = await Promise.all([
      requestResult(transaction.objectStore('dictionaries').getAllKeys()),
      Promise.all(requests.map(request => requestResult(request))),
    ]);
    const entries = (results.flat() as DictionaryRecord[]).sort((a, b) =>
      Number(b.term === term) - Number(a.term === term)
      || Number(b.reading === reading) - Number(a.reading === reading),
    );
    const groups = new Map(dictionaries.map(title => [String(title), [] as VietnameseLookup['entries']]));
    const seen = new Set<string>();
    for (const record of entries) {
      const group = groups.get(record.title);
      if (!group || group.length >= 12) continue;
      const key = JSON.stringify(record);
      if (seen.has(key)) continue;
      seen.add(key);
      group.push(record);
    }
    return [...groups].map(([title, entries]) => ({ title, entries }));
  } finally {
    db.close();
  }
}

export async function deleteImportedDictionary(title: string) {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(['entries', 'dictionaries'], 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      const entries = transaction.objectStore('entries');
      const cursor = entries.index('title').openKeyCursor(IDBKeyRange.only(title));
      cursor.onsuccess = () => {
        if (!cursor.result) return;
        entries.delete(cursor.result.primaryKey);
        cursor.result.continue();
      };
      transaction.objectStore('dictionaries').delete(title);
    });
  } finally {
    db.close();
  }
}
