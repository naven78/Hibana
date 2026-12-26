'use client';
import { useDisplayLanguage } from '@/shared/hooks/generic/useDisplayLanguage';

import clsx from 'clsx';
import { LayoutGroup, motion } from 'framer-motion';
import useKanjiStore from '@/features/Kanji/store/useKanjiStore';
import useVocabStore from '@/features/Vocabulary/store/useVocabStore';
import { usePathname } from 'next/navigation';
import { removeLocaleFromPath } from '@/shared/utils/pathUtils';
import {
  N5KanjiLength,
  N4KanjiLength,
  N3KanjiLength,
  N2KanjiLength,
  N1KanjiLength,
  N5VocabLength,
  N4VocabLength,
  N3VocabLength,
  N2VocabLength,
  N1VocabLength,
} from '@/shared/utils/unitSets';
import { useClick } from '@/shared/hooks/generic/useAudio';
import { ActionButton } from '@/shared/ui/components/ActionButton';
import { useEffect, useMemo, useState } from 'react';
import SelectionStatusBar from '@/shared/ui-composite/Menu/SelectionStatusBar';
import {
  buildSubunitsForUnit,
  buildUnitSummaries,
  shouldShowSubunitSelector,
  type SubunitSummary,
} from '@/shared/ui-composite/Menu/lib/unitSubunits';
import { useMenuSelectorStore } from '@/shared/ui-composite/Menu/store/useMenuSelectorStore';

type CollectionLevel = 'n5' | 'n4' | 'n3' | 'n2' | 'n1';
type ContentType = 'kanji' | 'vocabulary';
const VOCAB_EIGHT_SUBUNIT_UNITS: CollectionLevel[] = ['n3', 'n2', 'n1'];

// Calculate number of sets (10 items per set)
const calculateSets = (length: number) => Math.ceil(length / 10);

const KANJI_SETS = {
  n5: calculateSets(N5KanjiLength),
  n4: calculateSets(N4KanjiLength),
  n3: calculateSets(N3KanjiLength),
  n2: calculateSets(N2KanjiLength),
  n1: calculateSets(N1KanjiLength),
};

const VOCAB_SETS = {
  n5: calculateSets(N5VocabLength),
  n4: calculateSets(N4VocabLength),
  n3: calculateSets(N3VocabLength),
  n2: calculateSets(N2VocabLength),
  n1: calculateSets(N1VocabLength),
};

const getCollectionSubunits = (
  collection: {
    name: CollectionLevel;
    startLevel: number;
    levelCount: number;
  },
  isKanji: boolean,
) => {
  const defaultSubunits = buildSubunitsForUnit(
    collection.startLevel,
    collection.levelCount,
  );

  if (
    isKanji ||
    !VOCAB_EIGHT_SUBUNIT_UNITS.includes(collection.name) ||
    defaultSubunits.length <= 1
  ) {
    return defaultSubunits;
  }

  return buildSubunitsForUnit(collection.startLevel, collection.levelCount, {
    desiredSubunitCount: 8,
  });
};

type SubunitSelectorProps = {
  subunits: SubunitSummary[];
  selectedSubunitId: string;
  onSelect: (subunitId: string) => void;
};

const SubunitSelector = ({
  subunits,
  selectedSubunitId,
  onSelect,
}: SubunitSelectorProps) => {
  const vi = useDisplayLanguage() === 'vi';
  if (subunits.length <= 1) {
    return null;
  }

  return (
    <div className='grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(120px,1fr))]'>
      {subunits.map(subunit => {
        const isSelected = subunit.id === selectedSubunitId;
        const shortLabel = subunit.label.replace('Levels ', '');

        return (
          <div key={subunit.id} className='relative flex'>
            {isSelected && (
              <motion.div
                layoutId='subunit-selector-indicator'
                className='absolute inset-0 rounded-2xl'
                transition={{
                  type: 'spring',
                  stiffness: 300,
                  damping: 30,
                }}
              >
                <div className='h-full w-full rounded-2xl border-b-6 border-(--secondary-color-accent) bg-(--secondary-color)' />
              </motion.div>
            )}
            <ActionButton
              onClick={() => onSelect(subunit.id)}
              borderBottomThickness={0}
              borderRadius='2xl'
              className={clsx(
                'relative z-10 flex h-full w-full items-center justify-center px-4 pt-3 pb-4 text-center text-sm',
                isSelected
                  ? 'bg-transparent text-(--background-color)'
                  : 'bg-transparent text-(--main-color) hover:bg-(--border-color)/50',
              )}
            >
              <span className='hidden sm:inline'>
                {vi ? 'Bài' : 'Levels'} <span className='whitespace-nowrap'>{shortLabel}</span>
              </span>
              <span className='inline sm:hidden'>{shortLabel}</span>
            </ActionButton>
          </div>
        );
      })}
    </div>
  );
};

const UnitSelector = () => {
  const vi = useDisplayLanguage() === 'vi';
  const { playClick } = useClick();
  const pathname = usePathname();
  const pathWithoutLocale = removeLocaleFromPath(pathname);
  const contentType = pathWithoutLocale.split('/')[1] as ContentType;

  const isKanji = contentType === 'kanji';
  const storageContentType = isKanji ? 'kanji' : 'vocabulary';
  const persistedCollectionSelection = useMenuSelectorStore(
    state => state.collections[storageContentType],
  );
  const setPersistedCollectionSelection = useMenuSelectorStore(
    state => state.setCollectionSelection,
  );
  const setPersistedCollectionSubunit = useMenuSelectorStore(
    state => state.setCollectionSubunit,
  );

  // Toggle between old (sliding indicator) and new (action buttons) design
  const useNewUnitSelectorDesign = false;

  const clearKanji = useKanjiStore(state => state.clearKanjiObjs);
  const clearKanjiSets = useKanjiStore(state => state.clearKanjiSets);
  const clearVocab = useVocabStore(state => state.clearVocabObjs);
  const clearVocabSets = useVocabStore(state => state.clearVocabSets);

  const collections = useMemo(() => {
    const levels: CollectionLevel[] = ['n5', 'n4', 'n3', 'n2', 'n1'];
    const sizes = isKanji ? KANJI_SETS : VOCAB_SETS;

    return buildUnitSummaries(levels, level => sizes[level]);
  }, [isKanji]);

  const persistedCollectionExists = collections.some(
    collection =>
      collection.name === persistedCollectionSelection.selectedCollection,
  );
  const selectedCollection = persistedCollectionExists
    ? persistedCollectionSelection.selectedCollection
    : 'n5';
  const [visualCollection, setVisualCollection] =
    useState<CollectionLevel>(selectedCollection);
  const [visualSubunitByUnit, setVisualSubunitByUnit] = useState<
    Partial<Record<CollectionLevel, string>>
  >(persistedCollectionSelection.selectedSubunitByUnit);

  useEffect(() => {
    const syncFrameId = window.requestAnimationFrame(() => {
      setVisualCollection(selectedCollection);
      setVisualSubunitByUnit(persistedCollectionSelection.selectedSubunitByUnit);
    });

    return () => {
      window.cancelAnimationFrame(syncFrameId);
    };
  }, [
    persistedCollectionSelection.selectedSubunitByUnit,
    selectedCollection,
  ]);

  const handleCollectionSelect = (level: CollectionLevel) => {
    playClick();
    const selectedUnit = collections.find(
      collection => collection.name === level,
    );
    const subunitsForLevel = selectedUnit
      ? getCollectionSubunits(selectedUnit, isKanji)
      : [];
    const firstSubunitId = subunitsForLevel[0]?.id;
    const savedSubunitForLevel = visualSubunitByUnit[level];
    const savedSubunitExists = subunitsForLevel.some(
      s => s.id === savedSubunitForLevel,
    );
    const subunitToRestore =
      savedSubunitExists && savedSubunitForLevel
        ? savedSubunitForLevel
        : firstSubunitId;
    const nextSubunitByUnit = {
      ...visualSubunitByUnit,
      ...(subunitToRestore ? { [level]: subunitToRestore } : {}),
    };

    setVisualCollection(level);
    setVisualSubunitByUnit(nextSubunitByUnit);

    if (isKanji) {
      clearKanji();
      clearKanjiSets();
      setPersistedCollectionSelection('kanji', {
        selectedCollection: level,
        selectedSubunitByUnit: nextSubunitByUnit,
      });
      return;
    }

    clearVocab();
    clearVocabSets();
    setPersistedCollectionSelection('vocabulary', {
      selectedCollection: level,
      selectedSubunitByUnit: nextSubunitByUnit,
    });
  };

  const activeCollection = collections.find(
    collection => collection.name === visualCollection,
  );
  const activeSubunits = activeCollection
    ? getCollectionSubunits(activeCollection, isKanji)
    : [];
  const selectedSubunitId =
    visualSubunitByUnit[visualCollection];
  const selectedSubunitExists = activeSubunits.some(
    subunit => subunit.id === selectedSubunitId,
  );
  const resolvedSelectedSubunitId =
    selectedSubunitExists && selectedSubunitId
      ? selectedSubunitId
      : activeSubunits[0]?.id || '';
  const showSubunitSelector = Boolean(
    activeCollection && shouldShowSubunitSelector(activeCollection.levelCount),
  );

  const handleSubunitSelect = (subunitId: string) => {
    playClick();
    const nextSubunitByUnit = {
      ...visualSubunitByUnit,
      [visualCollection]: subunitId,
    };
    setVisualSubunitByUnit(nextSubunitByUnit);

    if (isKanji) {
      clearKanji();
      clearKanjiSets();
      setPersistedCollectionSubunit('kanji', visualCollection, subunitId);
      return;
    }

    clearVocab();
    clearVocabSets();
    setPersistedCollectionSubunit('vocabulary', visualCollection, subunitId);
  };

  return <><section className="rank">
    <div>{collections.map(unit=><button key={unit.name} aria-pressed={unit.name===visualCollection} onClick={()=>handleCollectionSelect(unit.name)}>{unit.jlpt}<small>{unit.levelCount} {vi?'bài':'sets'}</small></button>)}</div>
    {showSubunitSelector&&<label>{vi?'Phạm vi bài học':'Lessons'}<select value={resolvedSelectedSubunitId} onChange={e=>handleSubunitSelect(e.target.value)}>{activeSubunits.map(sub=><option key={sub.id} value={sub.id}>{sub.label.replace('Levels ',vi?'Bài ':'Levels ')}</option>)}</select></label>}
  </section><SelectionStatusBar/></>
};
export default UnitSelector;