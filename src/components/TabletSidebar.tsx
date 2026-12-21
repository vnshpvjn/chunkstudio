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
      className="sticky top-0 z-30 flex h-[100svh] w-[82px] shrink-0 flex-col items-center justify-between border-r border-black/[0.06] bg-[#FAFAFA] py-5 pl-[env(safe-area-inset-left)] dark:border-white/[0.065] dark:bg-[#141619]"
    >
      <div className="flex w-full flex-col items-center gap-6">
        <button
          type="button"
          onClick={() => onSelectTab('source')}
          aria-label="ChunkMe home"
          title="ChunkMe"
          className="flex h-11 w-11 items-center justify-center rounded-[12px] transition-transform duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/20 dark:focus-visible:ring-white/20"
        >
          <BrandIcon className="h-8 w-8" />
        </button>

        <nav className="flex w-full flex-col items-center gap-1 px-2">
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
                className={`relative flex min-h-[54px] w-full flex-col items-center justify-center gap-1.5 rounded-[12px] px-1.5 transition-colors duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/20 dark:focus-visible:ring-white/20 ${
                  isActive
                    ? 'bg-[#ECEEF0] text-[#141619] dark:bg-[#24282E] dark:text-[#F2F4F6]'
                    : 'text-[#6D737C] hover:bg-[#F3F4F6] hover:text-[#181A1D] dark:text-[#8E95A0] dark:hover:bg-[#1E2126] dark:hover:text-[#E2E6EC]'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon
                    className={`h-[19px] w-[19px] shrink-0 ${
                      isActive ? 'stroke-[2.1]' : 'stroke-[1.65]'
                    }`}
                    aria-hidden="true"
                  />
                  {badgeCount > 0 && (
                    <span
                      aria-hidden="true"
                      className={`absolute -top-1.5 left-4.5 text-[10px] font-semibold leading-none tabular-nums ${
                        id === 'parts' && hasIssue
                          ? 'text-[#8E5B17] dark:text-[#E4B675]'
                          : isActive
                          ? 'text-[#141619] dark:text-[#F2F4F6]'
                          : 'text-[#6D737C] dark:text-[#8E95A0]'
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
          className="flex h-10 w-10 items-center justify-center rounded-[11px] text-[#4E545E] transition-colors duration-150 hover:bg-[#ECEEF0] hover:text-[#141619] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/20 dark:text-[#AEB5BF] dark:hover:bg-[#22252A] dark:hover:text-[#F2F4F6] dark:focus-visible:ring-white/20"
        >
          <ArrowDownToLine className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          className="flex h-10 w-10 items-center justify-center rounded-[11px] text-[#4E545E] transition-colors duration-150 hover:bg-[#ECEEF0] hover:text-[#141619] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/20 dark:text-[#AEB5BF] dark:hover:bg-[#22252A] dark:hover:text-[#F2F4F6] dark:focus-visible:ring-white/20"
        >
          {theme === 'dark' ? (
            <Sun className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          ) : (
            <Moon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>
    </aside>
  );
}
