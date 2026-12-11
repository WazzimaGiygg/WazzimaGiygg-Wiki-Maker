import React from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  type TotpSetupResult,
  type TotpStatusResult,
  TotpClientError,
  requestTotpSetup,
  submitTotpEnrollment,
  submitTotpVerification,
} from '../lib/totpClient';

export type TotpGateModalMode =
  | 'checking'
  | 'setup-required'
  | 'verify-required'
  | 'error';

interface GoogleAuthenticatorModalProps {
  authUser: User;
  mode: TotpGateModalMode;
  isExistingAccountWithout2fa: boolean;
  statusError: string | null;
  onRetryStatus: () => void;
  onSwitchToVerifyRequired: () => void;
  onSwitchToSetupRequired: () => void;
  onVerified: (status: TotpStatusResult) => Promise<void>;
  onCancelSignOut: () => Promise<void>;
}

export const GoogleAuthenticatorModal: React.FC<GoogleAuthenticatorModalProps> = ({
  authUser,
  mode,
  isExistingAccountWithout2fa,
  statusError,
  onRetryStatus,
  onSwitchToVerifyRequired,
  onSwitchToSetupRequired,
  onVerified,
  onCancelSignOut,
}) => {
  const [setupData, setSetupData] = React.useState<TotpSetupResult | null>(null);
  const [setupLoading, setSetupLoading] = React.useState(false);
  const [setupError, setSetupError] = React.useState<string | null>(null);
  const [codeInput, setCodeInput] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [copiedKey, setCopiedKey] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  const loadQrSetup = React.useCallback(async () => {
    setSetupLoading(true);
    setSetupError(null);
    setFormError(null);
    try {
      const nextSetup = await requestTotpSetup(authUser);
      setSetupData(nextSetup);
    } catch (error) {
      if (error instanceof TotpClientError && error.code === 'ALREADY_ENROLLED') {
        onSwitchToVerifyRequired();
        return;
      }
      setSetupError(
        error instanceof Error
          ? error.message
          : 'Unable to generate your Google Authenticator QR code right now.'
      );
    } finally {
      setSetupLoading(false);
    }
  }, [authUser, onSwitchToVerifyRequired]);

  React.useEffect(() => {
    setCodeInput('');
    setFormError(null);
    setCopiedKey(false);
    if (mode === 'setup-required') {
      void loadQrSetup();
    } else {
      setSetupData(null);
      setSetupError(null);
    }
  }, [mode, authUser.uid, loadQrSetup]);

  React.useEffect(() => {
    if (mode === 'verify-required' || (mode === 'setup-required' && setupData)) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [mode, setupData]);

  const handleCopyManualKey = async () => {
    if (!setupData?.secret) return;
    try {
      await navigator.clipboard.writeText(setupData.secret);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2500);
    } catch {
      setFormError('Could not copy automatically. Please type the setup key manually.');
    }
  };

  const handleCancelClick = async () => {
    if (signingOut || submitting) return;
    setSigningOut(true);
    try {
      await onCancelSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  const handleCodeChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D+/g, '').slice(0, 6);
    setCodeInput(digitsOnly);
    if (formError) {
      setFormError(null);
    }
  };

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupData || submitting || signingOut) return;
    if (codeInput.length !== 6) {
      setFormError('Enter the 6-digit code shown in Google Authenticator.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const status = await submitTotpEnrollment(authUser, setupData.setupToken, codeInput);
      await onVerified(status);
    } catch (error) {
      if (error instanceof TotpClientError) {
        if (error.code === 'ALREADY_ENROLLED') {
          onSwitchToVerifyRequired();
          return;
        }
        if (error.code === 'SETUP_EXPIRED' || error.code === 'INVALID_SETUP_TOKEN') {
          setFormError(`${error.message} Generating a fresh QR code...`);
          void loadQrSetup();
          return;
        }
      }
      setFormError(
        error instanceof Error
          ? error.message
          : 'Unable to activate Google Authenticator. Check the 6-digit code and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || signingOut) return;
    if (codeInput.length !== 6) {
      setFormError('Enter the 6-digit code from Google Authenticator.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const status = await submitTotpVerification(authUser, codeInput);
      await onVerified(status);
    } catch (error) {
      if (error instanceof TotpClientError && error.code === 'TOTP_NOT_ENROLLED') {
        onSwitchToSetupRequired();
        return;
      }
      setFormError(
        error instanceof Error
          ? error.message
          : 'Verification failed. Check your Google Authenticator code and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const accountSummary = authUser.displayName
    ? `${authUser.displayName} (${authUser.email || authUser.uid})`
    : authUser.email || authUser.uid;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-authenticator-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0b0f17] flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-700/10 dark:bg-blue-500/15 border border-blue-700/20 dark:border-blue-400/25 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-mono uppercase tracking-wider text-blue-700 dark:text-blue-400">
                Mandatory Two-Factor Login
              </p>
              <h2
                id="google-authenticator-modal-title"
                className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug"
              >
                {mode === 'checking'
                  ? 'Checking Google Authenticator'
                  : mode === 'error'
                  ? 'Google Authenticator Check Required'
                  : mode === 'setup-required'
                  ? 'Activate Google Authenticator'
                  : 'Enter Google Authenticator Code'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                Signed in with Google as <span className="font-medium text-slate-800 dark:text-slate-200">{accountSummary}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {mode === 'checking' && (
            <div className="py-6 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-blue-700 dark:text-blue-400" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Verifying your two-factor authentication status...
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Your wiki session remains locked until Google Authenticator verification completes.
                </p>
              </div>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleCancelClick()}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cancel &amp; Sign Out</span>
              </button>
            </div>
          )}

          {mode === 'error' && (
            <div className="space-y-4">
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 flex items-start gap-2.5 text-xs text-red-800 dark:text-red-300"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">Unable to complete security check</p>
                  <p>{statusError || 'Could not reach the Google Authenticator verification service.'}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => void handleCancelClick()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cancel &amp; Sign Out</span>
                </button>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={onRetryStatus}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Check</span>
                </button>
              </div>
            </div>
          )}

          {mode === 'setup-required' && (
            <div className="space-y-4">
              {isExistingAccountWithout2fa ? (
                <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                  <div>
                    <p className="font-semibold">Google Authenticator required for your existing account</p>
                    <p className="mt-0.5">
                      Your account signed in without Google Authenticator configured. Link Google
                      Authenticator below and enter a 6-digit verification code to unlock your login.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
                  <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
                  <div>
                    <p className="font-semibold">Required setup for new accounts</p>
                    <p className="mt-0.5">
                      Every collaborator must activate Google Authenticator before entering the wiki.
                      Scan the QR code in the Google Authenticator app and confirm with the 6-digit code.
                    </p>
                  </div>
                </div>
              )}

              {setupError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300 flex items-center justify-between gap-3"
                >
                  <span>{setupError}</span>
                  <button
                    type="button"
                    onClick={() => void loadQrSetup()}
                    className="px-2.5 py-1 rounded-md border border-red-300 dark:border-red-800 font-medium hover:bg-red-100 dark:hover:bg-red-900/40 shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {setupLoading && !setupData ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-700 dark:text-blue-400" />
                  <span>Generating your unique Google Authenticator QR code...</span>
                </div>
              ) : setupData ? (
                <form onSubmit={(e) => void handleEnrollSubmit(e)} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-center p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17]">
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200 mx-auto sm:mx-0 shadow-xs">
                      <img
                        src={setupData.qrDataUrl}
                        alt="Google Authenticator QR code"
                        className="w-40 h-40 block"
                      />
                    </div>

                    <div className="space-y-3 min-w-0">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          1. Scan with Google Authenticator
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          Open Google Authenticator on your phone, tap <strong>+</strong>, and choose{' '}
                          <strong>Scan a QR code</strong>.
                        </p>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
                            <KeyRound className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                            <span>Or enter setup key manually</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyManualKey()}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {copiedKey ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy key</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] font-mono text-[11px] tracking-wider text-slate-900 dark:text-slate-100 break-all select-all">
                          {setupData.manualKeyFormatted}
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          Issuer: {setupData.issuer} · Account: {setupData.accountLabel}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="totp-enroll-code"
                      className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      2. Enter the 6-digit code generated by Google Authenticator
                    </label>
                    <input
                      ref={inputRef}
                      id="totp-enroll-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]*"
                      maxLength={6}
                      required
                      disabled={submitting || signingOut}
                      value={codeInput}
                      onChange={(e) => handleCodeChange(e.target.value)}
                      placeholder="000000"
                      className="w-full px-3.5 py-2.5 text-center font-mono text-xl tracking-[0.45em] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-700/25 focus:border-blue-700 disabled:opacity-50"
                    />
                  </div>

                  {formError && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300"
                    >
                      {formError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submitting || signingOut}
                        onClick={() => void handleCancelClick()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Cancel &amp; Sign Out</span>
                      </button>
                      <button
                        type="button"
                        disabled={setupLoading || submitting || signingOut}
                        onClick={() => void loadQrSetup()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${setupLoading ? 'animate-spin' : ''}`} />
                        <span>New QR</span>
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || signingOut || codeInput.length !== 6}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Activate &amp; Complete Sign In</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleCancelClick()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Cancel &amp; Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === 'verify-required' && (
            <form onSubmit={(e) => void handleVerifySubmit(e)} className="space-y-4">
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
                <p>
                  Open <strong>Google Authenticator</strong> and enter the current 6-digit
                  verification code for your account to unlock this login session.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="totp-verify-code"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Google Authenticator 6-digit code
                </label>
                <input
                  ref={inputRef}
                  id="totp-verify-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={6}
                  required
                  disabled={submitting || signingOut}
                  value={codeInput}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  placeholder="000000"
                  className="w-full px-3.5 py-2.5 text-center font-mono text-xl tracking-[0.45em] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-700/25 focus:border-blue-700 disabled:opacity-50"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300"
                >
                  {formError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={submitting || signingOut}
                  onClick={() => void handleCancelClick()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cancel &amp; Sign Out</span>
                </button>

                <button
                  type="submit"
                  disabled={submitting || signingOut || codeInput.length !== 6}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Verify &amp; Sign In</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
