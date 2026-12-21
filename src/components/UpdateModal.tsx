import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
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

const BTN_PRIMARY =
  'inline-flex h-[48px] sm:h-[42px] w-full items-center justify-center gap-2 rounded-[13px] sm:rounded-[11px] bg-[#181A1D] px-4 text-[14px] sm:text-[13px] font-semibold tracking-[-0.008em] text-[#F8F9FA] transition-all duration-150 hover:bg-[#272A30] active:scale-[0.985] dark:bg-[#EAECEF] dark:text-[#121417] dark:hover:bg-[#DADEE3]';

const BTN_TONAL =
  'inline-flex min-h-[38px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-[10px] bg-[#ECEEF0] px-3 text-[12.5px] font-medium text-[#2A2E34] transition-colors duration-150 hover:bg-[#E1E4E8] disabled:opacity-45 whitespace-nowrap dark:bg-[#22252A] dark:text-[#D3D8DF] dark:hover:bg-[#2B2F36]';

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

    try {
      const data = await fetchLatestGithubRelease(targetRepo);
      if (isStale()) return;

      const latest = data.tag_name?.replace(/^v/i, '') ?? '';
      const list = filterReleaseAssets(data.assets);
      let nextChecksums: Record<string, string> = {};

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
          // Optional checksum verification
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/32 backdrop-blur-[4px] p-0 sm:p-4 dark:bg-black/62"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
    >
      <div
        className="w-full max-w-[440px] max-h-[88svh] overflow-y-auto rounded-t-[28px] sm:rounded-[22px] bg-[#FAFAFA] ring-1 ring-black/[0.06] pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-0 shadow-[0_20px_56px_rgba(0,0,0,0.16)] divide-y divide-black/[0.055] dark:bg-[#17191C] dark:ring-white/[0.08] dark:shadow-[0_24px_64px_rgba(0,0,0,0.6)] dark:divide-white/[0.06]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle + Header */}
        <div>
          <div className="sm:hidden flex justify-center pt-2.5 pb-0.5" aria-hidden="true">
            <span className="h-1 w-9 rounded-full bg-black/[0.15] dark:bg-white/[0.18]" />
          </div>
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <div className="min-w-0">
              <h2
                id="update-modal-title"
                className="text-[16.5px] sm:text-[15.5px] font-semibold tracking-[-0.015em] text-[#141619] dark:text-[#F2F4F6]"
              >
                Updates
              </h2>
              <p className="mt-0.5 text-[12px] text-[#666C75] tabular-nums dark:text-[#8E95A0]">
                Installed v{currentVersion} ·{' '}
                {platform === 'other'
                  ? 'Web app'
                  : platform === 'macos'
                  ? 'macOS'
                  : platform === 'ios'
                  ? 'iOS'
                  : platform.charAt(0).toUpperCase() + platform.slice(1)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close updates dialog"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ECEEF0] text-[#4B515A] transition-colors hover:bg-[#E1E4E8] hover:text-[#141619] dark:bg-[#22252A] dark:text-[#B8BFC8] dark:hover:bg-[#2C3037] dark:hover:text-[#F2F4F6]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Status Body */}
        <div className="px-5 py-5 space-y-4">
          {status === 'checking' && (
            <div className="flex items-center gap-3 py-1 text-[13.5px] text-[#525862] dark:text-[#9CA3AE]">
              <RefreshCw className="h-[18px] w-[18px] animate-spin shrink-0 text-[#181A1D] dark:text-[#EAECEF]" aria-hidden="true" />
              <span>Checking GitHub Releases…</span>
            </div>
          )}

          {status === 'installing' && (
            <div className="flex items-center gap-3 py-1 text-[13.5px] text-[#24282E] dark:text-[#E2E6EC]">
              <RefreshCw className="h-[18px] w-[18px] animate-spin shrink-0" aria-hidden="true" />
              <span className="leading-snug">{statusNote || 'Installing update…'}</span>
            </div>
          )}

          {status === 'installed' && (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-[19px] w-[19px] shrink-0 text-[#1F6B50] dark:text-[#6FC4A4]" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="text-[14px] font-semibold text-[#141619] dark:text-[#F2F4F6]">
                    Update ready
                  </p>
                  <p className="text-[12.5px] text-[#666C75] dark:text-[#8E95A0]">
                    {statusNote || 'Update installed.'}
                  </p>
                </div>
              </div>
              {isDesktop && (
                <button type="button" onClick={handleRestartApp} className={BTN_PRIMARY}>
                  <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Restart now</span>
                </button>
              )}
            </div>
          )}

          {status === 'uptodate' && (
            <div className="flex items-start gap-3 py-0.5">
              <CheckCircle2 className="mt-0.5 h-[19px] w-[19px] shrink-0 text-[#1F6B50] dark:text-[#6FC4A4]" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="text-[14px] font-semibold text-[#141619] dark:text-[#F2F4F6]">
                  You are up to date
                </p>
                <p className="text-[12.5px] text-[#666C75] tabular-nums dark:text-[#8E95A0]">
                  ChunkMe v{currentVersion} is the latest available release.
                </p>
              </div>
            </div>
          )}

          {status === 'available' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#141619] tabular-nums dark:text-[#F2F4F6]">
                    Version v{latestVersion}
                  </p>
                  <span className="text-[12px] font-medium text-[#1F6B50] dark:text-[#6FC4A4] whitespace-nowrap">
                    {isPrerelease ? 'Pre-release' : 'Update available'}
                  </span>
                </div>
                {releaseNotes && (
                  <p className="line-clamp-4 text-[12.5px] leading-[1.58] text-[#5B616B] whitespace-pre-line dark:text-[#98A0AC]">
                    {releaseNotes}
                  </p>
                )}
              </div>

              {nativeUpdaterReady ? (
                <button type="button" onClick={handleInstallNative} className={BTN_PRIMARY}>
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Install update &amp; restart</span>
                </button>
              ) : (
                <div className="space-y-3">
                  {recommended && canDirectInstall ? (
                    <button
                      type="button"
                      onClick={() => void handleDirectInstallAsset(recommended)}
                      className={BTN_PRIMARY}
                    >
                      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Install v{latestVersion} ({formatBytes(recommended.size)})
                      </span>
                    </button>
                  ) : recommended ? (
                    <a
                      href={recommended.browser_download_url}
                      target="_blank"
                      rel="noreferrer"
                      className={BTN_PRIMARY}
                    >
                      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Download {recommended.name} ({formatBytes(recommended.size)})
                      </span>
                    </a>
                  ) : (
                    <p className="rounded-[12px] bg-[#F5ECDF] px-3.5 py-2.5 text-[12.5px] text-[#7D5017] dark:bg-[#281E12] dark:text-[#E4B675]">
                      No installer file is attached to this release yet.
                    </p>
                  )}

                  {archCmd && platform === 'arch' && !isDesktop && (
                    <div className="rounded-[12px] bg-[#F0F1F3] p-3 space-y-1.5 dark:bg-[#202328]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-medium text-[#5B616B] dark:text-[#98A0AC]">
                          Arch Linux command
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
                          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#181A1D] hover:underline dark:text-[#EAECEF]"
                        >
                          {copiedCmd ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          <span>{copiedCmd ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <code className="block overflow-x-auto font-mono text-[11px] text-[#2F343C] dark:text-[#CBD1D8]">
                        {archCmd}
                      </code>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    {assets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAllFiles((prev) => !prev)}
                        aria-expanded={showAllFiles}
                        className="inline-flex min-h-[34px] items-center gap-1 text-[12.5px] font-medium text-[#525862] hover:text-[#141619] dark:text-[#98A0AC] dark:hover:text-[#F2F4F6]"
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
                        className="inline-flex min-h-[34px] items-center gap-1.5 text-[12.5px] font-medium text-[#525862] hover:text-[#141619] dark:text-[#98A0AC] dark:hover:text-[#F2F4F6]"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Release notes</span>
                      </a>
                    )}
                  </div>

                  {showAllFiles && assets.length > 0 && (
                    <ul className="max-h-44 divide-y divide-black/[0.045] overflow-y-auto rounded-[12px] bg-[#F0F1F3] dark:divide-white/[0.05] dark:bg-[#202328]">
                      {assets.map((asset) => (
                        <li
                          key={asset.name}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px]"
                        >
                          <a
                            href={asset.browser_download_url}
                            target="_blank"
                            rel="noreferrer"
                            className="truncate font-mono text-[#1E2228] hover:underline dark:text-[#DFE3E9]"
                          >
                            {asset.name}
                          </a>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="tabular-nums text-[#666C75] dark:text-[#8E95A0]">
                              {formatBytes(asset.size)}
                            </span>
                            {canDirectInstall && DESKTOP_INSTALLER_RE.test(asset.name) && (
                              <button
                                type="button"
                                onClick={() => void handleDirectInstallAsset(asset)}
                                className="rounded-[7px] bg-white/80 px-2 py-1 text-[11.5px] font-semibold text-[#181A1D] hover:bg-white dark:bg-[#31363D] dark:text-[#F2F4F6]"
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
                    <p className="text-[11.5px] leading-[1.5] text-[#6E747E] dark:text-[#868E99]">
                      Verifies SHA-256 when available and launches the native installer directly from GitHub.
                    </p>
                  )}

                  {platform === 'ios' && recommended && (
                    <p className="text-[11.5px] leading-[1.5] text-[#6E747E] dark:text-[#868E99]">
                      Install unsigned .ipa files via AltStore or Sideloadly.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {status === 'error' && (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5 rounded-[12px] bg-[#F5EBEB] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#7F2A2A] dark:bg-[#291919] dark:text-[#E7A2A2]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
              {releaseUrl && (
                <a
                  href={releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[34px] items-center gap-1.5 text-[12.5px] font-medium text-[#525862] hover:text-[#141619] dark:text-[#98A0AC] dark:hover:text-[#F2F4F6]"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Open GitHub Releases</span>
                </a>
              )}
            </div>
          )}
        </div>

        {/* Source Repository Footer */}
        <div className="px-5 py-3.5">
          {showRepoInput ? (
            <form onSubmit={handleSaveRepo} className="flex items-center gap-2">
              <input
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/chunkme"
                spellCheck={false}
                className="h-10 sm:h-9 flex-1 min-w-0 rounded-[10px] bg-[#F0F1F3] px-3 font-mono text-[16px] sm:text-[12.5px] text-[#141619] focus:outline-none focus:ring-2 focus:ring-[#181A1D]/18 dark:bg-[#202328] dark:text-[#F2F4F6] dark:focus:ring-white/20"
              />
              <button
                type="submit"
                className="h-10 sm:h-9 rounded-[10px] bg-[#181A1D] px-4 text-[12.5px] font-semibold text-[#F8F9FA] hover:bg-[#282B31] dark:bg-[#EAECEF] dark:text-[#121417]"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setShowRepoInput(false)}
                className="h-10 sm:h-9 rounded-[10px] px-2.5 text-[12.5px] font-medium text-[#666C75] hover:text-[#141619] dark:text-[#8E95A0] dark:hover:text-[#F2F4F6]"
              >
                Cancel
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-2.5">
              <span className="truncate font-mono text-[11.5px] text-[#666C75] dark:text-[#8E95A0]">
                {repo}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setRepoInput(repo);
                    setShowRepoInput(true);
                  }}
                  className={BTN_TONAL}
                >
                  Change
                </button>
                <button
                  type="button"
                  onClick={() => void checkForUpdates(repo)}
                  disabled={status === 'checking' || status === 'installing'}
                  className={BTN_TONAL}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 shrink-0 ${status === 'checking' ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Recheck</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
