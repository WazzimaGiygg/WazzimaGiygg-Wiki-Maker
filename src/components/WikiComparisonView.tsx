import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  Scale,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { DOSSIER_PAGE_SLUG, DOSSIER_PAGE_TITLE } from '../lib/dossierArticle';
import { WIKIPEDIA_DOSSIER_URL } from '../lib/ecosystemContent';
import {
  applyExternalLinkPrefix,
  DEFAULT_EXTERNAL_LINK_PREFIX,
} from '../lib/extensionsService';
import { LEGAL_GOVERNANCE } from '../lib/legalConfig';
import {
  type ComparisonStatus,
  WIKI_COMPARISON_DIMENSIONS,
  WIKI_COMPARISON_PAGE_SLUG,
  WIKI_COMPARISON_SUMMARY_CARDS,
} from '../lib/wikiComparisonContent';

interface WikiComparisonViewProps {
  siteTitle: string;
  externalLinkPrefix?: string;
  encodeExternalLinkTarget?: boolean;
  onSelectPage: (slug: string) => void;
  onOpenLegal: (section: 'privacy' | 'terms') => void;
}

const STATUS_META: Record<
  ComparisonStatus,
  {
    label: string;
    textClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  compliant: {
    label: 'Compliant',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  'non-compliant': {
    label: 'Non-compliant',
    textClass: 'text-red-700 dark:text-red-400',
    Icon: XCircle,
  },
  partial: {
    label: 'Partial / Risk',
    textClass: 'text-amber-700 dark:text-amber-400',
    Icon: AlertTriangle,
  },
};

const CARD_TOP_ACCENT: Record<'this-wiki' | 'wmf' | 'competitors', string> = {
  'this-wiki': 'border-t-2 border-t-emerald-600 dark:border-t-emerald-500',
  wmf: 'border-t-2 border-t-red-600 dark:border-t-red-500',
  competitors: 'border-t-2 border-t-amber-600 dark:border-t-amber-500',
};

export const WikiComparisonView: React.FC<WikiComparisonViewProps> = ({
  siteTitle,
  externalLinkPrefix = DEFAULT_EXTERNAL_LINK_PREFIX,
  encodeExternalLinkTarget = false,
  onSelectPage,
  onOpenLegal,
}) => {
  const formatExternalUrl = React.useCallback(
    (url: string) =>
      applyExternalLinkPrefix(url, externalLinkPrefix, encodeExternalLinkTarget) ?? url,
    [externalLinkPrefix, encodeExternalLinkTarget]
  );

  const renderStatusCell = (status: ComparisonStatus, summary: string) => {
    const meta = STATUS_META[status];
    const StatusIcon = meta.Icon;
    return (
      <div className="space-y-1.5">
        <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}>
          <StatusIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{meta.label}</span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{summary}</p>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Breadcrumb & Editorial Header */}
      <header className="pb-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400"
        >
          <a
            href="#/page/start"
            onClick={(e) => {
              e.preventDefault();
              onSelectPage('start');
            }}
            className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline"
          >
            {siteTitle}
          </a>
          <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
          <a
            href="#/privacy"
            onClick={(e) => {
              e.preventDefault();
              onOpenLegal('privacy');
            }}
            className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline"
          >
            LGPD, Marco Civil &amp; GDPR
          </a>
          <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
          <span aria-current="page" className="font-semibold text-slate-800 dark:text-slate-200">
            Wiki Comparison
          </span>
        </nav>

        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
            <Scale className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
            <span>
              Statutory Audit · {LEGAL_GOVERNANCE.lgpdLaw} · {LEGAL_GOVERNANCE.marcoCivilLaw} ·{' '}
              {LEGAL_GOVERNANCE.gdprLaw}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 text-balance">
            This Wiki vs. Wikimedia Foundation &amp; Competing Wikis
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
            A side-by-side legal and architectural comparison demonstrating how{' '}
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {LEGAL_GOVERNANCE.siteName}
            </strong>{' '}
            complies with current Brazilian and European data-protection laws, while the{' '}
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              Wikimedia Foundation (WMF)
            </strong>{' '}
            fails mandatory statutory duties and commercial wiki hosts introduce ad tracking and
            legal opacity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onSelectPage(WIKI_COMPARISON_PAGE_SLUG)}
            data-wiki-surface="accent"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Read Full Wiki Article</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            data-wiki-surface="inset"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>Privacy, LGPD &amp; GDPR Portal</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectPage(DOSSIER_PAGE_SLUG)}
            data-wiki-surface="inset"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>{DOSSIER_PAGE_TITLE}</span>
          </button>
          <a
            href={formatExternalUrl(WIKIPEDIA_DOSSIER_URL)}
            target="_blank"
            rel="noopener noreferrer"
            data-wiki-surface="inset"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <span>wazzimagiygg.com/averdade/</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </header>

      {/* 3-Column Platform Summary */}
      <section aria-labelledby="comparison-summary-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="comparison-summary-heading"
            className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100"
          >
            Institutional Posture Overview
          </h2>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Updated {LEGAL_GOVERNANCE.effectiveDate}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {WIKI_COMPARISON_SUMMARY_CARDS.map((card) => (
            <article
              key={card.id}
              data-wiki-surface="inset"
              className={`p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] space-y-3 ${CARD_TOP_ACCENT[card.id]}`}
            >
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {card.label}
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                {card.title}
              </h3>
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                {card.verdict}
              </p>
              <ul className="pt-2 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {card.points.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <span className="font-mono font-bold text-slate-400 dark:text-slate-500 mt-0.5">
                      ·
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* Side-by-Side Statutory Comparison Matrix */}
      <section aria-labelledby="comparison-matrix-heading" className="space-y-4">
        <div className="space-y-1">
          <h2
            id="comparison-matrix-heading"
            className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100"
          >
            Side-by-Side Compliance Matrix (LGPD, Marco Civil &amp; EU GDPR / ePrivacy)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Comparing operational safeguards across nine statutory and technical obligations.
          </p>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0f1623] text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <th className="py-3 px-4 w-[22%]">Dimension &amp; Legal Basis</th>
                  <th className="py-3 px-4 w-[26%]">This Wiki ({LEGAL_GOVERNANCE.siteName})</th>
                  <th className="py-3 px-4 w-[26%]">Wikipedia &amp; Wikimedia Foundation (WMF)</th>
                  <th className="py-3 px-4 w-[26%]">Competing Wikis (Fandom, Miraheze, MediaWiki)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 align-top">
                {WIKI_COMPARISON_DIMENSIONS.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                  >
                    <td className="py-4 px-4 space-y-1.5">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {row.dimension}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 leading-snug">
                        {row.legalBasis}
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      {renderStatusCell(row.thisWikiStatus, row.thisWikiSummary)}
                    </td>
                    <td className="py-4 px-4">
                      {renderStatusCell(row.wmfStatus, row.wmfSummary)}
                    </td>
                    <td className="py-4 px-4">
                      {renderStatusCell(row.competitorsStatus, row.competitorsSummary)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Controller & Direct Rights Callout */}
      <section
        aria-label="Direct statutory rights and verification"
        data-wiki-surface="inset"
        className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
      >
        <div className="space-y-1 max-w-2xl">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            Accountability &amp; Supervisory Compliance ({LEGAL_GOVERNANCE.supervisoryAuthorities})
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Controller &amp; DPO: <strong>{LEGAL_GOVERNANCE.dpoName}</strong> (
            <a
              href={`mailto:${LEGAL_GOVERNANCE.dpoEmail}`}
              className="font-mono text-blue-700 dark:text-blue-400 hover:underline"
            >
              {LEGAL_GOVERNANCE.dpoEmail}
            </a>
            ) · Statutory SLA: {LEGAL_GOVERNANCE.responseDeadline}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Open Data Rights &amp; Erasure Queue</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('terms')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 shrink-0" />
            <span>Terms &amp; Marco Civil</span>
          </button>
        </div>
      </section>
    </div>
  );
};
