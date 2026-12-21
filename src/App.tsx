import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  CopyCheck,
  Download,
  FilePlus2,
  FileText,
  Moon,
  MoreHorizontal,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  LIMIT_PRESETS,
  SAMPLE_TEXT,
  SPLIT_MODES,
} from './data/presetsAndSamples';
import { GITHUB_REPO_STORAGE_KEY } from './data/appConfig';
import {
  computeChecksum,
  countLinesFast,
  countWordsFast,
  getUtf8ByteLength,
  splitTextLossless,
  type BreakStrictness,
  type DelimiterPlacement,
  type LimitUnit,
  type SplitChunk,
  type SplitMode,
} from './utils/losslessSplitter';
import { copyToClipboard, downloadTextFile } from './utils/clipboard';
import { decodeBytesAuto } from './utils/textEncoding';
import {
  clearAllHistory,
  clearArchivedHistory,
  clearBrowserCookies,
  createHistoryId,
  deleteHistoryEntries,
  deriveHistoryTitle,
  getAllHistoryEntries,
  saveHistoryEntry,
  setHistoryArchived,
  type HistoryEntry,
  type HistorySettingsSnapshot,
  type HistorySourceType,
} from './utils/historyStore';
import { SegmentCard } from './components/SegmentCard';
import { GuideAndFaq } from './components/GuideAndFaq';
import { UpdateModal } from './components/UpdateModal';
import { BrandIcon } from './components/BrandIcon';
import { MobileNavBar, type AppTab } from './components/MobileNavBar';
import {
  MobileMenuSheet,
  MobilePartsView,
  MobileSourceView,
} from './components/MobileWorkspace';
import { RulesPanel } from './components/RulesPanel';
import { TabletSidebar } from './components/TabletSidebar';
import { HistoryView } from './components/HistoryView';
import { SheetPartsPanel, SheetRulesPanel, SheetSourcePanel } from './components/SheetPanels';
import { useSheetWorkspace } from './hooks/useSheetWorkspace';
import {
  SPREADSHEET_BINARY_RE,
  detectShouldUseSheetMode,
  detectTextContentLabel,
} from './utils/sheetSplitter';
import { useViewportMode } from './hooks/useViewportMode';

const INITIAL_VISIBLE_SEGMENTS = 30;
const VISIBLE_INCREMENT = 30;
const THEME_STORAGE_KEY = 'chunkstudio_theme';
const FONT_STORAGE_KEY = 'chunkstudio_reading_font';
const PREFS_STORAGE_KEY = 'chunkstudio_prefs_v1';
const FIRST_LAUNCH_STORAGE_KEY = 'chunkstudio_first_launch_done';
const SUPPORTED_EXTENSIONS = '.txt,.md,.markdown,.py,.ts,.tsx,.js,.jsx,.json,.srt,.vtt,.csv,.tsv,.xlsx,.xls,.ods,.html,.htm,.log';

interface SavedSplitPrefs {
  mode: SplitMode;
  unit: LimitUnit;
  maxLimit: number;
  overlapChars: number;
  breakStrictness: BreakStrictness;
  includeFileHeader: boolean;
  includeFileNameInHeader: boolean;
  splitNamePattern: string;
  addChatWrapper: boolean;
  autoRepairFences: boolean;
}

const VALID_MODES = new Set<string>(SPLIT_MODES.map((m) => m.id));

function loadSavedPrefs(): Partial<SavedSplitPrefs> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<SavedSplitPrefs>;
    const out: Partial<SavedSplitPrefs> = {};
    if (typeof parsed.mode === 'string' && VALID_MODES.has(parsed.mode)) {
      out.mode = parsed.mode as SplitMode;
    }
    if (parsed.unit === 'chars' || parsed.unit === 'bytes') {
      out.unit = parsed.unit;
    }
    if (typeof parsed.maxLimit === 'number' && Number.isFinite(parsed.maxLimit)) {
      out.maxLimit = Math.min(500000, Math.max(100, Math.round(parsed.maxLimit)));
    }
    if (typeof parsed.overlapChars === 'number' && Number.isFinite(parsed.overlapChars)) {
      out.overlapChars = Math.max(0, Math.round(parsed.overlapChars));
    }
    if (parsed.breakStrictness === 'natural' || parsed.breakStrictness === 'tight') {
      out.breakStrictness = parsed.breakStrictness;
    }
    if (typeof parsed.includeFileHeader === 'boolean') {
      out.includeFileHeader = parsed.includeFileHeader;
    }
    if (typeof parsed.includeFileNameInHeader === 'boolean') {
      out.includeFileNameInHeader = parsed.includeFileNameInHeader;
    }
    if (typeof parsed.splitNamePattern === 'string') {
      out.splitNamePattern = parsed.splitNamePattern;
    }
    if (typeof parsed.addChatWrapper === 'boolean') {
      out.addChatWrapper = parsed.addChatWrapper;
    }
    if (typeof parsed.autoRepairFences === 'boolean') {
      out.autoRepairFences = parsed.autoRepairFences;
    }
    return out;
  } catch {
    return {};
  }
}

function getInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getInitialFont(): 'mono' | 'sans' {
  if (typeof window === 'undefined') return 'mono';
  try {
    const stored = window.localStorage.getItem(FONT_STORAGE_KEY);
    return stored === 'sans' || stored === 'mono' ? stored : 'mono';
  } catch {
    return 'mono';
  }
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [hasExplicitTheme, setHasExplicitTheme] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      return stored === 'light' || stored === 'dark';
    } catch {
      return false;
    }
  });
  const [readingFont, setReadingFont] = useState<'mono' | 'sans'>(getInitialFont);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const viewport = useViewportMode();
  const [activeTab, setActiveTab] = useState<AppTab>('source');
  const [desktopView, setDesktopView] = useState<'workspace' | 'history'>('workspace');
  const [sourceKindMode, setSourceKindMode] = useState<'auto' | 'text' | 'sheet'>('auto');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Show sample data ONLY once on very first install; every reopen starts blank & ready
  const isFirstLaunchRef = useRef<boolean | null>(null);
  if (isFirstLaunchRef.current === null) {
    if (typeof window === 'undefined') {
      isFirstLaunchRef.current = false;
    } else {
      try {
        const seen = window.localStorage.getItem(FIRST_LAUNCH_STORAGE_KEY) === '1';
        isFirstLaunchRef.current = !seen;
        if (!seen) {
          window.localStorage.setItem(FIRST_LAUNCH_STORAGE_KEY, '1');
        }
      } catch {
        isFirstLaunchRef.current = false;
      }
    }
  }
  const initialSample = isFirstLaunchRef.current === true;

  // Source text & debounced mirror for low-CPU typing on 250k+ char docs
  const [sourceText, setSourceText] = useState<string>(initialSample ? SAMPLE_TEXT : '');
  const [debouncedText, setDebouncedText] = useState<string>(initialSample ? SAMPLE_TEXT : '');
  const [sourceFileName, setSourceFileName] = useState<string>(
    initialSample ? 'documentation-guide.md' : ''
  );
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Offline History state (IndexedDB)
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const [undoEntry, setUndoEntry] = useState<HistoryEntry | null>(null);
  const activeHistoryIdRef = useRef<string | null>(null);
  const activeSourceTypeRef = useRef<HistorySourceType>(initialSample ? 'sample' : 'paste');
  const undoTimerRef = useRef<number | null>(null);
  const skipNextAutoSaveRef = useRef<boolean>(false);

  // Split configuration (restored from localStorage if available)
  const initialPrefs = useMemo(() => loadSavedPrefs(), []);
  const [mode, setMode] = useState<SplitMode>(initialPrefs.mode ?? 'all');
  const [unit, setUnit] = useState<LimitUnit>(initialPrefs.unit ?? 'chars');
  const [maxLimit, setMaxLimit] = useState<number>(initialPrefs.maxLimit ?? 1200);
  const [limitInput, setLimitInput] = useState<string>(String(initialPrefs.maxLimit ?? 1200));
  const [customDelimiter, setCustomDelimiter] = useState<string>('---');
  const [delimiterPlacement, setDelimiterPlacement] = useState<DelimiterPlacement>('end');
  const [packToLimit, setPackToLimit] = useState<boolean>(false);
  const [headingMaxLevel, setHeadingMaxLevel] = useState<1 | 2 | 3>(2);
  const [equalParts, setEqualParts] = useState<number>(3);
  const [equalPartsInput, setEqualPartsInput] = useState<string>('3');
  const [linesPerChunk, setLinesPerChunk] = useState<number>(100);
  const [linesInput, setLinesInput] = useState<string>('100');
  const [overlapChars, setOverlapChars] = useState<number>(initialPrefs.overlapChars ?? 0);
  const [breakStrictness, setBreakStrictness] = useState<BreakStrictness>(
    initialPrefs.breakStrictness ?? 'natural'
  );
  const [includeFileHeader, setIncludeFileHeader] = useState<boolean>(
    initialPrefs.includeFileHeader ?? true
  );
  const [includeFileNameInHeader, setIncludeFileNameInHeader] = useState<boolean>(
    initialPrefs.includeFileNameInHeader ?? true
  );
  const [splitNamePattern, setSplitNamePattern] = useState<string>(
    initialPrefs.splitNamePattern ?? 'Part'
  );
  const [addChatWrapper, setAddChatWrapper] = useState<boolean>(
    initialPrefs.addChatWrapper ?? false
  );
  const [autoRepairFences, setAutoRepairFences] = useState<boolean>(
    initialPrefs.autoRepairFences ?? false
  );

  // Output UI state
  const [copiedIndices, setCopiedIndices] = useState<Set<number>>(() => new Set());
  const [recentlyCopiedIndex, setRecentlyCopiedIndex] = useState<number | null>(null);
  const [collapsedIndices, setCollapsedIndices] = useState<Set<number>>(() => new Set());
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_SEGMENTS);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cardRefs = useRef<Map<number, HTMLElement>>(new Map());
  const copyTimerRef = useRef<number | null>(null);
  const isFirstDebounceRef = useRef(true);

  // Sync Tailwind v4 class-based dark mode on <html> and respect native OS scheme until toggled
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (hasExplicitTheme) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      } catch {
        // Ignore storage errors in restricted contexts
      }
    }
  }, [theme, hasExplicitTheme]);

  useEffect(() => {
    if (hasExplicitTheme || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setTheme(e.matches ? 'dark' : 'light');
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, [hasExplicitTheme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FONT_STORAGE_KEY, readingFont);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [readingFont]);

  useEffect(() => {
    try {
      const payload: SavedSplitPrefs = {
        mode,
        unit,
        maxLimit,
        overlapChars,
        breakStrictness,
        includeFileHeader,
        includeFileNameInHeader,
        splitNamePattern,
        addChatWrapper,
        autoRepairFences,
      };
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [
    mode,
    unit,
    maxLimit,
    overlapChars,
    breakStrictness,
    includeFileHeader,
    includeFileNameInHeader,
    splitNamePattern,
    addChatWrapper,
    autoRepairFences,
  ]);

  // Debounce text updates by 200ms so typing stays responsive even on massive pastes
  useEffect(() => {
    if (isFirstDebounceRef.current) {
      isFirstDebounceRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedText(sourceText);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [sourceText]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  // Load offline History entries once on mount; seed first-launch sample into history once
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const existing = await getAllHistoryEntries();
      if (cancelled) return;
      if (initialSample && existing.length === 0) {
        const now = Date.now();
        const seeded: HistoryEntry = {
          id: createHistoryId(),
          title: 'documentation-guide.md',
          fileName: 'documentation-guide.md',
          content: SAMPLE_TEXT,
          checksum: computeChecksum(SAMPLE_TEXT),
          charCount: SAMPLE_TEXT.length,
          byteCount: getUtf8ByteLength(SAMPLE_TEXT),
          wordCount: countWordsFast(SAMPLE_TEXT),
          lineCount: countLinesFast(SAMPLE_TEXT),
          partsCount: splitTextLossless(SAMPLE_TEXT, {
            maxLimit: initialPrefs.maxLimit ?? 1200,
            mode: initialPrefs.mode ?? 'all',
            unit: initialPrefs.unit ?? 'chars',
            addChatWrapper: initialPrefs.addChatWrapper ?? false,
            autoRepairFences: initialPrefs.autoRepairFences ?? false,
            customDelimiter: '---',
            delimiterPlacement: 'end',
            packToLimit: false,
            headingMaxLevel: 2,
            equalParts: 3,
            linesPerChunk: 100,
            overlapChars: initialPrefs.overlapChars ?? 0,
            breakStrictness: initialPrefs.breakStrictness ?? 'natural',
            sourceFileName: 'documentation-guide.md',
            includeFileHeader: initialPrefs.includeFileHeader ?? true,
            includeFileNameInHeader: initialPrefs.includeFileNameInHeader ?? true,
            splitNamePattern: initialPrefs.splitNamePattern ?? 'Part',
          }).chunks.length,
          sourceType: 'sample',
          settings: {
            mode: initialPrefs.mode ?? 'all',
            unit: initialPrefs.unit ?? 'chars',
            maxLimit: initialPrefs.maxLimit ?? 1200,
            overlapChars: initialPrefs.overlapChars ?? 0,
            breakStrictness: initialPrefs.breakStrictness ?? 'natural',
            equalParts: 3,
            linesPerChunk: 100,
            customDelimiter: '---',
            delimiterPlacement: 'end',
            headingMaxLevel: 2,
            packToLimit: false,
            includeFileHeader: initialPrefs.includeFileHeader ?? true,
            includeFileNameInHeader: initialPrefs.includeFileNameInHeader ?? true,
            splitNamePattern: initialPrefs.splitNamePattern ?? 'Part',
            addChatWrapper: initialPrefs.addChatWrapper ?? false,
            autoRepairFences: initialPrefs.autoRepairFences ?? false,
          },
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        const updated = await saveHistoryEntry(seeded);
        if (cancelled) return;
        activeHistoryIdRef.current = seeded.id;
        setActiveHistoryId(seeded.id);
        setHistoryEntries(updated);
      } else {
        setHistoryEntries(existing);
      }
      setHistoryReady(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const splitResult = useMemo(() => {
    return splitTextLossless(debouncedText, {
      maxLimit,
      mode,
      unit,
      addChatWrapper,
      autoRepairFences,
      customDelimiter,
      delimiterPlacement,
      packToLimit,
      headingMaxLevel,
      equalParts,
      linesPerChunk,
      overlapChars,
      breakStrictness,
      sourceFileName,
      includeFileHeader,
      includeFileNameInHeader,
      splitNamePattern,
    });
  }, [
    debouncedText,
    maxLimit,
    mode,
    unit,
    addChatWrapper,
    autoRepairFences,
    customDelimiter,
    delimiterPlacement,
    packToLimit,
    headingMaxLevel,
    equalParts,
    linesPerChunk,
    overlapChars,
    breakStrictness,
    sourceFileName,
    includeFileHeader,
    includeFileNameInHeader,
    splitNamePattern,
  ]);

  const isCalculating = sourceText !== debouncedText;

  const liveInputStats = useMemo(() => {
    if (!sourceText) {
      return { chars: 0, bytes: 0, words: 0, lines: 0 };
    }
    if (sourceText === debouncedText) {
      return {
        chars: splitResult.originalCharCount,
        bytes: splitResult.originalByteCount,
        words: splitResult.originalWordCount,
        lines: splitResult.originalLineCount,
      };
    }
    return {
      chars: sourceText.length,
      bytes: getUtf8ByteLength(sourceText),
      words: countWordsFast(sourceText),
      lines: countLinesFast(sourceText),
    };
  }, [sourceText, debouncedText, splitResult]);

  // Reset copied indicators when segment composition changes
  useEffect(() => {
    setCopiedIndices(new Set());
    setRecentlyCopiedIndex(null);
    setVisibleCount(INITIAL_VISIBLE_SEGMENTS);
  }, [
    debouncedText,
    maxLimit,
    mode,
    unit,
    addChatWrapper,
    autoRepairFences,
    customDelimiter,
    delimiterPlacement,
    packToLimit,
    headingMaxLevel,
    equalParts,
    linesPerChunk,
    overlapChars,
    breakStrictness,
    sourceFileName,
    includeFileHeader,
    includeFileNameInHeader,
    splitNamePattern,
  ]);

  const activePresetId = useMemo(() => {
    const match = LIMIT_PRESETS.find((p) => p.limit === maxLimit && p.unit === unit);
    return match ? match.id : null;
  }, [maxLimit, unit]);

  const activeModeMeta = useMemo(() => {
    return SPLIT_MODES.find((m) => m.id === mode) ?? SPLIT_MODES[0];
  }, [mode]);

  const fenceModeAvailable = mode === 'all' || mode === 'code';
  const isSmartLimitMode =
    mode === 'all' ||
    mode === 'code' ||
    mode === 'markdown' ||
    mode === 'script' ||
    mode === 'normal' ||
    mode === 'structured' ||
    mode === 'srt';
  const isStructuralMode = !isSmartLimitMode;
  const limitControlsNote = isStructuralMode && !packToLimit && (mode === 'paragraph' || mode === 'heading' || mode === 'delimiter' || mode === 'lines' || mode === 'equal');

  const handleSelectPreset = (presetLimit: number, presetUnit: LimitUnit) => {
    setMaxLimit(presetLimit);
    setLimitInput(String(presetLimit));
    setUnit(presetUnit);
    if (mode === 'lines' || mode === 'equal') {
      setMode('all');
    }
  };

  const handleEqualPartsChange = (raw: string) => {
    setEqualPartsInput(raw);
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed >= 2 && parsed <= 50) {
      setEqualParts(parsed);
    }
  };

  const handleEqualPartsBlur = () => {
    const parsed = parseInt(equalPartsInput, 10);
    const clamped = Number.isNaN(parsed) ? 2 : Math.min(50, Math.max(2, parsed));
    setEqualParts(clamped);
    setEqualPartsInput(String(clamped));
  };

  const handleLinesChange = (raw: string) => {
    setLinesInput(raw);
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 100000) {
      setLinesPerChunk(parsed);
    }
  };

  const handleLinesBlur = () => {
    const parsed = parseInt(linesInput, 10);
    const clamped = Number.isNaN(parsed) ? 100 : Math.min(100000, Math.max(1, parsed));
    setLinesPerChunk(clamped);
    setLinesInput(String(clamped));
  };

  const handleLimitInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setLimitInput(raw);
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed >= 100 && parsed <= 500000) {
      setMaxLimit(parsed);
    }
  };

  const handleLimitInputBlur = () => {
    const parsed = parseInt(limitInput, 10);
    if (Number.isNaN(parsed) || parsed < 100) {
      setMaxLimit(100);
      setLimitInput('100');
    } else if (parsed > 500000) {
      setMaxLimit(500000);
      setLimitInput('500000');
    } else {
      setMaxLimit(parsed);
      setLimitInput(String(parsed));
    }
  };

  const handleResetRulesDefaults = useCallback(() => {
    setMode('all');
    setUnit('chars');
    setMaxLimit(1200);
    setLimitInput('1200');
    setOverlapChars(0);
    setBreakStrictness('natural');
    setIncludeFileHeader(true);
    setIncludeFileNameInHeader(true);
    setSplitNamePattern('Part');
    setAddChatWrapper(false);
    setAutoRepairFences(false);
    setPackToLimit(false);
    setHeadingMaxLevel(2);
    setEqualParts(3);
    setEqualPartsInput('3');
    setLinesPerChunk(100);
    setLinesInput('100');
    setCustomDelimiter('---');
    setDelimiterPlacement('end');
  }, []);

  const currentSettingsSnapshot = useMemo<HistorySettingsSnapshot>(
    () => ({
      mode,
      unit,
      maxLimit,
      overlapChars,
      breakStrictness,
      equalParts,
      linesPerChunk,
      customDelimiter,
      delimiterPlacement,
      headingMaxLevel,
      packToLimit,
      includeFileHeader,
      includeFileNameInHeader,
      splitNamePattern,
      addChatWrapper,
      autoRepairFences,
    }),
    [
      mode,
      unit,
      maxLimit,
      overlapChars,
      breakStrictness,
      equalParts,
      linesPerChunk,
      customDelimiter,
      delimiterPlacement,
      headingMaxLevel,
      packToLimit,
      includeFileHeader,
      includeFileNameInHeader,
      splitNamePattern,
      addChatWrapper,
      autoRepairFences,
    ]
  );

  const persistSnapshotToHistory = useCallback(
    async (
      text: string,
      fileName: string,
      sourceType: HistorySourceType,
      options?: { forceNew?: boolean }
    ) => {
      if (!text.trim()) return;
      const checksum = computeChecksum(text);
      const now = Date.now();
      const currentEntries = historyEntries;
      const existingActive =
        !options?.forceNew && activeHistoryIdRef.current
          ? currentEntries.find((e) => e.id === activeHistoryIdRef.current)
          : undefined;

      // Avoid duplicating identical newest active entry when starting a fresh session
      if (!existingActive) {
        const match = currentEntries.find(
          (e) => !e.archived && e.checksum === checksum && e.fileName === fileName.trim()
        );
        if (match) {
          activeHistoryIdRef.current = match.id;
          setActiveHistoryId(match.id);
          const refreshed: HistoryEntry = {
            ...match,
            title: deriveHistoryTitle(fileName, text),
            partsCount: splitTextLossless(text, {
              ...currentSettingsSnapshot,
              sourceFileName: fileName,
            }).chunks.length,
            settings: currentSettingsSnapshot,
            updatedAt: now,
          };
          const updated = await saveHistoryEntry(refreshed);
          setHistoryEntries(updated);
          return;
        }
      }

      const id = existingActive ? existingActive.id : createHistoryId();
      const entry: HistoryEntry = {
        id,
        title: deriveHistoryTitle(fileName, text),
        fileName: fileName.trim(),
        content: text,
        checksum,
        charCount: text.length,
        byteCount: getUtf8ByteLength(text),
        wordCount: countWordsFast(text),
        lineCount: countLinesFast(text),
        partsCount: splitTextLossless(text, {
          ...currentSettingsSnapshot,
          sourceFileName: fileName,
        }).chunks.length,
        sourceType: existingActive ? existingActive.sourceType : sourceType,
        settings: currentSettingsSnapshot,
        archived: existingActive ? existingActive.archived : false,
        createdAt: existingActive ? existingActive.createdAt : now,
        updatedAt: now,
      };
      activeHistoryIdRef.current = id;
      setActiveHistoryId(id);
      const updated = await saveHistoryEntry(entry);
      setHistoryEntries(updated);
    },
    [currentSettingsSnapshot, historyEntries]
  );

  // Auto-save edits cleanly into current History entry (debounced 1200ms, never spams duplicates)
  useEffect(() => {
    if (!historyReady) return;
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    if (!debouncedText.trim()) return;
    const timer = window.setTimeout(() => {
      void persistSnapshotToHistory(debouncedText, sourceFileName, activeSourceTypeRef.current);
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyReady, debouncedText, sourceFileName, currentSettingsSnapshot]);

  const handleSaveSheetCsvHistory = useCallback(
    (csv: string, name: string) => {
      void persistSnapshotToHistory(csv, name, 'upload', { forceNew: true });
    },
    [persistSnapshotToHistory]
  );

  const sheet = useSheetWorkspace({
    onSaveToHistory: handleSaveSheetCsvHistory,
    onAnnounce: setLiveAnnouncement,
  });

  // Determine active workspace kind ('text' vs 'sheet') automatically or by explicit user lock
  const autoDetectedSheet = useMemo(() => {
    if (sheet.isBinarySource && sheet.workbook) return true;
    return detectShouldUseSheetMode(sourceText, sourceFileName);
  }, [sheet.isBinarySource, sheet.workbook, sourceFileName, sourceText]);

  const activeWorkspaceKind: 'text' | 'sheet' =
    sourceKindMode === 'sheet'
      ? 'sheet'
      : sourceKindMode === 'text'
      ? 'text'
      : autoDetectedSheet
      ? 'sheet'
      : 'text';

  const detectedTextMeta = useMemo(() => {
    return detectTextContentLabel(sourceText, sourceFileName);
  }, [sourceFileName, sourceText]);

  // Keep sheet parser aligned when Auto or Sheet mode displays text-based table content
  useEffect(() => {
    if (activeWorkspaceKind !== 'sheet') return;
    if (sheet.isBinarySource) return;
    if (sourceText !== sheet.pasteText) {
      sheet.syncFromText(sourceText, sourceFileName, { keepDelimiter: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspaceKind, sourceText, sourceFileName]);

  const handleSelectWorkspaceKind = useCallback(
    (next: 'auto' | 'text' | 'sheet') => {
      setSourceKindMode(next);
      if (next === 'sheet' && !sheet.isBinarySource && sourceText.trim()) {
        sheet.syncFromText(sourceText, sourceFileName);
      }
      if (next === 'text') {
        setLiveAnnouncement('Switched to Text workspace tools.');
      } else if (next === 'sheet') {
        setLiveAnnouncement('Switched to Sheet and Table workspace tools.');
      } else {
        setLiveAnnouncement('Auto content detection enabled.');
      }
    },
    [sheet, sourceFileName, sourceText]
  );

  const applyNewSourceImmediate = useCallback((nextText: string, fileName: string) => {
    setSourceText(nextText);
    setDebouncedText(nextText);
    setSourceFileName(fileName);
    setUploadError(null);
    setCollapsedIndices(new Set());
  }, []);

  const handleLoadSample = () => {
    activeHistoryIdRef.current = null;
    setActiveHistoryId(null);
    activeSourceTypeRef.current = 'sample';
    sheet.clearSheet();
    setSourceKindMode('auto');
    applyNewSourceImmediate(SAMPLE_TEXT, 'documentation-guide.md');
    setMaxLimit(1200);
    setLimitInput('1200');
    setUnit('chars');
    setMode('all');
    setLiveAnnouncement('Loaded sample text.');
  };

  const handleNewBlank = () => {
    if (sourceText.trim()) {
      void persistSnapshotToHistory(sourceText, sourceFileName, activeSourceTypeRef.current);
    }
    activeHistoryIdRef.current = null;
    setActiveHistoryId(null);
    activeSourceTypeRef.current = 'paste';
    skipNextAutoSaveRef.current = true;
    sheet.clearSheet();
    setSourceKindMode('auto');
    applyNewSourceImmediate('', '');
    setCopiedIndices(new Set());
    setRecentlyCopiedIndex(null);
    if (viewport !== 'desktop') {
      setActiveTab('source');
    } else {
      setDesktopView('workspace');
    }
    setLiveAnnouncement('Started a new blank document. Previous file saved to History.');
  };

  const handleClear = () => {
    activeHistoryIdRef.current = null;
    setActiveHistoryId(null);
    activeSourceTypeRef.current = 'paste';
    skipNextAutoSaveRef.current = true;
    sheet.clearSheet();
    setSourceKindMode('auto');
    applyNewSourceImmediate('', '');
    setCopiedIndices(new Set());
    setRecentlyCopiedIndex(null);
    setLiveAnnouncement('Cleared workspace. Saved history is unchanged.');
  };

  const handleRestoreHistoryEntry = useCallback(
    (entry: HistoryEntry) => {
      activeHistoryIdRef.current = entry.id;
      setActiveHistoryId(entry.id);
      activeSourceTypeRef.current = entry.sourceType;
      skipNextAutoSaveRef.current = true;

      const s = entry.settings;
      setMode(s.mode);
      setUnit(s.unit);
      setMaxLimit(s.maxLimit);
      setLimitInput(String(s.maxLimit));
      setOverlapChars(s.overlapChars);
      setBreakStrictness(s.breakStrictness);
      setEqualParts(s.equalParts);
      setEqualPartsInput(String(s.equalParts));
      setLinesPerChunk(s.linesPerChunk);
      setLinesInput(String(s.linesPerChunk));
      setCustomDelimiter(s.customDelimiter);
      setDelimiterPlacement(s.delimiterPlacement);
      setHeadingMaxLevel(s.headingMaxLevel);
      setPackToLimit(s.packToLimit);
      setIncludeFileHeader(s.includeFileHeader);
      setIncludeFileNameInHeader(s.includeFileNameInHeader);
      setSplitNamePattern(s.splitNamePattern);
      setAddChatWrapper(s.addChatWrapper);
      setAutoRepairFences(s.autoRepairFences);

      sheet.clearSheet();
      setSourceKindMode('auto');
      applyNewSourceImmediate(entry.content, entry.fileName);
      setCopiedIndices(new Set());
      setRecentlyCopiedIndex(null);

      if (viewport !== 'desktop') {
        setActiveTab('source');
      } else {
        setDesktopView('workspace');
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      setLiveAnnouncement(`Opened ${entry.title} from history.`);
    },
    [applyNewSourceImmediate, sheet, viewport]
  );

  const handleArchiveHistoryMany = useCallback(async (ids: string[], archived: boolean) => {
    const updated = await setHistoryArchived(ids, archived);
    setHistoryEntries(updated);
    setLiveAnnouncement(
      `${archived ? 'Archived' : 'Restored'} ${ids.length} ${ids.length === 1 ? 'item' : 'items'}.`
    );
  }, []);

  const handleDeleteHistoryMany = useCallback(
    async (ids: string[]) => {
      const removedOne =
        ids.length === 1 ? historyEntries.find((e) => e.id === ids[0]) ?? null : null;
      const updated = await deleteHistoryEntries(ids);
      setHistoryEntries(updated);
      if (activeHistoryIdRef.current && ids.includes(activeHistoryIdRef.current)) {
        activeHistoryIdRef.current = null;
        setActiveHistoryId(null);
      }
      if (removedOne) {
        setUndoEntry(removedOne);
        if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = window.setTimeout(() => setUndoEntry(null), 5000);
      }
      setLiveAnnouncement(`Deleted ${ids.length} ${ids.length === 1 ? 'item' : 'items'}.`);
    },
    [historyEntries]
  );

  const handleUndoDelete = useCallback(async () => {
    if (!undoEntry) return;
    const restored = undoEntry;
    setUndoEntry(null);
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const updated = await saveHistoryEntry(restored);
    setHistoryEntries(updated);
    setLiveAnnouncement(`Restored ${restored.title}.`);
  }, [undoEntry]);

  const handleClearArchivedHistory = useCallback(async () => {
    const updated = await clearArchivedHistory();
    setHistoryEntries(updated);
    setLiveAnnouncement('Cleared archived history.');
  }, []);

  const handleClearAllHistoryData = useCallback(async () => {
    const updated = await clearAllHistory();
    setHistoryEntries(updated);
    activeHistoryIdRef.current = null;
    setActiveHistoryId(null);
    setUndoEntry(null);
    setLiveAnnouncement('Cleared all saved history.');
  }, []);

  const handleClearCookiesAndPrefs = useCallback((resetFirstLaunch: boolean) => {
    const cookiesCleared = clearBrowserCookies();
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
      window.localStorage.removeItem(FONT_STORAGE_KEY);
      window.localStorage.removeItem(PREFS_STORAGE_KEY);
      window.localStorage.removeItem(GITHUB_REPO_STORAGE_KEY);
      if (resetFirstLaunch) {
        window.localStorage.removeItem(FIRST_LAUNCH_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
    const osTheme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    setHasExplicitTheme(false);
    setTheme(osTheme);
    setReadingFont('mono');
    setMode('all');
    setUnit('chars');
    setMaxLimit(1200);
    setLimitInput('1200');
    setOverlapChars(0);
    setBreakStrictness('natural');
    setIncludeFileHeader(true);
    setIncludeFileNameInHeader(true);
    setSplitNamePattern('Part');
    setAddChatWrapper(false);
    setAutoRepairFences(false);
    setLiveAnnouncement(
      cookiesCleared > 0
        ? `Cleared ${cookiesCleared} cookies and reset saved preferences.`
        : 'Cleared saved preferences and accessible cookies.'
    );
  }, []);

  const readFileIntoEditor = useCallback(
    (file: File) => {
      if (SPREADSHEET_BINARY_RE.test(file.name)) {
        setUploadError(null);
        setSourceKindMode('auto');
        setSourceFileName(file.name);
        setSourceText('');
        setDebouncedText('');
        void sheet.loadSpreadsheetFile(file).then((ok) => {
          if (ok) {
            if (viewport !== 'desktop') setActiveTab('source');
            else setDesktopView('workspace');
          }
        });
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setUploadError('File exceeds 5 MB limit.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const buffer = reader.result;
        const decoded =
          buffer instanceof ArrayBuffer
            ? decodeBytesAuto(new Uint8Array(buffer)).text
            : typeof buffer === 'string'
            ? buffer
            : '';
        activeHistoryIdRef.current = null;
        setActiveHistoryId(null);
        activeSourceTypeRef.current = 'upload';
        skipNextAutoSaveRef.current = true;
        sheet.clearSheet();
        setSourceKindMode('auto');
        applyNewSourceImmediate(decoded, file.name);
        if (detectShouldUseSheetMode(decoded, file.name)) {
          sheet.syncFromText(decoded, file.name);
        }
        if (decoded.trim()) {
          void persistSnapshotToHistory(decoded, file.name, 'upload', { forceNew: true });
        }
        setLiveAnnouncement(`Loaded ${file.name} and saved to history.`);
      };
      reader.onerror = () => {
        setUploadError('Unable to read file. Try pasting text instead.');
      };
      reader.readAsArrayBuffer(file);
    },
    [applyNewSourceImmediate, persistSnapshotToHistory, sheet, viewport]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) readFileIntoEditor(file);
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readFileIntoEditor(file);
  };

  const markCopied = useCallback((chunkIndex: number, total: number) => {
    setCopiedIndices((prev) => {
      const next = new Set(prev);
      next.add(chunkIndex);
      return next;
    });
    setRecentlyCopiedIndex(chunkIndex);
    setLiveAnnouncement(`Copied part ${chunkIndex} of ${total} to clipboard.`);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setRecentlyCopiedIndex(null);
    }, 1800);
  }, []);

  const handleCopyChunk = useCallback(
    async (chunk: SplitChunk) => {
      const ok = await copyToClipboard(chunk.formattedContent);
      if (ok) markCopied(chunk.index, chunk.total);
    },
    [markCopied]
  );

  const handleDownloadChunk = useCallback(
    (chunk: SplitChunk) => {
      const cleanSource = sourceFileName.trim();
      const dotIdx = cleanSource.lastIndexOf('.');
      const base = dotIdx > 0 ? cleanSource.slice(0, dotIdx) : cleanSource || 'chunkme';
      const safeLabel = chunk.splitLabel
        .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase();
      const hasCustomFile = /\{(name|base)\}/.test(splitNamePattern);
      const fileName = hasCustomFile && safeLabel ? safeLabel : `${base}-${safeLabel || `part-${chunk.index}-of-${chunk.total}`}`;
      const withExt = /\.[a-z0-9]{1,8}$/i.test(fileName) ? fileName : `${fileName}.txt`;
      downloadTextFile(withExt, chunk.formattedContent);
    },
    [sourceFileName, splitNamePattern]
  );

  const handleDownloadAll = useCallback(() => {
    if (splitResult.chunks.length === 0) return;
    const cleanSource = sourceFileName.trim();
    const dotIdx = cleanSource.lastIndexOf('.');
    const rawBase = dotIdx > 0 ? cleanSource.slice(0, dotIdx) : cleanSource || 'chunkme';
    const base =
      rawBase
        .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^[.-]+|[.-]+$/g, '') || 'chunkme';
    const bundle = splitResult.chunks
      .map((chunk) => `===== ${chunk.splitLabel} =====\n${chunk.formattedContent}`)
      .join('\n\n');
    downloadTextFile(`${base}-all-parts.txt`, bundle);
    setLiveAnnouncement(`Downloaded all ${splitResult.chunks.length} parts.`);
  }, [splitResult.chunks, sourceFileName]);

  const handleCopyNextUncopied = async () => {
    const nextChunk = splitResult.chunks.find((c) => !copiedIndices.has(c.index));
    if (!nextChunk) {
      setCopiedIndices(new Set());
      setRecentlyCopiedIndex(null);
      setLiveAnnouncement('Reset copied progress.');
      return;
    }

    if (nextChunk.index > visibleCount) {
      setVisibleCount(Math.min(splitResult.chunks.length, nextChunk.index + 10));
    }

    const ok = await copyToClipboard(nextChunk.formattedContent);
    if (ok) {
      markCopied(nextChunk.index, nextChunk.total);
    }
  };

  const copyNextRef = useRef<() => void>(() => {});
  copyNextRef.current = () => {
    if (activeWorkspaceKind === 'sheet') {
      if (sheet.totalParts > 0) void sheet.handleCopyNext();
      return;
    }
    if (splitResult.chunks.length > 0) {
      void handleCopyNextUncopied();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || !e.shiftKey || e.key.toLowerCase() !== 'c') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') &&
        'selectionStart' in target &&
        (target as HTMLInputElement | HTMLTextAreaElement).selectionStart !==
          (target as HTMLInputElement | HTMLTextAreaElement).selectionEnd
      ) {
        return;
      }
      e.preventDefault();
      copyNextRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleCollapse = useCallback((index: number) => {
    setCollapsedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }, []);

  const allCollapsed =
    splitResult.chunks.length > 0 && collapsedIndices.size >= splitResult.chunks.length;

  const handleToggleCollapseAll = () => {
    if (allCollapsed) {
      setCollapsedIndices(new Set());
    } else {
      setCollapsedIndices(new Set(splitResult.chunks.map((c) => c.index)));
    }
  };

  const setCardRef = useCallback((index: number) => {
    return (el: HTMLElement | null) => {
      if (el) {
        cardRefs.current.set(index, el);
      } else {
        cardRefs.current.delete(index);
      }
    };
  }, []);

  const totalChunks = splitResult.chunks.length;
  const copiedCount = copiedIndices.size;
  const allCopied = totalChunks > 0 && copiedCount >= totalChunks;
  const nextUncopiedPart = useMemo(() => {
    return splitResult.chunks.find((c) => !copiedIndices.has(c.index))?.index ?? null;
  }, [splitResult.chunks, copiedIndices]);

  const visibleChunks = useMemo(() => {
    return splitResult.chunks.slice(0, visibleCount);
  }, [splitResult.chunks, visibleCount]);

  const handleToggleTheme = useCallback(() => {
    setHasExplicitTheme(true);
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleSelectTab = useCallback((tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const hasSegmentIssue =
    activeWorkspaceKind === 'sheet'
      ? !sheet.splitResult.isLossless || sheet.splitResult.overLimitCount > 0
      : !splitResult.isLossless || splitResult.overLimitCount > 0;
  const activePartsCount = activeWorkspaceKind === 'sheet' ? sheet.totalParts : totalChunks;

  const detectedStatusText =
    activeWorkspaceKind === 'sheet'
      ? sheet.workbook
        ? `${sheet.formatLabel}${
            sheet.workbook.sheets.length > 1 ? ` · ${sheet.workbook.sheets.length} sheets` : ''
          }`
        : 'Table tools active'
      : sourceText.trim()
      ? detectedTextMeta.label
      : 'Auto detects text, code, CSV, Excel';

  const workspaceModeToolbar = (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div
        role="group"
        aria-label="Workspace content mode"
        className="inline-flex shrink-0 rounded-[10px] bg-[#ECEEF0] p-[3px] dark:bg-[#22252A]"
      >
        {(
          [
            { id: 'auto' as const, label: 'Auto' },
            { id: 'text' as const, label: 'Text' },
            { id: 'sheet' as const, label: 'Sheet' },
          ] as const
        ).map((opt) => {
          const isSelected = sourceKindMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelectWorkspaceKind(opt.id)}
              aria-pressed={isSelected}
              className={`${
                viewport === 'mobile' ? 'min-h-[32px] px-3 text-[12px]' : 'min-h-[28px] px-2.5 text-[12px]'
              } whitespace-nowrap rounded-[8px] font-medium transition-all duration-150 ${
                isSelected
                  ? 'bg-[#FFFFFF] text-[#141619] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#353A42] dark:text-[#F3F5F7] dark:shadow-none'
                  : 'text-[#626870] hover:text-[#181A1D] dark:text-[#8E95A0] dark:hover:text-[#E5E8EC]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <span className="truncate text-[12px] font-medium text-[#6B717A] tabular-nums dark:text-[#868D97]">
        {sourceKindMode === 'auto'
          ? detectedStatusText
          : `${activeWorkspaceKind === 'sheet' ? 'Sheet' : 'Text'} locked · ${detectedStatusText}`}
      </span>
    </div>
  );

  const handleSheetPasteTextChange = useCallback(
    (val: string) => {
      setSourceText(val);
      if (uploadError) setUploadError(null);
      if (!val.trim()) {
        sheet.clearSheet();
        if (sourceKindMode === 'auto') setSourceFileName('');
        return;
      }
      sheet.handlePasteChange(val, sourceFileName);
    },
    [sheet, sourceFileName, sourceKindMode, uploadError]
  );

  const sourceSection = (
            <section
              aria-labelledby="step-source-heading"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`overflow-hidden rounded-[20px] bg-[#FAFAFA] transition-shadow duration-150 dark:bg-[#17191C] ${
                isDraggingFile
                  ? 'ring-2 ring-[#181A1D]/30 dark:ring-white/30'
                  : 'ring-1 ring-black/[0.055] dark:ring-white/[0.07]'
              }`}
            >
              {/* Editor Header */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-black/[0.055] px-4 py-3 sm:px-5 dark:border-white/[0.06]">
                <div className="flex min-w-0 items-center gap-2">
                  <h2
                    id="step-source-heading"
                    className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.012em] text-[#141619] dark:text-[#F2F4F6]"
                  >
                    <label htmlFor="source-textarea" className="cursor-pointer">
                      {viewport === 'desktop' && (
                        <span className="mr-2 font-mono text-[12px] text-[#858C96] tabular-nums dark:text-[#6B727C]">
                          01.
                        </span>
                      )}
                      Source
                    </label>
                  </h2>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#ECEEF0] px-3 text-[12.5px] font-medium text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/25 dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36] dark:focus-visible:ring-white/25"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                    <span>Upload</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#ECEEF0] px-3 text-[12.5px] font-medium text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/25 dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36] dark:focus-visible:ring-white/25"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                    <span>Sample</span>
                  </button>
                  {sourceText && (
                    <button
                      type="button"
                      onClick={handleNewBlank}
                      aria-label="Start new blank file"
                      title="Save current to history and start blank"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#ECEEF0] text-[12.5px] font-medium text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/25 sm:w-auto sm:px-3 dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36] dark:focus-visible:ring-white/25"
                    >
                      <FilePlus2 className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                      <span className="hidden sm:inline">New</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={!sourceText}
                    aria-label="Clear source text"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#F5EBEB] text-[12.5px] font-medium text-[#8A2E2E] transition-colors hover:bg-[#EEDEDE] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A2E2E]/25 sm:w-auto sm:px-3 dark:bg-[#2B1A1A] dark:text-[#E69A9A] dark:hover:bg-[#362020]"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                    <span className="hidden sm:inline">Clear</span>
                  </button>
                </div>
              </div>

              {/* Unified Auto / Text / Sheet selector bar */}
              <div className="border-b border-black/[0.055] px-4 py-2.5 sm:px-5 dark:border-white/[0.06]">
                {workspaceModeToolbar}
              </div>

              {/* Spacious Comfortable Textarea */}
              <div className="relative">
                <textarea
                  id="source-textarea"
                  dir="auto"
                  value={sourceText}
                  onChange={(e) => {
                    setSourceText(e.target.value);
                    if (uploadError) setUploadError(null);
                  }}
                  placeholder="Paste text, notes, code, CSV, or Excel table — or drop a file…"
                  spellCheck={false}
                  className={`block w-full resize-y bg-transparent px-4 py-4 text-[16px] leading-[1.68] text-[#141619] placeholder:text-[#8D939C] focus:outline-none sm:px-5 lg:text-[14px] dark:text-[#F0F2F5] dark:placeholder:text-[#5C636D] ${
                    viewport === 'mobile'
                      ? 'h-[calc(100svh-21.5rem)] min-h-[220px] max-h-[420px]'
                      : viewport === 'tablet'
                      ? 'h-[34svh] min-h-[240px] min-[900px]:h-[calc(100svh-18.5rem)] min-[900px]:min-h-[300px]'
                      : 'h-[300px] sm:h-[340px]'
                  } ${readingFont === 'mono' ? 'font-mono' : 'font-sans'}`}
                />
                {isDraggingFile && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#FAFAFA]/92 text-[14px] font-semibold text-[#141619] dark:bg-[#17191C]/92 dark:text-[#F2F4F6]">
                    Drop file to load
                  </div>
                )}
              </div>

              {uploadError && (
                <div className="mx-4 mb-3 flex items-center gap-2 rounded-[12px] bg-[#F5ECDF] px-3.5 py-2.5 text-[12.5px] font-medium text-[#805216] dark:bg-[#281E12] dark:text-[#E4B675]">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Integrated File Name + Reading Font Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-black/[0.055] px-4 py-2.5 sm:px-5 dark:border-white/[0.06]">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <label
                    htmlFor="source-file-name-input"
                    className="shrink-0 whitespace-nowrap text-[12px] font-medium text-[#6B717A] dark:text-[#868D97]"
                  >
                    File name
                  </label>
                  <input
                    id="source-file-name-input"
                    type="text"
                    value={sourceFileName}
                    onChange={(e) => setSourceFileName(e.target.value)}
                    placeholder="document.txt"
                    spellCheck={false}
                    className="h-8 w-full min-w-[120px] rounded-[9px] bg-[#ECEEF0]/80 px-2.5 font-mono text-[13px] text-[#141619] placeholder:text-[#8D939C] focus:outline-none focus:ring-2 focus:ring-[#181A1D]/20 dark:bg-[#22252A] dark:text-[#EAECEF] dark:placeholder:text-[#5E6570] dark:focus:ring-white/25"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Text reading font"
                  className="inline-flex shrink-0 rounded-[10px] bg-[#ECEEF0] p-[3px] dark:bg-[#22252A]"
                >
                  {(['mono', 'sans'] as const).map((fontOpt) => (
                    <button
                      key={fontOpt}
                      type="button"
                      onClick={() => setReadingFont(fontOpt)}
                      aria-pressed={readingFont === fontOpt}
                      className={`min-h-[28px] shrink-0 whitespace-nowrap rounded-[8px] px-2.5 text-[12px] font-medium capitalize transition-all duration-150 ${
                        readingFont === fontOpt
                          ? 'bg-[#FFFFFF] text-[#141619] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#353A42] dark:text-[#F3F5F7] dark:shadow-none'
                          : 'text-[#626870] hover:text-[#181A1D] dark:text-[#8E95A0] dark:hover:text-[#E5E8EC]'
                      }`}
                    >
                      {fontOpt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quiet Unboxed Stats Line */}
              <div className="flex items-center justify-between gap-3 border-t border-black/[0.045] px-4 py-2 text-[12px] text-[#6B717A] tabular-nums sm:px-5 dark:border-white/[0.05] dark:text-[#868D97]">
                <span>
                  {liveInputStats.chars.toLocaleString()} chars ·{' '}
                  {liveInputStats.bytes.toLocaleString()} bytes ·{' '}
                  {liveInputStats.words.toLocaleString()} words
                  <span className="hidden sm:inline">
                    {' '}
                    · {liveInputStats.lines.toLocaleString()} lines
                  </span>
                </span>
                {isCalculating && (
                  <span className="font-medium text-[#181A1D] dark:text-[#EAECEF]">Updating…</span>
                )}
              </div>
            </section>
  );

  const rulesSection = (
    <RulesPanel
      mode={mode}
      activeModeMeta={activeModeMeta}
      isSmartLimitMode={isSmartLimitMode}
      breakStrictness={breakStrictness}
      equalParts={equalParts}
      equalPartsInput={equalPartsInput}
      headingMaxLevel={headingMaxLevel}
      linesPerChunk={linesPerChunk}
      linesInput={linesInput}
      customDelimiter={customDelimiter}
      delimiterPlacement={delimiterPlacement}
      packToLimit={packToLimit}
      unit={unit}
      maxLimit={maxLimit}
      limitInput={limitInput}
      activePresetId={activePresetId}
      limitControlsNote={limitControlsNote}
      overlapChars={overlapChars}
      includeFileHeader={includeFileHeader}
      includeFileNameInHeader={includeFileNameInHeader}
      sourceFileName={sourceFileName}
      splitNamePattern={splitNamePattern}
      addChatWrapper={addChatWrapper}
      autoRepairFences={autoRepairFences}
      fenceModeAvailable={fenceModeAvailable}
      totalChunks={totalChunks}
      isLossless={splitResult.isLossless}
      showStepNumber={viewport === 'desktop'}
      onSetMode={setMode}
      onSetBreakStrictness={setBreakStrictness}
      onEqualPartsChange={handleEqualPartsChange}
      onEqualPartsBlur={handleEqualPartsBlur}
      onSelectEqualPartsPreset={(n) => {
        setEqualParts(n);
        setEqualPartsInput(String(n));
      }}
      onSetHeadingMaxLevel={setHeadingMaxLevel}
      onLinesChange={handleLinesChange}
      onLinesBlur={handleLinesBlur}
      onSelectLinesPreset={(n) => {
        setLinesPerChunk(n);
        setLinesInput(String(n));
      }}
      onSetCustomDelimiter={setCustomDelimiter}
      onSetDelimiterPlacement={setDelimiterPlacement}
      onTogglePackToLimit={() => setPackToLimit((prev) => !prev)}
      onSetUnit={setUnit}
      onSelectPreset={handleSelectPreset}
      onLimitInputChange={handleLimitInputChange}
      onLimitInputBlur={handleLimitInputBlur}
      onSetOverlapChars={setOverlapChars}
      onToggleFileHeader={() => setIncludeFileHeader((prev) => !prev)}
      onToggleFileNameInHeader={() => setIncludeFileNameInHeader((prev) => !prev)}
      onChangeSplitNamePattern={setSplitNamePattern}
      onToggleChatWrapper={() => setAddChatWrapper((prev) => !prev)}
      onToggleRepairFences={() => setAutoRepairFences((prev) => !prev)}
      onResetDefaults={handleResetRulesDefaults}
    />
  );

  const segmentsSection = (
          <section aria-labelledby="step-output-heading" className="space-y-4">
            {/* Stable Output Header */}
            <div className="flex min-h-[44px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2
                  id="step-output-heading"
                  className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.012em] text-[#141619] dark:text-[#F2F4F6]"
                >
                  {viewport === 'desktop' && (
                    <span className="mr-2 font-mono text-[12px] text-[#858C96] tabular-nums dark:text-[#6B727C]">
                      03.
                    </span>
                  )}
                  Segments
                </h2>
                <p className="mt-0.5 text-[12px] text-[#6B717A] tabular-nums dark:text-[#868D97]">
                  {totalChunks === 0
                    ? 'Empty'
                    : `${totalChunks} ${totalChunks === 1 ? 'part' : 'parts'} · ${copiedCount} copied`}
                </p>
              </div>

              {totalChunks > 0 && (
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleCollapseAll}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#ECEEF0] px-3 text-[12.5px] font-medium text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/25 dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36]"
                  >
                    {allCollapsed ? (
                      <>
                        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                        <span>Expand</span>
                      </>
                    ) : (
                      <>
                        <ChevronsDownUp className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                        <span>Collapse</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadAll}
                    title="Download all parts"
                    aria-label="Download all parts as text file"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#ECEEF0] text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/25 dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36]"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                  </button>

                  {copiedCount > 0 && !allCopied && (
                    <button
                      type="button"
                      onClick={() => {
                        setCopiedIndices(new Set());
                        setRecentlyCopiedIndex(null);
                        setLiveAnnouncement('Reset copied progress.');
                      }}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#ECEEF0] px-3 text-[12.5px] font-medium text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/25 dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36]"
                    >
                      <RotateCcw className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCopyNextUncopied}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[11px] px-3.5 text-[12.5px] font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/25 ${
                      allCopied
                        ? 'bg-[#1F6B50] text-[#F4FAF7] hover:bg-[#195741] dark:bg-[#285E48] dark:text-[#EEF7F3] dark:hover:bg-[#317056]'
                        : 'bg-[#181A1D] text-[#F8F9FA] hover:bg-[#272A30] dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#DADEE3]'
                    }`}
                  >
                    {allCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Reset</span>
                      </>
                    ) : (
                      <>
                        <CopyCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Copy next ({nextUncopiedPart})</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Calm Zero-Data-Loss Verification Strip */}
            {totalChunks > 0 && (
              <div
                className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-[14px] px-4 py-2.5 text-[12.5px] ${
                  splitResult.isLossless
                    ? 'bg-[#EAF2EE] text-[#1D4B3A] dark:bg-[#15241E] dark:text-[#98D2BA]'
                    : 'bg-[#F5EBEB] text-[#7D2929] dark:bg-[#281818] dark:text-[#E8A5A5]'
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {splitResult.isLossless ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-[#1F6B50] dark:text-[#6FC4A4]"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertTriangle
                      className="h-4 w-4 shrink-0 text-[#943131] dark:text-[#E59595]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-semibold">
                    {splitResult.isLossless ? 'Lossless verified' : 'Check failed'}
                  </span>
                  <span className="opacity-40" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-[12px] tabular-nums">
                    {splitResult.reconstructedCharCount.toLocaleString()} /{' '}
                    {splitResult.originalCharCount.toLocaleString()} chars
                  </span>
                </div>

                <div className="text-[12px]">
                  {splitResult.overLimitCount > 0 ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[#8E5B17] dark:text-[#E4B675]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {splitResult.overLimitCount} over limit
                    </span>
                  ) : splitResult.hardSplitCount > 0 ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[#8E5B17] dark:text-[#E4B675]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {splitResult.hardSplitCount} hard{' '}
                      {splitResult.hardSplitCount === 1 ? 'cut' : 'cuts'}
                    </span>
                  ) : (
                    <span className="whitespace-nowrap font-medium text-[#1F6B50] tabular-nums dark:text-[#6FC4A4]">
                      Max {maxLimit.toLocaleString()} {unit === 'bytes' ? 'bytes' : 'chars'}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Empty State or Spacious Segment List */}
            {totalChunks === 0 ? (
              <div className="flex min-h-[280px] flex-col items-center justify-center rounded-[20px] bg-[#FAFAFA] px-6 py-12 text-center ring-1 ring-black/[0.055] lg:min-h-[360px] lg:py-14 dark:bg-[#17191C] dark:ring-white/[0.07]">
                <FileText
                  className="mb-3.5 h-9 w-9 text-[#BFC5CC] dark:text-[#40464F]"
                  aria-hidden="true"
                />
                <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6]">
                  No segments yet
                </h3>
                <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[#666C75] dark:text-[#8E95A0]">
                  Paste text, upload a file, or load the sample to generate ready-to-copy parts.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="inline-flex h-10 items-center gap-2 rounded-[11px] bg-[#181A1D] px-4 text-[13px] font-semibold text-[#F8F9FA] transition-all hover:bg-[#272A30] active:scale-[0.98] dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#DADEE3]"
                  >
                    <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Load sample</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-10 items-center gap-2 rounded-[11px] bg-[#ECEEF0] px-4 text-[13px] font-medium text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:scale-[0.98] dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36]"
                  >
                    <Upload className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                    <span>Upload file</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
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
                    onCopy={handleCopyChunk}
                    onDownload={handleDownloadChunk}
                    onToggleCollapse={handleToggleCollapse}
                    cardRef={setCardRef(chunk.index)}
                  />
                ))}

                {visibleCount < totalChunks && (
                  <div className="flex items-center justify-center pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((prev) => Math.min(totalChunks, prev + VISIBLE_INCREMENT))
                      }
                      className="inline-flex h-10 items-center rounded-[11px] bg-[#ECEEF0] px-5 text-[13px] font-medium text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:scale-[0.98] dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36]"
                    >
                      Show more ({totalChunks - visibleCount} left)
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
  );

  return (
    <div className="min-h-screen bg-[#F0F1F2] text-[#141619] transition-colors duration-150 dark:bg-[#0E0F11] dark:text-[#F0F2F5]">
      {/* Screen-reader status announcer */}
      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Single shared file input for Upload across Mobile, Tablet, and Desktop (Text & Sheet) */}
      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_EXTENSIONS}
        onChange={handleFileChange}
        className="hidden"
      />

      {viewport === 'mobile' && (
        <div className="flex min-h-[100svh] flex-col bg-[#F0F1F2] dark:bg-[#0E0F11]">

          {/* Compact 52px Mobile App Bar (52 + 60 bottom bar = 112px = 13.8% on 812px phone, <= 15% cap) */}
          <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-[#F0F1F2]/88 backdrop-blur-xl pt-[env(safe-area-inset-top)] dark:border-white/[0.065] dark:bg-[#0E0F11]/88">
            <div className="flex h-[52px] items-center justify-between gap-3 px-4">
              {activeTab === 'guide' ? (
                <button
                  type="button"
                  onClick={() => handleSelectTab('source')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl pr-2 text-[16px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6] whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>Guide &amp; FAQ</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSelectTab('source')}
                  className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl text-[17px] font-bold tracking-[-0.022em] text-[#141619] dark:text-[#F2F4F6] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1C1E21]/25 dark:focus-visible:ring-white/25"
                >
                  <BrandIcon className="h-[26px] w-[26px]" />
                  <span>ChunkMe</span>
                </button>
              )}

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#ECEEF0]/90 text-[#2C3035] transition-colors active:bg-[#DFE2E7] dark:bg-[#22252A]/85 dark:text-[#D5D9DF] dark:active:bg-[#2B2F36]"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                  ) : (
                    <Moon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open options menu"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#ECEEF0]/90 text-[#2C3035] transition-colors active:bg-[#DFE2E7] dark:bg-[#22252A]/85 dark:text-[#D5D9DF] dark:active:bg-[#2B2F36]"
                >
                  <MoreHorizontal className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          </header>

          {/* Calm, spacious single-pane mobile workspace */}
          <main
            id="workspace"
            className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))]"
          >
            {activeTab === 'source' &&
              (activeWorkspaceKind === 'sheet' ? (
                <SheetSourcePanel
                  sheet={sheet}
                  readingFont={readingFont}
                  compact
                  toolbarSlot={workspaceModeToolbar}
                  onPasteTextChange={handleSheetPasteTextChange}
                  onUploadClick={() => fileInputRef.current?.click()}
                  onNewBlank={handleNewBlank}
                  onClearAll={handleClear}
                  onDropFile={readFileIntoEditor}
                  onGoToRules={() => handleSelectTab('rules')}
                  onGoToParts={() => handleSelectTab('parts')}
                  canSaveToHistory
                />
              ) : (
                <MobileSourceView
                  sourceText={sourceText}
                  sourceFileName={sourceFileName}
                  readingFont={readingFont}
                  uploadError={uploadError}
                  isCalculating={isCalculating}
                  liveInputStats={liveInputStats}
                  activeModeMeta={activeModeMeta}
                  maxLimit={maxLimit}
                  unit={unit}
                  totalChunks={totalChunks}
                  isLossless={splitResult.isLossless}
                  overLimitCount={splitResult.overLimitCount}
                  toolbarSlot={workspaceModeToolbar}
                  onChangeText={(val) => {
                    setSourceText(val);
                    if (uploadError) setUploadError(null);
                  }}
                  onChangeFileName={setSourceFileName}
                  onChangeFont={setReadingFont}
                  onUploadClick={() => fileInputRef.current?.click()}
                  onLoadSample={handleLoadSample}
                  onNewBlank={handleNewBlank}
                  onClear={handleClear}
                  onGoToRules={() => handleSelectTab('rules')}
                  onGoToParts={() => handleSelectTab('parts')}
                />
              ))}

            {activeTab === 'rules' &&
              (activeWorkspaceKind === 'sheet' ? (
                <SheetRulesPanel
                  sheet={sheet}
                  compact
                  onGoToParts={() => handleSelectTab('parts')}
                />
              ) : (
                <RulesPanel
                  mode={mode}
                  activeModeMeta={activeModeMeta}
                  isSmartLimitMode={isSmartLimitMode}
                  breakStrictness={breakStrictness}
                  equalParts={equalParts}
                  equalPartsInput={equalPartsInput}
                  headingMaxLevel={headingMaxLevel}
                  linesPerChunk={linesPerChunk}
                  linesInput={linesInput}
                  customDelimiter={customDelimiter}
                  delimiterPlacement={delimiterPlacement}
                  packToLimit={packToLimit}
                  unit={unit}
                  maxLimit={maxLimit}
                  limitInput={limitInput}
                  activePresetId={activePresetId}
                  limitControlsNote={limitControlsNote}
                  overlapChars={overlapChars}
                  includeFileHeader={includeFileHeader}
                  includeFileNameInHeader={includeFileNameInHeader}
                  sourceFileName={sourceFileName}
                  splitNamePattern={splitNamePattern}
                  addChatWrapper={addChatWrapper}
                  autoRepairFences={autoRepairFences}
                  fenceModeAvailable={fenceModeAvailable}
                  totalChunks={totalChunks}
                  isLossless={splitResult.isLossless}
                  compact
                  onSetMode={setMode}
                  onSetBreakStrictness={setBreakStrictness}
                  onEqualPartsChange={handleEqualPartsChange}
                  onEqualPartsBlur={handleEqualPartsBlur}
                  onSelectEqualPartsPreset={(n) => {
                    setEqualParts(n);
                    setEqualPartsInput(String(n));
                  }}
                  onSetHeadingMaxLevel={setHeadingMaxLevel}
                  onLinesChange={handleLinesChange}
                  onLinesBlur={handleLinesBlur}
                  onSelectLinesPreset={(n) => {
                    setLinesPerChunk(n);
                    setLinesInput(String(n));
                  }}
                  onSetCustomDelimiter={setCustomDelimiter}
                  onSetDelimiterPlacement={setDelimiterPlacement}
                  onTogglePackToLimit={() => setPackToLimit((prev) => !prev)}
                  onSetUnit={setUnit}
                  onSelectPreset={handleSelectPreset}
                  onLimitInputChange={handleLimitInputChange}
                  onLimitInputBlur={handleLimitInputBlur}
                  onSetOverlapChars={setOverlapChars}
                  onToggleFileHeader={() => setIncludeFileHeader((prev) => !prev)}
                  onToggleFileNameInHeader={() => setIncludeFileNameInHeader((prev) => !prev)}
                  onChangeSplitNamePattern={setSplitNamePattern}
                  onToggleChatWrapper={() => setAddChatWrapper((prev) => !prev)}
                  onToggleRepairFences={() => setAutoRepairFences((prev) => !prev)}
                  onResetDefaults={handleResetRulesDefaults}
                  onGoToParts={() => handleSelectTab('parts')}
                />
              ))}

            {activeTab === 'parts' &&
              (activeWorkspaceKind === 'sheet' ? (
                <SheetPartsPanel
                  sheet={sheet}
                  readingFont={readingFont}
                  compact
                  onUploadClick={() => fileInputRef.current?.click()}
                  onGoToSource={() => handleSelectTab('source')}
                />
              ) : (
                <MobilePartsView
                  chunks={splitResult.chunks}
                  visibleChunks={visibleChunks}
                  totalChunks={totalChunks}
                  visibleCount={visibleCount}
                  copiedIndices={copiedIndices}
                  copiedCount={copiedCount}
                  recentlyCopiedIndex={recentlyCopiedIndex}
                  collapsedIndices={collapsedIndices}
                  allCollapsed={allCollapsed}
                  allCopied={allCopied}
                  nextUncopiedPart={nextUncopiedPart}
                  unit={unit}
                  maxLimit={maxLimit}
                  readingFont={readingFont}
                  isLossless={splitResult.isLossless}
                  overLimitCount={splitResult.overLimitCount}
                  hardSplitCount={splitResult.hardSplitCount}
                  onCopyChunk={handleCopyChunk}
                  onDownloadChunk={handleDownloadChunk}
                  onToggleCollapse={handleToggleCollapse}
                  onToggleCollapseAll={handleToggleCollapseAll}
                  onDownloadAll={handleDownloadAll}
                  onResetCopied={() => {
                    setCopiedIndices(new Set());
                    setRecentlyCopiedIndex(null);
                    setLiveAnnouncement('Reset copied progress.');
                  }}
                  onCopyNext={handleCopyNextUncopied}
                  onShowMore={() =>
                    setVisibleCount((prev) => Math.min(totalChunks, prev + VISIBLE_INCREMENT))
                  }
                  onGoToSource={() => handleSelectTab('source')}
                  onLoadSample={handleLoadSample}
                  onUploadClick={() => fileInputRef.current?.click()}
                  setCardRef={setCardRef}
                />
              ))}

            {activeTab === 'history' && (
              <HistoryView
                entries={historyEntries}
                activeEntryId={activeHistoryId}
                hasCurrentSource={Boolean(sourceText.trim() || sheet.hasData)}
                readingFont={readingFont}
                compact
                onRestore={handleRestoreHistoryEntry}
                onArchiveMany={handleArchiveHistoryMany}
                onDeleteMany={handleDeleteHistoryMany}
                onClearArchived={handleClearArchivedHistory}
                onClearAllHistory={handleClearAllHistoryData}
                onClearCookiesAndPrefs={handleClearCookiesAndPrefs}
                onStartNew={handleNewBlank}
              />
            )}

            {activeTab === 'guide' && <GuideAndFaq compact />}
          </main>

          <MobileNavBar
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            partsCount={activePartsCount}
            historyCount={historyEntries.filter((e) => !e.archived).length}
            hasIssue={hasSegmentIssue}
          />

          <MobileMenuSheet
            open={mobileMenuOpen}
            theme={theme}
            hasSourceText={Boolean(sourceText || sheet.hasData)}
            onClose={() => setMobileMenuOpen(false)}
            onOpenTab={handleSelectTab}
            onToggleTheme={handleToggleTheme}
            onOpenUpdates={() => setUpdateModalOpen(true)}
            onStartNew={handleNewBlank}
          />
        </div>
      )}

      {viewport === 'tablet' && (
        <div className="flex min-h-[100svh]">
          <TabletSidebar
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            partsCount={activePartsCount}
            historyCount={historyEntries.filter((e) => !e.archived).length}
            hasIssue={hasSegmentIssue}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onOpenUpdates={() => setUpdateModalOpen(true)}
          />

          <main
            id="workspace"
            className="min-w-0 flex-1 px-6 py-6 pr-[max(1.5rem,env(safe-area-inset-right))]"
          >
            <div className="mx-auto max-w-[1040px]">
              {activeTab !== 'history' && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] pb-4 dark:border-white/[0.07]">
                  <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#141619] dark:text-[#F2F4F6]">
                    {activeTab === 'source'
                      ? 'Split workspace'
                      : activeTab === 'rules'
                      ? 'Rules & limits'
                      : activeTab === 'parts'
                      ? 'Segments'
                      : 'Guide & FAQ'}
                  </h1>
                  <div className="flex items-center gap-3 text-[12.5px] text-[#666C75] tabular-nums dark:text-[#8E95A0]">
                    <span>
                      {activeWorkspaceKind === 'sheet'
                        ? `${sheet.activeModeMeta.label} · ${sheet.outputFormat.toUpperCase()}`
                        : `${activeModeMeta.label} · ${maxLimit.toLocaleString()} ${unit === 'bytes' ? 'bytes' : 'chars'}`}
                    </span>
                    {activeTab === 'source' && (
                      <button
                        type="button"
                        onClick={() => handleSelectTab('rules')}
                        className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[10px] bg-[#ECEEF0] px-3 text-[12.5px] font-medium text-[#24282E] transition-colors hover:bg-[#E2E5E9] active:scale-[0.98] dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36]"
                      >
                        Adjust rules
                      </button>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'source' && (
                <div className="grid grid-cols-1 min-[900px]:grid-cols-12 items-start gap-6">
                  <div className="min-[900px]:col-span-6 min-w-0">
                    {activeWorkspaceKind === 'sheet' ? (
                      <SheetSourcePanel
                        sheet={sheet}
                        readingFont={readingFont}
                        toolbarSlot={workspaceModeToolbar}
                        onPasteTextChange={handleSheetPasteTextChange}
                        onUploadClick={() => fileInputRef.current?.click()}
                        onNewBlank={handleNewBlank}
                        onClearAll={handleClear}
                        onDropFile={readFileIntoEditor}
                        onChangeFont={setReadingFont}
                        canSaveToHistory
                      />
                    ) : (
                      sourceSection
                    )}
                  </div>
                  <div className="min-[900px]:col-span-6 min-w-0">
                    {activeWorkspaceKind === 'sheet' ? (
                      <SheetPartsPanel
                        sheet={sheet}
                        readingFont={readingFont}
                        onUploadClick={() => fileInputRef.current?.click()}
                        onLoadTextSample={handleLoadSample}
                      />
                    ) : (
                      segmentsSection
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'rules' &&
                (activeWorkspaceKind === 'sheet' ? (
                  <div className="space-y-6">
                    <SheetRulesPanel sheet={sheet} />
                    {sheet.totalParts > 0 && (
                      <div className="flex items-center justify-between gap-4 rounded-[20px] bg-[#FAFAFA] px-5 py-3.5 text-[13.5px] ring-1 ring-black/[0.055] dark:bg-[#17191C] dark:ring-white/[0.07]">
                        <span className="inline-flex items-center gap-2 font-medium text-[#141619] tabular-nums dark:text-[#F0F2F5]">
                          {sheet.splitResult.isLossless ? (
                            <CheckCircle2 className="h-4 w-4 text-[#1F6B50] dark:text-[#6FC4A4]" aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 text-[#943131] dark:text-[#E59595]" aria-hidden="true" />
                          )}
                          {sheet.totalParts} {sheet.totalParts === 1 ? 'part' : 'parts'} ·{' '}
                          {sheet.splitResult.isLossless ? 'Lossless verified' : 'Check failed'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSelectTab('parts')}
                          className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-[11px] bg-[#181A1D] px-4 text-[13px] font-semibold text-[#F8F9FA] transition-all hover:bg-[#272A30] active:scale-[0.98] dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#DADEE3]"
                        >
                          <span>Open segments</span>
                          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-6">
                    {rulesSection}
                    {totalChunks > 0 && (
                      <div className="flex items-center justify-between gap-4 rounded-[20px] bg-[#FAFAFA] px-5 py-3.5 text-[13.5px] ring-1 ring-black/[0.055] dark:bg-[#17191C] dark:ring-white/[0.07]">
                        <span className="inline-flex items-center gap-2 font-medium text-[#141619] tabular-nums dark:text-[#F0F2F5]">
                          {splitResult.isLossless ? (
                            <CheckCircle2 className="h-4 w-4 text-[#1F6B50] dark:text-[#6FC4A4]" aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 text-[#943131] dark:text-[#E59595]" aria-hidden="true" />
                          )}
                          {totalChunks} {totalChunks === 1 ? 'part' : 'parts'} ·{' '}
                          {splitResult.isLossless ? 'Lossless verified' : 'Check failed'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSelectTab('parts')}
                          className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-[11px] bg-[#181A1D] px-4 text-[13px] font-semibold text-[#F8F9FA] transition-all hover:bg-[#272A30] active:scale-[0.98] dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#DADEE3]"
                        >
                          <span>Open segments</span>
                          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}

              {activeTab === 'parts' && (
                <div className="mx-auto max-w-3xl">
                  {activeWorkspaceKind === 'sheet' ? (
                    <SheetPartsPanel
                      sheet={sheet}
                      readingFont={readingFont}
                      onUploadClick={() => fileInputRef.current?.click()}
                      onLoadTextSample={handleLoadSample}
                    />
                  ) : (
                    segmentsSection
                  )}
                </div>
              )}
              {activeTab === 'history' && (
                <HistoryView
                  entries={historyEntries}
                  activeEntryId={activeHistoryId}
                  hasCurrentSource={Boolean(sourceText.trim() || sheet.hasData)}
                  readingFont={readingFont}
                  onRestore={handleRestoreHistoryEntry}
                  onArchiveMany={handleArchiveHistoryMany}
                  onDeleteMany={handleDeleteHistoryMany}
                  onClearArchived={handleClearArchivedHistory}
                  onClearAllHistory={handleClearAllHistoryData}
                  onClearCookiesAndPrefs={handleClearCookiesAndPrefs}
                  onStartNew={handleNewBlank}
                />
              )}
              {activeTab === 'guide' && <GuideAndFaq compact />}
            </div>
          </main>
        </div>
      )}

      {viewport === 'desktop' && (
        <>
          {/* Top Bar Contract: Wordmark — 4 clean links — Updates & Appearance */}
          <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-[#F0F1F2]/90 backdrop-blur-xl dark:border-white/[0.07] dark:bg-[#0E0F11]/90">
            <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-8 px-5 sm:px-8 lg:px-10">
              <button
                type="button"
                onClick={() => {
                  setDesktopView('workspace');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-sm text-[18px] font-bold tracking-[-0.022em] text-[#141619] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/25 dark:text-[#F2F4F6] dark:focus-visible:ring-white/25"
              >
                <BrandIcon className="h-6 w-6" />
                <span>ChunkMe</span>
              </button>

              <nav
                aria-label="Primary navigation"
                className="hidden items-center gap-7 text-[13.5px] font-medium text-[#626870] md:flex dark:text-[#8E95A0]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setDesktopView('workspace');
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  aria-current={desktopView === 'workspace' ? 'page' : undefined}
                  className={`shrink-0 whitespace-nowrap transition-colors ${
                    desktopView === 'workspace'
                      ? 'font-semibold text-[#141619] dark:text-[#F2F4F6]'
                      : 'hover:text-[#141619] dark:hover:text-[#F2F4F6]'
                  }`}
                >
                  Workspace
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDesktopView('history');
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  aria-current={desktopView === 'history' ? 'page' : undefined}
                  className={`shrink-0 whitespace-nowrap tabular-nums transition-colors ${
                    desktopView === 'history'
                      ? 'font-semibold text-[#141619] dark:text-[#F2F4F6]'
                      : 'hover:text-[#141619] dark:hover:text-[#F2F4F6]'
                  }`}
                >
                  {historyEntries.filter((e) => !e.archived).length > 0
                    ? `History · ${historyEntries.filter((e) => !e.archived).length}`
                    : 'History'}
                </button>
                <a
                  href="#how-it-works"
                  onClick={() => setDesktopView('workspace')}
                  className="shrink-0 whitespace-nowrap transition-colors hover:text-[#141619] dark:hover:text-[#F2F4F6]"
                >
                  Guide
                </a>
                <a
                  href="#faq"
                  onClick={() => setDesktopView('workspace')}
                  className="shrink-0 whitespace-nowrap transition-colors hover:text-[#141619] dark:hover:text-[#F2F4F6]"
                >
                  FAQ
                </a>
              </nav>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUpdateModalOpen(true)}
                  aria-label="Check for updates"
                  title="Check for updates"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#ECEEF0]/90 text-[#353B43] transition-colors duration-150 hover:bg-[#E2E5E9] hover:text-[#141619] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/25 dark:bg-[#22252A]/85 dark:text-[#CFD5DD] dark:hover:bg-[#2B2F36] dark:hover:text-[#F2F4F6]"
                >
                  <ArrowDownToLine className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleToggleTheme}
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#ECEEF0]/90 px-3 text-[12.5px] font-medium text-[#353B43] transition-colors duration-150 hover:bg-[#E2E5E9] hover:text-[#141619] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A1D]/25 dark:bg-[#22252A]/85 dark:text-[#CFD5DD] dark:hover:bg-[#2B2F36] dark:hover:text-[#F2F4F6]"
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Light</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Dark</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Unified Smart Workspace or Dedicated History Area */}
          {desktopView === 'history' ? (
            <main id="workspace" className="mx-auto min-h-[72svh] max-w-[1360px] px-5 pt-9 pb-20 sm:px-8 lg:px-10">
              <HistoryView
                entries={historyEntries}
                activeEntryId={activeHistoryId}
                hasCurrentSource={Boolean(sourceText.trim() || sheet.hasData)}
                readingFont={readingFont}
                onRestore={handleRestoreHistoryEntry}
                onArchiveMany={handleArchiveHistoryMany}
                onDeleteMany={handleDeleteHistoryMany}
                onClearArchived={handleClearArchivedHistory}
                onClearAllHistory={handleClearAllHistoryData}
                onClearCookiesAndPrefs={handleClearCookiesAndPrefs}
                onStartNew={handleNewBlank}
              />
            </main>
          ) : (
            <>
              <main id="workspace" className="mx-auto max-w-[1360px] px-5 pt-8 pb-16 sm:px-8 sm:pt-10 lg:px-10">
                <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div className="max-w-2xl">
                    <h1 className="text-[28px] leading-[1.16] font-semibold tracking-[-0.028em] text-[#141619] [text-wrap:balance] sm:text-[34px] dark:text-[#F2F4F6]">
                      Lossless file &amp; table splitter
                    </h1>
                    <p className="mt-2 text-[14.5px] leading-[1.6] text-[#5F656D] dark:text-[#9299A3]">
                      Split text, code, scripts, Excel sheets, CSV, and tables in one smart workspace.
                    </p>
                  </div>
                  <p className="whitespace-nowrap pb-1 text-[12px] font-medium text-[#767C85] dark:text-[#868D97]">
                    Local only
                  </p>
                </div>

                {activeWorkspaceKind === 'sheet' ? (
                  <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
                    <div className="lg:col-span-6 space-y-6 min-w-0">
                      <SheetSourcePanel
                        sheet={sheet}
                        readingFont={readingFont}
                        showStepNumber
                        toolbarSlot={workspaceModeToolbar}
                        onPasteTextChange={handleSheetPasteTextChange}
                        onUploadClick={() => fileInputRef.current?.click()}
                        onNewBlank={handleNewBlank}
                        onClearAll={handleClear}
                        onDropFile={readFileIntoEditor}
                        onChangeFont={setReadingFont}
                        canSaveToHistory
                      />
                      <SheetRulesPanel sheet={sheet} showStepNumber />
                    </div>
                    <div className="lg:col-span-6 min-w-0">
                      <SheetPartsPanel
                        sheet={sheet}
                        readingFont={readingFont}
                        showStepNumber
                        onUploadClick={() => fileInputRef.current?.click()}
                        onLoadTextSample={handleLoadSample}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
                    <div className="lg:col-span-6 space-y-6 min-w-0">
                      {sourceSection}
                      {rulesSection}
                    </div>
                    <div className="lg:col-span-6 min-w-0">{segmentsSection}</div>
                  </div>
                )}
              </main>

              {/* Editorial Guide & FAQ */}
              <GuideAndFaq />
            </>
          )}

          {/* Minimal Footer */}
          <footer className="border-t border-black/[0.06] dark:border-white/[0.07]">
            <div className="mx-auto flex max-w-[1360px] flex-col gap-2 px-5 py-7 text-[12px] text-[#6B717A] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10 dark:text-[#868D97]">
              <span>ChunkMe — Lossless file &amp; table splitter</span>
              <a
                href="#workspace"
                className="whitespace-nowrap transition-colors hover:text-[#141619] dark:hover:text-[#F2F4F6]"
              >
                Top
              </a>
            </div>
          </footer>
        </>
      )}

      {/* Subtle frosted Undo notification after single-item History deletion */}
      {undoEntry && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-50 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-[16px] bg-[#1C1E21]/95 px-4 py-2.5 text-[13px] text-[#F2F4F6] shadow-[0_8px_24px_rgba(0,0,0,0.18)] backdrop-blur-md ring-1 ring-white/10 dark:bg-[#EAECEF]/95 dark:text-[#121417] dark:ring-black/10"
        >
          <span className="truncate font-medium">
            Removed {undoEntry.title}
          </span>
          <button
            type="button"
            onClick={() => void handleUndoDelete()}
            className="inline-flex min-h-[34px] items-center rounded-[10px] bg-white/14 px-3 text-[12.5px] font-semibold tracking-[-0.005em] text-[#FFFFFF] transition-colors active:bg-white/24 whitespace-nowrap shrink-0 dark:bg-black/10 dark:text-[#121417] dark:active:bg-black/18"
          >
            Undo
          </button>
        </div>
      )}

      <UpdateModal open={updateModalOpen} onClose={() => setUpdateModalOpen(false)} />
    </div>
  );
}
