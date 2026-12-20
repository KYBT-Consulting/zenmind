import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_RECENT_FILES,
  loadRecentFiles,
  saveRecentFiles,
  withRecentFile,
  withRenamedRecentFile,
  withoutRecentFile,
} from './recentFiles';

describe('recent files', () => {
  beforeEach(() => localStorage.clear());

  it('puts the newest file first without duplicates', () => {
    const list = withRecentFile(withRecentFile(withRecentFile([], '/a.zenmind'), '/b.zenmind'), '/a.zenmind');
    expect(list).toEqual(['/a.zenmind', '/b.zenmind']);
  });

  it('keeps at most MAX_RECENT_FILES', () => {
    let list: string[] = [];
    for (let i = 0; i < MAX_RECENT_FILES + 5; i++) list = withRecentFile(list, `/map-${i}.zenmind`);
    expect(list).toHaveLength(MAX_RECENT_FILES);
    expect(list[0]).toBe(`/map-${MAX_RECENT_FILES + 4}.zenmind`);
  });

  it('treats Windows paths as case-insensitive', () => {
    const list = withRecentFile(['C:\\Maps\\Plan.zenmind'], 'c:/maps/plan.zenmind');
    expect(list).toEqual(['c:/maps/plan.zenmind']);
  });

  it('keeps Unix paths case-sensitive', () => {
    expect(withRecentFile(['/Maps/Plan.zenmind'], '/maps/plan.zenmind')).toHaveLength(2);
  });

  it('removes a file', () => {
    expect(withoutRecentFile(['/a.zenmind', '/b.zenmind'], '/a.zenmind')).toEqual(['/b.zenmind']);
  });

  it('renames a file in place', () => {
    expect(withRenamedRecentFile(['/a.zenmind', '/b.zenmind', '/c.zenmind'], '/b.zenmind', '/b2.zenmind')).toEqual([
      '/a.zenmind',
      '/b2.zenmind',
      '/c.zenmind',
    ]);
    // Renaming onto a path already in the list doesn't duplicate it
    expect(withRenamedRecentFile(['/a.zenmind', '/b.zenmind'], '/b.zenmind', '/a.zenmind')).toEqual(['/a.zenmind']);
    // Unknown source: the new path is added at the front
    expect(withRenamedRecentFile(['/a.zenmind'], '/x.zenmind', '/y.zenmind')).toEqual(['/y.zenmind', '/a.zenmind']);
  });

  it('round-trips through storage and ignores junk', () => {
    saveRecentFiles(['/a.zenmind', '/b.zenmind']);
    expect(loadRecentFiles()).toEqual(['/a.zenmind', '/b.zenmind']);
    localStorage.setItem('zenmind_recent_files_v1', '{"not":"a list"}');
    expect(loadRecentFiles()).toEqual([]);
    localStorage.setItem('zenmind_recent_files_v1', '[1, "", "/ok.zenmind"]');
    expect(loadRecentFiles()).toEqual(['/ok.zenmind']);
  });
});
