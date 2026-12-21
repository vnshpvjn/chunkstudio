import React, { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CopyCheck,
  Download,
  FilePlus2,
  FileText,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { APP_VERSION } from '../data/appConfig';
import type { SplitModeOption } from '../data/presetsAndSamples';
import type { LimitUnit, SplitChunk } from '../utils/losslessSplitter';
import { SegmentCard } from './SegmentCard';
import type { AppTab } from './MobileNavBar';

/**
 * Unified Swiss-minimalist tonal tokens (matches RulesPanel, SegmentCard, HistoryView):
 * - Layer 0 (canvas):    #F0F1F2 / #0E0F11
 * - Layer 1 (card):      #FAFAFA / #17191C  with hairline ring black/[0.055] | white/[0.07]
 * - Layer 2 (tonal):     #ECEEF0 / #22252A  (borderless tonal fill for controls & wells)
 * - Layer 3 (primary):   #181A1D / #EAECEF  (matte obsidian / soft alabaster focal CTA)
 */
const SURFACE_CARD =
  'rounded-[20px] bg-[#FAFAFA] ring-1 ring-black/[0.055] dark:bg-[#17191C] dark:ring-white/[0.07]';

const BTN_PRIMARY =
  'inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#181A1D] px-5 text-[14.5px] font-semibold tracking-[-0.01em] text-[#F8F9FA] shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition-all duration-150 hover:bg-[#272A30] active:scale-[0.985] active:bg-[#272A30] dark:bg-[#EAECEF] dark:text-[#121417] dark:shadow-[0_1px_2px_rgba(0,0,0,0.35)] dark:hover:bg-[#DADEE3] dark:active:bg-[#DADEE3]';

const BTN_BLENDED =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#ECEEF0] px-3 text-[13.5px] font-medium tracking-[-0.005em] text-[#24282E] transition-colors duration-150 hover:bg-[#E2E5E9] active:bg-[#DCE0E5] whitespace-nowrap dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36] dark:active:bg-[#31363E]';

const BTN_BLENDED_DESTRUCTIVE =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#F5EBEB] px-3 text-[13.5px] font-medium tracking-[-0.005em] text-[#8A2E2E] transition-colors duration-150 hover:bg-[#EEDEDE] active:bg-[#E6D1D1] whitespace-nowrap dark:bg-[#2B1A1A] dark:text-[#E69A9A] dark:hover:bg-[#362020] dark:active:bg-[#3D2525]';

const BTN_GHOST =
  'inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-medium text-[#5F656D] transition-colors duration-150 hover:bg-black/[0.045] active:bg-black/[0.06] whitespace-nowrap dark:text-[#9299A3] dark:hover:bg-white/[0.06] dark:active:bg-white/[0.08]';

const SEGMENT_TRACK = 'rounded-[10px] bg-[#ECEEF0] p-[3px] dark:bg-[#22252A]';

const SEGMENT_ACTIVE =
  'bg-[#FFFFFF] text-[#141619] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#353A42] dark:text-[#F3F5F7] dark:shadow-none';

const SEGMENT_IDLE =
  'text-[#626870] hover:text-[#181A1D] dark:text-[#8E95A0] dark:hover:text-[#E5E8EC]';

/* -------------------------------------------------------------------------- */
/*                               1. Split View                                */
/* -------------------------------------------------------------------------- */

interface MobileSourceViewProps {
  sourceText: string;
  sourceFileName: string;
  readingFont: 'mono' | 'sans';
  uploadError: string | null;
  isCalculating: boolean;
  liveInputStats: { chars: number; bytes: number; words: number; lines: number };
  activeModeMeta: SplitModeOption;
  maxLimit: number;
  unit: LimitUnit;
  totalChunks: number;
  isLossless: boolean;
  overLimitCount: number;
  onChangeText: (value: string) => void;
  onChangeFileName: (value: string) => void;
  onChangeFont: (font: 'mono' | 'sans') => void;
  onUploadClick: () => void;
  onLoadSample: () => void;
  onLoadSheetSample?: () => void;
  onNewBlank: () => void;
  onClear: () => void;
  onGoToRules: () => void;
  onGoToParts: () => void;
  toolbarSlot?: React.ReactNode;
}

export function MobileSourceView({
  sourceText,
  sourceFileName,
  readingFont,
  uploadError,
  isCalculating,
  liveInputStats,
  activeModeMeta,
  maxLimit,
  unit,
  totalChunks,
  isLossless,
  overLimitCount,
  onChangeText,
  onChangeFileName,
  onChangeFont,
  onUploadClick,
  onLoadSample,
  onNewBlank,
  onClear,
  onGoToRules,
  onGoToParts,
  toolbarSlot,
}: MobileSourceViewProps) {
  const hasText = sourceText.length > 0;
  const hasTrimmedText = sourceText.trim().length > 0;

  return (
    <div className="space-y-3.5">
      {/* Subtle tonal active-rule switcher */}
      <button
        type="button"
        onClick={onGoToRules}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[14px] bg-[#FAFAFA] px-3.5 py-2 text-left ring-1 ring-black/[0.055] transition-colors duration-150 hover:bg-[#F4F5F6] active:bg-[#ECEEF0] dark:bg-[#17191C] dark:ring-white/[0.07] dark:hover:bg-[#1D2024] dark:active:bg-[#22252A]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <SlidersHorizontal
            className="h-[15px] w-[15px] shrink-0 text-[#5F656D] dark:text-[#8E95A0]"
            aria-hidden="true"
          />
          <span className="truncate text-[13.5px] font-medium tracking-[-0.006em] text-[#141619] tabular-nums dark:text-[#ECEFF2]">
            {activeModeMeta.label}
            <span className="mx-1.5 text-[#90969E] dark:text-[#5C626C]" aria-hidden="true">
              ·
            </span>
            {maxLimit.toLocaleString()} {unit === 'bytes' ? 'bytes' : 'chars'}
          </span>
        </div>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[12.5px] font-medium text-[#5F656D] dark:text-[#8E95A0]">
          <span>Rules</span>
          <ChevronRight className="h-[15px] w-[15px]" aria-hidden="true" />
        </span>
      </button>

      {/* Primary Document Surface */}
      <section aria-label="Source text editor" className={`overflow-hidden ${SURFACE_CARD}`}>
        {toolbarSlot && (
          <div className="border-b border-black/[0.055] px-3.5 py-2.5 dark:border-white/[0.06]">
            {toolbarSlot}
          </div>
        )}
        <textarea
          id="source-textarea"
          dir="auto"
          value={sourceText}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder="Paste text, notes, code, CSV, or Excel table…"
          spellCheck={false}
          className={`block w-full resize-none bg-transparent px-4 pt-4 pb-3 text-[16px] leading-[1.68] tracking-[-0.004em] text-[#141619] placeholder:text-[#8D939C] focus:outline-none dark:text-[#F0F2F5] dark:placeholder:text-[#5C636D] ${
            hasTrimmedText
              ? 'h-[calc(100svh-25.5rem)] min-h-[190px] max-h-[360px]'
              : 'h-[calc(100svh-22.5rem)] min-h-[215px] max-h-[400px]'
          } ${readingFont === 'mono' ? 'font-mono' : 'font-sans'}`}
        />

        {uploadError && (
          <div className="mx-3.5 mb-3 flex items-center gap-2 rounded-[12px] bg-[#F5ECDF] px-3.5 py-2.5 text-[13px] font-medium text-[#805216] dark:bg-[#281E12] dark:text-[#E4B675]">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* Quiet Integrated File Name + Font Switch */}
        <div className="flex items-center justify-between gap-2.5 border-t border-black/[0.055] px-3.5 py-2 dark:border-white/[0.06]">
          <input
            id="source-file-name-input"
            type="text"
            value={sourceFileName}
            onChange={(e) => onChangeFileName(e.target.value)}
            placeholder="Optional file name…"
            aria-label="File name"
            spellCheck={false}
            className="h-9 min-w-0 flex-1 bg-transparent px-0.5 font-mono text-[16px] text-[#181A1D] placeholder:font-sans placeholder:text-[13.5px] placeholder:text-[#8D939C] focus:outline-none dark:text-[#E8EBEF] dark:placeholder:text-[#5E6570]"
          />

          <div
            role="group"
            aria-label="Text reading font"
            className={`inline-flex shrink-0 ${SEGMENT_TRACK}`}
          >
            {(['mono', 'sans'] as const).map((fontOpt) => (
              <button
                key={fontOpt}
                type="button"
                onClick={() => onChangeFont(fontOpt)}
                aria-pressed={readingFont === fontOpt}
                className={`min-h-[30px] rounded-[8px] px-2.5 text-[12px] font-medium capitalize transition-all duration-150 ${
                  readingFont === fontOpt ? SEGMENT_ACTIVE : SEGMENT_IDLE
                }`}
              >
                {fontOpt}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Harmonized Blended Action Row */}
      <div className={`grid gap-2 ${hasText ? 'grid-cols-4' : 'grid-cols-2'}`}>
        <button type="button" onClick={onUploadClick} className={BTN_BLENDED}>
          <Upload className="h-[15px] w-[15px] shrink-0 opacity-75" aria-hidden="true" />
          <span>Upload</span>
        </button>

        <button type="button" onClick={onLoadSample} className={BTN_BLENDED}>
          <FileText className="h-[15px] w-[15px] shrink-0 opacity-75" aria-hidden="true" />
          <span>Sample</span>
        </button>

        {hasText && (
          <>
            <button type="button" onClick={onNewBlank} className={BTN_BLENDED}>
              <FilePlus2 className="h-[15px] w-[15px] shrink-0 opacity-75" aria-hidden="true" />
              <span>New</span>
            </button>

            <button type="button" onClick={onClear} className={BTN_BLENDED_DESTRUCTIVE}>
              <Trash2 className="h-[15px] w-[15px] shrink-0 opacity-85" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </>
        )}
      </div>

      {/* Quiet Stats Metadata */}
      <div className="flex items-center justify-between px-1.5 text-[12px] font-medium text-[#6B717A] tabular-nums dark:text-[#868D97]">
        <span>
          {liveInputStats.chars.toLocaleString()} chars · {liveInputStats.bytes.toLocaleString()}{' '}
          bytes · {liveInputStats.words.toLocaleString()} words
        </span>
        {isCalculating && (
          <span className="text-[#181A1D] dark:text-[#EAECEF]">Updating…</span>
        )}
      </div>

      {/* Focused Single Outcome Card (only when ready) */}
      {totalChunks > 0 && (
        <div className={`${SURFACE_CARD} space-y-3 p-4`}>
          <div className="flex items-center justify-between gap-3 px-0.5">
            <div className="flex min-w-0 items-center gap-2">
              {isLossless ? (
                <CheckCircle2
                  className="h-[18px] w-[18px] shrink-0 text-[#1F6B50] dark:text-[#6FC4A4]"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="h-[18px] w-[18px] shrink-0 text-[#943131] dark:text-[#E59595]"
                  aria-hidden="true"
                />
              )}
              <span className="text-[15px] font-semibold tracking-[-0.012em] text-[#141619] tabular-nums dark:text-[#F2F4F6]">
                {totalChunks} {totalChunks === 1 ? 'part' : 'parts'} ready
              </span>
            </div>
            <span
              className={`whitespace-nowrap text-[12.5px] font-medium ${
                !isLossless
                  ? 'text-[#943131] dark:text-[#E59595]'
                  : overLimitCount > 0
                  ? 'text-[#8E5B17] dark:text-[#E4B675]'
                  : 'text-[#1F6B50] dark:text-[#6FC4A4]'
              }`}
            >
              {!isLossless
                ? 'Check failed'
                : overLimitCount > 0
                ? `${overLimitCount} over limit`
                : 'Lossless'}
            </span>
          </div>

          <button type="button" onClick={onGoToParts} className={BTN_PRIMARY}>
            <span>Review parts</span>
            <ArrowRight className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               2. Parts View                                */
/* -------------------------------------------------------------------------- */

interface MobilePartsViewProps {
  chunks: SplitChunk[];
  visibleChunks: SplitChunk[];
  totalChunks: number;
  visibleCount: number;
  copiedIndices: Set<number>;
  copiedCount: number;
  recentlyCopiedIndex: number | null;
  collapsedIndices: Set<number>;
  allCollapsed: boolean;
  allCopied: boolean;
  nextUncopiedPart: number | null;
  unit: LimitUnit;
  maxLimit: number;
  readingFont: 'mono' | 'sans';
  isLossless: boolean;
  overLimitCount: number;
  hardSplitCount: number;
  onCopyChunk: (chunk: SplitChunk) => void;
  onDownloadChunk: (chunk: SplitChunk) => void;
  onToggleCollapse: (index: number) => void;
  onToggleCollapseAll: () => void;
  onDownloadAll: () => void;
  onResetCopied: () => void;
  onCopyNext: () => void;
  onShowMore: () => void;
  onGoToSource: () => void;
  onLoadSample: () => void;
  onUploadClick: () => void;
  setCardRef: (index: number) => (el: HTMLElement | null) => void;
}

export function MobilePartsView({
  visibleChunks,
  totalChunks,
  visibleCount,
  copiedIndices,
  copiedCount,
  recentlyCopiedIndex,
  collapsedIndices,
  allCollapsed,
  allCopied,
  nextUncopiedPart,
  unit,
  maxLimit,
  readingFont,
  isLossless,
  overLimitCount,
  hardSplitCount,
  onCopyChunk,
  onDownloadChunk,
  onToggleCollapse,
  onToggleCollapseAll,
  onDownloadAll,
  onResetCopied,
  onCopyNext,
  onShowMore,
  onGoToSource,
  onLoadSample,
  onUploadClick,
  setCardRef,
}: MobilePartsViewProps) {
  if (totalChunks === 0) {
    return (
      <div
        className={`flex min-h-[340px] flex-col items-center justify-center px-6 py-12 text-center ${SURFACE_CARD}`}
      >
        <FileText className="mb-3.5 h-9 w-9 text-[#BFC5CC] dark:text-[#40464F]" aria-hidden="true" />
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6]">
          Nothing split yet
        </h2>
        <p className="mt-1.5 max-w-[260px] text-[14px] leading-relaxed text-[#666C75] dark:text-[#8E95A0]">
          Paste your text or upload a file in Split to generate ready-to-copy parts.
        </p>
        <div className="mt-6 flex w-full max-w-[270px] flex-col gap-2.5">
          <button type="button" onClick={onGoToSource} className={BTN_PRIMARY}>
            <span>Go to Split</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onUploadClick} className={BTN_BLENDED}>
              <Upload className="h-[15px] w-[15px] shrink-0 opacity-75" aria-hidden="true" />
              <span>Upload</span>
            </button>
            <button type="button" onClick={onLoadSample} className={BTN_BLENDED}>
              <FileText className="h-[15px] w-[15px] shrink-0 opacity-75" aria-hidden="true" />
              <span>Sample</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const progressPct = Math.round((copiedCount / Math.max(1, totalChunks)) * 100);

  return (
    <div className="space-y-4">
      {/* Calm Summary & Copy Focal Card */}
      <section className={`${SURFACE_CARD} space-y-3.5 p-4`}>
        <div className="flex items-start justify-between gap-3 px-0.5">
          <div>
            <div className="flex items-center gap-2">
              {isLossless ? (
                <CheckCircle2
                  className="h-[18px] w-[18px] shrink-0 text-[#1F6B50] dark:text-[#6FC4A4]"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="h-[18px] w-[18px] shrink-0 text-[#943131] dark:text-[#E59595]"
                  aria-hidden="true"
                />
              )}
              <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6]">
                {isLossless ? 'Lossless verified' : 'Check failed'}
              </h2>
            </div>
            <p className="mt-0.5 pl-[26px] text-[12.5px] text-[#666C75] tabular-nums dark:text-[#8E95A0]">
              {copiedCount} of {totalChunks} copied · Max {maxLimit.toLocaleString()} {unit}
              {overLimitCount > 0
                ? ` · ${overLimitCount} over`
                : hardSplitCount > 0
                ? ` · ${hardSplitCount} hard cut${hardSplitCount === 1 ? '' : 's'}`
                : ''}
            </p>
          </div>
          <span className="text-[13px] font-semibold text-[#181A1D] tabular-nums dark:text-[#EAECEF]">
            {progressPct}%
          </span>
        </div>

        {/* Hairline Progress Track */}
        <div className="h-[4px] w-full overflow-hidden rounded-full bg-[#ECEEF0] dark:bg-[#23262C]">
          <div
            className={`h-full rounded-full transition-all duration-200 ${
              allCopied ? 'bg-[#1F6B50] dark:bg-[#6FC4A4]' : 'bg-[#181A1D] dark:bg-[#EAECEF]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Single High-Intent Primary Action */}
        <button
          type="button"
          onClick={onCopyNext}
          className={`flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] px-5 text-[14.5px] font-semibold tracking-[-0.01em] transition-all duration-150 active:scale-[0.985] ${
            allCopied
              ? 'bg-[#1F6B50] text-[#F4FAF7] shadow-[0_1px_2px_rgba(31,107,80,0.2)] dark:bg-[#285E48] dark:text-[#EEF7F3]'
              : 'bg-[#181A1D] text-[#F8F9FA] shadow-[0_1px_2px_rgba(0,0,0,0.08)] hover:bg-[#272A30] dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#DADEE3]'
          }`}
        >
          {allCopied ? (
            <>
              <Check className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>All copied — Reset</span>
            </>
          ) : (
            <>
              <CopyCheck className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>Copy next (Part {nextUncopiedPart})</span>
            </>
          )}
        </button>

        {/* Quiet Ghost Utility Actions */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button type="button" onClick={onToggleCollapseAll} className={BTN_GHOST}>
            {allCollapsed ? (
              <>
                <ChevronsUpDown className="h-[15px] w-[15px] shrink-0 opacity-80" aria-hidden="true" />
                <span>Expand all</span>
              </>
            ) : (
              <>
                <ChevronsDownUp className="h-[15px] w-[15px] shrink-0 opacity-80" aria-hidden="true" />
                <span>Collapse all</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1">
            {copiedCount > 0 && !allCopied && (
              <button type="button" onClick={onResetCopied} className={BTN_GHOST}>
                <RotateCcw className="h-[14px] w-[14px] shrink-0 opacity-80" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
            <button type="button" onClick={onDownloadAll} className={BTN_GHOST}>
              <Download className="h-[15px] w-[15px] shrink-0 opacity-80" aria-hidden="true" />
              <span>Save all</span>
            </button>
          </div>
        </div>
      </section>

      {/* Segment Cards */}
      <div className="space-y-3">
        {visibleChunks.map((chunk) => (
          <SegmentCard
            key={chunk.index}
            chunk={chunk}
            unit={unit}
            maxLimit={maxLimit}
            isCopied={copiedIndices.has(chunk.index)}
            isRecentlyCopied={recentlyCopiedIndex === chunk.index}
            isCollapsed={collapsedIndices.has(chunk.index)}
            readingFont={readingFont}
            onCopy={onCopyChunk}
            onDownload={onDownloadChunk}
            onToggleCollapse={onToggleCollapse}
            cardRef={setCardRef(chunk.index)}
          />
        ))}
      </div>

      {visibleCount < totalChunks && (
        <button
          type="button"
          onClick={onShowMore}
          className={`${BTN_BLENDED} h-12 w-full rounded-[14px] text-[14px] font-semibold`}
        >
          Show more ({totalChunks - visibleCount} left)
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              3. Options Sheet                              */
/* -------------------------------------------------------------------------- */

interface MobileMenuSheetProps {
  open: boolean;
  theme: 'light' | 'dark';
  hasSourceText: boolean;
  onClose: () => void;
  onOpenTab: (tab: AppTab) => void;
  onToggleTheme: () => void;
  onOpenUpdates: () => void;
  onStartNew: () => void;
}

export function MobileMenuSheet({
  open,
  theme,
  hasSourceText,
  onClose,
  onOpenTab,
  onToggleTheme,
  onOpenUpdates,
  onStartNew,
}: MobileMenuSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[3px] dark:bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="App options"
    >
      <div
        className="w-full max-w-lg rounded-t-[28px] bg-[#F0F1F2] px-4 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgba(0,0,0,0.14)] dark:bg-[#0E0F11] dark:shadow-[0_-12px_36px_rgba(0,0,0,0.55)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mb-3 h-1 w-9 rounded-full bg-black/[0.15] dark:bg-white/[0.18]"
          aria-hidden="true"
        />

        <div className="mb-3 flex items-center justify-between px-1">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6]">
              Options
            </h2>
            <p className="text-[12px] text-[#6B717A] tabular-nums dark:text-[#868D97]">
              ChunkMe · v{APP_VERSION}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close options"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#ECEEF0] text-[#454B52] transition-colors active:bg-[#DFE2E7] dark:bg-[#22252A] dark:text-[#C5CBD3] dark:active:bg-[#2B2F36]"
          >
            <X className="h-[16px] w-[16px]" aria-hidden="true" />
          </button>
        </div>

        <div
          className={`overflow-hidden ${SURFACE_CARD} divide-y divide-black/[0.055] dark:divide-white/[0.06]`}
        >
          {/* Appearance — tactile segmented Light / Dark switcher */}
          <div className="flex min-h-[58px] items-center justify-between gap-3 px-4 py-2.5">
            <span className="flex items-center gap-3 text-[15px] font-medium tracking-[-0.008em] text-[#141619] dark:text-[#ECEFF2]">
              {theme === 'dark' ? (
                <Moon
                  className="h-[18px] w-[18px] text-[#5F656D] dark:text-[#9299A3]"
                  aria-hidden="true"
                />
              ) : (
                <Sun
                  className="h-[18px] w-[18px] text-[#5F656D] dark:text-[#9299A3]"
                  aria-hidden="true"
                />
              )}
              <span>Appearance</span>
            </span>

            <div
              role="group"
              aria-label="Appearance theme"
              className={`inline-flex shrink-0 ${SEGMENT_TRACK}`}
            >
              <button
                type="button"
                aria-pressed={theme === 'light'}
                onClick={() => {
                  if (theme !== 'light') onToggleTheme();
                }}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-medium transition-all duration-150 ${
                  theme === 'light' ? SEGMENT_ACTIVE : SEGMENT_IDLE
                }`}
              >
                <Sun className="h-[13.5px] w-[13.5px]" aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                aria-pressed={theme === 'dark'}
                onClick={() => {
                  if (theme !== 'dark') onToggleTheme();
                }}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-medium transition-all duration-150 ${
                  theme === 'dark' ? SEGMENT_ACTIVE : SEGMENT_IDLE
                }`}
              >
                <Moon className="h-[13.5px] w-[13.5px]" aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          {hasSourceText && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartNew();
              }}
              className="flex min-h-[54px] w-full items-center gap-3 px-4 text-left text-[15px] font-medium tracking-[-0.008em] text-[#141619] transition-colors active:bg-black/[0.03] dark:text-[#ECEFF2] dark:active:bg-white/[0.04]"
            >
              <FilePlus2
                className="h-[18px] w-[18px] text-[#5F656D] dark:text-[#9299A3]"
                aria-hidden="true"
              />
              <span>Start new blank file</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenTab('guide');
            }}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 text-left text-[15px] font-medium tracking-[-0.008em] text-[#141619] transition-colors active:bg-black/[0.03] dark:text-[#ECEFF2] dark:active:bg-white/[0.04]"
          >
            <span className="flex items-center gap-3">
              <BookOpen
                className="h-[18px] w-[18px] text-[#5F656D] dark:text-[#9299A3]"
                aria-hidden="true"
              />
              <span>Guide &amp; FAQ</span>
            </span>
            <ChevronRight className="h-4 w-4 text-[#959BA4]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenUpdates();
            }}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 text-left text-[15px] font-medium tracking-[-0.008em] text-[#141619] transition-colors active:bg-black/[0.03] dark:text-[#ECEFF2] dark:active:bg-white/[0.04]"
          >
            <span className="flex items-center gap-3">
              <ArrowDownToLine
                className="h-[18px] w-[18px] text-[#5F656D] dark:text-[#9299A3]"
                aria-hidden="true"
              />
              <span>Check for updates</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[#767C85] tabular-nums dark:text-[#868D97]">
              <span>v{APP_VERSION}</span>
              <ChevronRight className="h-4 w-4 text-[#959BA4]" aria-hidden="true" />
            </span>
          </button>
        </div>

        <p className="mt-4 text-center text-[12px] text-[#7A8089] dark:text-[#666D77]">
          All processing stays 100% on your device.
        </p>
      </div>
    </div>
  );
}
