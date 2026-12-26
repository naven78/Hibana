const DEFAULT_SUPPRESSION_MS = 500;

declare global {
  interface Window {
    __hibanaContinueShortcutSuppressedUntil?: number;
  }
}

export const suppressContinueKeyboardShortcuts = (
  durationMs: number = DEFAULT_SUPPRESSION_MS,
): void => {
  if (typeof window === 'undefined') return;
  const now = performance.now();
  window.__hibanaContinueShortcutSuppressedUntil = now + durationMs;
};

export const shouldSuppressContinueKeyboardShortcut = (): boolean => {
  if (typeof window === 'undefined') return false;
  const suppressedUntil = window.__hibanaContinueShortcutSuppressedUntil ?? 0;
  return performance.now() < suppressedUntil;
};

