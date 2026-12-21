import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  History as HistoryIcon,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { SPLIT_MODES } from '../data/presetsAndSamples';
import type { HistoryEntry } from '../utils/historyStore';
import { downloadTextFile } from '../utils/clipboard';

interface HistoryViewProps {
  entries: HistoryEntry[];
  activeEntryId: string | null;
  hasCurrentSource: boolean;
  readingFont: 'mono' | 'sans';
  compact?: boolean;
  onRestore: (entry: HistoryEntry) => void;
  onArchiveMany: (ids: string[], archived: boolean) => void;
  onDeleteMany: (ids: string[]) => void;
  onClearArchived: () => void;
  onClearAllHistory: () => void;
  onClearCookiesAndPrefs: (resetFirstLaunch: boolean) => void;
  onStartNew: () => void;
}

type HistoryFilter = 'active' | 'archived';
type PendingConfirm = 'batchDelete' | 'clearArchived' | 'clearAll' | 'clearCookies' | null;

const MODE_LABEL_MAP = new Map<string, string>(SPLIT_MODES.map((m) => [m.id, m.label]));

function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(timestamp).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

function getPreviewSnippet(content: string): string {
  const compact = content.replace(/\s+/g, ' ').trim();
  if (!compact) return '(empty text)';
  return compact.length > 140 ? `${compact.slice(0, 140)}…` : compact;
}

export function HistoryView({
  entries,
  activeEntryId,
  hasCurrentSource,
  readingFont,
  compact = false,
  onRestore,
  onArchiveMany,
  onDeleteMany,
  onClearArchived,
  onClearAllHistory,
  onClearCookiesAndPrefs,
  onStartNew,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [showClearMenu, setShowClearMenu] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  const [resetFirstLaunch, setResetFirstLaunch] = useState(false);

  const activeCount = useMemo(() => entries.filter((e) => !e.archived).length, [entries]);
  const archivedCount = useMemo(() => entries.filter((e) => e.archived).length, [entries]);

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filter === 'active' ? entry.archived : !entry.archived) return false;
      if (!query) return true;
      return (
        entry.title.toLowerCase().includes(query) ||
        entry.fileName.toLowerCase().includes(query) ||
        entry.content.toLowerCase().includes(query)
      );
    });
  }, [entries, filter, searchQuery]);

  const previewEntry = useMemo(() => {
    if (previewId) {
      const found = filteredEntries.find((e) => e.id === previewId);
      if (found) return found;
    }
    return filteredEntries[0] ?? null;
  }, [filteredEntries, previewId]);

  const visibleSelectedIds = useMemo(
    () => filteredEntries.filter((e) => selectedIds.has(e.id)).map((e) => e.id),
    [filteredEntries, selectedIds]
  );

  const allVisibleSelected =
    filteredEntries.length > 0 && visibleSelectedIds.length === filteredEntries.length;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setPendingConfirm(null);
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredEntries.map((e) => e.id)));
    }
    setPendingConfirm(null);
  };

  const switchFilter = (next: HistoryFilter) => {
    setFilter(next);
    setSelectedIds(new Set());
    setPreviewId(null);
    setMobileSheetOpen(false);
    setPendingConfirm(null);
  };

  const handleRowPreview = (entry: HistoryEntry) => {
    setPreviewId(entry.id);
    setMobileSheetOpen(true);
  };

  const handleBatchArchive = () => {
    if (!visibleSelectedIds.length) return;
    onArchiveMany(visibleSelectedIds, filter === 'active');
    setSelectedIds(new Set());
    setPendingConfirm(null);
    if (previewId && visibleSelectedIds.includes(previewId)) {
      setPreviewId(null);
      setMobileSheetOpen(false);
    }
  };

  const handleBatchDeleteConfirm = () => {
    if (!visibleSelectedIds.length) return;
    onDeleteMany(visibleSelectedIds);
    setSelectedIds(new Set());
    setPendingConfirm(null);
    if (previewId && visibleSelectedIds.includes(previewId)) {
      setPreviewId(null);
      setMobileSheetOpen(false);
    }
  };

  const handleSingleDelete = (entry: HistoryEntry) => {
    onDeleteMany([entry.id]);
    setSelectedIds((prev) => {
      if (!prev.has(entry.id)) return prev;
      const next = new Set(prev);
      next.delete(entry.id);
      return next;
    });
    if (previewId === entry.id) {
      setPreviewId(null);
      setMobileSheetOpen(false);
    }
  };

  const handleSingleArchive = (entry: HistoryEntry) => {
    onArchiveMany([entry.id], !entry.archived);
    if (previewId === entry.id) {
      setPreviewId(null);
      setMobileSheetOpen(false);
    }
  };

  const handleDownloadOriginal = (entry: HistoryEntry) => {
    const safeName = entry.fileName.trim() || `${entry.title.replace(/[^a-zA-Z0-9._-]+/g, '-')}.txt`;
    downloadTextFile(safeName, entry.content);
  };

  const renderPreviewContent = (entry: HistoryEntry, isSheet: boolean) => {
    const modeLabel = MODE_LABEL_MAP.get(entry.settings.mode) ?? entry.settings.mode;
    return (
      <div className="flex h-full flex-col">
        {/* Preview Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E5E5] bg-[#F4F4F4] px-5 py-4 dark:border-[#262626] dark:bg-[#161616]">
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="truncate text-[16px] font-semibold text-[#1A1A1A] dark:text-[#EAEAEA]">
              {entry.title}
            </h3>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
              <span>{entry.charCount.toLocaleString()} chars</span>
              <span aria-hidden="true">·</span>
              <span>{entry.byteCount.toLocaleString()} bytes</span>
              <span aria-hidden="true">·</span>
              <span>
                {entry.partsCount} {entry.partsCount === 1 ? 'part' : 'parts'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{modeLabel}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-neutral-500 tabular-nums dark:text-neutral-400">
              <span>{formatRelativeTime(entry.updatedAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">FNV {entry.checksum}</span>
              {entry.sourceType === 'upload' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Uploaded file</span>
                </>
              )}
              {entry.sourceType === 'sample' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>First-launch sample</span>
                </>
              )}
            </div>
          </div>
          {isSheet && (
            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              aria-label="Close preview"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-[#E4E4E4] hover:text-[#1F1F1F] dark:text-neutral-400 dark:hover:bg-[#262626] dark:hover:text-[#E2E2E2]"
            >
              <X className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Scrollable Lossless Preview */}
        <pre
          dir="auto"
          className={`flex-1 overflow-y-auto whitespace-pre-wrap break-words bg-[#FBFBFB] px-5 py-4.5 text-[14px] leading-[1.7] text-[#1A1A1A] selection:bg-neutral-300/60 dark:bg-[#1C1C1C] dark:text-[#E2E2E2] dark:selection:bg-neutral-700 ${
            isSheet ? 'max-h-[48svh] min-h-[160px]' : 'max-h-[480px] min-h-[260px]'
          } ${readingFont === 'mono' ? 'font-mono' : 'font-sans'}`}
        >
          {entry.content}
        </pre>

        {/* Actions Footer */}
        <div
          className={`${
            isSheet
              ? 'flex flex-col gap-2.5 px-4 py-3.5'
              : 'flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5'
          } border-t border-[#E6E6E6] bg-[#F7F7F7] dark:border-[#262626] dark:bg-[#151515]`}
        >
          {isSheet ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onRestore(entry);
                }}
                className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#1C1E21] px-4 text-[14.5px] font-semibold tracking-[-0.01em] text-[#F7F8F9] shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition-all duration-150 active:scale-[0.985] dark:bg-[#EAECEF] dark:text-[#121417]"
              >
                <ExternalLink className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                <span>Open in editor</span>
              </button>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadOriginal(entry)}
                  className="inline-flex h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#E8EAED]/85 px-2 text-[13px] font-medium text-[#26292E] transition-colors active:bg-[#DCE0E4] dark:bg-[#22252A] dark:text-[#DFE3E8] dark:active:bg-[#2C3036]"
                >
                  <Download className="h-[15px] w-[15px] shrink-0 opacity-80" aria-hidden="true" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSingleArchive(entry)}
                  className="inline-flex h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#E8EAED]/85 px-2 text-[13px] font-medium text-[#26292E] transition-colors active:bg-[#DCE0E4] dark:bg-[#22252A] dark:text-[#DFE3E8] dark:active:bg-[#2C3036]"
                >
                  {entry.archived ? (
                    <>
                      <ArchiveRestore className="h-[15px] w-[15px] shrink-0 opacity-80" aria-hidden="true" />
                      <span>Restore</span>
                    </>
                  ) : (
                    <>
                      <Archive className="h-[15px] w-[15px] shrink-0 opacity-80" aria-hidden="true" />
                      <span>Archive</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSingleDelete(entry)}
                  className="inline-flex h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#F3E7E7] px-2 text-[13px] font-medium text-[#8F2F2F] transition-colors active:bg-[#EBDADA] dark:bg-[#291919] dark:text-[#E59898] dark:active:bg-[#352020]"
                >
                  <Trash2 className="h-[15px] w-[15px] shrink-0 opacity-85" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDownloadOriginal(entry)}
                  aria-label="Download original file"
                  title="Download original"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#D4D4D4] bg-[#FBFBFB] text-[#3F3F3F] transition-colors hover:bg-[#EAEAEA] dark:border-[#303030] dark:bg-[#202020] dark:text-[#C5C5C5] dark:hover:bg-[#2A2A2A]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSingleArchive(entry)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D4D4D4] bg-[#FBFBFB] px-3 text-[13px] font-medium text-[#3F3F3F] transition-colors hover:bg-[#EAEAEA] whitespace-nowrap shrink-0 dark:border-[#303030] dark:bg-[#202020] dark:text-[#C5C5C5] dark:hover:bg-[#2A2A2A]"
                >
                  {entry.archived ? (
                    <>
                      <ArchiveRestore className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Restore</span>
                    </>
                  ) : (
                    <>
                      <Archive className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Archive</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSingleDelete(entry)}
                  aria-label="Delete history item"
                  title="Delete"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#D4D4D4] bg-[#FBFBFB] text-[#6B4141] transition-colors hover:bg-[#F9F2F2] hover:text-[#863838] dark:border-[#303030] dark:bg-[#202020] dark:text-[#D19D9D] dark:hover:bg-[#231515]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onRestore(entry);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#262626] px-4 text-[13px] font-semibold text-[#F4F4F4] transition-colors hover:bg-[#383838] active:scale-[0.97] whitespace-nowrap shrink-0 dark:bg-[#D4D4D4] dark:text-[#141414] dark:hover:bg-[#E3E3E3]"
              >
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Open in editor</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <section aria-labelledby="history-heading" className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="history-heading"
            className={`${
              compact ? 'text-[22px] leading-tight' : 'text-[24px] sm:text-[28px]'
            } font-semibold tracking-tight text-[#141414] dark:text-[#F0F0F0]`}
          >
            History
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#6B6B6B] tabular-nums dark:text-[#969696]">
            Stored locally · {activeCount} active
            {archivedCount > 0 ? ` · ${archivedCount} archived` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!compact && hasCurrentSource && (
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex h-10 lg:h-9 items-center gap-1.5 rounded-lg border border-[#CFCFCF] bg-[#FBFBFB] px-3.5 lg:px-3 text-[13px] lg:text-xs font-medium text-[#1F1F1F] transition-colors hover:bg-[#EAEAEA] active:scale-[0.97] whitespace-nowrap shrink-0 dark:border-[#303030] dark:bg-[#1E1E1E] dark:text-[#DFDFDF] dark:hover:bg-[#262626]"
            >
              <FilePlus2 className="h-4 w-4 lg:h-3.5 lg:w-3.5 shrink-0" aria-hidden="true" />
              <span>New blank</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowClearMenu((prev) => !prev);
              setPendingConfirm(null);
            }}
            aria-expanded={showClearMenu}
            className={`inline-flex ${
              compact ? 'h-10 rounded-[12px] px-3.5 text-[13px]' : 'h-10 lg:h-9 rounded-lg px-3.5 lg:px-3 text-[13px] lg:text-xs border'
            } items-center gap-1.5 font-medium transition-colors whitespace-nowrap shrink-0 ${
              showClearMenu
                ? 'border-[#1C1E21] bg-[#1C1E21] text-[#F7F8F9] dark:border-[#EAECEF] dark:bg-[#EAECEF] dark:text-[#121417]'
                : compact
                ? 'bg-[#E6E8EB]/90 text-[#26292E] active:bg-[#DCE0E4] dark:bg-[#22252A] dark:text-[#DFE3E8] dark:active:bg-[#2C3036]'
                : 'border-[#D4D4D4] bg-[#F4F4F4] text-[#3A3A3A] hover:bg-[#EAEAEA] dark:border-[#2C2C2C] dark:bg-[#1B1B1B] dark:text-[#CFCFCF] dark:hover:bg-[#242424]'
            }`}
          >
            <Trash2 className="h-[15px] w-[15px] lg:h-3.5 lg:w-3.5 shrink-0 opacity-80" aria-hidden="true" />
            <span>{compact ? 'Clear' : 'Clear data'}</span>
          </button>
        </div>
      </div>

      {/* Expandable Local Storage & Cookie Clear Panel (two-step inline confirmation) */}
      {showClearMenu && (
        <div className="rounded-xl bg-[#E6E6E6]/75 p-4 sm:p-5 space-y-4 dark:bg-[#151515]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[14.5px] font-semibold text-[#1A1A1A] dark:text-[#EAEAEA]">
                Clear local data
              </h3>
              <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                Choose exactly what to remove from this browser or app.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowClearMenu(false);
                setPendingConfirm(null);
              }}
              aria-label="Close clear data options"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-[#DADADA] hover:text-[#1F1F1F] dark:text-neutral-400 dark:hover:bg-[#242424] dark:hover:text-[#E2E2E2]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* Clear Archived */}
            <div className="flex flex-col justify-between gap-3 rounded-lg bg-[#F4F4F4] p-3.5 dark:bg-[#1C1C1C]">
              <div>
                <p className="text-[13.5px] font-medium text-[#1F1F1F] dark:text-[#E2E2E2]">
                  Archived files
                </p>
                <p className="mt-0.5 text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                  {archivedCount} archived {archivedCount === 1 ? 'item' : 'items'}
                </p>
              </div>
              {pendingConfirm === 'clearArchived' ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearArchived();
                      setSelectedIds(new Set());
                      setPendingConfirm(null);
                    }}
                    className="h-9 flex-1 rounded-md bg-[#7A2E2E] px-2.5 text-xs font-semibold text-white hover:bg-[#662525]"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className="h-9 rounded-md border border-[#D4D4D4] px-2.5 text-xs font-medium text-[#3A3A3A] dark:border-[#303030] dark:text-[#CCCCCC]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={archivedCount === 0}
                  onClick={() => setPendingConfirm('clearArchived')}
                  className="h-9 rounded-md border border-[#D4D4D4] bg-[#FBFBFB] px-3 text-xs font-medium text-[#333333] hover:bg-[#EAEAEA] disabled:opacity-40 disabled:pointer-events-none dark:border-[#303030] dark:bg-[#222222] dark:text-[#D4D4D4] dark:hover:bg-[#2B2B2B]"
                >
                  Clear archived
                </button>
              )}
            </div>

            {/* Clear All History */}
            <div className="flex flex-col justify-between gap-3 rounded-lg bg-[#F4F4F4] p-3.5 dark:bg-[#1C1C1C]">
              <div>
                <p className="text-[13.5px] font-medium text-[#1F1F1F] dark:text-[#E2E2E2]">
                  All history
                </p>
                <p className="mt-0.5 text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                  {entries.length} total {entries.length === 1 ? 'item' : 'items'}
                </p>
              </div>
              {pendingConfirm === 'clearAll' ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllHistory();
                      setSelectedIds(new Set());
                      setPreviewId(null);
                      setMobileSheetOpen(false);
                      setPendingConfirm(null);
                    }}
                    className="h-9 flex-1 rounded-md bg-[#7A2E2E] px-2.5 text-xs font-semibold text-white hover:bg-[#662525]"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className="h-9 rounded-md border border-[#D4D4D4] px-2.5 text-xs font-medium text-[#3A3A3A] dark:border-[#303030] dark:text-[#CCCCCC]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={entries.length === 0}
                  onClick={() => setPendingConfirm('clearAll')}
                  className="h-9 rounded-md border border-[#D4D4D4] bg-[#FBFBFB] px-3 text-xs font-medium text-[#6B4141] hover:bg-[#F9F2F2] disabled:opacity-40 disabled:pointer-events-none dark:border-[#303030] dark:bg-[#222222] dark:text-[#D19D9D] dark:hover:bg-[#2A1A1A]"
                >
                  Clear all history
                </button>
              )}
            </div>

            {/* Clear Cookies & Preferences */}
            <div className="flex flex-col justify-between gap-3 rounded-lg bg-[#F4F4F4] p-3.5 dark:bg-[#1C1C1C]">
              <div className="space-y-2">
                <div>
                  <p className="text-[13.5px] font-medium text-[#1F1F1F] dark:text-[#E2E2E2]">
                    Cookies &amp; preferences
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                    Theme, font, saved split rules, and cookies.
                  </p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-[11.5px] text-neutral-600 dark:text-neutral-400">
                  <input
                    type="checkbox"
                    checked={resetFirstLaunch}
                    onChange={(e) => setResetFirstLaunch(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#262626] dark:accent-[#D4D4D4]"
                  />
                  <span>Show first-launch sample next open</span>
                </label>
              </div>
              {pendingConfirm === 'clearCookies' ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearCookiesAndPrefs(resetFirstLaunch);
                      setResetFirstLaunch(false);
                      setPendingConfirm(null);
                    }}
                    className="h-9 flex-1 rounded-md bg-[#7A2E2E] px-2.5 text-xs font-semibold text-white hover:bg-[#662525]"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className="h-9 rounded-md border border-[#D4D4D4] px-2.5 text-xs font-medium text-[#3A3A3A] dark:border-[#303030] dark:text-[#CCCCCC]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPendingConfirm('clearCookies')}
                  className="h-9 rounded-md border border-[#D4D4D4] bg-[#FBFBFB] px-3 text-xs font-medium text-[#333333] hover:bg-[#EAEAEA] dark:border-[#303030] dark:bg-[#222222] dark:text-[#D4D4D4] dark:hover:bg-[#2B2B2B]"
                >
                  Clear cookies &amp; prefs
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs + Search + Select All */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div
            role="group"
            aria-label="History filter"
            className={`${
              compact ? 'grid flex-1 grid-cols-2 rounded-[12px] bg-[#E6E8EB]/90 p-[3px] dark:bg-[#202328]' : 'inline-flex rounded-lg bg-[#E4E4E4] p-0.5 dark:bg-[#161616]'
            }`}
          >
            <button
              type="button"
              onClick={() => switchFilter('active')}
              aria-pressed={filter === 'active'}
              className={`${
                compact ? 'min-h-[36px] rounded-[9px]' : 'min-h-[38px] lg:min-h-[34px] rounded-md'
              } px-3.5 text-[13px] lg:text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 tabular-nums ${
                filter === 'active'
                  ? 'bg-[#F9F9FA] text-[#141619] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#31363D] dark:text-[#F2F4F6] dark:shadow-none'
                  : 'text-[#626870] active:text-[#1F2328] dark:text-[#8E95A0] dark:hover:text-neutral-200'
              }`}
            >
              Active · {activeCount}
            </button>
            <button
              type="button"
              onClick={() => switchFilter('archived')}
              aria-pressed={filter === 'archived'}
              className={`${
                compact ? 'min-h-[36px] rounded-[9px]' : 'min-h-[38px] lg:min-h-[34px] rounded-md'
              } px-3.5 text-[13px] lg:text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 tabular-nums ${
                filter === 'archived'
                  ? 'bg-[#F9F9FA] text-[#141619] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#31363D] dark:text-[#F2F4F6] dark:shadow-none'
                  : 'text-[#626870] active:text-[#1F2328] dark:text-[#8E95A0] dark:hover:text-neutral-200'
              }`}
            >
              Archived · {archivedCount}
            </button>
          </div>

          {filteredEntries.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAll}
              className="min-h-[40px] lg:min-h-[34px] rounded-[10px] px-3 text-[13px] lg:text-xs font-medium text-[#5A6068] active:bg-black/[0.05] hover:text-[#141619] whitespace-nowrap shrink-0 dark:text-[#98A0AA] dark:active:bg-white/[0.07] dark:hover:text-[#F2F4F6]"
            >
              {allVisibleSelected ? 'Deselect' : 'Select all'}
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-64 lg:w-72">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#868D97] dark:text-[#666D77]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search files or text…"
            aria-label="Search history"
            className={`${
              compact
                ? 'h-11 rounded-[14px] border-0 bg-[#F9F9FA] ring-1 ring-black/[0.048] dark:bg-[#17191C] dark:ring-white/[0.06]'
                : 'h-10 lg:h-9 rounded-lg border border-[#D4D4D4] bg-[#FBFBFB] dark:border-[#2E2E2E] dark:bg-[#1C1C1C]'
            } w-full pl-10 pr-9 text-[16px] lg:text-xs text-[#141619] placeholder:text-[#8D939C] focus:outline-none focus:ring-2 focus:ring-[#1C1E21]/18 dark:text-[#F2F4F6] dark:placeholder:text-[#5E6570] dark:focus:ring-white/20`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Contextual Batch Action Bar */}
      {visibleSelectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CFCFCF] bg-[#F4F4F4] px-4 py-3 dark:border-[#2E2E2E] dark:bg-[#1A1A1A]">
          <span className="text-[13px] font-medium text-[#1F1F1F] tabular-nums dark:text-[#E5E5E5]">
            {visibleSelectedIds.length} selected
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBatchArchive}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4D4D4] bg-[#FBFBFB] px-3 text-xs font-medium text-[#2A2A2A] hover:bg-[#EAEAEA] whitespace-nowrap shrink-0 dark:border-[#303030] dark:bg-[#222222] dark:text-[#D4D4D4] dark:hover:bg-[#2B2B2B]"
            >
              {filter === 'active' ? (
                <>
                  <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Archive</span>
                </>
              ) : (
                <>
                  <ArchiveRestore className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Restore</span>
                </>
              )}
            </button>

            {pendingConfirm === 'batchDelete' ? (
              <>
                <button
                  type="button"
                  onClick={handleBatchDeleteConfirm}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#7A2E2E] px-3 text-xs font-semibold text-white hover:bg-[#662525] whitespace-nowrap shrink-0"
                >
                  <span>Delete {visibleSelectedIds.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-[#D4D4D4] px-3 text-xs font-medium text-[#3A3A3A] dark:border-[#303030] dark:text-[#CCCCCC]"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setPendingConfirm('batchDelete')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4D4D4] bg-[#FBFBFB] px-3 text-xs font-medium text-[#6B4141] hover:bg-[#F9F2F2] whitespace-nowrap shrink-0 dark:border-[#303030] dark:bg-[#222222] dark:text-[#D19D9D] dark:hover:bg-[#2A1A1A]"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Delete selected</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Empty State or Master-Detail History Layout */}
      {filteredEntries.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-[#C9C9C9] bg-[#F5F5F5] px-6 py-12 text-center dark:border-[#2E2E2E] dark:bg-[#161616]">
          <HistoryIcon
            className="mb-3 h-8 w-8 text-neutral-300 dark:text-neutral-600"
            aria-hidden="true"
          />
          <h3 className="text-[15.5px] font-semibold text-[#1F1F1F] dark:text-[#DFDFDF]">
            {searchQuery
              ? 'No matching files'
              : filter === 'archived'
              ? 'No archived files'
              : 'No saved history yet'}
          </h3>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-neutral-500 dark:text-neutral-400">
            {searchQuery
              ? 'Try a different keyword or clear your search.'
              : filter === 'archived'
              ? 'Archive items from Active to keep them tucked away here.'
              : 'Every pasted note and uploaded file is saved locally here automatically.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 min-[900px]:grid-cols-12 items-start gap-5">
          {/* File List */}
          <div
            className={
              compact
                ? 'overflow-hidden rounded-[20px] bg-[#F9F9FA] ring-1 ring-black/[0.048] divide-y divide-black/[0.045] dark:bg-[#17191C] dark:ring-white/[0.06] dark:divide-white/[0.055]'
                : 'min-[900px]:col-span-5 space-y-2.5'
            }
          >
            {filteredEntries.map((entry) => {
              const isSelected = selectedIds.has(entry.id);
              const isPreviewed = previewEntry?.id === entry.id;
              const isCurrent = activeEntryId === entry.id;
              const modeLabel = MODE_LABEL_MAP.get(entry.settings.mode) ?? entry.settings.mode;

              return (
                <article
                  key={entry.id}
                  className={
                    compact
                      ? `group flex items-start gap-0.5 transition-colors duration-150 ${
                          isSelected
                            ? 'bg-[#F3F3F3] dark:bg-[#202020]'
                            : 'bg-transparent active:bg-[#F5F5F5] dark:active:bg-[#1E1E1E]'
                        }`
                      : `group flex items-start gap-1 rounded-xl border transition-colors duration-150 ${
                          isPreviewed
                            ? 'border-[#3D3D3D] bg-[#FBFBFB] dark:border-[#8C8C8C] dark:bg-[#1E1E1E]'
                            : isSelected
                            ? 'border-[#8C8C8C] bg-[#F7F7F7] dark:border-[#555555] dark:bg-[#1A1A1A]'
                            : 'border-[#D8D8D8] bg-[#F4F4F4] hover:bg-[#F9F9F9] dark:border-[#262626] dark:bg-[#161616] dark:hover:bg-[#1A1A1A]'
                        }`
                  }
                >
                  {/* Touch-friendly batch checkbox */}
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    aria-label={`Select ${entry.title}`}
                    onClick={() => toggleSelect(entry.id)}
                    className="flex h-12 w-11 shrink-0 items-center justify-center pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-neutral-500/40 rounded-l-xl"
                  >
                    <span
                      className={`flex h-[18px] w-[18px] items-center justify-center rounded border transition-colors ${
                        isSelected
                          ? 'border-[#262626] bg-[#262626] text-[#F4F4F4] dark:border-[#D4D4D4] dark:bg-[#D4D4D4] dark:text-[#141414]'
                          : 'border-[#B8B8B8] bg-[#FBFBFB] dark:border-[#444444] dark:bg-[#141414]'
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />}
                    </span>
                  </button>

                  {/* Main clickable preview body */}
                  <button
                    type="button"
                    onClick={() => handleRowPreview(entry)}
                    className="min-w-0 flex-1 py-3 pr-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-neutral-500/40 rounded-r-xl"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <FileText
                          className="h-3.5 w-3.5 shrink-0 text-neutral-400 dark:text-neutral-500"
                          aria-hidden="true"
                        />
                        <span className="truncate text-[14px] font-semibold text-[#1A1A1A] dark:text-[#EAEAEA]">
                          {entry.title}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11.5px] text-neutral-500 tabular-nums dark:text-neutral-400 whitespace-nowrap">
                        {formatRelativeTime(entry.updatedAt)}
                      </span>
                    </div>

                    <p
                      dir="auto"
                      className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-neutral-600 dark:text-neutral-400"
                    >
                      {getPreviewSnippet(entry.content)}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-neutral-500 tabular-nums dark:text-neutral-400">
                      <span>{entry.charCount.toLocaleString()} chars</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {entry.partsCount} {entry.partsCount === 1 ? 'part' : 'parts'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{modeLabel}</span>
                      {isCurrent && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#2F5A47] dark:text-[#86B8A1]">
                            Open
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                </article>
              );
            })}
          </div>

          {/* Desktop & Landscape Tablet Master-Detail Preview Panel */}
          {previewEntry && (
            <div className="hidden min-[900px]:block min-[900px]:col-span-7 sticky top-20 overflow-hidden rounded-xl border border-[#D8D8D8] bg-[#FBFBFB] dark:border-[#262626] dark:bg-[#1C1C1C]">
              {renderPreviewContent(previewEntry, false)}
            </div>
          )}
        </div>
      )}

      {/* Mobile & Portrait Tablet Bottom-Sheet Preview Drawer */}
      {mobileSheetOpen && previewEntry && (
        <div
          className="min-[900px]:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/40 dark:bg-black/65"
          onClick={() => setMobileSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewEntry.title}`}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-t-[28px] bg-[#F0F1F2] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_32px_rgba(0,0,0,0.14)] dark:bg-[#141619] dark:shadow-[0_-12px_36px_rgba(0,0,0,0.55)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
              <span className="h-1 w-9 rounded-full bg-black/[0.16] dark:bg-white/[0.18]" />
            </div>
            {renderPreviewContent(previewEntry, true)}
          </div>
        </div>
      )}
    </section>
  );
}
