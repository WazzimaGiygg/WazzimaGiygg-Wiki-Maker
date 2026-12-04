import React from 'react';
import type { User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Lock,
  Mail,
  Scale,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { fetchMyLgpdRequests, submitLgpdRequest } from '../lib/adminGovernanceService';
import { DOSSIER_PAGE_SLUG, DOSSIER_PAGE_TITLE } from '../lib/dossierArticle';
import { db } from '../lib/firebase';
import { LEGAL_GOVERNANCE } from '../lib/legalConfig';
import { formatRelativeTime } from '../lib/markdownUtils';
import { fetchUserEdits } from '../lib/wikiService';
import {
  type CollaboratorProfile,
  type LgpdRequest,
  type LgpdRequestStatus,
  type LgpdRequestType,
  VALIDATION_LIMITS,
  type WikiPage,
} from '../types/wiki';

export type LegalSectionTab = 'privacy' | 'terms';

interface LegalComplianceViewProps {
  section: LegalSectionTab;
  user: User | null;
  collaboratorProfile: CollaboratorProfile | null;
  userPages: WikiPage[];
  onSwitchSection: (section: LegalSectionTab) => void;
  onSelectPage: (slug: string) => void;
  onOpenComparison?: () => void;
  onSignIn: () => void;
}

const LGPD_STATUS_STYLE: Record<LgpdRequestStatus, string> = {
  pending:
    'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300',
  'in-review':
    'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/35 text-blue-800 dark:text-blue-300',
  completed:
    'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300',
  rejected:
    'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300',
};

const LGPD_TYPE_LABELS: Record<LgpdRequestType, string> = {
  anonymize: 'Anonymize + Erase PII',
  purge: 'Complete Account & Content Purge',
  access: 'Data Access / Export Verification',
  correction: 'Personal Data Correction',
};

export const LegalComplianceView: React.FC<LegalComplianceViewProps> = ({
  section,
  user,
  collaboratorProfile,
  userPages,
  onSwitchSection,
  onSelectPage,
  onOpenComparison,
  onSignIn,
}) => {
  const [exporting, setExporting] = React.useState(false);
  const [exportDone, setExportDone] = React.useState(false);

  const [myRequests, setMyRequests] = React.useState<LgpdRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = React.useState(false);
  const [requestType, setRequestType] = React.useState<LgpdRequestType>('anonymize');
  const [requestDetails, setRequestDetails] = React.useState('');
  const [submittingRequest, setSubmittingRequest] = React.useState(false);
  const [requestSuccess, setRequestSuccess] = React.useState<string | null>(null);
  const [requestError, setRequestError] = React.useState<string | null>(null);

  const loadMyRequests = React.useCallback(async () => {
    if (!user) {
      setMyRequests([]);
      return;
    }
    setLoadingRequests(true);
    try {
      const items = await fetchMyLgpdRequests(user.uid);
      setMyRequests(items);
    } catch {
      // Ignore silent read failures for unverified or offline sessions
    } finally {
      setLoadingRequests(false);
    }
  }, [user]);

  React.useEffect(() => {
    void loadMyRequests();
  }, [loadMyRequests]);

  const handleSubmitLgpdRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !requestDetails.trim()) return;
    setSubmittingRequest(true);
    setRequestError(null);
    setRequestSuccess(null);
    try {
      const requesterName =
        collaboratorProfile?.displayName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Collaborator';
      await submitLgpdRequest({
        requesterUid: user.uid,
        requesterName,
        requestType,
        details: requestDetails,
      });
      setRequestDetails('');
      setRequestSuccess(
        `Formal LGPD / GDPR request submitted to the DPO & Bureaucrats queue (SLA: ${LEGAL_GOVERNANCE.responseDeadline}). Track its status below.`
      );
      await loadMyRequests();
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Failed to submit LGPD/GDPR request.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleExportMyData = async () => {
    if (!user) return;
    setExporting(true);
    setExportDone(false);
    try {
      const [privateSnap, edits] = await Promise.all([
        getDoc(doc(db, 'users', user.uid, 'private', 'info')),
        fetchUserEdits(user.uid, user.uid),
      ]);

      const payload = {
        exportedAt: new Date().toISOString(),
        platform: LEGAL_GOVERNANCE.siteName,
        canonicalUrl: LEGAL_GOVERNANCE.siteUrl,
        legalFramework: [
          LEGAL_GOVERNANCE.lgpdLaw,
          LEGAL_GOVERNANCE.marcoCivilLaw,
          LEGAL_GOVERNANCE.gdprLaw,
          LEGAL_GOVERNANCE.ePrivacyLaw,
          LEGAL_GOVERNANCE.ecaLaw,
        ],
        responseDeadline: LEGAL_GOVERNANCE.responseDeadline,
        supervisoryAuthorities: LEGAL_GOVERNANCE.supervisoryAuthorities,
        dpo: {
          name: LEGAL_GOVERNANCE.dpoName,
          email: LEGAL_GOVERNANCE.dpoEmail,
        },
        account: {
          uid: user.uid,
          displayName: user.displayName ?? collaboratorProfile?.displayName ?? null,
          email: privateSnap.exists() ? privateSnap.data().email ?? user.email : user.email,
          emailVerified: user.emailVerified,
        },
        collaboratorProfile: collaboratorProfile
          ? {
              personalPageSlug: collaboratorProfile.personalPageSlug,
              discussionPageSlug: collaboratorProfile.discussionPageSlug,
              photoURL: collaboratorProfile.photoURL,
            }
          : null,
        authoredPages: userPages.map((p) => ({
          slug: p.slug,
          title: p.title,
          category: p.category,
          tags: p.tags,
          visibility: p.visibility,
          version: p.version,
          createdAt: p.createdAt ? p.createdAt.toDate().toISOString() : null,
          updatedAt: p.updatedAt ? p.updatedAt.toDate().toISOString() : null,
        })),
        editHistory: edits.map((e) => ({
          id: e.id,
          pageSlug: e.pageSlug,
          pageTitle: e.pageTitle,
          pageVisibility: e.pageVisibility,
          summary: e.summary,
          version: e.version,
          createdAt: e.createdAt ? e.createdAt.toDate().toISOString() : null,
        })),
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wazzimagiygg-lgpd-gdpr-export-${user.uid.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setExportDone(true);
    } finally {
      setExporting(false);
    }
  };

  const dpoSubject = encodeURIComponent(
    `[LGPD / Marco Civil / GDPR Request] ${LEGAL_GOVERNANCE.siteName}${
      user ? ` (UID: ${user.uid.slice(0, 8)})` : ''
    }`
  );
  const dpoBody = encodeURIComponent(
    `Hello ${LEGAL_GOVERNANCE.dpoName},\n\nI would like to submit a statutory request under ${LEGAL_GOVERNANCE.lgpdLaw}, ${LEGAL_GOVERNANCE.marcoCivilLaw}, and ${LEGAL_GOVERNANCE.gdprLaw}.\n\n` +
      (user
        ? `Account UID: ${user.uid}\nPersonal Page Slug: ${
            collaboratorProfile?.personalPageSlug ?? 'N/A'
          }\n\nRequest details:\n`
        : 'Request details:\n')
  );
  const dpoMailto = `mailto:${LEGAL_GOVERNANCE.dpoEmail}?subject=${dpoSubject}&body=${dpoBody}`;

  return (
    <div className="space-y-6">
      {/* Header & Controller/DPO Governance Card */}
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono">wiki / governance / lgpd-marco-civil-gdpr</span>
          <span className="font-mono tabular-nums">
            Effective: {LEGAL_GOVERNANCE.effectiveDate}
          </span>
        </div>

        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
          Privacy Policy, LGPD, Marco Civil &amp; European GDPR Compliance
        </h1>

        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
          {LEGAL_GOVERNANCE.siteName} operates in full alignment with Brazil&apos;s{' '}
          <strong>{LEGAL_GOVERNANCE.lgpdLaw}</strong>, the{' '}
          <strong>{LEGAL_GOVERNANCE.marcoCivilLaw}</strong>, the{' '}
          <strong>{LEGAL_GOVERNANCE.ecaLaw}</strong>, and European standards under{' '}
          <strong>{LEGAL_GOVERNANCE.gdprLaw}</strong> &amp;{' '}
          <strong>{LEGAL_GOVERNANCE.ePrivacyLaw}</strong> — upholding data minimization, zero
          public IP exposure, genuine erasure, and transparent due process.
        </p>

        {/* Official Controller & DPO Disclosure Box */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] text-xs">
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
              Data Controller &amp; Statutory Posture
            </div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {LEGAL_GOVERNANCE.controllerName}
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Platform: <span className="font-mono">{LEGAL_GOVERNANCE.siteUrl}</span>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              SLA: <strong>{LEGAL_GOVERNANCE.responseDeadline}</strong>
            </div>
            <div className="text-slate-500 dark:text-slate-400">
              Access logs: {LEGAL_GOVERNANCE.accessLogRetention}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
              Data Protection Officer (DPO — Art. 41 LGPD &amp; Art. 37 GDPR)
            </div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {LEGAL_GOVERNANCE.dpoName}
            </div>
            <div>
              <a
                href={dpoMailto}
                className="inline-flex items-center gap-1.5 font-mono text-blue-700 dark:text-blue-400 hover:underline"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span>{LEGAL_GOVERNANCE.dpoEmail}</span>
              </a>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Supervisory recourse: {LEGAL_GOVERNANCE.supervisoryAuthorities}
            </div>
            <div className="text-slate-500 dark:text-slate-400">
              Transfers: {LEGAL_GOVERNANCE.internationalTransferBasis}
            </div>
          </div>
        </div>

        {/* Section Tabs & Wiki Comparison CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => onSwitchSection('privacy')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'privacy'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Privacy, LGPD &amp; EU GDPR</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchSection('terms')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'terms'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Terms, Marco Civil &amp; EU Governance</span>
            </button>
          </div>

          {onOpenComparison && (
            <button
              type="button"
              onClick={onOpenComparison}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5 shrink-0" />
              <span>Compare With WMF &amp; Competing Wikis</span>
            </button>
          )}
        </div>
      </div>

      {section === 'privacy' ? (
        <div className="space-y-6 max-w-4xl">
          {/* Data Collected, Lawful Bases & Privacy by Design */}
          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              1. Personal Data, Lawful Bases &amp; Privacy by Design (LGPD Arts. 7, 9, 14, 33 · GDPR Arts. 5, 6, 8, 25, Ch. V)
            </h2>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3.5 bg-white dark:bg-[#0b0f17]">
                <div className="sm:col-span-4 font-semibold text-slate-800 dark:text-slate-200">
                  Private Account Identity (Art. 7 V/IX LGPD · Art. 6(1)(b)/(f) GDPR)
                </div>
                <div className="sm:col-span-8 text-slate-600 dark:text-slate-300 leading-relaxed">
                  Verified Google account email and UID stored strictly in isolated Firestore paths (
                  <code className="font-mono">/users/&#123;uid&#125;/private/info</code>), readable
                  only by the account holder and authorized platform administrators for authentication,
                  anti-abuse security, and statutory governance.
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3.5 bg-white dark:bg-[#0b0f17]">
                <div className="sm:col-span-4 font-semibold text-slate-800 dark:text-slate-200">
                  Zero Public IP Exposure (GDPR Art. 25 Privacy by Design &amp; Default)
                </div>
                <div className="sm:col-span-8 text-slate-600 dark:text-slate-300 leading-relaxed">
                  Public articles, edit diffs, comments, and collaborator profiles record only your
                  chosen display name and personal slug —{' '}
                  <strong>never raw IPv4/IPv6 addresses or private emails</strong>, eliminating the
                  permanent IP exposure backlog found on Wikimedia projects and legacy MediaWiki
                  hosts.
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3.5 bg-white dark:bg-[#0b0f17]">
                <div className="sm:col-span-4 font-semibold text-slate-800 dark:text-slate-200">
                  Strictly Necessary Browser Storage (ePrivacy Directive Art. 5(3))
                </div>
                <div className="sm:col-span-8 text-slate-600 dark:text-slate-300 leading-relaxed">
                  Exempt from invasive consent walls because only strictly necessary Firebase
                  Authentication session persistence and local UI preferences (
                  <code className="font-mono">wazzimagiygg-theme</code> and privacy notice
                  acknowledgment) are used — zero third-party ad networks, tracking pixels, or
                  cross-site behavioral profiling.
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3.5 bg-white dark:bg-[#0b0f17]">
                <div className="sm:col-span-4 font-semibold text-slate-800 dark:text-slate-200">
                  Protection of Minors &amp; International Transfers (Art. 14/33 LGPD · ECA · Art. 8/Ch. V GDPR)
                </div>
                <div className="sm:col-span-8 text-slate-600 dark:text-slate-300 leading-relaxed">
                  Authenticated-only contributions protect minors from accidental public IP
                  doxxing, and any cloud infrastructure transfer follows{' '}
                  {LEGAL_GOVERNANCE.internationalTransferBasis} alongside ANPD Resolution 19/2024
                  transparency.
                </div>
              </div>
            </div>
          </section>

          {/* Data Subject Rights & Portability */}
          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              2. Data Subject Rights &amp; Self-Service Tools (LGPD Art. 18 &amp; GDPR Arts. 15–22, 77)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Under <strong>Article 18 of the LGPD</strong> and{' '}
              <strong>Articles 15–22 of the GDPR</strong>, you hold enforceable rights to
              confirmation of processing, full data access and machine-readable portability (Art.
              20 GDPR), rectification (Art. 16 GDPR), restriction (Art. 18 GDPR), objection (Art.
              21 GDPR), human review of moderation decisions (Art. 22 GDPR), and genuine{' '}
              <strong>anonymization or complete erasure / Right to be Forgotten</strong> (Art. 17
              GDPR / Art. 18 VI LGPD) — never substituted by mere username renaming. You also
              retain the right to lodge a complaint with{' '}
              <strong>{LEGAL_GOVERNANCE.supervisoryAuthorities}</strong>.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0b0f17] space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Download className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <span>Data Portability (LGPD Art. 18 V · GDPR Art. 20)</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Download a structured, machine-readable JSON package containing your account
                  profile, private email record, authored pages, and collaborative edit logs.
                </p>
                {user ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={() => void handleExportMyData()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{exporting ? 'Preparing export...' : 'Export My Data (.json)'}</span>
                    </button>
                    {exportDone && (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Downloaded</span>
                      </span>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Sign in to export your data
                  </button>
                )}
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0b0f17] space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Mail className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <span>Erasure, Anonymization &amp; Direct DPO Channel</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Request anonymization, complete erasure (LGPD Art. 18 VI · GDPR Art. 17), or
                  correction directly from our DPO. Statutory turnaround:{' '}
                  <strong>{LEGAL_GOVERNANCE.responseDeadline}</strong>. Executed erasures leave an
                  immutable compliance log without retaining scrubbed PII.
                </p>
                <a
                  href={dpoMailto}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Contact DPO ({LEGAL_GOVERNANCE.dpoEmail})</span>
                </a>
              </div>
            </div>

            {/* Formal In-App LGPD / GDPR Request Submission & Status Tracker */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Submit Formal LGPD / GDPR Request (In-App DPO Queue)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    File an Art. 18 LGPD / Arts. 15–21 GDPR request directly to the DPO &amp;
                    Bureaucrats queue, and monitor review progress in real time.
                  </p>
                </div>
              </div>

              {!user ? (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0f1623] text-xs">
                  <span className="text-slate-600 dark:text-slate-300">
                    Sign in with your verified Google account to submit and track formal LGPD /
                    GDPR requests in-app.
                  </span>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-3 py-1.5 font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Sign in
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {requestError && (
                    <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300">
                      {requestError}
                    </div>
                  )}
                  {requestSuccess && (
                    <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
                      {requestSuccess}
                    </div>
                  )}

                  <form onSubmit={handleSubmitLgpdRequest} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="user-lgpd-type"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Request type
                        </label>
                        <select
                          id="user-lgpd-type"
                          value={requestType}
                          onChange={(e) => setRequestType(e.target.value as LgpdRequestType)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                        >
                          <option value="anonymize">Anonymize + Erase PII</option>
                          <option value="purge">Complete Account &amp; Content Purge</option>
                          <option value="access">Data Access / Export Review</option>
                          <option value="correction">Data Correction</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label
                          htmlFor="user-lgpd-details"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Request details
                        </label>
                        <textarea
                          id="user-lgpd-details"
                          required
                          rows={2}
                          maxLength={VALIDATION_LIMITS.LGPD_REQUEST_DETAILS_MAX_LENGTH}
                          value={requestDetails}
                          onChange={(e) => setRequestDetails(e.target.value)}
                          placeholder="Describe your LGPD / GDPR data request (e.g., anonymize contributions, exercise right to erasure, or restrict/correct metadata)..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={submittingRequest || !requestDetails.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {submittingRequest ? 'Submitting...' : 'Submit LGPD / GDPR Request'}
                        </span>
                      </button>
                    </div>
                  </form>

                  {/* User Request History */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      My Submitted Data Rights Requests ({myRequests.length})
                    </div>
                    {loadingRequests ? (
                      <div className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
                    ) : myRequests.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        You have not filed any formal LGPD / GDPR requests yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {myRequests.map((req) => (
                          <div
                            key={req.id}
                            className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1623] space-y-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded border ${LGPD_STATUS_STYLE[req.status]}`}
                                >
                                  {req.status}
                                </span>
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {LGPD_TYPE_LABELS[req.requestType]}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                <Clock className="w-3 h-3" />
                                {formatRelativeTime(req.createdAt)}
                              </span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                              {req.details}
                            </p>
                            {req.resolutionNote && (
                              <div className="text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800">
                                <strong className="text-slate-700 dark:text-slate-200">
                                  Resolution ({req.reviewedByName || 'Administration'}):
                                </strong>{' '}
                                {req.resolutionNote}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Technical Security & Retention */}
          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              3. Information Security, Retention &amp; Anti-Archive Safeguards (LGPD Arts. 15, 16, 46 · GDPR Arts. 5(1)(e), 32)
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <li>
                All write mutations require verified Google authentication and are enforced
                server-side by Firebase Firestore Security Rules.
              </li>
              <li>
                Personal data is retained strictly during active collaboration or statutory limits (
                {LEGAL_GOVERNANCE.accessLogRetention}), in contrast to WMF&apos;s unilateral 90-day
                internal log purge.
              </li>
              <li>
                Pre-extension anti-Wayback Machine and anti-AI scraper shields (HTTP 403,{' '}
                <code className="font-mono">X-Robots-Tag: noarchive, noai, noimageai</code>, and{' '}
                <code className="font-mono">robots.txt</code>) prevent unauthorized third-party
                mirroring of collaborator content.
              </li>
              <li>
                Upon verified LGPD/GDPR erasure execution, private records and personal identifiers
                are scrubbed or anonymized across pages, revisions, and comments.
              </li>
            </ul>
          </section>
        </div>
      ) : (
        <div className="space-y-6 max-w-4xl">
          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              1. Collaborative Authorship &amp; Local Accountability (Marco Civil Arts. 2, 3, 7 &amp; 11)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              In accordance with the <strong>{LEGAL_GOVERNANCE.marcoCivilLaw}</strong> and European
              digital transparency norms, {LEGAL_GOVERNANCE.siteName} upholds freedom of
              expression, privacy protection, and network neutrality. Under Article 11 of the Marco
              Civil, services accessible in Brazil maintain transparent local accountability and
              direct Portuguese/English legal channels without hiding behind judicial Letters
              Rogatory.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              2. Notice-and-Takedown &amp; Human Review Appeals (Marco Civil Arts. 19 &amp; 21 · GDPR Art. 22 · EU DSA)
            </h2>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0b0f17] space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                Wiki administrators and bureaucrats maintain transparent moderation controls to lock
                pages, revert abusive revisions, delete unlawful material, and suspend accounts with
                explicit reason attribution and human appeal channels — avoiding closed anonymous
                blocking circles.
              </p>
              <p>
                Under Articles 19 and 21 of the Marco Civil da Internet and European DSA
                notice-and-action standards, any affected party may submit a specific notice
                identifying the exact page slug (
                <code className="font-mono">https://wikimaker.wazzimagiygg.com/#/page/...</code>)
                and grounds for removal or administrative appeal directly to the responsible officer:
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <a
                  href={dpoMailto}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Report Content or Appeal to {LEGAL_GOVERNANCE.dpoName}</span>
                </a>
                {onOpenComparison && (
                  <button
                    type="button"
                    onClick={onOpenComparison}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>Wiki vs. Wikimedia Foundation</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectPage(DOSSIER_PAGE_SLUG)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Read {DOSSIER_PAGE_TITLE}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectPage('start')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Return to Wiki Home</span>
                </button>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              3. Access Governance, 180-Day Retention &amp; Auditability (Marco Civil Arts. 13–15)
            </h2>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <Lock className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
              <div>
                All collaborative mutations record actor attribution, timestamps, and immutable
                revision histories in alignment with Brazilian 6-month (180-day) confidential
                security record standards ({LEGAL_GOVERNANCE.accessLogRetention}) and strict
                anti-monetization guarantees — never selling user logs to brokers or ad networks.
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
