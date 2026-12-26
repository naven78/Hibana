'use client';
import { useEffect } from 'react';
import { usePathname } from '@/core/i18n/routing';

export function todayKey() {
  const date = new Date();
  return 'hibana-time-' + [date.getFullYear(), date.getMonth()+1, date.getDate()].join('-');
}

export default function StudyClock() {
  const path = usePathname();
  useEffect(() => {
    const subject = path.match(/^\/(kana|kanji|vocabulary)(?:\/|$)/)?.[1];
    if (subject) localStorage.setItem('hibana-subject','/' + subject);
    if (!subject && !path.startsWith('/academy/')) return;
    let lastInput = Date.now();
    let tick = lastInput;
    const interact = () => { lastInput = Date.now(); };
    function save() {
      const now = Date.now();
      if (now - lastInput < 90000 && now - tick < 15000 && document.hasFocus()) {
        const key = todayKey();
        localStorage.setItem(key, String((Number(localStorage.getItem(key)) || 0) + Math.floor((now - tick)/1000)));
      }
      tick = now;
    }
    const timer = setInterval(save, 5000);
    window.addEventListener('pointerdown', interact);
    window.addEventListener('keydown', interact);
    window.addEventListener('focus', interact);
    return () => {
      save();
      clearInterval(timer);
      window.removeEventListener('pointerdown', interact);
      window.removeEventListener('keydown', interact);
      window.removeEventListener('focus', interact);
    };
  }, [path]);
  return null;
}
