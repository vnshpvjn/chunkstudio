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
      className={`overflow-hidden rounded-xl border bg-[#FBFBFB] shadow-none lg:shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition-colors duration-150 [content-visibility:auto] [contain-intrinsic-size:0_260px] dark:bg-[#1C1C1C] dark:shadow-none lg:dark:shadow-[0_6px_18px_rgba(0,0,0,0.38)] ${
        isCopied
          ? 'border-[#B9C9C1] dark:border-[#2E4239]'
          : chunk.isOverLimit
          ? 'border-[#D8C6AB] dark:border-[#493A27]'
          : 'border-[#D8D8D8] dark:border-[#2A2A2A]'
      }`}
    >
      {/* Quieter matte chrome header so content below leads focus */}
      <div className="flex items-center justify-between gap-2.5 sm:gap-4 border-b border-[#E5E5E5] bg-[#F4F4F4] px-3.5 sm:px-5 py-3 dark:border-[#262626] dark:bg-[#161616]">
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
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onDownload(chunk)}
            title={`Download part ${chunk.index} as .txt`}
            aria-label={`Download part ${chunk.index} as text file`}
            className="inline-flex h-10 w-10 lg:h-9 lg:w-9 items-center justify-center rounded-lg border border-[#D4D4D4] bg-[#F8F8F8] text-[#4A4A4A] transition-colors duration-150 hover:bg-[#EAEAEA] hover:text-[#1A1A1A] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 dark:border-[#303030] dark:bg-[#202020] dark:text-[#BDBDBD] dark:hover:bg-[#2A2A2A] dark:hover:text-[#E5E5E5]"
          >
            <Download className="h-[17px] w-[17px] lg:h-4 lg:w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onCopy(chunk)}
            aria-label={`Copy part ${chunk.index} to clipboard`}
            className={`inline-flex h-10 lg:h-9 min-w-[82px] lg:min-w-[88px] items-center justify-center gap-1.5 rounded-lg px-3.5 lg:px-4 text-[13px] lg:text-xs font-semibold transition-colors duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
              isRecentlyCopied
                ? 'bg-[#355A4A] text-[#F1F5F3] hover:bg-[#2C4C3E] dark:bg-[#35594A] dark:text-[#EDF3F0]'
                : isCopied
                ? 'border border-[#BFCFC7] bg-[#ECF1EE] text-[#284739] hover:bg-[#E2EAE5] dark:border-[#30453B] dark:bg-[#17201C] dark:text-[#9FC2B2] dark:hover:bg-[#1D2823]'
                : 'bg-[#262626] text-[#F5F5F5] hover:bg-[#383838] dark:bg-[#D6D6D6] dark:text-[#141414] dark:hover:bg-[#E5E5E5]'
            }`}
          >
            {isRecentlyCopied ? (
              <>
                <Check className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Subtle Capacity Line */}
      <div className="h-[2px] w-full bg-[#E3E3E3] dark:bg-[#262626]">
        <div
          className={`h-full transition-all duration-150 ${
            chunk.isOverLimit
              ? 'bg-[#A67F47] dark:bg-[#BA935B]'
              : isCopied
              ? 'bg-[#467360] dark:bg-[#6A9E86]'
              : 'bg-[#525252] dark:bg-[#8A8A8A]'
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
