'use client';

import clsx from 'clsx';
import { Circle, CircleCheck } from 'lucide-react';
import { type KanaGroup } from '@/features/Kana/data/kana';
import useKanaStore from '@/features/Kana/store/useKanaStore';
import { useStatsStore } from '@/features/Progress';
import { useClick } from '@/shared/hooks/generic/useAudio';
import {
  calculateKanaSetProgressAndStars,
  useAutoLearningStore,
} from '@/features/Progress';
import MasteryBar from '@/shared/ui/components/MasteryBar';

interface KanaRowCardProps {
  kanaGroup: KanaGroup;
  globalIndex: number;
}

const renderSeparatedText = (items: string[], separatorClassName: string) =>
  items.map((item, index) => (
    <span key={`${item}-${index}`}>
      {item}
      {index < items.length - 1 && (
        <span aria-hidden='true' className={separatorClassName}>
          ・
        </span>
      )}
    </span>
  ));

const KanaRowCard = ({ kanaGroup, globalIndex }: KanaRowCardProps) => {
  const { playClick } = useClick();
  const addKanaGroupIndex = useKanaStore(state => state.addKanaGroupIndex);
  const kanaGroupIndices = useKanaStore(state => state.kanaGroupIndices);
  const hasAutoLearningSelection = useAutoLearningStore(
    state => state.activeSelections.kana,
  );
  const characterMastery = useStatsStore(
    state => state.allTimeStats.characterMastery,
  );

  const selected =
    !hasAutoLearningSelection && kanaGroupIndices.includes(globalIndex);

  const { progress, stars } = calculateKanaSetProgressAndStars(
    kanaGroup.kana.map(char => ({
      correct: characterMastery[char]?.correct ?? 0,
    })),
  );
  const progressPercent = Math.round(progress * 100);

  return <button className="syllables" type="button" aria-pressed={selected} onClick={()=>{playClick();addKanaGroupIndex(globalIndex)}}>
    <span>{kanaGroup.kana.map((ch,i)=><span lang="ja" key={i}>{ch}<small>{kanaGroup.romanji[i]}</small></span>)}</span>
    <footer><progress max={100} value={progressPercent}/><b>{progressPercent}%</b><span>{'★'.repeat(stars)}</span>{selected?<CircleCheck size={20}/>:<Circle size={20}/>}</footer>
  </button>
};
export default KanaRowCard;