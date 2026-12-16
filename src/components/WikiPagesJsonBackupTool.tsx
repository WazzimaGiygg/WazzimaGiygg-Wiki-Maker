import React from 'react';
import type { User } from 'firebase/auth';
import { Timestamp } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  FileArchive,
  FolderUp,
  Loader2,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { formatAbsoluteTime } from '../lib/markdownUtils';
import {
  bulkRestoreWikiPages,
  exportAllWikiPagesJsonZip,
  type ParsedWikiPagesImportBundle,
  parseWikiPagesBackupFiles,
  type WikiPagesRestoreMode,
  type WikiPagesRestoreProgress,
  type WikiPagesRestoreReport,
} from '../lib/wikiPagesBackupService';
import type { WikiPage } from '../types/wiki';

interface WikiPagesJsonBackupToolProps {
  currentUser: User;
  isBureaucrat: boolean;
  siteTitle?: string;
  existingPages: WikiPage[];
  variant?: 'full' | 'restore-panel';
  inputId?: string;
  onClose?: () => void;
  onAfterRestore: () => Promise<void> | void;
  onFeedback: (message: string) => void;
  onError: (message: string) => void;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const WikiPagesJsonBackupTool: React.FC<WikiPagesJsonBackupToolProps> = ({
  currentUser,
  isBureaucrat,
  siteTitle,
  existingPages,
  variant = 'full',
  inputId = 'wiki-pages-json-upload',
  onClose,
  onAfterRestore,
  onFeedback,
  onError,
}) => {
  const [exporting, setExporting] = React.useState(false);
  const [exportStatus, setExportStatus] = React.useState<string | null>(null);

  const [parsing, setParsing] = React.useState(false);
  const [isDragOver, setIsDragOver] = React.useState(false);
  const [bundle, setBundle] = React.useState<ParsedWikiPagesImportBundle | null>(null);
  const [selectedSlugs, setSelectedSlugs] = React.useState<Set<string>>(new Set());
  const [previewSearch, setPreviewSearch] = React.useState('');
  const [restoreMode, setRestoreMode] = React.useState<WikiPagesRestoreMode>('merge-skip');
  const [confirmText, setConfirmText] = React.useState('');

  const [restoring, setRestoring] = React.useState(false);
  const [progress, setProgress] = React.useState<WikiPagesRestoreProgress | null>(null);
  const [report, setReport] = React.useState<WikiPagesRestoreReport | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const livePagesBySlug = React.useMemo(() => {
    const map = new Map<string, WikiPage>();
    for (const p of existingPages) {
      map.set(p.slug, p);
    }
    return map;
  }, [existingPages]);

  const totalLivePublic = React.useMemo(
    () => existingPages.filter((p) => p.visibility !== 'private').length,
    [existingPages]
  );
  const totalLivePrivate = existingPages.length - totalLivePublic;

  const handleExportPagesZip = async () => {
    setExporting(true);
    setExportStatus('Preparing wiki pages ZIP archive...');
    try {
      const res = await exportAllWikiPagesJsonZip(currentUser, siteTitle, (msg) =>
        setExportStatus(msg)
      );
      onFeedback(
        `Exported ${res.pageCount} wiki ${res.pageCount === 1 ? 'page' : 'pages'} (${res.publicCount} public, ${res.privateCount} private) as individual .json files into ${res.fileName} (${formatByteSize(res.byteSize)}).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to export wiki pages ZIP.');
    } finally {
      setExporting(false);
      setExportStatus(null);
    }
  };

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setParsing(true);
    setReport(null);
    setConfirmText('');
    setPreviewSearch('');
    try {
      const parsed = await parseWikiPagesBackupFiles(files, {
        uid: currentUser.uid,
        displayName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Administrator',
      });
      setBundle(parsed);
      setSelectedSlugs(new Set(parsed.pages.map((p) => p.slug)));
    } catch (err) {
      setBundle(null);
      setSelectedSlugs(new Set());
      onError(err instanceof Error ? err.message : 'Failed to parse uploaded wiki page files.');
    } finally {
      setParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleReset = () => {
    setBundle(null);
    setSelectedSlugs(new Set());
    setPreviewSearch('');
    setConfirmText('');
    setProgress(null);
    setReport(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const newPageCountInBundle = React.useMemo(() => {
    if (!bundle) return 0;
    return bundle.pages.filter((p) => !livePagesBySlug.has(p.slug)).length;
  }, [bundle, livePagesBySlug]);

  const existingPageCountInBundle = bundle ? bundle.pages.length - newPageCountInBundle : 0;

  const filteredPreviewPages = React.useMemo(() => {
    if (!bundle) return [];
    const q = previewSearch.trim().toLowerCase();
    if (!q) return bundle.pages;
    return bundle.pages.filter(
      (p) =>
        p.slug.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [bundle, previewSearch]);

  const toggleSlug = (slug: string) => {
    setSelectedSlugs((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) {
        next.delete(slug);
      } else {
        next.add(slug);
      }
      return next;
    });
  };

  const selectAll = () => {
    if (!bundle) return;
    setSelectedSlugs(new Set(bundle.pages.map((p) => p.slug)));
  };

  const selectOnlyMissing = () => {
    if (!bundle) return;
    setSelectedSlugs(
      new Set(bundle.pages.filter((p) => !livePagesBySlug.has(p.slug)).map((p) => p.slug))
    );
  };

  const deselectAll = () => {
    setSelectedSlugs(new Set());
  };

  const handleExecuteRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle || selectedSlugs.size === 0) return;
    if (confirmText.trim().toUpperCase() !== 'RESTORE') return;

    setRestoring(true);
    setReport(null);
    try {
      const result = await bulkRestoreWikiPages({
        pages: bundle.pages,
        mode: restoreMode,
        actor: currentUser,
        isBureaucrat,
        selectedSlugs,
        onProgress: (p) => setProgress(p),
      });

      setReport(result);
      setConfirmText('');

      if (result.errors > 0) {
        onError(
          `Bulk restore finished with ${result.errors} ${result.errors === 1 ? 'error' : 'errors'}: ${result.created} created, ${result.updated} updated, ${result.skipped} skipped.`
        );
      } else {
        onFeedback(
          `Wiki pages restored: ${result.created} created, ${result.updated} updated, ${result.skipped} skipped.`
        );
      }

      await onAfterRestore();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Bulk wiki page restore failed.');
    } finally {
      setRestoring(false);
    }
  };

  const isBusy = exporting || parsing || restoring;

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/40 dark:bg-[#0b0f17] space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono text-blue-700 dark:text-blue-400">
            <FileArchive className="w-3.5 h-3.5" />
            <span>Wiki Pages JSON Archive &amp; Bulk Restore</span>
          </div>
          <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
            {variant === 'restore-panel'
              ? 'Bulk Restore Wiki Pages from ZIP or JSON Backup'
              : 'Export & Restore Individual Page JSON Files'}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            {variant === 'restore-panel'
              ? 'Upload an exported pages ZIP archive or select multiple individual <slug>.json text files to preview conflicts and bulk-restore wiki articles.'
              : 'Export every public and private wiki page into a ZIP archive with one individual <slug>.json text file per page inside the pages folder, or upload an archive / text JSON files to bulk-restore wiki content.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {variant === 'full' && (
            <button
              type="button"
              onClick={() => void handleExportPagesZip()}
              disabled={isBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileArchive className="w-3.5 h-3.5" />
              )}
              <span>Export All Pages JSON (.zip)</span>
            </button>
          )}

          {bundle && (
            <button
              type="button"
              onClick={handleReset}
              disabled={restoring}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Selection</span>
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              disabled={restoring}
              aria-label="Close bulk restore panel"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Inventory Summary Line (Full Variant) */}
      {variant === 'full' && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
          <span>
            Live Wiki Pages:{' '}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {existingPages.length.toLocaleString('en-US')}
            </strong>
          </span>
          <span>
            Public:{' '}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {totalLivePublic.toLocaleString('en-US')}
            </strong>
          </span>
          <span>
            Private:{' '}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {totalLivePrivate.toLocaleString('en-US')}
            </strong>
          </span>
          <span>
            Package Layout:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              pages/&lt;slug&gt;.json + manifest.json
            </strong>
          </span>
          {exportStatus && (
            <span className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-400 font-medium">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{exportStatus}</span>
            </span>
          )}
        </div>
      )}

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!restoring) setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (!restoring && e.dataTransfer.files.length > 0) {
            void handleFilesSelected(e.dataTransfer.files);
          }
        }}
        className={`border border-dashed rounded-xl p-5 text-center transition-colors ${
          isDragOver
            ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/20'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623]'
        }`}
      >
        <input
          ref={fileInputRef}
          id={inputId}
          type="file"
          multiple
          accept=".zip,.json,.txt,application/zip,application/json,text/plain"
          onChange={(e) => {
            if (e.target.files) {
              void handleFilesSelected(e.target.files);
            }
          }}
          disabled={isBusy}
          className="sr-only"
        />

        <div className="flex flex-col items-center gap-2">
          <div className="w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] flex items-center justify-center text-slate-600 dark:text-slate-300">
            {parsing ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            ) : (
              <FolderUp className="w-4 h-4" />
            )}
          </div>

          <div className="space-y-0.5">
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
              Drag &amp; drop a <code className="font-mono">.zip</code> pages backup or individual{' '}
              <code className="font-mono">&lt;slug&gt;.json</code> files here
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Supports exported page JSON ZIP archives, multiple individual page JSON files, or{' '}
              <code className="font-mono">pages.json</code> collection files
            </p>
          </div>

          <label
            htmlFor={inputId}
            className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Select ZIP or JSON Files</span>
          </label>
        </div>
      </div>

      {/* Parsed Bundle Preview & Execution Form */}
      {bundle && (
        <form onSubmit={handleExecuteRestore} className="space-y-4">
          {/* Bundle Metadata & Warnings */}
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] space-y-2">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>
                Files:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {bundle.loadedFileNames.length}
                </strong>
              </span>
              <span>
                Parsed Pages:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {bundle.pages.length.toLocaleString('en-US')}
                </strong>{' '}
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  ({bundle.publicCount} public · {bundle.privateCount} private)
                </span>
              </span>
              <span>
                New:{' '}
                <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {newPageCountInBundle}
                </strong>
              </span>
              <span>
                Existing:{' '}
                <strong className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                  {existingPageCountInBundle}
                </strong>
              </span>
              {bundle.errors.length > 0 && (
                <span>
                  Invalid:{' '}
                  <strong className="font-mono tabular-nums text-red-700 dark:text-red-400">
                    {bundle.errors.length}
                  </strong>
                </span>
              )}
              {bundle.exportedAt && (
                <span>
                  Exported:{' '}
                  <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {Number.isNaN(Date.parse(bundle.exportedAt))
                      ? bundle.exportedAt
                      : formatAbsoluteTime(Timestamp.fromDate(new Date(bundle.exportedAt)))}
                  </strong>
                </span>
              )}
            </div>

            {(bundle.warnings.length > 0 || bundle.errors.length > 0) && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] space-y-1">
                {bundle.errors.slice(0, 5).map((err, idx) => (
                  <div
                    key={`err-${idx}`}
                    className="flex items-start gap-1.5 text-red-700 dark:text-red-400"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      <span className="font-mono">{err.sourceFile}</span>: {err.reason}
                    </span>
                  </div>
                ))}
                {bundle.warnings.slice(0, 5).map((warn, idx) => (
                  <div
                    key={`warn-${idx}`}
                    className="flex items-start gap-1.5 text-amber-800 dark:text-amber-300"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{warn}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pages Selection Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0f1623]">
            <div className="px-3.5 py-2.5 bg-slate-50/80 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  Select pages to restore ({selectedSlugs.size}/{bundle.pages.length})
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={selectAll}
                    disabled={restoring}
                    className="font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    Select all
                  </button>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <button
                    type="button"
                    onClick={selectOnlyMissing}
                    disabled={restoring || newPageCountInBundle === 0}
                    className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50 whitespace-nowrap"
                  >
                    Only missing ({newPageCountInBundle})
                  </button>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <button
                    type="button"
                    onClick={deselectAll}
                    disabled={restoring}
                    className="font-medium text-slate-600 dark:text-slate-400 hover:underline whitespace-nowrap"
                  >
                    Deselect all
                  </button>
                </div>
              </div>

              {bundle.pages.length > 6 && (
                <div className="relative w-full sm:w-60">
                  <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={previewSearch}
                    onChange={(e) => setPreviewSearch(e.target.value)}
                    placeholder="Filter parsed pages..."
                    className="w-full pl-7 pr-2.5 py-1 text-[11px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                  />
                </div>
              )}
            </div>

            <div className="max-h-72 overflow-y-auto overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2 px-3.5 w-8">Restore</th>
                    <th className="py-2 px-3.5">Page</th>
                    <th className="py-2 px-3.5">Access &amp; Category</th>
                    <th className="py-2 px-3.5 text-right">Backup Ver.</th>
                    <th className="py-2 px-3.5">Status vs. Live Wiki</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredPreviewPages.map((p) => {
                    const live = livePagesBySlug.get(p.slug);
                    const checked = selectedSlugs.has(p.slug);
                    return (
                      <tr
                        key={p.slug}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                      >
                        <td className="py-2 px-3.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={restoring}
                            onChange={() => toggleSlug(p.slug)}
                            aria-label={`Include :${p.slug}`}
                          />
                        </td>
                        <td className="py-2 px-3.5">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {p.title}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            :{p.slug}
                          </div>
                          {p.warnings.length > 0 && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                              {p.warnings[0]}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {p.visibility === 'private' ? 'Private' : 'Public'}
                          {p.isLocked ? ' · Locked' : ''} · {p.category}
                        </td>
                        <td className="py-2 px-3.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          v{p.version}
                        </td>
                        <td className="py-2 px-3.5 whitespace-nowrap">
                          {live ? (
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              Exists (live v<span className="font-mono tabular-nums">{live.version}</span>)
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              New page (will create)
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Conflict Strategy */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors bg-white dark:bg-[#0f1623] ${
                restoreMode === 'merge-skip'
                  ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/40'
              }`}
            >
              <input
                type="radio"
                name={`${inputId}-mode`}
                checked={restoreMode === 'merge-skip'}
                onChange={() => setRestoreMode('merge-skip')}
                disabled={restoring}
                className="mt-0.5"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Merge &amp; Skip Existing Pages
                </div>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Creates missing pages from the backup without altering pages that already exist.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors bg-white dark:bg-[#0f1623] ${
                restoreMode === 'overwrite'
                  ? 'border-amber-600 bg-amber-50/40 dark:bg-amber-950/20'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/40'
              }`}
            >
              <input
                type="radio"
                name={`${inputId}-mode`}
                checked={restoreMode === 'overwrite'}
                onChange={() => setRestoreMode('overwrite')}
                disabled={restoring}
                className="mt-0.5"
              />
              <div className="text-xs">
                <div className="font-semibold text-amber-800 dark:text-amber-300">
                  Overwrite Matching Pages
                </div>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Creates missing pages and replaces content on existing pages with backup copies.
                </p>
              </div>
            </label>
          </div>

          {/* Role Behavior Notice + Confirmation Submit */}
          <div className="flex flex-wrap items-end justify-between gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623]">
            <div className="space-y-1.5 flex-1 min-w-[240px]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBureaucrat
                  ? 'Bureaucrat mode: restores original page authors, versions, and timestamps.'
                  : 'Administrator mode: restores page content cleanly (missing pages start at v1; overwritten pages increment live version).'}
              </p>
              <label
                htmlFor={`${inputId}-confirm`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Type <span className="font-mono font-semibold">RESTORE</span> to confirm bulk page{' '}
                {restoreMode === 'overwrite' ? 'overwrite' : 'merge'}
              </label>
              <input
                id={`${inputId}-confirm`}
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="RESTORE"
                disabled={restoring}
                className="w-full max-w-xs px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>

            <button
              type="submit"
              disabled={
                restoring ||
                selectedSlugs.size === 0 ||
                confirmText.trim().toUpperCase() !== 'RESTORE'
              }
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-white disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer ${
                restoreMode === 'overwrite'
                  ? 'bg-amber-700 hover:bg-amber-800'
                  : 'bg-blue-700 hover:bg-blue-800'
              }`}
            >
              {restoring ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                {restoring
                  ? 'Restoring Pages...'
                  : `Restore ${selectedSlugs.size} ${selectedSlugs.size === 1 ? 'Page' : 'Pages'}`}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Live Progress */}
      {restoring && progress && (
        <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-blue-900 dark:text-blue-200">
              Restoring {progress.currentSlug ? `:${progress.currentSlug}` : 'pages'}...
            </span>
            <span className="font-mono tabular-nums text-blue-800 dark:text-blue-300">
              {progress.processed} / {progress.total}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-blue-100 dark:bg-blue-950 overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-150"
              style={{
                width: `${
                  progress.total > 0
                    ? Math.min(100, Math.round((progress.processed / progress.total) * 100))
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Post-Restore Report */}
      {report && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0f1623]">
          <div className="px-4 py-3 bg-slate-50/80 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              {report.errors === 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              )}
              <span>Wiki Pages Restore Summary</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
              <span className="text-emerald-700 dark:text-emerald-400">
                Created: {report.created}
              </span>
              <span className="text-blue-700 dark:text-blue-400">Updated: {report.updated}</span>
              <span>Skipped: {report.skipped}</span>
              <span className={report.errors > 0 ? 'text-red-700 dark:text-red-400' : ''}>
                Errors: {report.errors}
              </span>
            </div>
          </div>

          {report.results.length > 0 && (
            <div className="max-h-56 overflow-y-auto overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2 px-3.5">Page</th>
                    <th className="py-2 px-3.5">Result</th>
                    <th className="py-2 px-3.5 text-right">Version</th>
                    <th className="py-2 px-3.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {report.results.map((item) => (
                    <tr key={item.slug}>
                      <td className="py-2 px-3.5">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {item.title}
                        </span>{' '}
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          :{item.slug}
                        </span>
                      </td>
                      <td className="py-2 px-3.5 font-medium whitespace-nowrap">
                        {item.action === 'created' && (
                          <span className="text-emerald-700 dark:text-emerald-400">Created</span>
                        )}
                        {item.action === 'updated' && (
                          <span className="text-blue-700 dark:text-blue-400">Updated</span>
                        )}
                        {item.action === 'skipped' && (
                          <span className="text-slate-500 dark:text-slate-400">Skipped</span>
                        )}
                        {item.action === 'error' && (
                          <span className="text-red-700 dark:text-red-400">Error</span>
                        )}
                      </td>
                      <td className="py-2 px-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {item.version ? `v${item.version}` : '—'}
                      </td>
                      <td className="py-2 px-3.5 text-[11px] text-slate-600 dark:text-slate-400">
                        {item.message || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
