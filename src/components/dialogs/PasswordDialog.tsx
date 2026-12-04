import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Lock,
  LockOpen,
  KeyRound,
  Eye,
  EyeOff,
  AlertTriangle,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { useDialogA11y } from '../../lib/useDialogA11y';
import { evaluatePasswordStrength } from '../../lib/fileCrypto';
import { cn } from '../../lib/utils';

export type PasswordDialogMode = 'unlock' | 'set' | 'change' | 'remove';

interface PasswordDialogProps {
  isOpen: boolean;
  mode: PasswordDialogMode;
  docTitle: string;
  /** When true in 'set' mode (e.g. triggered by encryptByDefault on Save), offers a "Save Unencrypted" escape hatch. */
  allowSkipEncrypt?: boolean;
  /** Return null on success, or an error string to display inline. */
  onSubmit: (password: string) => Promise<string | null>;
  onSkipEncrypt?: () => void;
  onClose: () => void;
}

export const PasswordDialog: React.FC<PasswordDialogProps> = ({
  isOpen,
  mode,
  docTitle,
  allowSkipEncrypt = false,
  onSubmit,
  onSkipEncrypt,
  onClose,
}) => {
  const dialogRef = useDialogA11y<HTMLDivElement>(isOpen, onClose);
  const inputRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
    setBusy(false);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [isOpen, mode, docTitle]);

  if (!isOpen) return null;

  const needsConfirmation = mode === 'set' || mode === 'change';
  const strength = needsConfirmation ? evaluatePasswordStrength(password) : { score: 0 as const, label: '' };

  const title =
    mode === 'unlock'
      ? 'Unlock Encrypted Mind Map'
      : mode === 'set'
      ? 'Encrypt Mind Map with Password'
      : mode === 'change'
      ? 'Change Map Password'
      : 'Remove Password Protection';

  const subtitle =
    mode === 'unlock'
      ? `Enter the password to decrypt "${docTitle}".`
      : mode === 'set'
      ? `Protect "${docTitle}" with AES-256-GCM encryption when saved as .zenmind.`
      : mode === 'change'
      ? `Set a new passphrase for "${docTitle}". A fresh salt and key will be generated.`
      : `Remove encryption from "${docTitle}" so future saves are written as standard plaintext .zenmind JSON.`;

  const submitLabel =
    mode === 'unlock'
      ? 'Unlock'
      : mode === 'set'
      ? 'Encrypt & Save'
      : mode === 'change'
      ? 'Update Password'
      : 'Remove Encryption';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    if (mode !== 'remove') {
      if (!password) {
        setError('Please enter a password.');
        return;
      }
      if (needsConfirmation) {
        if (password.length < 6) {
          setError('Use at least 6 characters for your password.');
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
      }
    }

    setError(null);
    setBusy(true);
    try {
      const errMsg = await onSubmit(password);
      if (errMsg) {
        setError(errMsg);
      } else {
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err: any) {
      setError(err?.message || 'Operation failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const HeaderIcon = mode === 'change' ? KeyRound : mode === 'remove' ? LockOpen : Lock;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4 animate-in fade-in duration-150"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="password-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={cn(
                'w-9 h-9 rounded-lg flex items-center justify-center shrink-0',
                mode === 'remove'
                  ? 'bg-red-50 text-red-600 border border-red-200'
                  : 'bg-indigo-600 text-white shadow-xs'
              )}
            >
              <HeaderIcon size={17} />
            </div>
            <div>
              <h3 id="password-dialog-title" className="text-sm font-bold text-slate-800">
                {title}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X size={15} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {mode !== 'remove' && (
            <>
              <div>
                <label htmlFor="zenmind-password-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {mode === 'change' ? 'New Password' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    ref={inputRef}
                    id="zenmind-password-input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'unlock' ? 'current-password' : 'new-password'}
                    value={password}
                    disabled={busy}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={mode === 'unlock' ? 'Enter map password' : 'Enter a strong passphrase'}
                    className="w-full pr-9 pl-3 py-2 text-xs text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>

                {needsConfirmation && strength.score > 0 && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 flex gap-1 h-1.5">
                      {[1, 2, 3].map((step) => (
                        <div
                          key={step}
                          className={cn(
                            'flex-1 rounded-full transition-colors',
                            strength.score >= step
                              ? strength.score === 1
                                ? 'bg-red-500'
                                : strength.score === 2
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                              : 'bg-slate-200'
                          )}
                        />
                      ))}
                    </div>
                    <span
                      className={cn(
                        'text-[10px] font-semibold',
                        strength.score === 1 && 'text-red-600',
                        strength.score === 2 && 'text-amber-600',
                        strength.score === 3 && 'text-emerald-600'
                      )}
                    >
                      {strength.label}
                    </span>
                  </div>
                )}
              </div>

              {needsConfirmation && (
                <div>
                  <label
                    htmlFor="zenmind-password-confirm"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="zenmind-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    disabled={busy}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Re-enter password"
                    className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50"
                  />
                </div>
              )}

              {needsConfirmation && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 flex items-start gap-2">
                  <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>No password recovery:</strong> ZenMind never stores or transmits your passphrase. If you
                    forget it, the encrypted file cannot be recovered.
                  </span>
                </div>
              )}
            </>
          )}

          {mode === 'remove' && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3.5 text-[11px] text-red-900 flex items-start gap-2.5">
              <ShieldAlert size={15} className="text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">This map will be saved unencrypted</div>
                <p>
                  Removing the password will rewrite the file as standard readable JSON on save and re-enable local
                  version snapshots.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-[11px] font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2">
            {mode === 'set' && allowSkipEncrypt && onSkipEncrypt && (
              <button
                type="button"
                disabled={busy}
                onClick={onSkipEncrypt}
                className="mr-auto px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
              >
                Save Unencrypted
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={busy}
              className={cn(
                'flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-60',
                mode === 'remove'
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              )}
            >
              {busy && <Loader2 size={13} className="animate-spin" />}
              <span>{busy ? 'Working…' : submitLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
