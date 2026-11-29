import React from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  FileText,
  Link2,
  List,
  RotateCcw,
} from 'lucide-react';
import {
  buildFullShareUrl,
  buildPageDiffHash,
  buildPageHistoryHash,
  buildPageInspectHash,
  copyTextToClipboard,
} from '../lib/diffLinks';
import {
  buildSideBySideRowsAndSummary,
  buildUnifiedRows,
  computeLineDiff,
  diffInlineWords,
  type DiffToken,
  formatByteDelta,
  getUtf8ByteLength,
  groupRowsIntoHunks,
} from '../lib/diffUtils';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import { buildPersonalSlugs } from '../lib/wikiService';
import type { PageRevision, WikiPage } from '../types/wiki';
import { MarkdownRenderer } from './MarkdownRenderer';

export type DiffDisplayMode = 'side-by-side' | 'unified' | 'rendered';

interface RevisionDiffViewerProps {
  revisions: PageRevision[];
  oldRevision: PageRevision;
  newRevision: PageRevision;
  canEdit: boolean;
  restoringVersion: number | null;
  existingSlugs: Set<string>;
  wikiPages?: WikiPage[];
  currentSlug?: string;
  enableInfoboxes?: boolean;
  enableReferences?: boolean;
  enableTemplates?: boolean;
  referencesTitle?: string;
  externalLinkPrefix?: string;
  encodeExternalLinkTarget?: boolean;
  onSelectPair: (oldId: string, newId: string) => void;
  onInspectRevision: (revision: PageRevision) => void;
  onRestore: (revision: PageRevision) => Promise<void>;
  onNavigateSlug: (slug: string) => void;
  onBackToHistory: () => void;
}

function renderTokenSpans(
  tokens: DiffToken[] | undefined,
  fallbackText: string,
  side: 'old' | 'new'
): React.ReactNode {
  if (!tokens || tokens.length === 0) {
    return fallbackText || '\u00A0';
  }
  return tokens.map((tok, idx) => {
    if (tok.type === 'remove' && side === 'old') {
      return (
        <del
          key={idx}
          className="no-underline bg-red-200/90 dark:bg-red-900/75 text-red-950 dark:text-red-50 rounded-[2px] px-0.5 font-medium"
        >
          {tok.text}
        </del>
      );
    }
    if (tok.type === 'add' && side === 'new') {
      return (
        <ins
          key={idx}
          className="no-underline bg-emerald-200/90 dark:bg-emerald-900/75 text-emerald-950 dark:text-emerald-50 rounded-[2px] px-0.5 font-medium"
        >
          {tok.text}
        </ins>
      );
    }
    return <React.Fragment key={idx}>{tok.text}</React.Fragment>;
  });
}

function canLinkEditorProfile(editorId: string): boolean {
  return Boolean(
    editorId && editorId !== 'lgpd-anonymized' && editorId !== 'builtin-editorial'
  );
}

export const RevisionDiffViewer: React.FC<RevisionDiffViewerProps> = ({
  revisions,
  oldRevision,
  newRevision,
  canEdit,
  restoringVersion,
  existingSlugs,
  wikiPages,
  currentSlug,
  enableInfoboxes = true,
  enableReferences = true,
  enableTemplates = true,
  referencesTitle,
  externalLinkPrefix,
  encodeExternalLinkTarget,
  onSelectPair,
  onInspectRevision,
  onRestore,
  onNavigateSlug,
  onBackToHistory,
}) => {
  const [displayMode, setDisplayMode] = React.useState<DiffDisplayMode>('side-by-side');
  const [showFullDocument, setShowFullDocument] = React.useState(false);
  const [expandedHunkIds, setExpandedHunkIds] = React.useState<Set<string>>(new Set());
  const [renderedFocus, setRenderedFocus] = React.useState<'split' | 'old' | 'new'>('split');
  const [copiedDiffLink, setCopiedDiffLink] = React.useState(false);

  // Reset per-hunk expansions whenever the compared revisions change
  React.useEffect(() => {
    setExpandedHunkIds(new Set());
    setCopiedDiffLink(false);
  }, [oldRevision.id, newRevision.id]);

  const latestRevision = revisions[0];

  const oldIndex = React.useMemo(
    () => revisions.findIndex((r) => r.id === oldRevision.id),
    [revisions, oldRevision.id]
  );
  const newIndex = React.useMemo(
    () => revisions.findIndex((r) => r.id === newRevision.id),
    [revisions, newRevision.id]
  );

  // MediaWiki-style stepping:
  // "Older edit" moves window backward to (olderNeighbor -> oldRevision)
  // "Newer edit" moves window forward to (newRevision -> newerNeighbor)
  const canStepOlder = oldIndex !== -1 && oldIndex < revisions.length - 1;
  const canStepNewer = newIndex > 0;

  const olderPair = canStepOlder
    ? { oldRev: revisions[oldIndex + 1], newRev: revisions[oldIndex] }
    : null;
  const newerPair = canStepNewer
    ? { oldRev: revisions[newIndex], newRev: revisions[newIndex - 1] }
    : null;

  const currentDiffHash = currentSlug
    ? buildPageDiffHash(currentSlug, oldRevision.version, newRevision.version)
    : '';

  const handleCopyDiffLink = async () => {
    if (!currentDiffHash) return;
    const ok = await copyTextToClipboard(buildFullShareUrl(currentDiffHash));
    if (ok) {
      setCopiedDiffLink(true);
      window.setTimeout(() => setCopiedDiffLink(false), 2000);
    }
  };

  const handleStepOlder = () => {
    if (!olderPair) return;
    onSelectPair(olderPair.oldRev.id, olderPair.newRev.id);
  };

  const handleStepNewer = () => {
    if (!newerPair) return;
    onSelectPair(newerPair.oldRev.id, newerPair.newRev.id);
  };

  const handleFromSelectChange = (nextOldId: string) => {
    const pickedIdx = revisions.findIndex((r) => r.id === nextOldId);
    if (pickedIdx === -1) return;
    const picked = revisions[pickedIdx];
    if (picked.version >= newRevision.version) {
      const targetNewIdx = Math.max(0, pickedIdx - 1);
      onSelectPair(picked.id, revisions[targetNewIdx].id);
    } else {
      onSelectPair(picked.id, newRevision.id);
    }
  };

  const handleToSelectChange = (nextNewId: string) => {
    const pickedIdx = revisions.findIndex((r) => r.id === nextNewId);
    if (pickedIdx === -1) return;
    const picked = revisions[pickedIdx];
    if (picked.version <= oldRevision.version) {
      const targetOldIdx = Math.min(revisions.length - 1, pickedIdx + 1);
      onSelectPair(revisions[targetOldIdx].id, picked.id);
    } else {
      onSelectPair(oldRevision.id, picked.id);
    }
  };

  const oldBytes = React.useMemo(
    () => getUtf8ByteLength(oldRevision.content),
    [oldRevision.content]
  );
  const newBytes = React.useMemo(
    () => getUtf8ByteLength(newRevision.content),
    [newRevision.content]
  );
  const byteDelta = newBytes - oldBytes;

  const titleChanged = oldRevision.title !== newRevision.title;
  const titleDiff = React.useMemo(
    () => (titleChanged ? diffInlineWords(oldRevision.title, newRevision.title) : null),
    [titleChanged, oldRevision.title, newRevision.title]
  );

  const { sideRows, unifiedRows, summary } = React.useMemo(() => {
    const ops = computeLineDiff(oldRevision.content, newRevision.content);
    const { rows: side, summary: stats } = buildSideBySideRowsAndSummary(ops);
    const unified = buildUnifiedRows(side);
    return { sideRows: side, unifiedRows: unified, summary: stats };
  }, [oldRevision.content, newRevision.content]);

  const sideHunks = React.useMemo(
    () => groupRowsIntoHunks(sideRows, 3, showFullDocument),
    [sideRows, showFullDocument]
  );
  const unifiedHunks = React.useMemo(
    () => groupRowsIntoHunks(unifiedRows, 3, showFullDocument),
    [unifiedRows, showFullDocument]
  );

  const hasTextChanges =
    titleChanged ||
    summary.addedLines > 0 ||
    summary.removedLines > 0 ||
    summary.changedLines > 0;

  const collapsedGapCount = React.useMemo(() => {
    const sourceHunks = displayMode === 'unified' ? unifiedHunks : sideHunks;
    return sourceHunks.filter((h) => h.collapsed && !expandedHunkIds.has(h.id)).length;
  }, [displayMode, sideHunks, unifiedHunks, expandedHunkIds]);

  const expandHunk = (hunkId: string) => {
    setExpandedHunkIds((prev) => {
      const next = new Set(prev);
      next.add(hunkId);
      return next;
    });
  };

  const expandAllGaps = () => {
    const sourceHunks = displayMode === 'unified' ? unifiedHunks : sideHunks;
    setExpandedHunkIds(new Set(sourceHunks.map((h) => h.id)));
  };

  const renderEditorButton = (rev: PageRevision) => {
    if (!canLinkEditorProfile(rev.editorId)) {
      return <span className="font-medium text-slate-800 dark:text-slate-200">{rev.editorName}</span>;
    }
    const slug = buildPersonalSlugs(rev.editorName, rev.editorId).personalPageSlug;
    return (
      <button
        type="button"
        onClick={() => onNavigateSlug(slug)}
        className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
      >
        {rev.editorName}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Action & Selector Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          {currentSlug ? (
            <a
              href={buildPageHistoryHash(currentSlug)}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onBackToHistory();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to history</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={onBackToHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to history</span>
            </button>
          )}

          {/* Direct Revision Dropdown Selectors */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <label htmlFor="diff-from-select" className="text-slate-500 dark:text-slate-400">
              From
            </label>
            <select
              id="diff-from-select"
              value={oldRevision.id}
              onChange={(e) => handleFromSelectChange(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-700"
            >
              {revisions.slice(1).map((rev) => (
                <option key={rev.id} value={rev.id}>
                  v{rev.version} · {rev.editorName}
                </option>
              ))}
            </select>

            <span className="text-slate-400" aria-hidden="true">
              →
            </span>

            <label htmlFor="diff-to-select" className="text-slate-500 dark:text-slate-400">
              To
            </label>
            <select
              id="diff-to-select"
              value={newRevision.id}
              onChange={(e) => handleToSelectChange(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-700"
            >
              {revisions.slice(0, Math.max(1, revisions.length - 1)).map((rev) => (
                <option key={rev.id} value={rev.id}>
                  v{rev.version}
                  {rev.id === latestRevision.id ? ' (Current)' : ''} · {rev.editorName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentDiffHash && (
            <button
              type="button"
              onClick={() => void handleCopyDiffLink()}
              title={`Copy direct URL to this diff (${currentDiffHash})`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedDiffLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              <span>{copiedDiffLink ? 'Copied diff link' : 'Copy diff link'}</span>
            </button>
          )}

          {/* Display Mode Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
            <button
              type="button"
              onClick={() => setDisplayMode('side-by-side')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                displayMode === 'side-by-side'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Side-by-side</span>
            </button>

            <button
              type="button"
              onClick={() => setDisplayMode('unified')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                displayMode === 'unified'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Unified</span>
            </button>

            <button
              type="button"
              onClick={() => setDisplayMode('rendered')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                displayMode === 'rendered'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Rendered</span>
            </button>
          </div>
        </div>
      </div>

      {/* Wikipedia-Style 2-Column Diff Metadata Header */}
      <div className="grid grid-cols-1 md:grid-cols-2 border border-slate-200 dark:border-slate-800 rounded-xl divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/50 dark:bg-[#0b0f17] overflow-hidden">
        {/* Left: Older Revision */}
        <div className="p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-semibold tabular-nums text-red-700 dark:text-red-400">
                Older · v{oldRevision.version}
              </span>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span
                className="text-slate-600 dark:text-slate-300 tabular-nums"
                title={formatAbsoluteTime(oldRevision.createdAt)}
              >
                {formatAbsoluteTime(oldRevision.createdAt)}
              </span>
            </div>

            {olderPair && currentSlug ? (
              <a
                href={buildPageDiffHash(
                  currentSlug,
                  olderPair.oldRev.version,
                  olderPair.newRev.version
                )}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  handleStepOlder();
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Older edit</span>
              </a>
            ) : (
              <button
                type="button"
                disabled={!canStepOlder}
                onClick={handleStepOlder}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-40 disabled:no-underline whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Older edit</span>
              </button>
            )}
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>By {renderEditorButton(oldRevision)}</span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {oldBytes.toLocaleString('en-US')} bytes
            </span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="italic text-slate-600 dark:text-slate-400">
              {oldRevision.summary || 'No edit summary'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            {currentSlug ? (
              <a
                href={buildPageInspectHash(currentSlug, oldRevision.version)}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  onInspectRevision(oldRevision);
                }}
                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View v{oldRevision.version}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onInspectRevision(oldRevision)}
                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View v{oldRevision.version}</span>
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                disabled={restoringVersion !== null}
                onClick={() => void onRestore(oldRevision)}
                className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {restoringVersion === oldRevision.version
                    ? 'Restoring...'
                    : `Restore v${oldRevision.version}`}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Newer Revision */}
        <div className="p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                Newer · v{newRevision.version}
              </span>
              {newRevision.id === latestRevision.id && (
                <>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                    Current
                  </span>
                </>
              )}
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span
                className="text-slate-600 dark:text-slate-300 tabular-nums"
                title={formatAbsoluteTime(newRevision.createdAt)}
              >
                {formatAbsoluteTime(newRevision.createdAt)}
              </span>
            </div>

            {newerPair && currentSlug ? (
              <a
                href={buildPageDiffHash(
                  currentSlug,
                  newerPair.oldRev.version,
                  newerPair.newRev.version
                )}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  handleStepNewer();
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Newer edit</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                disabled={!canStepNewer}
                onClick={handleStepNewer}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-40 disabled:no-underline whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default"
              >
                <span>Newer edit</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>By {renderEditorButton(newRevision)}</span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {newBytes.toLocaleString('en-US')} bytes (
              <span
                className={
                  byteDelta > 0
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : byteDelta < 0
                    ? 'text-red-700 dark:text-red-400 font-semibold'
                    : ''
                }
              >
                {formatByteDelta(byteDelta)}
              </span>
              )
            </span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="italic text-slate-600 dark:text-slate-400">
              {newRevision.summary || 'No edit summary'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            {currentSlug ? (
              <a
                href={buildPageInspectHash(currentSlug, newRevision.version)}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  onInspectRevision(newRevision);
                }}
                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View v{newRevision.version}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onInspectRevision(newRevision)}
                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View v{newRevision.version}</span>
              </button>
            )}
            {canEdit && newRevision.id !== latestRevision.id && (
              <button
                type="button"
                disabled={restoringVersion !== null}
                onClick={() => void onRestore(newRevision)}
                className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {restoringVersion === newRevision.version
                    ? 'Restoring...'
                    : `Restore v${newRevision.version}`}
                </span>
              </button>
            )}
            {newRevision.id !== latestRevision.id &&
              (currentSlug ? (
                <a
                  href={buildPageDiffHash(
                    currentSlug,
                    oldRevision.version,
                    latestRevision.version
                  )}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    onSelectPair(oldRevision.id, latestRevision.id);
                  }}
                  className="text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:underline cursor-pointer"
                >
                  Compare to current (v{latestRevision.version})
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectPair(oldRevision.id, latestRevision.id)}
                  className="text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:underline cursor-pointer"
                >
                  Compare to current (v{latestRevision.version})
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* Title Change Banner (if title was renamed between revisions) */}
      {titleChanged && titleDiff && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
          <div className="px-3.5 py-2 bg-slate-50/80 dark:bg-[#0f1623] border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300">
            Page Title Changed
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 text-sm">
            <div className="px-3.5 py-2.5 bg-red-50/60 dark:bg-red-950/25 text-slate-900 dark:text-slate-100">
              {renderTokenSpans(titleDiff.oldTokens, oldRevision.title, 'old')}
            </div>
            <div className="px-3.5 py-2.5 bg-emerald-50/60 dark:bg-emerald-950/25 text-slate-900 dark:text-slate-100">
              {renderTokenSpans(titleDiff.newTokens, newRevision.title, 'new')}
            </div>
          </div>
        </div>
      )}

      {/* Diff Stats & Context Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
          <span className="text-emerald-700 dark:text-emerald-400">
            +{summary.addedLines} added
          </span>
          <span className="text-red-700 dark:text-red-400">
            -{summary.removedLines} removed
          </span>
          <span className="text-blue-700 dark:text-blue-400">
            {summary.changedLines} modified
          </span>
          <span>
            {summary.unchangedLines} unchanged
          </span>
          <span>
            {formatRelativeTime(oldRevision.createdAt)} → {formatRelativeTime(newRevision.createdAt)}
          </span>
        </div>

        {displayMode !== 'rendered' && (
          <div className="flex flex-wrap items-center gap-3">
            {!showFullDocument && collapsedGapCount > 0 && (
              <button
                type="button"
                onClick={expandAllGaps}
                className="text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Expand all unchanged blocks ({collapsedGapCount})
              </button>
            )}

            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={showFullDocument}
                onChange={(e) => setShowFullDocument(e.target.checked)}
              />
              <span>Show full source</span>
            </label>
          </div>
        )}
      </div>

      {/* Main Diff Content Area */}
      {displayMode === 'rendered' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Formatted article preview comparison
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setRenderedFocus('split')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  renderedFocus === 'split'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Split view
              </button>
              <button
                type="button"
                onClick={() => setRenderedFocus('old')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  renderedFocus === 'old'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                v{oldRevision.version} only
              </button>
              <button
                type="button"
                onClick={() => setRenderedFocus('new')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  renderedFocus === 'new'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                v{newRevision.version} only
              </button>
            </div>
          </div>

          <div
            className={`grid gap-4 ${
              renderedFocus === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {renderedFocus !== 'new' && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-[#0b0f17] space-y-3">
                <div className="pb-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-semibold text-red-700 dark:text-red-400">
                    v{oldRevision.version} · {oldRevision.title}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {oldRevision.editorName}
                  </span>
                </div>
                <MarkdownRenderer
                  content={oldRevision.content}
                  existingSlugs={existingSlugs}
                  wikiPages={wikiPages}
                  currentSlug={currentSlug}
                  enableInfoboxes={enableInfoboxes}
                  enableReferences={enableReferences}
                  enableTemplates={enableTemplates}
                  referencesTitle={referencesTitle}
                  externalLinkPrefix={externalLinkPrefix}
                  encodeExternalLinkTarget={encodeExternalLinkTarget}
                  showCategoriesFooter={false}
                  onNavigateSlug={onNavigateSlug}
                />
              </div>
            )}

            {renderedFocus !== 'old' && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-[#0b0f17] space-y-3">
                <div className="pb-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    v{newRevision.version} · {newRevision.title}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {newRevision.editorName}
                  </span>
                </div>
                <MarkdownRenderer
                  content={newRevision.content}
                  existingSlugs={existingSlugs}
                  wikiPages={wikiPages}
                  currentSlug={currentSlug}
                  enableInfoboxes={enableInfoboxes}
                  enableReferences={enableReferences}
                  enableTemplates={enableTemplates}
                  referencesTitle={referencesTitle}
                  externalLinkPrefix={externalLinkPrefix}
                  encodeExternalLinkTarget={encodeExternalLinkTarget}
                  showCategoriesFooter={false}
                  onNavigateSlug={onNavigateSlug}
                />
              </div>
            )}
          </div>
        </div>
      ) : !hasTextChanges && !showFullDocument ? (
        <div className="p-6 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17] space-y-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No textual differences between v{oldRevision.version} and v{newRevision.version}.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Only page metadata, visibility, or category/tag settings changed in this edit.
          </p>
          <button
            type="button"
            onClick={() => setShowFullDocument(true)}
            className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Show full unchanged source
          </button>
        </div>
      ) : displayMode === 'side-by-side' ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] table-fixed border-collapse font-mono text-xs leading-5">
              <colgroup>
                <col className="w-11" />
                <col className="w-6" />
                <col className="w-[calc(50%-4.25rem)]" />
                <col className="w-11" />
                <col className="w-6" />
                <col className="w-[calc(50%-4.25rem)]" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0f1623] text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                  <th colSpan={3} className="py-2 px-3 text-left border-r border-slate-200 dark:border-slate-800">
                    Revision v{oldRevision.version} ({oldRevision.editorName})
                  </th>
                  <th colSpan={3} className="py-2 px-3 text-left">
                    Revision v{newRevision.version} ({newRevision.editorName})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {sideHunks.map((hunk) => {
                  const isCollapsed = hunk.collapsed && !expandedHunkIds.has(hunk.id);
                  if (isCollapsed) {
                    return (
                      <tr
                        key={hunk.id}
                        className="bg-slate-50 dark:bg-slate-900/60 border-y border-slate-200 dark:border-slate-800"
                      >
                        <td colSpan={6} className="p-0">
                          <button
                            type="button"
                            onClick={() => expandHunk(hunk.id)}
                            className="w-full py-1.5 px-3 flex items-center justify-center gap-2 text-[11px] font-sans font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>
                              Show {hunk.rows.length} unchanged{' '}
                              {hunk.rows.length === 1 ? 'line' : 'lines'} (around line{' '}
                              <span className="font-mono tabular-nums">{hunk.oldStartLine}</span>)
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  }

                  return hunk.rows.map((row, rowIdx) => {
                    const hasOld = row.kind !== 'added';
                    const hasNew = row.kind !== 'removed';
                    const oldBg =
                      row.kind === 'removed' || row.kind === 'modified'
                        ? 'bg-red-50/75 dark:bg-red-950/30'
                        : row.kind === 'added'
                        ? 'bg-slate-50/70 dark:bg-slate-900/35'
                        : '';
                    const newBg =
                      row.kind === 'added' || row.kind === 'modified'
                        ? 'bg-emerald-50/75 dark:bg-emerald-950/30'
                        : row.kind === 'removed'
                        ? 'bg-slate-50/70 dark:bg-slate-900/35'
                        : '';

                    return (
                      <tr key={`${hunk.id}-${rowIdx}`} className="align-top">
                        {/* Left (Old) */}
                        <td
                          className={`py-0.5 px-2 text-right select-none text-[11px] tabular-nums text-slate-400 dark:text-slate-500 border-r border-slate-200/70 dark:border-slate-800/70 ${oldBg}`}
                        >
                          {row.oldLine ?? ''}
                        </td>
                        <td
                          className={`py-0.5 text-center select-none font-semibold ${
                            row.kind === 'removed' || row.kind === 'modified'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-300 dark:text-slate-700'
                          } ${oldBg}`}
                        >
                          {row.kind === 'removed' || row.kind === 'modified' ? '−' : ''}
                        </td>
                        <td
                          className={`py-0.5 pr-3 whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800 ${oldBg}`}
                        >
                          {hasOld
                            ? row.kind === 'modified'
                              ? renderTokenSpans(row.oldTokens, row.oldText ?? '', 'old')
                              : row.kind === 'removed'
                              ? renderTokenSpans(row.oldTokens, row.oldText ?? '', 'old')
                              : row.oldText || '\u00A0'
                            : '\u00A0'}
                        </td>

                        {/* Right (New) */}
                        <td
                          className={`py-0.5 px-2 text-right select-none text-[11px] tabular-nums text-slate-400 dark:text-slate-500 border-r border-slate-200/70 dark:border-slate-800/70 ${newBg}`}
                        >
                          {row.newLine ?? ''}
                        </td>
                        <td
                          className={`py-0.5 text-center select-none font-semibold ${
                            row.kind === 'added' || row.kind === 'modified'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-300 dark:text-slate-700'
                          } ${newBg}`}
                        >
                          {row.kind === 'added' || row.kind === 'modified' ? '+' : ''}
                        </td>
                        <td
                          className={`py-0.5 pr-3 whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200 ${newBg}`}
                        >
                          {hasNew
                            ? row.kind === 'modified'
                              ? renderTokenSpans(row.newTokens, row.newText ?? '', 'new')
                              : row.kind === 'added'
                              ? renderTokenSpans(row.newTokens, row.newText ?? '', 'new')
                              : row.newText || '\u00A0'
                            : '\u00A0'}
                        </td>
                      </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Unified Inline Diff View */
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
          <div className="overflow-x-auto">
            <table className="w-full table-fixed border-collapse font-mono text-xs leading-5">
              <colgroup>
                <col className="w-11" />
                <col className="w-11" />
                <col className="w-6" />
                <col />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0f1623] text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-2 text-right">v{oldRevision.version}</th>
                  <th className="py-2 px-2 text-right border-r border-slate-200 dark:border-slate-800">
                    v{newRevision.version}
                  </th>
                  <th colSpan={2} className="py-2 px-3 text-left">
                    Unified line diff
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {unifiedHunks.map((hunk) => {
                  const isCollapsed = hunk.collapsed && !expandedHunkIds.has(hunk.id);
                  if (isCollapsed) {
                    return (
                      <tr
                        key={hunk.id}
                        className="bg-slate-50 dark:bg-slate-900/60 border-y border-slate-200 dark:border-slate-800"
                      >
                        <td colSpan={4} className="p-0">
                          <button
                            type="button"
                            onClick={() => expandHunk(hunk.id)}
                            className="w-full py-1.5 px-3 flex items-center justify-center gap-2 text-[11px] font-sans font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>
                              Show {hunk.rows.length} unchanged{' '}
                              {hunk.rows.length === 1 ? 'line' : 'lines'} (around line{' '}
                              <span className="font-mono tabular-nums">{hunk.oldStartLine}</span>)
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  }

                  return hunk.rows.map((row, rowIdx) => {
                    const rowBg =
                      row.kind === 'removed'
                        ? 'bg-red-50/75 dark:bg-red-950/30'
                        : row.kind === 'added'
                        ? 'bg-emerald-50/75 dark:bg-emerald-950/30'
                        : '';
                    return (
                      <tr key={`${hunk.id}-${rowIdx}`} className={`align-top ${rowBg}`}>
                        <td className="py-0.5 px-2 text-right select-none text-[11px] tabular-nums text-slate-400 dark:text-slate-500 border-r border-slate-200/70 dark:border-slate-800/70">
                          {row.oldLine ?? ''}
                        </td>
                        <td className="py-0.5 px-2 text-right select-none text-[11px] tabular-nums text-slate-400 dark:text-slate-500 border-r border-slate-200 dark:border-slate-800">
                          {row.newLine ?? ''}
                        </td>
                        <td
                          className={`py-0.5 text-center select-none font-semibold ${
                            row.kind === 'removed'
                              ? 'text-red-700 dark:text-red-400'
                              : row.kind === 'added'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-300 dark:text-slate-700'
                          }`}
                        >
                          {row.kind === 'removed' ? '−' : row.kind === 'added' ? '+' : ''}
                        </td>
                        <td className="py-0.5 pr-3 whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">
                          {row.kind === 'removed'
                            ? renderTokenSpans(row.tokens, row.text, 'old')
                            : row.kind === 'added'
                            ? renderTokenSpans(row.tokens, row.text, 'new')
                            : row.text || '\u00A0'}
                        </td>
                      </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
