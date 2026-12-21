import React, { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  CopyCheck,
  Download,
  FilePlus2,
  FileSpreadsheet,
  RotateCcw,
  SlidersHorizontal,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  formatSheetPartLabel,
  getExcelColumnLetter,
  getOutputExtension,
  type SheetLimitUnit,
  type SheetOutputFormat,
} from '../utils/sheetSplitter';
import { MinimalSwitchRow } from './RulesPanel';
import {
  SHEET_SPLIT_MODE_META,
  type SheetWorkspaceState,
} from '../hooks/useSheetWorkspace';

const INITIAL_PREVIEW_ROWS = 40;
const ROW_PRESETS = [10, 25, 50, 100, 250, 500, 1000];
const EQUAL_PRESETS = [2, 3, 4, 5, 6, 8, 10];
const LIMIT_PRESETS: Array<{ label: string; limit: number; unit: SheetLimitUnit }> = [
  { label: 'ChatGPT Safe', limit: 25000, unit: 'chars' },
  { label: 'Claude Safe', limit: 20000, unit: 'chars' },
  { label: 'AI Studio', limit: 30000, unit: 'chars' },
  { label: 'Small (4k)', limit: 4000, unit: 'chars' },
];

const OUTPUT_FORMAT_OPTIONS: Array<{ id: SheetOutputFormat; label: string }> = [
  { id: 'csv', label: 'CSV' },
  { id: 'tsv', label: 'TSV' },
  { id: 'xlsx', label: 'Excel' },
  { id: 'markdown', label: 'MD' },
  { id: 'json', label: 'JSON' },
];

function getSurfaceClasses(compact: boolean) {
  return {
    card: 'rounded-[20px] bg-[#FAFAFA] ring-1 ring-black/[0.055] dark:bg-[#17191C] dark:ring-white/[0.07]',
    header:
      'flex flex-wrap items-center justify-between gap-2.5 border-b border-black/[0.055] px-4 py-3 sm:px-5 dark:border-white/[0.06]',
    btnPrimary: compact
      ? 'inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#181A1D] px-5 text-[14.5px] font-semibold tracking-[-0.01em] text-[#F8F9FA] shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition-all duration-150 hover:bg-[#272A30] active:scale-[0.985] active:bg-[#272A30] dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#DADEE3] dark:active:bg-[#DADEE3]'
      : 'inline-flex h-9 items-center justify-center gap-1.5 rounded-[11px] bg-[#181A1D] px-3.5 text-[12.5px] font-semibold text-[#F8F9FA] transition-all duration-150 hover:bg-[#272A30] active:scale-[0.98] whitespace-nowrap shrink-0 dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#DADEE3]',
    btnSecondary: compact
      ? 'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#ECEEF0] px-3 text-[13.5px] font-medium text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:bg-[#DCE0E5] whitespace-nowrap dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36] dark:active:bg-[#31363E]'
      : 'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-[#ECEEF0] px-3 text-[12.5px] font-medium text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:scale-[0.98] whitespace-nowrap shrink-0 dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36]',
    btnDestructive: compact
      ? 'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#F5EBEB] px-3 text-[13.5px] font-medium text-[#8A2E2E] transition-colors hover:bg-[#EEDEDE] active:bg-[#E6D1D1] whitespace-nowrap dark:bg-[#2B1A1A] dark:text-[#E69A9A] dark:hover:bg-[#362020]'
      : 'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-[#F5EBEB] px-3 text-[12.5px] font-medium text-[#8A2E2E] transition-colors hover:bg-[#EEDEDE] active:scale-[0.98] whitespace-nowrap shrink-0 dark:bg-[#2B1A1A] dark:text-[#E69A9A] dark:hover:bg-[#362020]',
    segTrack: 'rounded-[10px] bg-[#ECEEF0] p-[3px] dark:bg-[#22252A]',
    segActive:
      'bg-[#FFFFFF] text-[#141619] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#353A42] dark:text-[#F3F5F7] dark:shadow-none',
    segIdle:
      'text-[#626870] hover:text-[#181A1D] dark:text-[#8E95A0] dark:hover:text-[#E5E8EC]',
    optActive:
      'bg-[#181A1D] text-[#F8F9FA] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#EAECEF] dark:text-[#121417]',
    optIdle:
      'bg-[#ECEEF0] text-[#24282E] hover:bg-[#E2E5E9] active:bg-[#DCE0E5] dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36]',
  };
}

/* -------------------------------------------------------------------------- */
/*                            1. Sheet Source Panel                           */
/* -------------------------------------------------------------------------- */

interface SheetSourcePanelProps {
  sheet: SheetWorkspaceState;
  readingFont: 'mono' | 'sans';
  compact?: boolean;
  showStepNumber?: boolean;
  toolbarSlot?: React.ReactNode;
  onPasteTextChange: (value: string) => void;
  onUploadClick: () => void;
  onNewBlank: () => void;
  onClearAll: () => void;
  onDropFile: (file: File) => void;
  onGoToRules?: () => void;
  onGoToParts?: () => void;
  onChangeFont?: (font: 'mono' | 'sans') => void;
  canSaveToHistory?: boolean;
}

export function SheetSourcePanel({
  sheet,
  readingFont,
  compact = false,
  showStepNumber = false,
  toolbarSlot,
  onPasteTextChange,
  onUploadClick,
  onNewBlank,
  onClearAll,
  onDropFile,
  onGoToRules,
  onGoToParts,
  onChangeFont,
  canSaveToHistory = false,
}: SheetSourcePanelProps) {
  const [isDragging, setIsDragging] = useState(false);
  const s = getSurfaceClasses(compact);
  const { activeSheet, workbook, rawSheetMeta } = sheet;
  const previewRows = sheet.previewExpanded
    ? rawSheetMeta.bodyRows
    : rawSheetMeta.bodyRows.slice(0, INITIAL_PREVIEW_ROWS);

  return (
    <div className="space-y-3.5">
      {/* On mobile, quiet active-rule pill matching Text Split view */}
      {compact && onGoToRules && (
        <button
          type="button"
          onClick={onGoToRules}
          className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[14px] bg-[#FAFAFA] px-3.5 py-2 text-left ring-1 ring-black/[0.055] transition-colors hover:bg-[#F4F5F6] active:bg-[#ECEEF0] dark:bg-[#17191C] dark:ring-white/[0.07] dark:hover:bg-[#1D2024] dark:active:bg-[#22252A]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <SlidersHorizontal
              className="h-[15px] w-[15px] shrink-0 text-[#5F656D] dark:text-[#8E95A0]"
              aria-hidden="true"
            />
            <span className="truncate text-[13.5px] font-medium text-[#1C1E21] tabular-nums dark:text-[#EAECEF]">
              {sheet.activeModeMeta.label}
              <span className="mx-1.5 text-[#90969E] dark:text-[#5C626C]" aria-hidden="true">
                ·
              </span>
              {sheet.outputFormat.toUpperCase()}
              {sheet.hasHeader && sheet.repeatHeader ? ' · Repeat header' : ''}
            </span>
          </div>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[12.5px] font-medium text-[#5F656D] dark:text-[#8E95A0]">
            <span>Rules</span>
            <ArrowRight className="h-[14px] w-[14px]" aria-hidden="true" />
          </span>
        </button>
      )}

      <section
        aria-label="Spreadsheet or table source"
        onDragOver={(e) => {
          e.preventDefault();
          if (!isDragging) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onDropFile(file);
        }}
        className={`overflow-hidden ${s.card} ${
          isDragging ? 'ring-2 ring-neutral-900/30 dark:ring-white/25' : ''
        }`}
      >
        {!compact && (
          <div className={s.header}>
            <div className="flex min-w-0 items-center gap-2.5">
              <h2 className="text-[15px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF] whitespace-nowrap">
                {showStepNumber && (
                  <span className="font-mono text-xs text-neutral-400 dark:text-neutral-500 mr-2 tabular-nums">
                    01.
                  </span>
                )}
                Source
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button type="button" onClick={onUploadClick} className={s.btnSecondary}>
                <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Upload</span>
              </button>
              <button type="button" onClick={sheet.loadSampleSheet} className={s.btnSecondary}>
                <Table2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Sample</span>
              </button>
              {sheet.hasData && (
                <button
                  type="button"
                  onClick={onNewBlank}
                  title="Start a new blank file"
                  className={s.btnSecondary}
                >
                  <FilePlus2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">New</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClearAll}
                disabled={!sheet.hasData && !sheet.pasteText}
                aria-label="Clear source"
                className={`${s.btnDestructive} disabled:opacity-40 disabled:pointer-events-none`}
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            </div>
          </div>
        )}

        {/* Unified Auto / Text / Sheet mode & detected format bar */}
        {toolbarSlot && (
          <div className="border-b border-black/[0.055] px-4 py-2.5 sm:px-5 dark:border-white/[0.06]">
            {toolbarSlot}
          </div>
        )}

        {/* Input body: binary workbook summary OR editable paste box */}
        <div className="relative">
          {sheet.isBinarySource && workbook ? (
            <div className="flex flex-col items-start gap-2.5 px-4 sm:px-5 py-6">
              <div className="flex items-center gap-2.5 text-[#1F1F1F] dark:text-[#EAEAEA]">
                <FileSpreadsheet
                  className="h-5 w-5 text-[#1F6B50] dark:text-[#6FC4A4] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-[15px] font-semibold break-all">{workbook.fileName}</span>
              </div>
              <p className="text-[13px] text-neutral-600 dark:text-neutral-400 tabular-nums">
                {sheet.formatLabel} · {workbook.sheets.length}{' '}
                {workbook.sheets.length === 1 ? 'worksheet' : 'worksheets'} ·{' '}
                {activeSheet
                  ? `${activeSheet.rows.length.toLocaleString()} rows × ${activeSheet.colCount} columns`
                  : 'Empty'}
              </p>
              <button
                type="button"
                onClick={onUploadClick}
                className="mt-1 inline-flex min-h-[38px] items-center gap-1.5 text-[13px] font-medium underline underline-offset-4 text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
              >
                <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Replace workbook file</span>
              </button>
            </div>
          ) : (
            <textarea
              id="source-textarea"
              aria-label="Paste CSV, Excel range, TSV, Markdown table, or HTML table"
              value={sheet.pasteText}
              onChange={(e) => onPasteTextChange(e.target.value)}
              placeholder="Paste from Excel / Google Sheets, CSV, TSV, Markdown table (| A | B |), or HTML <table> — or upload .xlsx, .xls, .ods, .csv, .tsv…"
              spellCheck={false}
              className={`block w-full resize-y bg-transparent px-4 sm:px-5 py-4 leading-[1.6] text-[#1A1A1A] placeholder:text-[#8A8A8A] focus:outline-none dark:text-[#E2E2E2] dark:placeholder:text-[#666666] ${
                compact ? 'h-[168px] text-[15.5px]' : 'h-[175px] text-[14px]'
              } ${readingFont === 'mono' ? 'font-mono' : 'font-sans'}`}
            />
          )}

          {isDragging && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-neutral-100/92 text-sm font-semibold text-neutral-900 dark:bg-[#1A1A1A]/92 dark:text-neutral-100">
              Drop file to load
            </div>
          )}

          {sheet.isLoadingFile && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-neutral-100/85 text-sm font-medium text-neutral-700 dark:bg-[#1A1A1A]/85 dark:text-neutral-300">
              Reading spreadsheet locally…
            </div>
          )}
        </div>

        {sheet.loadError && (
          <div className="flex items-center gap-2 border-t border-[#E2D5C1] bg-[#FAF6F0] px-4 sm:px-5 py-2.5 text-xs text-[#6B4B20] dark:border-[#3D3122] dark:bg-[#1A1510] dark:text-[#D9B88C]">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{sheet.loadError}</span>
          </div>
        )}

        {/* Delimiter switcher & stats footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-black/[0.055] px-4 py-2.5 text-[12px] sm:px-5 dark:border-white/[0.06]">
          <span className="text-neutral-500 dark:text-neutral-400 tabular-nums">
            {workbook && activeSheet
              ? `${activeSheet.rows.length.toLocaleString()} rows · ${activeSheet.colCount} cols${
                  activeSheet.blankRowCount > 0 ? ` · ${activeSheet.blankRowCount} blank` : ''
                }`
              : 'Supports .xlsx · .xls · .ods · .csv · .tsv · Markdown · HTML'}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {!sheet.isBinarySource &&
              workbook &&
              workbook.format !== 'html' &&
              workbook.format !== 'markdown' && (
                <div role="group" aria-label="Delimiter" className={`inline-flex ${s.segTrack}`}>
                  {(
                    [
                      { id: 'auto' as const, label: 'Auto' },
                      { id: ',' as const, label: ',' },
                      { id: '\t' as const, label: 'Tab' },
                      { id: ';' as const, label: ';' },
                      { id: '|' as const, label: '|' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => sheet.handleDelimiterChange(opt.id)}
                      aria-pressed={sheet.delimiterChoice === opt.id}
                      className={`${
                        compact ? 'min-h-[32px] px-2.5' : 'min-h-[26px] px-2'
                      } rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                        sheet.delimiterChoice === opt.id ? s.segActive : s.segIdle
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

            {onChangeFont && !compact && (
              <div
                role="group"
                aria-label="Reading font"
                className={`inline-flex ${s.segTrack}`}
              >
                {(['mono', 'sans'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onChangeFont(f)}
                    aria-pressed={readingFont === f}
                    className={`min-h-[26px] rounded-[5px] px-2 text-[11.5px] font-medium capitalize transition-colors ${
                      readingFont === f ? s.segActive : s.segIdle
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Multi-sheet worksheet switcher (extra tool auto-shown when > 1 sheet) */}
        {workbook && workbook.sheets.length > 1 && (
          <div
            className="flex items-center gap-1.5 overflow-x-auto border-t border-black/[0.055] px-4 py-2 sm:px-5 dark:border-white/[0.06]"
            role="tablist"
            aria-label="Worksheets"
          >
            {workbook.sheets.map((ws, idx) => {
              const isSelected = idx === sheet.activeSheetIndex;
              return (
                <button
                  key={`${ws.name}-${idx}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => sheet.selectSheetTab(idx)}
                  className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-[9px] px-3 text-[12px] font-medium tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-[#181A1D] text-[#F8F9FA] dark:bg-[#EAECEF] dark:text-[#121417]'
                      : 'text-[#5F656D] hover:bg-black/[0.05] dark:text-[#9299A3] dark:hover:bg-white/[0.07]'
                  }`}
                >
                  {ws.name} ({ws.rows.length})
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Mobile action bar mirroring Text Split view */}
      {compact && (
        <div
          className={`grid gap-2 ${sheet.hasData || sheet.pasteText ? 'grid-cols-4' : 'grid-cols-2'}`}
        >
          <button type="button" onClick={onUploadClick} className={s.btnSecondary}>
            <Upload className="h-[15px] w-[15px] shrink-0 opacity-75" aria-hidden="true" />
            <span>Upload</span>
          </button>
          <button type="button" onClick={sheet.loadSampleSheet} className={s.btnSecondary}>
            <Table2 className="h-[15px] w-[15px] shrink-0 opacity-75" aria-hidden="true" />
            <span>Sample</span>
          </button>
          {(sheet.hasData || sheet.pasteText) && (
            <>
              <button type="button" onClick={onNewBlank} className={s.btnSecondary}>
                <FilePlus2 className="h-[15px] w-[15px] shrink-0 opacity-75" aria-hidden="true" />
                <span>New</span>
              </button>
              <button type="button" onClick={onClearAll} className={s.btnDestructive}>
                <Trash2 className="h-[15px] w-[15px] shrink-0 opacity-85" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Contextual Table Preview + Column Picker (extra tool auto-shown for sheets/tables) */}
      {sheet.hasData && activeSheet && (
        <section aria-label="Table preview" className={`overflow-hidden ${s.card}`}>
          <div className={s.header}>
            <div className="min-w-0">
              <h3 className="text-[14px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF]">
                Table preview
              </h3>
              <p className="mt-0.5 text-[11.5px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                {rawSheetMeta.bodyRows.length.toLocaleString()} rows ·{' '}
                {rawSheetMeta.activeColIndices.length}/{activeSheet.colCount} cols ·{' '}
                {activeSheet.emptyCellCount.toLocaleString()} empty
                {rawSheetMeta.duplicateHeaders.length > 0
                  ? ` · Duplicate: ${rawSheetMeta.duplicateHeaders.slice(0, 2).join(', ')}`
                  : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => sheet.setShowColumnPicker((prev) => !prev)}
                className={s.btnSecondary}
                aria-expanded={sheet.showColumnPicker}
              >
                <span>Columns ({rawSheetMeta.activeColIndices.length})</span>
                {sheet.showColumnPicker ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>
              {canSaveToHistory && (
                <button
                  type="button"
                  onClick={sheet.handleSaveCsvHistory}
                  className={s.btnSecondary}
                  title="Save active sheet CSV to History"
                >
                  {sheet.savedNotice ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#1F6B50] dark:text-[#6FC4A4]" aria-hidden="true" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{compact ? 'Save' : 'Save CSV'}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {sheet.showColumnPicker && (
            <div className="space-y-2.5 border-b border-black/[0.055] bg-[#F4F5F6]/65 px-4 py-3 sm:px-5 dark:border-white/[0.06] dark:bg-[#121417]/60">
              <div className="flex items-center justify-between text-[12px] text-[#666C75] dark:text-[#8E95A0]">
                <span>Toggle columns to include</span>
                {sheet.includedColumns.length > 0 && (
                  <button
                    type="button"
                    onClick={() => sheet.setIncludedColumns([])}
                    className="font-medium text-[#181A1D] underline underline-offset-2 dark:text-[#EAECEF]"
                  >
                    Show all
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {rawSheetMeta.rawHeaders.map((headerName, colIdx) => {
                  const isIncluded =
                    sheet.includedColumns.length === 0 || sheet.includedColumns.includes(colIdx);
                  return (
                    <button
                      key={`${headerName}-${colIdx}`}
                      type="button"
                      onClick={() => sheet.toggleColumnIncluded(colIdx)}
                      aria-pressed={isIncluded}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[9px] px-2.5 text-[12px] font-medium transition-colors ${
                        isIncluded ? s.optActive : s.optIdle
                      }`}
                    >
                      <span className="font-mono text-[10.5px] opacity-70">
                        {getExcelColumnLetter(colIdx)}
                      </span>
                      <span className="max-w-[140px] truncate">{headerName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="max-h-[260px] overflow-x-auto overflow-y-auto">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead className="sticky top-0 z-10 bg-[#F3F4F6] text-[#454B52] dark:bg-[#1D2024] dark:text-[#CBD1D9]">
                <tr className="border-b border-black/[0.06] dark:border-white/[0.07]">
                  <th className="w-10 px-2.5 py-2 text-right font-mono text-[11px] font-medium text-[#8B929C] tabular-nums">
                    #
                  </th>
                  {rawSheetMeta.headers.map((col, idx) => (
                    <th
                      key={`${col}-${idx}`}
                      className={`whitespace-nowrap px-3 py-2 font-semibold ${
                        rawSheetMeta.numericColumns[idx] ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.045] dark:divide-white/[0.05]">
                {previewRows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="h-9 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.025]"
                  >
                    <td className="select-none px-2.5 py-1.5 text-right font-mono text-[11px] text-[#8B929C] tabular-nums">
                      {rIdx + (sheet.hasHeader ? sheet.headerRowNumber + 1 : 1)}
                    </td>
                    {row.map((cell, cIdx) => {
                      const isNumeric = rawSheetMeta.numericColumns[cIdx];
                      const empty = cell === '';
                      return (
                        <td
                          key={cIdx}
                          className={`max-w-[210px] truncate px-3 py-1.5 ${
                            isNumeric
                              ? 'text-right font-mono tabular-nums text-[#141619] dark:text-[#EAECEF]'
                              : 'text-[#24282E] dark:text-[#D5D9DF]'
                          } ${empty ? 'text-[#B4BAC2] dark:text-[#4E5560]' : ''}`}
                          title={cell}
                        >
                          {empty ? '—' : cell}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {rawSheetMeta.bodyRows.length > INITIAL_PREVIEW_ROWS && (
            <div className="flex items-center justify-between border-t border-black/[0.055] px-4 py-2 text-[12px] text-[#666C75] dark:border-white/[0.06] dark:text-[#8E95A0]">
              <span className="tabular-nums">
                Showing {previewRows.length.toLocaleString()} of{' '}
                {rawSheetMeta.bodyRows.length.toLocaleString()} rows
              </span>
              <button
                type="button"
                onClick={() => sheet.setPreviewExpanded((prev) => !prev)}
                className="font-medium text-[#181A1D] hover:underline dark:text-[#EAECEF]"
              >
                {sheet.previewExpanded ? 'Show fewer' : 'Show all rows'}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Focused single mobile outcome card matching Text Split view */}
      {compact && sheet.totalParts > 0 && onGoToParts && (
        <div className={`${s.card} p-4 space-y-3`}>
          <div className="flex items-center justify-between gap-3 px-0.5">
            <div className="flex min-w-0 items-center gap-2">
              {sheet.splitResult.isLossless ? (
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
                {sheet.totalParts} {sheet.totalParts === 1 ? 'part' : 'parts'} ready
              </span>
            </div>
            <span
              className={`text-[12.5px] font-medium whitespace-nowrap ${
                !sheet.splitResult.isLossless
                  ? 'text-[#943131] dark:text-[#E59595]'
                  : sheet.splitResult.overLimitCount > 0
                  ? 'text-[#8E5B17] dark:text-[#E4B675]'
                  : 'text-[#1F6B50] dark:text-[#6FC4A4]'
              }`}
            >
              {!sheet.splitResult.isLossless
                ? 'Check failed'
                : sheet.splitResult.overLimitCount > 0
                ? `${sheet.splitResult.overLimitCount} over limit`
                : 'Lossless'}
            </span>
          </div>
          <button type="button" onClick={onGoToParts} className={s.btnPrimary}>
            <span>Review parts</span>
            <ArrowRight className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                             2. Sheet Rules Panel                           */
/* -------------------------------------------------------------------------- */

interface SheetRulesPanelProps {
  sheet: SheetWorkspaceState;
  compact?: boolean;
  showStepNumber?: boolean;
  onGoToParts?: () => void;
}

export function SheetRulesPanel({
  sheet,
  compact = false,
  showStepNumber = false,
  onGoToParts,
}: SheetRulesPanelProps) {
  const { activeSheet, workbook, rawSheetMeta, splitResult } = sheet;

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

  const labelPreview = formatSheetPartLabel(
    sheet.partNamePattern,
    1,
    Math.max(2, sheet.totalParts || 4),
    activeSheet?.name || 'Sheet1',
    sheet.mode === 'group' ? 'North' : undefined
  );

  const handleAppendSheetToken = (token: string) => {
    const base = sheet.partNamePattern === 'Part' ? '' : sheet.partNamePattern;
    if (!base) {
      sheet.setPartNamePattern(
        token === '{n}' ? 'Part-{n}-of-{total}' : `${token}-{n}`
      );
      return;
    }
    const sep = base.endsWith('-') || base.endsWith('_') || base.endsWith(' ') ? '' : '-';
    sheet.setPartNamePattern(`${base}${sep}${token}`);
  };

  return (
    <section
      aria-label="Sheet and table split rules"
      className="overflow-hidden rounded-[20px] bg-[#FAFAFA] ring-1 ring-black/[0.055] divide-y divide-black/[0.055] dark:bg-[#17191C] dark:ring-white/[0.07] dark:divide-white/[0.06]"
    >
      {/* Header + quiet rule summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 lg:px-6 py-4">
        <div className="min-w-0">
          <h2 className="text-[15.5px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6]">
            {showStepNumber && (
              <span className="mr-2 font-mono text-xs font-normal text-[#8D939C] tabular-nums dark:text-[#666D77]">
                02.
              </span>
            )}
            Split rules
          </h2>
          <p className="mt-0.5 truncate text-[12px] text-[#666C75] tabular-nums dark:text-[#8E95A0]">
            {sheet.formatLabel} · {sheet.activeModeMeta.label} · {sheet.outputFormat.toUpperCase()}
          </p>
        </div>
      </div>

      {/* Split Mode Grid (balanced 2-col / 3-col) */}
      <div className="px-4 sm:px-5 lg:px-6 py-4 sm:py-5 space-y-4">
        <span className="block text-[12.5px] font-semibold tracking-[-0.005em] text-[#454B53] dark:text-[#B9C0C9]">
          Split style
        </span>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {SHEET_SPLIT_MODE_META.map((opt) => {
            const isActive = sheet.mode === opt.id;
            const disabled = opt.id === 'sheet' && (!workbook || workbook.sheets.length < 2);
            const spanClass = opt.id === 'sheet' ? 'col-span-2 sm:col-span-2' : '';
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => sheet.setMode(opt.id)}
                aria-pressed={isActive}
                className={`min-h-[44px] sm:min-h-[40px] rounded-[11px] px-3 text-[13px] font-medium transition-all duration-150 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${spanClass} ${
                  isActive ? OPT_ACTIVE : OPT_IDLE
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <p className="text-[12.5px] leading-[1.52] text-[#666C75] dark:text-[#8E95A0]">
          {sheet.activeModeMeta.description}
        </p>

        {/* Contextual mode-specific controls */}
        {sheet.mode !== 'sheet' && (
          <div className="border-t border-black/[0.045] pt-4 dark:border-white/[0.05]">
            {sheet.mode === 'rows' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="sheet-rows-input"
                    className="text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
                  >
                    Data rows per part
                  </label>
                  <input
                    id="sheet-rows-input"
                    type="number"
                    min={1}
                    max={100000}
                    value={sheet.rowsInput}
                    onChange={(e) => {
                      sheet.setRowsInput(e.target.value);
                      const parsed = parseInt(e.target.value, 10);
                      if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 100000) {
                        sheet.setRowsPerPart(parsed);
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseInt(sheet.rowsInput, 10);
                      const clamped = Number.isNaN(parsed)
                        ? 10
                        : Math.min(100000, Math.max(1, parsed));
                      sheet.setRowsPerPart(clamped);
                      sheet.setRowsInput(String(clamped));
                    }}
                    className={`h-10 w-24 px-3 text-center font-mono text-[16px] sm:text-[14px] font-semibold tabular-nums ${FIELD}`}
                  />
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {ROW_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        sheet.setRowsPerPart(n);
                        sheet.setRowsInput(String(n));
                      }}
                      className={`min-h-[38px] sm:min-h-[34px] rounded-[9px] text-[12px] font-medium tabular-nums transition-all duration-150 ${
                        sheet.rowsPerPart === n ? OPT_ACTIVE : OPT_IDLE
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sheet.mode === 'equal' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="sheet-equal-input"
                    className="text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
                  >
                    Number of parts
                  </label>
                  <input
                    id="sheet-equal-input"
                    type="number"
                    min={2}
                    max={50}
                    value={sheet.equalInput}
                    onChange={(e) => {
                      sheet.setEqualInput(e.target.value);
                      const parsed = parseInt(e.target.value, 10);
                      if (!Number.isNaN(parsed) && parsed >= 2 && parsed <= 50) {
                        sheet.setEqualParts(parsed);
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseInt(sheet.equalInput, 10);
                      const clamped = Number.isNaN(parsed) ? 2 : Math.min(50, Math.max(2, parsed));
                      sheet.setEqualParts(clamped);
                      sheet.setEqualInput(String(clamped));
                    }}
                    className={`h-10 w-24 px-3 text-center font-mono text-[16px] sm:text-[14px] font-semibold tabular-nums ${FIELD}`}
                  />
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {EQUAL_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        sheet.setEqualParts(n);
                        sheet.setEqualInput(String(n));
                      }}
                      className={`min-h-[38px] sm:min-h-[34px] rounded-[9px] text-[12px] font-medium tabular-nums transition-all duration-150 ${
                        sheet.equalParts === n ? OPT_ACTIVE : OPT_IDLE
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sheet.mode === 'group' && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <label
                  htmlFor="sheet-group-select"
                  className="text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
                >
                  Group rows by column
                </label>
                <select
                  id="sheet-group-select"
                  value={Math.min(sheet.groupByColumn, Math.max(0, rawSheetMeta.headers.length - 1))}
                  onChange={(e) => sheet.setGroupByColumn(parseInt(e.target.value, 10) || 0)}
                  disabled={rawSheetMeta.headers.length === 0}
                  className={`h-11 sm:h-10 min-w-[180px] px-3 text-[13.5px] font-medium disabled:opacity-45 ${FIELD}`}
                >
                  {rawSheetMeta.headers.length === 0 ? (
                    <option value={0}>Load a sheet first</option>
                  ) : (
                    rawSheetMeta.headers.map((h, i) => (
                      <option key={`${h}-${i}`} value={i}>
                        {getExcelColumnLetter(rawSheetMeta.activeColIndices[i] ?? i)} · {h}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            {sheet.mode === 'limit' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label
                    htmlFor="sheet-limit-input"
                    className="text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
                  >
                    Part size limit
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="sheet-limit-input"
                      type="number"
                      min={100}
                      max={500000}
                      step={100}
                      value={sheet.limitInput}
                      onChange={(e) => {
                        sheet.setLimitInput(e.target.value);
                        const parsed = parseInt(e.target.value, 10);
                        if (!Number.isNaN(parsed) && parsed >= 100 && parsed <= 500000) {
                          sheet.setMaxLimit(parsed);
                        }
                      }}
                      onBlur={() => {
                        const parsed = parseInt(sheet.limitInput, 10);
                        const clamped = Number.isNaN(parsed)
                          ? 25000
                          : Math.min(500000, Math.max(100, parsed));
                        sheet.setMaxLimit(clamped);
                        sheet.setLimitInput(String(clamped));
                      }}
                      className={`h-10 w-28 px-3 text-right font-mono text-[16px] sm:text-[14px] font-semibold tabular-nums ${FIELD}`}
                    />
                    <div className={`inline-grid grid-cols-2 ${TRACK}`}>
                      {(['chars', 'bytes'] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => sheet.setLimitUnit(u)}
                          className={`min-h-[34px] rounded-[8px] px-3 text-[12px] font-medium transition-all duration-150 ${
                            sheet.limitUnit === u ? THUMB_ACTIVE : THUMB_IDLE
                          }`}
                        >
                          {u === 'chars' ? 'Chars' : 'Bytes'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {LIMIT_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        sheet.setMaxLimit(p.limit);
                        sheet.setLimitInput(String(p.limit));
                        sheet.setLimitUnit(p.unit);
                      }}
                      className={`min-h-[38px] sm:min-h-[34px] rounded-[9px] px-2.5 text-[12px] font-medium tabular-nums transition-all duration-150 whitespace-nowrap ${
                        sheet.maxLimit === p.limit && sheet.limitUnit === p.unit ? OPT_ACTIVE : OPT_IDLE
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Header & Row Hygiene Switches */}
      <div className="divide-y divide-black/[0.045] px-4 sm:px-5 lg:px-6 py-1 dark:divide-white/[0.05]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <MinimalSwitchRow
              title="Table has header row"
              description="Treat the selected row as column names."
              checked={sheet.hasHeader}
              onToggle={() => sheet.setHasHeader(!sheet.hasHeader)}
            />
          </div>
          {sheet.hasHeader && (
            <label className="flex shrink-0 items-center gap-1.5 text-[12px] text-[#666C75] dark:text-[#8E95A0]">
              <span>Row</span>
              <input
                type="number"
                min={1}
                max={Math.max(1, activeSheet?.rows.length ?? 1)}
                value={sheet.headerRowNumber}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed) && parsed >= 1) {
                    sheet.setHeaderRowNumber(
                      Math.min(parsed, Math.max(1, activeSheet?.rows.length ?? 1))
                    );
                  }
                }}
                aria-label="Header row number"
                className={`h-9 w-14 text-center font-mono text-[14px] sm:text-[12.5px] font-semibold tabular-nums ${FIELD}`}
              />
            </label>
          )}
        </div>

        <MinimalSwitchRow
          title="Repeat header in every part"
          description="Keep column labels visible on all split outputs."
          checked={sheet.hasHeader && sheet.repeatHeader}
          disabled={!sheet.hasHeader}
          onToggle={() => sheet.setRepeatHeader(!sheet.repeatHeader)}
        />

        <MinimalSwitchRow
          title="Skip blank rows"
          description="Remove completely empty rows when splitting."
          checked={sheet.skipBlankRows}
          onToggle={() => sheet.setSkipBlankRows(!sheet.skipBlankRows)}
        />
      </div>

      {/* Output Format, Live Split Label Pattern & BOM */}
      <div className="px-4 sm:px-5 lg:px-6 py-4 sm:py-5 space-y-4">
        <div className="space-y-2">
          <span className="block text-[12.5px] font-semibold tracking-[-0.005em] text-[#454B53] dark:text-[#B9C0C9]">
            Output format
          </span>
          <div role="group" aria-label="Output format" className={`grid grid-cols-5 ${TRACK}`}>
            {OUTPUT_FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => sheet.setOutputFormat(opt.id)}
                aria-pressed={sheet.outputFormat === opt.id}
                className={`min-h-[40px] sm:min-h-[34px] rounded-[8px] text-[12px] font-medium transition-all duration-150 whitespace-nowrap px-1 ${
                  sheet.outputFormat === opt.id ? THUMB_ACTIVE : THUMB_IDLE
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
              htmlFor="sheet-part-name"
              className="text-[13.5px] font-medium text-[#17191C] dark:text-[#ECEFF2]"
            >
              Split label pattern
            </label>
            <span className="font-mono text-[11.5px] text-[#666C75] truncate max-w-full tabular-nums dark:text-[#8E95A0]">
              Preview: {labelPreview}
            </span>
          </div>
          <input
            id="sheet-part-name"
            type="text"
            value={sheet.partNamePattern}
            onChange={(e) => sheet.setPartNamePattern(e.target.value)}
            placeholder="Part"
            spellCheck={false}
            className={`h-11 sm:h-10 w-full px-3.5 font-mono text-[16px] sm:text-[13px] ${FIELD}`}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11.5px] text-[#7A8089] dark:text-[#78808B]">
              Insert:
            </span>
            {(['{sheet}', '{group}', '{n}', '{total}'] as const).map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => handleAppendSheetToken(tok)}
                className="min-h-[32px] sm:min-h-[28px] rounded-[8px] bg-[#F0F1F3] px-2.5 font-mono text-[11.5px] font-medium text-[#3F454D] transition-colors hover:bg-[#E4E7EB] hover:text-[#141619] whitespace-nowrap dark:bg-[#22252A] dark:text-[#BCC3CC] dark:hover:bg-[#2C3037] dark:hover:text-white"
              >
                {tok}
              </button>
            ))}
          </div>
        </div>

        {(sheet.outputFormat === 'csv' || sheet.outputFormat === 'xlsx') && (
          <div className="border-t border-black/[0.045] pt-1 dark:border-white/[0.05]">
            <MinimalSwitchRow
              title="Add UTF-8 BOM for CSV"
              description="Opens accents and multilingual text cleanly in Excel."
              checked={sheet.includeBom}
              onToggle={() => sheet.setIncludeBom(!sheet.includeBom)}
            />
          </div>
        )}
      </div>

      {compact && sheet.totalParts > 0 && onGoToParts && (
        <div className="space-y-3 px-4 py-4">
          <div className="flex items-center justify-between px-0.5 text-[13px]">
            <span className="font-medium text-[#17191C] tabular-nums dark:text-[#ECEFF2]">
              {sheet.totalParts} {sheet.totalParts === 1 ? 'part' : 'parts'} with current rules
            </span>
            <span
              className={`font-medium ${
                splitResult.isLossless
                  ? 'text-[#1F6B50] dark:text-[#6FC4A4]'
                  : 'text-[#943131] dark:text-[#E59595]'
              }`}
            >
              {splitResult.isLossless ? 'Verified' : 'Check failed'}
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToParts}
            className="inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#181A1D] px-5 text-[14.5px] font-semibold tracking-[-0.01em] text-[#F8F9FA] transition-colors active:bg-[#2A2D32] dark:bg-[#EAECEF] dark:text-[#121417] dark:active:bg-[#D7DBE0]"
          >
            <span>
              Open {sheet.totalParts} {sheet.totalParts === 1 ? 'part' : 'parts'}
            </span>
            <ArrowRight className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*                             3. Sheet Parts Panel                           */
/* -------------------------------------------------------------------------- */

interface SheetPartsPanelProps {
  sheet: SheetWorkspaceState;
  readingFont: 'mono' | 'sans';
  compact?: boolean;
  showStepNumber?: boolean;
  onUploadClick: () => void;
  onLoadTextSample?: () => void;
  onGoToSource?: () => void;
}

export function SheetPartsPanel({
  sheet,
  readingFont,
  compact = false,
  showStepNumber = false,
  onUploadClick,
  onLoadTextSample,
  onGoToSource,
}: SheetPartsPanelProps) {
  const s = getSurfaceClasses(compact);
  const { splitResult, totalParts, copiedCount, allCopied, allCollapsed, nextUncopied } = sheet;
  const visibleChunkList = splitResult.chunks.slice(0, sheet.visibleParts);
  const progressPct = totalParts > 0 ? Math.round((copiedCount / totalParts) * 100) : 0;

  if (totalParts === 0) {
    return (
      <section
        aria-label="Split sheet parts"
        className={`flex min-h-[320px] flex-col items-center justify-center px-6 py-12 text-center ${s.card}`}
      >
        <FileSpreadsheet
          className="mb-3.5 h-9 w-9 text-[#BFC5CC] dark:text-[#40464F]"
          aria-hidden="true"
        />
        <h2 className="text-[16.5px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF]">
          No sheet parts yet
        </h2>
        <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-neutral-500 dark:text-neutral-400">
          Upload an Excel workbook (.xlsx, .xls, .ods), CSV, TSV, or paste a table to split it cleanly.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {compact && onGoToSource ? (
            <button type="button" onClick={onGoToSource} className={s.btnPrimary}>
              <span>Go to Split</span>
            </button>
          ) : (
            <button type="button" onClick={sheet.loadSampleSheet} className={s.btnPrimary}>
              <Table2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Load sheet sample</span>
            </button>
          )}
          <button type="button" onClick={onUploadClick} className={s.btnSecondary}>
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Upload file</span>
          </button>
          {!compact && onLoadTextSample && (
            <button type="button" onClick={onLoadTextSample} className={s.btnSecondary}>
              <span>Text sample</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Split sheet parts" className="space-y-4">
      {compact ? (
        <div className={`${s.card} p-4 space-y-3.5`}>
          <div className="flex items-start justify-between gap-3 px-0.5">
            <div>
              <div className="flex items-center gap-2">
                {splitResult.isLossless ? (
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
                  {splitResult.isLossless ? 'Lossless verified' : 'Check failed'}
                </h2>
              </div>
              <p className="mt-0.5 pl-[26px] text-[12.5px] text-[#666C75] tabular-nums dark:text-[#8E95A0]">
                {copiedCount} of {totalParts} copied · {sheet.outputFormat.toUpperCase()} ·{' '}
                {splitResult.reconstructedDataRows.toLocaleString()} rows
              </p>
            </div>
            <span className="text-[13px] font-semibold text-[#17191C] tabular-nums dark:text-[#EAECEF]">
              {progressPct}%
            </span>
          </div>

          <div className="h-[5px] w-full overflow-hidden rounded-full bg-[#E6E8EB] dark:bg-[#23262C]">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                allCopied ? 'bg-[#1F6B50] dark:bg-[#6FC4A4]' : 'bg-[#1C1E21] dark:bg-[#EAECEF]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => void sheet.handleCopyNext()}
            className={
              allCopied
                ? 'inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#1F6B50] px-5 text-[14.5px] font-semibold text-[#F4FAF7] active:bg-[#195741]'
                : s.btnPrimary
            }
          >
            {allCopied ? (
              <>
                <Check className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span>All copied — Reset</span>
              </>
            ) : (
              <>
                <CopyCheck className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span>Copy next (Part {nextUncopied})</span>
              </>
            )}
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={sheet.handleDownloadAllXlsx} className={s.btnSecondary}>
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>All .xlsx</span>
            </button>
            <button type="button" onClick={sheet.handleDownloadAllTextBundle} className={s.btnSecondary}>
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Bundle</span>
            </button>
            <button type="button" onClick={sheet.toggleCollapseAll} className={s.btnSecondary}>
              {allCollapsed ? (
                <ChevronsUpDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronsDownUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{allCollapsed ? 'Expand' : 'Collapse'}</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-h-[44px]">
            <div>
              <h2 className="text-[15px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF]">
                {showStepNumber && (
                  <span className="font-mono text-xs text-neutral-400 dark:text-neutral-500 mr-2 tabular-nums">
                    03.
                  </span>
                )}
                Segments
              </h2>
              <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                {totalParts} {totalParts === 1 ? 'part' : 'parts'} · {copiedCount} copied ·{' '}
                {sheet.outputFormat.toUpperCase()}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={sheet.toggleCollapseAll}
                className={s.btnSecondary}
                title={allCollapsed ? 'Expand all parts' : 'Collapse all parts'}
              >
                {allCollapsed ? (
                  <ChevronsUpDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronsDownUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{allCollapsed ? 'Expand' : 'Collapse'}</span>
              </button>

              <button
                type="button"
                onClick={sheet.handleDownloadAllXlsx}
                className={s.btnSecondary}
                title="Download all parts as a multi-sheet Excel (.xlsx) workbook"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>All .xlsx</span>
              </button>

              <button
                type="button"
                onClick={sheet.handleDownloadAllTextBundle}
                aria-label="Download all parts as one text bundle"
                title="Download all parts in one file"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#ECEEF0] text-[#24282E] transition-colors hover:bg-[#E2E5E9] dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36]"
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>

              {copiedCount > 0 && !allCopied && (
                <button type="button" onClick={sheet.resetCopied} className={s.btnSecondary}>
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void sheet.handleCopyNext()}
                className={
                  allCopied
                    ? 'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[11px] bg-[#1F6B50] px-3.5 text-[12.5px] font-semibold text-[#F4FAF7] transition-colors hover:bg-[#195741] dark:bg-[#285E48] dark:text-[#EEF7F3]'
                    : s.btnPrimary
                }
              >
                {allCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Reset</span>
                  </>
                ) : (
                  <>
                    <CopyCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Copy next ({nextUncopied})</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Lossless verification strip */}
          <div
            className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-[14px] px-4 py-2.5 text-[12.5px] ${
              splitResult.isLossless
                ? 'bg-[#EAF2EE] text-[#1D4B3A] dark:bg-[#15241E] dark:text-[#98D2BA]'
                : 'bg-[#F5EBEB] text-[#7D2929] dark:bg-[#281818] dark:text-[#E8A5A5]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {splitResult.isLossless ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1F6B50] dark:text-[#6FC4A4]" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#943131] dark:text-[#E59595]" aria-hidden="true" />
              )}
              <span className="font-semibold">
                {splitResult.isLossless ? 'Lossless verified' : 'Check failed'}
              </span>
              <span className="opacity-40" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[12px] tabular-nums">
                {splitResult.reconstructedDataRows.toLocaleString()} /{' '}
                {splitResult.originalDataRows.toLocaleString()} rows ·{' '}
                {splitResult.reconstructedCellCount.toLocaleString()} cells
              </span>
            </div>
            <span className="text-[12px] font-medium tabular-nums">
              {splitResult.overLimitCount > 0
                ? `${splitResult.overLimitCount} over limit`
                : splitResult.skippedBlankRows > 0
                ? `${splitResult.skippedBlankRows} blank skipped`
                : sheet.repeatHeader && sheet.hasHeader
                ? 'Headers repeated'
                : 'Exact split'}
            </span>
          </div>
        </>
      )}

      {/* Split Part Cards */}
      <div className="space-y-3.5">
        {visibleChunkList.map((chunk) => {
          const isCopied = sheet.copiedIndices.has(chunk.index);
          const isRecent = sheet.recentCopiedIdx === chunk.index;
          const isCollapsed = sheet.collapsedIndices.has(chunk.index);
          const viewMode = sheet.partViewModes.get(chunk.index) ?? 'table';
          const previewChunkRows = chunk.dataRows.slice(0, 12);

          return (
            <article key={`${chunk.index}-${chunk.label}`} className={`overflow-hidden ${s.card}`}>
              <div className="flex flex-col gap-2.5 border-b border-black/[0.055] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => sheet.toggleCollapsePart(chunk.index)}
                  aria-expanded={!isCollapsed}
                  className="flex min-h-[38px] w-full min-w-0 items-center gap-2 overflow-hidden rounded-[10px] py-0.5 text-left sm:w-auto sm:flex-1"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[#6D737C] dark:text-[#8E95A0]">
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-150 ${
                        isCollapsed ? '-rotate-90' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <div className="truncate text-[13.5px] font-semibold text-[#141619] dark:text-[#F2F4F6]">
                      {chunk.label}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-[#666C75] tabular-nums dark:text-[#8E95A0]">
                      <span className="whitespace-nowrap">
                        {chunk.rowCount.toLocaleString()} {chunk.rowCount === 1 ? 'row' : 'rows'}
                      </span>
                      <span aria-hidden="true" className="opacity-45">
                        ·
                      </span>
                      <span className="whitespace-nowrap">
                        {chunk.charCount.toLocaleString()} chars
                      </span>
                      {chunk.isOverLimit && (
                        <>
                          <span aria-hidden="true" className="opacity-45">
                            ·
                          </span>
                          <span className="whitespace-nowrap font-medium text-[#8E5B17] dark:text-[#E4B675]">
                            Over limit
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex w-full shrink-0 items-center justify-between gap-2 pl-9 sm:w-auto sm:justify-end sm:gap-1.5 sm:pl-0">
                  <div className={`inline-flex shrink-0 ${s.segTrack}`}>
                    <button
                      type="button"
                      onClick={() => {
                        if (viewMode !== 'table') sheet.togglePartView(chunk.index);
                      }}
                      className={`${
                        compact ? 'min-h-[34px] px-2.5 text-[12px]' : 'min-h-[26px] px-2 text-[11.5px]'
                      } whitespace-nowrap rounded-[8px] font-medium transition-colors ${
                        viewMode === 'table' ? s.segActive : s.segIdle
                      }`}
                    >
                      Table
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (viewMode !== 'raw') sheet.togglePartView(chunk.index);
                      }}
                      className={`${
                        compact ? 'min-h-[34px] px-2.5 text-[12px]' : 'min-h-[26px] px-2 text-[11.5px]'
                      } whitespace-nowrap rounded-[8px] font-medium transition-colors ${
                        viewMode === 'raw' ? s.segActive : s.segIdle
                      }`}
                    >
                      Raw
                    </button>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 sm:gap-1.5">
                    <button
                      type="button"
                      onClick={() => sheet.handleDownloadChunk(chunk)}
                      aria-label={`Download ${chunk.label}`}
                      title={`Download ${getOutputExtension(sheet.outputFormat)}`}
                      className={`inline-flex shrink-0 items-center justify-center rounded-[10px] bg-[#ECEEF0] text-[#353B43] transition-colors hover:bg-[#E2E5E9] active:scale-[0.96] dark:bg-[#22252A] dark:text-[#CFD5DD] dark:hover:bg-[#2B2F36] ${
                        compact ? 'h-10 w-10' : 'h-8 w-8'
                      }`}
                    >
                      <Download className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void sheet.handleCopyChunk(chunk)}
                      className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-[12.5px] font-semibold transition-colors active:scale-[0.96] ${
                        compact ? 'h-10 min-w-[84px]' : 'h-8 min-w-[74px] text-[12px]'
                      } ${
                        isRecent
                          ? 'bg-[#1F6B50] text-[#F4FAF7] dark:bg-[#285E48] dark:text-[#EEF7F3]'
                          : isCopied
                          ? 'bg-[#E6EFEA] text-[#1D513E] dark:bg-[#192B24] dark:text-[#86CFAF]'
                          : 'bg-[#181A1D] text-[#F8F9FA] hover:bg-[#272A30] dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#DADEE3]'
                      }`}
                    >
                      {isCopied ? (
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{isCopied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {!isCollapsed &&
                (viewMode === 'table' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[12px]">
                      {chunk.hasRepeatedHeader && chunk.headers.length > 0 && (
                        <thead className="bg-[#F3F4F6] text-[#454B52] dark:bg-[#1D2024] dark:text-[#CBD1D9]">
                          <tr className="border-b border-black/[0.06] dark:border-white/[0.07]">
                            {chunk.headers.map((h, i) => (
                              <th
                                key={`${h}-${i}`}
                                className={`whitespace-nowrap px-3 py-1.5 font-semibold ${
                                  splitResult.numericColumns[i] ? 'text-right' : 'text-left'
                                }`}
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                      )}
                      <tbody className="divide-y divide-black/[0.045] dark:divide-white/[0.05]">
                        {previewChunkRows.map((row, rIdx) => (
                          <tr key={rIdx} className="h-8">
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className={`max-w-[200px] truncate px-3 py-1 ${
                                  splitResult.numericColumns[cIdx]
                                    ? 'text-right font-mono tabular-nums text-[#141619] dark:text-[#EAECEF]'
                                    : 'text-[#24282E] dark:text-[#D5D9DF]'
                                } ${cell === '' ? 'text-[#B4BAC2] dark:text-[#4E5560]' : ''}`}
                                title={cell}
                              >
                                {cell === '' ? '—' : cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {chunk.dataRows.length > previewChunkRows.length && (
                      <div className="border-t border-black/[0.055] px-3 py-1.5 text-[11.5px] text-[#6B717A] tabular-nums dark:border-white/[0.06] dark:text-[#868D97]">
                        +{chunk.dataRows.length - previewChunkRows.length} more rows included when copied or downloaded
                      </div>
                    )}
                  </div>
                ) : (
                  <pre
                    className={`max-h-[240px] overflow-auto px-4 py-3 text-[12px] leading-[1.55] text-[#222222] dark:text-[#DCDCDC] whitespace-pre ${
                      readingFont === 'mono' ? 'font-mono' : 'font-sans'
                    }`}
                  >
                    {chunk.formattedText.length > 6000
                      ? `${chunk.formattedText.slice(0, 6000)}\n… (${(
                          chunk.formattedText.length - 6000
                        ).toLocaleString()} more chars — copy or download for full content)`
                      : chunk.formattedText}
                  </pre>
                ))}
            </article>
          );
        })}

        {sheet.visibleParts < totalParts && (
          <div className="flex justify-center pt-1">
            <button type="button" onClick={sheet.showMoreParts} className={s.btnSecondary}>
              Show more ({totalParts - sheet.visibleParts} left)
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
