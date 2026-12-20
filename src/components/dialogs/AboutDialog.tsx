import React, { useState } from 'react';
import {
  X,
  Info,
  Copy,
  Check,
  Sparkles,
  Cpu,
  ShieldCheck,
  Layers,
  RefreshCw,
} from 'lucide-react';
import pkg from '../../../package.json';
import { DesktopFileService } from '../../services/desktopFileService';
import { UpdateService } from '../../services/updateService';
import { UPDATE_FOUND_EVENT } from '../floating/UpdateBanner';
import { useDialogA11y } from '../../lib/useDialogA11y';
import { useSettings } from '../../lib/settings';
import logoUrl from '../../assets/zenmind-logo.svg';

export const APP_VERSION = pkg.version || '0.7.0';

interface AboutDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

const RELEASE_HIGHLIGHTS = [
  'Double-click a .zenmind file to open it in ZenMind; if ZenMind is already open, the map opens as a new tab',
  'Recent files on the File tab, and the window title shows the map you are working on, with a dot while it has unsaved changes',
  'Safer saving: a crash or power cut during a save can no longer leave a map file empty or cut short',
  'Version history is kept on disk, each map only shows its own snapshots, and failed saves explain why in plain words',
  'New Settings window (Ctrl+,) with all of your preferences in one place, plus settings backup and import',
  'Auto-save for .zenmind files in the desktop app, which pauses instead of overwriting a file changed elsewhere',
  'Protect a map with a password (AES-256-GCM), with optional automatic locking after inactivity',
  'Choose defaults for new maps, the startup view, mouse-wheel zoom, export format, and version history',
  "4 Quadrants view: sort topics by Stephen Covey's Urgent/Important matrix, drag them between quadrants, add items straight into a quadrant, and triage everything not yet sorted from a sidebar",
  'Mark any topic Urgent and/or Important, or pick Q1–Q4 directly, from the Format inspector or the right-click menu',
];

export const AboutDialog: React.FC<AboutDialogProps> = ({ isOpen, onClose }) => {
  const dialogRef = useDialogA11y<HTMLDivElement>(isOpen, onClose);
  const [copied, setCopied] = useState(false);
  const [settings] = useSettings();
  const autoCheck = settings.autoCheckUpdates;
  const [updateStatus, setUpdateStatus] = useState<
    { kind: 'idle' } | { kind: 'checking' } | { kind: 'current' } | { kind: 'found'; version: string } | { kind: 'error'; message: string }
  >({ kind: 'idle' });

  if (!isOpen) return null;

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

  const handleToggleAutoCheck = (enabled: boolean) => {
    UpdateService.setAutoCheck(enabled);
  };

  const isDesktop = DesktopFileService.isTauri();
  const runtimeLabel = isDesktop ? 'Tauri v3 Native Desktop' : 'Web Browser / PWA';
  const platformLabel =
    typeof navigator !== 'undefined'
      ? navigator.platform || navigator.userAgent.split(' ')[0] || 'Unknown'
      : 'Unknown';

  const handleCopyVersionInfo = async () => {
    const info = [
      `ZenMind v${APP_VERSION}`,
      `Runtime: ${runtimeLabel}`,
      `Platform: ${platformLabel}`,
      `License: ${pkg.license || 'MIT'}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(info);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard API is unavailable
    }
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
        aria-labelledby="about-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden"
      >
        {/* Header Banner */}
        <div className="relative px-6 py-5 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <img
              src={logoUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="w-14 h-14 -m-1 shrink-0 drop-shadow-lg"
            />
            <div>
              <div className="flex items-center gap-2">
                <h3 id="about-dialog-title" className="text-lg font-bold tracking-tight">
                  ZenMind
                </h3>
                <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded-full bg-indigo-500/30 border border-indigo-400/40 text-indigo-200">
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Local-first, open-source visual thinking &amp; mind mapping studio
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close About dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-600">
          {/* Environment & Build Metadata Grid */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Info size={11} className="text-indigo-500" />
                <span>Version</span>
              </div>
              <span className="text-sm font-mono font-bold text-slate-800">v{APP_VERSION}</span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Cpu size={11} className="text-sky-500" />
                <span>Runtime</span>
              </div>
              <span className="text-xs font-semibold text-slate-800 truncate" title={runtimeLabel}>
                {isDesktop ? 'Tauri Desktop' : 'Web App'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <ShieldCheck size={11} className="text-emerald-500" />
                <span>License</span>
              </div>
              <span className="text-xs font-semibold text-slate-800">{pkg.license || 'MIT'} Open Source</span>
            </div>
          </div>

          {/* Updates (desktop only) */}
          {UpdateService.isSupported() && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Updates</span>
                  <span role="status" aria-live="polite" className="text-xs text-slate-700 block truncate">
                    {updateStatus.kind === 'checking' && 'Checking for updates…'}
                    {updateStatus.kind === 'current' && `You're up to date (v${APP_VERSION}).`}
                    {updateStatus.kind === 'found' && `Version ${updateStatus.version} is available. See the notice below.`}
                    {updateStatus.kind === 'error' && (
                      <span className="text-red-600" title={updateStatus.message}>
                        Couldn't check for updates. Try again.
                      </span>
                    )}
                    {updateStatus.kind === 'idle' && `ZenMind v${APP_VERSION}`}
                  </span>
                </div>
                <button
                  onClick={handleCheckForUpdates}
                  disabled={updateStatus.kind === 'checking'}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 font-semibold text-slate-700 shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={12} className={updateStatus.kind === 'checking' ? 'animate-spin' : ''} />
                  Check for updates
                </button>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoCheck}
                  onChange={(e) => handleToggleAutoCheck(e.target.checked)}
                  className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                />
                Check for updates automatically when ZenMind starts
              </label>
            </div>
          )}

          {/* What's in this release */}
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-900 mb-2.5 flex items-center gap-1.5">
              <Sparkles size={13} className="text-indigo-600" />
              {/* Highlights cover the minor release (0.4.x), so a patch doesn't make them look stale */}
              <span>What&apos;s New in v{APP_VERSION.split('.').slice(0, 2).join('.')}</span>
            </h4>
            <ul className="space-y-1.5 text-[11px] text-slate-700">
              {RELEASE_HIGHLIGHTS.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Credits & Architecture */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
                <Layers size={15} />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  Maintained by KYBT Consulting
                </div>
                <div className="text-[11px] text-slate-500">
                  Built with React 19, TypeScript, Tailwind CSS &amp; Tauri
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyVersionInfo}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer shadow-2xs"
              title="Copy version and environment details to clipboard"
            >
              {copied ? (
                <>
                  <Check size={12} className="text-emerald-600" />
                  <span className="text-emerald-700 font-semibold">Copied</span>
                </>
              ) : (
                <>
                  <Copy size={12} className="text-slate-500" />
                  <span>Copy Info</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span>Platform: {platformLabel}</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
