'use client';

import { useEffect } from 'react';
import { useDisplayLanguage } from '@/shared/hooks/generic/useDisplayLanguage';
import labels from '@/core/i18n/hibana-vi.json';

const catalog = new Map(Object.entries(labels));
const protectedText = 'script,style,code,pre,textarea,svg,ruby,[contenteditable=true],[lang=ja],[translate=no],.hibana,[data-dictionary],.hb-reader article';
const names = new Map([...catalog].map(([key, value]) => [key.toLowerCase(), value]));
const attributes = ['aria-label','title','placeholder','alt'];

function translate(value: string) {
  const key = value.trim().replace(/\s+/g, ' ');
  if (!key || key.length > 550) return value;
  let result = catalog.get(key) ?? names.get(key.toLowerCase());
  if (!result) {
    result = key.replace(/^([ぁ-ヿ]+)-group$/,'Nhóm $1').replace(/^Levels? (?=\d)/i,'Bài ').replace(/^Unit (?=\d)/i,'Phần ')
      .replace(/^([0-9]+) min read$/i,'$1 phút đọc')
      .replace(/^([0-9]+) days?$/i,'$1 ngày');
  }
  return result === key ? value : value.replace(value.trim(), result);
}

// Localize older server-rendered views and portal controls using exact UI labels only.
export default function InterfaceLanguage() {
  const language = useDisplayLanguage();
  useEffect(() => {
    document.documentElement.lang = language;
    if (language !== 'vi') return;
    const originals = new Map<Text, [string, string]>();
    const fields = new Map<Element, Map<string, [string, string]>>();
    function visit(node: Node) {
      if (node instanceof Text) {
        if (!node.parentElement || node.parentElement.closest(protectedText)) return;
        const value = node.data;
        if (originals.get(node)?.[1] === value) return;
        const next = translate(value);
        if (next !== value) {
          originals.set(node,[value,next]);
          node.data = next;
        }
      } else if (node instanceof Element && !node.matches(protectedText)) {
        for (const attr of attributes) {
          const value = node.getAttribute(attr);
          if (!value || fields.get(node)?.get(attr)?.[1] === value) continue;
          const next = translate(value);
          if (next === value) continue;
          if (!fields.has(node)) fields.set(node,new Map());
          fields.get(node)!.set(attr,[value,next]);
          node.setAttribute(attr,next);
        }
        node.childNodes.forEach(visit);
      }
    }
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'childList') record.addedNodes.forEach(visit);
        else visit(record.target);
      }
      if (records.some(record => record.removedNodes.length)) {
        for (const node of originals.keys()) if (!node.isConnected) originals.delete(node);
        for (const node of fields.keys()) if (!node.isConnected) fields.delete(node);
      }
    });
    visit(document.body);
    observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
    return () => {
      observer.disconnect();
      for (const [node,[old,next]] of originals) if (node.data === next) node.data = old;
      for (const [node, entries] of fields) for (const [attr,[old,next]] of entries) {
        if (node.getAttribute(attr) === next) node.setAttribute(attr,old);
      }
    };
  }, [language]);
  return null;
}
