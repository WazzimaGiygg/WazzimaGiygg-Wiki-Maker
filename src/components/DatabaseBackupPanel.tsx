import React from 'react';
import type { User } from 'firebase/auth';
import { Timestamp } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileArchive,
  FileText,
  Folder,
  FolderUp,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import {
  BACKUP_COLLECTIONS,
  type BackupCollectionKey,
  type BackupRestoreMode,
  type BackupRestoreReport,
  COLLECTION_FOLDER_TYPE_LABEL,
  EDITABLE_APP_FILE_CLASSIFICATION,
  exportAllCollectionsZip,
  exportSingleCollectionJson,
  exportUnifiedDatabaseJson,
  JSON_TEXT_FILE_TYPE_LABEL,
  parseBackupUploadFiles,
  type ParsedBackupBundle,
  restoreDatabaseBackupBundle,
  type RestoreProgressState,
  SUBCOLLECTION_FOLDER_TYPE_LABEL,
} from '../lib/databaseBackupService';
import type { OsExplorerTree } from '../lib/databaseFileSystem';
import { loadFirebaseExplorerSnapshot } from '../lib/databaseFileSystemLoader';
import { formatAbsoluteTime } from '../lib/markdownUtils';
import type { WikiPage } from '../types/wiki';
import { FirebaseFileExplorer } from './FirebaseFileExplorer';
import { WikiPagesJsonBackupTool } from './WikiPagesJsonBackupTool';

interface DatabaseBackupPanelProps {
  currentUser: User;
  isBureaucrat: boolean;
  siteTitle?: string;
  existingPages?: WikiPage[];
  onAfterRestore: () => Promise<void> | void;
  onOpenExtensionManager?: (extensionId: string) => void;
  onFeedback: (message: string) => void;
  onError: (message: string) => void;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const CATEGORY_LABELS: Record<string, string> = {
  core: 'Core',
  subcollection: 'Subcollection',
  governance: 'Governance',
  media: 'Media',
};

export const DatabaseBackupPanel: React.FC<DatabaseBackupPanelProps> = ({
  currentUser,
  isBureaucrat,
  siteTitle,
  existingPages = [],
  onAfterRestore,
  onOpenExtensionManager,
  onFeedback,
  onError,
}) => {
  const [counts, setCounts] = React.useState<Record<BackupCollectionKey, number> | null>(null);
  const [totalDocs, setTotalDocs] = React.useState<number | null>(null);
  const [explorerTree, setExplorerTree] = React.useState<OsExplorerTree | null>(null);
  const [lastScannedAt, setLastScannedAt] = React.useState<string | null>(null);
  const [scanning, setScanning] = React.useState(true);

  const [exportBusyKey, setExportBusyKey] = React.useState<string | null>(null);
  const [statusLabel, setStatusLabel] = React.useState<string | null>(null);

  const [parsedBundle, setParsedBundle] = React.useState<ParsedBackupBundle | null>(null);
  const [selectedKeys, setSelectedKeys] = React.useState<Set<BackupCollectionKey>>(new Set());
  const [restoreMode, setRestoreMode] = React.useState<BackupRestoreMode>('merge-skip');
  const [confirmText, setConfirmText] = React.useState('');
  const [parsingUpload, setParsingUpload] = React.useState(false);
  const [isDragOver, setIsDragOver] = React.useState(false);

  const [restoring, setRestoring] = React.useState(false);
  const [restoreProgress, setRestoreProgress] = React.useState<RestoreProgressState | null>(null);
  const [restoreReport, setRestoreReport] = React.useState<BackupRestoreReport | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const scanInventory = React.useCallback(async () => {
    setScanning(true);
    setStatusLabel('Scanning Firestore folders & text JSON files...');
    try {
      const result = await loadFirebaseExplorerSnapshot({
        isBureaucrat,
        siteTitle,
        onProgress: (msg) => setStatusLabel(msg),
      });
      setCounts(result.counts);
      setTotalDocs(result.totalDocuments);
      setExplorerTree(result.tree);
      setLastScannedAt(new Date().toISOString());
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to scan Firestore database.');
    } finally {
      setScanning(false);
      setStatusLabel(null);
    }
  }, [isBureaucrat, siteTitle, onError]);

  React.useEffect(() => {
    void scanInventory();
  }, [scanInventory]);

  const handleExportAllZip = async () => {
    setExportBusyKey('all-zip');
    setStatusLabel('Preparing full database JSON archive...');
    try {
      const res = await exportAllCollectionsZip(currentUser, siteTitle, (msg) =>
        setStatusLabel(msg)
      );
      setCounts(res.counts);
      setTotalDocs(res.totalDocuments);
      setLastScannedAt(new Date().toISOString());
      onFeedback(
        `Exported ${res.totalDocuments} documents across ${res.fileCount} JSON files into ${res.fileName} (${formatByteSize(
          res.byteSize
        )}).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to export database ZIP backup.');
    } finally {
      setExportBusyKey(null);
      setStatusLabel(null);
    }
  };

  const handleExportUnifiedJson = async () => {
    setExportBusyKey('unified-json');
    setStatusLabel('Generating unified JSON backup...');
    try {
      const res = await exportUnifiedDatabaseJson(currentUser, siteTitle, (msg) =>
        setStatusLabel(msg)
      );
      setCounts(res.counts);
      setTotalDocs(res.totalDocuments);
      setLastScannedAt(new Date().toISOString());
      onFeedback(
        `Exported ${res.totalDocuments} database documents into ${res.fileName} (${formatByteSize(
          res.byteSize
        )}).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to export unified JSON backup.');
    } finally {
      setExportBusyKey(null);
      setStatusLabel(null);
    }
  };

  const handleExportSingleCollection = async (key: BackupCollectionKey) => {
    setExportBusyKey(`col:${key}`);
    setStatusLabel(`Exporting ${key}.json...`);
    try {
      const res = await exportSingleCollectionJson(key, (msg) => setStatusLabel(msg));
      onFeedback(
        `Exported ${res.count} ${res.count === 1 ? 'record' : 'records'} to ${res.fileName} (${formatByteSize(
          res.byteSize
        )}).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : `Failed to export ${key}.json.`);
    } finally {
      setExportBusyKey(null);
      setStatusLabel(null);
    }
  };

  const processSelectedFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setParsingUpload(true);
    setRestoreReport(null);
    setConfirmText('');
    try {
      const bundle = await parseBackupUploadFiles(files);
      setParsedBundle(bundle);
      setSelectedKeys(new Set(bundle.orderedKeys));
    } catch (err) {
      setParsedBundle(null);
      setSelectedKeys(new Set());
      onError(err instanceof Error ? err.message : 'Failed to read uploaded backup files.');
    } finally {
      setParsingUpload(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleToggleKey = (key: BackupCollectionKey) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleSelectAllParsed = () => {
    if (!parsedBundle) return;
    setSelectedKeys(new Set(parsedBundle.orderedKeys));
  };

  const handleClearAllParsedSelection = () => {
    setSelectedKeys(new Set());
  };

  const handleResetUpload = () => {
    setParsedBundle(null);
    setSelectedKeys(new Set());
    setConfirmText('');
    setRestoreProgress(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const selectedRecordTotal = React.useMemo(() => {
    if (!parsedBundle) return 0;
    let sum = 0;
    for (const key of selectedKeys) {
      sum += parsedBundle.datasets[key]?.records.length ?? 0;
    }
    return sum;
  }, [parsedBundle, selectedKeys]);

  const handleExecuteRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBureaucrat || !parsedBundle || selectedKeys.size === 0) return;
    if (confirmText.trim().toUpperCase() !== 'RESTORE') return;

    setRestoring(true);
    setRestoreReport(null);
    try {
      const report = await restoreDatabaseBackupBundle({
        bundle: parsedBundle,
        selectedCollections: Array.from(selectedKeys),
        mode: restoreMode,
        actor: currentUser,
        onProgress: (progress) => setRestoreProgress(progress),
      });

      setRestoreReport(report);
      setConfirmText('');

      if (report.totalErrors > 0) {
        onError(
          `Restore completed with ${report.totalErrors} ${
            report.totalErrors === 1 ? 'error' : 'errors'
          }: ${report.totalCreated} created, ${report.totalUpdated} updated, ${report.totalSkipped} skipped.`
        );
      } else {
        onFeedback(
          `Database backup restored successfully: ${report.totalCreated} created, ${report.totalUpdated} updated, ${report.totalSkipped} skipped.`
        );
      }

      await scanInventory();
      await onAfterRestore();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Database restore failed.');
    } finally {
      setRestoring(false);
    }
  };

  const isBusy = Boolean(exportBusyKey) || restoring || parsingUpload;

  return (
    <div className="space-y-6">
      {/* OS-Style Firebase File Explorer (Collections = Folders · JSON = Text Files · Extensions = Editable Apps) */}
      <FirebaseFileExplorer
        tree={explorerTree}
        loading={scanning}
        isBureaucrat={isBureaucrat}
        onRefresh={scanInventory}
        onOpenExtensionEditor={onOpenExtensionManager}
        onFeedback={onFeedback}
        onError={onError}
      />

      {/* Individual Wiki Pages ZIP (.json text per page) Export & Bulk Restore */}
      <WikiPagesJsonBackupTool
        currentUser={currentUser}
        isBureaucrat={isBureaucrat}
        siteTitle={siteTitle}
        existingPages={existingPages}
        variant="full"
        inputId="db-tab-wiki-pages-json-input"
        onAfterRestore={async () => {
          await scanInventory();
          await onAfterRestore();
        }}
        onFeedback={onFeedback}
        onError={onError}
      />

      {/* Export Header & Actions */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/40 dark:bg-[#0b0f17] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-blue-700 dark:text-blue-400">
              <Database className="w-3.5 h-3.5" />
              <span>Firestore Text-JSON Backup &amp; Folder Recovery</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Export All Collection Folders &amp; Subcollections
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              Download every Firestore collection folder as structured JSON text files (
              <code className="font-mono">text/plain</code>) — individually, in a single unified
              text JSON file, or packaged together in a ZIP archive with full Timestamp and
              subcollection hierarchy preservation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void scanInventory()}
              disabled={scanning || isBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
              <span>Refresh Folders</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportUnifiedJson()}
              disabled={isBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {exportBusyKey === 'unified-json' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              <span>Export Unified JSON (Text)</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportAllZip()}
              disabled={isBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {exportBusyKey === 'all-zip' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileArchive className="w-3.5 h-3.5" />
              )}
              <span>Export All JSON (.zip)</span>
            </button>
          </div>
        </div>

        {/* Live Telemetry Metadata Row (unboxed, tabular) */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
          <span>
            Collections:{' '}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {BACKUP_COLLECTIONS.length}
            </strong>
          </span>
          <span>
            Total Documents:{' '}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {totalDocs === null ? '—' : totalDocs.toLocaleString('en-US')}
            </strong>
          </span>
          <span>
            Last Scan:{' '}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {lastScannedAt
                ? formatAbsoluteTime(Timestamp.fromDate(new Date(lastScannedAt)))
                : 'Scanning...'}
            </strong>
          </span>
          {statusLabel && (
            <span className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-400 font-medium">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{statusLabel}</span>
            </span>
          )}
        </div>
      </div>

      {/* Collection Inventory Table */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-3.5">Pasta (Coleção / Caminho)</th>
                <th className="py-2.5 px-3.5">Classificação</th>
                <th className="py-2.5 px-3.5">Arquivo de texto (JSON)</th>
                <th className="py-2.5 px-3.5 text-right">Records</th>
                <th className="py-2.5 px-3.5 text-right">Individual Export</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {BACKUP_COLLECTIONS.map((meta) => {
                const count = counts ? counts[meta.key] : null;
                const rowBusy = exportBusyKey === `col:${meta.key}`;
                const isExtensionsCollection = meta.key === 'extensions';
                const folderClass = isExtensionsCollection
                  ? 'Pasta das Extensões (/sistema/extensoes/extensions)'
                  : meta.category === 'subcollection'
                  ? SUBCOLLECTION_FOLDER_TYPE_LABEL
                  : COLLECTION_FOLDER_TYPE_LABEL;
                return (
                  <tr
                    key={meta.key}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                  >
                    <td className="py-2.5 px-3.5">
                      <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                        <Folder className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                        <span>{meta.label}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 pl-5">
                        {isExtensionsCollection
                          ? `/sistema/extensoes/extensions · Firestore: ${meta.firestorePathPattern}`
                          : meta.firestorePathPattern}
                      </div>
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      <div>{folderClass}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-500">
                        {isExtensionsCollection
                          ? 'Sistema · Extensões'
                          : CATEGORY_LABELS[meta.category] ?? meta.category}
                        {meta.appendOnly ? ' · Append-only' : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span>{meta.fileName}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 pl-5">
                        {isExtensionsCollection
                          ? `${EDITABLE_APP_FILE_CLASSIFICATION} (editável)`
                          : `${JSON_TEXT_FILE_TYPE_LABEL} (text/plain)`}
                      </div>
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {count === null ? '—' : count.toLocaleString('en-US')}
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleExportSingleCollection(meta.key)}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {rowBusy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Download className="w-3 h-3" />
                        )}
                        <span>Download .json</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upload & Restore Section */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400">
              <Upload className="w-3.5 h-3.5" />
              <span>Restore from JSON Backup</span>
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Upload Backup JSON Files or ZIP Archive
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              Upload all individual collection <code className="font-mono">.json</code> files at
              once, a unified <code className="font-mono">.json</code> backup file, or an exported{' '}
              <code className="font-mono">.zip</code> archive. Records are validated against
              Firestore schema rules and restored in parent-before-subcollection order.
            </p>
          </div>

          {parsedBundle && (
            <button
              type="button"
              onClick={handleResetUpload}
              disabled={restoring}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Uploaded Files</span>
            </button>
          )}
        </div>

        {!isBureaucrat ? (
          <div className="flex items-start gap-3 p-4 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <div>
              <div className="font-semibold">Bureaucrat Privileges Required for Restore</div>
              <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                Administrators may inspect live collection counts and export JSON backups, while
                writing restored backup records across collections is restricted by Firestore
                security rules to Bureaucrat accounts.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Dropzone & Multi-File Picker */}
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
                  void processSelectedFiles(e.dataTransfer.files);
                }
              }}
              className={`border border-dashed rounded-xl p-6 text-center transition-colors ${
                isDragOver
                  ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/20'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0b0f17]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".json,.txt,.zip,application/json,text/plain,application/zip"
                onChange={(e) => {
                  if (e.target.files) {
                    void processSelectedFiles(e.target.files);
                  }
                }}
                className="sr-only"
                id="db-backup-file-input"
                disabled={restoring || parsingUpload}
              />

              <div className="flex flex-col items-center gap-2">
                <div className="w-10 h-10 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300">
                  {parsingUpload ? (
                    <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                  ) : (
                    <FolderUp className="w-5 h-5" />
                  )}
                </div>

                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Drag &amp; drop all backup <code className="font-mono">.json</code> files or a{' '}
                    <code className="font-mono">.zip</code> archive here
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Multi-file JSON upload supported (e.g., select{' '}
                    <code className="font-mono">pages.json</code>,{' '}
                    <code className="font-mono">page_revisions.json</code>,{' '}
                    <code className="font-mono">collaborators.json</code>, etc. together)
                  </p>
                </div>

                <label
                  htmlFor="db-backup-file-input"
                  className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Select JSON / ZIP Files</span>
                </label>
              </div>
            </div>

            {/* Parsed Bundle Preview & Restore Controls */}
            {parsedBundle && (
              <form onSubmit={handleExecuteRestore} className="space-y-4">
                {/* Metadata & Warnings */}
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] space-y-2">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span>
                      Loaded Files:{' '}
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {parsedBundle.loadedFileNames.length}
                      </strong>
                    </span>
                    <span>
                      Recognized Collections:{' '}
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {parsedBundle.orderedKeys.length}
                      </strong>
                    </span>
                    <span>
                      Valid Records:{' '}
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {parsedBundle.totalValidRecords.toLocaleString('en-US')}
                      </strong>
                    </span>
                    {parsedBundle.exportedAt && (
                      <span>
                        Backup Date:{' '}
                        <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {Number.isNaN(Date.parse(parsedBundle.exportedAt))
                            ? parsedBundle.exportedAt
                            : formatAbsoluteTime(
                                Timestamp.fromDate(new Date(parsedBundle.exportedAt))
                              )}
                        </strong>
                      </span>
                    )}
                    {parsedBundle.sourceProjectId && (
                      <span>
                        Source Project:{' '}
                        <strong className="font-mono text-slate-900 dark:text-slate-100">
                          {parsedBundle.sourceProjectId}
                        </strong>
                      </span>
                    )}
                  </div>

                  {parsedBundle.warnings.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
                      {parsedBundle.warnings.map((w, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Collection Checklist */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-slate-50/70 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      Select collections to restore ({selectedKeys.size}/
                      {parsedBundle.orderedKeys.length} selected ·{' '}
                      <span className="font-mono tabular-nums">
                        {selectedRecordTotal.toLocaleString('en-US')}
                      </span>{' '}
                      records)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSelectAllParsed}
                        disabled={restoring}
                        className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                      >
                        Select all
                      </button>
                      <span className="text-slate-300 dark:text-slate-700">|</span>
                      <button
                        type="button"
                        onClick={handleClearAllParsedSelection}
                        disabled={restoring}
                        className="text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:underline whitespace-nowrap"
                      >
                        Deselect all
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <th className="py-2 px-3.5 w-8">Include</th>
                          <th className="py-2 px-3.5">Collection</th>
                          <th className="py-2 px-3.5">Source</th>
                          <th className="py-2 px-3.5 text-right">Valid</th>
                          <th className="py-2 px-3.5 text-right">Invalid</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {parsedBundle.orderedKeys.map((key) => {
                          const item = parsedBundle.datasets[key]!;
                          const checked = selectedKeys.has(key);
                          return (
                            <tr
                              key={key}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40"
                            >
                              <td className="py-2 px-3.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={restoring || item.records.length === 0}
                                  onChange={() => handleToggleKey(key)}
                                  aria-label={`Include ${item.meta.label}`}
                                />
                              </td>
                              <td className="py-2 px-3.5">
                                <div className="font-medium text-slate-900 dark:text-slate-100">
                                  {item.meta.label}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.meta.firestorePathPattern}
                                </div>
                                {item.warnings.length > 0 && (
                                  <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                                    {item.warnings[0]}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-3.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                {item.sourceFiles.join(', ')}
                              </td>
                              <td className="py-2 px-3.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                {item.records.length.toLocaleString('en-US')}
                              </td>
                              <td className="py-2 px-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                {item.invalidCount}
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
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      restoreMode === 'merge-skip'
                        ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="backup-restore-mode"
                      checked={restoreMode === 'merge-skip'}
                      onChange={() => setRestoreMode('merge-skip')}
                      disabled={restoring}
                      className="mt-0.5"
                    />
                    <div className="text-xs">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        Merge &amp; Skip Existing (Safe Additive Restore)
                      </div>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        Creates missing documents from the backup without modifying records that
                        already exist in Firestore.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      restoreMode === 'overwrite'
                        ? 'border-amber-600 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="backup-restore-mode"
                      checked={restoreMode === 'overwrite'}
                      onChange={() => setRestoreMode('overwrite')}
                      disabled={restoring}
                      className="mt-0.5"
                    />
                    <div className="text-xs">
                      <div className="font-semibold text-amber-800 dark:text-amber-300">
                        Overwrite Matching Records
                      </div>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        Replaces existing documents with backup payloads. Immutable LGPD audit logs
                        and your active Bureaucrat account remain protected.
                      </p>
                    </div>
                  </label>
                </div>

                {/* Typed Confirmation + Submit */}
                <div className="flex flex-wrap items-end justify-between gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17]">
                  <div className="space-y-1.5 flex-1 min-w-[220px] max-w-sm">
                    <label
                      htmlFor="backup-restore-confirm-input"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Type <span className="font-mono font-semibold">RESTORE</span> to execute{' '}
                      {restoreMode === 'overwrite' ? 'overwrite' : 'merge'} restore
                    </label>
                    <input
                      id="backup-restore-confirm-input"
                      type="text"
                      value={confirmText}
                      onChange={(e) => setConfirmText(e.target.value)}
                      placeholder="RESTORE"
                      disabled={restoring}
                      className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={
                      restoring ||
                      selectedKeys.size === 0 ||
                      selectedRecordTotal === 0 ||
                      confirmText.trim().toUpperCase() !== 'RESTORE'
                    }
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-white disabled:opacity-50 whitespace-nowrap shrink-0 ${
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
                        ? 'Restoring Database...'
                        : `Restore ${selectedRecordTotal.toLocaleString('en-US')} Records`}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {/* Live Progress Bar */}
            {restoring && restoreProgress && (
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-blue-900 dark:text-blue-200">
                    Restoring {restoreProgress.currentLabel}...
                  </span>
                  <span className="font-mono tabular-nums text-blue-800 dark:text-blue-300">
                    {restoreProgress.processedRecords} / {restoreProgress.totalRecords}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-blue-100 dark:bg-blue-950 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-150"
                    style={{
                      width: `${
                        restoreProgress.totalRecords > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (restoreProgress.processedRecords / restoreProgress.totalRecords) *
                                  100
                              )
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Post-Restore Report */}
            {restoreReport && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50/70 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {restoreReport.totalErrors === 0 ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    )}
                    <span>Restore Summary ({restoreReport.mode})</span>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    <span>Created: {restoreReport.totalCreated}</span>
                    <span>Updated: {restoreReport.totalUpdated}</span>
                    <span>Skipped: {restoreReport.totalSkipped}</span>
                    <span
                      className={
                        restoreReport.totalErrors > 0 ? 'text-red-700 dark:text-red-400' : ''
                      }
                    >
                      Errors: {restoreReport.totalErrors}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        <th className="py-2 px-3.5">Collection</th>
                        <th className="py-2 px-3.5 text-right">Created</th>
                        <th className="py-2 px-3.5 text-right">Updated</th>
                        <th className="py-2 px-3.5 text-right">Skipped</th>
                        <th className="py-2 px-3.5 text-right">Errors</th>
                        <th className="py-2 px-3.5">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {restoreReport.collections.map((col) => (
                        <tr key={col.key}>
                          <td className="py-2 px-3.5 font-medium text-slate-900 dark:text-slate-100">
                            {col.label}
                          </td>
                          <td className="py-2 px-3.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {col.created}
                          </td>
                          <td className="py-2 px-3.5 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400">
                            {col.updated}
                          </td>
                          <td className="py-2 px-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {col.skipped}
                          </td>
                          <td
                            className={`py-2 px-3.5 text-right font-mono tabular-nums ${
                              col.errors > 0
                                ? 'text-red-700 dark:text-red-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {col.errors}
                          </td>
                          <td className="py-2 px-3.5 text-[11px] text-slate-600 dark:text-slate-400">
                            {col.messages.length === 0 ? '—' : col.messages[0]}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
