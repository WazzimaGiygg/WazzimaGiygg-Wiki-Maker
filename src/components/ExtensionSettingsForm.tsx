import React from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Globe,
  HardDriveUpload,
  ShieldBan,
} from 'lucide-react';
import {
  CHATBOT_REFERRER_DOMAINS,
  CHATBOT_USER_AGENT_RULES,
  detectChatbotRequest,
} from '../lib/chatbotBlocker';
import { EXTENSION_SETTING_DESCRIPTORS } from '../lib/extensionsService';
import {
  buildRobotsDirective,
  generateOpenSearchXml,
  generateRobotsTxt,
  generateSitemapXml,
  getSearchEngineCounts,
  resolveSearchRobotsSettings,
  simulateSearchCrawler,
} from '../lib/seoSearchEngineConfig';
import { resolveWeatherSettings } from '../lib/weatherService';
import { WeatherForecastWidget } from './WeatherForecastWidget';
import {
  FIREBASE_BLAZE_UPGRADE_URL,
  FIREBASE_PROJECT_ID,
  FIREBASE_STORAGE_BUCKET,
  FIREBASE_STORAGE_CONSOLE_URL,
  FIREBASE_STORAGE_RULES_URL,
  RECOMMENDED_STORAGE_RULES,
} from '../lib/imageUploadService';
import type {
  ResolvedWikiExtension,
  WikiExtensionId,
  WikiExtensionSettings,
  WikiPage,
} from '../types/wiki';

export interface ExtensionDraftValue {
  enabled: boolean;
  settings: WikiExtensionSettings;
}

interface ExtensionSettingsFormProps {
  ext: ResolvedWikiExtension;
  draft: ExtensionDraftValue;
  isBureaucrat: boolean;
  isBusy: boolean;
  idPrefix?: string;
  onUpdateSetting: (key: keyof WikiExtensionSettings, value: boolean | number | string) => void;
  onDownloadBrowserExtension?: () => void;
  downloadingBundle?: boolean;
  onError?: (msg: string) => void;
  existingPages?: WikiPage[];
  siteTitle?: string;
}

export const ExtensionSettingsForm: React.FC<ExtensionSettingsFormProps> = ({
  ext,
  draft,
  isBureaucrat,
  isBusy,
  idPrefix = 'ext',
  onUpdateSetting,
  onDownloadBrowserExtension,
  downloadingBundle = false,
  onError,
  existingPages = [],
  siteTitle = 'WazzimaGiygg Maker',
}) => {
  const descriptors = EXTENSION_SETTING_DESCRIPTORS[ext.id as WikiExtensionId] ?? [];
  const [botProbeInput, setBotProbeInput] = React.useState('ChatGPT-User/1.0');
  const [searchBotProbe, setSearchBotProbe] = React.useState('Googlebot/2.1');
  const [copiedStorageRules, setCopiedStorageRules] = React.useState(false);
  const [copiedSeoArtifact, setCopiedSeoArtifact] = React.useState<string | null>(null);

  const probeResult = React.useMemo(() => {
    const trimmed = botProbeInput.trim();
    if (!trimmed) return null;
    const isUrl = /^https?:\/\//i.test(trimmed);
    return detectChatbotRequest(
      isUrl ? { referer: trimmed, url: trimmed } : { userAgent: trimmed }
    );
  }, [botProbeInput]);

  const seoConfig = React.useMemo(
    () =>
      ext.id === 'seo-search-robots'
        ? resolveSearchRobotsSettings(draft.settings, draft.enabled)
        : null,
    [ext.id, draft.settings, draft.enabled]
  );

  const seoSimulation = React.useMemo(() => {
    if (!seoConfig) return null;
    const trimmed = searchBotProbe.trim();
    if (!trimmed) return null;
    return simulateSearchCrawler(trimmed, seoConfig);
  }, [seoConfig, searchBotProbe]);

  const handleCopyText = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSeoArtifact(key);
      window.setTimeout(() => setCopiedSeoArtifact(null), 2000);
    } catch {
      onError?.(`Could not copy ${label} to clipboard.`);
    }
  };

  const handleDownloadTextFile = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyStorageRules = async () => {
    try {
      await navigator.clipboard.writeText(RECOMMENDED_STORAGE_RULES);
      setCopiedStorageRules(true);
      window.setTimeout(() => setCopiedStorageRules(false), 2000);
    } catch {
      onError?.('Could not copy Storage Rules to clipboard.');
    }
  };

  return (
    <>
      {descriptors.length > 0 && (
        <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2.5">
          {descriptors.map((field) => {
            const fieldId = `${idPrefix}-${ext.id}-${field.key}`;
            const value = draft.settings[field.key];

            if (field.type === 'boolean') {
              const checked = Boolean(value);
              return (
                <label
                  key={field.key}
                  htmlFor={fieldId}
                  className={`flex items-start justify-between gap-3 p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] ${
                    isBureaucrat ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'
                  }`}
                >
                  <div className="text-xs">
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {field.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {field.hint}
                    </div>
                  </div>
                  <input
                    id={fieldId}
                    type="checkbox"
                    checked={checked}
                    disabled={!isBureaucrat || isBusy}
                    onChange={(e) => onUpdateSetting(field.key, e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                </label>
              );
            }

            if (field.type === 'number') {
              const numVal = typeof value === 'number' ? value : field.min ?? 1;
              return (
                <div
                  key={field.key}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623]"
                >
                  <label htmlFor={fieldId} className="text-xs min-w-0">
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {field.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {field.hint}
                    </div>
                  </label>
                  <input
                    id={fieldId}
                    type="number"
                    min={field.min ?? 1}
                    max={field.max ?? 10}
                    value={numVal}
                    disabled={!isBureaucrat || isBusy}
                    onChange={(e) => {
                      const raw = Number.parseInt(e.target.value, 10);
                      const clamped = Number.isNaN(raw)
                        ? field.min ?? 1
                        : Math.max(field.min ?? 1, Math.min(field.max ?? 10, raw));
                      onUpdateSetting(field.key, clamped);
                    }}
                    className="w-16 px-2.5 py-1 text-xs font-mono tabular-nums text-right rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700 disabled:opacity-60"
                  />
                </div>
              );
            }

            if (field.type === 'select' && field.options && field.options.length > 0) {
              const currentOptionValue =
                typeof value === 'string' && value ? value : field.options[0].value;
              const hasVisualSwatches = field.options.some((opt) => Boolean(opt.lightSwatches));

              if (hasVisualSwatches) {
                return (
                  <div
                    key={field.key}
                    className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {field.label}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {field.options.length} available themes
                      </span>
                    </div>

                    <div role="radiogroup" aria-label={field.label} className="grid grid-cols-1 gap-2">
                      {field.options.map((opt) => {
                        const selected = currentOptionValue === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={!isBureaucrat || isBusy}
                            onClick={() => onUpdateSetting(field.key, opt.value)}
                            className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                              selected
                                ? 'border-blue-700 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/35'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                    {opt.label}
                                  </span>
                                  {opt.editionLabel && (
                                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                      · {opt.editionLabel}
                                    </span>
                                  )}
                                </div>
                                {opt.hint && (
                                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                                    {opt.hint}
                                  </p>
                                )}
                                {opt.typographyLabel && (
                                  <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 pt-0.5">
                                    Typography: {opt.typographyLabel}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0 pt-0.5">
                                {opt.lightSwatches && (
                                  <div
                                    className="flex items-center gap-1 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70"
                                    title="Light mode palette"
                                  >
                                    <span className="text-[9px] font-mono text-slate-500 dark:text-slate-400 pr-0.5">
                                      L
                                    </span>
                                    {opt.lightSwatches.map((bgCls, idx) => (
                                      <span
                                        key={idx}
                                        className={`w-3 h-3 rounded-xs border border-slate-300/80 dark:border-slate-600 ${bgCls}`}
                                      />
                                    ))}
                                  </div>
                                )}
                                {opt.darkSwatches && (
                                  <div
                                    className="flex items-center gap-1 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-900/90"
                                    title="Dark mode palette"
                                  >
                                    <span className="text-[9px] font-mono text-slate-300 pr-0.5">
                                      D
                                    </span>
                                    {opt.darkSwatches.map((bgCls, idx) => (
                                      <span
                                        key={idx}
                                        className={`w-3 h-3 rounded-xs border border-slate-700 ${bgCls}`}
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {field.hint}
                    </p>
                  </div>
                );
              }

              const activeHint =
                field.options.find((opt) => opt.value === currentOptionValue)?.hint ?? field.hint;

              return (
                <div
                  key={field.key}
                  className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] space-y-1.5"
                >
                  <label
                    htmlFor={fieldId}
                    className="block text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    {field.label}
                  </label>
                  <select
                    id={fieldId}
                    value={currentOptionValue}
                    disabled={!isBureaucrat || isBusy}
                    onChange={(e) => onUpdateSetting(field.key, e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700 disabled:opacity-60"
                  >
                    {field.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{activeHint}</p>
                </div>
              );
            }

            const textVal = typeof value === 'string' ? value : '';
            return (
              <div
                key={field.key}
                className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] space-y-1.5"
              >
                <label
                  htmlFor={fieldId}
                  className="block text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  {field.label}
                </label>
                <input
                  id={fieldId}
                  type="text"
                  maxLength={field.maxLength ?? 80}
                  value={textVal}
                  disabled={!isBureaucrat || isBusy}
                  onChange={(e) => onUpdateSetting(field.key, e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700 disabled:opacity-60"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{field.hint}</p>
              </div>
            );
          })}
        </div>
      )}

      {ext.id === 'anti-chatbot-shield' && (
        <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
              <ShieldBan className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>HTTP 403 + robots.txt + Runtime Shield</span>
            </span>
            <span className="font-mono tabular-nums">
              {CHATBOT_USER_AGENT_RULES.length} agents · {CHATBOT_REFERRER_DOMAINS.length} origins
            </span>
          </div>

          <div className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] space-y-2">
            <label
              htmlFor={`${idPrefix}-anti-chatbot-probe-input`}
              className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
            >
              Test User-Agent or Chatbot Origin URL
            </label>
            <input
              id={`${idPrefix}-anti-chatbot-probe-input`}
              type="text"
              value={botProbeInput}
              onChange={(e) => setBotProbeInput(e.target.value)}
              placeholder="e.g. ClaudeBot/1.0 or https://chatgpt.com/"
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
            />
            {probeResult && (
              <p
                className={`text-[11px] font-medium ${
                  probeResult.blocked
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {probeResult.blocked
                  ? `Blocked (HTTP 403): ${probeResult.detail || probeResult.matchedRule}`
                  : 'Allowed: recognized as standard human browser / non-chatbot'}
              </p>
            )}
          </div>

          {onDownloadBrowserExtension && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Companion Chrome / Edge Manifest V3 extension
              </span>
              <button
                type="button"
                disabled={downloadingBundle}
                onClick={onDownloadBrowserExtension}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {downloadingBundle ? 'Packaging...' : 'Download Browser Extension (.zip)'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {ext.id === 'image-upload' && (
        <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
          {(() => {
            const isExtActive = draft.enabled;
            const isBlazeConfirmed = draft.settings.blazePlanConfirmed === true;
            const isUploadReady = isExtActive && isBlazeConfirmed;
            return (
              <div
                className={`p-3 rounded-lg border text-xs space-y-2 ${
                  isUploadReady
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-200'
                    : isExtActive && !isBlazeConfirmed
                    ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    {isUploadReady ? (
                      <HardDriveUpload className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                    )}
                    <span>
                      {isUploadReady
                        ? 'File & Image Upload Ready (Extension + Blaze Active)'
                        : isExtActive && !isBlazeConfirmed
                        ? 'Action Needed: Enable & Confirm Firebase Blaze Plan'
                        : 'Disabled by Default — Extension + Blaze Plan Required'}
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
                  <div className="px-2 py-1 rounded border border-current/15 bg-white/60 dark:bg-[#0b0f17]/60">
                    Extension: {isExtActive ? 'Active' : 'Disabled'}
                  </div>
                  <div className="px-2 py-1 rounded border border-current/15 bg-white/60 dark:bg-[#0b0f17]/60">
                    Blaze Plan: {isBlazeConfirmed ? 'Confirmed' : 'Pending'}
                  </div>
                </div>

                <p className="text-[11px] leading-relaxed">
                  Firebase Cloud Storage file uploads require the paid{' '}
                  <strong>Firebase Blaze (Pay-as-you-go)</strong> plan enabled by the administrator
                  on project <code className="font-mono">{FIREBASE_PROJECT_ID}</code>. Both the
                  extension switch above and the Blaze plan confirmation checkbox must be active and
                  saved before files can be uploaded.
                </p>
              </div>
            );
          })()}

          <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
              <CreditCard className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>Firebase Blaze &amp; Storage Configuration</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-300">
              <div className="truncate">
                Project: <strong className="text-slate-900 dark:text-slate-100">{FIREBASE_PROJECT_ID}</strong>
              </div>
              <div className="truncate" title={FIREBASE_STORAGE_BUCKET}>
                Bucket: <strong className="text-slate-900 dark:text-slate-100">{FIREBASE_STORAGE_BUCKET}</strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <a
                href={FIREBASE_BLAZE_UPGRADE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <span>Blaze Plan &amp; Billing</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              <a
                href={FIREBASE_STORAGE_CONSOLE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <span>Storage Bucket</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              <a
                href={FIREBASE_STORAGE_RULES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <span>Storage Rules</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Recommended Firebase Storage Rules
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyStorageRules()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copiedStorageRules ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedStorageRules ? 'Copied' : 'Copy rules'}</span>
                </button>
              </div>
              <pre className="p-2 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] text-[10px] font-mono leading-relaxed text-slate-700 dark:text-slate-300 overflow-x-auto">
                {RECOMMENDED_STORAGE_RULES}
              </pre>
            </div>
          </div>
        </div>
      )}
      {ext.id === 'seo-search-robots' && seoConfig && (() => {
        const counts = getSearchEngineCounts(seoConfig);
        const liveDirective = buildRobotsDirective(seoConfig);
        const robotsTxt = generateRobotsTxt(seoConfig);
        const sitemapXml = generateSitemapXml(seoConfig, existingPages);
        const openSearchXml = generateOpenSearchXml(seoConfig, siteTitle);
        const publicPagesCount = existingPages.filter((p) => p.visibility !== 'private').length;

        return (
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                <Globe className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                <span>Buscadores legítimos + Proteção anti-IA/Arquivo</span>
              </span>
              <span className="font-mono tabular-nums">
                {counts.enabledAgents}/{counts.totalSearchAgents} buscadores ·{' '}
                {counts.blockedArchiveAndAiAgents} IA/arquivos bloqueados
              </span>
            </div>

            <div className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] space-y-1.5">
              <span className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                Diretiva meta <code className="font-mono">robots</code> ativa
              </span>
              <code className="block p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] text-[11px] font-mono text-slate-800 dark:text-slate-200 break-all">
                {liveDirective}
              </code>
            </div>

            <div className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] space-y-2">
              <label
                htmlFor={`${idPrefix}-seo-bot-probe`}
                className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                Simulador de robô de busca (User-Agent ou URL de origem)
              </label>
              <input
                id={`${idPrefix}-seo-bot-probe`}
                type="text"
                value={searchBotProbe}
                onChange={(e) => setSearchBotProbe(e.target.value)}
                placeholder="Ex: Googlebot/2.1, Bingbot/2.0, Applebot, DuckDuckBot, GPTBot, ia_archiver"
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
              {seoSimulation && (
                <div className="space-y-1">
                  <p
                    className={`text-[11px] font-medium ${
                      seoSimulation.status === 'allowed' || seoSimulation.status === 'generic-allowed'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : seoSimulation.status === 'disabled-by-policy'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {seoSimulation.label}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {seoSimulation.detail}
                  </p>
                  <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 break-all">
                    {seoSimulation.directive}
                  </p>
                </div>
              )}
            </div>

            <div className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Exportar arquivos de indexação ({publicPagesCount} páginas públicas incluídas)
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyText(robotsTxt, 'robots', 'robots.txt')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copiedSeoArtifact === 'robots' ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedSeoArtifact === 'robots' ? 'Copiado' : 'Copiar robots.txt'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadTextFile('robots.txt', robotsTxt, 'text/plain;charset=utf-8')
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Baixar robots.txt</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadTextFile(
                      'sitemap.xml',
                      sitemapXml,
                      'application/xml;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Baixar sitemap.xml</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadTextFile(
                      'opensearch.xml',
                      openSearchXml,
                      'application/opensearchdescription+xml;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Baixar opensearch.xml</span>
                </button>
              </div>
              <pre className="p-2 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] text-[10px] font-mono leading-relaxed text-slate-700 dark:text-slate-300 overflow-x-auto max-h-40">
                {robotsTxt.slice(0, 1400)}
                {robotsTxt.length > 1400 ? '\n# ... (baixe para visualizar o arquivo completo)' : ''}
              </pre>
            </div>
          </div>
        );
      })()}
      {ext.id === 'weather-forecast' && (
        <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2">
          <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
            Pré-visualização ao vivo (clique em &ldquo;Definir cidade&rdquo; para preencher coordenadas automaticamente)
          </div>
          <WeatherForecastWidget
            config={resolveWeatherSettings(draft.settings, draft.enabled)}
            variant="panel"
            allowPickDefaultCity={isBureaucrat && !isBusy}
            onSelectDefaultCity={(city) => {
              onUpdateSetting('weatherDefaultCity', city.name);
              onUpdateSetting('weatherDefaultLat', city.latitude);
              onUpdateSetting('weatherDefaultLon', city.longitude);
            }}
          />
        </div>
      )}
    </>
  );
};
