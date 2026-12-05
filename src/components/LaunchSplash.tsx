import React, { useEffect, useState } from 'react';

const SPLASH_SESSION_KEY = 'qalami_launch_splash_seen';

interface LaunchSplashProps {
  backgroundColor?: string;
}

const PIXEL_PARTICLES = [
  { id: 'px-1', x: 18, y: 82, size: 7, color: '#2563EB', delay: 750, dx: -10, dy: 8 },
  { id: 'px-2', x: 11, y: 71, size: 5, color: '#FFFFFF', delay: 800, dx: -14, dy: -2 },
  { id: 'px-3', x: 27, y: 89, size: 5, color: '#FFFFFF', delay: 840, dx: -4, dy: 12 },
  { id: 'px-4', x: 15, y: 94, size: 4, color: '#2563EB', delay: 880, dx: -12, dy: 14 },
  { id: 'px-5', x: 88, y: 20, size: 6, color: '#2563EB', delay: 820, dx: 10, dy: -10 },
  { id: 'px-6', x: 94, y: 31, size: 4, color: '#FFFFFF', delay: 870, dx: 13, dy: -4 },
  { id: 'px-7', x: 77, y: 12, size: 5, color: '#FFFFFF', delay: 910, dx: 6, dy: -13 },
];

export const LaunchSplash: React.FC<LaunchSplashProps> = ({
  backgroundColor = '#000000',
}) => {
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;

    const fadeTimer = window.setTimeout(() => {
      setFading(true);
      try {
        sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      } catch {
        // Ignore restricted storage environments
      }
    }, 1200);

    const unmountTimer = window.setTimeout(() => {
      setVisible(false);
    }, 1500);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(unmountTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      data-testid="qalami-launch-splash"
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center select-none transition-opacity duration-300 ease-out ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ backgroundColor }}
    >
      <div className="relative flex flex-col items-center">
        {/* 112x112 Origami Paper-Folded Pencil Vector + MIVRA Pixel Particles */}
        <svg
          width="112"
          height="112"
          viewBox="0 0 112 112"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible"
        >
          <defs>
            <linearGradient id="q-splash-crease" x1="34" y1="30" x2="78" y2="74" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
            <linearGradient id="q-splash-blue" x1="40" y1="40" x2="88" y2="88" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>

          {/* Origami Pencil Assembly (Phase 1: 0ms - 850ms) */}
          <g className="q-splash-pencil">
            {/* Top-Right Folded Paper Crown / Eraser */}
            <polygon
              points="76,18 90,18 94,22 94,36 80,36 72,28"
              fill="#FFFFFF"
              className="q-splash-facet"
              style={{ animationDelay: '0ms' }}
            />
            <polygon
              points="72,28 80,36 94,36 86,44 68,26"
              fill="#2563EB"
              className="q-splash-facet"
              style={{ animationDelay: '90ms' }}
            />

            {/* Upper-Left Pure White Barrel Facet */}
            <polygon
              points="66,28 74,36 44,66 36,58"
              fill="#FFFFFF"
              className="q-splash-facet"
              style={{ animationDelay: '180ms' }}
            />

            {/* Diagonal Origami Crease Shadow Spine */}
            <polygon
              points="74,36 77,39 47,69 44,66"
              fill="url(#q-splash-crease)"
              className="q-splash-facet"
              style={{ animationDelay: '280ms' }}
            />

            {/* Lower-Right Sapphire Blue Folded Barrel Facet */}
            <polygon
              points="77,39 85,47 55,77 47,69"
              fill="url(#q-splash-blue)"
              className="q-splash-facet"
              style={{ animationDelay: '360ms' }}
            />

            {/* Mid-Barrel Origami Fold Chevron Accent */}
            <polygon
              points="61,33 74,36 69,49 58,46"
              fill="#DBEAFE"
              opacity="0.92"
              className="q-splash-facet"
              style={{ animationDelay: '450ms' }}
            />

            {/* Folded Conical Paper Tip (White + Sapphire Split) */}
            <polygon
              points="36,58 45,67 27,82"
              fill="#FFFFFF"
              className="q-splash-facet"
              style={{ animationDelay: '540ms' }}
            />
            <polygon
              points="45,67 55,77 27,82"
              fill="#2563EB"
              className="q-splash-facet"
              style={{ animationDelay: '620ms' }}
            />

            {/* Crisp Nib Tip */}
            <polygon
              points="27,82 32,77 35,80"
              fill="#1E40AF"
              className="q-splash-facet"
              style={{ animationDelay: '700ms' }}
            />
          </g>

          {/* MIVRA Pixel Particles (Phase 2: 750ms - 1250ms) */}
          {PIXEL_PARTICLES.map((p) => (
            <rect
              key={p.id}
              x={p.x}
              y={p.y}
              width={p.size}
              height={p.size}
              rx={0.75}
              fill={p.color}
              className="q-splash-pixel"
              style={
                {
                  animationDelay: `${p.delay}ms`,
                  '--q-dx': `${p.dx}px`,
                  '--q-dy': `${p.dy}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </svg>

        {/* Subtle Bilingual Brand Caption (fades in smoothly before 1200ms dissolve) */}
        <p
          dir="ltr"
          className="mt-5 text-xs font-medium tracking-[0.22em] q-splash-caption"
          style={{ color: '#94A3B8' }}
        >
          Qalami • قلمي
        </p>
      </div>
    </div>
  );
};
