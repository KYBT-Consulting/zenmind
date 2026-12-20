/**
 * Recently opened or saved map files (desktop), newest first, for File → Recent.
 * Only paths are kept, never content, so password-protected maps are safe to list.
 */

const RECENT_FILES_STORAGE_KEY = 'zenmind_recent_files_v1';
export const MAX_RECENT_FILES = 10;

/** Windows paths are case-insensitive and may use either separator. */
const samePath = (a: string, b: string) => {
  const isWindows = /^[a-zA-Z]:[\\/]|^\\\\/.test(a);
  return isWindows ? a.replace(/\//g, '\\').toLowerCase() === b.replace(/\//g, '\\').toLowerCase() : a === b;
};

/** `path` moved (or added) to the front, without duplicates, capped at MAX_RECENT_FILES. */
export function withRecentFile(list: string[], path: string): string[] {
  return [path, ...list.filter((p) => !samePath(p, path))].slice(0, MAX_RECENT_FILES);
}

export function withoutRecentFile(list: string[], path: string): string[] {
  return list.filter((p) => !samePath(p, path));
}

/** `from` replaced by `to` in place (a renamed or moved file keeps its position). */
export function withRenamedRecentFile(list: string[], from: string, to: string): string[] {
  const index = list.findIndex((p) => samePath(p, from));
  if (index === -1) return withRecentFile(list, to);
  const next = list.filter((p, i) => i === index || !samePath(p, to));
  next[next.findIndex((p) => samePath(p, from))] = to;
  return next;
}

export function loadRecentFiles(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_FILES_STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((p): p is string => typeof p === 'string' && p.length > 0).slice(0, MAX_RECENT_FILES)
      : [];
  } catch {
    return [];
  }
}

export function saveRecentFiles(list: string[]): void {
  try {
    localStorage.setItem(RECENT_FILES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}
