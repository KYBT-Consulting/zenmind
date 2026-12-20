import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Settings,
  Save,
  SlidersHorizontal,
  Eye,
  Keyboard,
  Sparkles,
  Database,
  RefreshCw,
  RotateCcw,
  Trash2,
  ExternalLink,
  Check,
  ShieldAlert,
  Lock,
  LockOpen,
  KeyRound,
  ShieldCheck,
  Download,
  Upload,
} from 'lucide-react';
import { useDialogA11y } from '../../lib/useDialogA11y';
import {
  AUTO_LOCK_OPTIONS,
  AUTO_SAVE_DELAY_OPTIONS,
  AUTO_SNAPSHOT_INTERVAL_OPTIONS,
  DEFAULT_EXPORT_FORMAT_OPTIONS,
  getZenMindStorageBreakdown,
  KDF_STRENGTH_OPTIONS,
  MAX_SNAPSHOTS_OPTIONS,
  MOUSEWHEEL_ACTION_OPTIONS,
  parseSettingsImport,
  resetSettings,
  serializeSettingsExport,
  ZOOM_STEP_OPTIONS,
  type AppSettings,
  type AutoLockMinutes,
  type AutoSaveDelayMs,
  type AutoSnapshotIntervalMs,
  type DefaultExportFormat,
  type MaxSnapshotsPerDoc,
  type MousewheelAction,
  type StartupViewPreference,
  type ZoomStep,
} from '../../lib/settings';
import type { KdfStrength } from '../../lib/fileCrypto';
import {
  BranchLineStyle,
  LAYOUT_OPTIONS,
  LayoutType,
  THEME_PRESETS,
} from '../../types/mindmap';
import { DesktopFileService } from '../../services/desktopFileService';
import { UpdateService } from '../../services/updateService';
import { SnapshotService } from '../../services/snapshotService';
import { AIService } from '../../services/aiService';
import { UPDATE_FOUND_EVENT } from '../floating/UpdateBanner';
import { APP_VERSION } from './AboutDialog';
import { cn } from '../../lib/utils';

export type SettingsSection = 'saving' | 'security' | 'defaults' | 'workspace' | 'keyboard' | 'ai' | 'data';

interface SettingsDialogProps {
  isOpen: boolean;
  initialSection?: SettingsSection;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  /** Clears the session recovery cache and stops the app writing it again until restart */
  onClearSessionCache: () => void;
  onOpenShortcuts: () => void;
  onOpenAIDialog: () => void;
  activeTabEncrypted?: boolean;
  activeTabLocked?: boolean;
  onEncryptActiveTab?: () => void;
  onChangePasswordActiveTab?: () => void;
  onRemovePasswordActiveTab?: () => void;
  onLockActiveTab?: () => void;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

const SECTIONS: { id: SettingsSection; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
  { id: 'saving', label: 'Saving & Backup', icon: Save },
  { id: 'security', label: 'Security & Encryption', icon: Lock },
  { id: 'defaults', label: 'New Map Defaults', icon: SlidersHorizontal },
  { id: 'workspace', label: 'Workspace & Canvas', icon: Eye },
  { id: 'keyboard', label: 'Keyboard & Editing', icon: Keyboard },
  { id: 'ai', label: 'AI Copilot', icon: Sparkles },
  { id: 'data', label: 'Export, Updates & Data', icon: Database },
];

const STARTUP_VIEW_OPTIONS: { value: StartupViewPreference; label: string }[] = [
  { value: 'mindmap', label: 'Mind Map' },
  { value: 'kanban', label: 'Kanban Board' },
  { value: 'matrix', label: '4 Quadrants' },
  { value: 'planner', label: 'Daily Planner' },
  { value: 'remember', label: 'Remember last view' },
];

const BRANCH_LINE_OPTIONS: { value: BranchLineStyle; label: string }[] = [
  { value: 'curve', label: 'Curved' },
  { value: 'straight', label: 'Straight' },
  { value: 'direct', label: 'Direct' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  id,
  label,
  description,
  checked,
  disabled = false,
  onChange,
}) => (
  <div
    className={cn(
      'flex items-start justify-between gap-4 py-3 border-b border-slate-100 last:border-b-0',
      disabled && 'opacity-50'
    )}
  >
    <label htmlFor={id} className={cn('min-w-0 flex-1', !disabled && 'cursor-pointer')}>
      <div className="text-xs font-semibold text-slate-800">{label}</div>
      <div className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{description}</div>
    </label>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 mt-0.5',
        checked ? 'bg-indigo-600' : 'bg-slate-300',
        disabled ? 'cursor-not-allowed' : 'cursor-pointer'
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform mt-0.5',
          checked ? 'translate-x-4.5' : 'translate-x-0.5'
        )}
      />
    </button>
  </div>
);

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  isOpen,
  initialSection = 'saving',
  settings,
  onUpdateSettings,
  onClearSessionCache,
  onOpenShortcuts,
  onOpenAIDialog,
  activeTabEncrypted = false,
  activeTabLocked = false,
  onEncryptActiveTab,
  onChangePasswordActiveTab,
  onRemovePasswordActiveTab,
  onLockActiveTab,
  onClose,
  onNotify,
}) => {
  const dialogRef = useDialogA11y<HTMLDivElement>(isOpen, onClose);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [storageVersion, setStorageVersion] = useState(0);
  const [updateStatus, setUpdateStatus] = useState<
    { kind: 'idle' } | { kind: 'checking' } | { kind: 'current' } | { kind: 'found'; version: string } | { kind: 'error'; message: string }
  >({ kind: 'idle' });

  React.useEffect(() => {
    if (isOpen) setSection(initialSection);
  }, [isOpen, initialSection]);

  const isDesktop = DesktopFileService.isTauri();

  const storageStats = useMemo(() => {
    void storageVersion;
    if (!isOpen) {
      return {
        totalBytes: 0,
        snapshotsBytes: 0,
        sessionBytes: 0,
        templatesBytes: 0,
        settingsAndOtherBytes: 0,
        snapshotCount: 0,
      };
    }
    const breakdown = getZenMindStorageBreakdown();
    const snapshots = SnapshotService.getAllSnapshots();
    if (isDesktop) {
      // The desktop app keeps snapshots in a file, not in browser storage: count that file's
      // size (UTF-8, as written) in the snapshot and total figures
      const fileBytes = snapshots.length > 0 ? new TextEncoder().encode(JSON.stringify(snapshots)).length : 0;
      breakdown.totalBytes += fileBytes - breakdown.snapshotsBytes;
      breakdown.snapshotsBytes = fileBytes;
    }
    return { ...breakdown, snapshotCount: snapshots.length };
  }, [isOpen, storageVersion, isDesktop]);

  const aiConfig = useMemo(() => (isOpen ? AIService.getConfig() : null), [isOpen]);

  if (!isOpen) return null;

  const handleExportSettings = async () => {
    try {
      const content = serializeSettingsExport(settings);
      const res = await DesktopFileService.saveExport(content, 'zenmind-settings', 'json');
      if (res.success) {
        onNotify?.(res.filePath ? `Exported settings to ${res.filePath}` : 'Exported zenmind-settings.json');
      }
    } catch (err: any) {
      onNotify?.('Could not export settings: ' + (err?.message || String(err)));
    }
  };

  const handleImportSettingsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSettingsImport(text);
      if (!parsed.success) {
        onNotify?.(`Could not import settings: ${parsed.error}`);
        return;
      }
      onUpdateSettings(parsed.settings);
      setStorageVersion((v) => v + 1);
      onNotify?.('Imported ZenMind settings successfully');
    } catch (err: any) {
      onNotify?.('Could not read settings file: ' + (err?.message || String(err)));
    } finally {
      e.target.value = '';
    }
  };

  const handleClearSessionCache = async () => {
    if (storageStats.sessionBytes === 0) return;
    const confirmed = await DesktopFileService.confirm(
      'Clear the cached session recovery data? Open tabs will not be closed, and your saved files on disk will not be affected.\n\nUntil ZenMind restarts, open tabs and unsaved edits will not be cached again, so they cannot be recovered after a crash.'
    );
    if (!confirmed) return;
    onClearSessionCache();
    setStorageVersion((v) => v + 1);
    onNotify?.('Cleared the session recovery cache. Session recovery is paused until ZenMind restarts.');
  };

  const handleCheckForUpdates = async () => {
    setUpdateStatus({ kind: 'checking' });
    try {
      const info = await UpdateService.checkForUpdate();
      if (!info) {
        setUpdateStatus({ kind: 'current' });
        return;
      }
      setUpdateStatus({ kind: 'found', version: info.version });
      window.dispatchEvent(new CustomEvent(UPDATE_FOUND_EVENT, { detail: info }));
    } catch (err: any) {
      setUpdateStatus({ kind: 'error', message: err?.message || String(err) });
    }
  };

  const handleClearSnapshots = async () => {
    if (storageStats.snapshotCount === 0) return;
    const confirmed = await DesktopFileService.confirm(
      `Clear all ${storageStats.snapshotCount} saved version history snapshots? Your mind map files on disk will not be affected.`
    );
    if (!confirmed) return;
    SnapshotService.clearAllSnapshots();
    setStorageVersion((v) => v + 1);
    onNotify?.('Cleared all version history snapshots');
  };

  const handleResetDefaults = async () => {
    const confirmed = await DesktopFileService.confirm(
      'Reset all ZenMind settings back to their default values?'
    );
    if (!confirmed) return;
    resetSettings();
    onNotify?.('Settings reset to defaults');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl h-[82vh] max-h-[640px] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Settings size={16} />
            </div>
            <div>
              <h3 id="settings-dialog-title" className="text-sm font-bold text-slate-800">
                Settings
              </h3>
              <p className="text-[11px] text-slate-500">
                Changes save automatically &middot; Press{' '}
                <kbd className="px-1 py-0.5 bg-white border border-slate-300 rounded text-[10px] font-mono">
                  Ctrl+,
                </kbd>{' '}
                anytime
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Two-Pane Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Category Rail */}
          <nav
            aria-label="Settings categories"
            className="w-48 shrink-0 bg-slate-50/80 border-r border-slate-200 p-2.5 space-y-1 overflow-y-auto"
          >
            {SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={cn(
                    'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer',
                    active
                      ? 'bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200/80 shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-800 border border-transparent'
                  )}
                >
                  <Icon size={14} className={active ? 'text-indigo-600' : 'text-slate-400'} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Content Pane */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {section === 'saving' && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Auto-Save to Disk
                  </h4>
                  {!isDesktop && (
                    <div className="mb-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
                      <ShieldAlert size={14} className="shrink-0 mt-0.5 text-amber-600" />
                      <span>
                        Direct disk auto-save is available in the <strong>ZenMind Desktop</strong> app. In the web
                        browser, your open maps and edits are automatically preserved in local session recovery and
                        snapshots.
                      </span>
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 bg-white px-4">
                    <ToggleRow
                      id="setting-autosave-enabled"
                      label="Auto-save open .zenmind files"
                      description="Automatically write changes back to disk for files that have already been saved as .zenmind. Never opens unexpected Save As prompts for untitled maps, and pauses automatically if the file changes externally."
                      checked={settings.autoSaveEnabled}
                      disabled={!isDesktop}
                      onChange={(autoSaveEnabled) => onUpdateSettings({ autoSaveEnabled })}
                    />

                    <div
                      className={cn(
                        'flex items-center justify-between gap-4 py-3 border-b border-slate-100',
                        (!isDesktop || !settings.autoSaveEnabled) && 'opacity-50'
                      )}
                    >
                      <div>
                        <label htmlFor="setting-autosave-delay" className="text-xs font-semibold text-slate-800 block">
                          Auto-save delay
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Wait this long after your last edit before writing to disk.
                        </p>
                      </div>
                      <select
                        id="setting-autosave-delay"
                        disabled={!isDesktop || !settings.autoSaveEnabled}
                        value={settings.autoSaveDelayMs}
                        onChange={(e) =>
                          onUpdateSettings({ autoSaveDelayMs: Number(e.target.value) as AutoSaveDelayMs })
                        }
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed"
                      >
                        {AUTO_SAVE_DELAY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <ToggleRow
                      id="setting-autosave-blur"
                      label="Save when switching tabs or leaving window"
                      description="Flush pending auto-saves immediately when you switch tabs or focus another app."
                      checked={settings.autoSaveOnBlur}
                      disabled={!isDesktop || !settings.autoSaveEnabled}
                      onChange={(autoSaveOnBlur) => onUpdateSettings({ autoSaveOnBlur })}
                    />
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Session &amp; Version History
                  </h4>
                  <div className="rounded-xl border border-slate-200 bg-white px-4">
                    <ToggleRow
                      id="setting-restore-session"
                      label="Restore previous session on startup"
                      description="Reopen your previous tabs and recover any unsaved edits when ZenMind launches."
                      checked={settings.restoreSession}
                      onChange={(restoreSession) => onUpdateSettings({ restoreSession })}
                    />

                    <ToggleRow
                      id="setting-confirm-close"
                      label="Confirm before closing unsaved maps"
                      description="Prompt before closing a tab or exiting ZenMind when there are unsaved changes."
                      checked={settings.confirmBeforeClose}
                      onChange={(confirmBeforeClose) => onUpdateSettings({ confirmBeforeClose })}
                    />

                    <ToggleRow
                      id="setting-autosnapshot-enabled"
                      label="Automatic version history snapshots"
                      description="Periodically record local snapshots so you can inspect or restore earlier revisions from History."
                      checked={settings.autoSnapshotEnabled}
                      onChange={(autoSnapshotEnabled) => onUpdateSettings({ autoSnapshotEnabled })}
                    />

                    <div
                      className={cn(
                        'flex items-center justify-between gap-4 py-3 border-b border-slate-100',
                        !settings.autoSnapshotEnabled && 'opacity-50'
                      )}
                    >
                      <div>
                        <label htmlFor="setting-snapshot-interval" className="text-xs font-semibold text-slate-800 block">
                          Snapshot interval
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Time after edits settle before recording an automatic snapshot.
                        </p>
                      </div>
                      <select
                        id="setting-snapshot-interval"
                        disabled={!settings.autoSnapshotEnabled}
                        value={settings.autoSnapshotIntervalMs}
                        onChange={(e) =>
                          onUpdateSettings({
                            autoSnapshotIntervalMs: Number(e.target.value) as AutoSnapshotIntervalMs,
                          })
                        }
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed"
                      >
                        {AUTO_SNAPSHOT_INTERVAL_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between gap-4 py-3">
                      <div>
                        <label htmlFor="setting-max-snapshots" className="text-xs font-semibold text-slate-800 block">
                          Max snapshots kept per map
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Older snapshots are pruned automatically once this limit is reached.
                        </p>
                      </div>
                      <select
                        id="setting-max-snapshots"
                        value={settings.maxSnapshotsPerDoc}
                        onChange={(e) =>
                          onUpdateSettings({
                            maxSnapshotsPerDoc: Number(e.target.value) as MaxSnapshotsPerDoc,
                          })
                        }
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {MAX_SNAPSHOTS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === 'security' && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Current Mind Map
                  </h4>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <div
                          className={cn(
                            'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                            activeTabEncrypted
                              ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          )}
                        >
                          {activeTabEncrypted ? <Lock size={15} /> : <LockOpen size={15} />}
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-800">
                            {activeTabEncrypted
                              ? activeTabLocked
                                ? 'Encrypted & Locked'
                                : 'Password-Protected (.zenmind)'
                              : 'Not Encrypted'}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                            {activeTabEncrypted
                              ? 'Saves and auto-saves for this tab are encrypted with AES-256-GCM using a fresh IV on every write.'
                              : 'Add a passphrase to encrypt this mind map whenever it is saved as a .zenmind file.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {!activeTabEncrypted ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onEncryptActiveTab?.();
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                        >
                          <Lock size={12} />
                          <span>Encrypt This Map…</span>
                        </button>
                      ) : (
                        <>
                          {!activeTabLocked && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onChangePasswordActiveTab?.();
                                }}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition-colors cursor-pointer"
                              >
                                <KeyRound size={12} />
                                <span>Change Password…</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onLockActiveTab?.();
                                }}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:border-amber-300 hover:text-amber-700 transition-colors cursor-pointer"
                              >
                                <Lock size={12} />
                                <span>Lock Tab Now</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onRemovePasswordActiveTab?.();
                                }}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-red-200 text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                <LockOpen size={12} />
                                <span>Remove Encryption…</span>
                              </button>
                            </>
                          )}
                          {activeTabLocked && (
                            <span className="text-[11px] text-slate-500">
                              Unlock this tab on the canvas to change or remove its password.
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Encryption Preferences
                  </h4>
                  <div className="rounded-xl border border-slate-200 bg-white px-4">
                    <ToggleRow
                      id="setting-encrypt-default"
                      label="Encrypt new maps by default"
                      description="Prompt for a passphrase when saving an unencrypted map as .zenmind so new files are protected automatically."
                      checked={settings.encryptByDefault}
                      onChange={(encryptByDefault) => onUpdateSettings({ encryptByDefault })}
                    />

                    <div className="flex items-center justify-between gap-4 py-3 border-b border-slate-100">
                      <div>
                        <label htmlFor="setting-autolock" className="text-xs font-semibold text-slate-800 block">
                          Auto-lock encrypted tabs
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Clear the in-memory decryption key after inactivity and require passphrase re-entry.
                        </p>
                      </div>
                      <select
                        id="setting-autolock"
                        value={settings.autoLockMinutes}
                        onChange={(e) =>
                          onUpdateSettings({ autoLockMinutes: Number(e.target.value) as AutoLockMinutes })
                        }
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {AUTO_LOCK_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between gap-4 py-3">
                      <div>
                        <label htmlFor="setting-kdf-strength" className="text-xs font-semibold text-slate-800 block">
                          Key derivation strength
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Applied when creating or changing a map&apos;s password. Higher iterations slow offline guessing.
                        </p>
                      </div>
                      <select
                        id="setting-kdf-strength"
                        value={settings.kdfStrength}
                        onChange={(e) => onUpdateSettings({ kdfStrength: e.target.value as KdfStrength })}
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {KDF_STRENGTH_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3.5 text-[11px] text-emerald-900 flex items-start gap-2.5">
                  <ShieldCheck size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 leading-relaxed">
                    <div className="font-semibold">Zero-plaintext local storage &amp; post-quantum symmetric cipher</div>
                    <p className="text-emerald-800/90">
                      Encrypted files use native WebCrypto <strong>AES-256-GCM</strong> (128-bit post-quantum security
                      margin) with <strong>PBKDF2-SHA-512</strong>, authenticated header metadata (AAD), and a fresh
                      96-bit IV on every save. Decrypted contents of encrypted tabs are never written in plaintext to
                      browser session recovery or version snapshots.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {section === 'defaults' && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    New Mind Map Defaults
                  </h4>
                  <p className="text-[11px] text-slate-500 mb-3">
                    Applied whenever you create a new blank map. Existing maps keep their saved styles.
                  </p>

                  <div className="rounded-xl border border-slate-200 bg-white px-4">
                    <div className="flex items-center justify-between gap-4 py-3 border-b border-slate-100">
                      <div>
                        <label htmlFor="setting-default-layout" className="text-xs font-semibold text-slate-800 block">
                          Default layout structure
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Structure used for newly created blank maps.
                        </p>
                      </div>
                      <select
                        id="setting-default-layout"
                        value={settings.defaultLayout}
                        onChange={(e) => onUpdateSettings({ defaultLayout: e.target.value as LayoutType })}
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {LAYOUT_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="py-3 border-b border-slate-100">
                      <div className="text-xs font-semibold text-slate-800 mb-1">Default color theme</div>
                      <p className="text-[11px] text-slate-500 mb-2.5">
                        Color palette applied to new maps.
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {THEME_PRESETS.map((preset) => {
                          const selected = settings.defaultThemeId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => onUpdateSettings({ defaultThemeId: preset.id })}
                              className={cn(
                                'flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-all cursor-pointer',
                                selected
                                  ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-300'
                                  : 'border-slate-200 hover:border-slate-300 bg-white'
                              )}
                            >
                              <span
                                className="w-5 h-5 rounded-md border border-slate-300/70 flex items-center justify-center shrink-0"
                                style={{ backgroundColor: preset.previewBg }}
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full"
                                  style={{ backgroundColor: preset.previewColor }}
                                />
                              </span>
                              <span className="text-[11px] font-medium text-slate-700 truncate flex-1">
                                {preset.name}
                              </span>
                              {selected && <Check size={12} className="text-indigo-600 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 py-3 border-b border-slate-100">
                      <div>
                        <label htmlFor="setting-branch-style" className="text-xs font-semibold text-slate-800 block">
                          Default branch line style
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Curved, straight, or direct connectors between topics.
                        </p>
                      </div>
                      <select
                        id="setting-branch-style"
                        value={settings.defaultBranchLineStyle}
                        onChange={(e) =>
                          onUpdateSettings({ defaultBranchLineStyle: e.target.value as BranchLineStyle })
                        }
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {BRANCH_LINE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <ToggleRow
                      id="setting-rainbow-lines"
                      label="Enable rainbow branches by default"
                      description="Assign distinct accent colors to each main branch on newly created maps."
                      checked={settings.defaultRainbowLines}
                      onChange={(defaultRainbowLines) => onUpdateSettings({ defaultRainbowLines })}
                    />

                    <div className="flex items-center justify-between gap-4 py-3">
                      <div>
                        <label htmlFor="setting-startup-view" className="text-xs font-semibold text-slate-800 block">
                          Default workspace view on launch
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Choose which view opens when ZenMind starts.
                        </p>
                      </div>
                      <select
                        id="setting-startup-view"
                        value={settings.startupView}
                        onChange={(e) =>
                          onUpdateSettings({ startupView: e.target.value as StartupViewPreference })
                        }
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {STARTUP_VIEW_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === 'workspace' && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Topic Badges on Canvas
                  </h4>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Synced with the <strong>View &gt; Tags</strong> menu. Applies immediately to all open maps.
                  </p>
                  <div className="rounded-xl border border-slate-200 bg-white px-4">
                    <ToggleRow
                      id="setting-tag-quadrant"
                      label="Show Covey Quadrant badges (Q1–Q4)"
                      description="Display Urgent/Important quadrant markers on topics."
                      checked={settings.tagVisibility.quadrant}
                      onChange={(quadrant) =>
                        onUpdateSettings({ tagVisibility: { ...settings.tagVisibility, quadrant } })
                      }
                    />
                    <ToggleRow
                      id="setting-tag-date"
                      label="Show date badges"
                      description="Display start and due dates attached to tasks."
                      checked={settings.tagVisibility.date}
                      onChange={(date) =>
                        onUpdateSettings({ tagVisibility: { ...settings.tagVisibility, date } })
                      }
                    />
                    <ToggleRow
                      id="setting-tag-custom"
                      label="Show custom tags & callouts"
                      description="Display custom topic tags and callout pills."
                      checked={settings.tagVisibility.custom}
                      onChange={(custom) =>
                        onUpdateSettings({ tagVisibility: { ...settings.tagVisibility, custom } })
                      }
                    />
                    <ToggleRow
                      id="setting-tag-priority"
                      label="Show priority badges (P1–P5)"
                      description="Display priority icons on topics."
                      checked={settings.tagVisibility.priority}
                      onChange={(priority) =>
                        onUpdateSettings({ tagVisibility: { ...settings.tagVisibility, priority } })
                      }
                    />
                    <ToggleRow
                      id="setting-tag-progress"
                      label="Show task progress indicators"
                      description="Display completion checkboxes and progress pies."
                      checked={settings.tagVisibility.progress}
                      onChange={(progress) =>
                        onUpdateSettings({ tagVisibility: { ...settings.tagVisibility, progress } })
                      }
                    />
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Panels &amp; Ribbon
                  </h4>
                  <div className="rounded-xl border border-slate-200 bg-white px-4">
                    <ToggleRow
                      id="setting-ribbon-collapsed"
                      label="Collapse ribbon to tab names"
                      description="Maximizes canvas space (also toggleable via Ctrl+F1 or double-clicking a ribbon tab)."
                      checked={settings.ribbonCollapsed}
                      onChange={(ribbonCollapsed) => onUpdateSettings({ ribbonCollapsed })}
                    />
                    <ToggleRow
                      id="setting-start-inspector"
                      label="Open Format Inspector on launch"
                      description="Show the right-hand Format sidebar automatically on wider screens."
                      checked={settings.showInspectorOnStart}
                      onChange={(showInspectorOnStart) => onUpdateSettings({ showInspectorOnStart })}
                    />
                    <ToggleRow
                      id="setting-start-outline"
                      label="Open Outline Panel on launch"
                      description="Show the left-hand hierarchical Outline drawer when ZenMind starts."
                      checked={settings.showOutlineOnStart}
                      onChange={(showOutlineOnStart) => onUpdateSettings({ showOutlineOnStart })}
                    />
                    <ToggleRow
                      id="setting-start-minimap"
                      label="Show Navigator Mini-Map on launch"
                      description="Display the floating mini-map overview overlay by default."
                      checked={settings.showMiniMapOnStart}
                      onChange={(showMiniMapOnStart) => onUpdateSettings({ showMiniMapOnStart })}
                    />
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Canvas Navigation
                  </h4>
                  <div className="rounded-xl border border-slate-200 bg-white px-4">
                    <div className="flex items-center justify-between gap-4 py-3 border-b border-slate-100">
                      <div>
                        <label htmlFor="setting-mousewheel-action" className="text-xs font-semibold text-slate-800 block">
                          Mouse wheel behavior
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Applies immediately to all open maps.
                        </p>
                      </div>
                      <select
                        id="setting-mousewheel-action"
                        value={settings.mousewheelAction}
                        onChange={(e) =>
                          onUpdateSettings({ mousewheelAction: e.target.value as MousewheelAction })
                        }
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {MOUSEWHEEL_ACTION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between gap-4 py-3 border-b border-slate-100">
                      <div>
                        <label htmlFor="setting-zoom-step" className="text-xs font-semibold text-slate-800 block">
                          Zoom step sensitivity
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Amount to zoom per wheel notch or +/- click.
                        </p>
                      </div>
                      <select
                        id="setting-zoom-step"
                        value={settings.zoomStep}
                        onChange={(e) =>
                          onUpdateSettings({ zoomStep: Number(e.target.value) as ZoomStep })
                        }
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {ZOOM_STEP_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <ToggleRow
                      id="setting-reverse-scroll-zoom"
                      label="Scroll up to zoom in"
                      description="Invert scroll-to-zoom direction when zooming with the mouse wheel or Ctrl+scroll."
                      checked={settings.reverseScrollZoom}
                      onChange={(reverseScrollZoom) => onUpdateSettings({ reverseScrollZoom })}
                    />
                  </div>
                </div>
              </div>
            )}

            {section === 'keyboard' && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Keyboard &amp; Text Editing
                  </h4>
                  <div className="rounded-xl border border-slate-200 bg-white px-4">
                    <ToggleRow
                      id="setting-vim-mode"
                      label="Vim navigation mode"
                      description="Use h/j/k/l to navigate topics, o/O to insert child or sibling nodes, i/e to edit, x to delete, u to undo, and f to fit."
                      checked={settings.vimMode}
                      onChange={(vimMode) => onUpdateSettings({ vimMode })}
                    />
                    <ToggleRow
                      id="setting-inline-markdown"
                      label="Inline Markdown auto-formatting"
                      description="Automatically convert **bold**, *italic*, ~~strike~~, and `code` syntax when you finish editing a topic."
                      checked={settings.inlineMarkdownEnabled}
                      onChange={(inlineMarkdownEnabled) => onUpdateSettings({ inlineMarkdownEnabled })}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Keyboard Shortcuts Reference</div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      View all topic, document, navigation, and Vim shortcuts (or press <kbd className="px-1 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px]">?</kbd>).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenShortcuts();
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition-colors shrink-0 cursor-pointer"
                  >
                    <Keyboard size={13} />
                    <span>Open Shortcuts</span>
                  </button>
                </div>
              </div>
            )}

            {section === 'ai' && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    AI Copilot Configuration
                  </h4>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Provider</div>
                        <div className="font-semibold text-slate-800 mt-0.5">
                          {aiConfig?.provider === 'openai-compatible' ? 'OpenAI-Compatible' : 'Google Gemini'}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Model</div>
                        <div className="font-mono text-[11px] font-semibold text-slate-800 mt-0.5 truncate">
                          {aiConfig?.provider === 'openai-compatible'
                            ? aiConfig.openaiModel || 'gpt-4o-mini'
                            : aiConfig?.geminiModel || 'gemini-flash-latest'}
                        </div>
                      </div>
                    </div>

                    {aiConfig?.provider === 'openai-compatible' && (
                      <div className="text-[11px] text-slate-600">
                        <span className="font-semibold text-slate-700">Endpoint: </span>
                        <span className="font-mono">{aiConfig.openaiEndpoint}</span>
                      </div>
                    )}

                    <div className="text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-700">API Key: </span>
                      {(aiConfig?.provider === 'openai-compatible'
                        ? Boolean(aiConfig.openaiApiKey?.trim())
                        : Boolean(aiConfig?.geminiApiKey?.trim()))
                        ? 'Configured locally'
                        : 'Not set'}
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-500">
                        Edit provider, model, API key, or run a connection test in AI Copilot.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAIDialog();
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shrink-0 cursor-pointer"
                      >
                        <Sparkles size={13} />
                        <span>Configure AI</span>
                        <ExternalLink size={11} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === 'data' && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Export Defaults
                  </h4>
                  <div className="rounded-xl border border-slate-200 bg-white px-4">
                    <div className="flex items-center justify-between gap-4 py-3 border-b border-slate-100">
                      <div>
                        <label htmlFor="setting-export-format" className="text-xs font-semibold text-slate-800 block">
                          Default export format
                        </label>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Pre-selected format when opening the Export dialog.
                        </p>
                      </div>
                      <select
                        id="setting-export-format"
                        value={settings.defaultExportFormat}
                        onChange={(e) =>
                          onUpdateSettings({ defaultExportFormat: e.target.value as DefaultExportFormat })
                        }
                        className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {DEFAULT_EXPORT_FORMAT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <ToggleRow
                      id="setting-export-transparent"
                      label="Transparent background by default (PNG / PDF)"
                      description="Use a transparent canvas background for PNG and PDF exports when supported."
                      checked={settings.defaultExportTransparent}
                      onChange={(defaultExportTransparent) => onUpdateSettings({ defaultExportTransparent })}
                    />
                  </div>
                </div>

                {UpdateService.isSupported() && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Desktop Updates
                    </h4>
                    <div className="rounded-xl border border-slate-200 bg-white px-4">
                      <ToggleRow
                        id="setting-auto-updates"
                        label="Check for updates automatically on startup"
                        description="Checks signed GitHub Releases in the background when ZenMind launches."
                        checked={settings.autoCheckUpdates}
                        onChange={(autoCheckUpdates) => UpdateService.setAutoCheck(autoCheckUpdates)}
                      />

                      <div className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800">Manual update check</div>
                          <div role="status" aria-live="polite" className="text-[11px] text-slate-500 truncate mt-0.5">
                            {updateStatus.kind === 'idle' && `Installed version: v${APP_VERSION}`}
                            {updateStatus.kind === 'checking' && 'Checking for updates…'}
                            {updateStatus.kind === 'current' && `You're up to date (v${APP_VERSION}).`}
                            {updateStatus.kind === 'found' && `Version ${updateStatus.version} is available.`}
                            {updateStatus.kind === 'error' && (
                              <span className="text-red-600" title={updateStatus.message}>
                                Couldn't check for updates. Try again.
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleCheckForUpdates}
                          disabled={updateStatus.kind === 'checking'}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw size={12} className={updateStatus.kind === 'checking' ? 'animate-spin' : ''} />
                          <span>Check now</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Settings Backup
                  </h4>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[11px] text-slate-500 max-w-sm">
                      Transfer your ZenMind preferences between machines. Exported JSON excludes AI API keys and
                      passphrases.
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        ref={importInputRef}
                        type="file"
                        accept=".json,application/json"
                        className="hidden"
                        onChange={handleImportSettingsFile}
                      />
                      <button
                        type="button"
                        onClick={handleExportSettings}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition-colors cursor-pointer"
                      >
                        <Download size={12} />
                        <span>Export JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => importInputRef.current?.click()}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition-colors cursor-pointer"
                      >
                        <Upload size={12} />
                        <span>Import JSON</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Local Storage &amp; Cache
                  </h4>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total</div>
                        <div className="text-sm font-mono font-bold text-slate-800 mt-0.5">
                          {formatBytes(storageStats.totalBytes)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Snapshots ({storageStats.snapshotCount})
                        </div>
                        <div className="text-sm font-mono font-bold text-slate-800 mt-0.5">
                          {formatBytes(storageStats.snapshotsBytes)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Session</div>
                        <div className="text-sm font-mono font-bold text-slate-800 mt-0.5">
                          {formatBytes(storageStats.sessionBytes)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Templates</div>
                        <div className="text-sm font-mono font-bold text-slate-800 mt-0.5">
                          {formatBytes(storageStats.templatesBytes)}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        Clear cached data from local storage. Your saved mind map files on disk are never modified.
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleClearSessionCache}
                          disabled={storageStats.sessionBytes === 0}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:border-amber-300 hover:text-amber-700 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Trash2 size={12} />
                          <span>Clear Session</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleClearSnapshots}
                          disabled={storageStats.snapshotCount === 0}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-red-200 text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Trash2 size={12} />
                          <span>Clear Snapshots</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>Reset to Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
