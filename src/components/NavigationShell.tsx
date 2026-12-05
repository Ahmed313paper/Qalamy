import React from 'react';
import { BookOpen, CheckSquare, FileText, Plus, Settings } from 'lucide-react';
import type { Language, MainTab } from '../types/qalami';
import { TRANSLATIONS } from '../utils/i18n';
import { useVirtualKeyboardOpen } from '../hooks/useVisualViewport';
import { PWAInstallButton } from './PWAInstallButton';

interface NavigationShellProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  onNewPaper: () => void;
  lang: Language;
  children: React.ReactNode;
}

export const NavigationShell: React.FC<NavigationShellProps> = ({
  activeTab,
  onSelectTab,
  onNewPaper,
  lang,
  children,
}) => {
  const t = TRANSLATIONS[lang];
  const isKeyboardOpen = useVirtualKeyboardOpen();

  const navItems: Array<{ id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'papers', label: t.tabs.papers, icon: FileText },
    { id: 'notebooks', label: t.tabs.notebooks, icon: BookOpen },
    { id: 'tasks', label: t.tabs.tasks, icon: CheckSquare },
    { id: 'studio', label: t.tabs.studio, icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--q-bg)', color: 'var(--q-ink)' }}>
      {/* Desktop Top Bar (3-zone contract: Brand wordmark — 4 concise nav links — 1 primary action) */}
      <header
        className="hidden lg:block sticky top-0 z-30 q-glass pt-safe px-safe"
        style={{
          backgroundColor: 'var(--q-dock)',
          borderBottom: '1px solid var(--q-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-8 px-8 h-16 q-landscape-compact-bar">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <img
            src="/qalami-icon.png"
            alt={t.appName}
            className="h-9 w-9 rounded-xl object-cover"
          />
          <span
            className="inline-flex items-center rounded-xl px-2.5 py-1"
            style={{ backgroundColor: '#2563EB' }}
          >
            <img
              src={lang === 'ar' ? '/qalami-logo-ar.png' : '/qalami-logo-en.png'}
              alt={t.appName}
              className="h-6 w-auto object-contain"
            />
          </span>
        </div>

        <nav className="flex items-center gap-7" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className="relative flex items-center gap-2 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                style={{ color: isActive ? '#3B82F6' : 'var(--q-muted)' }}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {isActive && (
                  <span
                    className="absolute bottom-0 inset-x-0 h-[2px] rounded-full"
                    style={{ backgroundColor: '#2563EB' }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton lang={lang} variant="compact" />
          <button
            type="button"
            onClick={onNewPaper}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-white q-press whitespace-nowrap shrink-0"
            style={{ backgroundColor: '#2563EB' }}
          >
            <Plus className="h-4 w-4" />
            <span>{t.newPaper}</span>
          </button>
        </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main
        className={`flex-1 w-full max-w-6xl mx-auto px-safe pt-0 lg:pt-2 ${
          isKeyboardOpen ? 'pb-6 lg:pb-12' : 'pb-24 lg:pb-12'
        }`}
      >
        <div className="px-4 sm:px-6 lg:px-8">{children}</div>
      </main>

      {/* Mobile Bottom Navigation Bar (auto-hides smoothly when virtual keyboard opens) */}
      {!isKeyboardOpen && (
        <nav
          data-testid="mobile-bottom-nav"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 pb-safe px-safe"
          style={{
            backgroundColor: 'var(--q-bg)',
            borderTop: '1px solid var(--q-hairline)',
            borderBottom: 'none',
          }}
          aria-label="Mobile Navigation"
        >
        <div className="grid grid-cols-4 h-16 q-landscape-compact-bar items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className="flex flex-col items-center justify-center min-h-[48px] gap-1 transition-colors"
                style={{ color: isActive ? '#3B82F6' : 'var(--q-muted)' }}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="h-[21px] w-[21px]" />
                <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
        </nav>
      )}
    </div>
  );
};
