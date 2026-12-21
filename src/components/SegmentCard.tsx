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
      className={`overflow-hidden rounded-[20px] lg:rounded-xl border lg:border bg-[#F9F9FA] lg:bg-[#FBFBFB] shadow-none lg:shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition-colors duration-150 [content-visibility:auto] [contain-intrinsic-size:0_260px] dark:bg-[#17191C] lg:dark:bg-[#1C1C1C] dark:shadow-none lg:dark:shadow-[0_6px_18px_rgba(0,0,0,0.38)] ${
        isCopied
          ? 'border-[#1F6B50]/25 dark:border-[#6FC4A4]/25'
          : chunk.isOverLimit
          ? 'border-[#8E5B17]/30 dark:border-[#E4B675]/30'
          : 'border-black/[0.06] lg:border-[#D8D8D8] dark:border-white/[0.065] lg:dark:border-[#2A2A2A]'
      }`}
    >
      {/* Quieter matte chrome header so content below leads focus */}
      <div className="flex items-center justify-between gap-2.5 sm:gap-4 border-b border-black/[0.045] lg:border-[#E5E5E5] bg-[#F4F5F6] lg:bg-[#F4F4F4] px-3.5 sm:px-5 py-3 dark:border-white/[0.055] lg:dark:border-[#262626] dark:bg-[#1B1D21] lg:dark:bg-[#161616]">
        <button
          type="button"
          onClick={() => onToggleCollapse(chunk.index)}
          aria-expanded={!isCollapsed}
          className="flex min-h-[44px] lg:min-h-0 min-w-0 flex-1 items-center gap-2 sm:gap-3 rounded-lg py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40"
        >
          <span className="flex h-9 w-9 lg:h-7 lg:w-7 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-200/70 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-200">
            {isCollapsed ? (
              <ChevronRight className="h-[18px] w-[18px] lg:h-4 lg:w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-[18px] w-[18px] lg:h-4 lg:w-4" aria-hidden="true" />
            )}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <span className="text-sm font-semibold text-[#1F1F1F] dark:text-[#DEDEDE] tabular-nums whitespace-nowrap">
                {chunk.splitLabel}
              </span>
              {isCopied && (
                <>
                  <span className="text-neutral-400 dark:text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#315947] dark:text-[#86B8A1] whitespace-nowrap">
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Copied
                  </span>
                </>
              )}
              {chunk.isOverLimit && (
                <>
                  <span className="text-neutral-400 dark:text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#704F21] dark:text-[#CFA974] whitespace-nowrap">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Over limit
                  </span>
                </>
              )}
              {(chunk.fenceRepairedStart || chunk.fenceRepairedEnd) && (
                <>
                  <span className="text-neutral-400 dark:text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                    Fence repaired
                  </span>
                </>
              )}
              {chunk.overlapCharCount > 0 && (
                <>
                  <span className="text-neutral-400 dark:text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300 whitespace-nowrap tabular-nums">
                    +{chunk.overlapCharCount} overlap
                  </span>
                </>
              )}
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#666666] dark:text-[#969696] tabular-nums">
              <span>
                {measuredSize.toLocaleString()} {unitLabel}
              </span>
              <span className="text-neutral-400/70 dark:text-neutral-600" aria-hidden="true">
                ·
              </span>
              <span>{chunk.wordCount.toLocaleString()} words</span>
              <span className="text-neutral-400/70 dark:text-neutral-600" aria-hidden="true">
                ·
              </span>
              <span>{chunk.lineCount.toLocaleString()} lines</span>
              <span className="text-neutral-400/70 dark:text-neutral-600 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline">{fillRatio}%</span>
            </div>
          </div>
        </button>

        {/* Restrained Tactile Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onDownload(chunk)}
            title={`Download part ${chunk.index} as .txt`}
            aria-label={`Download part ${chunk.index} as text file`}
            className="inline-flex h-10 w-10 lg:h-9 lg:w-9 items-center justify-center rounded-[12px] lg:rounded-lg bg-[#E6E8EB]/90 lg:border lg:border-[#D4D4D4] lg:bg-[#F8F8F8] text-[#3B4047] lg:text-[#4A4A4A] transition-colors duration-150 active:bg-[#D8DCE0] hover:bg-[#DCE0E4] lg:hover:bg-[#EAEAEA] hover:text-[#141619] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 dark:bg-[#24282E] lg:dark:border-[#303030] lg:dark:bg-[#202020] dark:text-[#C5CBD3] lg:dark:text-[#BDBDBD] dark:hover:bg-[#2E333B] lg:dark:hover:bg-[#2A2A2A] dark:hover:text-[#F0F2F5]"
          >
            <Download className="h-[16px] w-[16px] lg:h-4 lg:w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onCopy(chunk)}
            aria-label={`Copy part ${chunk.index} to clipboard`}
            className={`inline-flex h-10 lg:h-9 min-w-[82px] lg:min-w-[88px] items-center justify-center gap-1.5 rounded-[12px] lg:rounded-lg px-3.5 lg:px-4 text-[13px] lg:text-xs font-semibold tracking-[-0.006em] transition-all duration-150 active:scale-[0.96] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
              isRecentlyCopied
                ? 'bg-[#1F6B50] text-[#F4FAF7] shadow-[0_1px_2px_rgba(31,107,80,0.2)] dark:bg-[#285E48] dark:text-[#EEF7F3]'
                : isCopied
                ? 'bg-[#E4F0EB] text-[#1D5A44] lg:border lg:border-[#BFCFC7] dark:bg-[#172721] dark:text-[#86CBB0] lg:dark:border-[#30453B]'
                : 'bg-[#1C1E21] lg:bg-[#262626] text-[#F7F8F9] hover:bg-[#2A2D32] dark:bg-[#EAECEF] lg:dark:bg-[#D6D6D6] dark:text-[#121417] lg:dark:text-[#141414] dark:hover:bg-[#D7DBE0]'
            }`}
          >
            {isRecentlyCopied ? (
              <>
                <Check className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-[15px] w-[15px] lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Subtle Capacity Line */}
      <div className="h-[2px] w-full bg-black/[0.045] lg:bg-[#E3E3E3] dark:bg-white/[0.055] lg:dark:bg-[#262626]">
        <div
          className={`h-full transition-all duration-150 ${
            chunk.isOverLimit
              ? 'bg-[#B07A2E] dark:bg-[#D4A45E]'
              : isCopied
              ? 'bg-[#2C785B] dark:bg-[#6FC4A4]'
              : 'bg-[#4D535B] dark:bg-[#8E95A0]'
          }`}
          style={{ width: `${fillRatio}%` }}
        />
      </div>

      {/* Primary Content Area (focused, comfortable contrast) */}
      {isCollapsed ? (
        <div
          dir="auto"
          className={`px-4 sm:px-5 py-3.5 text-[12.5px] lg:text-xs text-[#6B6B6B] dark:text-[#929292] truncate ${
            readingFont === 'mono' ? 'font-mono' : 'font-sans'
          }`}
        >
          {collapsedSnippet || '(whitespace only)'}
        </div>
      ) : (
        <div>
          <pre
            dir="auto"
            className={`max-h-[360px] lg:max-h-[340px] overflow-y-auto whitespace-pre-wrap break-words px-4 sm:px-5 py-4.5 sm:py-5 lg:py-4 text-[14px] sm:text-[14.5px] lg:text-[14px] leading-[1.72] text-[#1A1A1A] dark:text-[#E2E2E2] selection:bg-neutral-300/60 dark:selection:bg-neutral-700 ${
              readingFont === 'mono' ? 'font-mono' : 'font-sans'
            }`}
          >
            {chunk.formattedContent}
          </pre>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[#E6E6E6] bg-[#F4F4F4] px-4 sm:px-5 py-2.5 lg:py-2 text-xs text-[#666666] dark:border-[#262626] dark:bg-[#151515] dark:text-[#8F8F8F]">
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
