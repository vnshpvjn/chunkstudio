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
  DELIMITER_QUICK_PICKS,
  LIMIT_PRESETS,
  OVERLAP_OPTIONS,
  SAMPLE_TEXT,
  SMART_SPLIT_MODES,
  SPLIT_MODES,
  STRUCTURAL_SPLIT_MODES,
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
  MobileRulesView,
  MobileSourceView,
} from './components/MobileWorkspace';
import { TabletSidebar } from './components/TabletSidebar';
import { HistoryView } from './components/HistoryView';
import { useViewportMode } from './hooks/useViewportMode';

const INITIAL_VISIBLE_SEGMENTS = 30;
const VISIBLE_INCREMENT = 30;
const THEME_STORAGE_KEY = 'chunkstudio_theme';
const FONT_STORAGE_KEY = 'chunkstudio_reading_font';
const PREFS_STORAGE_KEY = 'chunkstudio_prefs_v1';
const FIRST_LAUNCH_STORAGE_KEY = 'chunkstudio_first_launch_done';
const SUPPORTED_EXTENSIONS = '.txt,.md,.markdown,.py,.ts,.tsx,.js,.jsx,.json,.srt,.vtt,.csv,.log';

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
    applyNewSourceImmediate('', '');
    setCopiedIndices(new Set());
    setRecentlyCopiedIndex(null);
    setLiveAnnouncement('Cleared editor. Saved history is unchanged.');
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
    [applyNewSourceImmediate, viewport]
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
        applyNewSourceImmediate(decoded, file.name);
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
    [applyNewSourceImmediate, persistSnapshotToHistory]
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
      const base = dotIdx > 0 ? cleanSource.slice(0, dotIdx) : cleanSource || 'chunkstudio';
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
    const rawBase = dotIdx > 0 ? cleanSource.slice(0, dotIdx) : cleanSource || 'chunkstudio';
    const base =
      rawBase
        .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^[.-]+|[.-]+$/g, '') || 'chunkstudio';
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
      window.requestAnimationFrame(() => {
        const el = cardRefs.current.get(nextChunk.index);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    }
  };

  const copyNextRef = useRef<() => void>(() => {});
  copyNextRef.current = () => {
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

  const hasSegmentIssue = !splitResult.isLossless || splitResult.overLimitCount > 0;

  const sourceSection = (
            <section
              aria-labelledby="step-source-heading"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`overflow-hidden rounded-xl border bg-[#FBFBFB] shadow-none lg:shadow-[0_1px_4px_rgba(0,0,0,0.06)] transition-colors duration-150 dark:bg-[#1C1C1C] dark:shadow-none lg:dark:shadow-[0_6px_20px_rgba(0,0,0,0.4)] ${
                isDraggingFile
                  ? 'border-neutral-900 ring-2 ring-neutral-900/15 dark:border-neutral-200 dark:ring-white/15'
                  : 'border-[#D8D8D8] dark:border-[#2A2A2A]'
              }`}
            >
              {/* Editor Header */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-b border-[#E5E5E5] bg-[#F4F4F4] px-4 sm:px-5 py-3 dark:border-[#262626] dark:bg-[#161616]">
                <div className="flex min-w-0 items-center gap-2">
                  <h2
                    id="step-source-heading"
                    className="text-[15.5px] lg:text-[15px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF] whitespace-nowrap"
                  >
                    <label htmlFor="source-textarea" className="cursor-pointer">
                      {viewport === 'desktop' && (
                        <span className="font-mono text-xs text-neutral-400 dark:text-neutral-500 mr-2 tabular-nums">
                          01.
                        </span>
                      )}
                      Source
                    </label>
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={SUPPORTED_EXTENSIONS}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-10 lg:h-9 items-center gap-1.5 rounded-lg border border-[#CFCFCF] bg-[#FAFAFA] px-3.5 lg:px-3 text-[13px] lg:text-xs font-semibold text-[#1F1F1F] transition-colors hover:bg-neutral-50 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 whitespace-nowrap shrink-0 dark:border-[#303030] dark:bg-[#1F1F1F] dark:text-[#DFDFDF] dark:hover:bg-neutral-800"
                  >
                    <Upload className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                    <span>Upload</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="inline-flex h-10 lg:h-9 items-center gap-1.5 rounded-lg px-3 lg:px-2.5 text-[13px] lg:text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-200/60 hover:text-neutral-900 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 whitespace-nowrap shrink-0 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white"
                  >
                    <FileText className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                    <span>Sample</span>
                  </button>
                  {sourceText && (
                    <button
                      type="button"
                      onClick={handleNewBlank}
                      aria-label="Start new blank file"
                      title="Save current to history and start blank"
                      className="inline-flex h-10 w-10 sm:w-auto sm:px-3 lg:h-9 lg:px-2.5 items-center justify-center gap-1.5 rounded-lg text-[13px] lg:text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-200/60 hover:text-neutral-900 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 whitespace-nowrap shrink-0 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white"
                    >
                      <FilePlus2 className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">New</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={!sourceText}
                    aria-label="Clear source text"
                    className="inline-flex h-10 w-10 sm:w-auto sm:px-3 lg:h-9 lg:px-2.5 items-center justify-center gap-1.5 rounded-lg text-[13px] lg:text-xs font-medium text-neutral-600 transition-colors hover:bg-[#F9F2F2] hover:text-[#863838] active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 whitespace-nowrap shrink-0 dark:text-neutral-300 dark:hover:bg-[#231515] dark:hover:text-[#E2A1A1]"
                  >
                    <Trash2 className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Clear</span>
                  </button>
                </div>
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
                  placeholder="Paste text or drop a file (.txt, .md, .srt, .py, .ts)…"
                  spellCheck={false}
                  className={`block w-full resize-y bg-transparent px-4 sm:px-5 py-4.5 sm:py-5 lg:py-4 text-[16px] lg:text-[14px] leading-[1.68] text-[#1A1A1A] placeholder:text-[#8A8A8A] focus:outline-none dark:text-[#E2E2E2] dark:placeholder:text-[#666666] ${
                    viewport === 'mobile'
                      ? 'h-[calc(100svh-21.5rem)] min-h-[220px] max-h-[420px]'
                      : viewport === 'tablet'
                      ? 'h-[34svh] min-h-[240px] min-[900px]:h-[calc(100svh-18.5rem)] min-[900px]:min-h-[300px]'
                      : 'h-[300px] sm:h-[340px]'
                  } ${readingFont === 'mono' ? 'font-mono' : 'font-sans'}`}
                />
                {isDraggingFile && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-neutral-100/92 text-sm font-semibold text-neutral-900 dark:bg-[#1A1A1A]/92 dark:text-neutral-100">
                    Drop file to load
                  </div>
                )}
              </div>

              {uploadError && (
                <div className="flex items-center gap-2 border-t border-[#E2D5C1] bg-[#FAF6F0] px-4 sm:px-5 py-3 text-[13px] lg:text-xs text-[#6B4B20] dark:border-[#3D3122] dark:bg-[#1A1510] dark:text-[#D9B88C]">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Single-line Source File Name Input */}
              <div className="flex items-center gap-3 border-t border-[#E5E5E5] bg-[#F7F7F7] px-4 sm:px-5 py-3 lg:py-2.5 dark:border-[#262626] dark:bg-[#181818]">
                <label
                  htmlFor="source-file-name-input"
                  className="shrink-0 text-[13px] lg:text-xs font-medium text-neutral-600 dark:text-neutral-400 whitespace-nowrap"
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
                  className="h-10 lg:h-8 w-full min-w-0 rounded-lg lg:rounded-md border border-[#D4D4D4] bg-[#FBFBFB] px-3 lg:px-2.5 font-mono text-[16px] lg:text-xs text-[#1F1F1F] placeholder:text-[#8A8A8A] focus:border-[#4A4A4A] focus:outline-none focus:ring-2 focus:ring-neutral-500/15 dark:border-[#2E2E2E] dark:bg-[#1F1F1F] dark:text-[#E2E2E2] dark:placeholder:text-[#666666] dark:focus:border-[#9A9A9A]"
                />
              </div>

              {/* Editor Footer: Calm Unboxed Counters + Reading Font Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E5E5] bg-[#F4F4F4] px-4 sm:px-5 py-3 lg:py-2.5 dark:border-[#262626] dark:bg-[#151515]">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12.5px] lg:text-xs text-neutral-600 dark:text-neutral-400 tabular-nums">
                  <span>{liveInputStats.chars.toLocaleString()} chars</span>
                  <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <span>{liveInputStats.bytes.toLocaleString()} bytes</span>
                  <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <span>{liveInputStats.words.toLocaleString()} words</span>
                  <span className="text-neutral-300 dark:text-neutral-600 hidden sm:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden sm:inline">{liveInputStats.lines.toLocaleString()} lines</span>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`text-xs font-medium text-neutral-600 dark:text-neutral-300 transition-opacity duration-150 ${
                      isCalculating ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    Updating…
                  </span>

                  {/* Subtle Reading Font Comfort Switch */}
                  <div
                    role="group"
                    aria-label="Text reading font"
                    className="inline-flex rounded-lg lg:rounded-md bg-[#E4E4E4] p-0.5 dark:bg-[#111111]"
                  >
                    <button
                      type="button"
                      onClick={() => setReadingFont('mono')}
                      aria-pressed={readingFont === 'mono'}
                      className={`min-h-[34px] lg:min-h-0 rounded-[6px] lg:rounded-[4px] px-3 lg:px-2 py-1 lg:py-0.5 text-[12.5px] lg:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                        readingFont === 'mono'
                          ? 'bg-[#FAFAFA] text-[#1F1F1F] shadow-xs dark:bg-[#2C2C2C] dark:text-[#E5E5E5]'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                      }`}
                    >
                      Mono
                    </button>
                    <button
                      type="button"
                      onClick={() => setReadingFont('sans')}
                      aria-pressed={readingFont === 'sans'}
                      className={`min-h-[34px] lg:min-h-0 rounded-[6px] lg:rounded-[4px] px-3 lg:px-2 py-1 lg:py-0.5 text-[12.5px] lg:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                        readingFont === 'sans'
                          ? 'bg-[#FAFAFA] text-[#1F1F1F] shadow-xs dark:bg-[#2C2C2C] dark:text-[#E5E5E5]'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                      }`}
                    >
                      Sans
                    </button>
                  </div>
                </div>
              </div>
              {viewport === 'mobile' && totalChunks > 0 && (
                <div className="flex items-center justify-between gap-3 border-t border-[#E5E5E5] bg-[#FBFBFB] px-4 py-3.5 dark:border-[#262626] dark:bg-[#191919]">
                  <span className="inline-flex items-center gap-2 text-[13px] font-medium text-neutral-700 tabular-nums dark:text-neutral-300">
                    {splitResult.isLossless ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#37614E] dark:text-[#78B097]" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-[#8C3B3B] dark:text-[#DC9494]" aria-hidden="true" />
                    )}
                    <span>
                      {totalChunks} {totalChunks === 1 ? 'part' : 'parts'} ready
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('parts')}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#262626] px-4.5 text-[13.5px] font-semibold text-[#F4F4F4] transition-colors hover:bg-[#383838] active:scale-[0.97] whitespace-nowrap shrink-0 dark:bg-[#D4D4D4] dark:text-[#141414]"
                  >
                    <span>View parts</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              )}
            </section>
  );

  const splitRulesSection = (
            <section
              aria-labelledby="step-rules-heading"
              className="overflow-hidden rounded-xl border border-[#D8D8D8] bg-[#F4F4F4] shadow-none lg:shadow-[0_1px_3px_rgba(0,0,0,0.04)] divide-y divide-[#E4E4E4] dark:border-[#262626] dark:bg-[#161616] dark:shadow-none lg:dark:shadow-[0_6px_18px_rgba(0,0,0,0.35)] dark:divide-[#242424]"
            >
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 lg:py-3.5">
                <h2
                  id="step-rules-heading"
                  className="text-[15.5px] lg:text-[15px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF] whitespace-nowrap"
                >
                  {viewport === 'desktop' && (
                    <span className="font-mono text-xs text-neutral-400 dark:text-neutral-500 mr-2 tabular-nums">
                      02.
                    </span>
                  )}
                  Split rules
                </h2>

                {isSmartLimitMode && (
                  <div
                    role="group"
                    aria-label="Break balance preference"
                    className="inline-flex rounded-lg bg-[#E4E4E4] p-0.5 dark:bg-[#111111]"
                  >
                    <button
                      type="button"
                      onClick={() => setBreakStrictness('natural')}
                      aria-pressed={breakStrictness === 'natural'}
                      className={`min-h-[36px] lg:min-h-0 rounded-md px-3.5 lg:px-3 py-1.5 text-[12.5px] lg:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                        breakStrictness === 'natural'
                          ? 'bg-[#FAFAFA] text-[#1F1F1F] shadow-xs dark:bg-[#2C2C2C] dark:text-[#E5E5E5]'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                      }`}
                    >
                      Natural
                    </button>
                    <button
                      type="button"
                      onClick={() => setBreakStrictness('tight')}
                      aria-pressed={breakStrictness === 'tight'}
                      className={`min-h-[36px] lg:min-h-0 rounded-md px-3.5 lg:px-3 py-1.5 text-[12.5px] lg:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                        breakStrictness === 'tight'
                          ? 'bg-[#FAFAFA] text-[#1F1F1F] shadow-xs dark:bg-[#2C2C2C] dark:text-[#E5E5E5]'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                      }`}
                    >
                      Tight
                    </button>
                  </div>
                )}
              </div>

              {/* Split Modes (File-first arrangement) */}
              <div className="p-4 sm:p-5 space-y-5">
                <div className="space-y-2.5">
                  <p className="text-[12.5px] lg:text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    Content
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SMART_SPLIT_MODES.map((m) => {
                      const isActive = mode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMode(m.id)}
                          aria-pressed={isActive}
                          className={`min-h-[42px] lg:min-h-[38px] rounded-lg border px-3.5 lg:px-3 text-[13.5px] lg:text-[13px] font-medium transition-colors duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                            isActive
                              ? 'border-[#2B2B2B] bg-[#2B2B2B] text-[#F4F4F4] dark:border-[#D4D4D4] dark:bg-[#D4D4D4] dark:text-[#141414]'
                              : 'border-[#D6D6D6] bg-transparent text-[#444444] hover:bg-[#EAEAEA] dark:border-[#2D2D2D] dark:text-[#B8B8B8] dark:hover:bg-[#222222]'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <p className="text-[12.5px] lg:text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    Structure
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {STRUCTURAL_SPLIT_MODES.map((m) => {
                      const isActive = mode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMode(m.id)}
                          aria-pressed={isActive}
                          className={`min-h-[42px] lg:min-h-[38px] rounded-lg border px-3.5 lg:px-3 text-[13.5px] lg:text-[13px] font-medium transition-colors duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                            isActive
                              ? 'border-[#2B2B2B] bg-[#2B2B2B] text-[#F4F4F4] dark:border-[#D4D4D4] dark:bg-[#D4D4D4] dark:text-[#141414]'
                              : 'border-[#D6D6D6] bg-transparent text-[#444444] hover:bg-[#EAEAEA] dark:border-[#2D2D2D] dark:text-[#B8B8B8] dark:hover:bg-[#222222]'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <p className="text-[13.5px] lg:text-[13px] leading-relaxed text-neutral-600 dark:text-neutral-400">
                  {activeModeMeta.description}
                </p>

                {/* Contextual Rule Options — quiet borderless tonal wells */}
                {mode === 'equal' && (
                  <div className="rounded-lg bg-[#EAEAEA]/70 p-4 space-y-3.5 dark:bg-[#111111]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label
                        htmlFor="equal-parts-input"
                        className="text-[13.5px] lg:text-[13px] font-medium text-neutral-800 dark:text-neutral-200"
                      >
                        Parts
                      </label>
                      <input
                        id="equal-parts-input"
                        type="number"
                        min={2}
                        max={50}
                        value={equalPartsInput}
                        onChange={(e) => handleEqualPartsChange(e.target.value)}
                        onBlur={handleEqualPartsBlur}
                        className="h-10 lg:h-9 w-24 rounded-md border border-[#CFCFCF] bg-[#FBFBFB] px-3 text-[16px] lg:text-sm font-semibold tabular-nums text-neutral-900 focus:border-neutral-900 dark:focus:border-neutral-200 focus:outline-none focus:ring-2 focus:ring-neutral-900/10 dark:focus:ring-white/15 dark:border-[#303030] dark:bg-[#1F1F1F] dark:text-[#DFDFDF]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 lg:gap-1.5">
                      {[2, 3, 4, 5, 6, 8, 10].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            setEqualParts(n);
                            setEqualPartsInput(String(n));
                          }}
                          aria-pressed={equalParts === n}
                          className={`h-10 min-w-[44px] lg:h-8 lg:min-w-[40px] rounded-md border px-2.5 text-[13px] lg:text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                            equalParts === n
                              ? 'border-[#2B2B2B] bg-[#2B2B2B] text-[#F2F2F2] dark:border-[#D4D4D4] dark:bg-[#D4D4D4] dark:text-[#141414]'
                              : 'border-[#D4D4D4] bg-[#F7F7F7] text-[#333333] hover:bg-[#EAEAEA] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#C8C8C8] dark:hover:bg-[#272727]'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {mode === 'heading' && (
                  <div className="rounded-lg bg-[#EAEAEA]/70 p-4 space-y-4 dark:bg-[#111111]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[13.5px] lg:text-[13px] font-medium text-neutral-800 dark:text-neutral-200">
                        Depth
                      </span>
                      <div
                        role="group"
                        aria-label="Heading level depth"
                        className="inline-flex rounded-lg bg-[#DEDEDE] p-0.5 dark:bg-[#1B1B1B]"
                      >
                        {([
                          { level: 1 as const, label: 'H1' },
                          { level: 2 as const, label: 'H1–H2' },
                          { level: 3 as const, label: 'H1–H3' },
                        ]).map((opt) => (
                          <button
                            key={opt.level}
                            type="button"
                            onClick={() => setHeadingMaxLevel(opt.level)}
                            aria-pressed={headingMaxLevel === opt.level}
                            className={`min-h-[36px] lg:min-h-0 rounded-md px-3 py-1.5 lg:py-1 text-[12.5px] lg:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                              headingMaxLevel === opt.level
                                ? 'bg-[#FAFAFA] text-[#1F1F1F] shadow-xs dark:bg-[#2E2E2E] dark:text-[#E5E5E5]'
                                : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex min-h-[44px] lg:min-h-0 items-center justify-between gap-4 cursor-pointer pt-0.5">
                      <span className="text-[13.5px] lg:text-[13px] text-neutral-700 dark:text-neutral-300">
                        Group up to limit
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={packToLimit}
                        onClick={() => setPackToLimit((prev) => !prev)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                          packToLimit ? 'bg-[#2B2B2B] dark:bg-[#CFCFCF]' : 'bg-neutral-300 dark:bg-neutral-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full shadow-xs transition-transform duration-150 ${
                            packToLimit ? 'translate-x-6 bg-[#F2F2F2] dark:bg-[#161616]' : 'translate-x-1 bg-[#F5F5F5] dark:bg-[#C2C2C2]'
                          }`}
                        />
                      </button>
                    </label>
                  </div>
                )}

                {mode === 'lines' && (
                  <div className="rounded-lg bg-[#EAEAEA]/70 p-4 space-y-3.5 dark:bg-[#111111]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label
                        htmlFor="lines-per-chunk-input"
                        className="text-[13.5px] lg:text-[13px] font-medium text-neutral-800 dark:text-neutral-200"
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
                        onChange={(e) => handleLinesChange(e.target.value)}
                        onBlur={handleLinesBlur}
                        className="h-10 lg:h-9 w-28 rounded-md border border-[#CFCFCF] bg-[#FBFBFB] px-3 text-[16px] lg:text-sm font-semibold tabular-nums text-neutral-900 focus:border-neutral-900 dark:focus:border-neutral-200 focus:outline-none focus:ring-2 focus:ring-neutral-900/10 dark:focus:ring-white/15 dark:border-[#303030] dark:bg-[#1F1F1F] dark:text-[#DFDFDF]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 lg:gap-1.5">
                      {[10, 25, 50, 100, 250, 500].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            setLinesPerChunk(n);
                            setLinesInput(String(n));
                          }}
                          aria-pressed={linesPerChunk === n}
                          className={`h-10 min-w-[48px] lg:h-8 lg:min-w-[44px] rounded-md border px-2.5 text-[13px] lg:text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                            linesPerChunk === n
                              ? 'border-[#2B2B2B] bg-[#2B2B2B] text-[#F2F2F2] dark:border-[#D4D4D4] dark:bg-[#D4D4D4] dark:text-[#141414]'
                              : 'border-[#D4D4D4] bg-[#F7F7F7] text-[#333333] hover:bg-[#EAEAEA] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#C8C8C8] dark:hover:bg-[#272727]'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {mode === 'paragraph' && (
                  <div className="rounded-lg bg-[#EAEAEA]/70 p-4 dark:bg-[#111111]">
                    <label className="flex min-h-[44px] lg:min-h-0 items-center justify-between gap-4 cursor-pointer">
                      <div className="space-y-0.5">
                        <span className="block text-[13.5px] lg:text-[13px] font-medium text-neutral-800 dark:text-neutral-200">
                          Group up to limit
                        </span>
                        <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                          Pack consecutive paragraphs cleanly.
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={packToLimit}
                        onClick={() => setPackToLimit((prev) => !prev)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                          packToLimit ? 'bg-[#2B2B2B] dark:bg-[#CFCFCF]' : 'bg-neutral-300 dark:bg-neutral-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full shadow-xs transition-transform duration-150 ${
                            packToLimit ? 'translate-x-6 bg-[#F2F2F2] dark:bg-[#161616]' : 'translate-x-1 bg-[#F5F5F5] dark:bg-[#C2C2C2]'
                          }`}
                        />
                      </button>
                    </label>
                  </div>
                )}

                {mode === 'delimiter' && (
                  <div className="rounded-lg bg-[#EAEAEA]/70 p-4 space-y-4 dark:bg-[#111111]">
                    <div className="space-y-2.5">
                      <label
                        htmlFor="custom-delimiter-input"
                        className="block text-[13.5px] lg:text-[13px] font-medium text-neutral-800 dark:text-neutral-200"
                      >
                        Marker (plain text)
                      </label>
                      <input
                        id="custom-delimiter-input"
                        type="text"
                        value={customDelimiter}
                        onChange={(e) => setCustomDelimiter(e.target.value)}
                        placeholder="e.g. --- or ### Chapter"
                        className="h-11 lg:h-10 w-full rounded-lg border border-[#CFCFCF] bg-[#FBFBFB] px-3.5 font-mono text-[16px] lg:text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 dark:focus:border-neutral-200 focus:outline-none focus:ring-2 focus:ring-neutral-900/10 dark:focus:ring-white/15 dark:border-[#303030] dark:bg-[#1F1F1F] dark:text-[#DFDFDF]"
                      />
                      <div className="flex flex-wrap items-center gap-2 lg:gap-1.5">
                        {DELIMITER_QUICK_PICKS.map((pick) => (
                          <button
                            key={pick.label}
                            type="button"
                            onClick={() => setCustomDelimiter(pick.value)}
                            className={`min-h-[36px] lg:min-h-0 rounded-md border px-3 lg:px-2.5 py-1.5 lg:py-1 font-mono text-[12.5px] lg:text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                              customDelimiter === pick.value
                                ? 'border-[#2B2B2B] bg-[#2B2B2B] text-[#F2F2F2] dark:border-[#D4D4D4] dark:bg-[#D4D4D4] dark:text-[#141414]'
                                : 'border-[#D4D4D4] bg-[#F7F7F7] text-[#3A3A3A] hover:bg-[#EAEAEA] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#C8C8C8] dark:hover:bg-[#272727]'
                            }`}
                          >
                            {pick.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span className="text-[13.5px] lg:text-[13px] text-neutral-700 dark:text-neutral-300">
                        Position
                      </span>
                      <div
                        role="group"
                        aria-label="Marker placement"
                        className="inline-flex rounded-lg bg-[#DEDEDE] p-0.5 dark:bg-[#1B1B1B]"
                      >
                        <button
                          type="button"
                          onClick={() => setDelimiterPlacement('end')}
                          aria-pressed={delimiterPlacement === 'end'}
                          className={`min-h-[36px] lg:min-h-0 rounded-md px-3.5 lg:px-3 py-1.5 lg:py-1 text-[12.5px] lg:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                            delimiterPlacement === 'end'
                              ? 'bg-[#FAFAFA] text-[#1F1F1F] shadow-xs dark:bg-[#2E2E2E] dark:text-[#E5E5E5]'
                              : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                          }`}
                        >
                          End
                        </button>
                        <button
                          type="button"
                          onClick={() => setDelimiterPlacement('start')}
                          aria-pressed={delimiterPlacement === 'start'}
                          className={`min-h-[36px] lg:min-h-0 rounded-md px-3.5 lg:px-3 py-1.5 lg:py-1 text-[12.5px] lg:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                            delimiterPlacement === 'start'
                              ? 'bg-[#FAFAFA] text-[#1F1F1F] shadow-xs dark:bg-[#2E2E2E] dark:text-[#E5E5E5]'
                              : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                          }`}
                        >
                          Start
                        </button>
                      </div>
                    </div>

                    <label className="flex min-h-[44px] lg:min-h-0 items-center justify-between gap-4 cursor-pointer">
                      <span className="text-[13.5px] lg:text-[13px] text-neutral-700 dark:text-neutral-300">
                        Group up to limit
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={packToLimit}
                        onClick={() => setPackToLimit((prev) => !prev)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                          packToLimit ? 'bg-[#2B2B2B] dark:bg-[#CFCFCF]' : 'bg-neutral-300 dark:bg-neutral-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full shadow-xs transition-transform duration-150 ${
                            packToLimit ? 'translate-x-6 bg-[#F2F2F2] dark:bg-[#161616]' : 'translate-x-1 bg-[#F5F5F5] dark:bg-[#C2C2C2]'
                          }`}
                        />
                      </button>
                    </label>
                  </div>
                )}
              </div>
            </section>
  );

  const aiLimitsSection = (
            <section
              aria-labelledby="step-ai-heading"
              className="overflow-hidden rounded-xl border border-[#D8D8D8] bg-[#F4F4F4] shadow-none lg:shadow-[0_1px_3px_rgba(0,0,0,0.04)] divide-y divide-[#E4E4E4] dark:border-[#262626] dark:bg-[#161616] dark:shadow-none lg:dark:shadow-[0_6px_18px_rgba(0,0,0,0.35)] dark:divide-[#242424]"
            >
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 lg:py-3.5">
                <h2
                  id="step-ai-heading"
                  className="text-[15.5px] lg:text-[15px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF] whitespace-nowrap"
                >
                  {viewport === 'desktop' && (
                    <span className="font-mono text-xs text-neutral-400 dark:text-neutral-500 mr-2 tabular-nums">
                      03.
                    </span>
                  )}
                  AI limits
                </h2>

                {/* Measurement Unit Switch */}
                <div
                  role="group"
                  aria-label="Size limit unit"
                  className="inline-flex rounded-lg bg-[#E4E4E4] p-0.5 dark:bg-[#111111]"
                >
                  <button
                    type="button"
                    onClick={() => setUnit('chars')}
                    aria-pressed={unit === 'chars'}
                    className={`min-h-[36px] lg:min-h-0 rounded-md px-3.5 lg:px-3 py-1.5 text-[12.5px] lg:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                      unit === 'chars'
                        ? 'bg-[#FAFAFA] text-[#1F1F1F] shadow-xs dark:bg-[#2C2C2C] dark:text-[#E5E5E5]'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                    }`}
                  >
                    Chars
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnit('bytes')}
                    aria-pressed={unit === 'bytes'}
                    aria-label="UTF-8 bytes"
                    className={`min-h-[36px] lg:min-h-0 rounded-md px-3.5 lg:px-3 py-1.5 text-[12.5px] lg:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                      unit === 'bytes'
                        ? 'bg-[#FAFAFA] text-[#1F1F1F] shadow-xs dark:bg-[#2C2C2C] dark:text-[#E5E5E5]'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                    }`}
                  >
                    Bytes
                  </button>
                </div>
              </div>

              {/* Platform Presets + Custom Limit */}
              <div className="p-4 sm:p-5 space-y-4">
                <p className="text-[12.5px] lg:text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Limit per part
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {LIMIT_PRESETS.map((preset) => {
                    const isActive = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.limit, preset.unit)}
                        aria-pressed={isActive}
                        className={`flex min-h-[58px] lg:min-h-[54px] flex-col items-start justify-center rounded-lg border px-3.5 py-2.5 lg:py-2 text-left transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                          isActive
                            ? 'border-[#3A3A3A] bg-[#E8E8E8] text-[#1A1A1A] dark:border-[#B8B8B8] dark:bg-[#242424] dark:text-[#EDEDED]'
                            : 'border-[#D6D6D6] bg-transparent text-[#383838] hover:bg-[#EAEAEA] dark:border-[#2D2D2D] dark:text-[#C2C2C2] dark:hover:bg-[#222222]'
                        }`}
                      >
                        <span className="text-[13.5px] lg:text-[13px] font-medium leading-tight whitespace-nowrap truncate w-full">
                          {preset.shortLabel}
                        </span>
                        <span
                          className={`mt-1 text-xs tabular-nums leading-tight ${
                            isActive
                              ? 'text-neutral-700 dark:text-neutral-300'
                              : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {preset.limit.toLocaleString()} {preset.unit === 'bytes' ? 'bytes' : 'chars'}
                        </span>
                      </button>
                    );
                  })}

                  {/* Custom Numeric Limit */}
                  <div className="flex min-h-[58px] lg:min-h-[54px] flex-col justify-center rounded-lg border border-[#D4D4D4] bg-[#FBFBFB] px-3.5 py-2 lg:py-1.5 focus-within:border-neutral-900 dark:focus-within:border-neutral-200 focus-within:ring-2 focus-within:ring-neutral-900/10 dark:focus-within:ring-white/15 dark:border-neutral-700/80 dark:bg-[#0F0F0F]">
                    <label
                      htmlFor="custom-limit-input"
                      className="text-xs text-neutral-500 dark:text-neutral-400 leading-tight"
                    >
                      Custom ({unit === 'bytes' ? 'bytes' : 'chars'})
                    </label>
                    <input
                      id="custom-limit-input"
                      type="number"
                      min={100}
                      max={500000}
                      step={100}
                      value={limitInput}
                      onChange={handleLimitInputChange}
                      onBlur={handleLimitInputBlur}
                      className="mt-0.5 w-full bg-transparent text-[16px] lg:text-sm font-semibold tabular-nums text-neutral-900 focus:outline-none dark:text-neutral-100"
                    />
                  </div>
                </div>

                {limitControlsNote && (
                  <p className="text-[12.5px] lg:text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                    Follows your rule first; flags parts over limit.
                  </p>
                )}
              </div>

              {/* Formatting Helpers */}
              <div className="p-4 sm:p-5 space-y-5">
                <p className="text-[12.5px] lg:text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Formatting
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="block text-[14px] lg:text-[13.5px] font-medium text-[#1F1F1F] dark:text-[#DFDFDF]">
                      Overlap
                    </span>
                    <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                      Repeat trailing chars in next part.
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Context overlap characters"
                    className="inline-flex rounded-lg bg-[#E4E4E4] p-0.5 dark:bg-[#111111]"
                  >
                    {OVERLAP_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setOverlapChars(opt.value)}
                        aria-pressed={overlapChars === opt.value}
                        className={`min-h-[36px] lg:min-h-0 rounded-md px-3 lg:px-2.5 py-1.5 lg:py-1 text-[12.5px] lg:text-xs font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 ${
                          overlapChars === opt.value
                            ? 'bg-[#FAFAFA] text-[#1F1F1F] shadow-xs dark:bg-[#2C2C2C] dark:text-[#E5E5E5]'
                            : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Split Top-Line Header — quiet borderless tonal well */}
                <div className="space-y-3 rounded-lg bg-[#EAEAEA]/70 p-4 dark:bg-[#111111]">
                  <label className="flex min-h-[44px] lg:min-h-0 items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeFileHeader}
                      onChange={(e) => setIncludeFileHeader(e.target.checked)}
                      className="mt-1 h-[18px] w-[18px] lg:h-4 lg:w-4 shrink-0 rounded border-[#B8B8B8] accent-[#262626] dark:border-[#404040] dark:accent-[#D4D4D4]"
                    />
                    <span className="space-y-0.5">
                      <span className="block text-[14px] lg:text-[13.5px] font-medium leading-tight text-[#1F1F1F] dark:text-[#DFDFDF]">
                        Wait-for-next header
                      </span>
                      <span className="block text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                        Adds total parts and wait note on the first line of each split.
                      </span>
                    </span>
                  </label>

                  <label className="flex min-h-[40px] lg:min-h-0 items-center gap-3 pl-7 lg:pl-6 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeFileNameInHeader}
                      onChange={(e) => setIncludeFileNameInHeader(e.target.checked)}
                      className="h-[18px] w-[18px] lg:h-4 lg:w-4 shrink-0 rounded border-[#B8B8B8] accent-[#262626] dark:border-[#404040] dark:accent-[#D4D4D4]"
                    />
                    <span className="text-[13.5px] lg:text-[13px] text-[#333333] dark:text-[#C8C8C8]">
                      Include file name
                    </span>
                    {includeFileNameInHeader && !sourceFileName.trim() && (
                      <span className="text-xs text-[#7A592A] dark:text-[#CFA974]">
                        (enter in Source)
                      </span>
                    )}
                  </label>

                  <div className="flex flex-col gap-2 pl-7 lg:pl-6 sm:flex-row sm:items-center sm:justify-between">
                    <label
                      htmlFor="split-name-input"
                      className="shrink-0 text-[13.5px] lg:text-[13px] text-[#333333] dark:text-[#C8C8C8] whitespace-nowrap"
                    >
                      Split name
                    </label>
                    <input
                      id="split-name-input"
                      type="text"
                      value={splitNamePattern}
                      onChange={(e) => setSplitNamePattern(e.target.value)}
                      placeholder="Part"
                      spellCheck={false}
                      className="h-10 lg:h-8 w-full sm:w-52 rounded-md border border-[#CFCFCF] bg-[#FBFBFB] px-3 lg:px-2.5 font-mono text-[16px] lg:text-xs text-[#1F1F1F] placeholder:text-[#8A8A8A] focus:border-[#4A4A4A] focus:outline-none focus:ring-2 focus:ring-neutral-500/15 dark:border-[#303030] dark:bg-[#1F1F1F] dark:text-[#DFDFDF] dark:placeholder:text-[#666666] dark:focus:border-[#9A9A9A]"
                    />
                  </div>
                  <p className="pl-7 lg:pl-6 text-[11.5px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                    Label like <code className="font-mono">Section</code> or pattern using{' '}
                    <code className="font-mono">{'{base}'}</code>,{' '}
                    <code className="font-mono">{'{name}'}</code>,{' '}
                    <code className="font-mono">{'{n}'}</code>,{' '}
                    <code className="font-mono">{'{total}'}</code>.
                  </p>
                </div>

                <label className="flex min-h-[44px] lg:min-h-0 items-start justify-between gap-5 cursor-pointer">
                  <div className="space-y-0.5">
                    <span className="block text-[14px] lg:text-[13.5px] font-medium text-[#1F1F1F] dark:text-[#DFDFDF]">
                      Part headers
                    </span>
                    <span className="block text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                      Wrap with <code className="font-mono">[START PART X/Y]</code> inside limit.
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={addChatWrapper}
                    onClick={() => setAddChatWrapper((prev) => !prev)}
                    className={`relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#141414] ${
                      addChatWrapper ? 'bg-[#2B2B2B] dark:bg-[#CFCFCF]' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full shadow-xs transition-transform duration-150 ${
                        addChatWrapper ? 'translate-x-6 bg-[#F2F2F2] dark:bg-[#161616]' : 'translate-x-1 bg-[#F5F5F5] dark:bg-[#C2C2C2]'
                      }`}
                    />
                  </button>
                </label>

                <label
                  className={`flex min-h-[44px] lg:min-h-0 items-start justify-between gap-5 ${
                    fenceModeAvailable ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="space-y-0.5">
                    <span className="block text-[14px] lg:text-[13.5px] font-medium text-[#1F1F1F] dark:text-[#DFDFDF]">
                      Repair code fences
                    </span>
                    <span className="block text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                      Reopen split <code className="font-mono">```</code> blocks in copied output.
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    disabled={!fenceModeAvailable}
                    aria-checked={fenceModeAvailable && autoRepairFences}
                    onClick={() => setAutoRepairFences((prev) => !prev)}
                    className={`relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#141414] ${
                      fenceModeAvailable && autoRepairFences
                        ? 'bg-[#2B2B2B] dark:bg-[#CFCFCF]'
                        : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full shadow-xs transition-transform duration-150 ${
                        fenceModeAvailable && autoRepairFences ? 'translate-x-6 bg-[#F2F2F2] dark:bg-[#161616]' : 'translate-x-1 bg-[#F5F5F5] dark:bg-[#C2C2C2]'
                      }`}
                    />
                  </button>
                </label>
              </div>
            </section>
  );

  const segmentsSection = (
          <section aria-labelledby="step-output-heading" className="space-y-4">
            {/* Stable Output Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-h-[48px]">
              <div className="min-w-0">
                <h2
                  id="step-output-heading"
                  className="text-[15.5px] lg:text-[15px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF] whitespace-nowrap"
                >
                  {viewport === 'desktop' && (
                    <span className="font-mono text-xs text-neutral-400 dark:text-neutral-500 mr-2 tabular-nums">
                      04.
                    </span>
                  )}
                  Segments
                </h2>
                <p className="mt-0.5 text-[12.5px] lg:text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                  {totalChunks === 0
                    ? 'Empty'
                    : `${totalChunks} ${totalChunks === 1 ? 'part' : 'parts'} · ${copiedCount} copied`}
                </p>
              </div>

              {totalChunks > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleCollapseAll}
                    className="inline-flex h-10 lg:h-9 items-center gap-1.5 rounded-lg border border-[#D4D4D4] bg-[#F4F4F4] px-3.5 lg:px-3 text-[13px] lg:text-xs font-medium text-[#3A3A3A] transition-colors hover:bg-[#EAEAEA] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 whitespace-nowrap shrink-0 dark:border-[#2C2C2C] dark:bg-[#1B1B1B] dark:text-[#CFCFCF] dark:hover:bg-[#242424]"
                  >
                    {allCollapsed ? (
                      <>
                        <ChevronsUpDown className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                        <span>Expand</span>
                      </>
                    ) : (
                      <>
                        <ChevronsDownUp className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                        <span>Collapse</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadAll}
                    title="Download all parts"
                    aria-label="Download all parts as text file"
                    className="inline-flex h-10 w-10 lg:h-9 lg:w-9 items-center justify-center rounded-lg border border-[#D4D4D4] bg-[#F4F4F4] text-[#3A3A3A] transition-colors hover:bg-[#EAEAEA] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 shrink-0 dark:border-[#2C2C2C] dark:bg-[#1B1B1B] dark:text-[#CFCFCF] dark:hover:bg-[#242424]"
                  >
                    <Download className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                  </button>

                  {copiedCount > 0 && !allCopied && (
                    <button
                      type="button"
                      onClick={() => {
                        setCopiedIndices(new Set());
                        setRecentlyCopiedIndex(null);
                        setLiveAnnouncement('Reset copied progress.');
                      }}
                      className="inline-flex h-10 lg:h-9 items-center gap-1.5 rounded-lg border border-[#D4D4D4] bg-[#F4F4F4] px-3.5 lg:px-3 text-[13px] lg:text-xs font-medium text-[#3A3A3A] transition-colors hover:bg-[#EAEAEA] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 whitespace-nowrap shrink-0 dark:border-[#2C2C2C] dark:bg-[#1B1B1B] dark:text-[#CFCFCF] dark:hover:bg-[#242424]"
                    >
                      <RotateCcw className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCopyNextUncopied}
                    className={`inline-flex h-10 lg:h-9 items-center gap-1.5 rounded-lg px-4 text-[13px] lg:text-xs font-semibold transition-colors duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 whitespace-nowrap shrink-0 ${
                      allCopied
                        ? 'bg-[#2F5243] text-[#F4F7F5] hover:bg-[#264336] dark:bg-[#2E4F40] dark:text-[#EEF4F1] dark:hover:bg-[#38604E]'
                        : 'bg-[#262626] text-[#F5F5F5] hover:bg-[#383838] dark:bg-[#D4D4D4] dark:text-[#141414] dark:hover:bg-[#E3E3E3]'
                    }`}
                  >
                    {allCopied ? (
                      <>
                        <Check className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                        <span>Reset</span>
                      </>
                    ) : (
                      <>
                        <CopyCheck className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
                        <span>Copy next ({nextUncopiedPart})</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Calm Zero-Data-Loss Verification Line */}
            {totalChunks > 0 && (
              <div
                className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-xl border px-4 sm:px-5 py-3 text-[13px] ${
                  splitResult.isLossless
                    ? 'border-[#C2D0C8] bg-[#EDF2EF] text-[#223B30] dark:border-[#2A3B33] dark:bg-[#141C18] dark:text-[#BBD3C7]'
                    : 'border-[#DEC4C4] bg-[#FAF2F2] text-[#5C2424] dark:border-[#4A2B2B] dark:bg-[#1F1313] dark:text-[#E6B2B2]'
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  {splitResult.isLossless ? (
                    <CheckCircle2
                      className="h-4 w-4 text-[#37614E] dark:text-[#78B097] shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertTriangle
                      className="h-4 w-4 text-[#8C3B3B] dark:text-[#DC9494] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-semibold">
                    {splitResult.isLossless ? 'Lossless verified' : 'Check failed'}
                  </span>
                  <span className="opacity-35" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-mono tabular-nums">
                    {splitResult.reconstructedCharCount.toLocaleString()} /{' '}
                    {splitResult.originalCharCount.toLocaleString()} chars
                  </span>
                </div>

                <div className="text-xs">
                  {splitResult.overLimitCount > 0 ? (
                    <span className="inline-flex items-center gap-1 font-medium text-[#6E4D1F] dark:text-[#D8B480] whitespace-nowrap">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {splitResult.overLimitCount} over limit
                    </span>
                  ) : splitResult.hardSplitCount > 0 ? (
                    <span className="inline-flex items-center gap-1 font-medium text-[#6E4D1F] dark:text-[#D8B480] whitespace-nowrap">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {splitResult.hardSplitCount} hard{' '}
                      {splitResult.hardSplitCount === 1 ? 'cut' : 'cuts'}
                    </span>
                  ) : (
                    <span className="font-medium text-[#2D5040] dark:text-[#98C4B0] whitespace-nowrap tabular-nums">
                      Max {maxLimit.toLocaleString()} {unit === 'bytes' ? 'bytes' : 'chars'}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Empty State or Spacious Segment List */}
            {totalChunks === 0 ? (
              <div className="flex min-h-[280px] lg:min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-[#C9C9C9] bg-[#F5F5F5] px-6 py-12 lg:py-14 text-center dark:border-[#2E2E2E] dark:bg-[#161616]">
                <FileText
                  className="h-9 w-9 text-neutral-300 dark:text-neutral-600 mb-3.5"
                  aria-hidden="true"
                />
                <h3 className="text-[16px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF]">
                  No segments yet
                </h3>
                <p className="mt-1.5 max-w-sm text-[14px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Paste text, upload a file, or load the sample.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="inline-flex h-11 lg:h-10 items-center gap-2 rounded-lg bg-[#262626] px-4.5 lg:px-4 text-[13.5px] lg:text-xs font-semibold text-[#F4F4F4] transition-colors hover:bg-[#383838] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 dark:bg-[#D4D4D4] dark:text-[#141414] dark:hover:bg-[#E2E2E2]"
                  >
                    <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Load sample</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-11 lg:h-10 items-center gap-2 rounded-lg border border-[#CFCFCF] bg-[#F4F4F4] px-4.5 lg:px-4 text-[13.5px] lg:text-xs font-semibold text-[#333333] transition-colors hover:bg-[#EAEAEA] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 dark:border-[#2E2E2E] dark:bg-[#1D1D1D] dark:text-[#D0D0D0] dark:hover:bg-[#262626]"
                  >
                    <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Upload file</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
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
                  <div className="flex items-center justify-center pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((prev) => Math.min(totalChunks, prev + VISIBLE_INCREMENT))
                      }
                      className="inline-flex h-11 lg:h-10 items-center rounded-lg border border-[#CFCFCF] bg-[#F4F4F4] px-5 text-[13.5px] lg:text-xs font-semibold text-[#333333] transition-colors hover:bg-[#EAEAEA] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 dark:border-[#2E2E2E] dark:bg-[#1A1A1A] dark:text-[#D0D0D0] dark:hover:bg-[#242424]"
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
    <div className="min-h-screen bg-[#ECECEC] text-[#1F1F1F] transition-colors duration-150 dark:bg-[#101010] dark:text-[#E0E0E0]">
      {/* Screen-reader status announcer */}
      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {viewport === 'mobile' && (
        <div className="flex min-h-[100svh] flex-col bg-[#F0F1F2] dark:bg-[#0E0F11]">
          {/* Hidden shared file input so Upload works from both Split and Parts tabs */}
          <input
            ref={fileInputRef}
            type="file"
            accept={SUPPORTED_EXTENSIONS}
            onChange={handleFileChange}
            className="hidden"
          />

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
                  <span>ChunkStudio</span>
                </button>
              )}

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/[0.045] text-[#2C3035] transition-colors active:bg-black/[0.09] dark:bg-white/[0.06] dark:text-[#D5D9DF] dark:active:bg-white/[0.11]"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  ) : (
                    <Moon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open options menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/[0.045] text-[#2C3035] transition-colors active:bg-black/[0.09] dark:bg-white/[0.06] dark:text-[#D5D9DF] dark:active:bg-white/[0.11]"
                >
                  <MoreHorizontal className="h-[19px] w-[19px] shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          </header>

          {/* Calm, spacious single-pane mobile workspace */}
          <main
            id="workspace"
            className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))]"
          >
            {activeTab === 'source' && (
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
            )}

            {activeTab === 'rules' && (
              <MobileRulesView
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
                onGoToParts={() => handleSelectTab('parts')}
              />
            )}

            {activeTab === 'parts' && (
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
            )}

            {activeTab === 'history' && (
              <HistoryView
                entries={historyEntries}
                activeEntryId={activeHistoryId}
                hasCurrentSource={Boolean(sourceText.trim())}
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
            partsCount={totalChunks}
            historyCount={historyEntries.filter((e) => !e.archived).length}
            hasIssue={hasSegmentIssue}
          />

          <MobileMenuSheet
            open={mobileMenuOpen}
            theme={theme}
            hasSourceText={Boolean(sourceText)}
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
            partsCount={totalChunks}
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
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#DCDCDC] pb-4 dark:border-[#242424]">
                  <h1 className="text-[22px] font-semibold tracking-tight text-[#1A1A1A] dark:text-[#EAEAEA]">
                    {activeTab === 'source'
                      ? 'Split workspace'
                      : activeTab === 'rules'
                      ? 'Rules & limits'
                      : activeTab === 'parts'
                      ? 'Segments'
                      : 'Guide & FAQ'}
                  </h1>
                  <div className="flex items-center gap-3 text-[12.5px] text-neutral-500 tabular-nums dark:text-neutral-400">
                    <span>
                      {activeModeMeta.label} · {maxLimit.toLocaleString()} {unit === 'bytes' ? 'bytes' : 'chars'}
                    </span>
                    {activeTab === 'source' && (
                      <button
                        type="button"
                        onClick={() => handleSelectTab('rules')}
                        className="inline-flex h-9 items-center rounded-lg border border-[#D4D4D4] bg-[#F4F4F4] px-3 text-xs font-medium text-[#2A2A2A] transition-colors hover:bg-[#EAEAEA] active:scale-[0.97] whitespace-nowrap shrink-0 dark:border-[#2C2C2C] dark:bg-[#1B1B1B] dark:text-[#D4D4D4] dark:hover:bg-[#242424]"
                      >
                        Adjust rules
                      </button>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'source' && (
                <div className="grid grid-cols-1 min-[900px]:grid-cols-12 items-start gap-6">
                  <div className="min-[900px]:col-span-6 min-w-0">{sourceSection}</div>
                  <div className="min-[900px]:col-span-6 min-w-0">{segmentsSection}</div>
                </div>
              )}

              {activeTab === 'rules' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 min-[840px]:grid-cols-12 items-start gap-6">
                    <div className="min-[840px]:col-span-6 min-w-0">{splitRulesSection}</div>
                    <div className="min-[840px]:col-span-6 min-w-0">{aiLimitsSection}</div>
                  </div>
                  {totalChunks > 0 && (
                    <div className="flex items-center justify-between gap-4 rounded-xl border border-[#D8D8D8] bg-[#F4F4F4] px-5 py-3.5 text-[13.5px] dark:border-[#262626] dark:bg-[#161616]">
                      <span className="inline-flex items-center gap-2 font-medium text-[#1F1F1F] tabular-nums dark:text-[#DFDFDF]">
                        {splitResult.isLossless ? (
                          <CheckCircle2 className="h-4 w-4 text-[#37614E] dark:text-[#78B097]" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-[#8C3B3B] dark:text-[#DC9494]" aria-hidden="true" />
                        )}
                        {totalChunks} {totalChunks === 1 ? 'part' : 'parts'} ·{' '}
                        {splitResult.isLossless ? 'Lossless verified' : 'Check failed'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectTab('parts')}
                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#262626] px-4 text-[13px] font-semibold text-[#F4F4F4] hover:bg-[#383838] active:scale-[0.97] whitespace-nowrap shrink-0 dark:bg-[#D4D4D4] dark:text-[#141414]"
                      >
                        <span>Open segments</span>
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'parts' && <div className="mx-auto max-w-3xl">{segmentsSection}</div>}
              {activeTab === 'history' && (
                <HistoryView
                  entries={historyEntries}
                  activeEntryId={activeHistoryId}
                  hasCurrentSource={Boolean(sourceText.trim())}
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
          {/* Top Bar Contract: Wordmark — 4 clean links — 1 action */}
          <header className="sticky top-0 z-30 border-b border-[#D6D6D6] bg-[#ECECEC]/97 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-[#242424] dark:bg-[#101010]/97 dark:shadow-[0_1px_8px_rgba(0,0,0,0.35)]">
            <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-8 px-5 sm:px-8 lg:px-10">
              <button
                type="button"
                onClick={() => {
                  setDesktopView('workspace');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="inline-flex items-center gap-2.5 text-[19px] font-bold tracking-tight text-[#1F1F1F] dark:text-[#DFDFDF] whitespace-nowrap shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40"
              >
                <BrandIcon className="h-6 w-6" />
                <span>ChunkStudio</span>
              </button>

              <nav
                aria-label="Primary navigation"
                className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600 dark:text-neutral-400"
              >
                <button
                  type="button"
                  onClick={() => {
                    setDesktopView('workspace');
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  aria-current={desktopView === 'workspace' ? 'page' : undefined}
                  className={`transition-colors whitespace-nowrap shrink-0 ${
                    desktopView === 'workspace'
                      ? 'text-[#171717] dark:text-[#F0F0F0] font-semibold'
                      : 'hover:text-neutral-900 dark:hover:text-neutral-100'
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
                  className={`transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    desktopView === 'history'
                      ? 'text-[#171717] dark:text-[#F0F0F0] font-semibold'
                      : 'hover:text-neutral-900 dark:hover:text-neutral-100'
                  }`}
                >
                  {historyEntries.filter((e) => !e.archived).length > 0
                    ? `History · ${historyEntries.filter((e) => !e.archived).length}`
                    : 'History'}
                </button>
                <a
                  href="#how-it-works"
                  onClick={() => setDesktopView('workspace')}
                  className="hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Guide
                </a>
                <a
                  href="#faq"
                  onClick={() => setDesktopView('workspace')}
                  className="hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0"
                >
                  FAQ
                </a>
              </nav>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setUpdateModalOpen(true)}
                  aria-label="Check for updates"
                  title="Check for updates"
                  className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-[#D4D4D4] bg-[#F4F4F4] text-[#3A3A3A] transition-colors duration-150 hover:bg-[#EAEAEA] hover:text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 shrink-0 dark:border-[#2C2C2C] dark:bg-[#1B1B1B] dark:text-[#CFCFCF] dark:hover:bg-[#242424]"
                >
                  <ArrowDownToLine className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleToggleTheme}
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex h-10 sm:h-9 items-center gap-2 rounded-lg border border-[#D4D4D4] bg-[#F4F4F4] px-3.5 text-xs font-medium text-[#3A3A3A] transition-colors duration-150 hover:bg-[#EAEAEA] hover:text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/40 whitespace-nowrap shrink-0 dark:border-[#2C2C2C] dark:bg-[#1B1B1B] dark:text-[#CFCFCF] dark:hover:bg-[#242424]"
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Light</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Dark</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Main Studio or Dedicated History Area */}
          {desktopView === 'history' ? (
            <main id="workspace" className="mx-auto min-h-[72svh] max-w-[1360px] px-5 sm:px-8 lg:px-10 pt-9 pb-20">
              <HistoryView
                entries={historyEntries}
                activeEntryId={activeHistoryId}
                hasCurrentSource={Boolean(sourceText.trim())}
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
              <main id="workspace" className="mx-auto max-w-[1360px] px-5 sm:px-8 lg:px-10 pt-8 sm:pt-10 pb-16">
                <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div className="max-w-2xl">
                    <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-[-0.025em] leading-[1.18] text-[#1F1F1F] dark:text-[#DFDFDF] [text-wrap:balance]">
                      Lossless text splitter
                    </h1>
                    <p className="mt-2 text-[15px] leading-[1.6] text-neutral-600 dark:text-neutral-400">
                      Split files, code, and scripts cleanly—then fit AI or TTS limits.
                    </p>
                  </div>
                  <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 whitespace-nowrap pb-1">
                    Local only
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
                  <div className="lg:col-span-6 space-y-6">
                    {sourceSection}
                    {splitRulesSection}
                    {aiLimitsSection}
                  </div>
                  <div className="lg:col-span-6">{segmentsSection}</div>
                </div>
              </main>

              {/* Editorial Guide & FAQ */}
              <GuideAndFaq />
            </>
          )}

          {/* Minimal Footer */}
          <footer className="border-t border-[#D6D6D6] dark:border-[#262626]">
            <div className="mx-auto flex max-w-[1360px] flex-col gap-2 px-5 py-7 text-xs text-neutral-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10 dark:text-neutral-400">
              <span>ChunkStudio — Lossless text splitter</span>
              <a
                href="#workspace"
                className="hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap"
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
