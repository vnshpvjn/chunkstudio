export const APP_VERSION = '1.2.0';
export const DEFAULT_GITHUB_REPO =
  (import.meta.env?.VITE_GITHUB_REPO as string | undefined)?.trim() || 'chunkstudio/chunkstudio';
export const GITHUB_REPO_STORAGE_KEY = 'chunkstudio_github_repo';

export interface TauriInvoke {
  <T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: {
      invoke: TauriInvoke;
    };
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && typeof window.__TAURI_INTERNALS__?.invoke === 'function';
}

export function getSavedGithubRepo(): string {
  if (typeof window === 'undefined') return DEFAULT_GITHUB_REPO;
  try {
    const saved = window.localStorage.getItem(GITHUB_REPO_STORAGE_KEY)?.trim();
    return saved && /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(saved)
      ? saved
      : DEFAULT_GITHUB_REPO;
  } catch {
    return DEFAULT_GITHUB_REPO;
  }
}

export function saveGithubRepo(repo: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GITHUB_REPO_STORAGE_KEY, repo.trim());
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function compareVersions(current: string, latest: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const a = parse(current);
  const b = parse(latest);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (b[i] ?? 0) - (a[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export type DetectedPlatform = 'windows' | 'arch' | 'linux' | 'macos' | 'android' | 'ios' | 'other';

export function detectPlatform(): DetectedPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return 'ios';
  if (ua.includes('win')) return 'windows';
  if (ua.includes('arch')) return 'arch';
  if (ua.includes('mac')) return 'macos';
  if (ua.includes('linux')) return 'linux';
  return 'other';
}
