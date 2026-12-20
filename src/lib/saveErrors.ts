/**
 * Plain-language explanations for failed saves. The desktop save command reports
 * `{ code, message }` (see src-tauri/src/atomic_write.rs); anything else (a web error, a
 * dialog failure) falls back to a generic sentence with the raw message for reference.
 */

export interface SaveErrorExplanation {
  /** One or two sentences for the toast */
  text: string;
  /** Whether saving somewhere else is likely to work, so the toast offers Save As */
  offerSaveAs: boolean;
}

const REASONS: Record<string, { reason: string; offerSaveAs: boolean }> = {
  disk_full: { reason: 'the disk is full. Free up some space, or save to another drive.', offerSaveAs: true },
  read_only: { reason: 'the drive is read-only. Save it to another location.', offerSaveAs: true },
  permission_denied: {
    reason: "you don't have permission to write there. Save it to a folder you own, such as Documents.",
    offerSaveAs: true,
  },
  folder_missing: {
    reason: 'its folder no longer exists (it may have been moved, deleted, or on a drive that was removed).',
    offerSaveAs: true,
  },
  in_use: {
    reason: 'another program is using the file. Close it in that program, or wait for syncing to finish, and save again.',
    offerSaveAs: false,
  },
  not_a_file: { reason: "there's a folder with that name. Choose another name.", offerSaveAs: true },
  forbidden: {
    reason: "ZenMind no longer has access to it. Use Save As to choose the file again.",
    offerSaveAs: true,
  },
};

/** The code and raw message from whatever the save threw or returned. */
function parseError(error: unknown): { code?: string; message: string } {
  if (error && typeof error === 'object') {
    const e = error as { code?: unknown; message?: unknown };
    return {
      code: typeof e.code === 'string' ? e.code : undefined,
      message: typeof e.message === 'string' ? e.message : String(error),
    };
  }
  return { message: String(error ?? '') };
}

export function explainSaveError(
  error: unknown,
  fileName?: string,
  verb: 'save' | 'export' = 'save'
): SaveErrorExplanation {
  const what = fileName ? `"${fileName}"` : 'the file';
  const { code, message } = parseError(error);
  const known = code ? REASONS[code] : undefined;
  if (known) {
    const reason = verb === 'export' ? known.reason.replace(/Use Save As to choose the file again\./, 'Export it again.') : known.reason;
    return { text: `Couldn't ${verb} ${what}: ${reason}`, offerSaveAs: known.offerSaveAs };
  }
  const detail = message.trim() ? ` (${message.trim()})` : '';
  const next = verb === 'export' ? 'Try exporting it to another folder.' : 'Try Save As to save it somewhere else.';
  return { text: `Couldn't ${verb} ${what}${detail}. ${next}`, offerSaveAs: true };
}
