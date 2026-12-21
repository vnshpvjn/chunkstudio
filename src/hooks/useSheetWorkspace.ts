import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SAMPLE_CSV_FILENAME,
  SAMPLE_CSV_TEXT,
  buildSingleXlsxBlob,
  buildXlsxBlobFromChunks,
  extractSheetHeaderAndBody,
  formatSheetChunk,
  getDelimiterLabel,
  getOutputExtension,
  getOutputMimeType,
  parseSpreadsheetFile,
  parseTableText,
  splitWorkbook,
  type ParsedWorkbook,
  type SheetDelimiter,
  type SheetLimitUnit,
  type SheetOutputFormat,
  type SheetSplitChunk,
  type SheetSplitMode,
} from '../utils/sheetSplitter';
import { copyToClipboard, downloadBlobFile, downloadTextFile } from '../utils/clipboard';

export type DelimiterChoice = 'auto' | SheetDelimiter;

export const SHEET_INITIAL_VISIBLE_PARTS = 24;

export const SHEET_SPLIT_MODE_META: Array<{
  id: SheetSplitMode;
  label: string;
  description: string;
}> = [
  {
    id: 'rows',
    label: 'Rows',
    description: 'Split into fixed row counts for Excel, CSV, or batch imports.',
  },
  {
    id: 'group',
    label: 'Group by',
    description: 'Create one part per unique value in a chosen column.',
  },
  {
    id: 'equal',
    label: 'Equal parts',
    description: 'Divide data rows evenly into 2 to 50 balanced parts.',
  },
  {
    id: 'limit',
    label: 'Size limit',
    description: 'Pack complete rows under a character or byte cap without cutting cells.',
  },
  {
    id: 'sheet',
    label: 'By sheet',
    description: 'Export each worksheet tab of a workbook as its own separate part.',
  },
];

function sanitizeBaseName(fileName: string): string {
  const clean = fileName.trim();
  const dotIdx = clean.lastIndexOf('.');
  const raw = dotIdx > 0 ? clean.slice(0, dotIdx) : clean || 'sheet';
  return (
    raw
      .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[.-]+|[.-]+$/g, '') || 'sheet'
  );
}

function sanitizePartFileSegment(label: string, index: number): string {
  return (
    label
      .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[.-]+|[.-]+$/g, '')
      .toLowerCase()
      .slice(0, 48) || `part-${index}`
  );
}

interface UseSheetWorkspaceOptions {
  onSaveToHistory?: (csvText: string, fileName: string) => void;
  onAnnounce?: (message: string) => void;
}

export function useSheetWorkspace({ onSaveToHistory, onAnnounce }: UseSheetWorkspaceOptions) {
  const [pasteText, setPasteText] = useState('');
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [activeSheetIndex, setActiveSheetIndex] = useState(0);
  const [delimiterChoice, setDelimiterChoice] = useState<DelimiterChoice>('auto');
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Split & table controls
  const [mode, setMode] = useState<SheetSplitMode>('rows');
  const [rowsPerPart, setRowsPerPart] = useState(10);
  const [rowsInput, setRowsInput] = useState('10');
  const [equalParts, setEqualParts] = useState(3);
  const [equalInput, setEqualInput] = useState('3');
  const [groupByColumn, setGroupByColumn] = useState(0);
  const [maxLimit, setMaxLimit] = useState(25000);
  const [limitInput, setLimitInput] = useState('25000');
  const [limitUnit, setLimitUnit] = useState<SheetLimitUnit>('chars');
  const [hasHeader, setHasHeader] = useState(true);
  const [headerRowNumber, setHeaderRowNumber] = useState(1);
  const [repeatHeader, setRepeatHeader] = useState(true);
  const [includedColumns, setIncludedColumns] = useState<number[]>([]);
  const [showColumnPicker, setShowColumnPicker] = useState(false);
  const [skipBlankRows, setSkipBlankRows] = useState(false);
  const [outputFormat, setOutputFormat] = useState<SheetOutputFormat>('csv');
  const [includeBom, setIncludeBom] = useState(true);
  const [partNamePattern, setPartNamePattern] = useState('Part');

  // Output UI state
  const [copiedIndices, setCopiedIndices] = useState<Set<number>>(() => new Set());
  const [recentCopiedIdx, setRecentCopiedIdx] = useState<number | null>(null);
  const [collapsedIndices, setCollapsedIndices] = useState<Set<number>>(() => new Set());
  const [partViewModes, setPartViewModes] = useState<Map<number, 'table' | 'raw'>>(() => new Map());
  const [visibleParts, setVisibleParts] = useState(SHEET_INITIAL_VISIBLE_PARTS);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const copyTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const announce = useCallback(
    (msg: string) => {
      onAnnounce?.(msg);
    },
    [onAnnounce]
  );

  const applyParsedWorkbook = useCallback((parsed: ParsedWorkbook, rawText?: string) => {
    setWorkbook(parsed);
    setActiveSheetIndex(0);
    setHeaderRowNumber(1);
    setIncludedColumns([]);
    setGroupByColumn(0);
    setCopiedIndices(new Set());
    setRecentCopiedIdx(null);
    setCollapsedIndices(new Set());
    setVisibleParts(SHEET_INITIAL_VISIBLE_PARTS);
    setPreviewExpanded(false);
    setLoadError(null);
    setPasteText(rawText !== undefined ? rawText : '');
    setMode((prev) => {
      if (parsed.sheets.length > 1) return 'sheet';
      if (prev === 'sheet') return 'rows';
      return prev;
    });
  }, []);

  const loadSpreadsheetFile = useCallback(
    async (file: File): Promise<boolean> => {
      if (file.size > 15 * 1024 * 1024) {
        setLoadError('File exceeds 15 MB limit.');
        return false;
      }
      setIsLoadingFile(true);
      setLoadError(null);
      try {
        const parsed = await parseSpreadsheetFile(file);
        if (parsed.sheets.length === 0 || parsed.sheets.every((s) => s.rows.length === 0)) {
          setLoadError('No table rows found in this file.');
          return false;
        }
        setDelimiterChoice('auto');
        applyParsedWorkbook(parsed, parsed.rawTextPreview);
        const totalRows = parsed.sheets[0]?.rows.length ?? 0;
        announce(
          `Loaded ${file.name} with ${parsed.sheets.length} ${
            parsed.sheets.length === 1 ? 'sheet' : 'sheets'
          } and ${totalRows} rows.`
        );
        return true;
      } catch {
        setLoadError(
          'Unable to read spreadsheet. Verify the file is a valid Excel, ODS, CSV, or TSV file.'
        );
        return false;
      } finally {
        setIsLoadingFile(false);
      }
    },
    [announce, applyParsedWorkbook]
  );

  const syncFromText = useCallback(
    (value: string, fileName = '', options?: { keepDelimiter?: boolean }) => {
      setPasteText(value);
      setLoadError(null);
      if (!value.trim()) {
        setWorkbook(null);
        setIncludedColumns([]);
        setActiveSheetIndex(0);
        return;
      }
      const nextDelim = options?.keepDelimiter ? delimiterChoice : 'auto';
      if (!options?.keepDelimiter) setDelimiterChoice('auto');
      const override = nextDelim === 'auto' ? undefined : nextDelim;
      const parsed = parseTableText(value, fileName, override);
      setWorkbook(parsed);
      setActiveSheetIndex(0);
      setHeaderRowNumber(1);
      setIncludedColumns([]);
      setGroupByColumn(0);
      setCopiedIndices(new Set());
      setRecentCopiedIdx(null);
      setCollapsedIndices(new Set());
      setVisibleParts(SHEET_INITIAL_VISIBLE_PARTS);
      setMode((prev) => {
        if (parsed.sheets.length > 1) return 'sheet';
        if (prev === 'sheet') return 'rows';
        return prev;
      });
    },
    [delimiterChoice]
  );

  const handlePasteChange = useCallback(
    (value: string, fileName?: string) => {
      setPasteText(value);
      setLoadError(null);
      if (!value.trim()) {
        setWorkbook(null);
        setIncludedColumns([]);
        return;
      }
      const override = delimiterChoice === 'auto' ? undefined : delimiterChoice;
      const parsed = parseTableText(value, fileName ?? workbook?.fileName ?? '', override);
      setWorkbook(parsed);
      setActiveSheetIndex(0);
      setCopiedIndices(new Set());
      setCollapsedIndices(new Set());
      setVisibleParts(SHEET_INITIAL_VISIBLE_PARTS);
    },
    [delimiterChoice, workbook?.fileName]
  );

  const handleDelimiterChange = useCallback(
    (choice: DelimiterChoice) => {
      setDelimiterChoice(choice);
      const source = pasteText || workbook?.rawTextPreview;
      if (!source || !source.trim()) return;
      const override = choice === 'auto' ? undefined : choice;
      const parsed = parseTableText(source, workbook?.fileName || '', override);
      setWorkbook(parsed);
      setActiveSheetIndex(0);
      setIncludedColumns([]);
      setGroupByColumn(0);
      setCopiedIndices(new Set());
    },
    [pasteText, workbook?.fileName, workbook?.rawTextPreview]
  );

  const loadSampleSheet = useCallback(() => {
    setDelimiterChoice('auto');
    const parsed = parseTableText(SAMPLE_CSV_TEXT, SAMPLE_CSV_FILENAME);
    applyParsedWorkbook(parsed, SAMPLE_CSV_TEXT);
    setMode('group');
    setGroupByColumn(2); // Region column
    setHasHeader(true);
    setRepeatHeader(true);
    setOutputFormat('csv');
    announce('Loaded sample Q4_Sales_Regions.csv grouped by Region.');
  }, [announce, applyParsedWorkbook]);

  const clearSheet = useCallback(() => {
    setPasteText('');
    setWorkbook(null);
    setActiveSheetIndex(0);
    setHeaderRowNumber(1);
    setIncludedColumns([]);
    setGroupByColumn(0);
    setCopiedIndices(new Set());
    setRecentCopiedIdx(null);
    setCollapsedIndices(new Set());
    setLoadError(null);
    setShowColumnPicker(false);
    setPreviewExpanded(false);
    setDelimiterChoice('auto');
  }, []);

  const selectSheetTab = useCallback((idx: number) => {
    setActiveSheetIndex(idx);
    setIncludedColumns([]);
    setGroupByColumn(0);
    setHeaderRowNumber(1);
  }, []);

  const activeSheet = useMemo(() => {
    if (!workbook || workbook.sheets.length === 0) return null;
    const idx = Math.min(Math.max(0, activeSheetIndex), workbook.sheets.length - 1);
    return workbook.sheets[idx];
  }, [workbook, activeSheetIndex]);

  const rawSheetMeta = useMemo(() => {
    if (!activeSheet) {
      return {
        rawHeaders: [] as string[],
        allColIndices: [] as number[],
        activeColIndices: [] as number[],
        headers: [] as string[],
        bodyRows: [] as string[][],
        numericColumns: [] as boolean[],
        duplicateHeaders: [] as string[],
      };
    }
    const extracted = extractSheetHeaderAndBody(activeSheet, {
      hasHeader,
      headerRowIndex: Math.max(0, headerRowNumber - 1),
      skipBlankRows,
      includedColumns,
    });
    return {
      rawHeaders: extracted.rawHeaders,
      allColIndices: Array.from({ length: activeSheet.colCount }, (_, i) => i),
      activeColIndices: extracted.activeColIndices,
      headers: extracted.headers,
      bodyRows: extracted.bodyRows,
      numericColumns: extracted.numericColumns,
      duplicateHeaders: extracted.duplicateHeaders,
    };
  }, [activeSheet, hasHeader, headerRowNumber, skipBlankRows, includedColumns]);

  const splitResult = useMemo(() => {
    return splitWorkbook(workbook, activeSheetIndex, {
      mode,
      rowsPerPart,
      equalParts,
      groupByColumn,
      maxLimit,
      limitUnit,
      hasHeader,
      headerRowIndex: Math.max(0, headerRowNumber - 1),
      repeatHeader,
      includedColumns,
      skipBlankRows,
      outputFormat,
      includeBom,
      partNamePattern,
    });
  }, [
    workbook,
    activeSheetIndex,
    mode,
    rowsPerPart,
    equalParts,
    groupByColumn,
    maxLimit,
    limitUnit,
    hasHeader,
    headerRowNumber,
    repeatHeader,
    includedColumns,
    skipBlankRows,
    outputFormat,
    includeBom,
    partNamePattern,
  ]);

  useEffect(() => {
    setCopiedIndices(new Set());
    setRecentCopiedIdx(null);
    setVisibleParts(SHEET_INITIAL_VISIBLE_PARTS);
  }, [
    workbook,
    activeSheetIndex,
    mode,
    rowsPerPart,
    equalParts,
    groupByColumn,
    maxLimit,
    limitUnit,
    hasHeader,
    headerRowNumber,
    repeatHeader,
    includedColumns,
    skipBlankRows,
    outputFormat,
    partNamePattern,
  ]);

  const toggleColumnIncluded = useCallback(
    (colIdx: number) => {
      if (!activeSheet) return;
      const current =
        includedColumns.length > 0
          ? includedColumns
          : Array.from({ length: activeSheet.colCount }, (_, i) => i);
      const exists = current.includes(colIdx);
      if (exists) {
        if (current.length <= 1) return;
        const next = current.filter((c) => c !== colIdx);
        setIncludedColumns(next);
        if (groupByColumn >= next.length) setGroupByColumn(0);
      } else {
        const next = [...current, colIdx].sort((a, b) => a - b);
        setIncludedColumns(next.length === activeSheet.colCount ? [] : next);
      }
    },
    [activeSheet, groupByColumn, includedColumns]
  );

  const handleCopyChunk = useCallback(
    async (chunk: SheetSplitChunk) => {
      const ok = await copyToClipboard(chunk.formattedText);
      if (!ok) return;
      setCopiedIndices((prev) => {
        const next = new Set(prev);
        next.add(chunk.index);
        return next;
      });
      setRecentCopiedIdx(chunk.index);
      announce(`Copied ${chunk.label}.`);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setRecentCopiedIdx(null), 1800);
    },
    [announce]
  );

  const handleCopyNext = useCallback(async () => {
    const nextChunk = splitResult.chunks.find((c) => !copiedIndices.has(c.index));
    if (!nextChunk) {
      setCopiedIndices(new Set());
      setRecentCopiedIdx(null);
      announce('Reset copied progress.');
      return;
    }
    if (nextChunk.index > visibleParts) {
      setVisibleParts(Math.min(splitResult.chunks.length, nextChunk.index + 8));
    }
    await handleCopyChunk(nextChunk);
  }, [announce, copiedIndices, handleCopyChunk, splitResult.chunks, visibleParts]);

  const handleDownloadChunk = useCallback(
    (chunk: SheetSplitChunk) => {
      const base = sanitizeBaseName(workbook?.fileName || activeSheet?.name || 'sheet');
      const seg = sanitizePartFileSegment(chunk.label, chunk.index);
      const ext = getOutputExtension(outputFormat);
      const fileName = `${base}-${seg}${ext}`;

      if (outputFormat === 'xlsx') {
        const blob = buildSingleXlsxBlob(chunk, hasHeader);
        downloadBlobFile(fileName, blob);
      } else {
        const prefix = outputFormat === 'csv' && includeBom ? '\uFEFF' : '';
        downloadTextFile(
          fileName,
          `${prefix}${chunk.formattedText}`,
          getOutputMimeType(outputFormat)
        );
      }
      announce(`Downloaded ${fileName}.`);
    },
    [activeSheet?.name, announce, hasHeader, includeBom, outputFormat, workbook?.fileName]
  );

  const handleDownloadAllXlsx = useCallback(() => {
    if (splitResult.chunks.length === 0) return;
    const base = sanitizeBaseName(workbook?.fileName || activeSheet?.name || 'sheet');
    const blob = buildXlsxBlobFromChunks(splitResult.chunks, hasHeader);
    downloadBlobFile(`${base}-split-${splitResult.chunks.length}-sheets.xlsx`, blob);
    announce(`Downloaded Excel workbook with ${splitResult.chunks.length} sheets.`);
  }, [activeSheet?.name, announce, hasHeader, splitResult.chunks, workbook?.fileName]);

  const handleDownloadAllTextBundle = useCallback(() => {
    if (splitResult.chunks.length === 0) return;
    const base = sanitizeBaseName(workbook?.fileName || activeSheet?.name || 'sheet');
    const ext = outputFormat === 'xlsx' ? '.csv' : getOutputExtension(outputFormat);
    const prefix =
      (outputFormat === 'csv' || outputFormat === 'xlsx') && includeBom ? '\uFEFF' : '';
    const bundle = splitResult.chunks
      .map((chunk) => `===== ${chunk.label} (${chunk.rowCount} rows) =====\n${chunk.formattedText}`)
      .join('\n\n');
    downloadTextFile(`${base}-all-parts${ext === '.json' ? '.txt' : ext}`, `${prefix}${bundle}`);
    announce(`Downloaded all ${splitResult.chunks.length} parts.`);
  }, [activeSheet?.name, announce, includeBom, outputFormat, splitResult.chunks, workbook?.fileName]);

  const handleSaveCsvHistory = useCallback(() => {
    if (!activeSheet || !onSaveToHistory) return;
    const csv = formatSheetChunk(
      hasHeader ? rawSheetMeta.headers : null,
      rawSheetMeta.bodyRows,
      'csv',
      rawSheetMeta.headers.length
    );
    const name = workbook?.fileName || `${activeSheet.name}.csv`;
    onSaveToHistory(csv, name);
    setSavedNotice(true);
    announce(`Saved ${name} to History.`);
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => setSavedNotice(false), 2200);
  }, [activeSheet, announce, hasHeader, onSaveToHistory, rawSheetMeta.bodyRows, rawSheetMeta.headers, workbook?.fileName]);

  const togglePartView = useCallback((index: number) => {
    setPartViewModes((prev) => {
      const next = new Map(prev);
      const current = next.get(index) ?? 'table';
      next.set(index, current === 'table' ? 'raw' : 'table');
      return next;
    });
  }, []);

  const toggleCollapsePart = useCallback((index: number) => {
    setCollapsedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }, []);

  const toggleCollapseAll = useCallback(() => {
    setCollapsedIndices((prev) =>
      splitResult.chunks.length > 0 && prev.size >= splitResult.chunks.length
        ? new Set()
        : new Set(splitResult.chunks.map((c) => c.index))
    );
  }, [splitResult.chunks]);

  const resetCopied = useCallback(() => {
    setCopiedIndices(new Set());
    setRecentCopiedIdx(null);
    announce('Reset copied progress.');
  }, [announce]);

  const showMoreParts = useCallback(() => {
    setVisibleParts((prev) => Math.min(splitResult.chunks.length, prev + 24));
  }, [splitResult.chunks.length]);

  const totalParts = splitResult.chunks.length;
  const copiedCount = copiedIndices.size;
  const allCopied = totalParts > 0 && copiedCount >= totalParts;
  const allCollapsed = totalParts > 0 && collapsedIndices.size >= totalParts;
  const nextUncopied = splitResult.chunks.find((c) => !copiedIndices.has(c.index))?.index ?? null;
  const activeModeMeta = SHEET_SPLIT_MODE_META.find((m) => m.id === mode) ?? SHEET_SPLIT_MODE_META[0];
  const isBinarySource =
    workbook?.format === 'xlsx' || workbook?.format === 'xls' || workbook?.format === 'ods';
  const hasData = Boolean(activeSheet && activeSheet.rows.length > 0);
  const formatLabel = workbook
    ? getDelimiterLabel(workbook.detectedDelimiter, workbook.format)
    : 'Spreadsheet / Table';

  return {
    pasteText,
    workbook,
    activeSheet,
    activeSheetIndex,
    delimiterChoice,
    isLoadingFile,
    loadError,
    isBinarySource,
    hasData,
    formatLabel,

    mode,
    setMode,
    activeModeMeta,
    rowsPerPart,
    setRowsPerPart,
    rowsInput,
    setRowsInput,
    equalParts,
    setEqualParts,
    equalInput,
    setEqualInput,
    groupByColumn,
    setGroupByColumn,
    maxLimit,
    setMaxLimit,
    limitInput,
    setLimitInput,
    limitUnit,
    setLimitUnit,
    hasHeader,
    setHasHeader,
    headerRowNumber,
    setHeaderRowNumber,
    repeatHeader,
    setRepeatHeader,
    includedColumns,
    setIncludedColumns,
    showColumnPicker,
    setShowColumnPicker,
    skipBlankRows,
    setSkipBlankRows,
    outputFormat,
    setOutputFormat,
    includeBom,
    setIncludeBom,
    partNamePattern,
    setPartNamePattern,

    rawSheetMeta,
    splitResult,
    copiedIndices,
    recentCopiedIdx,
    collapsedIndices,
    partViewModes,
    visibleParts,
    previewExpanded,
    setPreviewExpanded,
    savedNotice,
    totalParts,
    copiedCount,
    allCopied,
    allCollapsed,
    nextUncopied,

    loadSpreadsheetFile,
    syncFromText,
    handlePasteChange,
    handleDelimiterChange,
    loadSampleSheet,
    clearSheet,
    selectSheetTab,
    toggleColumnIncluded,
    handleCopyChunk,
    handleCopyNext,
    handleDownloadChunk,
    handleDownloadAllXlsx,
    handleDownloadAllTextBundle,
    handleSaveCsvHistory,
    togglePartView,
    toggleCollapsePart,
    toggleCollapseAll,
    resetCopied,
    showMoreParts,
  };
}

export type SheetWorkspaceState = ReturnType<typeof useSheetWorkspace>;
