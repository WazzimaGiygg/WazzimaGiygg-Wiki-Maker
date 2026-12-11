import React from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { formatRelativeTime } from '../lib/markdownUtils';
import {
  type AccountTrustProfile,
  refreshUserVerificationStatus,
  resendUserVerificationEmail,
  submitVerificationRequest,
} from '../lib/verificationService';
import { type AccountVerification, VALIDATION_LIMITS } from '../types/wiki';
import { VerificationBadge } from './VerificationBadge';

interface AccountVerificationPanelProps {
  user: User;
  displayName: string;
  trustProfile: AccountTrustProfile;
  verification: AccountVerification | null;
  totpStatus?: {
    enrolled: boolean;
    enrolledAt: string | null;
    lastVerifiedAt: string | null;
  } | null;
  isBlocked: boolean;
  onVerificationUpdated: (record: AccountVerification) => void;
  onEmailStatusRefreshed: (emailVerified: boolean) => void;
  onSelectPage: (slug: string) => void;
}

export const AccountVerificationPanel: React.FC<AccountVerificationPanelProps> = ({
  user,
  displayName,
  trustProfile,
  verification,
  totpStatus,
  isBlocked,
  onVerificationUpdated,
  onEmailStatusRefreshed,
  onSelectPage,
}) => {
  const [requestNote, setRequestNote] = React.useState(verification?.requestNote ?? '');
  const [evidenceRef, setEvidenceRef] = React.useState(verification?.evidenceRef ?? '');
  const [showRequestForm, setShowRequestForm] = React.useState(false);

  const [sendingEmail, setSendingEmail] = React.useState(false);
  const [refreshingEmail, setRefreshingEmail] = React.useState(false);
  const [submittingRequest, setSubmittingRequest] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setRequestNote(verification?.requestNote ?? '');
    setEvidenceRef(verification?.evidenceRef ?? '');
  }, [verification?.requestNote, verification?.evidenceRef]);

  const handleResendEmail = async () => {
    setSendingEmail(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await resendUserVerificationEmail(user);
      setFeedback(
        `Verification email sent to ${user.email || 'your account email'}. Check your inbox or spam folder, then click "Refresh status".`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to send verification email right now.'
      );
    } finally {
      setSendingEmail(false);
    }
  };

  const handleRefreshEmail = async () => {
    setRefreshingEmail(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await refreshUserVerificationStatus(user);
      onEmailStatusRefreshed(res.emailVerified);
      setFeedback(
        res.emailVerified
          ? 'Email confirmation detected! Full editing and verification capabilities are now active.'
          : 'Email is still marked unverified by Firebase Auth. Open the link in your inbox and try refreshing again.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to refresh authentication status.'
      );
    } finally {
      setRefreshingEmail(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingRequest(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const updated = await submitVerificationRequest({
        user,
        displayName,
        requestNote,
        evidenceRef,
      });
      onVerificationUpdated(updated);
      setShowRequestForm(false);
      setFeedback(
        'Your verification request was submitted for administrator and bureaucrat review.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to submit verification request.'
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  const canSubmitRequest =
    user.emailVerified &&
    !isBlocked &&
    verification?.status !== 'verified' &&
    verification?.status !== 'revoked';

  const { autoconfirmed } = trustProfile;

  const renderEvidenceLink = (rawRef: string) => {
    if (!rawRef) return null;
    if (/^https?:\/\//i.test(rawRef)) {
      return (
        <a
          href={rawRef}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-mono text-blue-700 dark:text-blue-400 hover:underline break-all"
        >
          <span>{rawRef}</span>
          <ExternalLink className="w-3 h-3 shrink-0" />
        </a>
      );
    }
    const cleanSlug = rawRef.replace(/^:/, '');
    return (
      <button
        type="button"
        onClick={() => onSelectPage(cleanSlug)}
        className="font-mono text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
      >
        :{cleanSlug}
      </button>
    );
  };

  return (
    <section
      aria-label="Account verification and trust status"
      className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4 print:hidden"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
            <span>Account Verification &amp; Trust Tier</span>
          </div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            Collaborator Verification Status
          </h2>
        </div>

        <VerificationBadge profile={trustProfile} />
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {/* 4-Step Verification Checklist Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* Step 1: Email Confirmation */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <Mail className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              <span>1. Email Verification</span>
            </span>
            {user.emailVerified ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Confirmed</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Pending</span>
              </span>
            )}
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {user.emailVerified
              ? `Address ${user.email ?? ''} is confirmed in Firebase Auth (stored isolated per LGPD Art. 46 & GDPR Art. 25, never publicly exposed).`
              : 'Confirm your email address under our data-minimization and accountability rule (LGPD Art. 6 / GDPR Art. 5) to unlock editing and verification requests.'}
          </p>

          {!user.emailVerified && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={sendingEmail}
                onClick={() => void handleResendEmail()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                {sendingEmail ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Send className="w-3 h-3" />
                )}
                <span>Send verification email</span>
              </button>
              <button
                type="button"
                disabled={refreshingEmail}
                onClick={() => void handleRefreshEmail()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${refreshingEmail ? 'animate-spin' : ''}`} />
                <span>Refresh status</span>
              </button>
            </div>
          )}
        </div>

        {/* Step 2: Google Authenticator (2FA) */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <Smartphone className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              <span>2. Google Authenticator</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{totpStatus?.enrolled === false ? 'Pending' : 'Active'}</span>
            </span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Google Authenticator (TOTP 2FA) is mandatory on every sign-in for both new and existing
            collaborator accounts.
          </p>

          <div className="space-y-1 text-[11px] font-mono text-slate-600 dark:text-slate-400">
            <div className="flex items-center justify-between">
              <span>Login enforcement</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Enforced</span>
            </div>
            {totpStatus?.lastVerifiedAt && (
              <div className="flex items-center justify-between gap-2">
                <span>Session verified</span>
                <span className="truncate">
                  {Number.isNaN(Date.parse(totpStatus.lastVerifiedAt))
                    ? totpStatus.lastVerifiedAt
                    : new Date(totpStatus.lastVerifiedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Step 3: Autoconfirmed Progress */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              <span>3. Autoconfirmed</span>
            </span>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-300">
              {autoconfirmed.percent}%
            </span>
          </div>

          <div className="h-1.5 w-full rounded-md bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                autoconfirmed.isAutoconfirmed ? 'bg-teal-600 dark:bg-teal-500' : 'bg-blue-700'
              }`}
              style={{ width: `${autoconfirmed.percent}%` }}
            />
          </div>

          <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
              <span>Account age</span>
              <span>
                {autoconfirmed.ageDays} / {autoconfirmed.requiredAgeDays} days
              </span>
            </div>
            <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
              <span>Tracked edits</span>
              <span>
                {autoconfirmed.editCount} / {autoconfirmed.requiredEdits} edits
              </span>
            </div>
          </div>
        </div>

        {/* Step 4: Official / Governance Badge */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <BadgeCheck className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              <span>4. Official / Trusted</span>
            </span>
            {verification?.status === 'verified' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <BadgeCheck className="w-3.5 h-3.5" />
                <span>Verified</span>
              </span>
            ) : verification?.status === 'pending' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                <Clock className="w-3.5 h-3.5" />
                <span>In Review</span>
              </span>
            ) : verification?.status === 'rejected' || verification?.status === 'revoked' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 dark:text-red-400">
                <XCircle className="w-3.5 h-3.5" />
                <span className="capitalize">{verification.status}</span>
              </span>
            ) : (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Optional</span>
            )}
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {verification?.status === 'verified'
              ? `Verified as "${verification.badgeLabel || verification.tier}" by ${
                  verification.reviewedByName || 'Wiki Governance'
                }.`
              : verification?.status === 'pending'
              ? `Request submitted ${formatRelativeTime(
                  verification.requestedAt
                )}. Awaiting Administrator or Bureaucrat confirmation.`
              : verification?.status === 'rejected'
              ? 'Your previous verification request was declined. Review the feedback below before resubmitting.'
              : verification?.status === 'revoked'
              ? 'Verification was revoked by wiki governance.'
              : 'Request a Trusted Editor or Official Account verification badge for institutional or notable identity.'}
          </p>

          {canSubmitRequest && (
            <button
              type="button"
              onClick={() => setShowRequestForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <BadgeCheck className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              <span>
                {showRequestForm
                  ? 'Hide verification form'
                  : verification?.status === 'pending'
                  ? 'Update pending request'
                  : verification?.status === 'rejected'
                  ? 'Resubmit verification request'
                  : 'Request verification badge'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Existing Review / Request Metadata Details */}
      {verification && (verification.reviewNote || verification.evidenceRef) && !showRequestForm && (
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] space-y-1.5 text-xs">
          {verification.reviewNote && (
            <div className="text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Governance review note:
              </span>{' '}
              {verification.reviewNote}
            </div>
          )}
          {verification.evidenceRef && (
            <div className="text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                Submitted reference:
              </span>
              {renderEvidenceLink(verification.evidenceRef)}
            </div>
          )}
        </div>
      )}

      {/* Self-service Verification Request Form */}
      {showRequestForm && canSubmitRequest && (
        <form
          onSubmit={(e) => void handleSubmitRequest(e)}
          className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] space-y-3"
        >
          <div className="space-y-1">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Request Official or Trusted Account Verification
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Per LGPD Art. 6 (III) &amp; GDPR Art. 5(1)(c) (data minimization), provide only public
              editorial affiliation or reference URLs. Never upload government IDs, sensitive
              documents, passwords, or private contact records; verified badge status can be erased
              via the LGPD/GDPR portal at any time.
            </p>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="verification-request-note"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Reason / affiliation summary
            </label>
            <textarea
              id="verification-request-note"
              required
              minLength={10}
              maxLength={VALIDATION_LIMITS.VERIFICATION_REQUEST_NOTE_MAX_LENGTH}
              rows={3}
              value={requestNote}
              onChange={(e) => setRequestNote(e.target.value)}
              placeholder="Describe your editorial role, institutional affiliation, or public project ownership..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="verification-evidence-ref"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Public verification link or wiki page slug (optional)
            </label>
            <input
              id="verification-evidence-ref"
              type="text"
              maxLength={VALIDATION_LIMITS.VERIFICATION_EVIDENCE_REF_MAX_LENGTH}
              value={evidenceRef}
              onChange={(e) => setEvidenceRef(e.target.value)}
              placeholder="https://example.org/team or :project-dossier"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowRequestForm(false)}
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingRequest || requestNote.trim().length < 10}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {submittingRequest && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Submit Verification Request</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
