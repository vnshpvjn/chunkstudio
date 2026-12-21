import React from 'react';
import { FileText, History, Layers, SlidersHorizontal } from 'lucide-react';

export type AppTab = 'source' | 'rules' | 'parts' | 'history' | 'guide';

interface MobileNavBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  partsCount: number;
  historyCount: number;
  hasIssue: boolean;
}

const MOBILE_TABS: Array<{
  id: Exclude<AppTab, 'guide'>;
  label: string;
  Icon: typeof FileText;
}> = [
  { id: 'source', label: 'Split', Icon: FileText },
  { id: 'rules', label: 'Rules', Icon: SlidersHorizontal },
  { id: 'parts', label: 'Parts', Icon: Layers },
  { id: 'history', label: 'History', Icon: History },
];

export function MobileNavBar({
  activeTab,
  onSelectTab,
  partsCount,
  historyCount,
  hasIssue,
}: MobileNavBarProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-black/[0.06] bg-[#F0F1F2]/88 backdrop-blur-xl pb-[env(safe-area-inset-bottom)] dark:border-white/[0.07] dark:bg-[#0E0F11]/88"
    >
      <div className="mx-auto grid h-[60px] max-w-lg grid-cols-4 items-center px-2.5">
        {MOBILE_TABS.map(({ id, label, Icon }) => {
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
              className={`relative flex h-full min-h-[50px] flex-col items-center justify-center gap-1 rounded-2xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1C1E21]/25 active:scale-[0.96] dark:focus-visible:ring-white/25 ${
                isActive
                  ? 'text-[#141619] dark:text-[#F2F4F6]'
                  : 'text-[#6A7078] hover:text-[#2C3035] dark:text-[#7E858F] dark:hover:text-[#D2D6DC]'
              }`}
            >
              <span
                className={`relative flex h-7 w-12 items-center justify-center rounded-full transition-all duration-150 ${
                  isActive
                    ? 'bg-[#1C1E21]/[0.085] dark:bg-[#EAECEF]/[0.12]'
                    : 'bg-transparent'
                }`}
              >
                <Icon
                  className={`h-[19px] w-[19px] shrink-0 transition-all duration-150 ${
                    isActive ? 'stroke-[2.15]' : 'stroke-[1.65]'
                  }`}
                  aria-hidden="true"
                />
                {badgeCount > 0 && (
                  <span
                    aria-hidden="true"
                    className={`absolute -top-0.5 right-0.5 text-[9.5px] font-semibold leading-none tabular-nums ${
                      id === 'parts' && hasIssue
                        ? 'text-[#8E5B17] dark:text-[#E4B675]'
                        : isActive
                        ? 'text-[#141619] dark:text-[#F2F4F6]'
                        : 'text-[#6A7078] dark:text-[#868D97]'
                    }`}
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[11px] leading-none tracking-[0.008em] whitespace-nowrap ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
