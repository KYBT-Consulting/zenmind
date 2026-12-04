import { describe, expect, it, vi } from 'vitest';
import { canAutoSaveTab, verifySafeToAutoSave } from './autoSave';

describe('autoSave helpers', () => {
  it('only allows auto-saving dirty .zenmind files that are not loading', () => {
    expect(
      canAutoSaveTab({
        id: 't1',
        title: 'Project',
        savedTitle: 'Project',
        filePath: '/docs/project.zenmind',
        dirty: true,
      })
    ).toBe(true);

    // Title-only change on a .zenmind file is also dirty
    expect(
      canAutoSaveTab({
        id: 't1',
        title: 'Renamed',
        savedTitle: 'Project',
        filePath: '/docs/project.zenmind',
        dirty: false,
      })
    ).toBe(true);

    // Clean tab
    expect(
      canAutoSaveTab({
        id: 't1',
        title: 'Project',
        savedTitle: 'Project',
        filePath: '/docs/project.zenmind',
        dirty: false,
      })
    ).toBe(false);

    // Untitled tab (no filePath)
    expect(
      canAutoSaveTab({
        id: 't1',
        title: 'Untitled',
        savedTitle: 'Untitled',
        dirty: true,
      })
    ).toBe(false);

    // Imported non-.zenmind file (e.g. .md or .xmind)
    expect(
      canAutoSaveTab({
        id: 't1',
        title: 'Notes',
        savedTitle: 'Notes',
        filePath: '/docs/notes.md',
        dirty: true,
      })
    ).toBe(false);

    // Loading tab
    expect(
      canAutoSaveTab({
        id: 't1',
        title: 'Project',
        savedTitle: 'Project',
        filePath: '/docs/project.zenmind',
        dirty: true,
        loading: true,
      })
    ).toBe(false);

    // Locked encrypted tab
    expect(
      canAutoSaveTab({
        id: 't1',
        title: 'Secret',
        savedTitle: 'Secret',
        filePath: '/docs/secret.zenmind',
        dirty: true,
        locked: true,
      })
    ).toBe(false);
  });

  it('detects unchanged, conflicting, and missing files before auto-save', async () => {
    const unchanged = await verifySafeToAutoSave('/a.zenmind', 'fp-1', vi.fn().mockResolvedValue('fp-1'));
    expect(unchanged).toBe('ok');

    const conflict = await verifySafeToAutoSave('/a.zenmind', 'fp-1', vi.fn().mockResolvedValue('fp-2'));
    expect(conflict).toBe('conflict');

    const missing = await verifySafeToAutoSave('/a.zenmind', 'fp-1', vi.fn().mockResolvedValue(null));
    expect(missing).toBe('missing');

    const readErr = await verifySafeToAutoSave(
      '/a.zenmind',
      'fp-1',
      vi.fn().mockRejectedValue(new Error('ENOENT'))
    );
    expect(readErr).toBe('missing');

    // No baseline fingerprint skips check
    const noBaseline = await verifySafeToAutoSave('/a.zenmind', undefined, vi.fn());
    expect(noBaseline).toBe('ok');
  });
});
