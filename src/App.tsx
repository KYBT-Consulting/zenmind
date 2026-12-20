import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { countAttentionTasks } from './lib/taskDates';
import { MindMapEngine, DEFAULT_INITIAL_DATA, ContextMenuEventInfo } from './engine/MindMapEngine';
import { ActiveNodeInfo, WorkspaceViewMode } from './types/mindmap';
import { Ribbon } from './components/ribbon/Ribbon';
import { MindMapCanvas } from './components/canvas/MindMapCanvas';
import { CanvasContextMenu } from './components/canvas/CanvasContextMenu';
import { MiniMapOverlay } from './components/canvas/MiniMapOverlay';
import { FormatInspector, InspectorTab } from './components/inspector/FormatInspector';
import { OutlinePanel } from './components/outline/OutlinePanel';
import { KanbanView } from './components/kanban/KanbanView';
import { CoveyMatrixView } from './components/matrix/CoveyMatrixView';
import { DailyPlannerView } from './components/planner/DailyPlannerView';
import { FloatingBubbleMenu } from './components/floating/FloatingBubbleMenu';
import { StatusBar } from './components/statusbar/StatusBar';
import { AIDialog } from './components/dialogs/AIDialog';
import { ExportDialog } from './components/dialogs/ExportDialog';
import { ImageDialog } from './components/dialogs/ImageDialog';
import { FormulaDialog } from './components/dialogs/FormulaDialog';
import { HyperlinkDialog } from './components/dialogs/HyperlinkDialog';
import { TemplateGalleryDialog } from './components/dialogs/TemplateGalleryDialog';
import { HistorySnapshotsDialog } from './components/dialogs/HistorySnapshotsDialog';
import { ShortcutsDialog } from './components/dialogs/ShortcutsDialog';
import { SettingsDialog, type SettingsSection } from './components/dialogs/SettingsDialog';
import { PasswordDialog, type PasswordDialogMode } from './components/dialogs/PasswordDialog';
import { AboutDialog } from './components/dialogs/AboutDialog';
import { SearchBar } from './components/search/SearchBar';
import { DesktopFileService } from './services/desktopFileService';
import { decideReopen, detectConflict, planRestore, recoveredTitle, toPersistedTab } from './lib/session';
import { baseNameOf, fileNameOf, isZenMindPath } from './lib/filePaths';
import { fileFingerprint } from './lib/fingerprint';
import { UpdateBanner } from './components/floating/UpdateBanner';
import { FolderImportService } from './services/folderImportService';
import { MindMapFormatService } from './services/mindMapFormatService';
import { SnapshotService } from './services/snapshotService';
import { sanitizeMapData } from './lib/sanitize';
import { type TagVisibility } from './lib/tagVisibility';
import {
  buildBlankMapData,
  loadInitialViewMode,
  loadSettings,
  saveLastViewMode,
  useSettings,
  type AppSettings,
} from './lib/settings';
import { canAutoSaveTab, verifySafeToAutoSave, type AutoSaveStatus } from './lib/autoSave';
import { explainSaveError } from './lib/saveErrors';
import {
  loadRecentFiles,
  saveRecentFiles,
  withRecentFile,
  withRenamedRecentFile,
  withoutRecentFile,
} from './lib/recentFiles';
import { type FileOpenResult } from './services/desktopFileService';
import {
  createEncryptionSession,
  decryptZenMindEnvelope,
  encryptWithSession,
  FileCryptoError,
  type EncryptedZenMindEnvelope,
  type TabEncryptionSession,
} from './lib/fileCrypto';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { TabBar } from './components/tabs/TabBar';
import { MobileBottomBar } from './components/mobile/MobileBottomBar';
import { AlertCircle, FolderArchive, Lock, SlidersHorizontal, X } from 'lucide-react';

interface TabInfo {
  id: string;
  title: string;
  filePath?: string;
  initialData: any;
  /** Content signature at first render / last save; null until the map has rendered */
  savedJson: string | null;
  /** Title at last save (or creation) */
  savedTitle: string;
  /** Map content differs from savedJson (title changes are checked separately, see isDirty) */
  dirty: boolean;
  /** Being reopened from disk at launch; the canvas mounts once the file is read */
  loading?: boolean;
  /** Fingerprint of filePath's contents when last read or written, to spot changes made elsewhere */
  diskFingerprint?: string;
  /** Whether this map is protected by a password (locked or unlocked with an in-memory CryptoKey) */
  encrypted?: boolean;
  /** Present while the tab is locked and awaiting passphrase entry before rendering */
  lockedEnvelope?: EncryptedZenMindEnvelope;
  /** Remember whether the tab had unsaved edits when locked in-place */
  lockedDirty?: boolean;
  /**
   * Hash of the last-saved content signature, kept instead of savedJson while an encrypted tab
   * is locked (savedJson is plaintext). After unlocking, dirty is checked against this hash so
   * edits made before the lock stay unsaved until a real save.
   */
  savedHash?: string;
}

const isDirty = (t: TabInfo) => t.dirty || !!t.lockedDirty || t.title !== t.savedTitle;

/** Saved-hash placeholder for content that has never been saved: no signature matches it */
const NEVER_SAVED_HASH = 'never-saved';

/** Whether a content signature differs from the tab's saved baseline (full signature or its hash). */
const differsFromSaved = (t: TabInfo, signature: string) =>
  t.savedJson !== null ? signature !== t.savedJson : fileFingerprint(signature) !== t.savedHash;

interface TabView {
  activeNode: ActiveNodeInfo | null;
  canUndo: boolean;
  canRedo: boolean;
  scale: number;
  data: any;
}

const EMPTY_VIEW: TabView = { activeNode: null, canUndo: false, canRedo: false, scale: 100, data: DEFAULT_INITIAL_DATA };
const SESSION_STORAGE_KEY = 'zenmind_session_v1';

// Tab ids are unique across launches, not just within one: an untitled map's version history
// is filed under its tab id, and a counter restarting at tab-1 would mix different maps' history.
const LAUNCH_ID = Date.now().toString(36);
let tabCounter = 0;
const nextTabId = () => `tab-${LAUNCH_ID}-${++tabCounter}`;
const makeTab = (title: string, initialData: any, filePath?: string): TabInfo => ({
  id: nextTabId(),
  title,
  filePath,
  initialData,
  savedJson: null,
  savedTitle: title,
  dirty: false,
});

function loadInitialSession(settings: AppSettings): { tabs: TabInfo[]; activeId: string } {
  let hadSession = false;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SESSION_STORAGE_KEY) : null;
    if (raw) {
      hadSession = true;
      if (settings.restoreSession) {
        const parsed = JSON.parse(raw);
        // Saved files are reopened from disk (desktop); only unsaved work comes from the cache.
        // The web build can't reopen files by path, so those entries are skipped there.
        const canReadDisk = DesktopFileService.isTauri();
        const loaded: TabInfo[] = planRestore(parsed?.tabs).flatMap((entry): TabInfo[] => {
          if (entry.kind === 'cache') {
            return [
              {
                id: nextTabId(),
                title: entry.title,
                filePath: entry.filePath,
                initialData: sanitizeMapData(entry.data),
                savedJson: entry.savedJson,
                savedTitle: entry.savedTitle,
                dirty: entry.dirty,
                diskFingerprint: entry.diskFingerprint,
              },
            ];
          }
          if (!canReadDisk) return [];
          return [{ ...makeTab(entry.title, null, entry.filePath), loading: true }];
        });
        if (loaded.length > 0) {
          const idx = typeof parsed?.activeIndex === 'number' && loaded[parsed.activeIndex] ? parsed.activeIndex : 0;
          return { tabs: loaded, activeId: loaded[idx].id };
        }
      }
    }
  } catch {
    // ignore invalid or unavailable localStorage
  }
  // First launch shows the starter map; afterwards, nothing to restore means a blank map
  const first = hadSession
    ? makeTab('Untitled Mind Map', buildBlankMapData(settings))
    : makeTab('ZenMind Project', DEFAULT_INITIAL_DATA);
  return { tabs: [first], activeId: first.id };
}

export default function App() {
  const [settings, patchSettings] = useSettings();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [initialSession] = useState(() => loadInitialSession(loadSettings()));
  const [tabs, setTabs] = useState<TabInfo[]>(initialSession.tabs);
  const [activeId, setActiveId] = useState<string>(initialSession.activeId);
  const [engines, setEngines] = useState<Record<string, MindMapEngine>>({});
  const [views, setViews] = useState<Record<string, TabView>>({});
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>(() => loadInitialViewMode(loadSettings()));
  const [showOutline, setShowOutline] = useState(() => loadSettings().showOutlineOnStart);
  const [showInspector, setShowInspector] = useState(() => {
    const startOpen = loadSettings().showInspectorOnStart;
    return typeof window !== 'undefined' ? window.innerWidth >= 768 && startOpen : startOpen;
  });
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('node');
  const [inspectorTabRequest, setInspectorTabRequest] = useState(0);
  const [showMiniMap, setShowMiniMap] = useState(() => loadSettings().showMiniMapOnStart);
  const [isFormatPainterActive, setIsFormatPainterActive] = useState(false);
  const [showImageDialog, setShowImageDialog] = useState(false);
  const [showFormulaDialog, setShowFormulaDialog] = useState(false);
  const [showHyperlinkDialog, setShowHyperlinkDialog] = useState(false);
  const [showTemplatesDialog, setShowTemplatesDialog] = useState(false);
  const [showHistoryDialog, setShowHistoryDialog] = useState(false);
  const [showShortcutsDialog, setShowShortcutsDialog] = useState(false);
  const [showSettingsDialog, setShowSettingsDialog] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<SettingsSection>('saving');
  const [showAboutDialog, setShowAboutDialog] = useState(false);
  const [passwordDialog, setPasswordDialog] = useState<{
    isOpen: boolean;
    mode: PasswordDialogMode;
    tabId: string;
    allowSkipEncrypt?: boolean;
    pendingSaveOptions?: { saveAs?: boolean; title?: string; filePath?: string };
  }>({ isOpen: false, mode: 'unlock', tabId: '' });
  const [contextMenu, setContextMenu] = useState<ContextMenuEventInfo | null>(null);
  const vimMode = settings.vimMode;
  const tagVisibility = settings.tagVisibility;
  const [autoSaveStates, setAutoSaveStates] = useState<Record<string, AutoSaveStatus>>({});
  const encryptionSessionsRef = useRef<Record<string, TabEncryptionSession>>({});
  const lastActivityRef = useRef<number>(Date.now());
  const pausedAutoSaveTabsRef = useRef<Set<string>>(new Set());
  /** Auto-saves being written, so locking can wait for one to finish */
  const inFlightAutoSavesRef = useRef<Map<string, Promise<void>>>(new Map());
  const savedBadgeTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [showSearch, setShowSearch] = useState(false);
  const [toast, setToast] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null);
  const toastMessage = toast?.text ?? null;
  const setToastMessage = useCallback((text: string | null) => setToast(text ? { text } : null), []);
  const [recentFiles, setRecentFiles] = useState<string[]>(loadRecentFiles);
  /** Desktop: remember a file the user opened or saved, for File → Recent */
  const rememberRecentFile = useCallback((path: string | undefined) => {
    if (path && DesktopFileService.isTauri()) setRecentFiles((prev) => withRecentFile(prev, path));
  }, []);
  /** Set once the previous session's files have been reopened, so files from the OS open after them */
  const [launchSettled, setLaunchSettled] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [aiDialogState, setAiDialogState] = useState<{ isOpen: boolean; mode: 'generate' | 'expand' }>({
    isOpen: false,
    mode: 'generate',
  });
  const [showExportDialog, setShowExportDialog] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Active-tab derived values (everything below the tab bar keeps working against one engine)
  const activeTab = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const engine = engines[activeTab.id] ?? null;
  const view = views[activeTab.id] ?? EMPTY_VIEW;
  const { activeNode, canUndo, canRedo, scale, data: mindMapData } = view;
  const docTitle = activeTab.title;
  const currentFilePath = activeTab.filePath;

  const updateTab = useCallback((id: string, patch: Partial<TabInfo>) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const updateView = useCallback((id: string, patch: Partial<TabView>) => {
    setViews((prev) => ({ ...prev, [id]: { ...(prev[id] ?? EMPTY_VIEW), ...patch } }));
  }, []);

  const setDocTitle = useCallback((title: string) => updateTab(activeTab.id, { title }), [activeTab.id, updateTab]);

  /** Re-derive a tab's dirty flag by comparing current map content with its saved snapshot. */
  const recomputeDirty = (id: string) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== id || (t.savedJson === null && !t.savedHash)) return t;
        const eng = enginesRef.current[id];
        const dirty = eng ? differsFromSaved(t, eng.getContentSignature()) : t.dirty;
        return dirty === t.dirty ? t : { ...t, dirty };
      })
    );
  };

  // Per-tab canvas callbacks (stable per tab id, since MindMapCanvas binds them once at mount)
  const callbacksCache = useRef<Record<string, any>>({});
  const lastActiveNode = useRef<Record<string, string>>({});
  const getCallbacks = (id: string) => {
    if (!callbacksCache.current[id]) {
      callbacksCache.current[id] = {
        onEngineReady: (eng: MindMapEngine) => {
          setEngines((prev) => ({ ...prev, [id]: eng }));
        },
        // Baseline = the map as first rendered (before any possible user edit)
        onFirstRender: (eng: MindMapEngine) => {
          const tree = eng.getTreeData();
          if (!tree) return; // engine was destroyed (React StrictMode double mount)
          const signature = eng.getContentSignature();
          updateView(id, { data: tree });
          setTabs((prev) =>
            prev.map((t) => {
              if (t.id !== id || t.savedJson !== null) return t;
              // Unlocked after a lock with unsaved edits: compare with the pre-lock saved hash
              if (t.savedHash) {
                return differsFromSaved(t, signature)
                  ? { ...t, dirty: true }
                  : { ...t, dirty: false, savedJson: signature, savedHash: undefined };
              }
              return { ...t, savedJson: signature };
            })
          );
        },
        onActiveNodeChange: (activeNode: ActiveNodeInfo | null) => {
          // The engine reports on every render; only touch React state when something changed
          const key = JSON.stringify(activeNode);
          if (lastActiveNode.current[id] === key) return;
          lastActiveNode.current[id] = key;
          updateView(id, { activeNode });
        },
        onScaleChange: (scale: number) => updateView(id, { scale }),
        onHistoryChange: ({ canUndo, canRedo }: { canUndo: boolean; canRedo: boolean }) => {
          updateView(id, { canUndo, canRedo });
          // Undo/redo can return the map to its saved state without a data_change event
          recomputeDirty(id);
        },
        onDataChange: (data: any) => {
          updateView(id, { data });
          recomputeDirty(id);
        },
        onContextMenu: (event: ContextMenuEventInfo) => {
          setContextMenu(event);
        },
        onNodeDateClick: () => {
          setInspectorTab('task');
          setInspectorTabRequest((n) => n + 1);
          setShowInspector(true);
        },
      };
    }
    return callbacksCache.current[id];
  };
  const enginesRef = useRef(engines);
  enginesRef.current = engines;

  // Calculate total topic count from data tree
  const countNodes = useCallback((node: any): number => {
    if (!node) return 0;
    let count = 1;
    if (node.children && Array.isArray(node.children)) {
      for (const child of node.children) {
        count += countNodes(child);
      }
    }
    return count;
  }, []);

  const totalNodes = countNodes(mindMapData);
  // Badge on the Daily Planner button: unfinished tasks due today or overdue in the open map
  const plannerCounts = useMemo(() => countAttentionTasks(mindMapData), [mindMapData]);

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  /** Drops the per-tab engine/view/callback entries of a tab that is going away. */
  const forgetTab = (id: string) => {
    delete callbacksCache.current[id];
    delete lastActiveNode.current[id];
    delete encryptionSessionsRef.current[id];
    pausedAutoSaveTabsRef.current.delete(id);
    inFlightAutoSavesRef.current.delete(id);
    if (savedBadgeTimersRef.current[id]) {
      clearTimeout(savedBadgeTimersRef.current[id]);
      delete savedBadgeTimersRef.current[id];
    }
    setAutoSaveStates((prev) => {
      if (!(id in prev)) return prev;
      const { [id]: _gone, ...rest } = prev;
      return rest;
    });
    setEngines((prev) => {
      const { [id]: _gone, ...rest } = prev;
      return rest;
    });
    setViews((prev) => {
      const { [id]: _gone, ...rest } = prev;
      return rest;
    });
  };

  /**
   * Opens a map in a new tab. A file that is already open is focused instead (two tabs on one
   * path would overwrite each other on save); a lone pristine untitled tab is replaced.
   */
  const openInNewTab = useCallback((title: string, data: any, filePath?: string, diskFingerprint?: string) => {
    const current = tabsRef.current;
    const existing = filePath ? current.find((t) => t.filePath === filePath) : undefined;
    if (existing) {
      // Already open: never keep showing a stale copy of a file that changed elsewhere
      const action = decideReopen(existing, diskFingerprint);
      if (action === 'focus') {
        setActiveId(existing.id);
        return;
      }
      void (async () => {
        if (
          action === 'confirm' &&
          !(await DesktopFileService.confirm(
            `"${existing.title}" has unsaved changes, and the file has changed on disk.\n\nReload it from disk and discard your changes?`
          ))
        ) {
          setActiveId(existing.id);
          return;
        }
        // Swap in a fresh tab at the same position so the canvas mounts the file's new content
        const fresh = { ...makeTab(title, sanitizeMapData(data), filePath), diskFingerprint };
        forgetTab(existing.id);
        const next = tabsRef.current.map((t) => (t.id === existing.id ? fresh : t));
        tabsRef.current = next;
        setTabs(next);
        setActiveId(fresh.id);
      })();
      return;
    }
    const tab = { ...makeTab(title, sanitizeMapData(data), filePath), diskFingerprint };
    const only = current.length === 1 ? current[0] : null;
    const replace = !!only && !isDirty(only) && !only.filePath && only.title === 'Untitled Mind Map';
    if (replace) forgetTab(only!.id);
    const next = replace ? [tab] : [...current, tab];
    tabsRef.current = next; // several files can be opened in one tick (multi-drop)
    setTabs(next);
    setActiveId(tab.id);
  }, []);

  /**
   * Opens an encrypted `.zenmind` file in a locked tab and optionally prompts immediately
   * for its passphrase.
   */
  const openEncryptedInNewTab = useCallback(
    (
      title: string,
      envelope: EncryptedZenMindEnvelope,
      filePath?: string,
      diskFingerprint?: string,
      promptNow = true
    ) => {
      const current = tabsRef.current;
      const existing = filePath ? current.find((t) => t.filePath === filePath) : undefined;
      const makeLockedTab = (): TabInfo => ({
        ...makeTab(title, null, filePath),
        encrypted: true,
        lockedEnvelope: envelope,
        diskFingerprint,
      });
      if (existing) {
        // Same rules as plaintext reopen: never keep showing a stale copy of a file that changed
        const action = decideReopen({ ...existing, dirty: isDirty(existing) }, diskFingerprint);
        if (action === 'focus') {
          setActiveId(existing.id);
          if (existing.lockedEnvelope && promptNow) {
            setPasswordDialog({ isOpen: true, mode: 'unlock', tabId: existing.id });
          }
          return;
        }
        void (async () => {
          if (
            action === 'confirm' &&
            !(await DesktopFileService.confirm(
              `"${existing.title}" has unsaved changes, and the file has changed on disk.\n\nReload it from disk and discard your changes?`
            ))
          ) {
            setActiveId(existing.id);
            return;
          }
          const fresh = makeLockedTab();
          forgetTab(existing.id);
          const next = tabsRef.current.map((t) => (t.id === existing.id ? fresh : t));
          tabsRef.current = next;
          setTabs(next);
          setActiveId(fresh.id);
          if (promptNow) setPasswordDialog({ isOpen: true, mode: 'unlock', tabId: fresh.id });
        })();
        return;
      }
      const tab = makeLockedTab();
      const only = current.length === 1 ? current[0] : null;
      const replace = !!only && !isDirty(only) && !only.filePath && only.title === 'Untitled Mind Map';
      if (replace) forgetTab(only!.id);
      const next = replace ? [tab] : [...current, tab];
      tabsRef.current = next;
      setTabs(next);
      setActiveId(tab.id);
      if (promptNow) {
        setPasswordDialog({ isOpen: true, mode: 'unlock', tabId: tab.id });
      }
    },
    []
  );

  const handleNewFile = useCallback(() => {
    openInNewTab('Untitled Mind Map', buildBlankMapData(settingsRef.current));
  }, [openInNewTab]);

  const handleCloseTab = useCallback(
    async (id: string) => {
      const tab = tabs.find((t) => t.id === id);
      if (!tab) return;
      if (
        settingsRef.current.confirmBeforeClose &&
        isDirty(tab) &&
        !(await DesktopFileService.confirm(`"${tab.title}" has unsaved changes. Close it anyway?`))
      ) {
        return;
      }
      forgetTab(id);
      const remaining = tabs.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = makeTab('Untitled Mind Map', buildBlankMapData(settingsRef.current));
        setTabs([fresh]);
        setActiveId(fresh.id);
        return;
      }
      setTabs(remaining);
      if (id === activeId) {
        const idx = tabs.findIndex((t) => t.id === id);
        setActiveId(remaining[Math.min(idx, remaining.length - 1)].id);
      }
    },
    [tabs, activeId]
  );

  /**
   * Version history is filed under the map's file (or, untitled, its tab). When a save gives
   * the map a new file, its history goes with it: moved for an untitled map's first save,
   * copied for Save As, so the original file keeps its own.
   */
  const followSnapshotsToNewFile = useCallback(
    (tab: TabInfo, newPath: string | undefined, title: string, saveAs?: boolean) => {
      if (!newPath || newPath === tab.filePath) return;
      const from = SnapshotService.docIdFor(tab);
      if (tab.filePath && saveAs) SnapshotService.copyDocSnapshots(from, newPath, title);
      else SnapshotService.moveDocSnapshots(from, newPath, title);
    },
    []
  );

  /** A failed save, explained in plain words, with Save As when saving elsewhere would help. */
  const reportSaveError = useCallback((id: string, error: unknown) => {
    const tab = tabsRef.current.find((t) => t.id === id);
    const fileName = tab?.filePath ? fileNameOf(tab.filePath) : tab?.title;
    const { text, offerSaveAs } = explainSaveError(error, fileName);
    setToast({
      text,
      action: offerSaveAs ? { label: 'Save As…', run: () => void saveTabRef.current(id, { saveAs: true }) } : undefined,
    });
  }, []);

  // File Save / Save As (.zenmind JSON) - Native Desktop & Web. Works on any tab, not just
  // the active one, so the exit prompt can save every tab with unsaved changes.
  const saveTab = useCallback(
    async (
      id: string,
      options: {
        saveAs?: boolean;
        title?: string;
        filePath?: string;
        silent?: boolean;
        skipDefaultEncryptPrompt?: boolean;
        encryptionSessionOverride?: TabEncryptionSession | null;
      } = {}
    ) => {
      const tab = tabsRef.current.find((t) => t.id === id);
      if (!tab) return;

      // A locked tab has no engine, but its in-memory envelope already holds the latest
      // (encrypted) content, so it can be written without asking for the password
      if (tab.lockedEnvelope) {
        const result = await DesktopFileService.saveEncryptedEnvelope(
          tab.lockedEnvelope,
          options.title ?? tab.title,
          options.filePath ?? tab.filePath,
          { saveAs: options.saveAs }
        );
        if (result.success) {
          pausedAutoSaveTabsRef.current.delete(id);
          if (!options.silent) rememberRecentFile(result.filePath);
          updateTab(id, {
            lockedDirty: false,
            savedHash: undefined,
            savedTitle: options.title ?? tab.title,
            ...(options.title ? { title: options.title } : {}),
            ...(result.filePath ? { filePath: result.filePath } : {}),
            ...(result.fingerprint ? { diskFingerprint: result.fingerprint } : {}),
          });
        } else if (!result.canceled && result.error && !options.silent) {
          reportSaveError(id, result.error);
        }
        return result;
      }

      const eng = enginesRef.current[id];
      if (!eng) return;

      const encryptionSession =
        options.encryptionSessionOverride !== undefined
          ? options.encryptionSessionOverride ?? undefined
          : encryptionSessionsRef.current[id];

      // When "Encrypt new maps by default" is enabled, offer to set a password on the first manual save
      if (
        !options.silent &&
        !options.skipDefaultEncryptPrompt &&
        !encryptionSession &&
        !tab.encrypted &&
        settingsRef.current.encryptByDefault &&
        (!tab.filePath || options.saveAs || !isZenMindPath(tab.filePath))
      ) {
        setPasswordDialog({
          isOpen: true,
          mode: 'set',
          tabId: id,
          allowSkipEncrypt: true,
          pendingSaveOptions: {
            saveAs: options.saveAs,
            title: options.title,
            filePath: options.filePath,
          },
        });
        return { success: false, canceled: true };
      }

      const data = eng.getData();
      const savedTree = eng.getContentSignature();
      const titleToSave = options.title ?? tab.title;
      const result = await DesktopFileService.saveZenMindFile(
        data,
        titleToSave,
        options.filePath ?? tab.filePath,
        { saveAs: options.saveAs, encryptionSession }
      );
      if (result.success) {
        // Manual or successful save resolves any paused auto-save conflict on this tab
        pausedAutoSaveTabsRef.current.delete(id);
        if (!options.silent) rememberRecentFile(result.filePath);
        followSnapshotsToNewFile(tab, result.filePath, titleToSave, options.saveAs);
        const fileFields = {
          ...(result.filePath ? { filePath: result.filePath } : {}),
          ...(result.fingerprint ? { diskFingerprint: result.fingerprint } : {}),
        };
        // Locked while the write was in flight: the engine is gone and the lock already
        // recorded the dirty state, so only note where the file is now
        if (tabsRef.current.find((t) => t.id === id)?.lockedEnvelope) {
          updateTab(id, fileFields);
          return result;
        }
        // Saved state is what was written, not whatever the user typed while the dialog was open
        updateTab(id, {
          savedHash: undefined,
          savedJson: savedTree,
          savedTitle: titleToSave,
          ...(options.title ? { title: options.title } : {}),
          dirty: enginesRef.current[id]?.getContentSignature() !== savedTree,
          lockedDirty: false,
          encrypted: Boolean(encryptionSession),
          ...fileFields,
        });
        if (!options.silent) {
          setAutoSaveStates((prev) => {
            if (!(id in prev)) return prev;
            const { [id]: _cleared, ...rest } = prev;
            return rest;
          });
        }
      } else if (!result.canceled && result.error && !options.silent) {
        reportSaveError(id, result.error);
      }
      return result;
    },
    [updateTab, reportSaveError, rememberRecentFile, followSnapshotsToNewFile]
  );

  const autoSaveTab = useCallback(
    async (id: string) => {
      if (!DesktopFileService.isTauri() || !settingsRef.current.autoSaveEnabled) return;
      if (pausedAutoSaveTabsRef.current.has(id)) return;
      const pending = inFlightAutoSavesRef.current.get(id);
      if (pending) return pending;
      const tab = tabsRef.current.find((t) => t.id === id);
      if (!canAutoSaveTab(tab ? { ...tab, locked: !!tab.lockedEnvelope } : null) || !tab?.filePath) return;
      // Never auto-save an encrypted tab if its key is not currently unlocked in memory
      if (tab.encrypted && !encryptionSessionsRef.current[id]) return;

      const filePath = tab.filePath;
      setAutoSaveStates((prev) => ({ ...prev, [id]: 'saving' }));
      const run = async () => {
        try {
          const safety = await verifySafeToAutoSave(filePath, tab.diskFingerprint, async (path) => {
            const disk = await DesktopFileService.readMapFile(path);
            return disk.fingerprint ?? null;
          });
          if (safety !== 'ok') {
            pausedAutoSaveTabsRef.current.add(id);
            setAutoSaveStates((prev) => ({ ...prev, [id]: 'conflict' }));
            setToastMessage(
              `Auto-save paused for "${tab.title}" because the file changed on disk. Use Save (Ctrl+S) or Save As to resolve.`
            );
            return;
          }

          const result = await saveTab(id, { silent: true });
          if (result?.success) {
            setAutoSaveStates((prev) => ({ ...prev, [id]: 'saved' }));
            if (savedBadgeTimersRef.current[id]) clearTimeout(savedBadgeTimersRef.current[id]);
            savedBadgeTimersRef.current[id] = setTimeout(() => {
              setAutoSaveStates((prev) => (prev[id] === 'saved' ? { ...prev, [id]: 'idle' } : prev));
              delete savedBadgeTimersRef.current[id];
            }, 3000);
          } else {
            setAutoSaveStates((prev) => ({ ...prev, [id]: 'error' }));
          }
        } catch {
          setAutoSaveStates((prev) => ({ ...prev, [id]: 'error' }));
        } finally {
          inFlightAutoSavesRef.current.delete(id);
        }
      };
      const promise = run();
      inFlightAutoSavesRef.current.set(id, promise);
      return promise;
    },
    [saveTab]
  );

  const handleSelectTab = useCallback(
    (id: string) => {
      const prevId = activeIdRef.current;
      if (prevId !== id && settingsRef.current.autoSaveEnabled && settingsRef.current.autoSaveOnBlur) {
        void autoSaveTab(prevId);
      }
      setActiveId(id);
      setIsFormatPainterActive(false);
    },
    [autoSaveTab]
  );
  const saveActiveTab = useCallback(
    (options: { saveAs?: boolean; title?: string; filePath?: string } = {}) => saveTab(activeTab.id, options),
    [saveTab, activeTab.id]
  );
  const handleSaveFile = useCallback(() => void saveActiveTab(), [saveActiveTab]);
  const handleSaveAs = useCallback(() => void saveActiveTab({ saveAs: true }), [saveActiveTab]);

  // Rename the file on disk; the map title follows the new file name. A map with no file
  // yet (or the web build) has nothing to rename, so this falls back to Save As.
  const handleRenameFile = useCallback(async () => {
    if (!engine) return;
    if (!currentFilePath || !DesktopFileService.isTauri()) {
      await saveActiveTab({ saveAs: true });
      return;
    }
    const id = activeTab.id;
    try {
      const renamed = await DesktopFileService.renameFile(currentFilePath, docTitle);
      if (!renamed.success || !renamed.filePath) return;
      const newPath = renamed.filePath;
      const newTitle = baseNameOf(newPath);
      if (newPath !== currentFilePath) {
        setRecentFiles((prev) => withRenamedRecentFile(prev, currentFilePath, newPath));
        SnapshotService.moveDocSnapshots(currentFilePath, newPath, newTitle);
      }
      if (isZenMindPath(newPath)) {
        // Rewrite so the title stored inside the file matches its new name
        await saveActiveTab({ title: newTitle, filePath: newPath });
      } else {
        updateTab(id, { filePath: newPath, title: newTitle, savedTitle: newTitle });
      }
      if (newPath !== currentFilePath) setToastMessage(`Renamed to ${fileNameOf(newPath)}`);
    } catch (err: any) {
      setToastMessage('Could not rename the file: ' + (err?.message || err));
    }
  }, [engine, currentFilePath, docTitle, activeTab.id, saveActiveTab, updateTab]);

  /**
   * Lock an unlocked encrypted tab: re-encrypts its current state into an in-memory envelope,
   * clears the non-extractable CryptoKey, and unmounts its canvas so no plaintext remains in DOM.
   */
  const lockTab = useCallback(
    async (id: string) => {
      const tab = tabsRef.current.find((t) => t.id === id);
      const eng = enginesRef.current[id];
      const session = encryptionSessionsRef.current[id];
      if (!tab || !eng || !session || tab.lockedEnvelope) return;

      // Let a save that is already writing finish first, so it can't update the tab after the lock
      const pending = inFlightAutoSavesRef.current.get(id);
      if (pending) await pending;

      // Flush auto-save before locking if enabled on a desktop .zenmind file
      if (DesktopFileService.isTauri() && settingsRef.current.autoSaveEnabled && canAutoSaveTab(tab)) {
        await autoSaveTab(id);
      }

      const latestTab = tabsRef.current.find((t) => t.id === id);
      // Closed, already locked, or unlocked-then-relocked while waiting
      if (!latestTab || latestTab.lockedEnvelope || enginesRef.current[id] !== eng) return;
      const plaintextPayload = JSON.stringify(
        {
          version: '1.0.0',
          title: latestTab.title,
          savedAt: new Date().toISOString(),
          content: eng.getData(),
        },
        null,
        2
      );
      const freshEnvelope = await encryptWithSession(plaintextPayload, session);
      const wasDirty = isDirty(latestTab);
      // savedJson is plaintext and must go; keep only its hash so unlocking can tell whether
      // the content still differs from what was last saved
      const savedHash = latestTab.savedJson !== null ? fileFingerprint(latestTab.savedJson) : latestTab.savedHash;

      delete encryptionSessionsRef.current[id];
      delete callbacksCache.current[id];
      delete lastActiveNode.current[id];
      setEngines((prev) => {
        const { [id]: _gone, ...rest } = prev;
        return rest;
      });
      setViews((prev) => {
        const { [id]: _gone, ...rest } = prev;
        return rest;
      });
      updateTab(id, {
        initialData: null,
        savedJson: null,
        savedHash,
        dirty: false,
        lockedDirty: wasDirty,
        encrypted: true,
        lockedEnvelope: freshEnvelope,
      });
    },
    [autoSaveTab, updateTab]
  );

  const handleOpenEncryptionForActiveTab = useCallback(() => {
    const tab = tabsRef.current.find((t) => t.id === activeIdRef.current);
    if (!tab) return;
    if (tab.lockedEnvelope) {
      setPasswordDialog({ isOpen: true, mode: 'unlock', tabId: tab.id });
    } else if (tab.encrypted) {
      setSettingsInitialSection('security');
      setShowSettingsDialog(true);
    } else {
      setPasswordDialog({ isOpen: true, mode: 'set', tabId: tab.id });
    }
  }, []);

  const handlePasswordDialogSubmit = useCallback(
    async (password: string): Promise<string | null> => {
      const { mode, tabId, pendingSaveOptions } = passwordDialog;
      const tab = tabsRef.current.find((t) => t.id === tabId);
      if (!tab) {
        setPasswordDialog((prev) => ({ ...prev, isOpen: false }));
        return null;
      }

      if (mode === 'unlock') {
        if (!tab.lockedEnvelope) return 'This tab is not locked.';
        try {
          const { plaintext, session } = await decryptZenMindEnvelope(tab.lockedEnvelope, password);
          const parsed = await MindMapFormatService.parseText(plaintext, tab.filePath || `${tab.title}.zenmind`);
          if (!parsed.success || !parsed.data) {
            return parsed.error || 'Decrypted file did not contain a valid mind map.';
          }
          encryptionSessionsRef.current[tabId] = session;
          const preserveDirty = !!tab.lockedDirty;
          updateTab(tabId, {
            initialData: sanitizeMapData(parsed.data),
            title: parsed.title || tab.title,
            savedTitle: preserveDirty ? tab.savedTitle : parsed.title || tab.title,
            savedJson: null,
            // With edits from before the lock, the first render is not the saved state: compare
            // against the saved hash instead (see onFirstRender)
            savedHash: preserveDirty ? tab.savedHash ?? NEVER_SAVED_HASH : undefined,
            dirty: preserveDirty,
            lockedDirty: false,
            encrypted: true,
            lockedEnvelope: undefined,
          });
          setPasswordDialog((prev) => ({ ...prev, isOpen: false }));
          return null;
        } catch (err: any) {
          if (err instanceof FileCryptoError) return err.message;
          return err?.message || 'Could not decrypt this file.';
        }
      }

      if (mode === 'set') {
        const session = await createEncryptionSession(password, settingsRef.current.kdfStrength);
        encryptionSessionsRef.current[tabId] = session;
        updateTab(tabId, { encrypted: true });
        // Snapshots taken while the map was plaintext would leave its content readable in localStorage
        SnapshotService.clearDocSnapshots(tabId);
        const encryptingTab = tabsRef.current.find((t) => t.id === tabId);
        if (encryptingTab?.filePath) SnapshotService.clearDocSnapshots(encryptingTab.filePath);
        setPasswordDialog((prev) => ({ ...prev, isOpen: false }));
        const saved = await saveTab(tabId, {
          ...pendingSaveOptions,
          skipDefaultEncryptPrompt: true,
          encryptionSessionOverride: session,
        });
        if (saved?.success) {
          setToastMessage(`Saved encrypted map "${tab.title}"`);
        } else {
          // Keep encrypted flag active for next save even if user canceled Save As
          updateTab(tabId, { encrypted: true, dirty: true });
        }
        return null;
      }

      if (mode === 'change') {
        const session = await createEncryptionSession(password, settingsRef.current.kdfStrength);
        encryptionSessionsRef.current[tabId] = session;
        setPasswordDialog((prev) => ({ ...prev, isOpen: false }));
        if (tab.filePath && DesktopFileService.isTauri() && isZenMindPath(tab.filePath)) {
          const saved = await saveTab(tabId, {
            skipDefaultEncryptPrompt: true,
            encryptionSessionOverride: session,
          });
          if (saved?.success) {
            setToastMessage(`Password updated and re-encrypted "${tab.title}"`);
          }
        } else {
          updateTab(tabId, { dirty: true });
          setToastMessage(`Password updated for "${tab.title}". Save to write the re-encrypted file.`);
        }
        return null;
      }

      if (mode === 'remove') {
        delete encryptionSessionsRef.current[tabId];
        updateTab(tabId, { encrypted: false });
        setPasswordDialog((prev) => ({ ...prev, isOpen: false }));
        if (tab.filePath && DesktopFileService.isTauri() && isZenMindPath(tab.filePath)) {
          const saved = await saveTab(tabId, {
            skipDefaultEncryptPrompt: true,
            encryptionSessionOverride: null,
          });
          if (saved?.success) {
            setToastMessage(`Removed encryption and saved "${tab.title}" in plaintext`);
          }
        } else {
          updateTab(tabId, { dirty: true });
          setToastMessage(`Encryption removed from "${tab.title}". Save to write unencrypted .zenmind.`);
        }
        return null;
      }

      return null;
    },
    [passwordDialog, saveTab, updateTab]
  );

  const handleSkipEncryptOnSave = useCallback(() => {
    const { tabId, pendingSaveOptions } = passwordDialog;
    setPasswordDialog((prev) => ({ ...prev, isOpen: false }));
    void saveTab(tabId, {
      ...pendingSaveOptions,
      skipDefaultEncryptPrompt: true,
      encryptionSessionOverride: null,
    });
  }, [passwordDialog, saveTab]);

  /** Show a file read from disk in a tab (or focus it if open). Returns false if it couldn't be parsed. */
  const openFileResult = useCallback(
    async (result: FileOpenResult): Promise<boolean> => {
      try {
        const fileName = result.filePath ? fileNameOf(result.filePath) : 'Untitled';
        const baseName = fileName.replace(/\.[^.]+$/, '');
        // Binary formats (.xmind) go through the File parser; text formats through parseText
        const parsed = result.bytes
          ? await MindMapFormatService.parseFile(new File([result.bytes as BlobPart], fileName))
          : result.content != null
            ? await MindMapFormatService.parseText(result.content, result.filePath || '')
            : null;
        if (parsed?.success && parsed.encryptedEnvelope) {
          openEncryptedInNewTab(parsed.title || baseName, parsed.encryptedEnvelope, result.filePath, result.fingerprint, true);
        } else if (parsed?.success && parsed.data) {
          openInNewTab(parsed.title || baseName, parsed.data, result.filePath, result.fingerprint);
        } else {
          setToastMessage(parsed?.error || 'Could not parse mind map file.');
          return false;
        }
        rememberRecentFile(result.filePath);
        return true;
      } catch (err: any) {
        console.error('File parsing error:', err);
        setToastMessage('Could not open mind map file.');
        return false;
      }
    },
    [openInNewTab, openEncryptedInNewTab, rememberRecentFile, setToastMessage]
  );

  /**
   * Open a file by path (File → Recent, or a file opened from the OS). A file that can't be
   * read (moved, deleted, or no longer accessible) is dropped from Recent.
   */
  const openPathFromDisk = useCallback(
    async (path: string) => {
      let result: FileOpenResult;
      try {
        result = await DesktopFileService.readMapFile(path);
      } catch (err: any) {
        console.warn('Could not read', path, err?.message ?? err);
        setRecentFiles((prev) => withoutRecentFile(prev, path));
        setToastMessage(`Couldn't open "${fileNameOf(path)}". It may have been moved or deleted; use Open to find it.`);
        return;
      }
      await openFileResult(result);
    },
    [openFileResult, setToastMessage]
  );

  const handleOpenFile = useCallback(async () => {
    if (DesktopFileService.isTauri()) {
      const result = await DesktopFileService.openZenMindFile();
      if (!result.success) {
        if (!result.canceled && result.error) {
          setToastMessage('Could not open file: ' + (result.error.message || result.error));
        }
        return;
      }
      await openFileResult(result);
      return;
    }
    // Web fallback
    fileInputRef.current?.click();
  }, [openFileResult, setToastMessage]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const res = await MindMapFormatService.parseFile(file);
      if (res.success && res.encryptedEnvelope) {
        openEncryptedInNewTab(res.title || file.name.replace(/\.[^.]+$/, ''), res.encryptedEnvelope, undefined, undefined, true);
      } else if (res.success && res.data) {
        openInNewTab(res.title || file.name.replace(/\.[^.]+$/, ''), res.data);
      } else {
        setToastMessage(res.error || 'Could not parse mind map file.');
      }
    } catch (err: any) {
      console.error('File parsing error:', err);
      setToastMessage('Could not open mind map file: ' + err.message);
    } finally {
      e.target.value = '';
    }
  };

  // Drag and Drop Mind Map file onto Canvas
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files')) {
      setIsDraggingFile(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDraggingFile(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    for (const file of files) {
      try {
        const res = await MindMapFormatService.parseFile(file);
        if (res.success && res.encryptedEnvelope) {
          openEncryptedInNewTab(res.title || file.name.replace(/\.[^.]+$/, ''), res.encryptedEnvelope, undefined, undefined, true);
        } else if (res.success && res.data) {
          openInNewTab(res.title || file.name.replace(/\.[^.]+$/, ''), res.data);
        } else {
          setToastMessage(res.error || 'Could not parse dropped file.');
        }
      } catch (err: any) {
        console.error('Drag drop error:', err);
        setToastMessage('Failed to import dropped file: ' + err.message);
      }
    }
  };

  // Folder Import (Folder to MindMap)
  const handleImportFolder = useCallback(async () => {
    const res = await FolderImportService.importFolder();
    if (res.success && res.data) {
      openInNewTab(res.folderName ? `${res.folderName} Map` : 'Folder Map', res.data);
      if (res.warning) setToastMessage(res.warning);
    } else if (res.error) {
      setToastMessage(`Could not import the folder: ${res.error}`);
    }
  }, [openInNewTab]);

  // Open Notes Tab in Inspector
  const handleOpenNotes = useCallback(() => {
    setInspectorTab('notes');
    setInspectorTabRequest((n) => n + 1);
    setShowInspector(true);
  }, []);

  // Open Tasks Tab in Inspector
  const handleOpenTasks = useCallback(() => {
    setInspectorTab('task');
    setInspectorTabRequest((n) => n + 1);
    setShowInspector(true);
  }, []);

  // Apply the tag view options to every open map (tabs share the preference)
  useEffect(() => {
    Object.values(engines).forEach((eng) => eng.setTagVisibility(tagVisibility));
  }, [engines, tagVisibility]);

  // Apply canvas scroll/zoom interaction preferences live to every open map
  useEffect(() => {
    Object.values(engines).forEach((eng) =>
      eng.setCanvasInteraction({
        mousewheelAction: settings.mousewheelAction,
        zoomStep: settings.zoomStep,
        reverseScrollZoom: settings.reverseScrollZoom,
      })
    );
  }, [engines, settings.mousewheelAction, settings.zoomStep, settings.reverseScrollZoom]);

  const handleTagVisibilityChange = useCallback(
    (next: TagVisibility) => {
      patchSettings({ tagVisibility: next });
    },
    [patchSettings]
  );

  const handleToggleVimMode = useCallback(
    (enabled: boolean) => {
      patchSettings({ vimMode: enabled });
      setToastMessage(enabled ? 'Vim Navigation Mode enabled (h/j/k/l, o/O, i, x, u, f)' : 'Vim Navigation Mode disabled');
    },
    [patchSettings]
  );

  // Remember the last active workspace view for startupView: 'remember'
  useEffect(() => {
    saveLastViewMode(viewMode);
  }, [viewMode]);

  const handleRestoreSnapshot = useCallback(
    (data: any, label: string) => {
      if (!engine) return;
      engine.setData(data);
      recomputeDirty(activeTab.id);
      setToastMessage(`Restored snapshot: "${label}"`);
    },
    [engine, activeTab.id]
  );

  // Launch: reopen the previous session's saved files from disk (never from a cached copy),
  // and check tabs restored with unsaved edits against their file. If the file changed
  // elsewhere since those edits began, or is gone, open the file as-is and keep the edits
  // as a separate "<title> - recovered" tab with no file behind it, so nothing is lost
  // and saving can't silently overwrite the newer file.
  useEffect(() => {
    const toLoad = initialSession.tabs.filter((t) => t.loading && t.filePath);
    const toCheck = DesktopFileService.isTauri()
      ? initialSession.tabs.filter((t) => !t.loading && t.filePath && isDirty(t))
      : [];
    if (toLoad.length === 0 && toCheck.length === 0) {
      setLaunchSettled(true);
      return;
    }
    let cancelled = false;

    const readFromDisk = async (path: string, fallbackTitle: string) => {
      const fileName = path.split(/[\\/]/).pop() || fallbackTitle;
      try {
        const file = await DesktopFileService.readMapFile(path);
        const parsed = file.bytes
          ? await MindMapFormatService.parseFile(new File([file.bytes as BlobPart], fileName))
          : await MindMapFormatService.parseText(file.content ?? '', path);
        if (parsed.success && parsed.encryptedEnvelope) {
          return {
            encryptedEnvelope: parsed.encryptedEnvelope,
            title: parsed.title || fileName.replace(/\.[^.]+$/, ''),
            fingerprint: file.fingerprint ?? null,
          };
        }
        if (parsed.success && parsed.data) {
          return {
            data: parsed.data,
            title: parsed.title || fileName.replace(/\.[^.]+$/, ''),
            fingerprint: file.fingerprint ?? null,
          };
        }
      } catch (err) {
        console.warn('Could not read', path, (err as any)?.message ?? err);
      }
      return null;
    };

    (async () => {
      const [loaded, checked] = await Promise.all([
        Promise.all(toLoad.map(async (t) => ({ tab: t, disk: await readFromDisk(t.filePath!, t.title) }))),
        Promise.all(toCheck.map(async (t) => ({ tab: t, disk: await readFromDisk(t.filePath!, t.title) }))),
      ]);
      if (cancelled) return;

      const missing: string[] = [];
      const recovered: string[] = [];
      const replacements = new Map<string, TabInfo[]>();

      for (const { tab, disk } of loaded) {
        if (!disk) {
          missing.push(tab.title);
          replacements.set(tab.id, []); // moved, deleted, or unreadable: drop the tab
          continue;
        }
        if (disk.encryptedEnvelope) {
          replacements.set(tab.id, [
            {
              ...tab,
              initialData: null,
              title: disk.title,
              savedTitle: disk.title,
              savedJson: null,
              dirty: false,
              loading: false,
              encrypted: true,
              lockedEnvelope: disk.encryptedEnvelope,
              diskFingerprint: disk.fingerprint ?? undefined,
            },
          ]);
          continue;
        }
        replacements.set(tab.id, [
          {
            ...tab,
            initialData: sanitizeMapData(disk.data),
            title: disk.title,
            savedTitle: disk.title,
            savedJson: null,
            dirty: false,
            loading: false,
            diskFingerprint: disk.fingerprint ?? undefined,
          },
        ]);
      }

      for (const { tab, disk } of checked) {
        const outcome = detectConflict(tab.diskFingerprint, disk?.fingerprint ?? null);
        if (outcome === 'unchanged') continue;
        // Keep the edits, detached from the file; savedTitle stays the original title so the
        // tab reads as unsaved until the user saves it somewhere
        const asRecovered: TabInfo = {
          ...tab,
          title: recoveredTitle(tab.title),
          filePath: undefined,
          diskFingerprint: undefined,
        };
        recovered.push(tab.title);
        if (outcome === 'missing' || !disk) {
          replacements.set(tab.id, [asRecovered]);
          continue;
        }
        const fromDisk: TabInfo = disk.encryptedEnvelope
          ? {
              ...makeTab(disk.title, null, tab.filePath),
              encrypted: true,
              lockedEnvelope: disk.encryptedEnvelope,
              diskFingerprint: disk.fingerprint ?? undefined,
            }
          : {
              ...makeTab(disk.title, sanitizeMapData(disk.data), tab.filePath),
              diskFingerprint: disk.fingerprint ?? undefined,
            };
        replacements.set(tab.id, [fromDisk, asRecovered]);
      }

      setTabs((prev) => {
        const next = prev.flatMap((t) => replacements.get(t.id) ?? [t]);
        return next.length > 0 ? next : [makeTab('Untitled Mind Map', buildBlankMapData(settingsRef.current))];
      });

      const notices: string[] = [];
      if (recovered.length > 0) {
        notices.push(
          recovered.length === 1
            ? `"${recovered[0]}" changed on disk (or is missing) since your unsaved edits. Your edits are open as "${recoveredTitle(recovered[0])}".`
            : `${recovered.length} files changed on disk (or are missing) since your unsaved edits. Your edits are open as "- recovered" tabs.`
        );
      }
      if (missing.length > 0) {
        notices.push(
          missing.length === 1
            ? `Couldn't reopen "${missing[0]}". It may have been moved or deleted; use Open to load it again.`
            : `Couldn't reopen ${missing.length} files (${missing.join(', ')}). They may have been moved or deleted; use Open to load them again.`
        );
      }
      if (notices.length > 0) setToastMessage(notices.join(' '));
      setLaunchSettled(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Desktop: load version history from disk (moving it out of browser storage the first time)
  useEffect(() => {
    void SnapshotService.init();
  }, []);

  // Desktop: files the OS asks us to open (double-click, "Open with", a second launch). Waits
  // until the previous session's tabs are restored, so the two don't race over the tab list.
  useEffect(() => {
    if (!DesktopFileService.isTauri() || !launchSettled) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    let draining = Promise.resolve();
    const drain = () => {
      draining = draining.then(async () => {
        const paths = await DesktopFileService.takePendingOpenFiles().catch(() => [] as string[]);
        for (const path of paths) {
          if (disposed) return;
          await openPathFromDisk(path);
        }
      });
    };
    DesktopFileService.onOpenFilesRequested(drain)
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch((err) => console.warn('Could not listen for files to open', err));
    drain();
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [launchSettled, openPathFromDisk]);

  // Keep a valid active tab if the active one was dropped (e.g. its file couldn't be reopened)
  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeId)) setActiveId(tabs[0].id);
  }, [tabs, activeId]);

  // Auto-dismiss toast notifications (longer when there's a button to press)
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.action ? 12000 : 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    saveRecentFiles(recentFiles);
  }, [recentFiles]);

  // Window title: the active map's file name, with a dot while it has unsaved changes
  const activeTabDirty = isDirty(activeTab);
  useEffect(() => {
    const name = activeTab.filePath ? fileNameOf(activeTab.filePath) : activeTab.title || 'Untitled Mind Map';
    const title = `${activeTabDirty ? '● ' : ''}${name} — ZenMind`;
    document.title = title;
    if (DesktopFileService.isTauri()) {
      getCurrentWindow()
        .setTitle(title)
        .catch((err) => console.warn('Could not set the window title', err));
    }
  }, [activeTab.filePath, activeTab.title, activeTabDirty]);

  // Persist open tabs & session state to localStorage for crash/refresh recovery
  // Set by Settings → Clear session cache: stop caching for the rest of this run
  const sessionWritesPausedRef = useRef(false);
  const writeSession = useCallback((sessionTabs: TabInfo[], sessionActiveId: string) => {
    if (sessionWritesPausedRef.current) return;
    try {
      // Map content is cached only for tabs with unsaved changes; saved files are
      // remembered by path and reopened from disk next launch (see lib/session.ts)
      const persisted = sessionTabs
        .map((t) => ({
          active: t.id === sessionActiveId,
          entry: toPersistedTab(t, () => enginesRef.current[t.id]?.getData() ?? t.initialData),
        }))
        .filter((p) => p.entry !== null);
      const payload = {
        activeIndex: Math.max(0, persisted.findIndex((p) => p.active)),
        tabs: persisted.map((p) => p.entry),
      };
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => writeSession(tabs, activeId), 400);
    return () => clearTimeout(timer);
  }, [tabs, activeId, views, writeSession]);

  // Desktop: closing the window with unsaved changes asks Save / Don't Save / Cancel.
  // (The beforeunload handler below only covers the web build; Tauri ignores it.)
  const saveTabRef = useRef(saveTab);
  saveTabRef.current = saveTab;
  useEffect(() => {
    if (!DesktopFileService.isTauri()) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    getCurrentWindow()
      .onCloseRequested(async (event) => {
        // With the prompt turned off, unsaved plaintext edits are still cached for the next
        // launch, but encrypted maps never are, so those always ask rather than vanish
        const dirtyTabs = tabsRef.current.filter(
          (t) => isDirty(t) && (settingsRef.current.confirmBeforeClose || t.encrypted)
        );
        if (dirtyTabs.length === 0) return;
        const names = dirtyTabs.map((t) => `"${t.title}"`).join(', ');
        const encryptedNote = dirtyTabs.some((t) => t.encrypted)
          ? '\n\nUnsaved changes to password-protected maps cannot be recovered after closing.'
          : '';
        const choice = await DesktopFileService.askSaveBeforeExit(
          (dirtyTabs.length === 1
            ? `${names} has unsaved changes. Save before closing?`
            : `${dirtyTabs.length} maps have unsaved changes (${names}). Save them before closing?`) + encryptedNote
        );
        if (choice === 'cancel') {
          event.preventDefault();
          return;
        }
        if (choice === 'save') {
          for (const tab of dirtyTabs) {
            setActiveId(tab.id); // show which map a Save As dialog is for
            const result = await saveTabRef.current(tab.id);
            if (!result?.success) {
              event.preventDefault(); // canceled or failed: stay open so nothing is lost
              return;
            }
          }
          return;
        }
        // Don't Save: forget the cached edits so they aren't restored next launch. File-backed
        // tabs are still remembered by path; unsaved untitled maps are dropped.
        const discarded = tabsRef.current.map((t) =>
          isDirty(t) ? { ...t, dirty: false, title: t.savedTitle } : t
        );
        writeSession(discarded, activeIdRef.current);
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch((err) => console.warn('Could not watch for window close', err));
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [writeSession]);

  // Desktop auto-save (debounced after edits settle on saved .zenmind files)
  useEffect(() => {
    if (!DesktopFileService.isTauri() || !settings.autoSaveEnabled) return;
    if (!canAutoSaveTab({ ...activeTab, locked: !!activeTab.lockedEnvelope })) return;
    const timer = setTimeout(() => {
      void autoSaveTab(activeTab.id);
    }, settings.autoSaveDelayMs);
    return () => clearTimeout(timer);
  }, [
    settings.autoSaveEnabled,
    settings.autoSaveDelayMs,
    activeTab.id,
    activeTab.dirty,
    activeTab.title,
    activeTab.filePath,
    activeTab.lockedEnvelope,
    mindMapData,
    autoSaveTab,
  ]);

  // Desktop auto-save flush when window loses focus
  useEffect(() => {
    if (!DesktopFileService.isTauri() || !settings.autoSaveEnabled || !settings.autoSaveOnBlur) return;
    const onBlur = () => {
      tabsRef.current.forEach((tab) => {
        if (canAutoSaveTab({ ...tab, locked: !!tab.lockedEnvelope })) void autoSaveTab(tab.id);
      });
    };
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, [settings.autoSaveEnabled, settings.autoSaveOnBlur, autoSaveTab]);

  // Idle auto-lock for unlocked encrypted tabs
  useEffect(() => {
    if (settings.autoLockMinutes <= 0) return;
    const bump = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', bump, { passive: true });
    window.addEventListener('keydown', bump, { passive: true });

    const interval = setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current;
      if (idleMs < settings.autoLockMinutes * 60_000) return;
      const unlockedEncrypted = tabsRef.current.filter(
        (t) => t.encrypted && !t.lockedEnvelope && !!encryptionSessionsRef.current[t.id]
      );
      if (unlockedEncrypted.length === 0) return;
      unlockedEncrypted.forEach((t) => void lockTab(t.id));
      setToastMessage('Locked encrypted maps after inactivity');
    }, 30_000);

    return () => {
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('keydown', bump);
      clearInterval(interval);
    };
  }, [settings.autoLockMinutes, lockTab]);

  // Periodic automatic version history snapshot (never records encrypted tabs in plaintext localStorage)
  useEffect(() => {
    if (!settings.autoSnapshotEnabled || activeTab.encrypted || activeTab.lockedEnvelope) return;
    const timer = setTimeout(() => {
      const eng = enginesRef.current[activeTab.id];
      if (!eng) return;
      const data = eng.getData();
      if (!data) return;
      SnapshotService.createSnapshot({
        docId: SnapshotService.docIdFor(activeTab),
        docTitle: activeTab.title,
        isAuto: true,
        maxPerDoc: settingsRef.current.maxSnapshotsPerDoc,
        data,
      });
    }, settings.autoSnapshotIntervalMs);
    return () => clearTimeout(timer);
  }, [
    settings.autoSnapshotEnabled,
    settings.autoSnapshotIntervalMs,
    activeTab.id,
    activeTab.filePath,
    activeTab.title,
    activeTab.encrypted,
    activeTab.lockedEnvelope,
    mindMapData,
  ]);

  // Warn before closing/reloading browser tab if any document has unsaved edits
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const mustWarn = tabsRef.current.some(
        (t) => isDirty(t) && (settingsRef.current.confirmBeforeClose || t.encrypted)
      );
      if (mustWarn) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // Keyboard shortcut listener (global hotkeys + Vim navigation mode)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowSearch(true);
        return;
      }

      // Don't intercept when user is actively editing text in an input, textarea, or canvas node
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        engine?.isEditingText()
      ) {
        return;
      }

      // Settings: not while typing, and never on top of the password prompt
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        if (!passwordDialog.isOpen) setShowSettingsDialog((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (e.shiftKey) handleSaveAs();
        else handleSaveFile();
        return;
      }
      if (DesktopFileService.newMapShortcut().matches(e)) {
        e.preventDefault();
        handleNewFile();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenFile();
        return;
      }

      // Single-key shortcuts only when no modifier key is held and no modal dialog is open
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const anyModalOpen =
        showTemplatesDialog ||
        showHistoryDialog ||
        showShortcutsDialog ||
        showSettingsDialog ||
        showAboutDialog ||
        showExportDialog ||
        showImageDialog ||
        showFormulaDialog ||
        showHyperlinkDialog ||
        passwordDialog.isOpen ||
        aiDialogState.isOpen;

      if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsDialog((v) => !v);
        return;
      }

      if (anyModalOpen || !vimMode || !engine) return;

      switch (e.key) {
        case 'h':
          e.preventDefault();
          engine.navigateByDirection('Left');
          break;
        case 'j':
          e.preventDefault();
          engine.navigateByDirection('Down');
          break;
        case 'k':
          e.preventDefault();
          engine.navigateByDirection('Up');
          break;
        case 'l':
          e.preventDefault();
          engine.navigateByDirection('Right');
          break;
        case 'o':
          e.preventDefault();
          engine.insertChildNode();
          break;
        case 'O':
          e.preventDefault();
          engine.insertSiblingNode();
          break;
        case 'i':
        case 'e':
          e.preventDefault();
          engine.editActiveNode();
          break;
        case 'x':
          e.preventDefault();
          engine.deleteNode();
          break;
        case 'u':
          e.preventDefault();
          engine.undo();
          break;
        case 'f':
          e.preventDefault();
          engine.fitView();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleSaveFile,
    handleSaveAs,
    handleOpenFile,
    handleNewFile,
    engine,
    vimMode,
    showTemplatesDialog,
    showHistoryDialog,
    showShortcutsDialog,
    showSettingsDialog,
    showAboutDialog,
    showExportDialog,
    showImageDialog,
    showFormulaDialog,
    showHyperlinkDialog,
    passwordDialog.isOpen,
    aiDialogState.isOpen,
  ]);

  return (
    <div className="w-full h-screen flex flex-col font-sans text-slate-900 overflow-hidden bg-slate-50 select-none">
      {/* Hidden file input for open action */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".zenmind,.json,.xmind,.md,.markdown,.opml,.mm"
        className="hidden"
        onChange={handleFileSelected}
      />

      {/* Top Ribbon Navigation & Controls */}
      <Ribbon
        engine={engine}
        activeNode={activeNode}
        canUndo={canUndo}
        canRedo={canRedo}
        docTitle={docTitle}
        onDocTitleChange={setDocTitle}
        showOutline={showOutline}
        onToggleOutline={() => setShowOutline(!showOutline)}
        showInspector={showInspector}
        onToggleInspector={() => setShowInspector(!showInspector)}
        onOpenAIDialog={(mode) => setAiDialogState({ isOpen: true, mode })}
        onOpenExportDialog={() => setShowExportDialog(true)}
        onNewFile={handleNewFile}
        onSaveFile={handleSaveFile}
        onSaveAs={handleSaveAs}
        onRenameFile={handleRenameFile}
        canRenameFile={!!currentFilePath && DesktopFileService.isTauri()}
        onOpenFile={handleOpenFile}
        recentFiles={DesktopFileService.isTauri() ? recentFiles : undefined}
        onOpenRecent={(path) => void openPathFromDisk(path)}
        onClearRecent={() => setRecentFiles([])}
        isFormatPainterActive={isFormatPainterActive}
        showMiniMap={showMiniMap}
        onToggleMiniMap={() => setShowMiniMap(!showMiniMap)}
        tagVisibility={tagVisibility}
        onTagVisibilityChange={handleTagVisibilityChange}
        onOpenNotes={handleOpenNotes}
        onOpenTasks={handleOpenTasks}
        onOpenStructure={() => {
          setInspectorTab('structure');
          setInspectorTabRequest((n) => n + 1);
          setShowInspector(true);
        }}
        onImportFolder={handleImportFolder}
        onOpenImageDialog={() => setShowImageDialog(true)}
        onOpenFormulaDialog={() => setShowFormulaDialog(true)}
        onOpenHyperlinkDialog={() => setShowHyperlinkDialog(true)}
        onOpenSearch={() => setShowSearch((v) => !v)}
        onOpenTemplates={() => setShowTemplatesDialog(true)}
        onOpenHistory={() => setShowHistoryDialog(true)}
        onOpenShortcuts={() => setShowShortcutsDialog(true)}
        onOpenSettings={() => {
          setSettingsInitialSection('saving');
          setShowSettingsDialog(true);
        }}
        onOpenEncryption={handleOpenEncryptionForActiveTab}
        isEncrypted={!!activeTab.encrypted}
        onOpenAbout={() => setShowAboutDialog(true)}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        plannerCounts={plannerCounts}
        onExported={(filePath) => setToastMessage(`Exported to ${filePath}`)}
      />

      <TabBar
        tabs={tabs.map((t) => ({
          id: t.id,
          title: t.title,
          dirty: isDirty(t),
          encrypted: !!t.encrypted,
          locked: !!t.lockedEnvelope,
          filePath: t.filePath,
        }))}
        activeId={activeTab.id}
        onSelect={handleSelectTab}
        onClose={handleCloseTab}
        onNew={handleNewFile}
      />

      {/* Main Workspace Area (Outline, Canvas, Inspector) */}
      <div className="flex-1 flex relative overflow-hidden">
        {/* Left Outline Panel */}
        {showOutline && (
          <OutlinePanel
            engine={engine}
            activeNode={activeNode}
            data={mindMapData}
            onClose={() => setShowOutline(false)}
          />
        )}

        {/* Central Canvas Workspace with Drag & Drop */}
        <main
          className="flex-1 relative h-full w-full"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {/* In-Canvas Find & Replace Bar (Ctrl+F) */}
          {viewMode === 'mindmap' && (
            <SearchBar
              isOpen={showSearch}
              engine={engine}
              onClose={() => setShowSearch(false)}
            />
          )}

          {/* Drag & Drop Visual Target Overlay */}
          {isDraggingFile && (
            <div className="absolute inset-0 z-50 bg-indigo-600/10 backdrop-blur-xs border-3 border-dashed border-indigo-500 rounded-2xl m-4 flex flex-col items-center justify-center pointer-events-none animate-in fade-in zoom-in-95 duration-150">
              <div className="p-6 bg-white/95 shadow-2xl rounded-2xl flex flex-col items-center gap-2 border border-indigo-100 max-w-sm text-center">
                <div className="w-14 h-14 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-200">
                  <FolderArchive size={28} />
                </div>
                <p className="text-base font-bold text-slate-800">Drop Mind Map to Open</p>
                <p className="text-xs text-slate-500">
                  Accepts .zenmind, .xmind, .md, .opml, .mm, .json files
                </p>
              </div>
            </div>
          )}

          {/* Right-Click Context Menu for Nodes and Canvas */}
          {viewMode === 'mindmap' && (
            <CanvasContextMenu
              menu={contextMenu}
              engine={engine}
              onClose={() => setContextMenu(null)}
              onOpenNotes={handleOpenNotes}
              onOpenImageDialog={() => setShowImageDialog(true)}
              onOpenHyperlinkDialog={() => setShowHyperlinkDialog(true)}
            />
          )}

          {/* Context Floating Bubble Menu over selected topic */}
          {viewMode === 'mindmap' && (
            <FloatingBubbleMenu
              engine={engine}
              activeNode={activeNode}
              isFormatPainterActive={isFormatPainterActive}
              onOpenNotes={handleOpenNotes}
              onOpenImage={() => setShowImageDialog(true)}
              onOpenFormula={() => setShowFormulaDialog(true)}
              onOpenHyperlink={() => setShowHyperlinkDialog(true)}
            />
          )}

          {tabs.map((tab) => (
            <div
              key={tab.id}
              className={
                tab.id === activeId && (viewMode === 'mindmap' || !!tab.lockedEnvelope)
                  ? 'absolute inset-0'
                  : 'absolute inset-0 invisible pointer-events-none'
              }
            >
              {tab.loading ? (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                  Opening {tab.title}…
                </div>
              ) : tab.lockedEnvelope ? (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-50/95 p-6">
                  <div className="max-w-sm w-full rounded-2xl bg-white border border-slate-200 shadow-lg p-6 text-center space-y-4">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
                      <Lock size={22} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 truncate">{tab.title}</h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        This mind map is encrypted with AES-256-GCM. Enter its password to unlock and edit.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPasswordDialog({ isOpen: true, mode: 'unlock', tabId: tab.id })}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer shadow-xs"
                    >
                      <Lock size={13} />
                      <span>Unlock Mind Map</span>
                    </button>
                  </div>
                </div>
              ) : (
                <ErrorBoundary fallbackTitle="Mind Map Canvas encountered an error">
                  <MindMapCanvas
                    {...getCallbacks(tab.id)}
                    onFormatPainterChange={tab.id === activeId ? setIsFormatPainterActive : undefined}
                    isFormatPainterActive={isFormatPainterActive && tab.id === activeId}
                    initialData={tab.initialData}
                    isActive={tab.id === activeId && viewMode === 'mindmap'}
                  />
                </ErrorBoundary>
              )}
            </div>
          ))}

          {/* Kanban Board View */}
          {viewMode === 'kanban' && !activeTab.lockedEnvelope && (
            <div className="absolute inset-0 z-10">
              <KanbanView
                engine={engine}
                data={mindMapData}
                activeNode={activeNode}
                onLocateNode={(uid) => {
                  setViewMode('mindmap');
                  setTimeout(() => engine?.selectNodeByUid(uid, true), 50);
                }}
                onOpenTaskInspector={(uid) => {
                  engine?.selectNodeByUid(uid, false);
                  setInspectorTab('task');
                  setInspectorTabRequest((n) => n + 1);
                  setShowInspector(true);
                }}
              />
            </div>
          )}

          {/* Stephen Covey Four Quadrant Matrix View */}
          {viewMode === 'matrix' && !activeTab.lockedEnvelope && (
            <div className="absolute inset-0 z-10">
              <CoveyMatrixView
                engine={engine}
                data={mindMapData}
                activeNode={activeNode}
                onLocateNode={(uid) => {
                  setViewMode('mindmap');
                  setTimeout(() => engine?.selectNodeByUid(uid, true), 50);
                }}
                onOpenTaskInspector={(uid) => {
                  engine?.selectNodeByUid(uid, false);
                  setInspectorTab('task');
                  setInspectorTabRequest((n) => n + 1);
                  setShowInspector(true);
                }}
              />
            </div>
          )}

          {/* Daily Planner View */}
          {viewMode === 'planner' && !activeTab.lockedEnvelope && (
            <div className="absolute inset-0 z-10">
              <DailyPlannerView
                engine={engine}
                data={mindMapData}
                activeNode={activeNode}
                onLocateNode={(uid) => {
                  setViewMode('mindmap');
                  setTimeout(() => engine?.selectNodeByUid(uid, true), 50);
                }}
                onOpenTaskInspector={(uid) => {
                  engine?.selectNodeByUid(uid, false);
                  setInspectorTab('task');
                  setInspectorTabRequest((n) => n + 1);
                  setShowInspector(true);
                }}
              />
            </div>
          )}

          {/* Navigator Mini-Map Overlay */}
          {viewMode === 'mindmap' && (
            <MiniMapOverlay
              engine={engine}
              isOpen={showMiniMap}
              onClose={() => setShowMiniMap(false)}
            />
          )}
        </main>

        {/* Right Format Inspector Sidebar */}
        {showInspector ? (
          <FormatInspector
            engine={engine}
            activeNode={activeNode}
            initialTab={inspectorTab}
            tabRequest={inspectorTabRequest}
            onClose={() => setShowInspector(false)}
            onOpenImageDialog={() => setShowImageDialog(true)}
            onOpenFormulaDialog={() => setShowFormulaDialog(true)}
          />
        ) : (
          /* Sleek Right Docked Tab to Reopen Inspector */
          <button aria-label="Open Format Inspector (Sidebar)"
            onClick={() => setShowInspector(true)}
            title="Open Format Inspector (Sidebar)"
            className="absolute right-0 top-1/2 -translate-y-1/2 z-30 bg-white/95 hover:bg-white border-l border-y border-slate-200/90 shadow-md hover:shadow-xl rounded-l-xl px-2 py-3.5 flex flex-col items-center gap-1.5 text-slate-600 hover:text-indigo-600 transition-all cursor-pointer group"
          >
            <SlidersHorizontal size={14} className="text-indigo-600 group-hover:scale-110 transition-transform" />
            <span className="text-[10px] font-bold tracking-wider [writing-mode:vertical-lr] rotate-180 uppercase text-slate-500 group-hover:text-indigo-600">
              Format
            </span>
          </button>
        )}
      </div>

      <UpdateBanner hasUnsavedChanges={() => tabs.some(isDirty)} />

      {/* Non-blocking Toast Notification */}
      {toastMessage && (
        <div
          role="alert"
          className="fixed bottom-12 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-xl border border-slate-700 max-w-md animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <AlertCircle size={15} className="text-amber-400 shrink-0" />
          <span className="flex-1">{toastMessage}</span>
          {toast?.action && (
            <button
              onClick={() => {
                const run = toast.action!.run;
                setToast(null);
                run();
              }}
              className="shrink-0 px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer"
            >
              {toast.action.label}
            </button>
          )}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Bottom Status Bar (Desktop) */}
      <div className="hidden md:block">
        <StatusBar
          engine={engine}
          scale={scale}
          nodeCount={totalNodes}
          isFormatPainterActive={isFormatPainterActive}
          showMiniMap={showMiniMap}
          onToggleMiniMap={() => setShowMiniMap(!showMiniMap)}
          showInspector={showInspector}
          onToggleInspector={() => setShowInspector(!showInspector)}
          onOpenAIDialog={() => setAiDialogState({ isOpen: true, mode: 'generate' })}
          vimMode={vimMode}
          isEncrypted={!!activeTab.encrypted}
          isLocked={!!activeTab.lockedEnvelope}
          onOpenEncryption={handleOpenEncryptionForActiveTab}
          autoSaveStatus={
            !DesktopFileService.isTauri() || !settings.autoSaveEnabled || !!activeTab.lockedEnvelope
              ? 'off'
              : autoSaveStates[activeTab.id] ??
                (activeTab.filePath && isZenMindPath(activeTab.filePath) ? 'idle' : 'off')
          }
          onOpenSettings={() => {
            setSettingsInitialSection('saving');
            setShowSettingsDialog(true);
          }}
          onOpenShortcuts={() => setShowShortcutsDialog(true)}
          onOpenAbout={() => setShowAboutDialog(true)}
        />
      </div>

      {/* Mobile Bottom Navigation Bar (< 768px) */}
      <MobileBottomBar
        engine={engine}
        activeNode={activeNode}
        canUndo={canUndo}
        canRedo={canRedo}
        onToggleOutline={() => setShowOutline(!showOutline)}
        onToggleInspector={() => setShowInspector(!showInspector)}
        onOpenAIDialog={() => setAiDialogState({ isOpen: true, mode: 'generate' })}
      />

      {/* Modals & Dialogs */}
      <AIDialog
        isOpen={aiDialogState.isOpen}
        mode={aiDialogState.mode}
        engine={engine}
        activeNode={activeNode}
        onClose={() => setAiDialogState({ isOpen: false, mode: 'generate' })}
      />

      <ExportDialog
        isOpen={showExportDialog}
        engine={engine}
        docTitle={docTitle}
        onClose={() => setShowExportDialog(false)}
        onExported={(filePath) => setToastMessage(`Exported to ${filePath}`)}
      />

      <ImageDialog
        isOpen={showImageDialog}
        engine={engine}
        activeNode={activeNode}
        onClose={() => setShowImageDialog(false)}
      />

      <FormulaDialog
        isOpen={showFormulaDialog}
        engine={engine}
        activeNode={activeNode}
        onClose={() => setShowFormulaDialog(false)}
      />

      <HyperlinkDialog
        isOpen={showHyperlinkDialog}
        engine={engine}
        activeNode={activeNode}
        onClose={() => setShowHyperlinkDialog(false)}
      />

      <TemplateGalleryDialog
        isOpen={showTemplatesDialog}
        engine={engine}
        currentDocTitle={docTitle}
        onSelectTemplate={(title, data) => openInNewTab(title, data)}
        onClose={() => setShowTemplatesDialog(false)}
      />

      <HistorySnapshotsDialog
        isOpen={showHistoryDialog}
        docId={SnapshotService.docIdFor(activeTab)}
        docTitle={docTitle}
        engine={engine}
        snapshotsDisabled={!!activeTab.encrypted}
        maxPerDoc={settings.maxSnapshotsPerDoc}
        onRestoreToActive={handleRestoreSnapshot}
        onOpenInNewTab={(title, data) => openInNewTab(title, data)}
        onClose={() => setShowHistoryDialog(false)}
      />

      <ShortcutsDialog
        isOpen={showShortcutsDialog}
        vimMode={vimMode}
        onToggleVimMode={handleToggleVimMode}
        onClose={() => setShowShortcutsDialog(false)}
      />

      <SettingsDialog
        isOpen={showSettingsDialog}
        initialSection={settingsInitialSection}
        settings={settings}
        onUpdateSettings={patchSettings}
        onClearSessionCache={() => {
          sessionWritesPausedRef.current = true;
          try {
            localStorage.removeItem(SESSION_STORAGE_KEY);
          } catch {
            // ignore storage errors
          }
        }}
        onOpenShortcuts={() => setShowShortcutsDialog(true)}
        onOpenAIDialog={() => setAiDialogState({ isOpen: true, mode: 'generate' })}
        activeTabEncrypted={!!activeTab.encrypted}
        activeTabLocked={!!activeTab.lockedEnvelope}
        onEncryptActiveTab={() => setPasswordDialog({ isOpen: true, mode: 'set', tabId: activeTab.id })}
        onChangePasswordActiveTab={() => setPasswordDialog({ isOpen: true, mode: 'change', tabId: activeTab.id })}
        onRemovePasswordActiveTab={() => setPasswordDialog({ isOpen: true, mode: 'remove', tabId: activeTab.id })}
        onLockActiveTab={() => void lockTab(activeTab.id)}
        onClose={() => setShowSettingsDialog(false)}
        onNotify={(msg) => setToastMessage(msg)}
      />

      <PasswordDialog
        isOpen={passwordDialog.isOpen}
        mode={passwordDialog.mode}
        docTitle={tabs.find((t) => t.id === passwordDialog.tabId)?.title || docTitle}
        allowSkipEncrypt={passwordDialog.allowSkipEncrypt}
        onSubmit={handlePasswordDialogSubmit}
        onSkipEncrypt={handleSkipEncryptOnSave}
        onClose={() => setPasswordDialog((prev) => ({ ...prev, isOpen: false }))}
      />

      <AboutDialog
        isOpen={showAboutDialog}
        onClose={() => setShowAboutDialog(false)}
      />
    </div>
  );
}
