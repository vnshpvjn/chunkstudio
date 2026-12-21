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

const SURFACE_CARD =
  'rounded-[20px] bg-[#FAFAFA] ring-1 ring-black/[0.055] dark:bg-[#17191C] dark:ring-white/[0.07]';

const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#181A1D] text-[#F8F9FA] transition-all duration-150 hover:bg-[#272A30] active:scale-[0.985] active:bg-[#272A30] whitespace-nowrap shrink-0 dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#DADEE3] dark:active:bg-[#DADEE3]';

const BTN_TONAL =
  'inline-flex items-center justify-center gap-1.5 rounded-[11px] bg-[#ECEEF0] text-[#24282E] transition-colors duration-150 hover:bg-[#E2E5E9] active:bg-[#DCE0E5] whitespace-nowrap shrink-0 dark:bg-[#22252A] dark:text-[#DCE0E6] dark:hover:bg-[#2B2F36] dark:active:bg-[#31363E]';

const BTN_DESTRUCTIVE =
  'inline-flex items-center justify-center gap-1.5 rounded-[11px] bg-[#F5EBEB] text-[#8A2E2E] transition-colors duration-150 hover:bg-[#EEDEDE] active:bg-[#E6D1D1] whitespace-nowrap shrink-0 dark:bg-[#2B1A1A] dark:text-[#E69A9A] dark:hover:bg-[#362020] dark:active:bg-[#3D2525]';

const BTN_DANGER_SOLID =
  'inline-flex items-center justify-center gap-1.5 rounded-[11px] bg-[#943131] text-[#FAF5F5] transition-colors duration-150 hover:bg-[#7F2828] active:bg-[#6E2222] whitespace-nowrap shrink-0 dark:bg-[#9E3C3C] dark:text-[#FAF5F5] dark:hover:bg-[#B24848]';

const BTN_GHOST =
  'inline-flex items-center justify-center gap-1.5 rounded-[10px] text-[#5F656D] transition-colors duration-150 hover:bg-black/[0.045] hover:text-[#181A1D] active:bg-black/[0.06] whitespace-nowrap shrink-0 dark:text-[#9299A3] dark:hover:bg-white/[0.06] dark:hover:text-[#F0F2F5] dark:active:bg-white/[0.09]';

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
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.055] px-5 py-4 dark:border-white/[0.06]">
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="truncate text-[16px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6]">
              {entry.title}
            </h3>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#5F656D] tabular-nums dark:text-[#9299A3]">
              <span>{entry.charCount.toLocaleString()} chars</span>
              <span aria-hidden="true" className="text-[#9CA2AA] dark:text-[#5C636D]">
                ·
              </span>
              <span>{entry.byteCount.toLocaleString()} bytes</span>
              <span aria-hidden="true" className="text-[#9CA2AA] dark:text-[#5C636D]">
                ·
              </span>
              <span>
                {entry.partsCount} {entry.partsCount === 1 ? 'part' : 'parts'}
              </span>
              <span aria-hidden="true" className="text-[#9CA2AA] dark:text-[#5C636D]">
                ·
              </span>
              <span>{modeLabel}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#7A8089] tabular-nums dark:text-[#7F8690]">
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
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ECEEF0] text-[#454B52] transition-colors active:bg-[#E2E5E9] dark:bg-[#22252A] dark:text-[#C5CBD3] dark:active:bg-[#2C3036]"
            >
              <X className="h-[17px] w-[17px]" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Scrollable Lossless Preview */}
        <pre
          dir="auto"
          className={`flex-1 overflow-y-auto whitespace-pre-wrap break-words bg-[#F4F5F6]/55 px-5 py-4 text-[13.5px] leading-[1.72] text-[#1C1E21] selection:bg-black/[0.12] dark:bg-[#121417]/65 dark:text-[#E2E5EA] dark:selection:bg-white/[0.18] ${
            isSheet ? 'max-h-[48svh] min-h-[160px]' : 'max-h-[500px] min-h-[260px]'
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
          } border-t border-black/[0.055] dark:border-white/[0.06]`}
        >
          {isSheet ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onRestore(entry);
                }}
                className={`${BTN_PRIMARY} h-[50px] w-full rounded-[14px] px-4 text-[14.5px] font-semibold tracking-[-0.01em]`}
              >
                <ExternalLink className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                <span>Open in editor</span>
              </button>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadOriginal(entry)}
                  className={`${BTN_TONAL} h-[44px] px-2 text-[13px] font-medium`}
                >
                  <Download className="h-[15px] w-[15px] shrink-0 opacity-80" aria-hidden="true" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSingleArchive(entry)}
                  className={`${BTN_TONAL} h-[44px] px-2 text-[13px] font-medium`}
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
                  className={`${BTN_DESTRUCTIVE} h-[44px] px-2 text-[13px] font-medium`}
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
                  className={`${BTN_TONAL} h-9 w-9`}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSingleArchive(entry)}
                  className={`${BTN_TONAL} h-9 px-3 text-[13px] font-medium`}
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
                  className={`${BTN_DESTRUCTIVE} h-9 w-9`}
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
                className={`${BTN_PRIMARY} h-9 rounded-[11px] px-4 text-[13px] font-semibold`}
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
    <section aria-labelledby="history-heading" className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div className="min-w-0">
          <h2
            id="history-heading"
            className={`${
              compact ? 'text-[22px] leading-tight' : 'text-[24px] sm:text-[26px]'
            } font-semibold tracking-[-0.02em] text-[#141619] dark:text-[#F2F4F6]`}
          >
            History
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#666C75] tabular-nums dark:text-[#8E95A0]">
            Stored locally · {activeCount} active
            {archivedCount > 0 ? ` · ${archivedCount} archived` : ''}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!compact && hasCurrentSource && (
            <button
              type="button"
              onClick={onStartNew}
              className={`${BTN_TONAL} h-9 px-3 text-[13px] font-medium`}
            >
              <FilePlus2 className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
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
            className={`${
              showClearMenu ? BTN_PRIMARY : BTN_TONAL
            } ${compact ? 'h-10 px-3.5 text-[13px]' : 'h-9 px-3 text-[13px]'} font-medium`}
          >
            <Trash2 className="h-[15px] w-[15px] shrink-0 opacity-85" aria-hidden="true" />
            <span>{compact ? 'Clear' : 'Clear data'}</span>
          </button>
        </div>
      </div>

      {/* Expandable Local Storage & Cookie Clear Panel (unified tonal card, zero nested borders) */}
      {showClearMenu && (
        <div className={`overflow-hidden ${SURFACE_CARD} divide-y divide-black/[0.055] dark:divide-white/[0.06]`}>
          <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5">
            <div>
              <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#141619] dark:text-[#F2F4F6]">
                Clear local data
              </h3>
              <p className="mt-0.5 text-[12.5px] text-[#666C75] dark:text-[#8E95A0]">
                Choose exactly what to remove from this device.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowClearMenu(false);
                setPendingConfirm(null);
              }}
              aria-label="Close clear data options"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECEEF0] text-[#50565E] transition-colors hover:bg-[#E2E5E9] dark:bg-[#22252A] dark:text-[#B9C0CA] dark:hover:bg-[#2B2F36]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 divide-y divide-black/[0.055] sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-white/[0.06]">
            {/* Clear Archived */}
            <div className="flex flex-col justify-between gap-3 p-4 sm:p-5">
              <div>
                <p className="text-[13.5px] font-medium text-[#181A1D] dark:text-[#ECEFF2]">
                  Archived files
                </p>
                <p className="mt-0.5 text-[12px] text-[#6B717A] tabular-nums dark:text-[#8E95A0]">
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
                    className={`${BTN_DANGER_SOLID} h-9 flex-1 px-2.5 text-[12.5px] font-semibold`}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className={`${BTN_TONAL} h-9 px-3 text-[12.5px] font-medium`}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={archivedCount === 0}
                  onClick={() => setPendingConfirm('clearArchived')}
                  className={`${BTN_TONAL} h-9 w-full px-3 text-[12.5px] font-medium disabled:pointer-events-none disabled:opacity-40`}
                >
                  Clear archived
                </button>
              )}
            </div>

            {/* Clear All History */}
            <div className="flex flex-col justify-between gap-3 p-4 sm:p-5">
              <div>
                <p className="text-[13.5px] font-medium text-[#181A1D] dark:text-[#ECEFF2]">
                  All history
                </p>
                <p className="mt-0.5 text-[12px] text-[#6B717A] tabular-nums dark:text-[#8E95A0]">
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
                    className={`${BTN_DANGER_SOLID} h-9 flex-1 px-2.5 text-[12.5px] font-semibold`}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className={`${BTN_TONAL} h-9 px-3 text-[12.5px] font-medium`}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={entries.length === 0}
                  onClick={() => setPendingConfirm('clearAll')}
                  className={`${BTN_DESTRUCTIVE} h-9 w-full px-3 text-[12.5px] font-medium disabled:pointer-events-none disabled:opacity-40`}
                >
                  Clear all history
                </button>
              )}
            </div>

            {/* Clear Cookies & Preferences */}
            <div className="flex flex-col justify-between gap-3 p-4 sm:p-5">
              <div className="space-y-2">
                <div>
                  <p className="text-[13.5px] font-medium text-[#181A1D] dark:text-[#ECEFF2]">
                    Preferences &amp; cookies
                  </p>
                  <p className="mt-0.5 text-[12px] text-[#6B717A] dark:text-[#8E95A0]">
                    Theme, font, saved split rules, and cookies.
                  </p>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#5F656D] dark:text-[#9299A3]">
                  <input
                    type="checkbox"
                    checked={resetFirstLaunch}
                    onChange={(e) => setResetFirstLaunch(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#181A1D] dark:accent-[#EAECEF]"
                  />
                  <span>Show sample on next open</span>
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
                    className={`${BTN_DANGER_SOLID} h-9 flex-1 px-2.5 text-[12.5px] font-semibold`}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className={`${BTN_TONAL} h-9 px-3 text-[12.5px] font-medium`}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPendingConfirm('clearCookies')}
                  className={`${BTN_TONAL} h-9 w-full px-3 text-[12.5px] font-medium`}
                >
                  Clear preferences
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Filter Segmented Control + Search + Select All */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="History filter"
            className={`${
              compact ? 'grid flex-1 grid-cols-2' : 'inline-flex'
            } rounded-[10px] bg-[#ECEEF0] p-[3px] dark:bg-[#22252A]`}
          >
            <button
              type="button"
              onClick={() => switchFilter('active')}
              aria-pressed={filter === 'active'}
              className={`min-h-[34px] rounded-[8px] px-3.5 text-[13px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 tabular-nums ${
                filter === 'active'
                  ? 'bg-[#FFFFFF] text-[#141619] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#353A42] dark:text-[#F3F5F7] dark:shadow-none'
                  : 'text-[#626870] hover:text-[#181A1D] dark:text-[#8E95A0] dark:hover:text-[#E5E8EC]'
              }`}
            >
              Active · {activeCount}
            </button>
            <button
              type="button"
              onClick={() => switchFilter('archived')}
              aria-pressed={filter === 'archived'}
              className={`min-h-[34px] rounded-[8px] px-3.5 text-[13px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 tabular-nums ${
                filter === 'archived'
                  ? 'bg-[#FFFFFF] text-[#141619] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#353A42] dark:text-[#F3F5F7] dark:shadow-none'
                  : 'text-[#626870] hover:text-[#181A1D] dark:text-[#8E95A0] dark:hover:text-[#E5E8EC]'
              }`}
            >
              Archived · {archivedCount}
            </button>
          </div>

          {filteredEntries.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAll}
              className={`${BTN_GHOST} min-h-[38px] px-3 text-[13px] font-medium`}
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
              compact ? 'h-11 text-[16px]' : 'h-10 text-[13.5px]'
            } w-full rounded-[12px] bg-[#FAFAFA] pl-10 pr-9 text-[#141619] ring-1 ring-black/[0.055] placeholder:text-[#8D939C] transition-shadow focus:outline-none focus:ring-2 focus:ring-[#181A1D]/20 dark:bg-[#17191C] dark:text-[#F2F4F6] dark:ring-white/[0.07] dark:placeholder:text-[#5E6570] dark:focus:ring-white/25`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#7A8089] hover:text-[#181A1D] dark:hover:text-[#F2F4F6]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Contextual Batch Action Bar */}
      {visibleSelectedIds.length > 0 && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 ${SURFACE_CARD} px-4 py-3`}
        >
          <span className="text-[13.5px] font-semibold tracking-[-0.005em] text-[#141619] tabular-nums dark:text-[#F2F4F6]">
            {visibleSelectedIds.length} selected
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBatchArchive}
              className={`${BTN_TONAL} h-9 px-3 text-[12.5px] font-medium`}
            >
              {filter === 'active' ? (
                <>
                  <Archive className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                  <span>Archive</span>
                </>
              ) : (
                <>
                  <ArchiveRestore className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                  <span>Restore</span>
                </>
              )}
            </button>

            {pendingConfirm === 'batchDelete' ? (
              <>
                <button
                  type="button"
                  onClick={handleBatchDeleteConfirm}
                  className={`${BTN_DANGER_SOLID} h-9 px-3 text-[12.5px] font-semibold`}
                >
                  <span>Delete {visibleSelectedIds.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className={`${BTN_TONAL} h-9 px-3 text-[12.5px] font-medium`}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setPendingConfirm('batchDelete')}
                className={`${BTN_DESTRUCTIVE} h-9 px-3 text-[12.5px] font-medium`}
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                <span>Delete selected</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Empty State or Master-Detail History Layout */}
      {filteredEntries.length === 0 ? (
        <div
          className={`flex min-h-[280px] flex-col items-center justify-center ${SURFACE_CARD} px-6 py-12 text-center`}
        >
          <HistoryIcon
            className="mb-3.5 h-8 w-8 text-[#BFC5CC] dark:text-[#40464F]"
            aria-hidden="true"
          />
          <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6]">
            {searchQuery
              ? 'No matching files'
              : filter === 'archived'
              ? 'No archived files'
              : 'No saved history yet'}
          </h3>
          <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-[#666C75] dark:text-[#8E95A0]">
            {searchQuery
              ? 'Try a different keyword or clear your search.'
              : filter === 'archived'
              ? 'Archive items from Active to keep them tucked away here.'
              : 'Every pasted note, code file, and spreadsheet is saved locally here automatically.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 min-[900px]:grid-cols-12">
          {/* Unified Grouped File List */}
          <div
            className={`${
              compact ? '' : 'min-[900px]:col-span-5'
            } overflow-hidden ${SURFACE_CARD} divide-y divide-black/[0.055] dark:divide-white/[0.06]`}
          >
            {filteredEntries.map((entry) => {
              const isSelected = selectedIds.has(entry.id);
              const isPreviewed = !compact && previewEntry?.id === entry.id;
              const isCurrent = activeEntryId === entry.id;
              const modeLabel = MODE_LABEL_MAP.get(entry.settings.mode) ?? entry.settings.mode;

              return (
                <article
                  key={entry.id}
                  className={`group flex items-start gap-0.5 transition-colors duration-150 ${
                    isPreviewed
                      ? 'bg-[#ECEEF0]/80 dark:bg-[#22252A]/85'
                      : isSelected
                      ? 'bg-[#ECEEF0]/55 dark:bg-[#1E2126]'
                      : 'hover:bg-black/[0.02] active:bg-black/[0.035] dark:hover:bg-white/[0.025] dark:active:bg-white/[0.045]'
                  }`}
                >
                  {/* Touch-friendly batch checkbox */}
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    aria-label={`Select ${entry.title}`}
                    onClick={() => toggleSelect(entry.id)}
                    className="flex h-12 w-11 shrink-0 items-center justify-center pt-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#181A1D]/30 dark:focus-visible:ring-white/30"
                  >
                    <span
                      className={`flex h-[18px] w-[18px] items-center justify-center rounded-[5px] transition-colors ${
                        isSelected
                          ? 'bg-[#181A1D] text-[#F8F9FA] dark:bg-[#EAECEF] dark:text-[#121417]'
                          : 'ring-1 ring-inset ring-black/[0.22] bg-transparent dark:ring-white/[0.24]'
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />}
                    </span>
                  </button>

                  {/* Main clickable preview body */}
                  <button
                    type="button"
                    onClick={() => handleRowPreview(entry)}
                    className="min-w-0 flex-1 py-3.5 pr-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#181A1D]/25 dark:focus-visible:ring-white/25"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <FileText
                          className="h-3.5 w-3.5 shrink-0 text-[#8B929C] dark:text-[#666D77]"
                          aria-hidden="true"
                        />
                        <span className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[#141619] dark:text-[#F0F2F5]">
                          {entry.title}
                        </span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-[11.5px] text-[#767C85] tabular-nums dark:text-[#868D97]">
                        {formatRelativeTime(entry.updatedAt)}
                      </span>
                    </div>

                    <p
                      dir="auto"
                      className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-[#5F656D] dark:text-[#9299A3]"
                    >
                      {getPreviewSnippet(entry.content)}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#767C85] tabular-nums dark:text-[#868D97]">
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
                          <span className="font-semibold text-[#1F6B50] dark:text-[#6FC4A4]">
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
            <div
              className={`sticky top-20 hidden overflow-hidden min-[900px]:col-span-7 min-[900px]:block ${SURFACE_CARD}`}
            >
              {renderPreviewContent(previewEntry, false)}
            </div>
          )}
        </div>
      )}

      {/* Mobile & Portrait Tablet Bottom-Sheet Preview Drawer */}
      {mobileSheetOpen && previewEntry && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[3px] min-[900px]:hidden dark:bg-black/60"
          onClick={() => setMobileSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewEntry.title}`}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-t-[28px] bg-[#FAFAFA] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_32px_rgba(0,0,0,0.14)] ring-1 ring-black/[0.06] dark:bg-[#17191C] dark:shadow-[0_-12px_36px_rgba(0,0,0,0.55)] dark:ring-white/[0.08]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
              <span className="h-1 w-9 rounded-full bg-black/[0.15] dark:bg-white/[0.18]" />
            </div>
            {renderPreviewContent(previewEntry, true)}
          </div>
        </div>
      )}
    </section>
  );
}
