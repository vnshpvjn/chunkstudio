import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  compareVersions,
  detectPlatform,
  getSavedGithubRepo,
  isTauriDesktop,
  saveGithubRepo,
} from '../data/appConfig';
import { copyToClipboard } from '../utils/clipboard';

interface UpdateModalProps {
  open: boolean;
  onClose: () => void;
}

interface NativeUpdateCheck {
  configured: boolean;
  available: boolean;
  version: string | null;
  body: string | null;
  error: string | null;
}

interface GithubAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GithubReleaseResponse {
  tag_name: string;
  html_url: string;
  body?: string;
  assets?: GithubAsset[];
}

function pickRecommendedAsset(assets: GithubAsset[], platform: string): GithubAsset | null {
  if (!assets.length) return null;
  const match = (re: RegExp) => assets.find((a) => re.test(a.name)) ?? null;
  if (platform === 'windows') {
    return match(/-setup\.exe$/i) ?? match(/\.msi$/i) ?? match(/\.exe$/i);
  }
  if (platform === 'arch') {
    return match(/\.pkg\.tar\.zst$/i) ?? match(/\.AppImage$/i);
  }
  if (platform === 'linux') {
    return match(/\.AppImage$/i) ?? match(/\.deb$/i) ?? match(/\.rpm$/i);
  }
  return null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdateModal({ open, onClose }: UpdateModalProps) {
  const [repo, setRepo] = useState<string>(getSavedGithubRepo);
  const [repoInput, setRepoInput] = useState<string>(getSavedGithubRepo);
  const [showRepoInput, setShowRepoInput] = useState(false);

  const [currentVersion, setCurrentVersion] = useState<string>(APP_VERSION);
  const [status, setStatus] = useState<
    'idle' | 'checking' | 'uptodate' | 'available' | 'installing' | 'error'
  >('idle');
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [releaseNotes, setReleaseNotes] = useState<string>('');
  const [releaseUrl, setReleaseUrl] = useState<string>('');
  const [assets, setAssets] = useState<GithubAsset[]>([]);
  const [nativeUpdaterReady, setNativeUpdaterReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [showAllFiles, setShowAllFiles] = useState(false);

  const platform = detectPlatform();
  const isDesktop = isTauriDesktop();

  useEffect(() => {
    if (!open) return;
    if (isDesktop && window.__TAURI_INTERNALS__) {
      window.__TAURI_INTERNALS__
        .invoke<string>('get_app_version')
        .then((v) => {
          if (v) setCurrentVersion(v);
        })
        .catch(() => {
          // Keep static fallback version
        });
    }
  }, [open, isDesktop]);

  const checkForUpdates = useCallback(
    async (targetRepo: string) => {
      setStatus('checking');
      setErrorMessage('');
      setNativeUpdaterReady(false);
      setLatestVersion(null);
      setReleaseNotes('');
      setAssets([]);
      setCopiedCmd(false);
      setShowAllFiles(false);

      // 1. Try native signed in-place updater first inside the Tauri desktop app
      if (isTauriDesktop() && window.__TAURI_INTERNALS__) {
        try {
          const native =
            await window.__TAURI_INTERNALS__.invoke<NativeUpdateCheck>('check_native_update');
          if (native.configured && !native.error) {
            if (native.available && native.version) {
              setNativeUpdaterReady(true);
              setLatestVersion(native.version.replace(/^v/i, ''));
              setReleaseNotes(native.body ?? '');
              setReleaseUrl(`https://github.com/${targetRepo}/releases/latest`);
              setStatus('available');
              return;
            }
            setStatus('uptodate');
            return;
          }
        } catch {
          // Fall through cleanly to direct GitHub Releases check
        }
      }

      // 2. Direct GitHub Releases check (user-triggered only; zero background polling)
      try {
        const res = await fetch(`https://api.github.com/repos/${targetRepo}/releases/latest`, {
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (!res.ok) {
          throw new Error(
            res.status === 404
              ? `No release found for ${targetRepo}.`
              : `GitHub returned ${res.status}.`
          );
        }
        const data = (await res.json()) as GithubReleaseResponse;
        const latest = data.tag_name?.replace(/^v/i, '') ?? '';
        const list = (data.assets ?? []).filter(
          (a) => !a.name.startsWith('SHA256SUMS') && !a.name.endsWith('.sig')
        );
        setLatestVersion(latest);
        setReleaseUrl(data.html_url || `https://github.com/${targetRepo}/releases/latest`);
        setReleaseNotes((data.body ?? '').trim());
        setAssets(list);

        if (latest && compareVersions(currentVersion, latest) > 0) {
          setStatus('available');
        } else {
          setStatus('uptodate');
        }
      } catch (err) {
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to reach GitHub Releases.'
        );
      }
    },
    [currentVersion]
  );

  // Trigger check once when the modal opens (zero idle timers)
  useEffect(() => {
    if (open) {
      void checkForUpdates(repo);
    }
  }, [open, repo, checkForUpdates]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleInstallNative = async () => {
    if (!window.__TAURI_INTERNALS__) return;
    setStatus('installing');
    setErrorMessage('');
    try {
      await window.__TAURI_INTERNALS__.invoke('install_native_update');
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : 'Update installation failed.');
    }
  };

  const handleSaveRepo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = repoInput.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
    if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(cleaned)) {
      setErrorMessage('Use format owner/repository.');
      return;
    }
    saveGithubRepo(cleaned);
    setRepo(cleaned);
    setRepoInput(cleaned);
    setShowRepoInput(false);
  };

  if (!open) return null;

  const recommended = pickRecommendedAsset(assets, platform);
  const archAsset = assets.find((a) => /\.pkg\.tar\.zst$/i.test(a.name));
  const archCmd = archAsset
    ? `curl -LO "${archAsset.browser_download_url}" && sudo pacman -U "${archAsset.name}"`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 dark:bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-xl border border-[#D4D4D4] bg-[#F4F4F4] shadow-[0_12px_36px_rgba(0,0,0,0.16)] dark:border-[#2C2C2C] dark:bg-[#181818] dark:shadow-[0_18px_48px_rgba(0,0,0,0.55)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E3E3E3] px-5 py-3.5 dark:border-[#262626]">
          <div>
            <h2
              id="update-modal-title"
              className="text-[15px] font-semibold text-[#1F1F1F] dark:text-[#E2E2E2]"
            >
              Updates
            </h2>
            <p className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
              Current v{currentVersion}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close updates dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-[#E6E6E6] hover:text-[#1F1F1F] dark:text-neutral-400 dark:hover:bg-[#262626] dark:hover:text-[#E2E2E2]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4 text-[13px]">
          {status === 'checking' && (
            <div className="flex items-center gap-2.5 text-neutral-600 dark:text-neutral-300">
              <RefreshCw className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              <span>Checking GitHub Releases…</span>
            </div>
          )}

          {status === 'installing' && (
            <div className="flex items-center gap-2.5 text-neutral-700 dark:text-neutral-200">
              <RefreshCw className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              <span>Installing update and restarting…</span>
            </div>
          )}

          {status === 'uptodate' && (
            <div className="flex items-center gap-2.5 rounded-lg border border-[#C2D0C8] bg-[#EDF2EF] px-3.5 py-2.5 text-[#223B30] dark:border-[#2A3B33] dark:bg-[#141C18] dark:text-[#BBD3C7]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#37614E] dark:text-[#78B097]" />
              <span>You are up to date (v{currentVersion}).</span>
            </div>
          )}

          {status === 'available' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#C2D0C8] bg-[#EDF2EF] px-3.5 py-2.5 text-[#223B30] dark:border-[#2A3B33] dark:bg-[#141C18] dark:text-[#BBD3C7]">
                <p className="font-semibold">
                  Version v{latestVersion} available
                </p>
                {releaseNotes && (
                  <p className="mt-1 line-clamp-3 text-xs opacity-85 whitespace-pre-line">
                    {releaseNotes}
                  </p>
                )}
              </div>

              {nativeUpdaterReady ? (
                <button
                  type="button"
                  onClick={handleInstallNative}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#262626] px-4 text-xs font-semibold text-[#F4F4F4] transition-colors hover:bg-[#383838] dark:bg-[#D4D4D4] dark:text-[#141414] dark:hover:bg-[#E2E2E2]"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Install update &amp; restart</span>
                </button>
              ) : (
                <div className="space-y-2.5">
                  {recommended && (
                    <a
                      href={recommended.browser_download_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#262626] px-4 text-xs font-semibold text-[#F4F4F4] transition-colors hover:bg-[#383838] dark:bg-[#D4D4D4] dark:text-[#141414] dark:hover:bg-[#E2E2E2]"
                    >
                      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Download {recommended.name} ({formatBytes(recommended.size)})
                      </span>
                    </a>
                  )}

                  {archCmd && (platform === 'arch' || platform === 'linux') && (
                    <div className="rounded-lg border border-[#D8D8D8] bg-[#FBFBFB] p-2.5 dark:border-[#2A2A2A] dark:bg-[#1C1C1C]">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-medium text-neutral-600 dark:text-neutral-400">
                          Arch Linux direct upgrade
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyToClipboard(archCmd);
                            if (ok) {
                              setCopiedCmd(true);
                              window.setTimeout(() => setCopiedCmd(false), 1800);
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#2A2A2A] hover:underline dark:text-[#D4D4D4]"
                        >
                          {copiedCmd ? (
                            <>
                              <Check className="h-3 w-3" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      <code className="block overflow-x-auto font-mono text-[11px] text-[#333333] dark:text-[#CCCCCC]">
                        {archCmd}
                      </code>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {assets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAllFiles((prev) => !prev)}
                        aria-expanded={showAllFiles}
                        className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600 hover:text-[#1F1F1F] dark:text-neutral-400 dark:hover:text-[#E2E2E2]"
                      >
                        {showAllFiles ? (
                          <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>All files ({assets.length})</span>
                      </button>
                    )}

                    {releaseUrl && (
                      <a
                        href={releaseUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-[#1F1F1F] dark:text-neutral-400 dark:hover:text-[#E2E2E2]"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Release page</span>
                      </a>
                    )}
                  </div>

                  {showAllFiles && assets.length > 0 && (
                    <ul className="max-h-40 divide-y divide-[#E3E3E3] overflow-y-auto rounded-lg border border-[#D8D8D8] bg-[#FBFBFB] dark:divide-[#262626] dark:border-[#2A2A2A] dark:bg-[#1C1C1C]">
                      {assets.map((asset) => (
                        <li key={asset.name}>
                          <a
                            href={asset.browser_download_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-[#2A2A2A] hover:bg-[#EFEFEF] dark:text-[#D4D4D4] dark:hover:bg-[#252525]"
                          >
                            <span className="truncate font-mono">{asset.name}</span>
                            <span className="shrink-0 tabular-nums text-neutral-500 dark:text-neutral-400">
                              {formatBytes(asset.size)}
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}

                  <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                    Signed builds install in place automatically; otherwise use the direct installer above.
                  </p>
                </div>
              )}
            </div>
          )}

          {status === 'error' && (
            <div className="rounded-lg border border-[#DEC4C4] bg-[#FAF2F2] px-3.5 py-2.5 text-xs text-[#5C2424] dark:border-[#4A2B2B] dark:bg-[#1F1313] dark:text-[#E6B2B2]">
              {errorMessage}
            </div>
          )}

          {/* Optional compact GitHub repo setting */}
          <div className="border-t border-[#E3E3E3] pt-3 dark:border-[#262626]">
            {showRepoInput ? (
              <form onSubmit={handleSaveRepo} className="flex items-center gap-2">
                <input
                  type="text"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="owner/chunkstudio"
                  spellCheck={false}
                  className="h-8 flex-1 min-w-0 rounded-md border border-[#CFCFCF] bg-[#FBFBFB] px-2.5 font-mono text-xs text-[#1F1F1F] focus:border-[#4A4A4A] focus:outline-none dark:border-[#303030] dark:bg-[#1F1F1F] dark:text-[#E2E2E2]"
                />
                <button
                  type="submit"
                  className="h-8 rounded-md bg-[#262626] px-3 text-xs font-medium text-[#F4F4F4] hover:bg-[#383838] dark:bg-[#D4D4D4] dark:text-[#141414]"
                >
                  Save
                </button>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <span className="truncate font-mono">{repo}</span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setRepoInput(repo);
                      setShowRepoInput(true);
                    }}
                    className="hover:text-[#1F1F1F] dark:hover:text-[#E2E2E2]"
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    onClick={() => void checkForUpdates(repo)}
                    disabled={status === 'checking' || status === 'installing'}
                    className="inline-flex items-center gap-1 hover:text-[#1F1F1F] disabled:opacity-50 dark:hover:text-[#E2E2E2]"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Recheck</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
