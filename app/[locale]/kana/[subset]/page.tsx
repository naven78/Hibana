import { SubsetDictionary } from '@/features/Kana';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

const subsets = [
  'hiragana-base',
  'hiragana-dakuon',
  'hiragana-yoon',
  'katakana-base',
  'katakana-dakuon',
  'katakana-yoon',
  'katakana-foreign',
] as const;

export function generateStaticParams() {
  return subsets.map(subset => ({ subset }));
}

export const dynamicParams=false;export default function Page(){return <SubsetDictionary/>}