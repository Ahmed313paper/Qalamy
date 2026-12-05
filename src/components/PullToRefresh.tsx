import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import type { Language } from '../types/qalami';
import { TRANSLATIONS } from '../utils/i18n';

type PullStage = 'idle' | 'pulling' | 'threshold' | 'syncing' | 'done';

const PULL_THRESHOLD = 48;
const MAX_PULL_DISTANCE = 68;

interface PullToRefreshProps {
  onRefresh?: () => Promise<void>;
  lang: Language;
  children: React.ReactNode;
}

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  lang,
  children,
}) => {
  const t = TRANSLATIONS[lang];
  const containerRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const distanceRef = useRef(0);
  const doneTimerRef = useRef<number | null>(null);

  const [stage, setStage] = useState<PullStage>('idle');
  const [pullDistance, setPullDistance] = useState(0);

  const stageRef = useRef<PullStage>('idle');
  stageRef.current = stage;

  useEffect(() => {
    return () => {
      if (doneTimerRef.current) window.clearTimeout(doneTimerRef.current);
    };
  }, []);

  const triggerSync = useCallback(async () => {
    setStage('syncing');
    setPullDistance(54);
    const startTime = Date.now();
    try {
      if (onRefresh) await onRefresh();
    } catch {
      // Fail gracefully without crashing UI
    }
    const elapsed = Date.now() - startTime;
    if (elapsed < 600) {
      await new Promise((resolve) => setTimeout(resolve, 600 - elapsed));
    }
    setStage('done');
    setPullDistance(52);
    if (doneTimerRef.current) window.clearTimeout(doneTimerRef.current);
    doneTimerRef.current = window.setTimeout(() => {
      setStage('idle');
      setPullDistance(0);
      distanceRef.current = 0;
    }, 900);
  }, [onRefresh]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onRefresh) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (stageRef.current === 'syncing' || stageRef.current === 'done') return;
      if (window.scrollY > 0 || e.touches.length !== 1) return;
      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      pullingRef.current = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (startYRef.current === null || startXRef.current === null) return;
      if (stageRef.current === 'syncing' || stageRef.current === 'done') return;

      const touch = e.touches[0];
      const dy = touch.clientY - startYRef.current;
      const dx = touch.clientX - startXRef.current;

      // Cancel pull gesture if scrolling down or swiping horizontally
      if (!pullingRef.current) {
        if (window.scrollY > 2 || dy <= 6 || Math.abs(dx) > Math.abs(dy)) {
          if (Math.abs(dx) > Math.abs(dy) || dy < -4) {
            startYRef.current = null;
            startXRef.current = null;
          }
          return;
        }
        pullingRef.current = true;
      }

      if (pullingRef.current) {
        if (dy <= 0) {
          distanceRef.current = 0;
          setPullDistance(0);
          setStage('idle');
          return;
        }
        if (e.cancelable) e.preventDefault();
        // Rubber-band damping strictly clamped at maxPull = 68px
        const damped = Math.min(MAX_PULL_DISTANCE, Math.round(dy * 0.42));
        distanceRef.current = damped;
        setPullDistance(damped);
        setStage(damped >= PULL_THRESHOLD ? 'threshold' : 'pulling');
      }
    };

    const handleTouchEnd = () => {
      startYRef.current = null;
      startXRef.current = null;
      if (!pullingRef.current) return;
      pullingRef.current = false;

      if (distanceRef.current >= PULL_THRESHOLD && stageRef.current !== 'syncing') {
        void triggerSync();
      } else {
        distanceRef.current = 0;
        setPullDistance(0);
        setStage('idle');
      }
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [onRefresh, triggerSync]);

  const clampedHeight = Math.min(MAX_PULL_DISTANCE, pullDistance);
  const isActive = stage !== 'idle' && clampedHeight > 0;
  const label =
    stage === 'done'
      ? t.pullSync.upToDate
      : stage === 'syncing'
        ? t.pullSync.syncing
        : stage === 'threshold'
          ? t.pullSync.releaseToCheck
          : t.pullSync.pullToSync;

  return (
    <div ref={containerRef} className="relative">
      {/* Strictly bounded 68px slot directly beneath sticky header */}
      <div
        aria-live="polite"
        data-testid="qalami-pull-slot"
        className="overflow-hidden flex items-center justify-center transition-[height,opacity] duration-200 ease-out"
        style={{
          height: isActive ? `${clampedHeight}px` : '0px',
          maxHeight: `${MAX_PULL_DISTANCE}px`,
          opacity: isActive ? Math.min(1, clampedHeight / 28) : 0,
        }}
      >
        <div
          className={`h-9 px-4 rounded-full inline-flex items-center gap-2 text-xs font-medium transition-transform duration-150 ${
            stage === 'threshold' ? 'scale-[1.03]' : 'scale-100'
          }`}
          style={{
            backgroundColor: 'var(--q-elevated)',
            color: '#2563EB',
            border: '1px solid var(--q-border)',
          }}
        >
          {stage === 'done' ? (
            <Check className="h-3.5 w-3.5 shrink-0" style={{ color: '#2563EB' }} />
          ) : (
            <RefreshCw
              className={`h-3.5 w-3.5 shrink-0 ${stage === 'syncing' ? 'animate-spin' : ''}`}
              style={{
                color: '#2563EB',
                transform:
                  stage === 'pulling' || stage === 'threshold'
                    ? `rotate(${Math.round(clampedHeight * 3.5)}deg)`
                    : undefined,
              }}
            />
          )}
          <span className="whitespace-nowrap">{label}</span>
        </div>
      </div>

      {children}
    </div>
  );
};
