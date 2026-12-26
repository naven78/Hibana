'use client';
import React, { useState } from 'react';
import { Palette, GitBranch, Type } from 'lucide-react';
import clsx from 'clsx';
import { useClick } from '@/shared/hooks/generic/useAudio';
import {
  useThemePreferences,
  ThemesModal,
  FontsModal,
} from '@/features/Preferences';
import { useCrazyMode } from '@/features/CrazyMode';
import useDecorationsStore from '@/shared/store/useDecorationsStore';
import PatchNotesModal from '@/features/PatchNotes/components/PatchNotesModal';

const MobileBottomBar = () => {
  const { playClick } = useClick();
  const { theme, font } = useThemePreferences();
  const { isCrazyMode, activeThemeId } = useCrazyMode();
  const expandDecorations = useDecorationsStore(
    state => state.expandDecorations,
  );
  const effectiveTheme = isCrazyMode && activeThemeId ? activeThemeId : theme;
  const [isPatchNotesOpen, setIsPatchNotesOpen] = useState(false);
  const [isThemeOpen, setIsThemeOpen] = useState(false);
  const [isFontOpen, setIsFontOpen] = useState(false);
  const handleVersionClick = () => {
    playClick();
    setIsPatchNotesOpen(true);
  };

  const handleThemeClick = () => {
    playClick();
    setIsThemeOpen(true);
  };

  const handleFontClick = () => {
    playClick();
    setIsFontOpen(true);
  };

  const infoItems = [
    {
      icon: Palette,
      text: effectiveTheme.replace('-', ' '),
      onClick: handleThemeClick,
    },
    { icon: Type, text: font.toLowerCase(), onClick: handleFontClick },
    {
      icon: GitBranch,
      text: '2.1',
      onClick: handleVersionClick,
    },
  ];

  return (
    <div
      id='main-bottom-bar'
      className={clsx(
        'fixed right-0 bottom-0 left-0 z-50 max-lg:hidden',
        'border-t-1 border-(--border-color) bg-(--background-color)',
        'flex items-center justify-between px-4 py-1',
        expandDecorations && 'hidden',
      )}
    >
      <a href="/" className="flex items-center gap-2 text-sm font-semibold"><img src="/hibana.svg" alt="" width="20" height="20"/>Hibana</a>
      <div className="flex items-center gap-3 text-xs">
        {infoItems.map((item, idx) => {
          const content = (
            <button
              type='button'
              className='flex gap-1 hover:cursor-pointer hover:text-(--main-color)'
              onClick={item.onClick}
            >
              <item.icon size={16} />
              {item.text}
            </button>
          );

          return (
            <React.Fragment key={idx}>
              {content}
              
            </React.Fragment>
          );
        })}
      </div>
      <PatchNotesModal
        open={isPatchNotesOpen}
        onOpenChange={setIsPatchNotesOpen}
      />
      <ThemesModal open={isThemeOpen} onOpenChange={setIsThemeOpen} />
      <FontsModal open={isFontOpen} onOpenChange={setIsFontOpen} />
    </div>
  );
};

export default MobileBottomBar;
