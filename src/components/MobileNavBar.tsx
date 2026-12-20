import React from 'react';
import { BookOpen, FileText, Layers, SlidersHorizontal } from 'lucide-react';

export type AppTab = 'source' | 'rules' | 'parts' | 'guide';

interface MobileNavBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  partsCount: number;
  hasIssue: boolean;
}

const MOBILE_TABS: Array<{
  id: AppTab;
  label: string;
  Icon: typeof FileText;
}> = [
  { id: 'source', label: 'Source', Icon: FileText },
  { id: 'rules', label: 'Rules', Icon: SlidersHorizontal },
  { id: 'parts', label: 'Parts', Icon: Layers },
  { id: 'guide', label: 'Guide', Icon: BookOpen },
];

export function MobileNavBar({
  activeTab,
  onSelectTab,
  partsCount,
  hasIssue,
}: MobileNavBarProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#DCDCDC] bg-[#F4F4F4]/92 backdrop-blur-md pb-[env(safe-area-inset-bottom)] dark:border-[#242424] dark:bg-[#141414]/92"
    >
      <div className="mx-auto grid h-[58px] max-w-lg grid-cols-4 items-center px-2">
        {MOBILE_TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          const partsLabel =
            id === 'parts' && partsCount > 0
              ? `${label}, ${partsCount} ${partsCount === 1 ? 'part' : 'parts'}${
                  hasIssue ? ', needs review' : ''
                }`
              : label;

          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={partsLabel}
              className={`relative flex h-full min-h-[48px] flex-col items-center justify-center gap-1 rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-neutral-500/40 active:scale-[0.97] ${
                isActive
                  ? 'text-[#171717] dark:text-[#F0F0F0]'
                  : 'text-[#6B6B6B] hover:text-[#1F1F1F] dark:text-[#8E8E8E] dark:hover:text-[#D4D4D4]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2px] w-9 rounded-b-full bg-[#1F1F1F] dark:bg-[#E5E5E5]"
                />
              )}
              <span className="relative flex items-center justify-center">
                <Icon
                  className={`h-[21px] w-[21px] shrink-0 ${
                    isActive ? 'stroke-[2.1]' : 'stroke-[1.65]'
                  }`}
                  aria-hidden="true"
                />
                {id === 'parts' && partsCount > 0 && (
                  <span
                    aria-hidden="true"
                    className={`absolute -top-1.5 left-4.5 text-[10px] font-semibold leading-none tabular-nums ${
                      hasIssue
                        ? 'text-[#7A4F1C] dark:text-[#D8B480]'
                        : isActive
                        ? 'text-[#1F1F1F] dark:text-[#E5E5E5]'
                        : 'text-[#666666] dark:text-[#969696]'
                    }`}
                  >
                    {partsCount > 99 ? '99+' : partsCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[11px] leading-none tracking-[0.005em] whitespace-nowrap ${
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
