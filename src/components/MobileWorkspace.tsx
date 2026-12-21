import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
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
import {
  DELIMITER_QUICK_PICKS,
  LIMIT_PRESETS,
  OVERLAP_OPTIONS,
  SMART_SPLIT_MODES,
  STRUCTURAL_SPLIT_MODES,
  type SplitModeOption,
} from '../data/presetsAndSamples';
import type {
  BreakStrictness,
  DelimiterPlacement,
  LimitUnit,
  SplitChunk,
  SplitMode,
} from '../utils/losslessSplitter';
import { SegmentCard } from './SegmentCard';
import type { AppTab } from './MobileNavBar';

/**
 * Shared mobile surface & button tokens for true tonal blending:
 * - Layer 0 (canvas):   #F0F1F2 / #0E0F11
 * - Layer 1 (card):     #F9F9FA / #17191C  with hairline ring black/4.5% | white/6%
 * - Layer 2 (blended):  #E7E9EC / #22252A  (borderless tonal fill for secondary buttons & wells)
 * - Layer 3 (primary):  #1C1E21 / #EAECEF  (matte obsidian / soft alabaster focal CTA)
 */
const SURFACE_CARD =
  'rounded-[20px] bg-[#F9F9FA] ring-1 ring-black/[0.048] dark:bg-[#17191C] dark:ring-white/[0.06]';

const BTN_PRIMARY =
  'inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#1C1E21] px-5 text-[14.5px] font-semibold tracking-[-0.01em] text-[#F7F8F9] shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition-all duration-150 active:scale-[0.985] active:bg-[#2A2D32] dark:bg-[#EAECEF] dark:text-[#121417] dark:shadow-[0_1px_2px_rgba(0,0,0,0.35)] dark:active:bg-[#D7DBE0]';

const BTN_BLENDED =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#E8EAED]/85 px-3 text-[13.5px] font-medium tracking-[-0.005em] text-[#26292E] transition-colors duration-150 active:bg-[#DCE0E4] whitespace-nowrap dark:bg-[#22252A] dark:text-[#DFE3E8] dark:active:bg-[#2C3036]';

const BTN_BLENDED_DESTRUCTIVE =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#F3E7E7] px-3 text-[13.5px] font-medium tracking-[-0.005em] text-[#8F2F2F] transition-colors duration-150 active:bg-[#EBDADA] whitespace-nowrap dark:bg-[#291919] dark:text-[#E59898] dark:active:bg-[#352020]';

const BTN_GHOST =
  'inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-medium text-[#5A6068] transition-colors duration-150 active:bg-black/[0.05] whitespace-nowrap dark:text-[#98A0AA] dark:active:bg-white/[0.07]';

const SEGMENT_TRACK = 'rounded-[12px] bg-[#E6E8EB]/90 p-[3px] dark:bg-[#202328]';

const SEGMENT_ACTIVE =
  'bg-[#F9F9FA] text-[#141619] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#31363D] dark:text-[#F2F4F6] dark:shadow-none';

const SEGMENT_IDLE =
  'text-[#626870] active:text-[#1F2328] dark:text-[#8E95A0] dark:active:text-[#DCE0E5]';

const OPTION_SELECTED =
  'bg-[#1C1E21] text-[#F7F8F9] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#EAECEF] dark:text-[#121417] dark:shadow-none';

const OPTION_IDLE =
  'bg-[#ECEEF0] text-[#2C3035] active:bg-[#E0E3E7] dark:bg-[#212429] dark:text-[#D5D9DF] dark:active:bg-[#2B2F36]';

interface MobileSwitchRowProps {
  title: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

function MobileSwitchRow({
  title,
  description,
  checked,
  disabled = false,
  onToggle,
}: MobileSwitchRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className={`flex min-h-[56px] w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors duration-150 active:bg-black/[0.03] dark:active:bg-white/[0.04] ${
        disabled ? 'opacity-40 cursor-not-allowed' : ''
      }`}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <span className="block text-[14.5px] font-medium leading-snug tracking-[-0.008em] text-[#17191C] dark:text-[#ECEFF2]">
          {title}
        </span>
        {description && (
          <span className="block text-[12.5px] leading-[1.45] text-[#646A73] dark:text-[#8D95A0]">
            {description}
          </span>
        )}
      </div>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full transition-colors duration-150 ${
          checked ? 'bg-[#1C1E21] dark:bg-[#EAECEF]' : 'bg-[#D3D7DC] dark:bg-[#32363D]'
        }`}
      >
        <span
          className={`inline-block h-[22px] w-[22px] rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.12)] transition-transform duration-150 ${
            checked
              ? 'translate-x-[23px] bg-[#F9F9FA] dark:bg-[#141619]'
              : 'translate-x-[3px] bg-[#F9F9FA] dark:bg-[#9CA3AD]'
          }`}
        />
      </span>
    </button>
  );
}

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
  onNewBlank: () => void;
  onClear: () => void;
  onGoToRules: () => void;
  onGoToParts: () => void;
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
}: MobileSourceViewProps) {
  const hasText = sourceText.length > 0;
  const hasTrimmedText = sourceText.trim().length > 0;

  return (
    <div className="space-y-3.5">
      {/* Subtle blended active-rule switcher */}
      <button
        type="button"
        onClick={onGoToRules}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[14px] bg-[#E5E7EA]/75 px-3.5 py-2 text-left transition-colors duration-150 active:bg-[#DCDFE3] dark:bg-[#191B1F] dark:active:bg-[#22252A]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <SlidersHorizontal
            className="h-[15px] w-[15px] shrink-0 text-[#5F656D] dark:text-[#8E95A0]"
            aria-hidden="true"
          />
          <span className="truncate text-[13.5px] font-medium tracking-[-0.006em] text-[#1C1E21] tabular-nums dark:text-[#EAECEF]">
            {activeModeMeta.label}
            <span className="mx-1.5 text-[#90969E] dark:text-[#5C626C]" aria-hidden="true">
              ·
            </span>
            {maxLimit.toLocaleString()} {unit === 'bytes' ? 'bytes' : 'chars'}
          </span>
        </div>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[12.5px] font-medium text-[#5F656D] dark:text-[#8E95A0]">
          <span>Rule</span>
          <ChevronRight className="h-[15px] w-[15px]" aria-hidden="true" />
        </span>
      </button>

      {/* Primary Document Surface */}
      <section aria-label="Source text editor" className={`overflow-hidden ${SURFACE_CARD}`}>
        <textarea
          id="source-textarea"
          dir="auto"
          value={sourceText}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder="Paste text, notes, code, or a script…"
          spellCheck={false}
          className={`block w-full resize-none bg-transparent px-4 pt-4 pb-3 text-[16px] leading-[1.68] tracking-[-0.004em] text-[#141619] placeholder:text-[#8D939C] focus:outline-none dark:text-[#F0F2F5] dark:placeholder:text-[#5C636D] ${
            hasTrimmedText
              ? 'h-[calc(100svh-24.75rem)] min-h-[205px] max-h-[380px]'
              : 'h-[calc(100svh-21.5rem)] min-h-[235px] max-h-[420px]'
          } ${readingFont === 'mono' ? 'font-mono' : 'font-sans'}`}
        />

        {uploadError && (
          <div className="mx-3.5 mb-3 flex items-center gap-2 rounded-[12px] bg-[#F5ECDF] px-3.5 py-2.5 text-[13px] font-medium text-[#805216] dark:bg-[#281E12] dark:text-[#E4B675]">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* Quiet Integrated File Name + Font Switch */}
        <div className="flex items-center justify-between gap-2.5 border-t border-black/[0.045] px-3.5 py-2 dark:border-white/[0.055]">
          <input
            id="source-file-name-input"
            type="text"
            value={sourceFileName}
            onChange={(e) => onChangeFileName(e.target.value)}
            placeholder="Optional file name…"
            aria-label="File name"
            spellCheck={false}
            className="h-9 min-w-0 flex-1 bg-transparent px-0.5 font-mono text-[16px] text-[#1C1E21] placeholder:font-sans placeholder:text-[13.5px] placeholder:text-[#8D939C] focus:outline-none dark:text-[#E8EBEF] dark:placeholder:text-[#5E6570]"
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
                className={`min-h-[30px] rounded-[9px] px-2.5 text-[12px] font-medium capitalize transition-all duration-150 ${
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
          <span className="text-[#1C1E21] dark:text-[#EAECEF]">Updating…</span>
        )}
      </div>

      {/* Focused Single Outcome Card (only when ready) */}
      {totalChunks > 0 && (
        <div className={`${SURFACE_CARD} p-4 space-y-3`}>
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
              className={`text-[12.5px] font-medium whitespace-nowrap ${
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
/*                               2. Rules View                                */
/* -------------------------------------------------------------------------- */

interface MobileRulesViewProps {
  mode: SplitMode;
  activeModeMeta: SplitModeOption;
  isSmartLimitMode: boolean;
  breakStrictness: BreakStrictness;
  equalParts: number;
  equalPartsInput: string;
  headingMaxLevel: 1 | 2 | 3;
  linesPerChunk: number;
  linesInput: string;
  customDelimiter: string;
  delimiterPlacement: DelimiterPlacement;
  packToLimit: boolean;
  unit: LimitUnit;
  maxLimit: number;
  limitInput: string;
  activePresetId: string | null;
  limitControlsNote: boolean;
  overlapChars: number;
  includeFileHeader: boolean;
  includeFileNameInHeader: boolean;
  sourceFileName: string;
  splitNamePattern: string;
  addChatWrapper: boolean;
  autoRepairFences: boolean;
  fenceModeAvailable: boolean;
  totalChunks: number;
  isLossless: boolean;
  onSetMode: (mode: SplitMode) => void;
  onSetBreakStrictness: (v: BreakStrictness) => void;
  onEqualPartsChange: (v: string) => void;
  onEqualPartsBlur: () => void;
  onSelectEqualPartsPreset: (n: number) => void;
  onSetHeadingMaxLevel: (level: 1 | 2 | 3) => void;
  onLinesChange: (v: string) => void;
  onLinesBlur: () => void;
  onSelectLinesPreset: (n: number) => void;
  onSetCustomDelimiter: (v: string) => void;
  onSetDelimiterPlacement: (v: DelimiterPlacement) => void;
  onTogglePackToLimit: () => void;
  onSetUnit: (u: LimitUnit) => void;
  onSelectPreset: (limit: number, unit: LimitUnit) => void;
  onLimitInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onLimitInputBlur: () => void;
  onSetOverlapChars: (v: number) => void;
  onToggleFileHeader: () => void;
  onToggleFileNameInHeader: () => void;
  onChangeSplitNamePattern: (v: string) => void;
  onToggleChatWrapper: () => void;
  onToggleRepairFences: () => void;
  onGoToParts: () => void;
}

export function MobileRulesView({
  mode,
  activeModeMeta,
  isSmartLimitMode,
  breakStrictness,
  equalParts,
  equalPartsInput,
  headingMaxLevel,
  linesPerChunk,
  linesInput,
  customDelimiter,
  delimiterPlacement,
  packToLimit,
  unit,
  maxLimit,
  limitInput,
  activePresetId,
  limitControlsNote,
  overlapChars,
  includeFileHeader,
  includeFileNameInHeader,
  sourceFileName,
  splitNamePattern,
  addChatWrapper,
  autoRepairFences,
  fenceModeAvailable,
  totalChunks,
  isLossless,
  onSetMode,
  onSetBreakStrictness,
  onEqualPartsChange,
  onEqualPartsBlur,
  onSelectEqualPartsPreset,
  onSetHeadingMaxLevel,
  onLinesChange,
  onLinesBlur,
  onSelectLinesPreset,
  onSetCustomDelimiter,
  onSetDelimiterPlacement,
  onTogglePackToLimit,
  onSetUnit,
  onSelectPreset,
  onLimitInputChange,
  onLimitInputBlur,
  onSetOverlapChars,
  onToggleFileHeader,
  onToggleFileNameInHeader,
  onChangeSplitNamePattern,
  onToggleChatWrapper,
  onToggleRepairFences,
  onGoToParts,
}: MobileRulesViewProps) {
  const hasCustomAdvanced =
    overlapChars > 0 ||
    !includeFileHeader ||
    !includeFileNameInHeader ||
    addChatWrapper ||
    autoRepairFences ||
    (splitNamePattern.trim() !== '' && splitNamePattern.trim() !== 'Part');
  const [showAdvanced, setShowAdvanced] = useState(hasCustomAdvanced);

  return (
    <div className="space-y-5 pb-2">
      {/* Section 1: Split Style */}
      <section className="space-y-2">
        <h2 className="px-1.5 text-[12.5px] font-medium tracking-[0.006em] text-[#5F656D] dark:text-[#8E95A0]">
          Split style
        </h2>

        <div className={`${SURFACE_CARD} p-4 space-y-4`}>
          <div className="space-y-2">
            <p className="px-0.5 text-[12px] font-medium text-[#70767F] dark:text-[#7E8590]">
              Smart content breaks
            </p>
            <div className="grid grid-cols-2 gap-2">
              {SMART_SPLIT_MODES.map((m) => {
                const isActive = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSetMode(m.id)}
                    aria-pressed={isActive}
                    className={`min-h-[44px] rounded-[12px] px-3.5 text-left text-[13.5px] font-medium tracking-[-0.006em] transition-all duration-150 active:scale-[0.985] ${
                      isActive ? OPTION_SELECTED : OPTION_IDLE
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 border-t border-black/[0.045] pt-3.5 dark:border-white/[0.055]">
            <p className="px-0.5 text-[12px] font-medium text-[#70767F] dark:text-[#7E8590]">
              Exact structure
            </p>
            <div className="grid grid-cols-2 gap-2">
              {STRUCTURAL_SPLIT_MODES.map((m) => {
                const isActive = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSetMode(m.id)}
                    aria-pressed={isActive}
                    className={`min-h-[44px] rounded-[12px] px-3.5 text-left text-[13.5px] font-medium tracking-[-0.006em] transition-all duration-150 active:scale-[0.985] ${
                      isActive ? OPTION_SELECTED : OPTION_IDLE
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="border-t border-black/[0.045] pt-3 px-0.5 text-[13px] leading-[1.52] text-[#5F656D] dark:border-white/[0.055] dark:text-[#9299A3]">
            {activeModeMeta.description}
          </p>
        </div>
      </section>

      {/* Section 2: Contextual Mode Options */}
      {(isSmartLimitMode ||
        mode === 'equal' ||
        mode === 'heading' ||
        mode === 'lines' ||
        mode === 'paragraph' ||
        mode === 'delimiter') && (
        <section className="space-y-2">
          <h2 className="px-1.5 text-[12.5px] font-medium tracking-[0.006em] text-[#5F656D] dark:text-[#8E95A0]">
            {activeModeMeta.label} options
          </h2>

          <div
            className={`overflow-hidden ${SURFACE_CARD} divide-y divide-black/[0.045] dark:divide-white/[0.055]`}
          >
            {isSmartLimitMode && (
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <span className="block text-[14.5px] font-medium tracking-[-0.008em] text-[#17191C] dark:text-[#ECEFF2]">
                    Break balance
                  </span>
                  <span className="block text-[12px] leading-snug text-[#686E77] dark:text-[#8D95A0]">
                    {breakStrictness === 'natural'
                      ? 'Favors clean paragraph breaks'
                      : 'Packs closer to your limit'}
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Break balance preference"
                  className={`inline-flex shrink-0 ${SEGMENT_TRACK}`}
                >
                  {(['natural', 'tight'] as const).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onSetBreakStrictness(val)}
                      aria-pressed={breakStrictness === val}
                      className={`min-h-[34px] rounded-[9px] px-3 text-[12.5px] font-medium capitalize transition-all duration-150 ${
                        breakStrictness === val ? SEGMENT_ACTIVE : SEGMENT_IDLE
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === 'equal' && (
              <div className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="equal-parts-input"
                    className="text-[14.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
                  >
                    Number of parts
                  </label>
                  <input
                    id="equal-parts-input"
                    type="number"
                    min={2}
                    max={50}
                    value={equalPartsInput}
                    onChange={(e) => onEqualPartsChange(e.target.value)}
                    onBlur={onEqualPartsBlur}
                    className="h-11 w-24 rounded-[12px] bg-[#ECEEF0] px-3 text-center text-[16px] font-semibold tabular-nums text-[#141619] focus:outline-none focus:ring-2 focus:ring-[#1C1E21]/20 dark:bg-[#212429] dark:text-[#F0F2F5] dark:focus:ring-white/20"
                  />
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {[2, 3, 4, 5, 6, 8, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onSelectEqualPartsPreset(n)}
                      aria-pressed={equalParts === n}
                      className={`min-h-[42px] rounded-[10px] text-[13px] font-medium tabular-nums transition-all duration-150 ${
                        equalParts === n ? OPTION_SELECTED : OPTION_IDLE
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === 'heading' && (
              <>
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <span className="text-[14.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]">
                    Heading depth
                  </span>
                  <div
                    role="group"
                    aria-label="Heading level depth"
                    className={`inline-flex ${SEGMENT_TRACK}`}
                  >
                    {([
                      { level: 1 as const, label: 'H1' },
                      { level: 2 as const, label: 'H1–H2' },
                      { level: 3 as const, label: 'H1–H3' },
                    ]).map((opt) => (
                      <button
                        key={opt.level}
                        type="button"
                        onClick={() => onSetHeadingMaxLevel(opt.level)}
                        aria-pressed={headingMaxLevel === opt.level}
                        className={`min-h-[34px] rounded-[9px] px-2.5 text-[12.5px] font-medium transition-all duration-150 whitespace-nowrap ${
                          headingMaxLevel === opt.level ? SEGMENT_ACTIVE : SEGMENT_IDLE
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <MobileSwitchRow
                  title="Group up to limit"
                  description="Combine short sections until full."
                  checked={packToLimit}
                  onToggle={onTogglePackToLimit}
                />
              </>
            )}

            {mode === 'lines' && (
              <div className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="lines-per-chunk-input"
                    className="text-[14.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
                  >
                    Lines per part
                  </label>
                  <input
                    id="lines-per-chunk-input"
                    type="number"
                    min={1}
                    max={100000}
                    step={10}
                    value={linesInput}
                    onChange={(e) => onLinesChange(e.target.value)}
                    onBlur={onLinesBlur}
                    className="h-11 w-28 rounded-[12px] bg-[#ECEEF0] px-3 text-center text-[16px] font-semibold tabular-nums text-[#141619] focus:outline-none focus:ring-2 focus:ring-[#1C1E21]/20 dark:bg-[#212429] dark:text-[#F0F2F5] dark:focus:ring-white/20"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[10, 25, 50, 100, 250, 500].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onSelectLinesPreset(n)}
                      aria-pressed={linesPerChunk === n}
                      className={`min-h-[42px] rounded-[12px] text-[13px] font-medium tabular-nums transition-all duration-150 ${
                        linesPerChunk === n ? OPTION_SELECTED : OPTION_IDLE
                      }`}
                    >
                      {n} lines
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === 'paragraph' && (
              <MobileSwitchRow
                title="Group up to limit"
                description="Pack consecutive paragraphs together."
                checked={packToLimit}
                onToggle={onTogglePackToLimit}
              />
            )}

            {mode === 'delimiter' && (
              <>
                <div className="space-y-3 p-4">
                  <label
                    htmlFor="custom-delimiter-input"
                    className="block text-[14.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
                  >
                    Split marker
                  </label>
                  <input
                    id="custom-delimiter-input"
                    type="text"
                    value={customDelimiter}
                    onChange={(e) => onSetCustomDelimiter(e.target.value)}
                    placeholder="e.g. --- or ### Chapter"
                    className="h-11 w-full rounded-[12px] bg-[#ECEEF0] px-3.5 font-mono text-[16px] text-[#141619] placeholder:font-sans placeholder:text-[#8D939C] focus:outline-none focus:ring-2 focus:ring-[#1C1E21]/20 dark:bg-[#212429] dark:text-[#F0F2F5] dark:focus:ring-white/20"
                  />
                  <div className="flex flex-wrap gap-2">
                    {DELIMITER_QUICK_PICKS.map((pick) => (
                      <button
                        key={pick.label}
                        type="button"
                        onClick={() => onSetCustomDelimiter(pick.value)}
                        className={`min-h-[38px] rounded-[10px] px-3 font-mono text-[12.5px] font-medium transition-all duration-150 ${
                          customDelimiter === pick.value ? OPTION_SELECTED : OPTION_IDLE
                        }`}
                      >
                        {pick.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <span className="text-[14.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]">
                    Keep marker at
                  </span>
                  <div
                    role="group"
                    aria-label="Marker placement"
                    className={`inline-flex ${SEGMENT_TRACK}`}
                  >
                    {(['end', 'start'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => onSetDelimiterPlacement(pos)}
                        aria-pressed={delimiterPlacement === pos}
                        className={`min-h-[34px] rounded-[9px] px-3.5 text-[12.5px] font-medium capitalize transition-all duration-150 ${
                          delimiterPlacement === pos ? SEGMENT_ACTIVE : SEGMENT_IDLE
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>
                <MobileSwitchRow
                  title="Group up to limit"
                  checked={packToLimit}
                  onToggle={onTogglePackToLimit}
                />
              </>
            )}
          </div>
        </section>
      )}

      {/* Section 3: Part Size Limit */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1.5">
          <h2 className="text-[12.5px] font-medium tracking-[0.006em] text-[#5F656D] dark:text-[#8E95A0]">
            Part size limit
          </h2>
          <div
            role="group"
            aria-label="Size limit unit"
            className={`inline-flex ${SEGMENT_TRACK}`}
          >
            {(['chars', 'bytes'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => onSetUnit(u)}
                aria-pressed={unit === u}
                className={`min-h-[30px] rounded-[9px] px-3 text-[12px] font-medium transition-all duration-150 ${
                  unit === u ? SEGMENT_ACTIVE : SEGMENT_IDLE
                }`}
              >
                {u === 'chars' ? 'Chars' : 'Bytes'}
              </button>
            ))}
          </div>
        </div>

        <div className={`${SURFACE_CARD} p-4 space-y-3`}>
          <div className="grid grid-cols-2 gap-2">
            {LIMIT_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.limit, preset.unit)}
                  aria-pressed={isActive}
                  className={`flex min-h-[60px] flex-col items-start justify-center rounded-[14px] px-3.5 py-2.5 text-left transition-all duration-150 active:scale-[0.985] ${
                    isActive ? OPTION_SELECTED : OPTION_IDLE
                  }`}
                >
                  <span className="w-full truncate text-[13.5px] font-semibold tracking-[-0.008em] leading-tight">
                    {preset.shortLabel}
                  </span>
                  <span
                    className={`mt-1 text-[12px] tabular-nums leading-tight ${
                      isActive
                        ? 'text-white/75 dark:text-[#121417]/65'
                        : 'text-[#666C75] dark:text-[#8F96A1]'
                    }`}
                  >
                    {preset.limit.toLocaleString()} {preset.unit}
                  </span>
                </button>
              );
            })}

            <div className="flex min-h-[60px] flex-col justify-center rounded-[14px] bg-[#ECEEF0] px-3.5 py-2 transition-shadow focus-within:ring-2 focus-within:ring-[#1C1E21]/20 dark:bg-[#212429] dark:focus-within:ring-white/20">
              <label
                htmlFor="custom-limit-input"
                className="text-[11.5px] font-medium text-[#666C75] dark:text-[#8F96A1]"
              >
                Custom ({unit})
              </label>
              <input
                id="custom-limit-input"
                type="number"
                min={100}
                max={500000}
                step={100}
                value={limitInput}
                onChange={onLimitInputChange}
                onBlur={onLimitInputBlur}
                className="mt-0.5 w-full bg-transparent text-[16px] font-semibold tabular-nums text-[#141619] focus:outline-none dark:text-[#F2F4F6]"
              />
            </div>
          </div>

          {limitControlsNote && (
            <p className="px-0.5 text-[12.5px] leading-[1.5] text-[#666C75] dark:text-[#8F96A1]">
              Follows your split rule first and highlights any part above {maxLimit.toLocaleString()}{' '}
              {unit}.
            </p>
          )}
        </div>
      </section>

      {/* Section 4: Collapsible Advanced Formatting */}
      <section className={`overflow-hidden ${SURFACE_CARD}`}>
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
          className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 active:bg-black/[0.03] dark:active:bg-white/[0.04]"
        >
          <div className="min-w-0">
            <span className="block text-[14.5px] font-medium tracking-[-0.008em] text-[#17191C] dark:text-[#ECEFF2]">
              Advanced formatting
            </span>
            <span className="block text-[12px] text-[#686E77] dark:text-[#8D95A0]">
              Overlap, part headers, code fence repair
            </span>
          </div>
          <ChevronDown
            className={`h-[18px] w-[18px] shrink-0 text-[#737982] transition-transform duration-150 ${
              showAdvanced ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showAdvanced && (
          <div className="divide-y divide-black/[0.045] border-t border-black/[0.045] dark:divide-white/[0.055] dark:border-white/[0.055]">
            <div className="space-y-2.5 px-4 py-3.5">
              <div>
                <span className="block text-[14.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]">
                  Context overlap
                </span>
                <span className="block text-[12px] text-[#686E77] dark:text-[#8D95A0]">
                  Repeat trailing characters at the start of the next part.
                </span>
              </div>
              <div
                role="group"
                aria-label="Context overlap characters"
                className={`grid grid-cols-4 gap-1 ${SEGMENT_TRACK}`}
              >
                {OVERLAP_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onSetOverlapChars(opt.value)}
                    aria-pressed={overlapChars === opt.value}
                    className={`min-h-[36px] rounded-[9px] text-[12.5px] font-medium tabular-nums transition-all duration-150 ${
                      overlapChars === opt.value ? SEGMENT_ACTIVE : SEGMENT_IDLE
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <MobileSwitchRow
              title="Wait-for-next header"
              description="Add a total-parts note on line 1 of each split."
              checked={includeFileHeader}
              onToggle={onToggleFileHeader}
            />

            <MobileSwitchRow
              title="Include file name in header"
              description={
                includeFileNameInHeader && !sourceFileName.trim()
                  ? 'Add a file name in Split tab to display it.'
                  : 'Show your document name on each part.'
              }
              checked={includeFileNameInHeader}
              onToggle={onToggleFileNameInHeader}
            />

            <div className="space-y-2 px-4 py-3.5">
              <label
                htmlFor="split-name-input"
                className="block text-[14.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
              >
                Split label pattern
              </label>
              <input
                id="split-name-input"
                type="text"
                value={splitNamePattern}
                onChange={(e) => onChangeSplitNamePattern(e.target.value)}
                placeholder="Part"
                spellCheck={false}
                className="h-11 w-full rounded-[12px] bg-[#ECEEF0] px-3.5 font-mono text-[16px] text-[#141619] placeholder:text-[#8D939C] focus:outline-none focus:ring-2 focus:ring-[#1C1E21]/20 dark:bg-[#212429] dark:text-[#F0F2F5] dark:focus:ring-white/20"
              />
              <p className="text-[12px] text-[#6B717A] dark:text-[#868D97]">
                Supports {'{base}'}, {'{name}'}, {'{n}'}, and {'{total}'}.
              </p>
            </div>

            <MobileSwitchRow
              title="AI part wrapper"
              description="Wrap each part in [START PART X/Y] markers."
              checked={addChatWrapper}
              onToggle={onToggleChatWrapper}
            />

            <MobileSwitchRow
              title="Repair code fences"
              description="Keep split ``` code blocks properly closed."
              checked={fenceModeAvailable && autoRepairFences}
              disabled={!fenceModeAvailable}
              onToggle={onToggleRepairFences}
            />
          </div>
        )}
      </section>

      {/* Scroll-flow CTA when text is already loaded */}
      {totalChunks > 0 && (
        <div className={`${SURFACE_CARD} p-4 space-y-3`}>
          <div className="flex items-center justify-between px-0.5 text-[13.5px]">
            <span className="font-medium text-[#17191C] tabular-nums dark:text-[#ECEFF2]">
              {totalChunks} {totalChunks === 1 ? 'part' : 'parts'} with current rules
            </span>
            <span
              className={`text-[12.5px] font-medium ${
                isLossless
                  ? 'text-[#1F6B50] dark:text-[#6FC4A4]'
                  : 'text-[#943131] dark:text-[#E59595]'
              }`}
            >
              {isLossless ? 'Verified' : 'Check failed'}
            </span>
          </div>
          <button type="button" onClick={onGoToParts} className={BTN_PRIMARY}>
            <span>
              Open {totalChunks} {totalChunks === 1 ? 'part' : 'parts'}
            </span>
            <ArrowRight className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               3. Parts View                                */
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
      <section className={`${SURFACE_CARD} p-4 space-y-3.5`}>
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
          <span className="text-[13px] font-semibold text-[#17191C] tabular-nums dark:text-[#EAECEF]">
            {progressPct}%
          </span>
        </div>

        {/* Calm Progress Track */}
        <div className="h-[5px] w-full overflow-hidden rounded-full bg-[#E6E8EB] dark:bg-[#23262C]">
          <div
            className={`h-full rounded-full transition-all duration-200 ${
              allCopied ? 'bg-[#1F6B50] dark:bg-[#6FC4A4]' : 'bg-[#1C1E21] dark:bg-[#EAECEF]'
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
              : 'bg-[#1C1E21] text-[#F7F8F9] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#EAECEF] dark:text-[#121417]'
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
/*                               4. More Sheet                                */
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
        className="w-full max-w-lg rounded-t-[28px] bg-[#F0F1F2] px-4 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgba(0,0,0,0.14)] dark:bg-[#141619] dark:shadow-[0_-12px_36px_rgba(0,0,0,0.55)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mb-3 h-1 w-9 rounded-full bg-black/[0.16] dark:bg-white/[0.18]"
          aria-hidden="true"
        />

        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6]">
            Options
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close options"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#E4E6E9] text-[#454B52] transition-colors active:bg-[#D8DBE0] dark:bg-[#22252A] dark:text-[#C5CBD3] dark:active:bg-[#2C3036]"
          >
            <X className="h-[16px] w-[16px]" aria-hidden="true" />
          </button>
        </div>

        <div
          className={`overflow-hidden ${SURFACE_CARD} divide-y divide-black/[0.045] dark:divide-white/[0.055]`}
        >
          {hasSourceText && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartNew();
              }}
              className="flex min-h-[54px] w-full items-center gap-3.5 px-4 text-left text-[15px] font-medium tracking-[-0.008em] text-[#17191C] transition-colors active:bg-black/[0.03] dark:text-[#ECEFF2] dark:active:bg-white/[0.04]"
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
            className="flex min-h-[54px] w-full items-center justify-between gap-3.5 px-4 text-left text-[15px] font-medium tracking-[-0.008em] text-[#17191C] transition-colors active:bg-black/[0.03] dark:text-[#ECEFF2] dark:active:bg-white/[0.04]"
          >
            <span className="flex items-center gap-3.5">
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
            className="flex min-h-[54px] w-full items-center justify-between gap-3.5 px-4 text-left text-[15px] font-medium tracking-[-0.008em] text-[#17191C] transition-colors active:bg-black/[0.03] dark:text-[#ECEFF2] dark:active:bg-white/[0.04]"
          >
            <span className="flex items-center gap-3.5">
              <ArrowDownToLine
                className="h-[18px] w-[18px] text-[#5F656D] dark:text-[#9299A3]"
                aria-hidden="true"
              />
              <span>Check for updates</span>
            </span>
            <ChevronRight className="h-4 w-4 text-[#959BA4]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleTheme();
              onClose();
            }}
            className="flex min-h-[54px] w-full items-center justify-between gap-3.5 px-4 text-left text-[15px] font-medium tracking-[-0.008em] text-[#17191C] transition-colors active:bg-black/[0.03] dark:text-[#ECEFF2] dark:active:bg-white/[0.04]"
          >
            <span className="flex items-center gap-3.5">
              {theme === 'dark' ? (
                <Sun
                  className="h-[18px] w-[18px] text-[#5F656D] dark:text-[#9299A3]"
                  aria-hidden="true"
                />
              ) : (
                <Moon
                  className="h-[18px] w-[18px] text-[#5F656D] dark:text-[#9299A3]"
                  aria-hidden="true"
                />
              )}
              <span>Appearance</span>
            </span>
            <span className="text-[13px] text-[#6B717A] dark:text-[#8E95A0]">
              {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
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
