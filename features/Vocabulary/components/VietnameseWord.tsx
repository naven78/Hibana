'use client';

import { useEffect, useRef, useState } from 'react';
import { useDisplayLanguage } from '@/shared/hooks/generic/useDisplayLanguage';
import { DictionaryExamples, KanjiDetails, wordKanji } from '@/features/Vocabulary/components/WordDetails';
import { BookOpen, Move, Maximize2, Upload, X } from 'lucide-react';
import FuriganaText from '@/shared/ui-composite/text/FuriganaText';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/components/popover';
import { floatingDictionaryStyles, useFloatingDictionary } from '@/features/Vocabulary/components/useFloatingDictionary';
import {
  firstVietnameseMeaning,
  type VietnameseLookup,
} from '@/features/Vocabulary/lib/vietnameseDictionaryTypes';

import { deleteImportedDictionary, importYomitanDictionary, lookupImportedDictionaries } from '@/features/Vocabulary/lib/importedDictionaries';

const preferencesKey = 'kanadojo-dictionary-display';

interface DictionaryPreferences {
  order: string[];
  disabled: string[];
}

function readDictionaryPreferences(): DictionaryPreferences {
  try {
    const value = JSON.parse(localStorage.getItem(preferencesKey) ?? 'null');
    if (Array.isArray(value?.order) && Array.isArray(value?.disabled)) return value;
  } catch {
    // Browser storage may be unavailable.
  }
  return { order: [], disabled: ['JPDBv2'] };
}

function dictionaryKind(title: string) {
  if (/^JLPT\b/i.test(title)) return 'Cấp độ JLPT';
  if (/^JPDB\b|^JPDBv\d/i.test(title)) return 'Hạng tần suất';
  return 'Định nghĩa';
}

interface WordProps {
  scanLabel?:string;
  text: string;
  reading?: string;
  className?: string;
  lang?: string;
}

export async function fetchDictionary(text: string, reading: string, signal: AbortSignal) {
  const query = new URLSearchParams({ term: text, reading });
  const response = await fetch(`/api/vietnamese-dictionary?${query}`, { signal });
  if (!response.ok) throw new Error('Dictionary unavailable');
  return (await response.json()) as VietnameseLookup;
}

export function VietnameseMeaning({ text, reading = '' }: WordProps) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [meaning, setMeaning] = useState<string>();

  useEffect(() => {
    if (!anchor.current) return;
    const controller = new AbortController();
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void fetchDictionary(text, reading, controller.signal)
        .then(result => setMeaning(firstVietnameseMeaning(result)))
        .catch(() => {});
    }, { rootMargin: '160px' });
    observer.observe(anchor.current);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [text, reading]);

  return <span ref={anchor} lang='vi' className='peer block text-xl text-(--main-color)'>{meaning}</span>;
}

export function VietnameseWord({ text, scanLabel, reading = '', className, lang = 'ja' }: WordProps) {
  const language = useDisplayLanguage();
  const vi = language === 'vi';
  const [open, setOpen] = useState(false);
  const [customTitles, setCustomTitles] = useState<string[]>([]);
  const [groups, setGroups] = useState<VietnameseLookup[]>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const [managing, setManaging] = useState(false);
  const [view, setView] = useState<'terms' | 'kanji' | 'examples'>('terms');
  const hasKanji = wordKanji(text).length > 0;
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<DictionaryPreferences>({ order: [], disabled: [] });

  const orderedGroups = [...(groups ?? [])].sort((first, second) => {
    const rank = (title: string) => {
      const index = preferences.order.indexOf(title);
      return index === -1 ? Infinity : index;
    };
    return rank(first.title) - rank(second.title);
  });
  const visibleGroups = orderedGroups.filter(group => !preferences.disabled.includes(group.title));
  const definitions = visibleGroups.filter(group => dictionaryKind(group.title) === 'Định nghĩa');
  const metadata = visibleGroups.filter(group => dictionaryKind(group.title) !== 'Định nghĩa');

  function updatePreferences(value: DictionaryPreferences) {
    setPreferences(value);
    try {
      localStorage.setItem(preferencesKey, JSON.stringify(value));
    } catch {
      setImportMessage('Không lưu được tuỳ chọn từ điển trên trình duyệt.');
    }
  }

  function moveDictionary(index: number, direction: number) {
    const order = orderedGroups.map(group => group.title);
    [order[index], order[index + direction]] = [order[index + direction], order[index]];
    updatePreferences({ ...preferences, order });
  }

  async function removeDictionary(title: string) {
    try {
      await deleteImportedDictionary(title);
      updatePreferences({
        order: preferences.order.filter(value => value !== title),
        disabled: preferences.disabled.filter(value => value !== title),
      });
      setGroups(current => current?.filter(group => group.title !== title));
      setRevision(value => value + 1);
    } catch {
      setImportMessage('Không gỡ được ' + title + '.');
    } finally {
      setPendingRemoval(null);
    }
  }

  async function importFiles(files: File[]) {
    if (!files.length) return;
    pinned.current = true;
    setImporting(true);
    const messages: string[] = [];
    for (const file of files) {
      try {
        const { title, count } = await importYomitanDictionary(file);
        messages.push(title + ' · ' + count.toLocaleString('vi') + ' mục');
      } catch (error) {
        messages.push(file.name + ' · ' + (error instanceof Error ? error.message : 'Không nhập được'));
      }
    }
    setImportMessage(messages.join('\n'));
    setImporting(false);
    setRevision(value => value + 1);
  }
  const pinned = useRef(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancelClose = () => clearTimeout(leaveTimer.current);
  const scheduleClose = () => {
    cancelClose();
    leaveTimer.current = setTimeout(() => {
      if (!pinned.current) setOpen(false);
    }, 250);
  };
  useEffect(() => () => clearTimeout(leaveTimer.current), []);
  const floating = useFloatingDictionary(open, () => { pinned.current = true; cancelClose(); });

  useEffect(() => {
    if (!open) return;
    setPreferences(readDictionaryPreferences());
    const controller = new AbortController();
    void Promise.allSettled([
      fetchDictionary(text, reading, controller.signal),
      Promise.all([
        lookupImportedDictionaries(text, reading).then(items=>{if(!controller.signal.aborted)setCustomTitles(items.map(item=>item.title));return items}).catch(()=>[] as VietnameseLookup[]),
        fetch('/api/mobile-dictionaries?' + new URLSearchParams({ term: text, reading }), { signal: controller.signal })
          .then(response => response.ok ? response.json() as Promise<VietnameseLookup[]> : [])
          .catch(() => [] as VietnameseLookup[]),
      ]).then(([imported, bundled]) => [...new Map([...bundled, ...imported].map(group => [group.title, group])).values()]),
    ]).then(([builtin, imported]) => {
      if (controller.signal.aborted) return;
      const dictionaries = imported.status === 'fulfilled' ? imported.value : [];
      if (builtin.status === 'fulfilled' && !dictionaries.some(group => group.title === builtin.value.title)) {
        dictionaries.unshift(builtin.value);
      }
      setGroups(dictionaries);
      setFailed(builtin.status === 'rejected' || imported.status === 'rejected');
    });
    return () => controller.abort();
  }, [open, text, reading, revision]);

  if (lang !== 'ja' || !text) {
    return <FuriganaText text={text} reading={reading} className={className} lang={lang} />;
  }

  return (
    <Popover open={open} onOpenChange={next => {
      setOpen(next);
      pinned.current = next;
    }}>
      <PopoverTrigger asChild>
        <button
          type='button'
          onPointerEnter={event => {
            if (scanLabel || event.pointerType !== 'mouse') return;
            cancelClose();
            setOpen(true);
          }}
          onPointerLeave={scheduleClose}
          onClick={event => {
            if (open && !pinned.current) {
              pinned.current = true;
              event.preventDefault();
            }
          }}
          aria-label={vi ? `Tra từ ${text}` : `Look up ${text}`}
          className={scanLabel?'scan-lookup':'inline-flex cursor-pointer items-center gap-2 rounded-md text-start hover:text-(--main-color) focus-visible:outline-2'}
        >
          {scanLabel || <FuriganaText text={text} reading={reading} className={className} lang='ja' />}
          {!scanLabel && <BookOpen size={16} aria-hidden='true' />}
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={floating.content}
        lang={language}
        aria-label={vi ? 'Tra nhiều từ điển' : 'Dictionary lookup'}
        align='start'
        data-dictionary=""
        sideOffset={6}
        onPointerEnter={cancelClose}
        onPointerLeave={scheduleClose}
        onOpenAutoFocus={event => {
          if (!pinned.current) event.preventDefault();
        }}
        className='z-[100] w-auto overflow-hidden rounded-2xl border-[#444976] bg-[#181d38] p-0 text-slate-100 shadow-2xl'
      >
        <div
          ref={floating.pane}
          className='flex h-[30rem] w-[31rem] flex-col overflow-hidden rounded-md'
          style={{
            minWidth: 'min(15.5rem, calc(100vw - 1rem))',
            minHeight: 'min(15rem, calc(100vh - 1rem))',
            maxWidth: 'min(calc(100vw - 1rem), var(--radix-popover-content-available-width))',
            maxHeight: 'min(calc(100vh - 1rem), var(--radix-popover-content-available-height))',
          }}
        >
          <div className='flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-(--border-color) px-3 py-2'>
            <style>{floatingDictionaryStyles}</style>
            <div className='flex min-w-0 items-center gap-1'>
              <button type='button' {...floating.moveHandle}
                aria-label={vi ? 'Di chuyển cửa sổ tra từ' : 'Move dictionary window'}
                title={vi ? 'Kéo để di chuyển (hoặc dùng phím mũi tên)' : 'Drag to move (or use arrow keys)'}
                className='shrink-0 cursor-move rounded p-2 hover:bg-white/10 focus-visible:outline-2'>
                <Move size={18} aria-hidden='true' />
              </button>
              <span lang='ja' className='text-xl font-semibold text-white'>{text}</span>
            </div>
            <div className='flex min-w-0 flex-wrap items-center gap-2'>
              <button type='button' aria-pressed={managing} className='cursor-pointer rounded px-2 py-1 text-sm hover:bg-white/10' onClick={() => { pinned.current = true; setManaging(value => !value); }}>{vi ? 'Quản lý' : 'Manage'}</button>
              <input
                ref={fileInput}
                type='file'
                accept='.zip,application/zip'
                multiple
                hidden
                onChange={event => {
                  const files = Array.from(event.currentTarget.files ?? []);
                  event.currentTarget.value = '';
                  void importFiles(files);
                }}
              />
              <button
                type='button'
                disabled={importing}
                onClick={() => {
                  pinned.current = true;
                  fileInput.current?.click();
                }}
                className='inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-sm hover:bg-(--background-color)'
              >
                <Upload size={14} /> {importing ? (vi ? 'Đang nhập…' : 'Importing…') : (vi ? 'Nhập Yomitan (.zip)' : 'Import Yomitan (.zip)')}
              </button>
              <button
                type='button'
                aria-label={vi ? 'Đóng từ điển' : 'Close dictionary'}
                onClick={() => { pinned.current = false; setOpen(false); }}
                className='cursor-pointer rounded p-1 hover:bg-(--background-color)'
              >
                <X size={16} />
              </button>
            </div>
          </div>
          {!managing && <div className='flex shrink-0 gap-1 border-b border-indigo-900 px-2 py-1' aria-label={vi ? 'Nội dung tra từ' : 'Lookup sections'}>
            {([
              ['terms', vi ? 'Từ vựng' : 'Vocabulary'],
              ...(hasKanji ? [['kanji', vi ? 'Hán tự' : 'Kanji'] as const] : []),
              ['examples', vi ? 'Mẫu câu' : 'Examples'],
            ] as const).map(([value, label]) => <button
              key={value}
              type='button'
              aria-pressed={view === value}
              onClick={() => { pinned.current = true; setView(value); }}
              className={'rounded-md px-2.5 py-1.5 text-sm '+(view === value ? 'bg-indigo-300 text-indigo-950' : 'text-slate-300 hover:bg-slate-800')}
            >{label}</button>)}
          </div>}
          <div tabIndex={0} aria-label={vi ? 'Kết quả từ điển' : 'Dictionary results'} className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3'>
            {importMessage && <p role='status' className='py-2 text-sm whitespace-pre-line'>{importMessage}</p>}
            {failed && <p role='status' className='py-2 text-sm'>{vi ? 'Một số từ điển không khả dụng.' : 'Some dictionaries are unavailable.'}</p>}
            {!groups && <p role='status' className='py-3'>{vi ? 'Đang tra từ…' : 'Looking up…'}</p>}
            {managing && (
              <div className='space-y-2 py-2' aria-label='Danh sách từ điển'>
                {orderedGroups.map((group, index) => (
                  <div key={group.title} className='rounded-md border border-white/15 p-2'>
                    <label className='flex items-center gap-2 text-sm font-semibold'>
                      <input
                        type='checkbox'
                        checked={!preferences.disabled.includes(group.title)}
                        onChange={() => updatePreferences({
                          ...preferences,
                          disabled: preferences.disabled.includes(group.title)
                            ? preferences.disabled.filter(title => title !== group.title)
                            : [...preferences.disabled, group.title],
                        })}
                      />
                      {group.title}
                    </label>
                    <div className='mt-1 flex items-center gap-2 text-xs'>
                      <span className='mr-auto text-slate-300'>{dictionaryKind(group.title)}</span>
                      <button type='button' disabled={index === 0} aria-label={'Đưa lên ' + group.title} onClick={() => moveDictionary(index, -1)}>↑</button>
                      <button type='button' disabled={index === orderedGroups.length - 1} aria-label={'Đưa xuống ' + group.title} onClick={() => moveDictionary(index, 1)}>↓</button>
                      {customTitles.includes(group.title) && (
                        <button type='button' className='text-red-300' onClick={() => setPendingRemoval(group.title)}>
                          Gỡ
                        </button>
                      )}
                    </div>
                    {pendingRemoval === group.title && (
                      <div className='mt-2 flex gap-3 text-xs'>
                        <button type='button' className='text-red-300' onClick={() => void removeDictionary(group.title)}>Xác nhận gỡ {group.title}</button>
                        <button type='button' onClick={() => setPendingRemoval(null)}>Hủy</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {!managing && view === 'kanji' && hasKanji && <KanjiDetails text={text} vi={vi} />}
            {!managing && view === 'examples' && groups && <DictionaryExamples groups={visibleGroups} vi={vi} />}
            {!managing && view === 'terms' && visibleGroups.length === 0 && groups && <p className='py-3 text-sm'>Chưa có từ điển được bật. Mở Quản lý để bật một bộ.</p>}
            {!managing && view === 'terms' && metadata.length > 0 && (
              <div className='flex flex-wrap gap-1.5 border-b border-indigo-900/70 py-3' aria-label='Cấp độ và tần suất'>
                {metadata.map(group => (
                  <div key={group.title} className='inline-flex flex-wrap items-baseline gap-x-1.5 rounded-md bg-slate-800 px-2 py-1 text-xs'>
                    <span className='font-semibold text-slate-300'>{group.title}</span>
                    {group.entries.length === 0 && <span className='text-slate-400'>—</span>}
                    {group.entries.map((entry, index) => (
                      <span key={index} className='text-teal-200'>
                        {entry.reading && <span lang='ja'>{entry.reading} </span>}{entry.definitions.join(', ')}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            )}
            {!managing && view === 'terms' && definitions.map(group => (
              <section key={group.title} aria-label={group.title} className='my-3 overflow-hidden rounded-lg border border-indigo-900/75 bg-teal-950/40'>
                <h3 className='border-b border-indigo-900/75 bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-200'>{group.title}</h3>
                {!group.entries.length && <p className='px-3 py-2 text-sm text-slate-400'>{vi ? 'Không có mục khớp.' : 'No matching entries.'}</p>}
                {group.entries.map((entry, index) => (
                  <article key={index} className='space-y-2 border-b border-indigo-900/60 px-3 py-3 last:border-0'>
                    <p lang='ja' className='flex flex-wrap items-baseline gap-x-2'>
                      {entry.term !== text && <strong className='text-base text-white'>{entry.term}</strong>}
                      {entry.reading && entry.reading !== entry.term && <span className='text-sm font-medium text-teal-200'>{entry.reading}</span>}
                      {entry.tags && <span className='rounded bg-slate-800 px-1.5 py-0.5 text-xs text-slate-300'>{entry.tags}</span>}
                    </p>
                    {entry.definitions.map((definition, definitionIndex) => {
                      const lines = definition.replace(/ (?=\[\d+\]\s)/g, '\n').split(/\n+/).map(line => line.trim()).filter(Boolean);
                      return (
                        <div key={definitionIndex} className='space-y-1.5 text-sm leading-relaxed break-words'>
                          {lines.map((line, lineIndex) => (
                            <p key={lineIndex} className={line.startsWith('Ví dụ:') ? 'border-l-2 border-sky-700 pl-2 text-slate-300' : undefined}>{line}</p>
                          ))}
                        </div>
                      );
                    })}
                  </article>
                ))}
              </section>
            ))}
          </div>
          <div className='flex shrink-0 justify-end border-t border-indigo-900'>
            <button type='button' {...floating.resizeHandle}
              aria-label={vi ? 'Đổi kích thước cửa sổ tra từ' : 'Resize dictionary window'}
              title={vi ? 'Kéo để đổi kích thước (hoặc dùng phím mũi tên)' : 'Drag to resize (or use arrow keys)'}
              className='cursor-se-resize rounded p-2 hover:bg-white/10 focus-visible:outline-2'>
              <Maximize2 size={18} aria-hidden='true' />
            </button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
