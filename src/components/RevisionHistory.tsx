import React from 'react';
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Eye,
  FileText,
  GitCompareArrows,
  Link2,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  buildSideBySideRowsAndSummary,
  computeLineDiff,
  formatByteDelta,
  getUtf8ByteLength,
} from '../lib/diffUtils';
import {
  buildFullShareUrl,
  buildPageDiffHash,
  buildPageHistoryHash,
  buildPageInspectHash,
  copyTextToClipboard,
  type PageHistoryRouteState,
} from '../lib/diffLinks';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import { buildPersonalSlugs } from '../lib/wikiService';
import type { PageRevision, WikiPage } from '../types/wiki';
import { MarkdownRenderer } from './MarkdownRenderer';
import { type DiffDisplayMode, RevisionDiffViewer } from './RevisionDiffViewer';

interface RevisionHistoryProps {
  revisions: PageRevision[];
  loading: boolean;
  canEdit: boolean;
  restoringVersion: number | null;
  existingSlugs: Set<string>;
  wikiPages?: WikiPage[];
  currentSlug?: string;
  routeState?: PageHistoryRouteState;
  enableInfoboxes?: boolean;
  enableReferences?: boolean;
  enableTemplates?: boolean;
  referencesTitle?: string;
  externalLinkPrefix?: string;
  encodeExternalLinkTarget?: boolean;
  onRestore: (revision: PageRevision) => Promise<void>;
  onNavigateSlug: (slug: string) => void;
  onRouteStateChange?: (next: PageHistoryRouteState) => void;
}

type HistoryWorkspaceView = 'list' | 'diff' | 'inspect';

function findClosestRevisionIndexByVersion(
  revisions: PageRevision[],
  targetVersion: number
): number {
  const exact = revisions.findIndex((r) => r.version === targetVersion);
  if (exact !== -1) return exact;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < revisions.length; i++) {
    const dist = Math.abs(revisions[i].version - targetVersion);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function canLinkEditorProfile(editorId: string): boolean {
  return Boolean(
    editorId && editorId !== 'lgpd-anonymized' && editorId !== 'builtin-editorial'
  );
}

const SelectedPairDiffSummaryBar: React.FC<{
  oldRevision: PageRevision;
  newRevision: PageRevision;
}> = ({ oldRevision, newRevision }) => {
  const { summary, byteDelta, hasChanges } = React.useMemo(() => {
    const computed = buildSideBySideRowsAndSummary(
      computeLineDiff(oldRevision.content, newRevision.content)
    ).summary;
    const delta =
      getUtf8ByteLength(newRevision.content) - getUtf8ByteLength(oldRevision.content);
    const changed =
      oldRevision.title !== newRevision.title ||
      computed.addedLines > 0 ||
      computed.removedLines > 0 ||
      computed.changedLines > 0;
    return { summary: computed, byteDelta: delta, hasChanges: changed };
  }, [oldRevision.content, oldRevision.title, newRevision.content, newRevision.title]);

  return (
    <div className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-[#0f1623] flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-600 dark:text-slate-300">
        <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
          v{oldRevision.version}
        </span>
        <span className="text-slate-500 dark:text-slate-400">
          ({oldRevision.editorName})
        </span>
        <span className="text-slate-400" aria-hidden="true">
          →
        </span>
        <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
          v{newRevision.version}
        </span>
        <span className="text-slate-500 dark:text-slate-400">
          ({newRevision.editorName})
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
        {hasChanges ? (
          <>
            <span className="text-emerald-700 dark:text-emerald-400">
              +{summary.addedWords} words
            </span>
            <span className="text-red-700 dark:text-red-400">
              −{summary.removedWords} words
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              ({formatByteDelta(byteDelta)} B)
            </span>
          </>
        ) : (
          <span className="text-slate-500 dark:text-slate-400 font-sans">
            Identical text ({formatByteDelta(byteDelta)} B)
          </span>
        )}
      </div>
    </div>
  );
};

export const RevisionHistory: React.FC<RevisionHistoryProps> = ({
  revisions,
  loading,
  canEdit,
  restoringVersion,
  existingSlugs,
  wikiPages,
  currentSlug,
  routeState,
  enableInfoboxes = true,
  enableReferences = true,
  enableTemplates = true,
  referencesTitle,
  externalLinkPrefix,
  encodeExternalLinkTarget,
  onRestore,
  onNavigateSlug,
  onRouteStateChange,
}) => {
  const [workspaceView, setWorkspaceView] = React.useState<HistoryWorkspaceView>(
    routeState?.view ?? 'list'
  );
  const [oldId, setOldId] = React.useState<string | null>(null);
  const [newId, setNewId] = React.useState<string | null>(null);
  const [inspectId, setInspectId] = React.useState<string | null>(null);
  const [inspectFormat, setInspectFormat] = React.useState<'rendered' | 'source'>('rendered');
  const [copiedInspectSource, setCopiedInspectSource] = React.useState(false);
  const [copiedInspectLink, setCopiedInspectLink] = React.useState(false);
  const [copiedRowId, setCopiedRowId] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [editorFilter, setEditorFilter] = React.useState<string>('all');
  const [preferredDiffMode, setPreferredDiffMode] = React.useState<DiffDisplayMode>('rendered');
  const [diffModeRequestNonce, setDiffModeRequestNonce] = React.useState(0);

  // Keep selected revision IDs valid when revisions load or update (e.g. after a restore)
  React.useEffect(() => {
    if (revisions.length === 0) {
      setOldId(null);
      setNewId(null);
      setInspectId(null);
      return;
    }

    const newest = revisions[0];
    const previous = revisions[1] ?? revisions[0];

    setInspectId((prev) =>
      prev && revisions.some((r) => r.id === prev) ? prev : newest.id
    );

    const validNew = newId && revisions.some((r) => r.id === newId) ? newId : newest.id;
    let validOld = oldId && revisions.some((r) => r.id === oldId) ? oldId : previous.id;

    const newRevObj = revisions.find((r) => r.id === validNew) ?? newest;
    const oldRevObj = revisions.find((r) => r.id === validOld) ?? previous;

    if (revisions.length >= 2 && oldRevObj.version >= newRevObj.version) {
      const newIdx = revisions.findIndex((r) => r.id === newRevObj.id);
      if (newIdx < revisions.length - 1) {
        validOld = revisions[newIdx + 1].id;
      } else {
        setNewId(revisions[0].id);
        setOldId(revisions[1].id);
        return;
      }
    }

    if (validNew !== newId) setNewId(validNew);
    if (validOld !== oldId) setOldId(validOld);
  }, [revisions, oldId, newId]);

  // Apply URL/routeState navigation (e.g. direct diff link, permalink, or browser Back/Forward)
  React.useEffect(() => {
    if (!routeState || revisions.length === 0) return;

    if (routeState.view === 'list') {
      setWorkspaceView('list');
      return;
    }

    if (routeState.view === 'inspect') {
      const targetVer = typeof routeState.oldid === 'number' ? routeState.oldid : revisions[0].version;
      const idx = findClosestRevisionIndexByVersion(revisions, targetVer);
      setInspectId(revisions[idx].id);
      setWorkspaceView('inspect');
      return;
    }

    if (routeState.view === 'diff') {
      if (revisions.length < 2) {
        setInspectId(revisions[0].id);
        setWorkspaceView('inspect');
        return;
      }

      let resolvedOld = revisions[1];
      let resolvedNew = revisions[0];

      if (routeState.diff === 'cur' && typeof routeState.oldid === 'number') {
        resolvedNew = revisions[0];
        const oldIdx = findClosestRevisionIndexByVersion(revisions, routeState.oldid);
        resolvedOld = revisions[oldIdx === 0 ? 1 : oldIdx];
      } else if (routeState.diff === 'prev' && typeof routeState.oldid === 'number') {
        const targetIdx = findClosestRevisionIndexByVersion(revisions, routeState.oldid);
        if (targetIdx >= revisions.length - 1) {
          setInspectId(revisions[targetIdx].id);
          setWorkspaceView('inspect');
          return;
        }
        resolvedNew = revisions[targetIdx];
        resolvedOld = revisions[targetIdx + 1];
      } else if (
        typeof routeState.diff === 'number' &&
        (routeState.oldid === 'prev' || routeState.oldid == null)
      ) {
        const targetIdx = findClosestRevisionIndexByVersion(revisions, routeState.diff);
        if (targetIdx >= revisions.length - 1) {
          setInspectId(revisions[targetIdx].id);
          setWorkspaceView('inspect');
          return;
        }
        resolvedNew = revisions[targetIdx];
        resolvedOld = revisions[targetIdx + 1];
      } else if (typeof routeState.diff === 'number' && typeof routeState.oldid === 'number') {
        const aIdx = findClosestRevisionIndexByVersion(revisions, routeState.oldid);
        const bIdx = findClosestRevisionIndexByVersion(revisions, routeState.diff);
        const revA = revisions[aIdx];
        const revB = revisions[bIdx];
        if (revA.id === revB.id) {
          if (bIdx < revisions.length - 1) {
            resolvedNew = revB;
            resolvedOld = revisions[bIdx + 1];
          } else {
            setInspectId(revB.id);
            setWorkspaceView('inspect');
            return;
          }
        } else if (revA.version > revB.version) {
          resolvedOld = revB;
          resolvedNew = revA;
        } else {
          resolvedOld = revA;
          resolvedNew = revB;
        }
      }

      setOldId(resolvedOld.id);
      setNewId(resolvedNew.id);
      setWorkspaceView('diff');
    }
  }, [
    routeState?.view,
    routeState?.diff,
    routeState?.oldid,
    revisions,
  ]);

  // Reset filters when navigating between pages
  React.useEffect(() => {
    setSearchQuery('');
    setEditorFilter('all');
    setCopiedRowId(null);
    setCopiedInspectLink(false);
    if (!routeState || routeState.view === 'list') {
      setWorkspaceView('list');
    }
  }, [currentSlug]);

  const revisionMetaById = React.useMemo(() => {
    const map = new Map<
      string,
      { index: number; byteSize: number; byteDelta: number }
    >();
    for (let i = 0; i < revisions.length; i++) {
      const rev = revisions[i];
      const byteSize = getUtf8ByteLength(rev.content);
      const olderRev = revisions[i + 1];
      const prevBytes = olderRev ? getUtf8ByteLength(olderRev.content) : 0;
      map.set(rev.id, {
        index: i,
        byteSize,
        byteDelta: byteSize - prevBytes,
      });
    }
    return map;
  }, [revisions]);

  const uniqueEditors = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const rev of revisions) {
      if (!map.has(rev.editorId)) {
        map.set(rev.editorId, rev.editorName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [revisions]);

  const filteredRevisions = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return revisions.filter((rev) => {
      if (editorFilter !== 'all' && rev.editorId !== editorFilter) {
        return false;
      }
      if (!q) return true;
      const versionStr = `v${rev.version}`;
      const numStr = String(rev.version);
      return (
        versionStr.includes(q) ||
        numStr === q ||
        rev.editorName.toLowerCase().includes(q) ||
        rev.summary.toLowerCase().includes(q) ||
        rev.title.toLowerCase().includes(q)
      );
    });
  }, [revisions, searchQuery, editorFilter]);

  if (loading) {
    return (
      <div className="space-y-3 py-4">
        {[1, 2, 3, 4].map((row) => (
          <div
            key={row}
            className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (revisions.length === 0) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400 py-6">
        No revisions recorded for this page yet.
      </p>
    );
  }

  const latestRevision = revisions[0];
  const oldRevision =
    revisions.find((r) => r.id === oldId) ?? revisions[1] ?? revisions[0];
  const newRevision =
    revisions.find((r) => r.id === newId) ?? revisions[0];
  const inspectRevision =
    revisions.find((r) => r.id === inspectId) ?? revisions[0];
  const canCompare = revisions.length >= 2;

  const handleSelectOldRadio = (rev: PageRevision, idxInAll: number) => {
    setOldId(rev.id);
    if (rev.version >= newRevision.version && idxInAll > 0) {
      setNewId(revisions[idxInAll - 1].id);
    }
  };

  const handleSelectNewRadio = (rev: PageRevision, idxInAll: number) => {
    setNewId(rev.id);
    if (rev.version <= oldRevision.version && idxInAll < revisions.length - 1) {
      setOldId(revisions[idxInAll + 1].id);
    }
  };

  const openHistoryList = () => {
    setWorkspaceView('list');
    onRouteStateChange?.({ view: 'list' });
  };

  const openDiffForPair = (
    nextOldId: string,
    nextNewId: string,
    requestedMode?: DiffDisplayMode
  ) => {
    const resolvedOld = revisions.find((r) => r.id === nextOldId) ?? oldRevision;
    const resolvedNew = revisions.find((r) => r.id === nextNewId) ?? newRevision;
    setOldId(resolvedOld.id);
    setNewId(resolvedNew.id);
    if (requestedMode) {
      setPreferredDiffMode(requestedMode);
      setDiffModeRequestNonce((n) => n + 1);
    }
    setWorkspaceView('diff');
    onRouteStateChange?.({
      view: 'diff',
      oldid: resolvedOld.version,
      diff: resolvedNew.version,
    });
  };

  const openInspect = (rev: PageRevision) => {
    setInspectId(rev.id);
    setWorkspaceView('inspect');
    onRouteStateChange?.({
      view: 'inspect',
      oldid: rev.version,
    });
  };

  const handleCopyInspectSource = async () => {
    try {
      await navigator.clipboard.writeText(inspectRevision.content);
      setCopiedInspectSource(true);
      window.setTimeout(() => setCopiedInspectSource(false), 1800);
    } catch {
      setCopiedInspectSource(false);
    }
  };

  const handleCopyInspectPermalink = async () => {
    if (!currentSlug) return;
    const ok = await copyTextToClipboard(
      buildFullShareUrl(buildPageInspectHash(currentSlug, inspectRevision.version))
    );
    if (ok) {
      setCopiedInspectLink(true);
      window.setTimeout(() => setCopiedInspectLink(false), 1800);
    }
  };

  const handleCopyRevisionLink = async (rev: PageRevision, olderNeighbor: PageRevision | null) => {
    if (!currentSlug) return;
    const hash = olderNeighbor
      ? buildPageDiffHash(currentSlug, olderNeighbor.version, rev.version)
      : buildPageInspectHash(currentSlug, rev.version);
    const ok = await copyTextToClipboard(buildFullShareUrl(hash));
    if (ok) {
      setCopiedRowId(rev.id);
      window.setTimeout(() => setCopiedRowId((prev) => (prev === rev.id ? null : prev)), 1800);
    }
  };

  const renderEditorLink = (rev: PageRevision) => {
    if (!canLinkEditorProfile(rev.editorId)) {
      return (
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {rev.editorName}
        </span>
      );
    }
    const slug = buildPersonalSlugs(rev.editorName, rev.editorId).personalPageSlug;
    return (
      <button
        type="button"
        onClick={() => onNavigateSlug(slug)}
        className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer text-left"
      >
        {rev.editorName}
      </button>
    );
  };

  const latestMeta = revisionMetaById.get(latestRevision.id);
  const inspectMeta = revisionMetaById.get(inspectRevision.id);
  const inspectOlderNeighbor =
    inspectMeta && inspectMeta.index < revisions.length - 1
      ? revisions[inspectMeta.index + 1]
      : null;

  return (
    <div className="space-y-5">
      {/* Workspace Mode Header & Summary Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
          <button
            type="button"
            onClick={openHistoryList}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceView === 'list'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Revision history ({revisions.length})
          </button>

          <button
            type="button"
            disabled={!canCompare}
            onClick={() => openDiffForPair(oldRevision.id, newRevision.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              workspaceView === 'diff'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {canCompare
                ? `Compare (v${oldRevision.version} → v${newRevision.version})`
                : 'Compare revisions'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openInspect(inspectRevision)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceView === 'inspect'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="tabular-nums">Inspect (v{inspectRevision.version})</span>
          </button>
        </div>

        {/* Unboxed Tabular Summary Metadata */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          <span>
            {revisions.length} {revisions.length === 1 ? 'edit' : 'edits'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {uniqueEditors.length}{' '}
            {uniqueEditors.length === 1 ? 'contributor' : 'contributors'}
          </span>
          <span aria-hidden="true">·</span>
          <span>Latest v{latestRevision.version}</span>
          {latestMeta && (
            <>
              <span aria-hidden="true">·</span>
              <span>{latestMeta.byteSize.toLocaleString('en-US')} bytes</span>
            </>
          )}
        </div>
      </div>

      {/* MODE 1: MEDIAWIKI REVISION TIMELINE & SELECTION TABLE */}
      {workspaceView === 'list' && (
        <div className="space-y-3">
          {/* Action + Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {canCompare && currentSlug ? (
                <a
                  href={buildPageDiffHash(
                    currentSlug,
                    oldRevision.version,
                    newRevision.version
                  )}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    openDiffForPair(oldRevision.id, newRevision.id, 'rendered');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <GitCompareArrows className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    Visual diff (v{oldRevision.version} → v{newRevision.version})
                  </span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled={!canCompare}
                  onClick={() => openDiffForPair(oldRevision.id, newRevision.id, 'rendered')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <GitCompareArrows className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    {canCompare
                      ? `Visual diff (v${oldRevision.version} → v${newRevision.version})`
                      : 'Compare selected revisions'}
                  </span>
                </button>
              )}

              {canCompare && (
                <button
                  type="button"
                  onClick={() => openDiffForPair(oldRevision.id, newRevision.id, 'side-by-side')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>Source diff</span>
                </button>
              )}

              {!canCompare && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Make another edit to compare revisions visually and side-by-side.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {uniqueEditors.length > 1 && (
                <select
                  aria-label="Filter revisions by editor"
                  value={editorFilter}
                  onChange={(e) => setEditorFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-700"
                >
                  <option value="all">All editors ({uniqueEditors.length})</option>
                  {uniqueEditors.map((ed) => (
                    <option key={ed.id} value={ed.id}>
                      {ed.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by editor, summary, or v#..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                />
              </div>
            </div>
          </div>

          {canCompare && (
            <SelectedPairDiffSummaryBar
              oldRevision={oldRevision}
              newRevision={newRevision}
            />
          )}

          {filteredRevisions.length === 0 ? (
            <div className="py-10 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17]">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No revisions match your filter.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0f1623] text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <th className="py-2.5 px-3 whitespace-nowrap">Diff</th>
                      {canCompare && (
                        <>
                          <th
                            className="py-2.5 px-2 text-center whitespace-nowrap"
                            title="Select older revision (From)"
                          >
                            Old
                          </th>
                          <th
                            className="py-2.5 px-2 text-center whitespace-nowrap"
                            title="Select newer revision (To)"
                          >
                            New
                          </th>
                        </>
                      )}
                      <th className="py-2.5 px-3 whitespace-nowrap">Revision &amp; Date</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Editor</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Size / Change</th>
                      <th className="py-2.5 px-3">Edit Summary</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredRevisions.map((rev) => {
                      const meta = revisionMetaById.get(rev.id) ?? {
                        index: 0,
                        byteSize: getUtf8ByteLength(rev.content),
                        byteDelta: 0,
                      };
                      const idxInAll = meta.index;
                      const isCurrent = idxInAll === 0;
                      const isOldest = idxInAll === revisions.length - 1;
                      const olderNeighbor = !isOldest ? revisions[idxInAll + 1] : null;

                      const isSelectedOld = canCompare && oldRevision.id === rev.id;
                      const isSelectedNew = canCompare && newRevision.id === rev.id;

                      const rowHighlight = isSelectedNew
                        ? 'bg-blue-50/55 dark:bg-blue-950/25'
                        : isSelectedOld
                        ? 'bg-amber-50/55 dark:bg-amber-950/20'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/50';

                      return (
                        <tr key={rev.id} className={`transition-colors ${rowHighlight}`}>
                          {/* Wikipedia (cur | prev) quick comparison links */}
                          <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                            <span className="text-slate-300 dark:text-slate-700">(</span>
                            {!isCurrent ? (
                              currentSlug ? (
                                <a
                                  href={buildPageDiffHash(
                                    currentSlug,
                                    rev.version,
                                    latestRevision.version
                                  )}
                                  onClick={(e) => {
                                    if (
                                      e.metaKey ||
                                      e.ctrlKey ||
                                      e.shiftKey ||
                                      e.altKey ||
                                      e.button !== 0
                                    )
                                      return;
                                    e.preventDefault();
                                    openDiffForPair(rev.id, latestRevision.id);
                                  }}
                                  title={`Compare v${rev.version} with current v${latestRevision.version}`}
                                  className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  cur
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openDiffForPair(rev.id, latestRevision.id)}
                                  title={`Compare v${rev.version} with current v${latestRevision.version}`}
                                  className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  cur
                                </button>
                              )
                            ) : (
                              <span className="text-slate-400 dark:text-slate-600">cur</span>
                            )}
                            <span className="text-slate-300 dark:text-slate-700 mx-1">|</span>
                            {olderNeighbor ? (
                              currentSlug ? (
                                <a
                                  href={buildPageDiffHash(
                                    currentSlug,
                                    olderNeighbor.version,
                                    rev.version
                                  )}
                                  onClick={(e) => {
                                    if (
                                      e.metaKey ||
                                      e.ctrlKey ||
                                      e.shiftKey ||
                                      e.altKey ||
                                      e.button !== 0
                                    )
                                      return;
                                    e.preventDefault();
                                    openDiffForPair(olderNeighbor.id, rev.id);
                                  }}
                                  title={`Compare v${olderNeighbor.version} with v${rev.version}`}
                                  className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  prev
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openDiffForPair(olderNeighbor.id, rev.id)}
                                  title={`Compare v${olderNeighbor.version} with v${rev.version}`}
                                  className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  prev
                                </button>
                              )
                            ) : (
                              <span className="text-slate-400 dark:text-slate-600">prev</span>
                            )}
                            <span className="text-slate-300 dark:text-slate-700">)</span>
                          </td>

                          {/* Dual Radio Selection (Old / New) */}
                          {canCompare && (
                            <>
                              <td className="py-2.5 px-2 text-center">
                                {!isCurrent ? (
                                  <input
                                    type="radio"
                                    name="history-diff-old"
                                    checked={isSelectedOld}
                                    onChange={() => handleSelectOldRadio(rev, idxInAll)}
                                    aria-label={`Select v${rev.version} as older revision`}
                                    className="cursor-pointer accent-amber-600"
                                  />
                                ) : (
                                  <span
                                    className="text-slate-300 dark:text-slate-700 select-none"
                                    aria-hidden="true"
                                  >
                                    —
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-2 text-center">
                                {!isOldest ? (
                                  <input
                                    type="radio"
                                    name="history-diff-new"
                                    checked={isSelectedNew}
                                    onChange={() => handleSelectNewRadio(rev, idxInAll)}
                                    aria-label={`Select v${rev.version} as newer revision`}
                                    className="cursor-pointer accent-blue-700"
                                  />
                                ) : (
                                  <span
                                    className="text-slate-300 dark:text-slate-700 select-none"
                                    aria-hidden="true"
                                  >
                                    —
                                  </span>
                                )}
                              </td>
                            </>
                          )}

                          {/* Revision Version + Timestamp Permalink */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {currentSlug ? (
                                <>
                                  <a
                                    href={buildPageInspectHash(currentSlug, rev.version)}
                                    onClick={(e) => {
                                      if (
                                        e.metaKey ||
                                        e.ctrlKey ||
                                        e.shiftKey ||
                                        e.altKey ||
                                        e.button !== 0
                                      )
                                        return;
                                      e.preventDefault();
                                      openInspect(rev);
                                    }}
                                    className="font-mono font-semibold tabular-nums text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                  >
                                    v{rev.version}
                                  </a>
                                  <a
                                    href={buildPageInspectHash(currentSlug, rev.version)}
                                    onClick={(e) => {
                                      if (
                                        e.metaKey ||
                                        e.ctrlKey ||
                                        e.shiftKey ||
                                        e.altKey ||
                                        e.button !== 0
                                      )
                                        return;
                                      e.preventDefault();
                                      openInspect(rev);
                                    }}
                                    className="text-slate-800 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 hover:underline tabular-nums cursor-pointer"
                                  >
                                    {formatAbsoluteTime(rev.createdAt)}
                                  </a>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openInspect(rev)}
                                    className="font-mono font-semibold tabular-nums text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                  >
                                    v{rev.version}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openInspect(rev)}
                                    className="text-slate-800 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 hover:underline tabular-nums cursor-pointer"
                                  >
                                    {formatAbsoluteTime(rev.createdAt)}
                                  </button>
                                </>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                              <span className="tabular-nums">
                                {formatRelativeTime(rev.createdAt)}
                              </span>
                              {isCurrent && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                    Current
                                  </span>
                                </>
                              )}
                              {isOldest && rev.version === 1 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    Initial
                                  </span>
                                </>
                              )}
                            </div>
                          </td>

                          {/* Editor Link */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {renderEditorLink(rev)}
                          </td>

                          {/* Byte Size & Delta */}
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className="text-slate-700 dark:text-slate-300">
                              {meta.byteSize.toLocaleString('en-US')} B
                            </span>
                            <div
                              className={`text-[11px] ${
                                meta.byteDelta >= 500
                                  ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                  : meta.byteDelta > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : meta.byteDelta <= -500
                                  ? 'font-bold text-red-700 dark:text-red-400'
                                  : meta.byteDelta < 0
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              ({formatByteDelta(meta.byteDelta)})
                            </div>
                          </td>

                          {/* Edit Summary */}
                          <td className="py-2.5 px-3 min-w-[180px] max-w-sm">
                            {rev.summary ? (
                              <span className="text-slate-700 dark:text-slate-300">
                                {rev.summary}
                              </span>
                            ) : (
                              <span className="italic text-slate-400 dark:text-slate-500">
                                No edit summary
                              </span>
                            )}
                          </td>

                          {/* Row Actions */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2.5">
                              {currentSlug ? (
                                <a
                                  href={buildPageInspectHash(currentSlug, rev.version)}
                                  onClick={(e) => {
                                    if (
                                      e.metaKey ||
                                      e.ctrlKey ||
                                      e.shiftKey ||
                                      e.altKey ||
                                      e.button !== 0
                                    )
                                      return;
                                    e.preventDefault();
                                    openInspect(rev);
                                  }}
                                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View</span>
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openInspect(rev)}
                                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View</span>
                                </button>
                              )}

                              {currentSlug && (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyRevisionLink(rev, olderNeighbor)}
                                  title={
                                    olderNeighbor
                                      ? `Copy link to diff v${olderNeighbor.version} → v${rev.version}`
                                      : `Copy permalink to v${rev.version}`
                                  }
                                  className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                                >
                                  {copiedRowId === rev.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Link2 className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {copiedRowId === rev.id
                                      ? 'Copied'
                                      : olderNeighbor
                                      ? 'Diff link'
                                      : 'Link'}
                                  </span>
                                </button>
                              )}

                              {canEdit && !isCurrent && (
                                <button
                                  type="button"
                                  disabled={restoringVersion !== null}
                                  onClick={() => void onRestore(rev)}
                                  className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-50 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>
                                    {restoringVersion === rev.version
                                      ? 'Restoring...'
                                      : 'Restore'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Bottom Compare Button for Long Histories (MediaWiki convention) */}
          {canCompare && filteredRevisions.length > 5 && (
            <div className="flex items-center justify-between pt-1">
              {currentSlug ? (
                <a
                  href={buildPageDiffHash(
                    currentSlug,
                    oldRevision.version,
                    newRevision.version
                  )}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    openDiffForPair(oldRevision.id, newRevision.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <GitCompareArrows className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    Compare selected (v{oldRevision.version} → v{newRevision.version})
                  </span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => openDiffForPair(oldRevision.id, newRevision.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <GitCompareArrows className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    Compare selected (v{oldRevision.version} → v{newRevision.version})
                  </span>
                </button>
              )}
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Showing {filteredRevisions.length} of {revisions.length} revisions
              </span>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: WIKIPEDIA / MEDIAWIKI DIFF COMPARISON */}
      {workspaceView === 'diff' && canCompare && (
        <RevisionDiffViewer
          revisions={revisions}
          oldRevision={oldRevision}
          newRevision={newRevision}
          canEdit={canEdit}
          restoringVersion={restoringVersion}
          existingSlugs={existingSlugs}
          wikiPages={wikiPages}
          currentSlug={currentSlug}
          enableInfoboxes={enableInfoboxes}
          enableReferences={enableReferences}
          enableTemplates={enableTemplates}
          referencesTitle={referencesTitle}
          externalLinkPrefix={externalLinkPrefix}
          encodeExternalLinkTarget={encodeExternalLinkTarget}
          preferredMode={preferredDiffMode}
          modeRequestNonce={diffModeRequestNonce}
          onSelectPair={(nextOldId, nextNewId) => {
            openDiffForPair(nextOldId, nextNewId);
          }}
          onInspectRevision={openInspect}
          onRestore={onRestore}
          onNavigateSlug={onNavigateSlug}
          onBackToHistory={openHistoryList}
        />
      )}

      {/* MODE 3: PERMANENT REVISION SNAPSHOT INSPECTOR */}
      {workspaceView === 'inspect' && (
        <div className="space-y-4">
          {/* Snapshot Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              {currentSlug ? (
                <a
                  href={buildPageHistoryHash(currentSlug)}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    openHistoryList();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to history</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={openHistoryList}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to history</span>
                </button>
              )}

              <select
                aria-label="Select revision snapshot to inspect"
                value={inspectRevision.id}
                onChange={(e) => {
                  const chosen = revisions.find((r) => r.id === e.target.value);
                  if (chosen) openInspect(chosen);
                }}
                className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-700"
              >
                {revisions.map((rev, idx) => (
                  <option key={rev.id} value={rev.id}>
                    v{rev.version}
                    {idx === 0 ? ' (Current)' : ''} · {rev.editorName}
                  </option>
                ))}
              </select>

              {inspectOlderNeighbor &&
                (currentSlug ? (
                  <a
                    href={buildPageDiffHash(
                      currentSlug,
                      inspectOlderNeighbor.version,
                      inspectRevision.version
                    )}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
                        return;
                      e.preventDefault();
                      openDiffForPair(inspectOlderNeighbor.id, inspectRevision.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <GitCompareArrows className="w-3.5 h-3.5" />
                    <span>Diff vs prev (v{inspectOlderNeighbor.version})</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => openDiffForPair(inspectOlderNeighbor.id, inspectRevision.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <GitCompareArrows className="w-3.5 h-3.5" />
                    <span>Diff vs prev (v{inspectOlderNeighbor.version})</span>
                  </button>
                ))}

              {inspectRevision.id !== latestRevision.id &&
                (currentSlug ? (
                  <a
                    href={buildPageDiffHash(
                      currentSlug,
                      inspectRevision.version,
                      latestRevision.version
                    )}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
                        return;
                      e.preventDefault();
                      openDiffForPair(inspectRevision.id, latestRevision.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <GitCompareArrows className="w-3.5 h-3.5" />
                    <span>Diff vs current (v{latestRevision.version})</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => openDiffForPair(inspectRevision.id, latestRevision.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <GitCompareArrows className="w-3.5 h-3.5" />
                    <span>Diff vs current (v{latestRevision.version})</span>
                  </button>
                ))}

              {currentSlug && (
                <button
                  type="button"
                  onClick={() => void handleCopyInspectPermalink()}
                  title={`Copy permalink to revision v${inspectRevision.version}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedInspectLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedInspectLink ? 'Copied link' : 'Permalink'}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                <button
                  type="button"
                  onClick={() => setInspectFormat('rendered')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    inspectFormat === 'rendered'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Formatted</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectFormat('source')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    inspectFormat === 'source'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>Raw source</span>
                </button>
              </div>

              {canEdit && inspectRevision.id !== latestRevision.id && (
                <button
                  type="button"
                  disabled={restoringVersion !== null}
                  onClick={() => void onRestore(inspectRevision)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {restoringVersion === inspectRevision.version
                      ? 'Restoring...'
                      : `Restore v${inspectRevision.version}`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Snapshot Metadata & Content Box */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-slate-50/40 dark:bg-[#0d131f] space-y-4">
            <div className="pb-3 border-b border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                <span className="font-semibold text-blue-700 dark:text-blue-400">
                  Revision v{inspectRevision.version}
                </span>
                {inspectRevision.id === latestRevision.id && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans font-medium text-emerald-700 dark:text-emerald-400">
                      Current
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{formatAbsoluteTime(inspectRevision.createdAt)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-sans">By {renderEditorLink(inspectRevision)}</span>
                {inspectMeta && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {inspectMeta.byteSize.toLocaleString('en-US')} bytes (
                      {formatByteDelta(inspectMeta.byteDelta)})
                    </span>
                  </>
                )}
              </div>

              <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                {inspectRevision.title}
              </h3>

              <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                {inspectRevision.summary || 'No edit summary provided.'}
              </p>
            </div>

            {inspectFormat === 'rendered' ? (
              <MarkdownRenderer
                content={inspectRevision.content}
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
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => void handleCopyInspectSource()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedInspectSource ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy source</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap break-words">
                  {inspectRevision.content}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
