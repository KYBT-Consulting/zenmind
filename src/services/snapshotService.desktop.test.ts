import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The desktop store talks to Rust through invoke; stand in for the snapshots file
let diskFile: string | null = null;
let failReads = false;
const invoke = vi.fn(async (cmd: string, args?: any) => {
  if (cmd === 'read_snapshots') {
    if (failReads) throw new Error('disk unavailable');
    return diskFile;
  }
  if (cmd === 'write_snapshots') {
    diskFile = args.json;
    return undefined;
  }
  throw new Error(`unexpected command ${cmd}`);
});
vi.mock('@tauri-apps/api/core', () => ({ invoke: (cmd: string, args?: any) => invoke(cmd, args) }));

const sampleDoc = (text = 'Plan') => ({
  layout: 'mindMap',
  theme: { template: 'default', config: {} },
  root: { data: { text }, children: [] },
});

/** A fresh copy of the module, so its one-time init runs again in each test. */
async function loadService() {
  vi.resetModules();
  return (await import('./snapshotService')).SnapshotService;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('SnapshotService on desktop', () => {
  beforeEach(() => {
    (window as any).__TAURI_INTERNALS__ = {};
    localStorage.clear();
    diskFile = null;
    failReads = false;
    invoke.mockClear();
  });
  afterEach(() => {
    delete (window as any).__TAURI_INTERNALS__;
  });

  it('takes no snapshots until the file has been loaded', async () => {
    const SnapshotService = await loadService();
    expect(SnapshotService.createSnapshot({ docId: '/a.zenmind', docTitle: 'A', data: sampleDoc() })).toBeNull();
    await SnapshotService.init();
    expect(SnapshotService.createSnapshot({ docId: '/a.zenmind', docTitle: 'A', data: sampleDoc() })).not.toBeNull();
  });

  it('moves snapshots from browser storage to the file once', async () => {
    localStorage.setItem(
      'zenmind_snapshots_v1',
      JSON.stringify([{ id: 'snap-old', docId: 'tab-1', docTitle: 'Old', createdAt: new Date().toISOString() }])
    );
    const SnapshotService = await loadService();
    await SnapshotService.init();

    expect(SnapshotService.getAllSnapshots().map((s) => s.id)).toEqual(['snap-old']);
    expect(JSON.parse(diskFile!)).toHaveLength(1);
    expect(localStorage.getItem('zenmind_snapshots_v1')).toBeNull();
  });

  it('writes changes to the file and reads them back next launch', async () => {
    let SnapshotService = await loadService();
    await SnapshotService.init();
    SnapshotService.createSnapshot({ docId: '/a.zenmind', docTitle: 'A', data: sampleDoc() });
    await settle();
    expect(JSON.parse(diskFile!)).toHaveLength(1);
    expect(localStorage.getItem('zenmind_snapshots_v1')).toBeNull();

    SnapshotService = await loadService();
    await SnapshotService.init();
    expect(SnapshotService.getSnapshotsForDoc('/a.zenmind')).toHaveLength(1);
  });

  it('falls back to browser storage if the file cannot be read', async () => {
    failReads = true;
    const SnapshotService = await loadService();
    await SnapshotService.init();
    SnapshotService.createSnapshot({ docId: '/a.zenmind', docTitle: 'A', data: sampleDoc() });
    expect(JSON.parse(localStorage.getItem('zenmind_snapshots_v1')!)).toHaveLength(1);
  });

  it('moves and copies a map history to a new file', async () => {
    const SnapshotService = await loadService();
    await SnapshotService.init();
    SnapshotService.createSnapshot({ docId: 'tab-x', docTitle: 'Untitled', data: sampleDoc() });

    SnapshotService.moveDocSnapshots('tab-x', '/plan.zenmind', 'Plan');
    expect(SnapshotService.getSnapshotsForDoc('tab-x')).toHaveLength(0);
    expect(SnapshotService.getSnapshotsForDoc('/plan.zenmind')[0].docTitle).toBe('Plan');

    SnapshotService.copyDocSnapshots('/plan.zenmind', '/copy.zenmind', 'Copy');
    expect(SnapshotService.getSnapshotsForDoc('/plan.zenmind')).toHaveLength(1);
    const copy = SnapshotService.getSnapshotsForDoc('/copy.zenmind');
    expect(copy).toHaveLength(1);
    expect(copy[0].id).not.toBe(SnapshotService.getSnapshotsForDoc('/plan.zenmind')[0].id);
  });
});
