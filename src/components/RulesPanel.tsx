import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, RotateCcw } from 'lucide-react';
import {
  DELIMITER_QUICK_PICKS,
  LIMIT_PRESETS,
  OVERLAP_OPTIONS,
  SMART_SPLIT_MODES,
  STRUCTURAL_SPLIT_MODES,
  type SplitModeOption,
} from '../data/presetsAndSamples';
import {
  formatSplitLabel,
  type BreakStrictness,
  type DelimiterPlacement,
  type LimitUnit,
  type SplitMode,
} from '../utils/losslessSplitter';

export interface RulesPanelProps {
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
  showStepNumber?: boolean;
  compact?: boolean;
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
  onResetDefaults?: () => void;
  onGoToParts?: () => void;
}

const TRACK = 'rounded-[10px] bg-[#ECEEF0] p-[3px] dark:bg-[#22252A]';
const THUMB_ACTIVE =
  'bg-[#FFFFFF] text-[#141619] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#353A42] dark:text-[#F3F5F7] dark:shadow-none';
const THUMB_IDLE =
  'text-[#626870] hover:text-[#181A1D] dark:text-[#8E95A0] dark:hover:text-[#E5E8EC]';

const OPT_ACTIVE =
  'bg-[#181A1D] text-[#F8F9FA] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#EAECEF] dark:text-[#121417] dark:shadow-none';
const OPT_IDLE =
  'bg-[#F0F1F3] text-[#2C3036] hover:bg-[#E5E7EB] active:bg-[#DDE0E5] dark:bg-[#202328] dark:text-[#D1D6DC] dark:hover:bg-[#2A2E35]';

const FIELD =
  'rounded-[11px] bg-[#F0F1F3] text-[#141619] placeholder:text-[#8B919A] focus:outline-none focus:ring-2 focus:ring-[#181A1D]/18 dark:bg-[#202328] dark:text-[#F0F2F5] dark:placeholder:text-[#5F6670] dark:focus:ring-white/20';

const LABEL_TOKENS = ['{base}', '{name}', '{n}', '{total}'] as const;

export function MinimalSwitchRow({
  title,
  description,
  checked,
  disabled = false,
  onToggle,
}: {
  title: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className={`flex min-h-[48px] w-full items-center justify-between gap-4 py-2.5 text-left transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/20 dark:focus-visible:ring-white/20 rounded-lg ${
        disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <span className="block text-[13.5px] sm:text-[14px] font-medium leading-snug tracking-[-0.008em] text-[#17191C] dark:text-[#ECEFF2]">
          {title}
        </span>
        {description && (
          <span className="block text-[12px] leading-[1.45] text-[#686E77] dark:text-[#8D95A0]">
            {description}
          </span>
        )}
      </div>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-[26px] w-[46px] shrink-0 items-center rounded-full transition-colors duration-150 ${
          checked ? 'bg-[#181A1D] dark:bg-[#EAECEF]' : 'bg-[#D3D7DC] dark:bg-[#32363D]'
        }`}
      >
        <span
          className={`inline-block h-[20px] w-[20px] rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.14)] transition-transform duration-150 ${
            checked
              ? 'translate-x-[23px] bg-[#FFFFFF] dark:bg-[#141619]'
              : 'translate-x-[3px] bg-[#FFFFFF] dark:bg-[#A6ADB7]'
          }`}
        />
      </span>
    </button>
  );
}

export function RulesPanel({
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
  showStepNumber = false,
  compact = false,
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
  onResetDefaults,
  onGoToParts,
}: RulesPanelProps) {
  const modeGroup: 'smart' | 'structural' = activeModeMeta.group;
  const [visibleGroup, setVisibleGroup] = useState<'smart' | 'structural'>(modeGroup);
  const effectiveGroup = modeGroup === visibleGroup ? visibleGroup : modeGroup;

  const hasAdvancedActive =
    !includeFileHeader ||
    !includeFileNameInHeader ||
    addChatWrapper ||
    (fenceModeAvailable && autoRepairFences);

  const [showAdvanced, setShowAdvanced] = useState<boolean>(hasAdvancedActive);

  const hasCustomRules =
    mode !== 'all' ||
    unit !== 'chars' ||
    maxLimit !== 1200 ||
    overlapChars > 0 ||
    breakStrictness !== 'natural' ||
    !includeFileHeader ||
    !includeFileNameInHeader ||
    addChatWrapper ||
    autoRepairFences ||
    (splitNamePattern.trim() !== '' && splitNamePattern.trim() !== 'Part');

  const labelPreview = useMemo(() => {
    const sampleFile = sourceFileName.trim() || 'document.md';
    return formatSplitLabel(splitNamePattern, 1, Math.max(2, totalChunks || 4), sampleFile);
  }, [sourceFileName, splitNamePattern, totalChunks]);

  const advancedSummary = useMemo(() => {
    const tags: string[] = [];
    if (includeFileHeader) tags.push('Header on');
    if (addChatWrapper) tags.push('AI wrapper');
    if (fenceModeAvailable && autoRepairFences) tags.push('Fence repair');
    return tags.length > 0 ? tags.join(' · ') : 'Optional headers & code repair';
  }, [addChatWrapper, autoRepairFences, fenceModeAvailable, includeFileHeader]);

  const handleGroupSwitch = (group: 'smart' | 'structural') => {
    setVisibleGroup(group);
    if (group === 'smart' && activeModeMeta.group !== 'smart') {
      onSetMode('all');
    } else if (group === 'structural' && activeModeMeta.group !== 'structural') {
      onSetMode('heading');
    }
  };

  const handleAppendToken = (token: string) => {
    const base = splitNamePattern === 'Part' ? '' : splitNamePattern;
    if (!base) {
      onChangeSplitNamePattern(token === '{n}' ? 'Part-{n}-of-{total}' : `${token}-part-{n}`);
      return;
    }
    const separator = base.endsWith('-') || base.endsWith('_') || base.endsWith(' ') ? '' : '-';
    onChangeSplitNamePattern(`${base}${separator}${token}`);
  };

  const mixedMode = SMART_SPLIT_MODES.find((m) => m.id === 'all');
  const specializedSmartModes = SMART_SPLIT_MODES.filter((m) => m.id !== 'all');

  return (
    <section
      aria-labelledby="step-rules-heading"
      className="overflow-hidden rounded-[20px] bg-[#FAFAFA] ring-1 ring-black/[0.055] divide-y divide-black/[0.055] dark:bg-[#17191C] dark:ring-white/[0.07] dark:divide-white/[0.06]"
    >
      {/* Band 1: Clean Title + Quiet Summary + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 lg:px-6 py-4">
        <div className="min-w-0">
          <h2
            id="step-rules-heading"
            className="text-[15.5px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6] whitespace-nowrap"
          >
            {showStepNumber && (
              <span className="mr-2 font-mono text-xs font-normal text-[#8D939C] tabular-nums dark:text-[#666D77]">
                02.
              </span>
            )}
            Split rules
          </h2>
          <p className="mt-0.5 truncate text-[12px] text-[#666C75] tabular-nums dark:text-[#8E95A0]">
            {activeModeMeta.label} · {maxLimit.toLocaleString()} {unit}
            {overlapChars > 0 ? ` · ${overlapChars} overlap` : ''}
            {isSmartLimitMode ? ` · ${breakStrictness === 'natural' ? 'Natural' : 'Tight'}` : ''}
          </p>
        </div>

        {hasCustomRules && onResetDefaults && (
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] bg-[#F0F1F3] px-3 text-[12px] font-medium text-[#4A5058] transition-colors hover:bg-[#E4E7EB] hover:text-[#141619] whitespace-nowrap shrink-0 dark:bg-[#22252A] dark:text-[#B8BFC8] dark:hover:bg-[#2B2F36] dark:hover:text-[#F2F4F6]"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Band 2: Split Style (Smart vs Exact Structure — Balanced, Zero Orphans) */}
      <div className="px-4 sm:px-5 lg:px-6 py-4 sm:py-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-[12.5px] font-semibold tracking-[-0.005em] text-[#454B53] dark:text-[#B9C0C9]">
            Split style
          </span>
          <div
            role="group"
            aria-label="Split style category"
            className={`inline-grid grid-cols-2 ${TRACK} w-full sm:w-auto`}
          >
            <button
              type="button"
              onClick={() => handleGroupSwitch('smart')}
              aria-pressed={effectiveGroup === 'smart'}
              className={`min-h-[36px] sm:min-h-[32px] rounded-[8px] px-3.5 text-[12.5px] font-medium transition-all duration-150 whitespace-nowrap ${
                effectiveGroup === 'smart' ? THUMB_ACTIVE : THUMB_IDLE
              }`}
            >
              Smart
            </button>
            <button
              type="button"
              onClick={() => handleGroupSwitch('structural')}
              aria-pressed={effectiveGroup === 'structural'}
              className={`min-h-[36px] sm:min-h-[32px] rounded-[8px] px-3.5 text-[12.5px] font-medium transition-all duration-150 whitespace-nowrap ${
                effectiveGroup === 'structural' ? THUMB_ACTIVE : THUMB_IDLE
              }`}
            >
              Exact structure
            </button>
          </div>
        </div>

        {effectiveGroup === 'smart' ? (
          <div className="space-y-2">
            {mixedMode && (
              <button
                type="button"
                onClick={() => onSetMode('all')}
                aria-pressed={mode === 'all'}
                className={`flex min-h-[46px] w-full items-center justify-between gap-3 rounded-[12px] px-4 py-2.5 text-left transition-all duration-150 active:scale-[0.99] ${
                  mode === 'all' ? OPT_ACTIVE : OPT_IDLE
                }`}
              >
                <span className="text-[13.5px] font-semibold tracking-[-0.008em]">
                  {mixedMode.label}
                </span>
                <span
                  className={`text-[12px] truncate ${
                    mode === 'all'
                      ? 'text-white/75 dark:text-[#121417]/65'
                      : 'text-[#686E77] dark:text-[#8E95A0]'
                  }`}
                >
                  Recommended · balanced auto
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {specializedSmartModes.map((m) => {
                const isActive = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSetMode(m.id)}
                    aria-pressed={isActive}
                    className={`min-h-[44px] sm:min-h-[40px] rounded-[11px] px-3 text-center text-[13px] font-medium tracking-[-0.006em] transition-all duration-150 active:scale-[0.985] whitespace-nowrap ${
                      isActive ? OPT_ACTIVE : OPT_IDLE
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {STRUCTURAL_SPLIT_MODES.map((m) => {
              const isActive = mode === m.id;
              const spanClass =
                m.id === 'delimiter' ? 'col-span-2 sm:col-span-2' : '';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSetMode(m.id)}
                  aria-pressed={isActive}
                  className={`min-h-[44px] sm:min-h-[40px] rounded-[11px] px-3 text-center text-[13px] font-medium tracking-[-0.006em] transition-all duration-150 active:scale-[0.985] whitespace-nowrap ${spanClass} ${
                    isActive ? OPT_ACTIVE : OPT_IDLE
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        )}

        <p className="text-[12.5px] leading-[1.52] text-[#666C75] dark:text-[#8E95A0]">
          {activeModeMeta.description}
        </p>

        {/* Contextual inline options — separated cleanly with hairline & whitespace */}
        {isSmartLimitMode && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.045] pt-4 dark:border-white/[0.05]">
            <div className="min-w-0">
              <span className="block text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]">
                Break balance
              </span>
              <span className="block text-[12px] text-[#686E77] dark:text-[#8D95A0]">
                {breakStrictness === 'natural'
                  ? 'Favors clean paragraph and sentence ends'
                  : 'Packs parts closer to your size limit'}
              </span>
            </div>
            <div
              role="group"
              aria-label="Break balance preference"
              className={`inline-grid grid-cols-2 shrink-0 ${TRACK}`}
            >
              {(['natural', 'tight'] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onSetBreakStrictness(val)}
                  aria-pressed={breakStrictness === val}
                  className={`min-h-[34px] rounded-[8px] px-3.5 text-[12.5px] font-medium capitalize transition-all duration-150 whitespace-nowrap ${
                    breakStrictness === val ? THUMB_ACTIVE : THUMB_IDLE
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === 'equal' && (
          <div className="space-y-3 border-t border-black/[0.045] pt-4 dark:border-white/[0.05]">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="equal-parts-input"
                className="text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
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
                className={`h-10 w-24 px-3 text-center text-[16px] sm:text-[14px] font-semibold tabular-nums ${FIELD}`}
              />
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {[2, 3, 4, 5, 6, 8].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onSelectEqualPartsPreset(n)}
                  aria-pressed={equalParts === n}
                  className={`min-h-[40px] sm:min-h-[36px] rounded-[10px] text-[13px] font-medium tabular-nums transition-all duration-150 ${
                    equalParts === n ? OPT_ACTIVE : OPT_IDLE
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === 'heading' && (
          <div className="space-y-1 border-t border-black/[0.045] pt-3.5 dark:border-white/[0.05]">
            <div className="flex flex-wrap items-center justify-between gap-3 py-1.5">
              <span className="text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]">
                Heading depth
              </span>
              <div
                role="group"
                aria-label="Heading level depth"
                className={`inline-grid grid-cols-3 ${TRACK}`}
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
                    className={`min-h-[34px] rounded-[8px] px-3 text-[12px] font-medium transition-all duration-150 whitespace-nowrap ${
                      headingMaxLevel === opt.level ? THUMB_ACTIVE : THUMB_IDLE
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <MinimalSwitchRow
              title="Group up to limit"
              description="Combine short heading sections until full."
              checked={packToLimit}
              onToggle={onTogglePackToLimit}
            />
          </div>
        )}

        {mode === 'lines' && (
          <div className="space-y-3 border-t border-black/[0.045] pt-4 dark:border-white/[0.05]">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="lines-per-chunk-input"
                className="text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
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
                className={`h-10 w-28 px-3 text-center text-[16px] sm:text-[14px] font-semibold tabular-nums ${FIELD}`}
              />
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {[10, 25, 50, 100, 250, 500].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onSelectLinesPreset(n)}
                  aria-pressed={linesPerChunk === n}
                  className={`min-h-[40px] sm:min-h-[36px] rounded-[10px] text-[12.5px] font-medium tabular-nums transition-all duration-150 whitespace-nowrap ${
                    linesPerChunk === n ? OPT_ACTIVE : OPT_IDLE
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === 'paragraph' && (
          <div className="border-t border-black/[0.045] pt-2 dark:border-white/[0.05]">
            <MinimalSwitchRow
              title="Group up to limit"
              description="Pack consecutive paragraphs together cleanly."
              checked={packToLimit}
              onToggle={onTogglePackToLimit}
            />
          </div>
        )}

        {mode === 'delimiter' && (
          <div className="space-y-3 border-t border-black/[0.045] pt-4 dark:border-white/[0.05]">
            <div className="space-y-2">
              <label
                htmlFor="custom-delimiter-input"
                className="block text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
              >
                Split marker (plain text)
              </label>
              <input
                id="custom-delimiter-input"
                type="text"
                value={customDelimiter}
                onChange={(e) => onSetCustomDelimiter(e.target.value)}
                placeholder="e.g. --- or ### Chapter"
                spellCheck={false}
                className={`h-11 w-full px-3.5 font-mono text-[16px] sm:text-[13.5px] ${FIELD}`}
              />
              <div className="flex flex-wrap gap-1.5">
                {DELIMITER_QUICK_PICKS.map((pick) => (
                  <button
                    key={pick.label}
                    type="button"
                    onClick={() => onSetCustomDelimiter(pick.value)}
                    className={`min-h-[36px] rounded-[9px] px-3 font-mono text-[12px] font-medium transition-all duration-150 whitespace-nowrap ${
                      customDelimiter === pick.value ? OPT_ACTIVE : OPT_IDLE
                    }`}
                  >
                    {pick.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]">
                Keep marker at
              </span>
              <div
                role="group"
                aria-label="Marker placement"
                className={`inline-grid grid-cols-2 ${TRACK}`}
              >
                {(['end', 'start'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => onSetDelimiterPlacement(pos)}
                    aria-pressed={delimiterPlacement === pos}
                    className={`min-h-[34px] rounded-[8px] px-3.5 text-[12.5px] font-medium capitalize transition-all duration-150 whitespace-nowrap ${
                      delimiterPlacement === pos ? THUMB_ACTIVE : THUMB_IDLE
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            <MinimalSwitchRow
              title="Group up to limit"
              description="Pack short marker sections until full."
              checked={packToLimit}
              onToggle={onTogglePackToLimit}
            />
          </div>
        )}
      </div>

      {/* Band 3: Part Size Limit (Perfectly matched 2×3 / 3×2 grid) */}
      <div className="px-4 sm:px-5 lg:px-6 py-4 sm:py-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12.5px] font-semibold tracking-[-0.005em] text-[#454B53] dark:text-[#B9C0C9]">
            Part size limit
          </span>
          <div
            role="group"
            aria-label="Size limit unit"
            className={`inline-grid grid-cols-2 shrink-0 ${TRACK}`}
          >
            {(['chars', 'bytes'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => onSetUnit(u)}
                aria-pressed={unit === u}
                className={`min-h-[32px] rounded-[8px] px-3 text-[12px] font-medium transition-all duration-150 whitespace-nowrap ${
                  unit === u ? THUMB_ACTIVE : THUMB_IDLE
                }`}
              >
                {u === 'chars' ? 'Chars' : 'Bytes'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {LIMIT_PRESETS.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.limit, preset.unit)}
                aria-pressed={isActive}
                className={`flex h-[62px] flex-col items-start justify-center rounded-[12px] px-3.5 py-2 text-left transition-all duration-150 active:scale-[0.985] ${
                  isActive ? OPT_ACTIVE : OPT_IDLE
                }`}
              >
                <span className="w-full truncate text-[13px] font-semibold tracking-[-0.008em] leading-tight">
                  {preset.shortLabel}
                </span>
                <span
                  className={`mt-1 text-[11.5px] tabular-nums leading-tight ${
                    isActive
                      ? 'text-white/75 dark:text-[#121417]/65'
                      : 'text-[#686E77] dark:text-[#8E95A0]'
                  }`}
                >
                  {preset.limit.toLocaleString()} {preset.unit}
                </span>
              </button>
            );
          })}

          <div
            className={`flex h-[62px] flex-col justify-center rounded-[12px] px-3.5 py-2 transition-shadow focus-within:ring-2 focus-within:ring-[#181A1D]/20 dark:focus-within:ring-white/22 ${
              !activePresetId
                ? 'bg-[#EAECEF] ring-1 ring-[#181A1D]/22 dark:bg-[#262A30] dark:ring-white/22'
                : 'bg-[#F0F1F3] dark:bg-[#202328]'
            }`}
          >
            <label
              htmlFor="custom-limit-input"
              className="text-[11px] font-medium text-[#686E77] dark:text-[#8E95A0] leading-tight"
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
              className="mt-0.5 w-full bg-transparent text-[16px] sm:text-[14.5px] font-semibold tabular-nums leading-tight text-[#141619] focus:outline-none dark:text-[#F2F4F6]"
            />
          </div>
        </div>

        {limitControlsNote && (
          <p className="text-[12px] leading-[1.48] text-[#686E77] dark:text-[#8D95A0]">
            Follows your split rule first and highlights any part above {maxLimit.toLocaleString()}{' '}
            {unit}.
          </p>
        )}
      </div>

      {/* Band 4: Context Overlap & Split Label Pattern (Clear & Always Reachable) */}
      <div className="px-4 sm:px-5 lg:px-6 py-4 sm:py-5 space-y-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <span className="block text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]">
              Context overlap
            </span>
            <span className="block text-[12px] text-[#686E77] dark:text-[#8D95A0]">
              Repeat trailing characters at the start of the next part.
            </span>
          </div>
          <div
            role="group"
            aria-label="Context overlap characters"
            className={`grid grid-cols-4 shrink-0 ${TRACK} w-full sm:w-auto sm:min-w-[228px]`}
          >
            {OVERLAP_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSetOverlapChars(opt.value)}
                aria-pressed={overlapChars === opt.value}
                className={`min-h-[36px] sm:min-h-[32px] rounded-[8px] px-2.5 text-[12.5px] font-medium tabular-nums transition-all duration-150 whitespace-nowrap ${
                  overlapChars === opt.value ? THUMB_ACTIVE : THUMB_IDLE
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-black/[0.045] pt-4 dark:border-white/[0.05]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor="split-name-input"
              className="text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
            >
              Split label pattern
            </label>
            <span className="font-mono text-[11.5px] text-[#666C75] truncate max-w-full tabular-nums dark:text-[#8E95A0]">
              Preview: {labelPreview}
            </span>
          </div>

          <input
            id="split-name-input"
            type="text"
            value={splitNamePattern}
            onChange={(e) => onChangeSplitNamePattern(e.target.value)}
            placeholder="Part"
            spellCheck={false}
            className={`h-11 sm:h-10 w-full px-3.5 font-mono text-[16px] sm:text-[13px] ${FIELD}`}
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11.5px] text-[#7A8089] dark:text-[#78808B]">
              Insert:
            </span>
            {LABEL_TOKENS.map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => handleAppendToken(tok)}
                className="min-h-[32px] sm:min-h-[28px] rounded-[8px] bg-[#F0F1F3] px-2.5 font-mono text-[11.5px] font-medium text-[#3F454D] transition-colors hover:bg-[#E4E7EB] hover:text-[#141619] whitespace-nowrap dark:bg-[#22252A] dark:text-[#BCC3CC] dark:hover:bg-[#2C3037] dark:hover:text-white"
              >
                {tok}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Band 5: Collapsible Advanced Formatting */}
      <div>
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 sm:px-5 lg:px-6 py-3 text-left transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.025]"
        >
          <div className="min-w-0">
            <span className="block text-[13.5px] font-medium tracking-[-0.008em] text-[#17191C] dark:text-[#ECEFF2]">
              Advanced formatting
            </span>
            <span className="block truncate text-[12px] text-[#686E77] dark:text-[#8D95A0]">
              {advancedSummary}
            </span>
          </div>
          <ChevronDown
            className={`h-[17px] w-[17px] shrink-0 text-[#7A8089] transition-transform duration-150 ${
              showAdvanced ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showAdvanced && (
          <div className="divide-y divide-black/[0.045] border-t border-black/[0.045] px-4 sm:px-5 lg:px-6 py-1 dark:divide-white/[0.05] dark:border-white/[0.05]">
            <MinimalSwitchRow
              title="Wait-for-next header"
              description="Add a total-parts note on line 1 of each copied split."
              checked={includeFileHeader}
              onToggle={onToggleFileHeader}
            />

            <MinimalSwitchRow
              title="Include file name in header"
              description={
                includeFileNameInHeader && !sourceFileName.trim()
                  ? 'Add a file name in Source to show it on each split.'
                  : 'Show your document name inside part headers.'
              }
              checked={includeFileNameInHeader}
              onToggle={onToggleFileNameInHeader}
            />

            <MinimalSwitchRow
              title="AI part wrapper"
              description="Wrap each split with [START PART X/Y] markers inside limit."
              checked={addChatWrapper}
              onToggle={onToggleChatWrapper}
            />

            <MinimalSwitchRow
              title="Repair code fences"
              description={
                fenceModeAvailable
                  ? 'Keep split ``` code blocks properly closed in copied output.'
                  : 'Available in Mixed and Code split styles.'
              }
              checked={fenceModeAvailable && autoRepairFences}
              disabled={!fenceModeAvailable}
              onToggle={onToggleRepairFences}
            />
          </div>
        )}
      </div>

      {/* Optional compact mobile CTA footer */}
      {compact && totalChunks > 0 && onGoToParts && (
        <div className="space-y-3 px-4 py-4">
          <div className="flex items-center justify-between px-0.5 text-[13px]">
            <span className="font-medium text-[#17191C] tabular-nums dark:text-[#ECEFF2]">
              {totalChunks} {totalChunks === 1 ? 'part' : 'parts'} with current rules
            </span>
            <span
              className={`font-medium ${
                isLossless
                  ? 'text-[#1F6B50] dark:text-[#6FC4A4]'
                  : 'text-[#943131] dark:text-[#E59595]'
              }`}
            >
              {isLossless ? 'Verified' : 'Check failed'}
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToParts}
            className="inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#181A1D] px-5 text-[14.5px] font-semibold tracking-[-0.01em] text-[#F8F9FA] transition-colors active:bg-[#2A2D32] dark:bg-[#EAECEF] dark:text-[#121417] dark:active:bg-[#D7DBE0]"
          >
            <span>
              Open {totalChunks} {totalChunks === 1 ? 'part' : 'parts'}
            </span>
            <ArrowRight className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
