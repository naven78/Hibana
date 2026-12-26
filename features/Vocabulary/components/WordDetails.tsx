'use client';

import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Volume2 } from 'lucide-react';
import { annotateExample, type ReadingPart } from '@/features/Vocabulary/lib/exampleFurigana';
import type { VietnameseLookup } from '@/features/Vocabulary/lib/vietnameseDictionaryTypes';

interface CharacterDetails {
  on: string[];
  kun: string[];
  meanings: string[];
  count: number;
  freq: number;
  level?: string;
  hanviet?: string;
  vi?: string;
  strokes?: string[];
  numbers?: [number, number, number][];
  components?: string[];
  radicals?: string[];
  compounds?: [string, string, string, string][];
}

interface RadicalData {
  canonical: Record<string, string>;
  glosses: Record<string, [string, string]>;
}

const radicalAliases: Record<string, string> = {
  亻: '人', 㣺: '心', 忄: '心', 扌: '手', 氵: '水', 氺: '水', 灬: '火', 爫: '爪',
  犭: '犬', 牜: '牛', 礻: '示', 衤: '衣', 艹: '艸', '⺮': '竹', 辶: '辵', 廾: '廾',
  刂: '刀', 攵: '攴', 罒: '网', '⺌': '小', 耂: '老', 飠: '食', 訁: '言', 龵: '手',
  乚: '乙', 㔾: '卩', 丷: '八', 川: '巛', 王: '玉', 西: '襾', 覀: '襾', 旡: '无',
};
let radicalRequest: Promise<RadicalData> | undefined;

function loadRadicals() {
  radicalRequest ??= fetch('/kanji-details/radicals.json').then(response => {
    if (!response.ok) throw Error('Radical data unavailable');
    return response.json() as Promise<RadicalData>;
  }).catch(error => { radicalRequest = undefined; throw error; });
  return radicalRequest;
}

function RadicalList({ glyphs, canonical, glosses }: {
  glyphs: string[];
  canonical?: string;
  glosses?: RadicalData['glosses'];
}) {
  return <ul className='mt-1 space-y-1 text-sm'>{glyphs.map(glyph => {
    const key = glyph === '阝' ? canonical : (radicalAliases[glyph] ?? glyph.normalize('NFKC'));
    const info = key ? glosses?.[key] : undefined;
    return <li key={glyph} className='flex items-baseline gap-2'>
      <strong lang='ja' className='min-w-6 text-base'>{glyph}</strong>
      {info && <span lang='vi'><strong className='capitalize text-sky-200'>{info[0]}</strong><span className='ml-2 text-slate-300'>{info[1]}</span></span>}
    </li>;
  })}</ul>;
}

function ExampleSentence({ sentence, readings, vi }: { sentence: string; readings: ReadonlyMap<string, string>; vi: boolean }) {
  const [parts, setParts] = useState<ReadingPart[]>();
  useEffect(() => {
    let active = true;
    void annotateExample(sentence, readings).then(result => { if (active) setParts(result); }).catch(() => {});
    return () => { active = false; };
  }, [sentence, readings]);
  const plain = parts?.map(part => part.text).join('') ?? sentence;
  return <div className='flex items-start justify-between gap-2'>
    <p lang='ja' className='text-base leading-loose'>{parts ? parts.map((part, index) => part.reading
      ? <ruby key={index}>{part.text}<rt className='text-sky-200'>{part.reading}</rt></ruby>
      : <span key={index}>{part.text}</span>) : sentence}</p>
    <Speaker text={plain} vi={vi} />
  </div>;
}

const buckets = new Map<number, Promise<Record<string, CharacterDetails>>>();
const colors = ['#67e8f9', '#fda4af', '#fcd34d', '#a7f3d0', '#c4b5fd'];

function loadCharacter(character: string) {
  const bucket = (character.codePointAt(0) ?? 0) % 128;
  if (!buckets.has(bucket)) {
    const task = fetch('/kanji-details/' + bucket + '.json').then(response => {
      if (!response.ok) throw Error('Kanji data unavailable');
      return response.json() as Promise<Record<string, CharacterDetails>>;
    }).catch(error => {
      buckets.delete(bucket);
      throw error;
    });
    buckets.set(bucket, task);
  }
  return buckets.get(bucket)!.then(data => data[character]);
}

export const wordKanji = (word: string) =>
  [...new Set(Array.from(word).filter(char => /\p{Script=Han}/u.test(char)))];

function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  const voice = new SpeechSynthesisUtterance(text);
  voice.lang = 'ja-JP';
  const japanese = speechSynthesis.getVoices().find(item => /^ja\b/i.test(item.lang) && item.localService);
  if (japanese) voice.voice = japanese;
  speechSynthesis.cancel();
  speechSynthesis.speak(voice);
}

function Speaker({ text, vi }: { text: string; vi: boolean }) {
  return <button type='button' className='rounded-md border border-slate-600 p-2 hover:bg-slate-700' aria-label={(vi ? 'Đọc ' : 'Pronounce ') + text} onClick={() => speak(text)}><Volume2 size={15} aria-hidden='true' /></button>;
}

function StrokeDiagram({ data, vi }: { data: CharacterDetails; vi: boolean }) {
  const paths = data.strokes ?? [];
  const [step, setStep] = useState(paths.length);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setStep(value => Math.min(value + 1, paths.length)), 425);
    return () => window.clearInterval(id);
  }, [playing, paths.length]);
  useEffect(() => { if (step === paths.length) setPlaying(false); }, [step, paths.length]);
  if (!paths.length) return null;
  return (
    <div className='rounded-xl border border-slate-700 bg-slate-900/70 p-3'>
      <svg viewBox='0 0 109 109' role='img' aria-label={vi ? 'Sơ đồ thứ tự nét' : 'Stroke order diagram'} className='mx-auto block w-full max-w-44'>
        <path d='M54.5 1V108 M1 54.5H108' stroke='#475569' strokeDasharray='2 3' />
        {paths.map((path, index) => <path key={index} d={path} fill='none' stroke={index < step ? colors[index % colors.length] : '#334155'} strokeWidth='3' strokeLinecap='round' strokeLinejoin='round' />)}
        {data.numbers?.filter(([, , index]) => index <= step).map(([x,y,index]) => <text key={index} x={x} y={y} fontSize='7' fill='#f8fafc'>{index}</text>)}
      </svg>
      <div className='mt-2 flex items-center gap-2'>
        <button type='button' onClick={() => { setStep(0); setPlaying(true); }} className='flex shrink-0 items-center gap-1 rounded-md border border-slate-600 px-2 py-1.5 text-xs hover:bg-slate-700'><RotateCcw size={13} />{vi ? 'Phát lại' : 'Replay'}</button>
        <input type='range' min='0' max={paths.length} value={step} aria-label={vi ? 'Nét đang xem' : 'Visible strokes'} className='min-w-0 flex-1 accent-sky-300' onChange={event => { setPlaying(false); setStep(Number(event.target.value)); }} />
        <span className='text-xs tabular-nums text-slate-300'>{step}/{paths.length}</span>
      </div>
    </div>
  );
}

export function KanjiDetails({ text, vi }: { text: string; vi: boolean }) {
  const characters = useMemo(() => wordKanji(text), [text]);
  const [radicals, setRadicals] = useState<RadicalData>();
  useEffect(() => { void loadRadicals().then(setRadicals).catch(() => {}); }, []);
  const [chosen, setChosen] = useState('');
  const character = characters.includes(chosen) ? chosen : (characters[0] ?? '');
  const [result, setResult] = useState<{ char: string; data?: CharacterDetails }>();
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!character) return;
    let active = true;
    void loadCharacter(character).then(data => { if (active) setResult({ char: character, data }); }).catch(() => { if (active) setResult({ char: character }); });
    try { setNote(localStorage.getItem('kanadojo-kanji-note:' + character) ?? ''); } catch { setNote(''); }
    setSaved(false);
    return () => { active = false; };
  }, [character]);
  const data = result?.char === character ? result.data : undefined;
  function saveNote() {
    try {
      localStorage.setItem('kanadojo-kanji-note:' + character, note.trim());
      setSaved(true);
    } catch { setSaved(false); }
  }
  const canonical = radicals?.canonical[character];
  const primary = canonical ? [canonical] : (data?.radicals ?? []);
  const components = [...new Set([...(data?.radicals ?? []), ...(data?.components ?? [])])].filter(item => item !== canonical && item !== '阝');
  const heading = 'mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300';
  return <div className='space-y-3 py-3'>
    <div className='flex flex-wrap gap-1.5' aria-label={vi ? 'Chọn Hán tự' : 'Choose a kanji'}>
      {characters.map(item => <button key={item} lang='ja' type='button' aria-pressed={item === character} onClick={() => setChosen(item)} className={'rounded-md border px-3 py-1 text-lg '+(item === character ? 'border-sky-300 bg-sky-950 text-sky-100' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}>{item}</button>)}
    </div>
    {result?.char !== character && <p role='status' className='text-sm text-slate-300'>{vi ? 'Đang tải Hán tự…' : 'Loading kanji…'}</p>}
    {result?.char === character && !data && <p className='text-sm text-slate-300'>{vi ? 'Chưa có dữ liệu cho chữ này.' : 'No character data available.'}</p>}
    {data && <>
      <section className='space-y-2 rounded-xl border border-slate-700 p-3'>
        <div className='flex flex-wrap items-baseline gap-x-3'><strong lang='ja' className='text-4xl'>{character}</strong>{data.hanviet && <span lang='vi' className='font-semibold text-sky-200'>{data.hanviet}</span>}</div>
        <dl className='grid grid-cols-3 gap-2 text-sm'>
          <div><dt className='text-xs text-slate-400'>{vi ? 'Số nét' : 'Strokes'}</dt><dd>{data.strokes?.length || data.count || '—'}</dd></div>
          <div><dt className='text-xs text-slate-400'>JLPT</dt><dd>{data.level ?? '—'}</dd></div>
          <div><dt className='text-xs text-slate-400'>{vi ? 'Tần suất chữ' : 'Kanji frequency'}</dt><dd>{data.freq ? '#' + data.freq : '—'}</dd></div>
        </dl>
        {([['Onyomi', data.on], ['Kunyomi', data.kun]] as const).map(([label, readings]) => readings.length > 0 && <div key={label} className='flex flex-wrap items-center gap-1.5 text-sm'><strong className='mr-1 text-slate-300'>{label}</strong>{readings.map(reading => <button key={reading} type='button' lang='ja' onClick={() => speak(reading.replaceAll('.', '').replaceAll('-', ''))} className='rounded-md bg-slate-800 px-2 py-1 text-sky-200 hover:bg-slate-700'>{reading}</button>)}</div>)}
      </section>
      <StrokeDiagram key={character} data={data} vi={vi} />
      {(primary.length > 0 || components.length > 0) && <section className='space-y-2 rounded-xl border border-slate-700 p-3'>
        {primary.length > 0 && <div><h3 className={heading}>{vi ? 'Bộ thủ chính' : 'Main radical'}</h3><RadicalList glyphs={primary} canonical={canonical} glosses={radicals?.glosses} /></div>}
        {components.length > 0 && <div><h3 className={heading}>{vi ? 'Thành phần' : 'Components'}</h3><RadicalList glyphs={components} canonical={canonical} glosses={radicals?.glosses} /></div>}
      </section>}
      {(data.vi || data.meanings.length > 0) && <section className='rounded-xl border border-slate-700 p-3'>
        <h3 className={heading}>{vi ? 'Nghĩa' : 'Meanings'}</h3>
        {vi && data.vi && <p lang='vi' className='whitespace-pre-line text-sm'>{data.vi}</p>}
        {(!vi || !data.vi) && data.meanings.length > 0 && <p lang='en' className='text-sm'>{data.meanings.join('; ')}</p>}
        <p className='mt-2 text-xs text-slate-400'>{vi && data.vi ? 'Mazii (Vietnamese)' : 'KANJIDIC2'}</p>
      </section>}
      {data.compounds?.length ? <section className='rounded-xl border border-slate-700 p-3'>
        <h3 className={heading}>{vi ? 'Từ có chữ này · Mazii' : 'Words containing this kanji · Mazii'}</h3>
        <ul className='divide-y divide-slate-800'>{data.compounds.slice(0, 8).map(([word, reading, hanviet, gloss]) => <li key={word} className='py-1.5 text-sm'><strong lang='ja' className='text-sky-200'>{word}</strong> <span lang='ja'>{reading}</span> {hanviet && <span className='text-xs text-slate-400'>{hanviet}</span>}<p className='text-slate-300'>{gloss}</p></li>)}</ul>
      </section> : null}
    </>}
    {character && <section className='rounded-xl border border-slate-700 p-3'>
      <label htmlFor='hibana-kanji-note' className={heading}>{vi ? 'Ghi nhớ cá nhân' : 'Personal mnemonic'}</label>
      <textarea id='hibana-kanji-note' value={note} maxLength={2000} onChange={event => { setNote(event.target.value); setSaved(false); }} rows={2} className='my-2 block w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm' />
      <button type='button' className='rounded-md border border-slate-600 px-2 py-1 text-xs hover:bg-slate-700' onClick={saveNote}>{vi ? 'Lưu ghi chú' : 'Save note'}</button>
      {saved && <span role='status' className='ml-2 text-xs text-slate-300'>{vi ? 'Đã lưu trên thiết bị' : 'Saved on this device'}</span>}
    </section>}
    <a href='/kanji-details/credits.txt' target='_blank' rel='noreferrer' className='text-xs text-slate-400 underline'>{vi ? 'Nguồn dữ liệu Hán tự' : 'Kanji data credits'}</a>
  </div>;
}

export function DictionaryExamples({ groups, vi }: { groups: VietnameseLookup[]; vi: boolean }) {
  const readings = useMemo(() => {
    const result = new Map<string, string>();
    for (const { entries } of groups) for (const { term, reading } of entries) {
      if (term && wordKanji(term).length && /^[ぁ-ゖァ-ヶー]+$/u.test(reading) && !result.has(term)) result.set(term, reading);
    }
    return result;
  }, [groups]);
  const examples = useMemo(() => {
    const sentences = new Map<string, { source: string; sentence: string; translation?: string }>();
    for (const group of groups) for (const entry of group.entries) for (const definition of entry.definitions) {
      const lines = definition.split(/\n+/).map(line => line.trim()).filter(Boolean);
      lines.forEach((line, index) => {
        const sentence = /^(?:Ví dụ|Example)\s*:\s*(.+)$/i.exec(line)?.[1];
        if (!sentence || !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(sentence) || sentences.has(sentence)) return;
        const next = lines[index + 1];
        const translation = next && !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(next) && !/^•/.test(next) ? next : undefined;
        sentences.set(sentence, { source: group.title, sentence, translation });
      });
    }
    return [...sentences.values()].slice(0, 24);
  }, [groups]);
  return <div className='space-y-2 py-3'>
    {examples.length === 0 && <p className='text-sm text-slate-300'>{vi ? 'Các từ điển đang bật chưa có câu ví dụ cho từ này.' : 'The enabled dictionaries have no example sentences for this word.'}</p>}
    {examples.map(({ sentence, translation, source }) => <article key={sentence} className='rounded-xl border border-slate-700 p-3'>
      <ExampleSentence sentence={sentence} readings={readings} vi={vi} />
      {translation && <p className='mt-1 text-sm text-slate-300'>{translation}</p>}
      <p className='mt-2 text-xs text-slate-400'>{source}</p>
    </article>)}
  </div>;
}
