import { useEffect, useRef, useState } from 'react';
import {
  isEditableTextControl,
  shouldConsiderVirtualKeyboardOpen,
} from '../utils/keyboardState';

export interface VisualViewportMetrics {
  height: number;
  offsetTop: number;
}

function readVisualViewport(): VisualViewportMetrics {
  if (typeof window === 'undefined') {
    return { height: 800, offsetTop: 0 };
  }
  const vv = window.visualViewport;
  if (vv) {
    return {
      height: Math.round(vv.height),
      offsetTop: Math.round(vv.offsetTop),
    };
  }
  return {
    height: window.innerHeight,
    offsetTop: 0,
  };
}

/**
 * Tracks live visualViewport height and offsetTop across iOS Safari, Android Chrome,
 * HarmonyOS Browser, and desktop browsers, updating smoothly on keyboard toggles
 * and portrait/landscape orientation changes.
 */
export function useVisualViewport(): VisualViewportMetrics {
  const [metrics, setMetrics] = useState<VisualViewportMetrics>(() => readVisualViewport());

  useEffect(() => {
    let rafId: number | null = null;
    let settleTimer: number | null = null;

    const sync = () => {
      const next = readVisualViewport();
      setMetrics((prev) =>
        prev.height === next.height && prev.offsetTop === next.offsetTop ? prev : next
      );
    };

    const handleOrientation = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      rafId = window.requestAnimationFrame(() => {
        sync();
        settleTimer = window.setTimeout(sync, 120);
      });
    };

    sync();
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', sync);
      vv.addEventListener('scroll', sync);
    }
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', handleOrientation);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      if (vv) {
        vv.removeEventListener('resize', sync);
        vv.removeEventListener('scroll', sync);
      }
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', handleOrientation);
    };
  }, []);

  return metrics;
}

function isActiveElementEditable(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement;
  if (!active || !(active instanceof HTMLElement)) return false;
  return isEditableTextControl({
    tagName: active.tagName,
    type: (active as HTMLInputElement).type,
    isContentEditable: active.isContentEditable,
    readOnly: (active as HTMLInputElement).readOnly,
    disabled: (active as HTMLInputElement).disabled,
  });
}

/**
 * Globally detects mobile virtual keyboard visibility by combining:
 * 1) Significant visualViewport height shrink (> 140px) vs baseline orientation height
 * 2) Active focus on editable text inputs / textareas / contentEditable fields
 */
export function useVirtualKeyboardOpen(): boolean {
  const { height } = useVisualViewport();
  const baselineRef = useRef<number>(
    typeof window !== 'undefined' ? Math.max(window.innerHeight, height) : 800
  );
  const lastWidthRef = useRef<number>(
    typeof window !== 'undefined' ? window.innerWidth : 390
  );
  const [hasTextFocus, setHasTextFocus] = useState<boolean>(() => isActiveElementEditable());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const widthDelta = Math.abs(window.innerWidth - lastWidthRef.current);
    if (widthDelta > 50) {
      lastWidthRef.current = window.innerWidth;
      baselineRef.current = Math.max(window.innerHeight, height);
    } else if (height > baselineRef.current) {
      baselineRef.current = height;
    }
  }, [height]);

  useEffect(() => {
    let blurTimer: number | null = null;

    const handleFocusIn = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      setHasTextFocus(isActiveElementEditable());
    };

    const handleFocusOut = () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        blurTimer = null;
        setHasTextFocus(isActiveElementEditable());
      }, 60);
    };

    const handleOrientation = () => {
      lastWidthRef.current = window.innerWidth;
      baselineRef.current = readVisualViewport().height;
    };

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    window.addEventListener('orientationchange', handleOrientation);

    return () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      window.removeEventListener('orientationchange', handleOrientation);
    };
  }, []);

  return shouldConsiderVirtualKeyboardOpen({
    baselineHeight: baselineRef.current,
    currentHeight: height,
    hasTextFocus,
  });
}
