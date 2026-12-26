'use client';
import { useDisplayLanguage } from '@/shared/hooks/generic/useDisplayLanguage';
import useStatsAggregator from '../hooks/useStatsAggregator';
import { Suspense, useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import ProgressFiles from './ProgressFiles';
import SimpleProgress from './SimpleProgress';
import StreakProgress from './StreakProgress';
import AchievementProgress from '@/features/Achievements/components';
import { TrendingUp, Flame, Trophy } from 'lucide-react';
import { useClick } from '@/shared/hooks/generic/useAudio';
import { cn } from '@/shared/utils/utils';

import { useSearchParams, useRouter, usePathname } from 'next/navigation';

type ViewType = 'statistics' | 'streak' | 'achievements';

const viewOptions: { value: ViewType; label: string; icon: React.ReactNode }[] =
  [
    {
      value: 'statistics',
      label: 'Stats',
      icon: <TrendingUp className='h-5 w-5' />,
    },
    {
      value: 'streak',
      label: 'Streak',
      icon: <Flame className='h-5 w-5' />,
    },
    {
      value: 'achievements',
      label: 'Achievements',
      icon: <Trophy className='h-5 w-5' />,
    },
  ];

const ProgressTabsContent = () => {
  const vi=useDisplayLanguage()==='vi';
  const {stats}=useStatsAggregator();
  const total=stats.totalCorrect+stats.totalIncorrect;
  const { playClick } = useClick();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const tabParam = searchParams.get('tab') as ViewType | null;

  const [currentView, setCurrentView] = useState<ViewType>('statistics');

  useEffect(() => {
    if (
      tabParam &&
      ['statistics', 'streak', 'achievements'].includes(tabParam)
    ) {
      setCurrentView(tabParam);
    } else setCurrentView('statistics');
  }, [tabParam]);

  return (
    <div className="hb-progress">
      <div className="scoreline" translate="no">
        <div><small>{vi?'Đã trả lời':'Answered'}</small><strong>{total}</strong></div>
        <div><small>{vi?'Câu đúng':'Correct'}</small><strong>{stats.totalCorrect}</strong></div>
        <div><small>{vi?'Chính xác':'Accuracy'}</small><strong>{total?Math.round(stats.totalCorrect*100/total)+'%':'—'}</strong></div>
      </div>
      <div className="hb-tabstrip">
        {viewOptions.map(option => {
          const isSelected = currentView === option.value;
          return (
            <button
              aria-pressed={isSelected}
              key={option.value}
              onClick={() => {
                setCurrentView(option.value);
                router.replace(`${pathname}?tab=${option.value}`, {
                  scroll: false,
                });
                playClick();
              }}
              className={cn(
                'relative flex flex-1 cursor-pointer items-center justify-center gap-2 py-4 text-sm font-semibold transition-colors duration-300',
                isSelected
                  ? 'text-(--main-color)'
                  : 'text-(--secondary-color) hover:text-(--main-color)',
              )}
            >
              {option.icon}
              <span className='hb-tab-label'>{option.label}</span>

              {isSelected && (
                <motion.div
                  layoutId='activeProgressTabBorder'
                  className='absolute right-0 bottom-[-2px] left-0 h-[2px] bg-(--main-color)'
                  transition={{
                    type: 'spring',
                    stiffness: 300,
                    damping: 30,
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      

      <div className='mt-4 flex w-full flex-col gap-8'>
        {currentView === 'statistics' && (
          <>
            <ProgressFiles />
            <SimpleProgress />
          </>
        )}
        {currentView === 'streak' && <StreakProgress />}
        {currentView === 'achievements' && <AchievementProgress />}
      </div>
    </div>
  );
};

const ProgressTabs = () => {
  return (
    <Suspense fallback={null}>
      <ProgressTabsContent />
    </Suspense>
  );
};

export default ProgressTabs;

