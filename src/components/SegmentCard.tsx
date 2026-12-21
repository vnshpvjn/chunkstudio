import React from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
} from 'lucide-react';
import type { LimitUnit, SplitBoundaryReason, SplitChunk } from '../utils/losslessSplitter';

interface SegmentCardProps {
  chunk: SplitChunk;
  unit: LimitUnit;
  maxLimit: number;
  isCopied: boolean;
  isRecentlyCopied: boolean;
  isCollapsed: boolean;
  readingFont: 'mono' | 'sans';
  onCopy: (chunk: SplitChunk) => void;
  onDownload: (chunk: SplitChunk) => void;
  onToggleCollapse: (index: number) => void;
  cardRef?: (el: HTMLElement | null) => void;
}

const REASON_LABELS: Record<SplitBoundaryReason, string> = {
  fence: 'Before code block',
  heading: 'Before heading',
  divider: 'After divider',
  paragraph: 'Paragraph break',
  sentence: 'Sentence end',
  record: 'Between records',
  cue: 'Between cues',
  block: 'Block end',
  line: 'Line break',
  lines: 'Line count',
  equal: 'Balanced split',
  word: 'Word boundary',
  hard: 'Hard cut',
  delimiter: 'Custom marker',
  end: 'Final part',
};

export const SegmentCard = React.memo(function SegmentCard({
  chunk,
  unit,
  maxLimit,
  isCopied,
  isRecentlyCopied,
  isCollapsed,
  readingFont,
  onCopy,
  onDownload,
  onToggleCollapse,
  cardRef,
}: SegmentCardProps) {
  const measuredSize = unit === 'bytes' ? chunk.formattedByteCount : chunk.formattedCharCount;
  const unitLabel = unit === 'bytes' ? 'bytes' : 'chars';
  const fillRatio = Math.min(100, Math.round((measuredSize / Math.max(1, maxLimit)) * 100));

  const collapsedSnippet = React.useMemo(() => {
    if (!isCollapsed) return '';
    const snippet = chunk.formattedContent.slice(0, 180).replace(/\s+/g, ' ').trim();
    return chunk.formattedContent.length > 180 ? `${snippet}…` : snippet;
  }, [chunk.formattedContent, isCollapsed]);

  return (
    <article
      ref={cardRef}
      className={`overflow-hidden rounded-[20px] bg-[#FAFAFA] ring-1 transition-colors duration-150 [content-visibility:auto] [contain-intrinsic-size:0_260px] dark:bg-[#17191C] ${
        isCopied
          ? 'ring-[#1F6B50]/28 dark:ring-[#6FC4A4]/28'
          : chunk.isOverLimit
          ? 'ring-[#8E5B17]/32 dark:ring-[#E4B675]/32'
          : 'ring-black/[0.055] dark:ring-white/[0.07]'
      }`}
    >
      {/* Unified quiet header row — stacked cleanly on mobile to prevent button overlap */}
      <div className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
        <button
          type="button"
          onClick={() => onToggleCollapse(chunk.index)}
          aria-expanded={!isCollapsed}
          className="flex min-h-[40px] w-full min-w-0 items-center gap-2 overflow-hidden rounded-[10px] py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/20 sm:w-auto sm:flex-1 sm:gap-2.5 lg:min-h-[38px] dark:focus-visible:ring-white/20"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[#6D737C] transition-colors hover:bg-black/[0.045] hover:text-[#141619] lg:h-7 lg:w-7 dark:text-[#8E95A0] dark:hover:bg-white/[0.06] dark:hover:text-[#F2F4F6]">
            {isCollapsed ? (
              <ChevronRight className="h-[17px] w-[17px] lg:h-4 lg:w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-[17px] w-[17px] lg:h-4 lg:w-4" aria-hidden="true" />
            )}
          </span>

          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="max-w-full truncate text-[14px] font-semibold tracking-[-0.01em] text-[#141619] tabular-nums dark:text-[#F2F4F6]">
                {chunk.splitLabel}
              </span>
              {isCopied && (
                <>
                  <span className="text-black/20 dark:text-white/20" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12px] font-medium text-[#1F6B50] dark:text-[#6FC4A4]">
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Copied
                  </span>
                </>
              )}
              {chunk.isOverLimit && (
                <>
                  <span className="text-black/20 dark:text-white/20" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12px] font-medium text-[#8E5B17] dark:text-[#E4B675]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Over limit
                  </span>
                </>
              )}
              {(chunk.fenceRepairedStart || chunk.fenceRepairedEnd) && (
                <>
                  <span className="text-black/20 dark:text-white/20" aria-hidden="true">
                    ·
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[12px] font-medium text-[#525862] dark:text-[#A4ACB7]">
                    Fence repaired
                  </span>
                </>
              )}
              {chunk.overlapCharCount > 0 && (
                <>
                  <span className="text-black/20 dark:text-white/20" aria-hidden="true">
                    ·
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[12px] font-medium text-[#525862] tabular-nums dark:text-[#A4ACB7]">
                    +{chunk.overlapCharCount} overlap
                  </span>
                </>
              )}
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#666C75] tabular-nums dark:text-[#8E95A0]">
              <span className="whitespace-nowrap">
                {measuredSize.toLocaleString()} {unitLabel}
              </span>
              <span className="opacity-45" aria-hidden="true">
                ·
              </span>
              <span className="whitespace-nowrap">{chunk.wordCount.toLocaleString()} words</span>
              <span className="opacity-45" aria-hidden="true">
                ·
              </span>
              <span className="whitespace-nowrap">{chunk.lineCount.toLocaleString()} lines</span>
              <span className="hidden opacity-45 sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="hidden whitespace-nowrap sm:inline">{fillRatio}%</span>
            </div>
          </div>
        </button>

        {/* Tonal borderless action buttons — dedicated right-aligned row on mobile */}
        <div className="flex w-full shrink-0 items-center justify-between gap-2 pl-10 sm:w-auto sm:justify-end sm:pl-0">
          <span className="text-[11.5px] font-medium text-[#767C85] tabular-nums sm:hidden dark:text-[#868D97]">
            {fillRatio}% of limit
          </span>

          <div className="flex shrink-0 items-center gap-2 sm:gap-1.5">
            <button
              type="button"
              onClick={() => onDownload(chunk)}
              title={`Download part ${chunk.index} as .txt`}
              aria-label={`Download part ${chunk.index} as text file`}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#F0F1F3] text-[#454B53] transition-colors duration-150 hover:bg-[#E4E7EB] hover:text-[#141619] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/20 lg:h-9 lg:w-9 dark:bg-[#22252A] dark:text-[#C5CBD3] dark:hover:bg-[#2C3037] dark:hover:text-[#F2F4F6] dark:focus-visible:ring-white/20"
            >
              <Download className="h-[16px] w-[16px] lg:h-[15px] lg:w-[15px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onCopy(chunk)}
              aria-label={`Copy part ${chunk.index} to clipboard`}
              className={`inline-flex h-10 min-w-[88px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[11px] px-3.5 text-[13px] font-semibold tracking-[-0.006em] transition-all duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/20 lg:h-9 lg:min-w-[84px] lg:text-[12.5px] dark:focus-visible:ring-white/20 ${
                isRecentlyCopied
                  ? 'bg-[#1F6B50] text-[#F4FAF7] dark:bg-[#285E48] dark:text-[#EEF7F3]'
                  : isCopied
                  ? 'bg-[#E5F1EC] text-[#1D5A44] hover:bg-[#D9EAE3] dark:bg-[#172822] dark:text-[#86CBB0] dark:hover:bg-[#1D322A]'
                  : 'bg-[#181A1D] text-[#F8F9FA] hover:bg-[#282B31] dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#D8DCE1]'
              }`}
            >
              {isRecentlyCopied ? (
                <>
                  <Check className="h-4 w-4 shrink-0 lg:h-3.5 lg:w-3.5" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-[15px] w-[15px] shrink-0 lg:h-3.5 lg:w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Hairline capacity meter */}
      <div className="h-[2px] w-full bg-black/[0.045] dark:bg-white/[0.055]">
        <div
          className={`h-full transition-all duration-150 ${
            chunk.isOverLimit
              ? 'bg-[#B07A2E] dark:bg-[#D4A45E]'
              : isCopied
              ? 'bg-[#2C785B] dark:bg-[#6FC4A4]'
              : 'bg-[#3D434B] dark:bg-[#8E95A0]'
          }`}
          style={{ width: `${fillRatio}%` }}
        />
      </div>

      {/* Body */}
      {isCollapsed ? (
        <div
          dir="auto"
          className={`px-4 sm:px-5 py-3 text-[12.5px] lg:text-[12px] text-[#666C75] dark:text-[#8E95A0] truncate ${
            readingFont === 'mono' ? 'font-mono' : 'font-sans'
          }`}
        >
          {collapsedSnippet || '(whitespace only)'}
        </div>
      ) : (
        <div>
          <pre
            dir="auto"
            className={`max-h-[360px] lg:max-h-[340px] overflow-y-auto whitespace-pre-wrap break-words px-4 sm:px-5 py-4 text-[14px] leading-[1.7] text-[#17191C] dark:text-[#E5E8EC] selection:bg-black/10 dark:selection:bg-white/15 ${
              readingFont === 'mono' ? 'font-mono' : 'font-sans'
            }`}
          >
            {chunk.formattedContent}
          </pre>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-black/[0.045] px-4 sm:px-5 py-2.5 text-[11.5px] text-[#666C75] dark:border-white/[0.05] dark:text-[#8E95A0]">
            <span>{REASON_LABELS[chunk.splitReason]}</span>
            <span className="tabular-nums">
              Raw: {chunk.rawCharCount.toLocaleString()} chars ·{' '}
              {chunk.rawByteCount.toLocaleString()} bytes
            </span>
          </div>
        </div>
      )}
    </article>
  );
});
