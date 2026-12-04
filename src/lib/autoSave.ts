import { isZenMindPath } from './filePaths';
import { detectConflict } from './session';

export type AutoSaveStatus = 'off' | 'idle' | 'saving' | 'saved' | 'conflict' | 'error';

export interface AutoSaveTabLike {
  id: string;
  title: string;
  savedTitle: string;
  filePath?: string;
  dirty: boolean;
  loading?: boolean;
  locked?: boolean;
  diskFingerprint?: string;
}

/**
 * Only auto-save tabs backed by an existing `.zenmind` file on disk that actually have
 * unsaved edits. Untitled tabs and imported `.md`/`.xmind`/`.opml`/`.mm` files are never
 * silently overwritten or forced into a Save As dialog.
 */
export function canAutoSaveTab(tab: AutoSaveTabLike | undefined | null): boolean {
  if (!tab || tab.loading || tab.locked) return false;
  if (!tab.filePath || !isZenMindPath(tab.filePath)) return false;
  return tab.dirty || tab.title !== tab.savedTitle;
}

/**
 * Before writing automatically, verify the file on disk still matches the fingerprint
 * we last read or wrote. If another program modified or deleted the file, pause instead
 * of silently clobbering external changes.
 */
export async function verifySafeToAutoSave(
  filePath: string,
  expectedFingerprint: string | undefined,
  readDiskFingerprint: (path: string) => Promise<string | null>
): Promise<'ok' | 'conflict' | 'missing'> {
  if (!expectedFingerprint) return 'ok';
  let diskFingerprint: string | null = null;
  try {
    diskFingerprint = await readDiskFingerprint(filePath);
  } catch {
    return 'missing';
  }
  const outcome = detectConflict(expectedFingerprint, diskFingerprint);
  if (outcome === 'unchanged') return 'ok';
  if (outcome === 'missing') return 'missing';
  return 'conflict';
}
