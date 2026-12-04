import { useEffect, useState } from 'react';
import {
  BranchLineStyle,
  LAYOUT_OPTIONS,
  LayoutType,
  THEME_PRESETS,
  WorkspaceViewMode,
} from '../types/mindmap';
import {
  DEFAULT_TAG_VISIBILITY,
  loadTagVisibility,
  saveTagVisibility,
  type TagVisibility,
} from './tagVisibility';
import type { KdfStrength } from './fileCrypto';

export const SETTINGS_STORAGE_KEY = 'zenmind_settings_v1';
export const LAST_VIEW_STORAGE_KEY = 'zenmind_last_view_v1';

// Legacy standalone keys kept in sync for backward compatibility
const LEGACY_VIM_KEY = 'zenmind_vim_mode_v1';
const LEGACY_AUTO_UPDATE_KEY = 'zenmind_auto_update_check';
const LEGACY_RIBBON_COLLAPSED_KEY = 'zenmind_ribbon_collapsed';

export type AutoSaveDelayMs = 2000 | 5000 | 15000 | 30000;
export type AutoSnapshotIntervalMs = 15000 | 30000 | 60000 | 300000;
export type MaxSnapshotsPerDoc = 10 | 20 | 50;
export type AutoLockMinutes = 0 | 15 | 30 | 60;
export type StartupViewPreference = WorkspaceViewMode | 'remember';

export const AUTO_LOCK_OPTIONS: { value: AutoLockMinutes; label: string }[] = [
  { value: 0, label: 'Never (until tab closes)' },
  { value: 15, label: 'After 15 minutes' },
  { value: 30, label: 'After 30 minutes' },
  { value: 60, label: 'After 60 minutes' },
];

export const KDF_STRENGTH_OPTIONS: { value: KdfStrength; label: string }[] = [
  { value: 'standard', label: 'Standard (600,000 PBKDF2-SHA-512)' },
  { value: 'high', label: 'High (1,200,000 PBKDF2-SHA-512)' },
];

export const AUTO_SAVE_DELAY_OPTIONS: { value: AutoSaveDelayMs; label: string }[] = [
  { value: 2000, label: '2 seconds' },
  { value: 5000, label: '5 seconds' },
  { value: 15000, label: '15 seconds' },
  { value: 30000, label: '30 seconds' },
];

export const AUTO_SNAPSHOT_INTERVAL_OPTIONS: { value: AutoSnapshotIntervalMs; label: string }[] = [
  { value: 15000, label: '15 seconds' },
  { value: 30000, label: '30 seconds' },
  { value: 60000, label: '1 minute' },
  { value: 300000, label: '5 minutes' },
];

export const MAX_SNAPSHOTS_OPTIONS: { value: MaxSnapshotsPerDoc; label: string }[] = [
  { value: 10, label: '10 snapshots' },
  { value: 20, label: '20 snapshots' },
  { value: 50, label: '50 snapshots' },
];

export interface AppSettings {
  // Saving & Backup
  autoSaveEnabled: boolean;
  autoSaveDelayMs: AutoSaveDelayMs;
  autoSaveOnBlur: boolean;
  restoreSession: boolean;
  confirmBeforeClose: boolean;
  autoSnapshotEnabled: boolean;
  autoSnapshotIntervalMs: AutoSnapshotIntervalMs;
  maxSnapshotsPerDoc: MaxSnapshotsPerDoc;

  // General & New-Map Defaults
  defaultLayout: LayoutType;
  defaultThemeId: string;
  defaultBranchLineStyle: BranchLineStyle;
  defaultRainbowLines: boolean;
  startupView: StartupViewPreference;

  // Workspace & Canvas
  tagVisibility: TagVisibility;
  ribbonCollapsed: boolean;
  showInspectorOnStart: boolean;
  showOutlineOnStart: boolean;
  showMiniMapOnStart: boolean;

  // Keyboard & Editing
  vimMode: boolean;

  // Security & Encryption
  encryptByDefault: boolean;
  autoLockMinutes: AutoLockMinutes;
  kdfStrength: KdfStrength;

  // Updates (Desktop)
  autoCheckUpdates: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  autoSaveEnabled: false,
  autoSaveDelayMs: 5000,
  autoSaveOnBlur: true,
  restoreSession: true,
  confirmBeforeClose: true,
  autoSnapshotEnabled: true,
  autoSnapshotIntervalMs: 15000,
  maxSnapshotsPerDoc: 20,

  defaultLayout: 'mindMap',
  defaultThemeId: THEME_PRESETS[0].id,
  defaultBranchLineStyle: 'curve',
  defaultRainbowLines: false,
  startupView: 'mindmap',

  tagVisibility: { ...DEFAULT_TAG_VISIBILITY },
  ribbonCollapsed: false,
  showInspectorOnStart: true,
  showOutlineOnStart: false,
  showMiniMapOnStart: false,

  vimMode: false,

  encryptByDefault: false,
  autoLockMinutes: 0,
  kdfStrength: 'standard',

  autoCheckUpdates: true,
};

const VALID_LAYOUTS = new Set<string>(LAYOUT_OPTIONS.map((l) => l.id));
const VALID_THEMES = new Set<string>(THEME_PRESETS.map((t) => t.id));
const VALID_LINE_STYLES = new Set<string>(['curve', 'straight', 'direct']);
const VALID_VIEWS = new Set<string>(['mindmap', 'kanban', 'matrix', 'planner', 'remember']);
const VALID_AUTOSAVE_DELAYS = new Set<number>(AUTO_SAVE_DELAY_OPTIONS.map((o) => o.value));
const VALID_SNAPSHOT_INTERVALS = new Set<number>(AUTO_SNAPSHOT_INTERVAL_OPTIONS.map((o) => o.value));
const VALID_MAX_SNAPSHOTS = new Set<number>(MAX_SNAPSHOTS_OPTIONS.map((o) => o.value));
const VALID_AUTO_LOCK_MINUTES = new Set<number>(AUTO_LOCK_OPTIONS.map((o) => o.value));
const VALID_KDF_STRENGTHS = new Set<string>(KDF_STRENGTH_OPTIONS.map((o) => o.value));

type SettingsListener = (settings: AppSettings) => void;
const listeners = new Set<SettingsListener>();

function normalizeTagVisibility(raw: unknown): TagVisibility {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    quadrant: obj.quadrant !== false,
    date: obj.date !== false,
    custom: obj.custom !== false,
    priority: obj.priority !== false,
    progress: obj.progress !== false,
  };
}

export function sanitizeSettings(raw: unknown): AppSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    autoSaveEnabled: typeof obj.autoSaveEnabled === 'boolean' ? obj.autoSaveEnabled : DEFAULT_APP_SETTINGS.autoSaveEnabled,
    autoSaveDelayMs: VALID_AUTOSAVE_DELAYS.has(Number(obj.autoSaveDelayMs))
      ? (Number(obj.autoSaveDelayMs) as AutoSaveDelayMs)
      : DEFAULT_APP_SETTINGS.autoSaveDelayMs,
    autoSaveOnBlur: typeof obj.autoSaveOnBlur === 'boolean' ? obj.autoSaveOnBlur : DEFAULT_APP_SETTINGS.autoSaveOnBlur,
    restoreSession: typeof obj.restoreSession === 'boolean' ? obj.restoreSession : DEFAULT_APP_SETTINGS.restoreSession,
    confirmBeforeClose:
      typeof obj.confirmBeforeClose === 'boolean' ? obj.confirmBeforeClose : DEFAULT_APP_SETTINGS.confirmBeforeClose,
    autoSnapshotEnabled:
      typeof obj.autoSnapshotEnabled === 'boolean' ? obj.autoSnapshotEnabled : DEFAULT_APP_SETTINGS.autoSnapshotEnabled,
    autoSnapshotIntervalMs: VALID_SNAPSHOT_INTERVALS.has(Number(obj.autoSnapshotIntervalMs))
      ? (Number(obj.autoSnapshotIntervalMs) as AutoSnapshotIntervalMs)
      : DEFAULT_APP_SETTINGS.autoSnapshotIntervalMs,
    maxSnapshotsPerDoc: VALID_MAX_SNAPSHOTS.has(Number(obj.maxSnapshotsPerDoc))
      ? (Number(obj.maxSnapshotsPerDoc) as MaxSnapshotsPerDoc)
      : DEFAULT_APP_SETTINGS.maxSnapshotsPerDoc,

    defaultLayout:
      typeof obj.defaultLayout === 'string' && VALID_LAYOUTS.has(obj.defaultLayout)
        ? (obj.defaultLayout as LayoutType)
        : DEFAULT_APP_SETTINGS.defaultLayout,
    defaultThemeId:
      typeof obj.defaultThemeId === 'string' && VALID_THEMES.has(obj.defaultThemeId)
        ? obj.defaultThemeId
        : DEFAULT_APP_SETTINGS.defaultThemeId,
    defaultBranchLineStyle:
      typeof obj.defaultBranchLineStyle === 'string' && VALID_LINE_STYLES.has(obj.defaultBranchLineStyle)
        ? (obj.defaultBranchLineStyle as BranchLineStyle)
        : DEFAULT_APP_SETTINGS.defaultBranchLineStyle,
    defaultRainbowLines:
      typeof obj.defaultRainbowLines === 'boolean' ? obj.defaultRainbowLines : DEFAULT_APP_SETTINGS.defaultRainbowLines,
    startupView:
      typeof obj.startupView === 'string' && VALID_VIEWS.has(obj.startupView)
        ? (obj.startupView as StartupViewPreference)
        : DEFAULT_APP_SETTINGS.startupView,

    tagVisibility: obj.tagVisibility ? normalizeTagVisibility(obj.tagVisibility) : { ...DEFAULT_TAG_VISIBILITY },
    ribbonCollapsed:
      typeof obj.ribbonCollapsed === 'boolean' ? obj.ribbonCollapsed : DEFAULT_APP_SETTINGS.ribbonCollapsed,
    showInspectorOnStart:
      typeof obj.showInspectorOnStart === 'boolean'
        ? obj.showInspectorOnStart
        : DEFAULT_APP_SETTINGS.showInspectorOnStart,
    showOutlineOnStart:
      typeof obj.showOutlineOnStart === 'boolean' ? obj.showOutlineOnStart : DEFAULT_APP_SETTINGS.showOutlineOnStart,
    showMiniMapOnStart:
      typeof obj.showMiniMapOnStart === 'boolean' ? obj.showMiniMapOnStart : DEFAULT_APP_SETTINGS.showMiniMapOnStart,

    vimMode: typeof obj.vimMode === 'boolean' ? obj.vimMode : DEFAULT_APP_SETTINGS.vimMode,
    encryptByDefault:
      typeof obj.encryptByDefault === 'boolean' ? obj.encryptByDefault : DEFAULT_APP_SETTINGS.encryptByDefault,
    autoLockMinutes: VALID_AUTO_LOCK_MINUTES.has(Number(obj.autoLockMinutes))
      ? (Number(obj.autoLockMinutes) as AutoLockMinutes)
      : DEFAULT_APP_SETTINGS.autoLockMinutes,
    kdfStrength:
      typeof obj.kdfStrength === 'string' && VALID_KDF_STRENGTHS.has(obj.kdfStrength)
        ? (obj.kdfStrength as KdfStrength)
        : DEFAULT_APP_SETTINGS.kdfStrength,
    autoCheckUpdates:
      typeof obj.autoCheckUpdates === 'boolean' ? obj.autoCheckUpdates : DEFAULT_APP_SETTINGS.autoCheckUpdates,
  };
}

/**
 * Load settings from `localStorage`. On first run after upgrading, migrates existing
 * standalone keys so user preferences are preserved seamlessly.
 */
export function loadSettings(): AppSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_APP_SETTINGS, tagVisibility: { ...DEFAULT_TAG_VISIBILITY } };

  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return sanitizeSettings(JSON.parse(raw));
    }
  } catch {
    // Fall through to defaults / legacy migration
  }

  // First load: migrate any previously saved individual keys
  const migrated: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    tagVisibility: loadTagVisibility(),
  };
  try {
    const legacyVim = localStorage.getItem(LEGACY_VIM_KEY);
    if (legacyVim !== null) migrated.vimMode = legacyVim === 'true';

    const legacyUpdates = localStorage.getItem(LEGACY_AUTO_UPDATE_KEY);
    if (legacyUpdates !== null) migrated.autoCheckUpdates = legacyUpdates !== 'false';

    const legacyRibbon = localStorage.getItem(LEGACY_RIBBON_COLLAPSED_KEY);
    if (legacyRibbon !== null) migrated.ribbonCollapsed = legacyRibbon === 'true';
  } catch {
    // ignore storage errors
  }

  return migrated;
}

function mirrorLegacyKeys(settings: AppSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LEGACY_VIM_KEY, String(settings.vimMode));
    localStorage.setItem(LEGACY_AUTO_UPDATE_KEY, String(settings.autoCheckUpdates));
    localStorage.setItem(LEGACY_RIBBON_COLLAPSED_KEY, String(settings.ribbonCollapsed));
  } catch {
    // ignore storage errors
  }
  saveTagVisibility(settings.tagVisibility);
}

export function saveSettings(settings: AppSettings): AppSettings {
  const clean = sanitizeSettings(settings);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage errors
    }
  }
  mirrorLegacyKeys(clean);
  listeners.forEach((fn) => fn(clean));
  return clean;
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const current = loadSettings();
  return saveSettings({
    ...current,
    ...patch,
    tagVisibility: patch.tagVisibility
      ? { ...current.tagVisibility, ...patch.tagVisibility }
      : current.tagVisibility,
  });
}

export function resetSettings(): AppSettings {
  return saveSettings({ ...DEFAULT_APP_SETTINGS, tagVisibility: { ...DEFAULT_TAG_VISIBILITY } });
}

export function subscribeSettings(listener: SettingsListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSettings(): [AppSettings, (patch: Partial<AppSettings>) => AppSettings] {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  useEffect(() => subscribeSettings(setSettings), []);

  return [settings, updateSettings];
}

/** Build the initial full-document payload for a brand-new blank mind map using user defaults. */
export function buildBlankMapData(settings: Pick<AppSettings, 'defaultLayout' | 'defaultThemeId' | 'defaultBranchLineStyle' | 'defaultRainbowLines'>): {
  layout: LayoutType;
  theme: { template: string; config: Record<string, any> };
  rainbowLines: boolean;
  root: { data: { text: string; expand: boolean }; children: any[] };
} {
  const preset = THEME_PRESETS.find((p) => p.id === settings.defaultThemeId) ?? THEME_PRESETS[0];
  return {
    layout: settings.defaultLayout,
    theme: {
      template: 'default',
      config: {
        ...preset.config,
        lineStyle: settings.defaultBranchLineStyle,
      },
    },
    rainbowLines: settings.defaultRainbowLines,
    root: {
      data: { text: 'Central Topic', expand: true },
      children: [],
    },
  };
}

export function loadInitialViewMode(settings: AppSettings): WorkspaceViewMode {
  if (settings.startupView !== 'remember') return settings.startupView;
  try {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_VIEW_STORAGE_KEY) : null;
    if (stored === 'mindmap' || stored === 'kanban' || stored === 'matrix' || stored === 'planner') {
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return 'mindmap';
}

export function saveLastViewMode(viewMode: WorkspaceViewMode): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_VIEW_STORAGE_KEY, viewMode);
    }
  } catch {
    // ignore storage errors
  }
}

export function estimateZenMindStorageBytes(): number {
  if (typeof localStorage === 'undefined') return 0;
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('zenmind_')) continue;
      const val = localStorage.getItem(key) ?? '';
      // UTF-16 code units * 2 gives a reasonable byte estimate
      total += (key.length + val.length) * 2;
    }
  } catch {
    return 0;
  }
  return total;
}
