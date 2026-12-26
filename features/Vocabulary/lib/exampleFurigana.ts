export interface ReadingPart {
  text: string;
  reading?: string;
}

interface Tokenizer {
  tokenize(text: string): { surface_form: string; reading?: string; basic_form?: string; pos?:string }[];
}

interface Kuromoji {
  builder(options: { dicPath: string }): {
    build(callback: (error: Error | null, tokenizer: Tokenizer) => void): void;
  };
}

let pendingTokenizer: Promise<Tokenizer> | undefined;
const containsKanji = /[\p{Script=Han}々]/u;

export function getTokenizer() {
  pendingTokenizer ??= new Promise<Tokenizer>((resolve, reject) => {
    const start = () => {
      const library = (window as Window & { kuromoji?: Kuromoji }).kuromoji;
      if (!library) { reject(new Error('Japanese tokenizer unavailable')); return; }
      library.builder({ dicPath: '/hibana-reading/dict' }).build((error, tokenizer) => {
        if (error) reject(error);
        else resolve(tokenizer);
      });
    };
    if ((window as Window & { kuromoji?: Kuromoji }).kuromoji) { start(); return; }
    const script = document.createElement('script');
    script.src = '/hibana-reading/kuromoji.js';
    script.onload = start;
    script.onerror = () => { script.remove(); reject(new Error('Japanese tokenizer unavailable')); };
    document.head.append(script);
  }).catch(error => { pendingTokenizer = undefined; throw error; });
  return pendingTokenizer;
}

const hiragana = (text: string) => text.replace(/[ァ-ヶ]/g, kana => String.fromCharCode(kana.charCodeAt(0) - 0x60));

function align(text: string, reading?: string): ReadingPart[] {
  if (!reading || !containsKanji.test(text) || !/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(reading)) return [{ text }];
  const chunks = text.match(/[\p{Script=Han}々]+|[^\p{Script=Han}々]+/gu) ?? [text];
  const pattern = chunks.map(chunk => containsKanji.test(chunk) ? '(.+?)' : hiragana(chunk).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
  const matches = new RegExp('^' + pattern + '$', 'u').exec(hiragana(reading));
  if (!matches) return [{ text, reading: hiragana(reading) }];
  let index = 1;
  return chunks.map(chunk => containsKanji.test(chunk) ? { text: chunk, reading: matches[index++] } : { text: chunk });
}

export async function annotateExample(sentence: string, readings: ReadonlyMap<string, string>): Promise<ReadingPart[]> {
  const tokenizer = await getTokenizer().catch(() => undefined);
  const parts: ReadingPart[] = [];
  const knownWords = [...readings.keys()].filter(word => word.length > 1).sort((a, b) => b.length - a.length);
  for (let offset = 0; offset < sentence.length;) {
    const explicit = /^([\p{Script=Han}々]+)[（(\[〔]([ぁ-ゖァ-ヶー]+)[）)\]〕]/u.exec(sentence.slice(offset));
    const known = knownWords.find(word => sentence.startsWith(word, offset));
    if (explicit) {
      parts.push(...align(explicit[1], explicit[2]));
      offset += explicit[0].length;
    } else if (known) {
      parts.push(...align(known, readings.get(known)));
      offset += known.length;
    } else {
      let end = offset + 1;
      while (end < sentence.length && !knownWords.some(word => sentence.startsWith(word, end)) && !/^[\p{Script=Han}々]+[（(\[〔][ぁ-ゖァ-ヶー]+[）)\]〕]/u.test(sentence.slice(end))) end++;
      const run = sentence.slice(offset, end);
      const tokens = tokenizer?.tokenize(run);
      parts.push(...(tokens?.length && tokens.map(token => token.surface_form).join('') === run
        ? tokens.flatMap(token => align(token.surface_form, readings.get(token.surface_form) ?? token.reading))
        : [{ text: run }]));
      offset = end;
    }
  }
  return parts;
}
