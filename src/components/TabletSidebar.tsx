import React from 'react';
import {
  ArrowDownToLine,
  BookOpen,
  Columns2,
  History,
  Layers,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { BrandIcon } from './BrandIcon';
import type { AppTab } from './MobileNavBar';

interface TabletSidebarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  partsCount: number;
  historyCount: number;
  hasIssue?: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenUpdates: () => void;
}

const TABLET_TABS: Array<{
  id: AppTab;
  label: string;
  Icon: typeof Columns2;
}> = [
  { id: 'source', label: 'Split', Icon: Columns2 },
  { id: 'rules', label: 'Rules', Icon: SlidersHorizontal },
  { id: 'parts', label: 'Parts', Icon: Layers },
  { id: 'history', label: 'History', Icon: History },
  { id: 'guide', label: 'Guide', Icon: BookOpen },
];

export function TabletSidebar({
  activeTab,
  onSelectTab,
  partsCount,
  historyCount,
  hasIssue = false,
  theme,
  onToggleTheme,
  onOpenUpdates,
}: TabletSidebarProps) {
  return (
    <aside
      aria-label="Tablet navigation"
      className="sticky top-0 z-30 flex h-[100svh] w-[84px] shrink-0 flex-col items-center justify-between border-r border-[#DCDCDC] bg-[#F4F4F4] py-5 pl-[env(safe-area-inset-left)] dark:border-[#242424] dark:bg-[#141414]"
    >
      <div className="flex w-full flex-col items-center gap-6">
        <button
          type="button"
          onClick={() => onSelectTab('source')}
          aria-label="ChunkStudio home"
          title="ChunkStudio"
          className="flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40"
        >
          <BrandIcon className="h-8 w-8" />
        </button>

        <nav className="flex w-full flex-col items-center gap-1.5 px-2">
          {TABLET_TABS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            const badgeCount = id === 'parts' ? partsCount : id === 'history' ? historyCount : 0;
            const ariaLabel =
              id === 'parts' && partsCount > 0
                ? `${label}, ${partsCount} ${partsCount === 1 ? 'part' : 'parts'}${
                    hasIssue ? ', needs review' : ''
                  }`
                : id === 'history' && historyCount > 0
                ? `${label}, ${historyCount} saved`
                : label;

            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={ariaLabel}
                className={`relative flex min-h-[54px] w-full flex-col items-center justify-center gap-1.5 rounded-xl px-1.5 transition-colors duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                  isActive
                    ? 'bg-[#E4E4E4] text-[#171717] dark:bg-[#242424] dark:text-[#F0F0F0]'
                    : 'text-[#666666] hover:bg-[#EBEBEB] hover:text-[#1F1F1F] dark:text-[#929292] dark:hover:bg-[#1E1E1E] dark:hover:text-[#DCDCDC]'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon
                    className={`h-[20px] w-[20px] shrink-0 ${
                      isActive ? 'stroke-[2.1]' : 'stroke-[1.65]'
                    }`}
                    aria-hidden="true"
                  />
                  {badgeCount > 0 && (
                    <span
                      aria-hidden="true"
                      className={`absolute -top-1.5 left-4.5 text-[10px] font-semibold leading-none tabular-nums ${
                        id === 'parts' && hasIssue
                          ? 'text-[#7A4F1C] dark:text-[#D8B480]'
                          : isActive
                          ? 'text-[#1F1F1F] dark:text-[#E5E5E5]'
                          : 'text-[#666666] dark:text-[#969696]'
                      }`}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[11px] leading-none whitespace-nowrap ${
                    isActive ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex w-full flex-col items-center gap-1.5 px-2">
        <button
          type="button"
          onClick={onOpenUpdates}
          aria-label="Check for updates"
          title="Check for updates"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-[#4A4A4A] transition-colors duration-150 hover:bg-[#E8E8E8] hover:text-[#171717] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 dark:text-[#B8B8B8] dark:hover:bg-[#222222] dark:hover:text-[#F0F0F0]"
        >
          <ArrowDownToLine className="h-[19px] w-[19px] shrink-0" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          className="flex h-11 w-11 items-center justify-center rounded-xl text-[#4A4A4A] transition-colors duration-150 hover:bg-[#E8E8E8] hover:text-[#171717] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 dark:text-[#B8B8B8] dark:hover:bg-[#222222] dark:hover:text-[#F0F0F0]"
        >
          {theme === 'dark' ? (
            <Sun className="h-[19px] w-[19px] shrink-0" aria-hidden="true" />
          ) : (
            <Moon className="h-[19px] w-[19px] shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>
    </aside>
  );
}
