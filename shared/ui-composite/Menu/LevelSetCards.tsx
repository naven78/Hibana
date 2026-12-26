'use client';
import { useDisplayLanguage } from '@/shared/hooks/generic/useDisplayLanguage';


import clsx from 'clsx';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronUp,
  Circle,
  CircleCheck,
  Loader2,
  // MousePointer, // Quick Select
} from 'lucide-react';

import { chunkArray } from '@/shared/utils/helperFunctions';
import { cardBorderStyles } from '@/shared/utils/styles';
import useGridColumns from '@/shared/hooks/generic/useGridColumns';
import { useClick } from '@/shared/hooks/generic/useAudio';
// import { ActionButton } from '@/shared/ui/components/ActionButton'; // Quick Select
import MasteryBar from '@/shared/ui/components/MasteryBar';
import QuickSelectModal from '@/shared/ui-composite/Modals/QuickSelectModal';
// import { cn } from '@/shared/utils/utils'; // Quick Select

export type LevelSetCardsSet = {
  name: string;
  start: number;
  end: number;
  id: string;
  levelNumber: number;
};

type ActiveSubunitRange = {
  id: string;
  label: string;
  startLevel: number;
  endLevel: number;
};

type SetProgressSummary = {
  progress: number;
  stars: number;
};

type LevelSetCardsCollection<TItem> = {
  data: TItem[];
  name: string;
  prevLength: number;
};

type VisibleSet<TItem> = LevelSetCardsSet & {
  items: TItem[];
  progress: number;
  stars: number;
  isSelected: boolean;
};

type VisibleRowsSectionProps<TItem> = {
  allRows: VisibleSet<TItem>[][];
  totalRows: number;
  collapsedRows: number[];
  setCollapsedRows: (
    updater: number[] | ((prev: number[]) => number[]),
  ) => void;
  setSelectedSets: (sets: string[]) => void;
  toggleItems: (items: TItem[]) => void;
  renderSetDictionary: (items: TItem[]) => React.ReactNode;
  collapseScopeKey: string;
  selectedSets: string[];
};

type LevelSetCardsProps<TLevel extends string, TItem> = {
  levelOrder: readonly TLevel[];
  selectedUnitName: TLevel;
  itemsPerSet: number;
  getCollectionName: (level: TLevel) => string;
  getCollectionSize: (level: TLevel) => number;
  loadItemsByLevel: (level: TLevel) => Promise<TItem[]>;

  selectedSets: string[];
  setSelectedSets: (sets: string[]) => void;
  clearSelected: () => void;
  toggleItems: (items: TItem[]) => void;

  collapsedRows: number[];
  setCollapsedRows: (
    updater: number[] | ((prev: number[]) => number[]),
  ) => void;

  renderSetDictionary: (items: TItem[]) => React.ReactNode;
  getSetProgressSummary: (items: TItem[]) => SetProgressSummary;

  loadingText: string;
  activeSubunitRange: ActiveSubunitRange;
  collapseScopeKey: string;
  initialCollections?: Partial<Record<TLevel, LevelSetCardsCollection<TItem>>>;
  learningAction?: React.ReactNode;
};

const INITIAL_ROWS = 5;
const ROWS_PER_LOAD = 5;
const LEVEL_SET_SELECTED_FLOAT_CLASSES = '';
// 'motion-safe:animate-float [--float-distance:-3px] delay-1000ms';

type IdleWindow = Window & {
  requestIdleCallback?: (
    callback: IdleRequestCallback,
    options?: IdleRequestOptions,
  ) => number;
  cancelIdleCallback?: (handle: number) => void;
};

const VisibleRowsSection = <TItem,>({
  allRows,
  totalRows,
  collapsedRows,
  setCollapsedRows,
  setSelectedSets,
  toggleItems,
  renderSetDictionary,
  collapseScopeKey,
  selectedSets,
}: VisibleRowsSectionProps<TItem>) => {
  const vi = useDisplayLanguage() === 'vi';
  const { playClick } = useClick();
  const [visibleRowCount, setVisibleRowCount] = useState(INITIAL_ROWS);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const loaderRef = useRef<HTMLDivElement>(null);

  const visibleRows = allRows.slice(0, visibleRowCount);
  const hasMoreRows = visibleRowCount < totalRows;

  useEffect(() => {
    const resetFrameId = window.requestAnimationFrame(() => {
      setVisibleRowCount(INITIAL_ROWS);
      setIsLoadingMore(false);
    });

    return () => {
      window.cancelAnimationFrame(resetFrameId);
    };
  }, [collapseScopeKey]);

  const loadMoreRows = useCallback(() => {
    if (isLoadingMore || !hasMoreRows) return;
    setIsLoadingMore(true);
    setTimeout(() => {
      setVisibleRowCount(prev => Math.min(prev + ROWS_PER_LOAD, totalRows));
      setIsLoadingMore(false);
    }, 150);
  }, [hasMoreRows, isLoadingMore, totalRows]);

  useEffect(() => {
    const loader = loaderRef.current;
    if (!loader) return;

    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting && hasMoreRows && !isLoadingMore) {
          loadMoreRows();
        }
      },
      { rootMargin: '200px' },
    );

    observer.observe(loader);
    return () => observer.disconnect();
  }, [hasMoreRows, isLoadingMore, loadMoreRows]);

  return (
    <>
      <div className="sets">
      {visibleRows.flat().map(setTemp=><section key={collapseScopeKey+setTemp.name} className="lesson">
        <button aria-pressed={setTemp.isSelected} onClick={()=>{
          playClick();
          setSelectedSets(setTemp.isSelected?selectedSets.filter(n=>n!==setTemp.name):[...new Set(selectedSets.concat(setTemp.name))]);
          toggleItems(setTemp.items);
        }}>
        {setTemp.isSelected?<CircleCheck size={21}/>:<Circle size={21}/>}
        <b>{setTemp.name.replace('Set ',vi?'Bài ':'Lesson ')}</b><small>{'★'.repeat(setTemp.stars)} {Math.round(setTemp.progress*100)}%</small>
        </button>
        <progress max={1} value={setTemp.progress}/>
        <details><summary><span lang="ja">{setTemp.items.slice(0,3).map(item=>{const row=item as {word?:string,kanjiChar?:string,character?:string};return row.word||row.kanjiChar||row.character}).join('　')}</span>
        <small>{vi?'Xem':'View'} {setTemp.items.length}</small></summary>
        {renderSetDictionary(setTemp.items)}</details>
      </section>)}
      </div>
      <div ref={loaderRef} className='flex justify-center py-4'>
        {isLoadingMore && (
          <Loader2
            className='animate-spin text-(--secondary-color)'
            size={24}
          />
        )}
        {hasMoreRows && !isLoadingMore && (
          <span className='text-sm text-(--secondary-color)'>
            {vi?'Cuộn để xem thêm':'Scroll for more'}
          </span>
        )}
      </div>
    </>
  );
};

const LevelSetCards = <TLevel extends string, TItem>({
  levelOrder,
  selectedUnitName,
  itemsPerSet,
  getCollectionName,
  getCollectionSize,
  loadItemsByLevel,
  selectedSets,
  setSelectedSets,
  clearSelected,
  toggleItems,
  collapsedRows,
  setCollapsedRows,
  renderSetDictionary,
  getSetProgressSummary,
  loadingText,
  activeSubunitRange,
  collapseScopeKey,
  initialCollections,
  learningAction,
}: LevelSetCardsProps<TLevel, TItem>) => {
  // const { playClick } = useClick(); // Quick Select

  const [isModalOpen, setIsModalOpen] = useState(false);

  const [collections, setCollections] = useState<
    Partial<Record<TLevel, LevelSetCardsCollection<TItem>>>
  >(() => initialCollections ?? {});

  const cumulativeCounts = useMemo(() => {
    const counts = {} as Record<TLevel, number>;
    let cumulative = 0;

    for (const level of levelOrder) {
      counts[level] = cumulative;
      const size = getCollectionSize(level);
      cumulative += Math.ceil(size / itemsPerSet);
    }

    return counts;
  }, [getCollectionSize, itemsPerSet, levelOrder]);

  useEffect(() => {
    let isMounted = true;

    if (collections[selectedUnitName]) return;

    const loadSelectedCollection = async () => {
      const items = await loadItemsByLevel(selectedUnitName);

      if (!isMounted) return;

      setCollections(prev => ({
        ...prev,
        [selectedUnitName]: {
          data: items,
          name: getCollectionName(selectedUnitName),
          prevLength: cumulativeCounts[selectedUnitName],
        },
      }));
    };

    void loadSelectedCollection();

    return () => {
      isMounted = false;
    };
  }, [
    collections,
    cumulativeCounts,
    getCollectionName,
    loadItemsByLevel,
    selectedUnitName,
  ]);

  const selectedCollection = collections[selectedUnitName];

  const numColumns = useGridColumns();

  const { setsTemp, allRows, totalRows } = useMemo(() => {
    if (!selectedCollection) {
      return {
        setsTemp: [] as LevelSetCardsSet[],
        allRows: [] as VisibleSet<TItem>[][],
        totalRows: 0,
      };
    }

    const sets: LevelSetCardsSet[] = Array.from(
      { length: Math.ceil(selectedCollection.data.length / itemsPerSet) },
      (_, i) => ({
        name: `Set ${selectedCollection.prevLength + i + 1}`,
        start: i,
        end: i + 1,
        id: `Set ${i + 1}`,
        levelNumber: selectedCollection.prevLength + i + 1,
      }),
    );

    const visibleSets = sets
      .filter(
        set =>
          set.levelNumber >= activeSubunitRange.startLevel &&
          set.levelNumber <= activeSubunitRange.endLevel,
      )
      .map(set => {
        const items = selectedCollection.data.slice(
          set.start * itemsPerSet,
          set.end * itemsPerSet,
        );
        const progressSummary = getSetProgressSummary(items);

        return {
          ...set,
          items,
          progress: progressSummary.progress,
          stars: progressSummary.stars,
          isSelected: selectedSets.includes(set.name),
        };
      });
    const rows: VisibleSet<TItem>[][] = chunkArray(visibleSets, numColumns);

    return {
      setsTemp: visibleSets,
      allRows: rows,
      totalRows: rows.length,
    };
  }, [
    activeSubunitRange.endLevel,
    activeSubunitRange.startLevel,
    getSetProgressSummary,
    itemsPerSet,
    numColumns,
    selectedCollection,
    selectedSets,
  ]);

  useEffect(() => {
    if (!selectedCollection) return;

    const initializedKey = `level-set-initial-collapse:${collapseScopeKey}`;
    if (sessionStorage.getItem(initializedKey) === 'true') return;

    const calculateMasteredRows = () => {
      const masteredRows = allRows.reduce<number[]>(
        (acc, rowSets, rowIndex) => {
          const isRowMastered = rowSets.every(
            set => Math.round(set.progress * 100) >= 100,
          );

          if (isRowMastered) acc.push(rowIndex);
          return acc;
        },
        [],
      );

      if (masteredRows.length > 0) {
        setCollapsedRows(prev =>
          Array.from(new Set(prev.concat(masteredRows))),
        );
      }

      sessionStorage.setItem(initializedKey, 'true');
    };

    const idleWindow = window as IdleWindow;

    if (idleWindow.requestIdleCallback && idleWindow.cancelIdleCallback) {
      const idleId = idleWindow.requestIdleCallback(calculateMasteredRows, {
        timeout: 750,
      });

      return () => {
        idleWindow.cancelIdleCallback?.(idleId);
      };
    }

    const timeoutId = window.setTimeout(calculateMasteredRows, 250);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [allRows, collapseScopeKey, selectedCollection, setCollapsedRows]);

  const handleToggleSet = (setName: string) => {
    const set = setsTemp.find(s => s.name === setName);
    if (!set || !selectedCollection) return;

    const setItems = selectedCollection.data.slice(
      set.start * itemsPerSet,
      set.end * itemsPerSet,
    );

    if (selectedSets.includes(setName)) {
      setSelectedSets(selectedSets.filter(s => s !== setName));
    } else {
      setSelectedSets([...new Set(selectedSets.concat(setName))]);
    }

    toggleItems(setItems);
  };

  const handleSelectAll = () => {
    const allSetNames = setsTemp.map(set => set.name);
    setSelectedSets(allSetNames);
    if (selectedCollection) {
      const visibleItems = setsTemp.flatMap(set =>
        selectedCollection.data.slice(
          set.start * itemsPerSet,
          set.end * itemsPerSet,
        ),
      );
      toggleItems(visibleItems);
    }
  };

  const handleClearAll = () => {
    clearSelected();
  };

  const handleSelectRandom = (count: number) => {
    const shuffled = [...setsTemp].sort(() => Math.random() - 0.5);
    const randomSets = shuffled.slice(0, Math.min(count, shuffled.length));
    const randomSetNames = randomSets.map(set => set.name);

    setSelectedSets(randomSetNames);

    if (selectedCollection) {
      const randomItems = randomSets.flatMap(set =>
        selectedCollection.data.slice(
          set.start * itemsPerSet,
          set.end * itemsPerSet,
        ),
      );
      toggleItems(randomItems);
    }
  };

  if (!selectedCollection) {
    return (
      <div className={clsx('flex w-full flex-col gap-4')}>
        <div className='mx-4 rounded-xl border-2 border-(--border-color) bg-(--card-color) px-4 py-3'>
          <p className='text-sm text-(--secondary-color)'>{loadingText}</p>
        </div>
      </div>
    );
  }

  return (
    <div className='flex w-full flex-col gap-4'>
      {learningAction}
      {/* Quick Select is intentionally retained for a possible future return.
      <ActionButton
        onClick={() => {
          playClick();
          setIsModalOpen(true);
        }}
        className='px-2 py-3 opacity-90'
        borderRadius='3xl'
        borderBottomThickness={14}
        colorScheme='main'
        borderColorScheme='main'
      >
        <MousePointer className={cn('fill-current')} />
        Quick Select
      </ActionButton>
      */}

      <QuickSelectModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        sets={setsTemp}
        selectedSets={selectedSets}
        onToggleSet={handleToggleSet}
        onSelectAll={handleSelectAll}
        onClearAll={handleClearAll}
        onSelectRandom={handleSelectRandom}
        unitName={selectedUnitName}
        scopeLabel={activeSubunitRange.label}
      />

      <VisibleRowsSection
        allRows={allRows}
        totalRows={totalRows}
        collapsedRows={collapsedRows}
        setCollapsedRows={setCollapsedRows}
        setSelectedSets={setSelectedSets}
        toggleItems={toggleItems}
        renderSetDictionary={renderSetDictionary}
        collapseScopeKey={collapseScopeKey}
        selectedSets={selectedSets}
      />
    </div>
  );
};

export default LevelSetCards;
