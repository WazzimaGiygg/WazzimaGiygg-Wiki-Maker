import React from 'react';
import type { User } from 'firebase/auth';
import JSZip from 'jszip';
import {
  Check,
  Database,
  FolderOpen,
  LayoutGrid,
  Puzzle,
  RotateCcw,
  Save,
  Search,
  Sparkles,
} from 'lucide-react';
import { buildBrowserExtensionBundleFiles } from '../lib/chatbotBlocker';
import { EDITABLE_APP_FILE_CLASSIFICATION } from '../lib/databaseFileSystem';
import {
  EXTENSION_CATEGORY_LABELS,
  type SiteExtensionsState,
  saveExtensionConfigAsBureaucrat,
  syncAllExtensionsAsBureaucrat,
} from '../lib/extensionsService';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import type {
  ResolvedWikiExtension,
  WikiExtensionCategory,
  WikiExtensionSettings,
  WikiPage,
} from '../types/wiki';
import {
  type ExtensionDraftValue,
  ExtensionSettingsForm,
} from './ExtensionSettingsForm';
import { ExtensionsFileExplorer } from './ExtensionsFileExplorer';

interface ExtensionsManagerPanelProps {
  currentUser: User;
  isBureaucrat: boolean;
  extensionsState: SiteExtensionsState;
  focusExtensionId?: string | null;
  onClearFocusExtensionId?: () => void;
  existingPages?: WikiPage[];
  siteTitle?: string;
}

type ManagerViewMode = 'explorer' | 'cards';

function areSettingsEqual(a: WikiExtensionSettings, b: WikiExtensionSettings): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<
    keyof WikiExtensionSettings
  >;
  for (const key of keys) {
    if (a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

export const ExtensionsManagerPanel: React.FC<ExtensionsManagerPanelProps> = ({
  currentUser,
  isBureaucrat,
  extensionsState,
  focusExtensionId,
  onClearFocusExtensionId,
  existingPages = [],
  siteTitle,
}) => {
  const [panelViewMode, setPanelViewMode] = React.useState<ManagerViewMode>('explorer');
  const [search, setSearch] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<'all' | WikiExtensionCategory>('all');
  const [drafts, setDrafts] = React.useState<Record<string, ExtensionDraftValue>>({});
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = React.useState<string | null>(null);
  const [downloadingBundle, setDownloadingBundle] = React.useState(false);

  React.useEffect(() => {
    if (focusExtensionId) {
      setPanelViewMode('explorer');
    }
  }, [focusExtensionId]);

  const handleDownloadBrowserExtension = async () => {
    setDownloadingBundle(true);
    setErrorMsg(null);
    try {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://wikimaker.wazzimagiygg.com';
      const files = buildBrowserExtensionBundleFiles(origin);
      const zip = new JSZip();
      for (const [name, content] of Object.entries(files)) {
        zip.file(name, content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = 'wazzimagiygg-anti-chatbot-extension.zip';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(blobUrl);
      setFeedbackMsg('Downloaded Manifest V3 Anti-Chatbot Shield browser extension (.zip).');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to generate browser extension archive.'
      );
    } finally {
      setDownloadingBundle(false);
    }
  };

  // Sync pristine drafts whenever Firestore extension state updates
  React.useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, ExtensionDraftValue> = {};
      for (const ext of extensionsState.list) {
        const existing = prev[ext.id];
        if (existing) {
          next[ext.id] = existing;
        } else {
          next[ext.id] = {
            enabled: ext.enabled,
            settings: { ...ext.settings },
          };
        }
      }
      return next;
    });
  }, [extensionsState.list]);

  const getDraft = (ext: ResolvedWikiExtension): ExtensionDraftValue => {
    return (
      drafts[ext.id] ?? {
        enabled: ext.enabled,
        settings: { ...ext.settings },
      }
    );
  };

  const isExtDirty = (ext: ResolvedWikiExtension): boolean => {
    const draft = drafts[ext.id];
    if (!draft) return false;
    return draft.enabled !== ext.enabled || !areSettingsEqual(draft.settings, ext.settings);
  };

  const updateDraftSetting = (
    ext: ResolvedWikiExtension,
    key: keyof WikiExtensionSettings,
    value: boolean | number | string
  ) => {
    const current = getDraft(ext);
    setDrafts((prev) => ({
      ...prev,
      [ext.id]: {
        enabled: current.enabled,
        settings: {
          ...current.settings,
          [key]: value,
        },
      },
    }));
  };

  const discardDraft = (ext: ResolvedWikiExtension) => {
    setDrafts((prev) => ({
      ...prev,
      [ext.id]: {
        enabled: ext.enabled,
        settings: { ...ext.settings },
      },
    }));
  };

  const handleToggleExtension = async (ext: ResolvedWikiExtension) => {
    if (!isBureaucrat) return;
    const current = getDraft(ext);
    const nextEnabled = !current.enabled;

    setDrafts((prev) => ({
      ...prev,
      [ext.id]: {
        enabled: nextEnabled,
        settings: { ...current.settings },
      },
    }));

    setBusyKey(`ext:${ext.id}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      await saveExtensionConfigAsBureaucrat(
        {
          id: ext.id,
          enabled: nextEnabled,
          settings: current.settings,
        },
        currentUser
      );
      setDrafts((prev) => ({
        ...prev,
        [ext.id]: {
          enabled: nextEnabled,
          settings: { ...current.settings },
        },
      }));
      setFeedbackMsg(
        `Extension "${ext.name}" ${nextEnabled ? 'enabled' : 'disabled'} and saved to Firebase.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save extension state.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveExtension = async (ext: ResolvedWikiExtension) => {
    if (!isBureaucrat) return;
    const draft = getDraft(ext);
    setBusyKey(`save:${ext.id}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      await saveExtensionConfigAsBureaucrat(
        {
          id: ext.id,
          enabled: draft.enabled,
          settings: draft.settings,
        },
        currentUser
      );
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[ext.id];
        return copy;
      });
      setFeedbackMsg(`Settings for "${ext.name}" saved to Firebase.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save extension settings.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const applyDraft = (
    ext: ResolvedWikiExtension,
    nextEnabled: boolean,
    nextSettings: WikiExtensionSettings
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [ext.id]: {
        enabled: nextEnabled,
        settings: { ...nextSettings },
      },
    }));
  };

  const handleApplyJsonAndSave = async (
    ext: ResolvedWikiExtension,
    nextEnabled: boolean,
    nextSettings: WikiExtensionSettings
  ) => {
    if (!isBureaucrat) return;
    setBusyKey(`save:${ext.id}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      await saveExtensionConfigAsBureaucrat(
        {
          id: ext.id,
          enabled: nextEnabled,
          settings: nextSettings,
        },
        currentUser
      );
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[ext.id];
        return copy;
      });
      setFeedbackMsg(
        `Aplicação editável "${ext.id}.json" salva no Firebase (/sistema/extensoes/extensions).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save extension settings.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkSync = async (mode: 'seed-missing' | 'reset-all') => {
    if (!isBureaucrat) return;
    setBusyKey(`bulk:${mode}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const count = await syncAllExtensionsAsBureaucrat(currentUser, mode);
      setDrafts({});
      setConfirmResetOpen(false);
      if (mode === 'seed-missing') {
        setFeedbackMsg(
          count > 0
            ? `${count} extensions initialized in Firebase with default settings.`
            : 'All extensions are already registered in Firebase.'
        );
      } else {
        setFeedbackMsg(
          `${count} extensions restored to default settings in Firebase.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to sync extensions.');
    } finally {
      setBusyKey(null);
    }
  };

  const filteredExtensions = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return extensionsState.list.filter((ext) => {
      if (categoryFilter !== 'all' && ext.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        ext.name.toLowerCase().includes(q) ||
        ext.id.toLowerCase().includes(q) ||
        ext.description.toLowerCase().includes(q)
      );
    });
  }, [extensionsState.list, categoryFilter, search]);

  const enabledCount = extensionsState.list.filter((e) => e.enabled).length;
  const persistedCount = extensionsState.list.filter((e) => e.persisted).length;
  const hasMissingInFirestore = persistedCount < extensionsState.list.length;

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17]">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Puzzle className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
            <span>Wiki Extensions Management</span>
            <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800">
              /sistema/extensoes/extensions · {EDITABLE_APP_FILE_CLASSIFICATION}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Settings configured by Bureaucrats are stored in{' '}
            <code className="font-mono text-[11px]">/sistema/extensoes/extensions</code>{' '}
            (Firestore <code className="font-mono text-[11px]">extensions</code>) as editable
            application files and loaded automatically when the Wiki-site opens.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
          <div>
            Active:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {enabledCount}/{extensionsState.list.length}
            </strong>
          </div>
          <div>
            Saved in Firebase:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {persistedCount}/{extensionsState.list.length}
            </strong>
          </div>
        </div>
      </div>

      {!isBureaucrat && (
        <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
          Read-only view — only <strong>Bureaucrats</strong> can modify and save
          extension settings in Firebase.
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      {feedbackMsg && (
        <div
          role="status"
          className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300"
        >
          {feedbackMsg}
        </div>
      )}

      {/* View Mode, Filter & Bureaucrat Bulk Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
            <button
              type="button"
              onClick={() => setPanelViewMode('explorer')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                panelViewMode === 'explorer'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Navegador de Arquivos (OS)</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                panelViewMode === 'cards'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cartões (Cards)</span>
            </button>
          </div>

          {panelViewMode === 'cards' && (
            <>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  All
                </button>
                {(Object.keys(EXTENSION_CATEGORY_LABELS) as WikiExtensionCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      categoryFilter === cat
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {EXTENSION_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>

              <div className="relative w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter extensions..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                />
              </div>
            </>
          )}
        </div>

        {isBureaucrat && (
          <div className="flex flex-wrap items-center gap-2">
            {hasMissingInFirestore && (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => void handleBulkSync('seed-missing')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/70 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {busyKey === 'bulk:seed-missing'
                    ? 'Initializing...'
                    : 'Save pending defaults to Firebase'}
                </span>
              </button>
            )}

            {!confirmResetOpen ? (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset defaults</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleBulkSync('reset-all')}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-700 text-white hover:bg-amber-800 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {busyKey === 'bulk:reset-all' ? 'Resetting...' : 'Confirm reset'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* OS File Explorer View (Default) or Cards Grid */}
      {panelViewMode === 'explorer' ? (
        <ExtensionsFileExplorer
          extensionsState={extensionsState}
          drafts={drafts}
          isBureaucrat={isBureaucrat}
          busyKey={busyKey}
          downloadingBundle={downloadingBundle}
          focusExtensionId={focusExtensionId}
          onClearFocusExtensionId={onClearFocusExtensionId}
          onToggleExtension={handleToggleExtension}
          onUpdateDraftSetting={updateDraftSetting}
          onApplyDraft={applyDraft}
          onSaveExtension={handleSaveExtension}
          onApplyJsonAndSave={handleApplyJsonAndSave}
          onDiscardDraft={discardDraft}
          onDownloadBrowserExtension={handleDownloadBrowserExtension}
          onFeedback={(msg) => {
            setErrorMsg(null);
            setFeedbackMsg(msg);
          }}
          onError={(msg) => {
            setFeedbackMsg(null);
            setErrorMsg(msg);
          }}
          existingPages={existingPages}
          siteTitle={siteTitle}
        />
      ) : filteredExtensions.length === 0 ? (
        <div className="py-10 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17]">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No extensions match the current filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredExtensions.map((ext) => {
            const draft = getDraft(ext);
            const dirty = isExtDirty(ext);
            const isCardBusy = busyKey === `ext:${ext.id}` || busyKey === `save:${ext.id}`;

            return (
              <section
                key={ext.id}
                aria-label={`Extension ${ext.name}`}
                className="flex flex-col justify-between p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] space-y-4"
              >
                <div className="space-y-3">
                  {/* Card Top Bar */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                          {ext.name}
                        </h3>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          :{ext.id}
                        </span>
                      </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{EXTENSION_CATEGORY_LABELS[ext.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-indigo-700 dark:text-indigo-300">
                      {EDITABLE_APP_FILE_CLASSIFICATION}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Database className="w-3 h-3 shrink-0" />
                      <span>{ext.persisted ? 'Firebase' : 'Local default'}</span>
                    </span>
                  </div>
                </div>

                {/* Accessible Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.enabled}
                  aria-label={`Toggle extension ${ext.name}`}
                  disabled={!isBureaucrat || isCardBusy}
                  onClick={() => void handleToggleExtension(ext)}
                  className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                    draft.enabled
                      ? 'border-blue-700 bg-blue-700 text-white hover:bg-blue-800'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      draft.enabled ? 'bg-emerald-300' : 'bg-slate-400 dark:bg-slate-500'
                    }`}
                  />
                  <span>{draft.enabled ? 'Active' : 'Disabled'}</span>
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {ext.description}
              </p>

              {/* Per-extension settings */}
              <ExtensionSettingsForm
                ext={ext}
                draft={draft}
                isBureaucrat={isBureaucrat}
                isBusy={isCardBusy}
                idPrefix="card"
                onUpdateSetting={(key, val) => updateDraftSetting(ext, key, val)}
                onDownloadBrowserExtension={() => void handleDownloadBrowserExtension()}
                downloadingBundle={downloadingBundle}
                onError={(msg) => setErrorMsg(msg)}
                existingPages={existingPages}
                siteTitle={siteTitle}
              />
            </div>

                {/* Card Audit & Save Footer */}
                <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <div
                    className="truncate"
                    title={ext.updatedAt ? formatAbsoluteTime(ext.updatedAt) : undefined}
                  >
                    {ext.persisted ? (
                      <span>
                        Configured by <strong>{ext.updatedByName}</strong> ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatRelativeTime(ext.updatedAt)}
                        </span>
                      </span>
                    ) : (
                      <span>Awaiting initial save by Bureaucrat</span>
                    )}
                  </div>

                  {isBureaucrat && (dirty || !ext.persisted) && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {dirty && (
                        <button
                          type="button"
                          disabled={isCardBusy}
                          onClick={() => discardDraft(ext)}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          Discard
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isCardBusy}
                        onClick={() => void handleSaveExtension(ext)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                      >
                        {busyKey === `save:${ext.id}` ? (
                          <span>Saving...</span>
                        ) : !dirty && !ext.persisted ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Pin to Firebase</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-3 h-3" />
                            <span>Save to Firebase</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
