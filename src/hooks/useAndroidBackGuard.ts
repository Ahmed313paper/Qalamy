import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export const DOUBLE_SWIPE_EXIT_WINDOW_MS = 2200;

export type BackLayerTier = 'overlay' | 'subview';

export interface BackLayerEntry {
  id: string;
  tier: BackLayerTier;
  priority: number;
  order: number;
  onHandle: () => void | Promise<void>;
}

export type BackResolution =
  | { type: 'overlay'; entry: BackLayerEntry }
  | { type: 'subview'; entry: BackLayerEntry }
  | { type: 'toast'; nextTimestamp: number }
  | { type: 'exit'; nextTimestamp: 0 };

/**
 * Pure check for whether the single-sentinel history guard needs to be armed.
 */
export function shouldArmGuard(historyState: unknown): boolean {
  if (!historyState || typeof historyState !== 'object') return true;
  return (historyState as { qalamiGuard?: unknown }).qalamiGuard !== true;
}

/**
 * Pure priority resolver for Android back navigation:
 * 1. Topmost active overlay (highest priority, then most recently registered)
 * 2. Topmost active sub-view / open paper (highest priority, then most recently registered)
 * 3. Root screen double-swipe within 2200ms -> toast on first swipe, exit on second swipe
 */
export function resolveBackNavigation(params: {
  layers: BackLayerEntry[];
  lastBackTimestamp: number;
  now: number;
  doubleSwipeWindowMs?: number;
}): BackResolution {
  const {
    layers,
    lastBackTimestamp,
    now,
    doubleSwipeWindowMs = DOUBLE_SWIPE_EXIT_WINDOW_MS,
  } = params;

  const sortTopmost = (a: BackLayerEntry, b: BackLayerEntry) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.order - a.order;
  };

  const overlays = layers.filter((l) => l.tier === 'overlay').sort(sortTopmost);
  if (overlays.length > 0) {
    return { type: 'overlay', entry: overlays[0] };
  }

  const subviews = layers.filter((l) => l.tier === 'subview').sort(sortTopmost);
  if (subviews.length > 0) {
    return { type: 'subview', entry: subviews[0] };
  }

  if (lastBackTimestamp > 0 && now - lastBackTimestamp < doubleSwipeWindowMs) {
    return { type: 'exit', nextTimestamp: 0 };
  }

  return { type: 'toast', nextTimestamp: now };
}

const backLayerRegistry = new Map<string, BackLayerEntry>();
let layerOrderCounter = 0;

/**
 * Registers a modal, drawer, menu, or sub-view with the Single-Sentinel back guard.
 * Uses a live callback ref so closing overlays via UI buttons never desynchronizes history.
 */
export function useBackLayer(options: {
  id: string;
  tier: BackLayerTier;
  priority: number;
  active: boolean;
  onBack: () => void | Promise<void>;
}): void {
  const { id, tier, priority, active, onBack } = options;
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useLayoutEffect(() => {
    if (!active) {
      backLayerRegistry.delete(id);
      return;
    }
    layerOrderCounter += 1;
    backLayerRegistry.set(id, {
      id,
      tier,
      priority,
      order: layerOrderCounter,
      onHandle: () => onBackRef.current(),
    });
    return () => {
      backLayerRegistry.delete(id);
    };
  }, [id, tier, priority, active]);
}

export function useAndroidBackGuard() {
  const [showExitToast, setShowExitToast] = useState(false);
  const lastBackTimestampRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const isExitingRef = useRef<boolean>(false);
  const userActivatedGuardRef = useRef<boolean>(false);

  const clearExitToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setShowExitToast(false);
  }, []);

  const triggerExitToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setShowExitToast(true);
    toastTimerRef.current = window.setTimeout(() => {
      setShowExitToast(false);
      toastTimerRef.current = null;
    }, DOUBLE_SWIPE_EXIT_WINDOW_MS);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const armGuard = (fromUserActivation = false) => {
      if (isExitingRef.current) return;
      if (shouldArmGuard(window.history.state)) {
        window.history.pushState({ qalamiGuard: true }, '');
        if (fromUserActivation) {
          userActivatedGuardRef.current = true;
        }
      } else if (fromUserActivation && !userActivatedGuardRef.current) {
        // Refresh state under user activation without pushing a duplicate entry
        window.history.replaceState({ qalamiGuard: true }, '');
        userActivatedGuardRef.current = true;
      }
    };

    // 1. Arm on component mount
    armGuard(false);

    // 2. Arm on first user pointerdown / touchstart interaction (Android Chromium / TWA requirement)
    const handleFirstActivation = () => {
      armGuard(true);
    };

    const handlePopState = () => {
      if (isExitingRef.current) return;

      const resolution = resolveBackNavigation({
        layers: Array.from(backLayerRegistry.values()),
        lastBackTimestamp: lastBackTimestampRef.current,
        now: Date.now(),
        doubleSwipeWindowMs: DOUBLE_SWIPE_EXIT_WINDOW_MS,
      });

      if (resolution.type === 'overlay' || resolution.type === 'subview') {
        lastBackTimestampRef.current = 0;
        clearExitToast();
        if (shouldArmGuard(window.history.state)) {
          window.history.pushState({ qalamiGuard: true }, '');
        }
        void resolution.entry.onHandle();
        return;
      }

      if (resolution.type === 'toast') {
        lastBackTimestampRef.current = resolution.nextTimestamp;
        if (shouldArmGuard(window.history.state)) {
          window.history.pushState({ qalamiGuard: true }, '');
        }
        triggerExitToast();
        return;
      }

      // Priority 3 (second back swipe within 2.2s): allow app to exit cleanly
      lastBackTimestampRef.current = 0;
      clearExitToast();
      isExitingRef.current = true;
      window.history.back();
      window.setTimeout(() => {
        isExitingRef.current = false;
      }, 500);
    };

    window.addEventListener('pointerdown', handleFirstActivation, {
      capture: true,
      passive: true,
    });
    window.addEventListener('touchstart', handleFirstActivation, {
      capture: true,
      passive: true,
    });
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('pointerdown', handleFirstActivation, {
        capture: true,
      });
      window.removeEventListener('touchstart', handleFirstActivation, {
        capture: true,
      });
      window.removeEventListener('popstate', handlePopState);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, [clearExitToast, triggerExitToast]);

  return { showExitToast };
}
