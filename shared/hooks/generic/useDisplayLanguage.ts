'use client';

import { useSyncExternalStore } from 'react';

type DisplayLanguage = 'en' | 'vi';
const key = 'kanadojo-home-language';
const changeEvent = 'hibana-display-language-change';

function subscribe(listener: () => void) {
  window.addEventListener(changeEvent, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener('storage', listener);
  };
}

function readLanguage(): DisplayLanguage {
  return localStorage.getItem(key) === 'en' ? 'en' : 'vi';
}

export function useDisplayLanguage() {
  return useSyncExternalStore(subscribe, readLanguage, (): DisplayLanguage => 'en');
}

export function setDisplayLanguage(language: DisplayLanguage) {
  localStorage.setItem(key, language);
  window.dispatchEvent(new Event(changeEvent));
}
