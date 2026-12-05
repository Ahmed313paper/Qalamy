import { useCallback, useEffect, useRef, useState } from 'react';
import { areAllVisibleSelected, toggleSelectionSet } from '../utils/batchExport';

const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE_PX = 8;

export function useLongPressSelection(visibleIds: string[]) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const timerRef = useRef<number | null>(null);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);
  const pushedHistoryRef = useRef(false);
  const movedBeyondToleranceRef = useRef(false);
  const isSelectionMode = selectedIds.size > 0;

  const cancelPendingPress = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPointRef.current = null;
    activePointerIdRef.current = null;
  }, []);

  const clearSelection = useCallback(() => {
    cancelPendingPress();
    setSelectedIds(new Set());
  }, [cancelPendingPress]);

  const enterSelection = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const toggleId = useCallback((id: string) => {
    setSelectedIds((prev) => toggleSelectionSet(prev, id));
  }, []);

  const allSelected = areAllVisibleSelected(visibleIds, selectedIds);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      if (areAllVisibleSelected(visibleIds, prev)) {
        return new Set();
      }
      return new Set(visibleIds);
    });
  }, [visibleIds]);

  // Escape key & device Back (popstate) exit Multi-Select Mode cleanly
  useEffect(() => {
    if (!isSelectionMode) {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        if (window.history.state && (window.history.state as { qalamiSelection?: boolean }).qalamiSelection) {
          window.history.back();
        }
      }
      return;
    }

    if (!pushedHistoryRef.current) {
      pushedHistoryRef.current = true;
      try {
        window.history.pushState({ qalamiSelection: true }, '');
      } catch {
        pushedHistoryRef.current = false;
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        clearSelection();
      }
    };

    const onPopState = () => {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        clearSelection();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('popstate', onPopState);
    };
  }, [isSelectionMode, clearSelection]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      cancelPendingPress();
    };
  }, [cancelPendingPress]);

  const getLongPressCardProps = useCallback(
    (id: string) => ({
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        // Ignore clicks on explicit action controls inside cards
        if ((e.target as HTMLElement)?.closest('[data-ignore-longpress="true"]')) {
          return;
        }
        cancelPendingPress();
        longPressFiredRef.current = false;
        movedBeyondToleranceRef.current = false;
        startPointRef.current = { x: e.clientX, y: e.clientY };
        activePointerIdRef.current = e.pointerId;

        if (!isSelectionMode) {
          timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            longPressFiredRef.current = true;
            enterSelection(id);
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              try {
                navigator.vibrate(14);
              } catch {
                // Ignore vibration restrictions
              }
            }
          }, LONG_PRESS_MS);
        }
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (activePointerIdRef.current !== e.pointerId || !startPointRef.current) return;
        const dx = e.clientX - startPointRef.current.x;
        const dy = e.clientY - startPointRef.current.y;
        if (Math.hypot(dx, dy) >= MOVE_TOLERANCE_PX) {
          movedBeyondToleranceRef.current = true;
          cancelPendingPress();
        }
      },
      onPointerUp: () => {
        cancelPendingPress();
      },
      onPointerCancel: () => {
        movedBeyondToleranceRef.current = false;
        cancelPendingPress();
      },
      onContextMenu: (e: React.MouseEvent) => {
        if (isSelectionMode || timerRef.current !== null || longPressFiredRef.current) {
          e.preventDefault();
        }
      },
    }),
    [cancelPendingPress, enterSelection, isSelectionMode]
  );

  const handleCardActivate = useCallback(
    (id: string, openPaperFn: (paperId: string) => void) => {
      if (longPressFiredRef.current) {
        longPressFiredRef.current = false;
        movedBeyondToleranceRef.current = false;
        return;
      }
      if (movedBeyondToleranceRef.current) {
        movedBeyondToleranceRef.current = false;
        return;
      }
      if (isSelectionMode) {
        toggleId(id);
        return;
      }
      openPaperFn(id);
    },
    [isSelectionMode, toggleId]
  );

  return {
    selectedIds,
    selectedCount: selectedIds.size,
    isSelectionMode,
    allSelected,
    clearSelection,
    enterSelection,
    toggleId,
    toggleSelectAll,
    getLongPressCardProps,
    handleCardActivate,
  };
}
