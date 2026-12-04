import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildBlankMapData,
  DEFAULT_APP_SETTINGS,
  estimateZenMindStorageBytes,
  getZenMindStorageBreakdown,
  LAST_VIEW_STORAGE_KEY,
  loadInitialViewMode,
  loadSettings,
  parseSettingsImport,
  resetSettings,
  saveLastViewMode,
  saveSettings,
  serializeSettingsExport,
  SETTINGS_STORAGE_KEY,
  subscribeSettings,
  updateSettings,
} from './settings';
import { TAG_VISIBILITY_STORAGE_KEY } from './tagVisibility';

describe('settings store', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns defaults when storage is empty', () => {
    expect(loadSettings()).toEqual(DEFAULT_APP_SETTINGS);
  });

  it('migrates legacy standalone localStorage keys on first load', () => {
    localStorage.setItem('zenmind_vim_mode_v1', 'true');
    localStorage.setItem('zenmind_auto_update_check', 'false');
    localStorage.setItem('zenmind_ribbon_collapsed', 'true');
    localStorage.setItem(TAG_VISIBILITY_STORAGE_KEY, JSON.stringify({ quadrant: false, date: true }));

    const loaded = loadSettings();
    expect(loaded.vimMode).toBe(true);
    expect(loaded.autoCheckUpdates).toBe(false);
    expect(loaded.ribbonCollapsed).toBe(true);
    expect(loaded.tagVisibility).toEqual({
      quadrant: false,
      date: true,
      custom: true,
      priority: true,
      progress: true,
    });
  });

  it('persists partial updates, mirrors legacy keys, and notifies subscribers', () => {
    const listener = vi.fn();
    const unsub = subscribeSettings(listener);

    const updated = updateSettings({
      autoSaveEnabled: true,
      autoSaveDelayMs: 15000,
      vimMode: true,
      autoCheckUpdates: false,
      ribbonCollapsed: true,
      defaultLayout: 'organizationStructure',
    });

    expect(updated.autoSaveEnabled).toBe(true);
    expect(updated.autoSaveDelayMs).toBe(15000);
    expect(updated.defaultLayout).toBe('organizationStructure');
    expect(loadSettings()).toEqual(updated);

    // Mirrored legacy keys stay aligned
    expect(localStorage.getItem('zenmind_vim_mode_v1')).toBe('true');
    expect(localStorage.getItem('zenmind_auto_update_check')).toBe('false');
    expect(localStorage.getItem('zenmind_ribbon_collapsed')).toBe('true');

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(updated);
    unsub();
  });

  it('falls back safely on corrupt JSON or invalid enum values', () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, '{not valid json');
    expect(loadSettings()).toEqual(DEFAULT_APP_SETTINGS);

    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        autoSaveDelayMs: 999999,
        defaultLayout: 'nonexistent',
        defaultThemeId: 'unknown-theme',
        defaultBranchLineStyle: 'zigzag',
        startupView: 'mars',
        maxSnapshotsPerDoc: 999,
        autoLockMinutes: 999,
        kdfStrength: 'quantum',
        mousewheelAction: 'teleport',
        zoomStep: 5,
        defaultExportFormat: 'bmp',
      })
    );
    const loaded = loadSettings();
    expect(loaded.autoSaveDelayMs).toBe(DEFAULT_APP_SETTINGS.autoSaveDelayMs);
    expect(loaded.defaultLayout).toBe(DEFAULT_APP_SETTINGS.defaultLayout);
    expect(loaded.defaultThemeId).toBe(DEFAULT_APP_SETTINGS.defaultThemeId);
    expect(loaded.defaultBranchLineStyle).toBe(DEFAULT_APP_SETTINGS.defaultBranchLineStyle);
    expect(loaded.startupView).toBe(DEFAULT_APP_SETTINGS.startupView);
    expect(loaded.maxSnapshotsPerDoc).toBe(DEFAULT_APP_SETTINGS.maxSnapshotsPerDoc);
    expect(loaded.autoLockMinutes).toBe(DEFAULT_APP_SETTINGS.autoLockMinutes);
    expect(loaded.kdfStrength).toBe(DEFAULT_APP_SETTINGS.kdfStrength);
    expect(loaded.mousewheelAction).toBe(DEFAULT_APP_SETTINGS.mousewheelAction);
    expect(loaded.zoomStep).toBe(DEFAULT_APP_SETTINGS.zoomStep);
    expect(loaded.defaultExportFormat).toBe(DEFAULT_APP_SETTINGS.defaultExportFormat);
  });

  it('resets all settings back to defaults', () => {
    saveSettings({
      ...DEFAULT_APP_SETTINGS,
      autoSaveEnabled: true,
      vimMode: true,
      defaultRainbowLines: true,
    });

    const reset = resetSettings();
    expect(reset).toEqual(DEFAULT_APP_SETTINGS);
    expect(loadSettings()).toEqual(DEFAULT_APP_SETTINGS);
  });

  it('builds new blank map data from layout, theme, branch style, and rainbow defaults', () => {
    const doc = buildBlankMapData({
      defaultLayout: 'logicalStructure',
      defaultThemeId: 'emerald-focus',
      defaultBranchLineStyle: 'straight',
      defaultRainbowLines: true,
    });

    expect(doc.layout).toBe('logicalStructure');
    expect(doc.theme.config.lineStyle).toBe('straight');
    expect(doc.theme.config.lineColor).toBe('#059669');
    expect(doc.rainbowLines).toBe(true);
    expect(doc.root.data.text).toBe('Central Topic');
    expect(doc.root.children).toEqual([]);
  });

  it('resolves startup view mode including remember-last-view', () => {
    expect(loadInitialViewMode({ ...DEFAULT_APP_SETTINGS, startupView: 'kanban' })).toBe('kanban');

    saveLastViewMode('planner');
    expect(loadInitialViewMode({ ...DEFAULT_APP_SETTINGS, startupView: 'remember' })).toBe('planner');

    localStorage.setItem(LAST_VIEW_STORAGE_KEY, 'invalid');
    expect(loadInitialViewMode({ ...DEFAULT_APP_SETTINGS, startupView: 'remember' })).toBe('mindmap');
  });

  it('estimates ZenMind localStorage byte usage and breakdown by category', () => {
    expect(estimateZenMindStorageBytes()).toBe(0);
    updateSettings({ autoSaveEnabled: true });
    localStorage.setItem('zenmind_snapshots_v1', JSON.stringify([{ id: '1' }]));
    localStorage.setItem('zenmind_session_v1', JSON.stringify({ tabs: [] }));
    localStorage.setItem('zenmind_custom_templates_v1', JSON.stringify([]));

    const breakdown = getZenMindStorageBreakdown();
    expect(breakdown.snapshotsBytes).toBeGreaterThan(0);
    expect(breakdown.sessionBytes).toBeGreaterThan(0);
    expect(breakdown.templatesBytes).toBeGreaterThan(0);
    expect(breakdown.settingsAndOtherBytes).toBeGreaterThan(0);
    expect(breakdown.totalBytes).toBe(
      breakdown.snapshotsBytes +
        breakdown.sessionBytes +
        breakdown.templatesBytes +
        breakdown.settingsAndOtherBytes
    );
  });

  it('exports and imports settings JSON safely without leaking unrelated fields', () => {
    const exported = serializeSettingsExport({
      ...DEFAULT_APP_SETTINGS,
      mousewheelAction: 'zoom',
      zoomStep: 0.25,
      inlineMarkdownEnabled: false,
      defaultExportFormat: 'svg',
      defaultExportTransparent: true,
    });

    const parsed = parseSettingsImport(exported);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.settings.mousewheelAction).toBe('zoom');
      expect(parsed.settings.zoomStep).toBe(0.25);
      expect(parsed.settings.inlineMarkdownEnabled).toBe(false);
      expect(parsed.settings.defaultExportFormat).toBe('svg');
      expect(parsed.settings.defaultExportTransparent).toBe(true);
    }

    expect(parseSettingsImport('not json').success).toBe(false);
    expect(parseSettingsImport('{"unrelated": 123}').success).toBe(false);
  });

  it('imports only the keys a settings file contains, so the rest are kept', () => {
    updateSettings({ autoSaveEnabled: false, encryptByDefault: true, tagVisibility: { date: false } as any });
    const parsed = parseSettingsImport('{"vimMode": true, "tagVisibility": {"quadrant": false}}');
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.settings).toEqual({ vimMode: true, tagVisibility: { quadrant: false } });

    const merged = updateSettings(parsed.settings);
    expect(merged.vimMode).toBe(true);
    expect(merged.autoSaveEnabled).toBe(false);
    expect(merged.encryptByDefault).toBe(true);
    expect(merged.tagVisibility.date).toBe(false);
    expect(merged.tagVisibility.quadrant).toBe(false);
  });
});
