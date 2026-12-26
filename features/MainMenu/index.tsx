'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, ChartNoAxesCombined, Check, Search, Settings2, Target, X, Zap } from 'lucide-react';
import Sidebar from '@/shared/ui-composite/Menu/Sidebar';
import { Link } from '@/core/i18n/routing';
import { useDisplayLanguage } from '@/shared/hooks/generic/useDisplayLanguage';
import useStatsAggregator from '@/features/Progress/hooks/useStatsAggregator';
import { todayKey } from './StudyClock';

const lessons = [
  ['/kana','あ','Kana','Kana','Hiragana & Katakana','Hiragana & Katakana'],
  ['/vocabulary','語','Từ vựng','Vocabulary','Nghĩa và cách đọc','Meaning and reading'],
  ['/kanji','字','Hán tự','Kanji','Bộ thủ và nét viết','Radicals and strokes'],
];
const tools = [
  ['/progress','Tiến độ & sao lưu','Progress & backup',ChartNoAxesCombined],
  ['/preferences','Cài đặt','Settings',Settings2],
] as const;

export default function MainMenu() {
  const vi = useDisplayLanguage() === 'vi';
  const { stats } = useStatsAggregator();
  const [last, setLast] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [goal, setGoal] = useState(10);
  const [query, setQuery] = useState('');
  const search = useRef<HTMLDialogElement>(null);
  const t = (vn: string, en: string) => vi ? vn : en;
  useEffect(() => {
    const refresh = () => {
      setLast(localStorage.getItem('hibana-subject') ?? '');
      setSeconds(Number(localStorage.getItem(todayKey())) || 0);
      setGoal(Number(localStorage.getItem('hibana-goal')) || 10);
    };
    refresh();
    const keydown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!search.current?.open) search.current?.showModal();
      }
    };
    window.addEventListener('keydown', keydown);
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('keydown', keydown);
    };
  }, []);
  const recent = lessons.find(([url]) => url === last);
  const options = [...lessons.map(([url,,vn,en]) => [url,vn,en]), ...tools.map(([url,vn,en]) => [url,vn,en])];
  const matches = options.filter(row => row.join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const attempts = stats.totalCorrect + stats.totalIncorrect;
  const completed = seconds >= goal * 60;
  return <main className="hibana" lang={vi ? 'vi' : 'en'}>
    <Sidebar/>
    <div className="hb-wrap">
      <div className="hb-grid">
        <section className="hb-hero">
          <p><span>✦</span> {t('Hành trình hôm nay','Daily journey')}</p>
          <h1>{t('Cùng học tiếng Nhật', 'Ready to study?')}</h1>
          <Link href={recent?.[0] ?? '/kana'}>{recent ? t('Học tiếp · ','Resume · ') + recent[vi ? 2 : 3] : t('Bắt đầu với Kana','Start with Kana')}<ArrowRight size={18}/></Link>
        </section>
        <section className="hb-goal">
          <h2><Target size={19}/>{t('Mục tiêu hôm nay','Daily goal')}</h2>
          <div><strong>{Math.floor(seconds/60)}</strong> / {goal} {t('phút','min')} {completed && <Check size={22}/>}</div>
          <progress value={Math.min(seconds,goal*60)} max={goal*60} aria-label={t('Thời gian học','Study time')}/>
          <div className="hb-choices">{[5,10,15,30].map(minutes => <button key={minutes} aria-pressed={goal===minutes} onClick={() => {
            localStorage.setItem('hibana-goal',String(minutes));
            setGoal(minutes);
          }}>{minutes}′</button>)}</div>
        </section>
      </div>
      <div className="hb-heading"><h2>{t('Chọn môn học','Subjects')}</h2><button onClick={()=>search.current?.showModal()}><Search size={16}/>{t('Tìm nhanh','Search')}</button></div>
      <div className="hb-lessons">{lessons.map(([url,kanji,vn,en,desc,eng]) => <Link key={url} href={url}>
        <span lang="ja">{kanji}</span><div><h3>{t(vn,en)}</h3><small>{t(desc,eng)}</small></div><ArrowUpRight size={20}/>
      </Link>)}</div>
      <Link className="logbook" href="/progress"><ChartNoAxesCombined/><b>{t('Sổ học tập','Study log')}</b><span>{attempts} {t('câu','answers')} · {attempts?Math.round(100*stats.totalCorrect/attempts):0}% {t('đúng','correct')}</span><ArrowRight size={18}/></Link>
    </div>
    <dialog ref={search} onClose={() => setQuery('')} aria-label={t('Tìm nhanh','Quick search')}>
      <div><Search size={20}/><input autoFocus placeholder={t('Tìm mục học','Find a subject')} value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')search.current?.querySelector('a')?.click();}}/><button onClick={()=>search.current?.close()} aria-label={t('Đóng','Close')}><X/></button></div>
      {matches.map(([url,vn,en])=><Link key={url} href={url}>{t(vn,en)}<ArrowRight size={16}/></Link>)}
      {!matches.length && <p>{t('Không tìm thấy kết quả','No results')}</p>}
    </dialog>
  </main>;
}
