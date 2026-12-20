import { invoke } from '@tauri-apps/api/core';
import { LayoutType } from '../types/mindmap';
import { sanitizeMapData } from '../lib/sanitize';

export interface SnapshotNode {
  data?: Record<string, any>;
  children?: SnapshotNode[];
}

export interface MapSnapshot {
  id: string;
  docId: string;
  docTitle: string;
  label: string;
  isAuto: boolean;
  createdAt: string;
  nodeCount: number;
  layout: LayoutType;
  data: {
    layout: LayoutType;
    theme?: any;
    root: SnapshotNode;
  };
}

const SNAPSHOTS_STORAGE_KEY = 'zenmind_snapshots_v1';
const MAX_SNAPSHOTS_PER_DOC = 20;
const MAX_TOTAL_SNAPSHOTS = 80;

function countNodes(node: SnapshotNode | undefined | null): number {
  if (!node) return 0;
  let total = 1;
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      total += countNodes(child);
    }
  }
  return total;
}

function normalizeSnapshotData(rawData: any): {
  layout: LayoutType;
  theme?: any;
  root: SnapshotNode;
} {
  const sanitized = sanitizeMapData(JSON.parse(JSON.stringify(rawData)));
  if (sanitized && sanitized.root) {
    return {
      layout: (sanitized.layout || 'mindMap') as LayoutType,
      theme: sanitized.theme || { template: 'default', config: {} },
      root: sanitized.root,
    };
  }
  return {
    layout: 'mindMap',
    theme: { template: 'default', config: {} },
    root: (sanitized || { data: { text: 'Central Topic' }, children: [] }) as SnapshotNode,
  };
}

function stripTransientFields(node: any): any {
  if (!node || typeof node !== 'object') return node;
  const { uid, ...restData } = node.data || {};
  return {
    data: restData,
    children: Array.isArray(node.children)
      ? node.children.map(stripTransientFields)
      : [],
  };
}

/**
 * Where snapshots live. The web build keeps them in localStorage. The desktop app keeps them in
 * a file in its data folder (see src-tauri/src/snapshots.rs): localStorage has a small quota and
 * is lost if the webview's data is cleared. The file is read once at startup into memory; every
 * change updates memory at once and is written to disk in the background, in order.
 */
interface SnapshotStore {
  read(): MapSnapshot[];
  write(list: MapSnapshot[]): void;
}

function parseSnapshots(raw: string | null | undefined): MapSnapshot[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const localStorageStore: SnapshotStore = {
  read: () => {
    try {
      return parseSnapshots(localStorage.getItem(SNAPSHOTS_STORAGE_KEY));
    } catch {
      return [];
    }
  },
  write: (list) => {
    try {
      localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore quota errors
    }
  },
};

class DiskSnapshotStore implements SnapshotStore {
  private cache: MapSnapshot[] = [];
  private writing: Promise<void> = Promise.resolve();

  constructor(initial: MapSnapshot[]) {
    this.cache = initial;
  }

  read() {
    return this.cache;
  }

  write(list: MapSnapshot[]) {
    this.cache = list;
    const json = JSON.stringify(list);
    this.writing = this.writing
      .then(() => invoke<void>('write_snapshots', { json }))
      .catch((err) => console.warn('Could not save version history', err));
  }

  /** Resolves once every write so far has finished (tests, shutdown). */
  flush() {
    return this.writing;
  }
}

const isDesktop = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

let store: SnapshotStore = localStorageStore;
/** Desktop: false until init() has loaded the file; snapshots aren't taken before then. */
let ready = !isDesktop();
let initPromise: Promise<void> | null = null;

export class SnapshotService {
  /**
   * Desktop: load snapshots from disk. The first time, moves any snapshots from localStorage
   * to the file, and removes them from localStorage once the file is written.
   */
  static init(): Promise<void> {
    if (!isDesktop()) return Promise.resolve();
    initPromise ??= (async () => {
      try {
        const raw = await invoke<string | null>('read_snapshots');
        if (raw != null) {
          store = new DiskSnapshotStore(parseSnapshots(raw));
        } else {
          const legacy = localStorageStore.read();
          const disk = new DiskSnapshotStore(legacy);
          store = disk;
          disk.write(legacy);
          await disk.flush();
          try {
            localStorage.removeItem(SNAPSHOTS_STORAGE_KEY);
          } catch {
            // ignore
          }
        }
      } catch (err) {
        // Keep working from localStorage rather than lose history
        console.warn('Could not load version history from disk; using browser storage', err);
        store = localStorageStore;
      }
      ready = true;
    })();
    return initPromise;
  }

  static getAllSnapshots(): MapSnapshot[] {
    return store.read();
  }

  static getSnapshotsForDoc(docId: string): MapSnapshot[] {
    return this.getAllSnapshots()
      .filter((s) => s.docId === docId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  static createSnapshot(params: {
    docId: string;
    docTitle: string;
    label?: string;
    isAuto?: boolean;
    maxPerDoc?: number;
    data: any;
  }): MapSnapshot | null {
    if (!params.data || !ready) return null;
    const normalized = normalizeSnapshotData(params.data);
    const all = this.getAllSnapshots();
    const docSnapshots = all
      .filter((s) => s.docId === params.docId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // If auto-snapshot, skip if identical to most recent snapshot for this document
    if (params.isAuto && docSnapshots.length > 0) {
      const latest = docSnapshots[0];
      const latestFingerprint = JSON.stringify({
        layout: latest.data.layout,
        theme: latest.data.theme,
        root: stripTransientFields(latest.data.root),
      });
      const currentFingerprint = JSON.stringify({
        layout: normalized.layout,
        theme: normalized.theme,
        root: stripTransientFields(normalized.root),
      });
      if (latestFingerprint === currentFingerprint) {
        return null;
      }
    }

    const snapshot: MapSnapshot = {
      id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      docId: params.docId,
      docTitle: params.docTitle || 'Untitled Mind Map',
      label:
        params.label?.trim() ||
        (params.isAuto ? 'Auto-saved revision' : 'Manual checkpoint'),
      isAuto: Boolean(params.isAuto),
      createdAt: new Date().toISOString(),
      nodeCount: countNodes(normalized.root),
      layout: normalized.layout,
      data: normalized,
    };

    const otherDocs = all.filter((s) => s.docId !== params.docId);
    const maxPerDoc =
      typeof params.maxPerDoc === 'number' && params.maxPerDoc > 0
        ? params.maxPerDoc
        : MAX_SNAPSHOTS_PER_DOC;
    const updatedDocSnapshots = [snapshot, ...docSnapshots].slice(0, maxPerDoc);
    const merged = [...updatedDocSnapshots, ...otherDocs]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, Math.max(MAX_TOTAL_SNAPSHOTS, maxPerDoc));

    store.write(merged);
    return snapshot;
  }

  static deleteSnapshot(id: string): void {
    store.write(this.getAllSnapshots().filter((s) => s.id !== id));
  }

  static clearDocSnapshots(docId: string): void {
    store.write(this.getAllSnapshots().filter((s) => s.docId !== docId));
  }

  /** A map's history follows it to a new id: an untitled map saved to a file, a renamed file. */
  static moveDocSnapshots(fromDocId: string, toDocId: string, docTitle?: string): void {
    if (fromDocId === toDocId) return;
    const all = this.getAllSnapshots();
    if (!all.some((s) => s.docId === fromDocId)) return;
    store.write(
      all.map((s) => (s.docId === fromDocId ? { ...s, docId: toDocId, docTitle: docTitle ?? s.docTitle } : s))
    );
  }

  /** Save As: the new file starts with a copy of the original's history. */
  static copyDocSnapshots(fromDocId: string, toDocId: string, docTitle?: string): void {
    if (fromDocId === toDocId) return;
    const all = this.getAllSnapshots();
    const copies = all
      .filter((s) => s.docId === fromDocId)
      .map((s, i) => ({
        ...s,
        id: `snap-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        docId: toDocId,
        docTitle: docTitle ?? s.docTitle,
      }));
    if (copies.length === 0) return;
    store.write([...copies, ...all.filter((s) => s.docId !== toDocId)]);
  }

  static clearAllSnapshots(): void {
    store.write([]);
    if (store === localStorageStore) {
      try {
        localStorage.removeItem(SNAPSHOTS_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }

  /** The id a map's snapshots are filed under: its file, or for an untitled map its tab. */
  static docIdFor(tab: { id: string; filePath?: string }): string {
    return tab.filePath ?? tab.id;
  }

  static instantiateSnapshot(snapshot: MapSnapshot) {
    const cloned = JSON.parse(JSON.stringify(snapshot.data));
    return sanitizeMapData(cloned);
  }
}
