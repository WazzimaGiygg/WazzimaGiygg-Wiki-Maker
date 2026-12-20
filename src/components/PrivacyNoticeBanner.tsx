import React from 'react';
import { ChevronDown, ChevronUp, Scale, ShieldCheck } from 'lucide-react';
import { LEGAL_GOVERNANCE } from '../lib/legalConfig';

interface PrivacyNoticeBannerProps {
  onOpenPrivacy: () => void;
  onOpenComparison?: () => void;
}

const CONSENT_STORAGE_KEY = 'wazzimagiygg-privacy-ack-v2';

export const PrivacyNoticeBanner: React.FC<PrivacyNoticeBannerProps> = ({
  onOpenPrivacy,
  onOpenComparison,
}) => {
  const [visible, setVisible] = React.useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !window.localStorage.getItem(CONSENT_STORAGE_KEY);
    } catch {
      return true;
    }
  });
  const [showDetails, setShowDetails] = React.useState(false);

  if (!visible) return null;

  const handleAccept = () => {
    try {
      window.localStorage.setItem(
        CONSENT_STORAGE_KEY,
        JSON.stringify({
          status: 'accepted-essential',
          version: 'v2-lgpd-mci-gdpr',
          acceptedAt: new Date().toISOString(),
        })
      );
    } catch {
      // Ignore storage quota or restricted iframe errors
    }
    setVisible(false);
  };

  return (
    <aside
      data-wiki-chrome="floating"
      aria-label="LGPD, Marco Civil, GDPR, and ePrivacy system notice"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-lg z-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#0f1623]/95 backdrop-blur-md shadow-lg p-4 space-y-3 print:hidden"
    >
      <div className="flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            Privacy &amp; Compliance Notice (LGPD · Marco Civil · EU GDPR)
          </div>
          <p>
            Strictly essential authentication &amp; local theme storage only (ePrivacy Art. 5(3)) —{' '}
            <strong className="font-medium text-slate-800 dark:text-slate-200">
              zero ad trackers &amp; zero public IP exposure
            </strong>
            . DPO: <strong>{LEGAL_GOVERNANCE.dpoName}</strong> (
            <span className="font-mono">{LEGAL_GOVERNANCE.dpoEmail}</span>).
          </p>

          {showDetails && (
            <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <p>
                <strong>Lawful Bases:</strong> {LEGAL_GOVERNANCE.lgpdLaw},{' '}
                {LEGAL_GOVERNANCE.marcoCivilLaw}, and {LEGAL_GOVERNANCE.gdprLaw} (Arts. 6, 12–22).
              </p>
              <p>
                <strong>Data Subject Rights &amp; Logs:</strong> Self-service JSON portability &amp;
                Art. 18 LGPD / Art. 17 GDPR erasure queue ({LEGAL_GOVERNANCE.responseDeadline});
                confidential access-log framework ({LEGAL_GOVERNANCE.accessLogRetention}); right to
                petition {LEGAL_GOVERNANCE.supervisoryAuthorities}.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          aria-expanded={showDetails}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-2 whitespace-nowrap cursor-pointer"
        >
          {showDetails ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Hide legal details</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Legal details</span>
            </>
          )}
        </button>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {onOpenComparison && (
            <button
              type="button"
              onClick={onOpenComparison}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Scale className="w-3 h-3" />
              <span>Wiki vs. WMF</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Privacy &amp; Terms
          </button>
          <button
            type="button"
            onClick={handleAccept}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Essential Only · Accept
          </button>
        </div>
      </div>
    </aside>
  );
};
