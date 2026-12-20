import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCw,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  DEFAULT_GITHUB_REPO,
  compareVersions,
  detectPlatform,
  getSavedGithubRepo,
  isTauriDesktop,
  saveGithubRepo,
  type DetectedPlatform,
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

interface RuntimeInfo {
  version: string;
  platform: DetectedPlatform;
}

interface GithubAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GithubReleaseResponse {
  tag_name: string;
  html_url: string;
  draft?: boolean;
  prerelease?: boolean;
  body?: string;
  assets?: GithubAsset[];
}

const INSTALLER_RE = /\.(exe|msi|dmg|pkg\.tar\.zst|AppImage|deb|rpm|apk|aab|ipa)$/i;
const DESKTOP_INSTALLER_RE = /\.(exe|msi|dmg|pkg\.tar\.zst|AppImage|deb|rpm)$/i;

function pickRecommendedAsset(assets: GithubAsset[], platform: string): GithubAsset | null {
  if (!assets.length) return null;
  const match = (re: RegExp) => assets.find((a) => re.test(a.name)) ?? null;
  if (platform === 'windows') {
    return match(/-setup\.exe$/i) ?? match(/\.msi$/i) ?? match(/\.exe$/i);
  }
  if (platform === 'macos') {
    return match(/universal.*\.dmg$/i) ?? match(/\.dmg$/i);
  }
  if (platform === 'arch') {
    return match(/\.pkg\.tar\.zst$/i) ?? match(/\.AppImage$/i);
  }
  if (platform === 'linux') {
    return match(/\.AppImage$/i) ?? match(/\.deb$/i) ?? match(/\.rpm$/i);
  }
  if (platform === 'android') {
    return match(/universal.*\.apk$/i) ?? match(/\.apk$/i) ?? match(/\.aab$/i);
  }
  if (platform === 'ios') {
    return match(/\.ipa$/i);
  }
  return null;
}

function parseSha256Sums(content: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(trimmed);
    if (m) {
      map[m[2].trim()] = m[1].toLowerCase();
    }
  }
  return map;
}

function filterReleaseAssets(assets: GithubAsset[] | undefined): GithubAsset[] {
  return (assets ?? []).filter(
    (a) =>
      INSTALLER_RE.test(a.name) &&
      !a.name.startsWith('SHA256SUMS') &&
      !a.name.endsWith('.sig') &&
      a.name !== 'latest.json'
  );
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
  const [platform, setPlatform] = useState<DetectedPlatform>(detectPlatform);
  const [status, setStatus] = useState<
    'idle' | 'checking' | 'uptodate' | 'available' | 'installing' | 'installed' | 'error'
  >('idle');
  const [statusNote, setStatusNote] = useState<string>('');
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [isPrerelease, setIsPrerelease] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState<string>('');
  const [releaseUrl, setReleaseUrl] = useState<string>('');
  const [assets, setAssets] = useState<GithubAsset[]>([]);
  const [nativeUpdaterReady, setNativeUpdaterReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [showAllFiles, setShowAllFiles] = useState(false);
  const [checksums, setChecksums] = useState<Record<string, string>>({});
  const checkGenRef = useRef(0);

  const isDesktop = isTauriDesktop();
  const canDirectInstall = isDesktop && platform !== 'android' && platform !== 'ios';

  const fetchLatestGithubRelease = async (targetRepo: string) => {
    const headers = { Accept: 'application/vnd.github+json' };
    const latestRes = await fetch(`https://api.github.com/repos/${targetRepo}/releases/latest`, {
      headers,
    });

    if (latestRes.ok) {
      return (await latestRes.json()) as GithubReleaseResponse;
    }

    if (latestRes.status === 403) {
      throw new Error('GitHub rate limit reached. Try again in a minute.');
    }

    // Fallback: /releases/latest returns 404 for pre-releases or repos without a "latest" release
    if (latestRes.status === 404) {
      const listRes = await fetch(
        `https://api.github.com/repos/${targetRepo}/releases?per_page=10`,
        { headers }
      );
      if (listRes.ok) {
        const list = (await listRes.json()) as GithubReleaseResponse[];
        const firstPublished = list.find((r) => !r.draft);
        if (firstPublished) return firstPublished;
      }

      // Diagnose whether repo is private/missing or simply has no releases yet
      const repoRes = await fetch(`https://api.github.com/repos/${targetRepo}`, { headers });
      if (repoRes.status === 404) {
        throw new Error(
          `Repository ${targetRepo} is private or not found. Make it public or check owner/repo.`
        );
      }
      if (repoRes.ok) {
        throw new Error(`No releases published yet for ${targetRepo}.`);
      }
      throw new Error(`No release found for ${targetRepo}.`);
    }

    throw new Error(`GitHub returned ${latestRes.status}.`);
  };

  const checkForUpdates = useCallback(async (targetRepo: string) => {
    const gen = ++checkGenRef.current;
    const isStale = () => checkGenRef.current !== gen;

    setStatus('checking');
    setStatusNote('');
    setErrorMessage('');
    setNativeUpdaterReady(false);
    setLatestVersion(null);
    setIsPrerelease(false);
    setReleaseNotes('');
    setReleaseUrl('');
    setAssets([]);
    setChecksums({});
    setCopiedCmd(false);
    setShowAllFiles(false);

    let activeVersion = APP_VERSION;

    // Resolve actual desktop version & OS distro once before querying GitHub
    if (isTauriDesktop() && window.__TAURI_INTERNALS__) {
      try {
        const info = await window.__TAURI_INTERNALS__.invoke<RuntimeInfo>('get_runtime_info');
        if (isStale()) return;
        if (info?.version) {
          activeVersion = info.version;
          setCurrentVersion(info.version);
        }
        if (info?.platform) {
          setPlatform(info.platform);
        }
      } catch {
        try {
          const v = await window.__TAURI_INTERNALS__.invoke<string>('get_app_version');
          if (isStale()) return;
          if (v) {
            activeVersion = v;
            setCurrentVersion(v);
          }
        } catch {
          // Keep static fallback version
        }
      }

      // 1. Try native signed in-place updater only when checking the compiled-in default repo
      if (targetRepo.toLowerCase() === DEFAULT_GITHUB_REPO.toLowerCase()) {
        try {
          const native =
            await window.__TAURI_INTERNALS__.invoke<NativeUpdateCheck>('check_native_update');
          if (isStale()) return;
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
    }

    // 2. Direct GitHub Releases check (latest -> pre-release fallback -> clear error)
    try {
      const data = await fetchLatestGithubRelease(targetRepo);
      if (isStale()) return;

      const latest = data.tag_name?.replace(/^v/i, '') ?? '';
      const list = filterReleaseAssets(data.assets);
      let nextChecksums: Record<string, string> = {};

      // Fetch SHA256SUMS.txt before exposing Install so immediate clicks always verify checksums
      const sumsAsset = (data.assets ?? []).find((a) => a.name === 'SHA256SUMS.txt');
      if (sumsAsset) {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 3000);
        try {
          const res = await fetch(sumsAsset.browser_download_url, { signal: controller.signal });
          if (res.ok) {
            const txt = await res.text();
            if (txt) nextChecksums = parseSha256Sums(txt);
          }
        } catch {
          // Non-blocking: checksum check stays optional if offline/CORS/timeout blocks raw file
        } finally {
          window.clearTimeout(timer);
        }
      }
      if (isStale()) return;

      setLatestVersion(latest);
      setIsPrerelease(Boolean(data.prerelease));
      setReleaseUrl(data.html_url || `https://github.com/${targetRepo}/releases`);
      setReleaseNotes((data.body ?? '').trim());
      setAssets(list);
      setChecksums(nextChecksums);

      if (latest && compareVersions(activeVersion, latest) > 0) {
        setStatus('available');
      } else {
        setStatus('uptodate');
      }
    } catch (err) {
      if (isStale()) return;
      setReleaseUrl(`https://github.com/${targetRepo}/releases`);
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to reach GitHub Releases.'
      );
    }
  }, []);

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
    setStatusNote('Installing signed update and restarting…');
    setErrorMessage('');
    try {
      await window.__TAURI_INTERNALS__.invoke('install_native_update');
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : 'Update installation failed.');
    }
  };

  const handleDirectInstallAsset = async (asset: GithubAsset) => {
    if (!window.__TAURI_INTERNALS__) return;
    setStatus('installing');
    setStatusNote(`Downloading and installing ${asset.name}…`);
    setErrorMessage('');
    try {
      const result = await window.__TAURI_INTERNALS__.invoke<string>(
        'download_and_install_asset',
        {
          url: asset.browser_download_url,
          fileName: asset.name,
          expectedSha256: checksums[asset.name] ?? null,
        }
      );
      if (result === 'INSTALLED_RESTART') {
        setStatus('installed');
        setStatusNote(`Installed v${latestVersion ?? ''}. Restart to finish.`);
      } else {
        setStatus('installed');
        setStatusNote(result || 'Installer started.');
      }
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : 'Direct install failed.');
    }
  };

  const handleRestartApp = async () => {
    if (!window.__TAURI_INTERNALS__) return;
    try {
      await window.__TAURI_INTERNALS__.invoke('restart_app');
    } catch {
      onClose();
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4 dark:bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
    >
      <div
        className="w-full max-w-md max-h-[88svh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-b-0 sm:border-b border-[#D4D4D4] bg-[#F4F4F4] pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-0 shadow-[0_12px_36px_rgba(0,0,0,0.16)] dark:border-[#2C2C2C] dark:bg-[#181818] dark:shadow-[0_18px_48px_rgba(0,0,0,0.55)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-[#CECECE] dark:bg-[#383838]" />
        </div>
        <div className="flex items-center justify-between border-b border-[#E3E3E3] px-5 py-3.5 dark:border-[#262626]">
          <div>
            <h2
              id="update-modal-title"
              className="text-[16px] sm:text-[15px] font-semibold text-[#1F1F1F] dark:text-[#E2E2E2]"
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
            className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-[#E6E6E6] hover:text-[#1F1F1F] dark:text-neutral-400 dark:hover:bg-[#262626] dark:hover:text-[#E2E2E2]"
          >
            <X className="h-[18px] w-[18px] sm:h-4 sm:w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5 sm:py-4 text-[13.5px] sm:text-[13px]">
          {status === 'checking' && (
            <div className="flex items-center gap-2.5 text-neutral-600 dark:text-neutral-300">
              <RefreshCw className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              <span>Checking GitHub Releases…</span>
            </div>
          )}

          {status === 'installing' && (
            <div className="flex items-center gap-2.5 text-neutral-700 dark:text-neutral-200">
              <RefreshCw className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              <span>{statusNote || 'Installing update…'}</span>
            </div>
          )}

          {status === 'installed' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 rounded-lg border border-[#C2D0C8] bg-[#EDF2EF] px-3.5 py-2.5 text-[#223B30] dark:border-[#2A3B33] dark:bg-[#141C18] dark:text-[#BBD3C7]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#37614E] dark:text-[#78B097]" />
                <span>{statusNote || 'Update installed.'}</span>
              </div>
              {isDesktop && (
                <button
                  type="button"
                  onClick={handleRestartApp}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#262626] px-4 text-xs font-semibold text-[#F4F4F4] transition-colors hover:bg-[#383838] dark:bg-[#D4D4D4] dark:text-[#141414] dark:hover:bg-[#E2E2E2]"
                >
                  <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Restart now</span>
                </button>
              )}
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
                  Version v{latestVersion} available{isPrerelease ? ' (pre-release)' : ''}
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
                  {recommended && canDirectInstall ? (
                    <button
                      type="button"
                      onClick={() => void handleDirectInstallAsset(recommended)}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#262626] px-4 text-xs font-semibold text-[#F4F4F4] transition-colors hover:bg-[#383838] dark:bg-[#D4D4D4] dark:text-[#141414] dark:hover:bg-[#E2E2E2]"
                    >
                      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Download &amp; install v{latestVersion} ({formatBytes(recommended.size)})
                      </span>
                    </button>
                  ) : recommended ? (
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
                  ) : (
                    <div className="rounded-lg border border-[#E2D5C1] bg-[#FAF6F0] px-3 py-2 text-xs text-[#6B4B20] dark:border-[#3D3122] dark:bg-[#1A1510] dark:text-[#D9B88C]">
                      No installer file is attached to this release yet.
                    </div>
                  )}

                  {archCmd && platform === 'arch' && !isDesktop && (
                    <div className="rounded-lg border border-[#D8D8D8] bg-[#FBFBFB] p-2.5 dark:border-[#2A2A2A] dark:bg-[#1C1C1C]">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-medium text-neutral-600 dark:text-neutral-400">
                          Arch Linux upgrade command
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
                        <li key={asset.name} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                          <a
                            href={asset.browser_download_url}
                            target="_blank"
                            rel="noreferrer"
                            className="truncate font-mono text-[#2A2A2A] hover:underline dark:text-[#D4D4D4]"
                          >
                            {asset.name}
                          </a>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
                              {formatBytes(asset.size)}
                            </span>
                            {canDirectInstall && DESKTOP_INSTALLER_RE.test(asset.name) && (
                              <button
                                type="button"
                                onClick={() => void handleDirectInstallAsset(asset)}
                                className="rounded px-1.5 py-0.5 font-medium text-[#1F1F1F] hover:bg-[#E6E6E6] dark:text-[#E2E2E2] dark:hover:bg-[#2A2A2A]"
                              >
                                Install
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {canDirectInstall && recommended && (
                    <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                      Downloads directly from GitHub, verifies SHA-256 when available, and launches the native installer.
                    </p>
                  )}

                  {platform === 'ios' && recommended && (
                    <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                      Install unsigned .ipa files via AltStore or Sideloadly (or signed builds via Apple provisioning).
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {status === 'error' && (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-[#DEC4C4] bg-[#FAF2F2] px-3.5 py-2.5 text-xs text-[#5C2424] dark:border-[#4A2B2B] dark:bg-[#1F1313] dark:text-[#E6B2B2]">
                {errorMessage}
              </div>
              {releaseUrl && (
                <a
                  href={releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-[#1F1F1F] dark:text-neutral-400 dark:hover:text-[#E2E2E2]"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Open GitHub Releases</span>
                </a>
              )}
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
                  className="h-10 sm:h-8 flex-1 min-w-0 rounded-md border border-[#CFCFCF] bg-[#FBFBFB] px-3 sm:px-2.5 font-mono text-[16px] sm:text-xs text-[#1F1F1F] focus:border-[#4A4A4A] focus:outline-none dark:border-[#303030] dark:bg-[#1F1F1F] dark:text-[#E2E2E2]"
                />
                <button
                  type="submit"
                  className="h-10 sm:h-8 rounded-md bg-[#262626] px-4 sm:px-3 text-xs font-medium text-[#F4F4F4] hover:bg-[#383838] dark:bg-[#D4D4D4] dark:text-[#141414]"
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
                    className="min-h-[36px] sm:min-h-0 px-1 hover:text-[#1F1F1F] dark:hover:text-[#E2E2E2]"
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    onClick={() => void checkForUpdates(repo)}
                    disabled={status === 'checking' || status === 'installing'}
                    className="inline-flex min-h-[36px] sm:min-h-0 items-center gap-1 px-1 hover:text-[#1F1F1F] disabled:opacity-50 dark:hover:text-[#E2E2E2]"
                  >
                    <RefreshCw className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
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
