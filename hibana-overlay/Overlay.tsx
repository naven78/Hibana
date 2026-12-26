import { readNative } from 'hibana-lens';
import { createRoot } from 'react-dom/client';
import { useEffect, useRef, useState } from 'react';
import { VietnameseWord } from '@/features/Vocabulary/components/VietnameseWord';
import { getTokenizer } from '@/features/Vocabulary/lib/exampleFurigana';
import { useDisplayLanguage } from '@/shared/hooks/generic/useDisplayLanguage';
import { ScanLine, X, RotateCw, Power } from 'lucide-react';

type Piece = {
  label: string;
  base: string;
  reading: string;
  left: number;
  width: number;
};
type Line = {
  text: string;
  x: number;
  y: number;
  a: number;
  w: number;
  h: number;
  centers?: number[];
  parts: Piece[];
};
type Phone = {
  send: (type: string) => void;
  active: boolean;
  pending?: string;
};
declare global {
  interface Window {
    hibanaScan?: Phone;
  }
}
async function split(lines: Line[]) {
  const tokenizer = await getTokenizer().catch(() => null);
  const seg =
    typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter('ja', { granularity: 'word' })
      : null;
  return lines.map(line => {
    const str = line.text;
    const units: {
      label: string;
      base: string;
      reading: string;
      offset: number;
    }[] = [];
    const jp = /[ぁ-ヿ一-龯々]/.test(str);
    if (tokenizer && jp) {
      let offset = 0;
      for (const token of tokenizer.tokenize(str)) {
        let label = token.surface_form,
          base =
            token.basic_form && token.basic_form !== '*'
              ? token.basic_form
              : label;
        const last = units[units.length - 1];
        if (
          last &&
          token.pos === '助動詞' &&
          /^(た|ます|まし|ない|れる|られる|たい|せる)$/.test(label)
        ) {
          last.label += label;
          last.reading = '';
        } else
          units.push({
            label,
            base,
            reading:
              base === label
                ? (token.reading || '').replace(/[ァ-ヶ]/g, c =>
                    String.fromCharCode(c.charCodeAt(0) - 96),
                  )
                : '',
            offset,
          });
        offset += label.length;
      }
    } else
      for (const item of seg
        ? Array.from(seg.segment(str))
        : Array.from(str.matchAll(/\S+/g), m => ({
            index: m.index!,
            segment: m[0],
          })))
        units.push({
          label: item.segment,
          base: item.segment,
          reading: '',
          offset: item.index,
        });
    const c = line.centers;
    function at(i: number) {
      if (i <= 0) return 0;
      if (i >= str.length) return 1;
      return c?.length === str.length ? (c[i - 1] + c[i]) / 2 : i / str.length;
    }
    return {
      ...line,
      parts: units
        .filter(u => u.label.trim())
        .map(u => ({
          ...u,
          left: 100 * at(u.offset),
          width: 100 * (at(u.offset + u.label.length) - at(u.offset)),
        })),
    };
  });
}

const params = new URLSearchParams(location.hash.slice(1));
const control = (cmd: string) => {
  if ((window as any).desktopOCR) (window as any).desktopOCR.send(cmd);
  else location.href = '/__scan/' + cmd;
};
function Layer() {
  const [lines, setLines] = useState<Line[]>([]),
    [busy, progress] = useState('…'),
    [failed, fail] = useState(false);
  const vi = useDisplayLanguage() === 'vi';
  const t = (v: string, e: string) => (vi ? v : e);
  const [dims, size] = useState([1, 1]),
    [bottom, move] = useState(false);
  const desktop = (window as any).desktopOCR;
  const nativeToolbar = (window as any).HibanaToolbar;
  const nativeMode = nativeToolbar?.getEngine?.();
  const requested = params.get('engine');
  const saved = nativeMode === 'manga' || nativeMode === 'v5' ? nativeMode : requested === 'manga' || requested === 'v5' || requested === 'screen' ? requested : localStorage.getItem('hibana.scan.mode');
  const defaultMode =
    saved === 'v5' || saved === 'manga' || (desktop?.screen && saved === 'screen')
      ? saved
      : desktop?.screen
        ? 'screen'
        : 'manga';
  const preferredEngine = useRef(defaultMode);
  const [engine, select] = useState<string>(defaultMode),
    [menu, open] = useState(false),
    [confirm, ask] = useState(false);
  const [note, tell] = useState(''),
    [photo, save] = useState<Blob>();
  const [fine, setFine] = useState(params.has('fine'));
  const hasImage = useRef(false);
  const worker = useRef<Worker | undefined>(undefined);
  const serial = useRef(0);
  const readyEngine = useRef<string | undefined>(undefined);
  const frameRequest = useRef<AbortController | undefined>(undefined);
  const handler = useRef<((data: any) => void) | undefined>(undefined);
  const crash = useRef<(() => void) | undefined>(undefined);
  function getWorker() {
    if (!worker.current) {
      const w = new Worker('/ocr/scan.mjs', { type: 'module' });
      worker.current = w;
      w.onmessage = ({ data }) => handler.current?.(data);
      w.onerror = () => {
        w.terminate();
        if (worker.current === w) { worker.current = undefined; readyEngine.current = undefined; }
        crash.current?.();
      };
    }
    return worker.current;
  }
  const modes = [
    ...(desktop?.screen
      ? [
          [
            'screen',
            'Chrome ScreenAI',
            t('Trên máy · Windows', 'On device · Windows'),
          ],
        ]
      : []),
    [
      'manga',
      'PaddleOCR v6 Manga',
      t('Trên máy · Truyện tranh Nhật', 'On device · Japanese manga'),
    ],
    ['v5', 'PaddleOCR v5', t('Trên máy · Tổng quát', 'On device · General')],
    [
      'lens',
      'Google Lens',
      t('Qua mạng · Hỏi trước khi gửi', 'Online · Ask before sending'),
    ],
  ].filter(m => process.env.HIBANA_PUBLIC_APK !== '1' || m[0] !== 'lens');
  function choose(id: string) {
    open(false);
    ask(false);
    tell('');
    if (id !== 'lens') {
      preferredEngine.current = id;
      localStorage.setItem('hibana.scan.mode', id);
      if (id === 'manga' || id === 'v5') nativeToolbar?.setEngine?.(id);
      desktop?.setEngine?.(id);
    }
    select(id);
  }
  useEffect(() => {
    const clear = () => {
      frameRequest.current?.abort();
      frameRequest.current = undefined;
      if (hasImage.current) {
        ++serial.current;
        worker.current?.postMessage({op:'cancel'});
      }
      hasImage.current = false;
      select(preferredEngine.current);
      save(undefined);
      setLines([]);
      open(false);
      ask(false);
      tell('');
      fail(false);
    };
    const receive = async (key: string, detailed: boolean) => {
      clear();
      setFine(detailed);
      const request = new AbortController();
      frameRequest.current = request;
      progress(t('Đang nhận ảnh.', 'Receiving image.'));
      try {
        const r = await fetch('/api/frame/' + encodeURIComponent(key), {
          cache: 'no-store', signal: request.signal,
        });
        if (!r.ok) throw Error();
        const blob = await r.blob();
        if (!request.signal.aborted) { hasImage.current = true; save(blob); }
      } catch {
        if (!request.signal.aborted) { fail(true); progress(''); }
      }
    };
    const frame = (event: Event) => {
      const {key, fine} = (event as CustomEvent).detail || {};
      if (typeof key === 'string' && key) void receive(key, !!fine);
    };
    const model = (event: Event) => {
      const id = (event as CustomEvent).detail;
      if (id === 'manga' || id === 'v5' || id === 'screen') { preferredEngine.current = id; select(id); }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[data-dictionary]')) control('close');
    };
    window.addEventListener('hibana-native-frame', frame);
    window.addEventListener('hibana-native-clear', clear);
    window.addEventListener('hibana-native-engine', model);
    window.addEventListener('keydown', key, true);
    const unsubscribe = desktop?.onEvent?.((type: string, detail: unknown) => {
      if (type === 'hibana-native-frame') frame(new CustomEvent(type, {detail}));
      if (type === 'hibana-native-clear') clear();
      if (type === 'hibana-native-engine') model(new CustomEvent(type, {detail}));
    });
    const selected = nativeToolbar?.getEngine?.();
    if (selected === 'manga' || selected === 'v5') { preferredEngine.current = selected; select(selected); }
    nativeToolbar?.ready?.();
    desktop?.ready?.();
    const initial = params.get('key');
    if (initial) void receive(initial, params.has('fine'));
    return () => {
      unsubscribe?.();
      frameRequest.current?.abort();
      worker.current?.terminate();
      worker.current = undefined;
      window.removeEventListener('hibana-native-frame', frame);
      window.removeEventListener('hibana-native-clear', clear);
      window.removeEventListener('hibana-native-engine', model);
      window.removeEventListener('keydown', key, true);
    };
  }, []);
  useEffect(() => {
    const local = engine === 'manga' || engine === 'v5';
    const id = ++serial.current;
    let live = true;
    const valid = () => live && id === serial.current;
    const feedback = (text: string, ready = false) => {
      if (!valid()) return;
      if (photo || !frameRequest.current) progress(text);
      nativeToolbar?.modelState?.(engine, text, ready);
    };
    if (local && readyEngine.current !== engine) feedback(t('Đang tải model.', 'Loading model.'));
    else if (local && !photo && !frameRequest.current) feedback('', true);
    else if (!photo) { progress(''); return; }
    if (photo) { setLines([]); fail(false); }
    const stop = () => {
      if (!valid()) return;
      if (!photo) {
        feedback(t('Không tải được model.', 'Unable to load model.'));
        fail(true);
        return;
      }
      progress('');
      if (engine !== 'v5') {
        tell(t('Không đọc được bằng ', 'Unable to read with ') + modes.find(m => m[0] === engine)?.[1] + t('. Đã chuyển sang OCR trên máy.', '. Using local OCR.'));
        select(engine === 'manga' ? 'v5' : 'manga');
      } else fail(true);
    };
    const finish = async (lines: Line[]) => {
      if (!valid()) return;
      if (!lines.length && engine !== 'v5') return stop();
      const items = await split(lines);
      if (valid()) { setLines(items); progress(''); }
    };
    (async () => {
      if (!local && photo) {
        const result = await readNative(photo, engine, desktop);
        if (valid()) { size([result.w, result.h]); await finish(result.lines); }
        return;
      }
      if (!local) return;
      const w = getWorker();
      crash.current = stop;
      handler.current = data => {
        if (!valid() || data.id !== id) return;
        if (data.error) return stop();
        if (data.ready) { readyEngine.current = engine; feedback('', true); return; }
        if (data.progress) {
          if (data.phase === 'model') {
            if (data.progress === '2/2') readyEngine.current = engine;
            else readyEngine.current = undefined;
            feedback(t('Tải model ', 'Loading model ') + data.progress, data.progress === '2/2');
          }
          else progress(t('Nhận diện ', 'Recognizing ') + data.progress);
          return;
        }
        if (data.lines) { readyEngine.current = engine; finish(data.lines).catch(stop); }
      };
      if (!photo) { w.postMessage({ op: 'preload', engine, id }); return; }
      const bitmap = await createImageBitmap(photo);
      if (!valid()) { bitmap.close(); return; }
      size([bitmap.width, bitmap.height]);
      progress(t('Đang nhận diện.', 'Recognizing.'));
      w.postMessage({ op: 'scan', image: bitmap, engine, id, mode: fine ? 'fine' : 'auto' }, [bitmap]);
    })().catch(stop);
    return () => {
      live = false;
      handler.current = undefined;
      crash.current = undefined;
      worker.current?.postMessage({ op: 'cancel' });
    };
  }, [engine, photo, fine]);
  const fraction = busy.match(/(\d+)\/(\d+)$/);
  const progressMax = fraction ? Math.max(1, Number(fraction[2])) : 100;
  const progressValue = fraction ? Math.min(progressMax, Number(fraction[1])) : undefined;
  return (
    <div
      id='touch'
      onPointerDown={e => {
        if (
          e.target === e.currentTarget &&
          !document.querySelector('[data-dictionary]')
        )
          control('close');
      }}
    >
      {lines.map((l, i) => (
        <div
          key={i}
          className='scan-line'
          style={{
            left: (l.x / dims[0]) * 100 + '%',
            top: (l.y / dims[1]) * 100 + '%',
            width: (l.w / dims[0]) * 100 + '%',
            height: (l.h / dims[1]) * 100 + '%',
            transform: 'translate(-50%,-50%) rotate(' + l.a + 'deg)',
          }}
        >
          {l.parts.map(
            (p, j) =>
              /[\p{L}\p{N}]/u.test(p.label) && (
                <div
                  key={j}
                  style={{ left: p.left + '%', width: p.width + '%' }}
                >
                  <VietnameseWord
                    text={p.base}
                    reading={p.reading}
                    scanLabel={p.label}
                  />
                </div>
              ),
          )}
        </div>
      ))}
      <div className={'tray ' + (bottom ? 'low' : '') + (busy ? ' has-progress' : '')}>
        {busy && <progress className='ocr-progress' aria-label={t('Tiến độ OCR','OCR progress')} max={progressMax} value={progressValue} />}
        <button
          title={t('Đổi vị trí', 'Move toolbar')}
          onClick={() => move(!bottom)}
        >
          <ScanLine size={18} />
          {busy ||
            (failed
              ? t('Lỗi OCR', 'OCR error')
              : lines.length
                ? lines.length + ' ' + t('dòng', 'lines')
                : t('Không có chữ', 'No text'))}
        </button>
        <button
          aria-label={t('Chọn bộ nhận diện', 'OCR engine')}
          className='mode-btn'
          onClick={() => {
            ask(false);
            open(!menu);
          }}
        >
          {engine === 'screen'
            ? 'ScreenAI'
            : engine === 'manga'
              ? 'Manga'
              : engine === 'lens'
                ? 'Lens'
                : 'v5'}{' '}
          ▾
        </button>
        {menu && (
          <div className='mode-panel'>
            <strong>{t('Nhận diện màn hình', 'Screen recognition')}</strong>
            {confirm ? (
              <>
                <p>
                  {t(
                    'Gửi toàn bộ ảnh màn hình vừa chụp đến Google Lens để nhận diện một lần? Ảnh có thể chứa thông tin riêng tư.',
                    'Send this entire capture to Google Lens once? It may contain private information.',
                  )}
                </p>
                <button onClick={() => choose('lens')}>
                  {t('Gửi ảnh lần này', 'Send this image')}
                </button>
                <button onClick={() => ask(false)}>{t('Hủy', 'Cancel')}</button>
              </>
            ) : (
              modes.map(([id, title, detail]) => (
                <button
                  key={id}
                  aria-pressed={id === engine}
                  onClick={() =>
                    id === engine
                      ? open(false)
                      : id === 'lens'
                        ? ask(true)
                        : choose(id)
                  }
                >
                  <span>
                    {id === engine ? '✓ ' : ''}
                    {title}
                  </span>
                  <small>{detail}</small>
                </button>
              ))
            )}
          </div>
        )}
        {note && !menu && (
          <button className='scan-note' onClick={() => tell('')}>
            {note} ×
          </button>
        )}
        <button
          title={t('Quét lại', 'Rescan')}
          onClick={() => control('again')}
        >
          <RotateCw size={17} />
        </button>
        <button
          title={t('Quét kỹ', 'Detailed scan')}
          onClick={() => control('fine')}
        >
          HD
        </button>
        <button
          title={t('Tắt bóng nổi', 'Stop bubble')}
          onClick={() => control('stop')}
        >
          <Power size={17} />
        </button>
        <button title={t('Đóng', 'Close')} onClick={() => control('close')}>
          <X size={20} />
        </button>
      </div>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<Layer />);
