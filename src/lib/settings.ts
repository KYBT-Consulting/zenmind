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
export type MousewheelAction = 'move' | 'zoom';
export type ZoomStep = 0.1 | 0.15 | 0.25;
export type DefaultExportFormat = 'png' | 'svg' | 'pdf' | 'xmind' | 'zenmind' | 'md' | 'opml' | 'mm' | 'json';

export const MOUSEWHEEL_ACTION_OPTIONS: { value: MousewheelAction; label: string }[] = [
  { value: 'move', label: 'Pan canvas (Ctrl + wheel to zoom)' },
  { value: 'zoom', label: 'Zoom in / out directly' },
];

export const ZOOM_STEP_OPTIONS: { value: ZoomStep; label: string }[] = [
  { value: 0.1, label: 'Fine (10%)' },
  { value: 0.15, label: 'Standard (15%)' },
  { value: 0.25, label: 'Fast (25%)' },
];

export const DEFAULT_EXPORT_FORMAT_OPTIONS: { value: DefaultExportFormat; label: string }[] = [
  { value: 'png', label: 'PNG Image (.png)' },
  { value: 'svg', label: 'SVG Vector (.svg)' },
  { value: 'pdf', label: 'PDF Document (.pdf)' },
  { value: 'xmind', label: 'XMind Archive (.xmind)' },
  { value: 'zenmind', label: 'ZenMind Native (.zenmind)' },
  { value: 'md', label: 'Markdown Outline (.md)' },
  { value: 'opml', label: 'OPML 2.0 (.opml)' },
  { value: 'mm', label: 'FreeMind (.mm)' },
  { value: 'json', label: 'JSON Tree (.json)' },
];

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
  mousewheelAction: MousewheelAction;
  zoomStep: ZoomStep;
  reverseScrollZoom: boolean;

  // Keyboard & Editing
  vimMode: boolean;
  inlineMarkdownEnabled: boolean;

  // Security & Encryption
  encryptByDefault: boolean;
  autoLockMinutes: AutoLockMinutes;
  kdfStrength: KdfStrength;

  // Export & Updates
  defaultExportFormat: DefaultExportFormat;
  defaultExportTransparent: boolean;
  autoCheckUpdates: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  // Safe as a default: it only saves maps that already have a .zenmind file, pauses if the
  // file changed elsewhere, and writes atomically. Existing users keep their stored choice.
  autoSaveEnabled: true,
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
  mousewheelAction: 'move',
  zoomStep: 0.15,
  reverseScrollZoom: true,

  vimMode: false,
  inlineMarkdownEnabled: true,

  encryptByDefault: false,
  autoLockMinutes: 0,
  kdfStrength: 'standard',

  defaultExportFormat: 'png',
  defaultExportTransparent: false,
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
const VALID_MOUSEWHEEL_ACTIONS = new Set<string>(MOUSEWHEEL_ACTION_OPTIONS.map((o) => o.value));
const VALID_ZOOM_STEPS = new Set<number>(ZOOM_STEP_OPTIONS.map((o) => o.value));
const VALID_EXPORT_FORMATS = new Set<string>(DEFAULT_EXPORT_FORMAT_OPTIONS.map((o) => o.value));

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
    mousewheelAction:
      typeof obj.mousewheelAction === 'string' && VALID_MOUSEWHEEL_ACTIONS.has(obj.mousewheelAction)
        ? (obj.mousewheelAction as MousewheelAction)
        : DEFAULT_APP_SETTINGS.mousewheelAction,
    zoomStep: VALID_ZOOM_STEPS.has(Number(obj.zoomStep))
      ? (Number(obj.zoomStep) as ZoomStep)
      : DEFAULT_APP_SETTINGS.zoomStep,
    reverseScrollZoom:
      typeof obj.reverseScrollZoom === 'boolean' ? obj.reverseScrollZoom : DEFAULT_APP_SETTINGS.reverseScrollZoom,

    vimMode: typeof obj.vimMode === 'boolean' ? obj.vimMode : DEFAULT_APP_SETTINGS.vimMode,
    inlineMarkdownEnabled:
      typeof obj.inlineMarkdownEnabled === 'boolean'
        ? obj.inlineMarkdownEnabled
        : DEFAULT_APP_SETTINGS.inlineMarkdownEnabled,
    encryptByDefault:
      typeof obj.encryptByDefault === 'boolean' ? obj.encryptByDefault : DEFAULT_APP_SETTINGS.encryptByDefault,
    autoLockMinutes: VALID_AUTO_LOCK_MINUTES.has(Number(obj.autoLockMinutes))
      ? (Number(obj.autoLockMinutes) as AutoLockMinutes)
      : DEFAULT_APP_SETTINGS.autoLockMinutes,
    kdfStrength:
      typeof obj.kdfStrength === 'string' && VALID_KDF_STRENGTHS.has(obj.kdfStrength)
        ? (obj.kdfStrength as KdfStrength)
        : DEFAULT_APP_SETTINGS.kdfStrength,
    defaultExportFormat:
      typeof obj.defaultExportFormat === 'string' && VALID_EXPORT_FORMATS.has(obj.defaultExportFormat)
        ? (obj.defaultExportFormat as DefaultExportFormat)
        : DEFAULT_APP_SETTINGS.defaultExportFormat,
    defaultExportTransparent:
      typeof obj.defaultExportTransparent === 'boolean'
        ? obj.defaultExportTransparent
        : DEFAULT_APP_SETTINGS.defaultExportTransparent,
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

export interface StorageBreakdown {
  totalBytes: number;
  snapshotsBytes: number;
  sessionBytes: number;
  templatesBytes: number;
  settingsAndOtherBytes: number;
}

export function getZenMindStorageBreakdown(): StorageBreakdown {
  const breakdown: StorageBreakdown = {
    totalBytes: 0,
    snapshotsBytes: 0,
    sessionBytes: 0,
    templatesBytes: 0,
    settingsAndOtherBytes: 0,
  };
  if (typeof localStorage === 'undefined') return breakdown;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('zenmind_')) continue;
      const val = localStorage.getItem(key) ?? '';
      const bytes = (key.length + val.length) * 2;
      breakdown.totalBytes += bytes;
      if (key === 'zenmind_snapshots_v1') breakdown.snapshotsBytes += bytes;
      else if (key === 'zenmind_session_v1') breakdown.sessionBytes += bytes;
      else if (key === 'zenmind_custom_templates_v1') breakdown.templatesBytes += bytes;
      else breakdown.settingsAndOtherBytes += bytes;
    }
  } catch {
    return breakdown;
  }
  return breakdown;
}

export function estimateZenMindStorageBytes(): number {
  return getZenMindStorageBreakdown().totalBytes;
}

/** Serialize settings for JSON backup/transfer (never includes AI API keys or passphrases). */
export function serializeSettingsExport(settings: AppSettings): string {
  return JSON.stringify(
    {
      schema: 'zenmind-settings',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: sanitizeSettings(settings),
    },
    null,
    2
  );
}

/**
 * Parse and sanitize an exported settings JSON file (accepts wrapped or raw AppSettings object).
 * Returns only the settings the file contains, to merge over the current ones: a file holding a
 * few keys must not reset everything else to defaults.
 */
export function parseSettingsImport(
  raw: string
): { success: true; settings: Partial<AppSettings> } | { success: false; error: string } {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { success: false, error: 'Settings file must contain a JSON object.' };
    }
    const candidate =
      parsed.schema === 'zenmind-settings' && parsed.settings && typeof parsed.settings === 'object'
        ? parsed.settings
        : parsed;
    const knownKeys = Object.keys(DEFAULT_APP_SETTINGS);
    const hasRecognizedKey = knownKeys.some((k) => k in candidate);
    if (!hasRecognizedKey) {
      return { success: false, error: 'No recognized ZenMind settings were found in this file.' };
    }
    const clean = sanitizeSettings(candidate);
    const patch: Partial<AppSettings> = {};
    for (const key of knownKeys as (keyof AppSettings)[]) {
      if (key in candidate) (patch as Record<string, unknown>)[key] = clean[key];
    }
    // Same for the tag options inside tagVisibility
    const rawTags = candidate.tagVisibility;
    if (patch.tagVisibility && rawTags && typeof rawTags === 'object') {
      patch.tagVisibility = Object.fromEntries(
        Object.entries(patch.tagVisibility).filter(([k]) => k in rawTags)
      ) as AppSettings['tagVisibility'];
    }
    return { success: true, settings: patch };
  } catch {
    return { success: false, error: 'Invalid JSON file.' };
  }
}
