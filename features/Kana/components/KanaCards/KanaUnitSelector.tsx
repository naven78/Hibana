'use client';

import clsx from 'clsx';
import { motion } from 'framer-motion';
import { ActionButton } from '@/shared/ui/components/ActionButton';
import { useClick } from '@/shared/hooks/generic/useAudio';

export type KanaType = 'hiragana' | 'katakana';

interface KanaUnitSelectorProps {
  selected: KanaType;
  onSelect: (type: KanaType) => void;
  selectedSubset: string;
  onSubsetSelect: (subset: string) => void;
}

const SUBSET_OPTIONS: Record<KanaType, { id: string; label: string }[]> = {
  hiragana: [
    { id: 'base', label: 'Base' },
    { id: 'dakuon', label: 'Dakuon' },
    { id: 'yoon', label: 'Yoon' },
  ],
  katakana: [
    { id: 'base', label: 'Base' },
    { id: 'dakuon', label: 'Dakuon' },
    { id: 'yoon', label: 'Yoon' },
    { id: 'foreign', label: 'Foreign' },
  ],
};

const KanaUnitSelector = ({ selected, onSelect, selectedSubset, onSubsetSelect }: KanaUnitSelectorProps) => {
  const { playClick } = useClick();

  const options: { type: KanaType; label: string; jpLabel: string }[] = [
    { type: 'hiragana', label: 'Hiragana', jpLabel: 'ひらがな' },
    { type: 'katakana', label: 'Katakana', jpLabel: 'カタカナ' },
  ];

  const subsetOptions = SUBSET_OPTIONS[selected];

  return <section className="rank"><div>{options.map(o=><button key={o.type} aria-pressed={selected===o.type} onClick={()=>{playClick();onSelect(o.type)}}>{o.label}<small>{o.jpLabel}</small></button>)}</div>
    <aside>{subsetOptions.map(o=><button key={o.id} aria-pressed={selectedSubset===o.id} onClick={()=>{playClick();onSubsetSelect(o.id)}}>{o.label}</button>)}</aside></section>
};
export default KanaUnitSelector;