'use client';

import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';

type Geometry = { x: number; y: number; width: number; height: number };
type Interaction = 'move' | 'resize';

const gutter = 8;
const minWidth = 248;
const minHeight = 240;

function viewport() {
  const visual = window.visualViewport;
  return {
    x: (visual?.offsetLeft ?? 0) + gutter,
    y: (visual?.offsetTop ?? 0) + gutter,
    width: Math.max(1, (visual?.width ?? window.innerWidth) - gutter * 2),
    height: Math.max(1, (visual?.height ?? window.innerHeight) - gutter * 2),
  };
}

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}

// Radix still handles focus, outside-clicks and the anchored initial position.
// Once manipulated, override only its positioning wrapper, not the dialog.
export const floatingDictionaryStyles = `
[data-hibana-floating] {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  transform: translate3d(var(--hibana-dictionary-x), var(--hibana-dictionary-y), 0) !important;
}
[data-hibana-floating] > [data-dictionary] {
  animation: none !important;
}
`;

export function useFloatingDictionary(open: boolean, pin: () => void) {
  const content = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const geometry = useRef<Geometry | null>(null);
  const insets = useRef({ width: 0, height: 0 });
  const gesture = useRef<{ mode: Interaction; pointer: number; x: number; y: number; start: Geometry } | null>(null);

  function apply(next: Geometry, mode: Interaction) {
    const dialog = content.current;
    const body = pane.current;
    const wrapper = dialog?.closest<HTMLElement>('[data-radix-popper-content-wrapper]');
    if (!dialog || !body || !wrapper) return;
    const bounds = viewport();
    const width = clamp(next.width, Math.min(minWidth, bounds.width), bounds.width);
    const height = clamp(next.height, Math.min(minHeight, bounds.height), bounds.height);
    const x = clamp(next.x, bounds.x, bounds.x + bounds.width - (mode === 'move' ? width : Math.min(minWidth, bounds.width)));
    const y = clamp(next.y, bounds.y, bounds.y + bounds.height - (mode === 'move' ? height : Math.min(minHeight, bounds.height)));
    const result = {
      x, y,
      width: Math.min(width, bounds.x + bounds.width - x),
      height: Math.min(height, bounds.y + bounds.height - y),
    };
    geometry.current = result;
    wrapper.setAttribute('data-hibana-floating', '');
    wrapper.style.setProperty('--hibana-dictionary-x', result.x + 'px');
    wrapper.style.setProperty('--hibana-dictionary-y', result.y + 'px');
    body.style.width = Math.max(0, result.width - insets.current.width) + 'px';
    body.style.height = Math.max(0, result.height - insets.current.height) + 'px';
    body.style.minWidth = '0';
    body.style.minHeight = '0';
    body.style.maxWidth = 'none';
    body.style.maxHeight = 'none';
  }

  function start(): Geometry | null {
    if (geometry.current) return geometry.current;
    if (!content.current || !pane.current) return null;
    const outer = content.current.getBoundingClientRect();
    const inner = pane.current.getBoundingClientRect();
    insets.current = { width: Math.max(0, outer.width - inner.width), height: Math.max(0, outer.height - inner.height) };
    return { x: outer.left, y: outer.top, width: outer.width, height: outer.height };
  }

  useEffect(() => {
    if (!open) {
      geometry.current = null;
      gesture.current = null;
      return;
    }
    const reflow = () => {
      if (geometry.current) apply(geometry.current, 'move');
    };
    window.addEventListener('resize', reflow);
    window.visualViewport?.addEventListener('resize', reflow);
    window.visualViewport?.addEventListener('scroll', reflow);
    return () => {
      window.removeEventListener('resize', reflow);
      window.visualViewport?.removeEventListener('resize', reflow);
      window.visualViewport?.removeEventListener('scroll', reflow);
    };
  }, [open]);

  function handle(mode: Interaction) {
    return {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (!event.isPrimary || event.button !== 0 || gesture.current) return;
        const initial = start();
        if (!initial) return;
        pin();
        // The handle alone captures the pointer; results scroll/selection stay native.
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        apply(initial, 'move');
        if (!geometry.current) return;
        gesture.current = { mode, pointer: event.pointerId, x: event.clientX, y: event.clientY, start: geometry.current };
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        const active = gesture.current;
        if (!active || active.pointer !== event.pointerId) return;
        const dx = event.clientX - active.x;
        const dy = event.clientY - active.y;
        const next = active.mode === 'move'
          ? { ...active.start, x: active.start.x + dx, y: active.start.y + dy }
          : { ...active.start, width: active.start.width + dx, height: active.start.height + dy };
        apply(next, active.mode);
      },
      onPointerUp(event: PointerEvent<HTMLButtonElement>) {
        if (gesture.current?.pointer === event.pointerId) gesture.current = null;
      },
      onPointerCancel(event: PointerEvent<HTMLButtonElement>) {
        if (gesture.current?.pointer === event.pointerId) gesture.current = null;
      },
      onLostPointerCapture(event: PointerEvent<HTMLButtonElement>) {
        if (gesture.current?.pointer === event.pointerId) gesture.current = null;
      },
      onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        const step = event.shiftKey ? 4 : 24;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        if (!dx && !dy) return;
        const initial = start();
        if (!initial) return;
        event.preventDefault();
        pin();
        apply(mode === 'move'
          ? { ...initial, x: initial.x + dx, y: initial.y + dy }
          : { ...initial, width: initial.width + dx, height: initial.height + dy }, mode);
      },
      style: { touchAction: 'none', userSelect: 'none' as const },
    };
  }

  return { content, pane, moveHandle: handle('move'), resizeHandle: handle('resize') };
}
