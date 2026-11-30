import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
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
  computeVisualBlockDiff,
  diffInlineWords,
  diffUnifiedInlineWords,
  type DiffToken,
  extractLineSectionHeadings,
  findSectionForLine,
  formatByteDelta,
  getUtf8ByteLength,
  groupRowsIntoHunks,
  type VisualDiffBlock,
  type VisualDocBlock,
} from '../lib/diffUtils';
import {
  extractArticleCategories,
  extractArticleReferences,
  formatAbsoluteTime,
  formatRelativeTime,
} from '../lib/markdownUtils';
import { expandTemplatesInWikitext } from '../services/templateService';
import { buildPersonalSlugs } from '../lib/wikiService';
import type { PageRevision, WikiPage } from '../types/wiki';
import { MarkdownRenderer } from './MarkdownRenderer';

export type DiffDisplayMode = 'rendered' | 'side-by-side' | 'unified';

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
  preferredMode?: DiffDisplayMode;
  modeRequestNonce?: number;
  onSelectPair: (oldId: string, newId: string) => void;
  onInspectRevision: (revision: PageRevision) => void;
  onRestore: (revision: PageRevision) => Promise<void>;
  onNavigateSlug: (slug: string) => void;
  onBackToHistory: () => void;
}

interface ReferenceDiffEntry {
  kind: 'added' | 'removed' | 'modified';
  key: string;
  oldContent?: string;
  newContent?: string;
  tokens: DiffToken[];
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

function renderUnifiedVisualTokens(
  tokens: DiffToken[] | undefined,
  fallbackText = ''
): React.ReactNode {
  if (!tokens || tokens.length === 0) {
    return fallbackText || '\u00A0';
  }
  return tokens.map((tok, idx) => {
    if (tok.type === 'remove') {
      return (
        <del
          key={idx}
          title="Removed"
          className="line-through decoration-red-600/80 dark:decoration-red-400/85 bg-red-100/95 dark:bg-red-950/80 text-red-900 dark:text-red-100 rounded-[2px] px-1 mx-[1px]"
        >
          {tok.text}
        </del>
      );
    }
    if (tok.type === 'add') {
      return (
        <ins
          key={idx}
          title="Added"
          className="underline decoration-emerald-600/75 dark:decoration-emerald-400/75 underline-offset-2 bg-emerald-100/95 dark:bg-emerald-950/80 text-emerald-950 dark:text-emerald-100 rounded-[2px] px-1 mx-[1px] font-medium"
        >
          {tok.text}
        </ins>
      );
    }
    return <React.Fragment key={idx}>{tok.text}</React.Fragment>;
  });
}

function getVisualBlockKindLabel(block: VisualDocBlock): string {
  switch (block.kind) {
    case 'heading':
      return `Heading H${block.level ?? 2}`;
    case 'paragraph':
      return 'Paragraph';
    case 'list-item':
      return block.checked != null
        ? 'Checklist item'
        : block.ordered
        ? 'Numbered item'
        : 'List item';
    case 'blockquote':
      return 'Quote';
    case 'code':
      return block.language ? `Code (${block.language})` : 'Code block';
    case 'table':
      return 'Table';
    case 'directive':
      if (block.directiveKind === 'infobox') return 'Infobox';
      if (block.directiveKind === 'reflist') return 'Reference list';
      return 'Template';
    case 'hr':
      return 'Divider';
  }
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
  preferredMode = 'rendered',
  modeRequestNonce = 0,
  onSelectPair,
  onInspectRevision,
  onRestore,
  onNavigateSlug,
  onBackToHistory,
}) => {
  const [displayMode, setDisplayMode] = React.useState<DiffDisplayMode>(preferredMode);
  const [showFullDocument, setShowFullDocument] = React.useState(false);
  const [expandedHunkIds, setExpandedHunkIds] = React.useState<Set<string>>(new Set());
  const [visualSubMode, setVisualSubMode] = React.useState<'inline' | 'split' | 'old' | 'new'>(
    'inline'
  );
  const [copiedDiffLink, setCopiedDiffLink] = React.useState(false);
  const [activeChangeIndex, setActiveChangeIndex] = React.useState(0);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (modeRequestNonce > 0) {
      setDisplayMode(preferredMode);
    }
  }, [preferredMode, modeRequestNonce]);

  // Reset per-hunk expansions and active change pointer when compared revisions change
  React.useEffect(() => {
    setExpandedHunkIds(new Set());
    setCopiedDiffLink(false);
    setActiveChangeIndex(0);
  }, [oldRevision.id, newRevision.id]);

  // Reset active change pointer when switching display mode
  React.useEffect(() => {
    setActiveChangeIndex(0);
  }, [displayMode, visualSubMode]);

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
  const titleUnifiedTokens = React.useMemo(
    () => (titleChanged ? diffUnifiedInlineWords(oldRevision.title, newRevision.title) : null),
    [titleChanged, oldRevision.title, newRevision.title]
  );

  // Source line diff & section heading context
  const { sideRows, unifiedRows, summary, oldHeadings, newHeadings } = React.useMemo(() => {
    const ops = computeLineDiff(oldRevision.content, newRevision.content);
    const { rows: side, summary: stats } = buildSideBySideRowsAndSummary(ops);
    const unified = buildUnifiedRows(side);
    const oHeadings = extractLineSectionHeadings(oldRevision.content);
    const nHeadings = extractLineSectionHeadings(newRevision.content);
    return {
      sideRows: side,
      unifiedRows: unified,
      summary: stats,
      oldHeadings: oHeadings,
      newHeadings: nHeadings,
    };
  }, [oldRevision.content, newRevision.content]);

  const sideHunks = React.useMemo(
    () => groupRowsIntoHunks(sideRows, 3, showFullDocument),
    [sideRows, showFullDocument]
  );
  const unifiedHunks = React.useMemo(
    () => groupRowsIntoHunks(unifiedRows, 3, showFullDocument),
    [unifiedRows, showFullDocument]
  );

  // Expand wikitext templates for rich visual block diffing & reference comparison
  const {
    visualBlocks,
    visualSummary,
    visualHunks,
    referenceDiffs,
    categoryChanges,
  } = React.useMemo(() => {
    const expandedOld = enableTemplates
      ? expandTemplatesInWikitext(oldRevision.content, wikiPages, { currentSlug })
      : oldRevision.content;
    const expandedNew = enableTemplates
      ? expandTemplatesInWikitext(newRevision.content, wikiPages, { currentSlug })
      : newRevision.content;

    const oldCatsResult = extractArticleCategories(expandedOld);
    const newCatsResult = extractArticleCategories(expandedNew);

    const oldCatMap = new Map(oldCatsResult.categories.map((c) => [c.slug, c.name]));
    const newCatMap = new Map(newCatsResult.categories.map((c) => [c.slug, c.name]));
    const addedCats: string[] = [];
    const removedCats: string[] = [];
    for (const [slug, name] of newCatMap.entries()) {
      if (!oldCatMap.has(slug)) addedCats.push(name);
    }
    for (const [slug, name] of oldCatMap.entries()) {
      if (!newCatMap.has(slug)) removedCats.push(name);
    }

    const oldRefs = enableReferences
      ? extractArticleReferences(oldCatsResult.processedMarkdown).references
      : [];
    const newRefs = enableReferences
      ? extractArticleReferences(newCatsResult.processedMarkdown).references
      : [];

    const refDiffList: ReferenceDiffEntry[] = [];
    const matchedNewRefIdx = new Set<number>();
    for (let i = 0; i < oldRefs.length; i++) {
      const oRef = oldRefs[i];
      const oKey = oRef.name ? `name:${oRef.name}` : `idx:${oRef.index}`;
      let foundIdx = newRefs.findIndex((nr, idx) => {
        if (matchedNewRefIdx.has(idx)) return false;
        if (oRef.name && nr.name) return oRef.name === nr.name;
        return nr.content.trim() === oRef.content.trim();
      });
      if (foundIdx === -1 && !oRef.name && i < newRefs.length && !matchedNewRefIdx.has(i)) {
        foundIdx = i;
      }
      if (foundIdx === -1) {
        refDiffList.push({
          kind: 'removed',
          key: oKey,
          oldContent: oRef.content,
          tokens: [{ type: 'remove', text: oRef.content }],
        });
      } else {
        matchedNewRefIdx.add(foundIdx);
        const nRef = newRefs[foundIdx];
        if (oRef.content.trim() !== nRef.content.trim()) {
          refDiffList.push({
            kind: 'modified',
            key: oKey,
            oldContent: oRef.content,
            newContent: nRef.content,
            tokens: diffUnifiedInlineWords(oRef.content, nRef.content),
          });
        }
      }
    }
    for (let j = 0; j < newRefs.length; j++) {
      if (matchedNewRefIdx.has(j)) continue;
      const nRef = newRefs[j];
      refDiffList.push({
        kind: 'added',
        key: nRef.name ? `name:${nRef.name}` : `idx:${nRef.index}`,
        newContent: nRef.content,
        tokens: [{ type: 'add', text: nRef.content }],
      });
    }

    const { blocks, summary: vSummary } = computeVisualBlockDiff(
      oldCatsResult.processedMarkdown,
      newCatsResult.processedMarkdown
    );
    const vHunks = groupRowsIntoHunks(blocks, 2, showFullDocument);

    return {
      visualBlocks: blocks,
      visualSummary: vSummary,
      visualHunks: vHunks,
      referenceDiffs: refDiffList,
      categoryChanges: { added: addedCats, removed: removedCats },
    };
  }, [
    oldRevision.content,
    newRevision.content,
    enableTemplates,
    enableReferences,
    wikiPages,
    currentSlug,
    showFullDocument,
  ]);

  const hasTextChanges =
    titleChanged ||
    summary.addedLines > 0 ||
    summary.removedLines > 0 ||
    summary.changedLines > 0;

  const hasVisualChanges =
    titleChanged ||
    visualSummary.addedBlocks > 0 ||
    visualSummary.removedBlocks > 0 ||
    visualSummary.modifiedBlocks > 0 ||
    referenceDiffs.length > 0 ||
    categoryChanges.added.length > 0 ||
    categoryChanges.removed.length > 0;

  // Count visible/navigable change markers in the active view
  const totalChangeAnchors = React.useMemo(() => {
    if (displayMode === 'rendered') {
      if (visualSubMode !== 'inline') return 0;
      return visualBlocks.filter((b) => b.kind !== 'context').length;
    }
    if (displayMode === 'unified') {
      return unifiedHunks.filter((h) => !(h.collapsed && !expandedHunkIds.has(h.id)) && h.rows.some((r) => r.kind !== 'context')).length;
    }
    return sideHunks.filter((h) => !(h.collapsed && !expandedHunkIds.has(h.id)) && h.rows.some((r) => r.kind !== 'context')).length;
  }, [displayMode, visualSubMode, visualBlocks, unifiedHunks, sideHunks, expandedHunkIds]);

  const jumpToChange = (targetIdx: number) => {
    if (totalChangeAnchors === 0 || !containerRef.current) return;
    const wrapped = ((targetIdx % totalChangeAnchors) + totalChangeAnchors) % totalChangeAnchors;
    setActiveChangeIndex(wrapped);
    const el = containerRef.current.querySelector<HTMLElement>(
      `[data-diff-change-anchor="${wrapped}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const collapsedGapCount = React.useMemo(() => {
    const sourceHunks =
      displayMode === 'rendered'
        ? visualHunks
        : displayMode === 'unified'
        ? unifiedHunks
        : sideHunks;
    return sourceHunks.filter((h) => h.collapsed && !expandedHunkIds.has(h.id)).length;
  }, [displayMode, visualHunks, sideHunks, unifiedHunks, expandedHunkIds]);

  const expandHunk = (hunkId: string) => {
    setExpandedHunkIds((prev) => {
      const next = new Set(prev);
      next.add(hunkId);
      return next;
    });
  };

  const expandAllGaps = () => {
    const sourceHunks =
      displayMode === 'rendered'
        ? visualHunks
        : displayMode === 'unified'
        ? unifiedHunks
        : sideHunks;
    setExpandedHunkIds(new Set(sourceHunks.map((h) => h.id)));
  };

  const renderEditorButton = (rev: PageRevision) => {
    if (!canLinkEditorProfile(rev.editorId)) {
      return (
        <span className="font-medium text-slate-800 dark:text-slate-200">
          {rev.editorName}
        </span>
      );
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

  const renderModifiedVisualBlock = (
    diffBlock: VisualDiffBlock,
    anchorIndex: number
  ): React.ReactNode => {
    const oldBlk = diffBlock.oldBlock;
    const newBlk = diffBlock.newBlock;
    if (!oldBlk || !newBlk) return null;

    const lineLabel =
      oldBlk.lineStart === newBlk.lineStart
        ? `Line ${newBlk.lineStart}`
        : `Lines ${oldBlk.lineStart} → ${newBlk.lineStart}`;
    const sectionContext = newBlk.sectionTitle || oldBlk.sectionTitle;

    return (
      <div
        key={diffBlock.id}
        data-diff-change-anchor={anchorIndex}
        className="rounded-xl border border-blue-200/90 dark:border-blue-900/70 bg-white dark:bg-[#0b0f17] overflow-hidden my-2.5"
      >
        <div className="px-3.5 py-1.5 bg-slate-50/90 dark:bg-[#0f1623] border-b border-slate-200/90 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
              ~ Modified
            </span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {getVisualBlockKindLabel(newBlk)}
            </span>
            {sectionContext && newBlk.kind !== 'heading' && (
              <>
                <span className="text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  In <span className="font-medium text-slate-700 dark:text-slate-300">{sectionContext}</span>
                </span>
              </>
            )}
          </div>
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {lineLabel}
          </span>
        </div>

        <div className="px-4 py-3">
          {newBlk.kind === 'heading' && (
            <div className="wiki-prose">
              {newBlk.level === 1 ? (
                <h1 className="!mt-0 !mb-0">
                  {renderUnifiedVisualTokens(diffBlock.unifiedTokens, newBlk.displayText)}
                </h1>
              ) : newBlk.level === 2 ? (
                <h2 className="!mt-0 !mb-0 !border-b-0 !pb-0">
                  {renderUnifiedVisualTokens(diffBlock.unifiedTokens, newBlk.displayText)}
                </h2>
              ) : newBlk.level === 3 ? (
                <h3 className="!mt-0 !mb-0">
                  {renderUnifiedVisualTokens(diffBlock.unifiedTokens, newBlk.displayText)}
                </h3>
              ) : (
                <h4 className="!mt-0 !mb-0 font-semibold text-base text-slate-900 dark:text-slate-100">
                  {renderUnifiedVisualTokens(diffBlock.unifiedTokens, newBlk.displayText)}
                </h4>
              )}
            </div>
          )}

          {newBlk.kind === 'paragraph' && (
            <p className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
              {renderUnifiedVisualTokens(diffBlock.unifiedTokens, newBlk.displayText)}
            </p>
          )}

          {newBlk.kind === 'blockquote' && (
            <blockquote className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 italic text-slate-700 dark:text-slate-300 text-sm leading-relaxed">
              {renderUnifiedVisualTokens(diffBlock.unifiedTokens, newBlk.displayText)}
            </blockquote>
          )}

          {newBlk.kind === 'list-item' && (
            <div
              className="flex items-start gap-2.5 text-[15px] leading-relaxed text-slate-800 dark:text-slate-200"
              style={{ paddingLeft: `${(newBlk.depth ?? 0) * 1.25}rem` }}
            >
              <span className="font-mono text-xs pt-1 text-slate-500 dark:text-slate-400 select-none shrink-0">
                {newBlk.checked != null
                  ? newBlk.checked
                    ? '[x]'
                    : '[ ]'
                  : newBlk.ordered
                  ? newBlk.marker
                  : '•'}
              </span>
              <div className="flex-1 min-w-0">
                {renderUnifiedVisualTokens(diffBlock.unifiedTokens, newBlk.displayText)}
              </div>
            </div>
          )}

          {newBlk.kind === 'table' && diffBlock.tableRowDiffs && (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full border-collapse text-xs">
                {diffBlock.tableHeaderDiff && (
                  <thead>
                    <tr className="bg-slate-100/80 dark:bg-[#0f1623] border-b border-slate-200 dark:border-slate-800">
                      <th className="w-8 py-2 px-2 text-center font-mono text-slate-400 border-r border-slate-200 dark:border-slate-800">
                        #
                      </th>
                      {diffBlock.tableHeaderDiff.cells.map((cell, cIdx) => (
                        <th
                          key={cIdx}
                          className={`py-2 px-3 text-left font-semibold text-slate-800 dark:text-slate-200 border-r last:border-r-0 border-slate-200 dark:border-slate-800 ${
                            cell.kind === 'modified'
                              ? 'bg-blue-50/70 dark:bg-blue-950/30'
                              : ''
                          }`}
                        >
                          {renderUnifiedVisualTokens(cell.tokens, cell.newText || cell.oldText)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {diffBlock.tableRowDiffs.map((row, rIdx) => {
                    const rowClass =
                      row.kind === 'added'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25'
                        : row.kind === 'removed'
                        ? 'bg-red-50/70 dark:bg-red-950/25'
                        : '';
                    return (
                      <tr key={rIdx} className={rowClass}>
                        <td className="py-1.5 px-2 text-center font-mono font-semibold border-r border-slate-200 dark:border-slate-800 select-none">
                          {row.kind === 'added' ? (
                            <span className="text-emerald-700 dark:text-emerald-400">+</span>
                          ) : row.kind === 'removed' ? (
                            <span className="text-red-700 dark:text-red-400">−</span>
                          ) : row.kind === 'modified' ? (
                            <span className="text-blue-700 dark:text-blue-400">~</span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                          )}
                        </td>
                        {row.cells.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-1.5 px-3 text-slate-800 dark:text-slate-200 border-r last:border-r-0 border-slate-200 dark:border-slate-800 ${
                              cell.kind === 'modified'
                                ? 'bg-amber-50/50 dark:bg-amber-950/20'
                                : ''
                            }`}
                          >
                            {renderUnifiedVisualTokens(
                              cell.tokens,
                              cell.newText || cell.oldText
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {newBlk.kind === 'code' && diffBlock.codeRows && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden font-mono text-xs">
              <div className="overflow-x-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                {diffBlock.codeRows.map((cRow, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start px-3 py-0.5 whitespace-pre-wrap break-words ${
                      cRow.kind === 'removed'
                        ? 'bg-red-50/80 dark:bg-red-950/35 text-red-900 dark:text-red-100'
                        : cRow.kind === 'added'
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="w-5 shrink-0 select-none font-semibold">
                      {cRow.kind === 'removed' ? '−' : cRow.kind === 'added' ? '+' : ' '}
                    </span>
                    <span className="flex-1 min-w-0">
                      {cRow.kind === 'removed'
                        ? renderTokenSpans(cRow.tokens, cRow.text, 'old')
                        : cRow.kind === 'added'
                        ? renderTokenSpans(cRow.tokens, cRow.text, 'new')
                        : cRow.text || '\u00A0'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {newBlk.kind === 'directive' && diffBlock.directiveFieldDiffs && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 dark:bg-[#0f1623] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200">
                {newBlk.directiveTitle || oldBlk.directiveTitle}
              </div>
              <dl className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {diffBlock.directiveFieldDiffs.map((fd, fIdx) => (
                  <div
                    key={`${fd.key}-${fIdx}`}
                    className={`grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-3 px-3 py-2 ${
                      fd.kind === 'added'
                        ? 'bg-emerald-50/60 dark:bg-emerald-950/25'
                        : fd.kind === 'removed'
                        ? 'bg-red-50/60 dark:bg-red-950/25'
                        : fd.kind === 'modified'
                        ? 'bg-blue-50/35 dark:bg-blue-950/15'
                        : ''
                    }`}
                  >
                    <dt className="font-mono font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      {fd.kind === 'added' && (
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">+</span>
                      )}
                      {fd.kind === 'removed' && (
                        <span className="text-red-700 dark:text-red-400 font-bold">−</span>
                      )}
                      {fd.kind === 'modified' && (
                        <span className="text-blue-700 dark:text-blue-400 font-bold">~</span>
                      )}
                      <span>{fd.key}</span>
                    </dt>
                    <dd className="sm:col-span-2 text-slate-800 dark:text-slate-200 break-words">
                      {fd.kind === 'equal'
                        ? fd.newValue || fd.oldValue
                        : renderUnifiedVisualTokens(
                            fd.tokens,
                            fd.newValue || fd.oldValue || ''
                          )}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {diffBlock.formattingOnlyChanged && diffBlock.sourceUnifiedTokens && (
            <div className="mt-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-xs space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Markup / link syntax changed:
              </div>
              <div className="font-mono text-[11px] px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                {renderUnifiedVisualTokens(diffBlock.sourceUnifiedTokens, newBlk.raw)}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Precompute change anchor indices per visual block for Prev/Next stepping
  const visualAnchorIndexById = React.useMemo(() => {
    const map = new Map<string, number>();
    let idx = 0;
    for (const blk of visualBlocks) {
      if (blk.kind !== 'context') {
        map.set(blk.id, idx++);
      }
    }
    return map;
  }, [visualBlocks]);

  const totalSourceLines = Math.max(1, summary.oldTotalLines, summary.newTotalLines);
  const pctAdded = Math.min(100, Math.round((summary.addedLines / totalSourceLines) * 100));
  const pctModified = Math.min(
    100 - pctAdded,
    Math.round((summary.changedLines / totalSourceLines) * 100)
  );
  const pctRemoved = Math.min(
    100 - pctAdded - pctModified,
    Math.round((summary.removedLines / totalSourceLines) * 100)
  );

  // Track visible changed hunks index for source diff navigation
  let sideChangeAnchorCursor = 0;
  let unifiedChangeAnchorCursor = 0;

  return (
    <div ref={containerRef} className="space-y-4">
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
              onClick={() => setDisplayMode('rendered')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                displayMode === 'rendered'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Visual diff</span>
            </button>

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
      {titleChanged && titleDiff && titleUnifiedTokens && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
          <div className="px-3.5 py-2 bg-slate-50/80 dark:bg-[#0f1623] border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300">
            Page Title Changed
          </div>
          {displayMode === 'rendered' && visualSubMode === 'inline' ? (
            <div className="px-4 py-3 text-base font-display font-semibold text-slate-900 dark:text-slate-100">
              {renderUnifiedVisualTokens(titleUnifiedTokens, newRevision.title)}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 text-sm">
              <div className="px-3.5 py-2.5 bg-red-50/60 dark:bg-red-950/25 text-slate-900 dark:text-slate-100">
                {renderTokenSpans(titleDiff.oldTokens, oldRevision.title, 'old')}
              </div>
              <div className="px-3.5 py-2.5 bg-emerald-50/60 dark:bg-emerald-950/25 text-slate-900 dark:text-slate-100">
                {renderTokenSpans(titleDiff.newTokens, newRevision.title, 'new')}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Diff Stats, Change Distribution Bar, Change Stepper & Context Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 font-mono tabular-nums">
          {displayMode === 'rendered' ? (
            <>
              <span className="text-emerald-700 dark:text-emerald-400">
                +{visualSummary.addedWords} words
              </span>
              <span className="text-red-700 dark:text-red-400">
                −{visualSummary.removedWords} words
              </span>
              <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                |
              </span>
              <span className="text-emerald-700 dark:text-emerald-400">
                +{visualSummary.addedBlocks} added
              </span>
              <span className="text-blue-700 dark:text-blue-400">
                ~{visualSummary.modifiedBlocks} edited
              </span>
              <span className="text-red-700 dark:text-red-400">
                −{visualSummary.removedBlocks} removed
              </span>
            </>
          ) : (
            <>
              <span className="text-emerald-700 dark:text-emerald-400">
                +{summary.addedLines} added
              </span>
              <span className="text-red-700 dark:text-red-400">
                −{summary.removedLines} removed
              </span>
              <span className="text-blue-700 dark:text-blue-400">
                {summary.changedLines} modified
              </span>
              <span>{summary.unchangedLines} unchanged</span>
            </>
          )}

          {/* Compact Visual Change Ratio Bar */}
          {hasTextChanges && (
            <div
              className="hidden sm:flex h-1.5 w-24 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800"
              title={`Line distribution: +${summary.addedLines} added, ${summary.changedLines} modified, -${summary.removedLines} removed`}
            >
              {pctAdded > 0 && (
                <div
                  className="bg-emerald-600 dark:bg-emerald-500 h-full"
                  style={{ width: `${Math.max(4, pctAdded)}%` }}
                />
              )}
              {pctModified > 0 && (
                <div
                  className="bg-blue-600 dark:bg-blue-400 h-full"
                  style={{ width: `${Math.max(4, pctModified)}%` }}
                />
              )}
              {pctRemoved > 0 && (
                <div
                  className="bg-red-600 dark:bg-red-500 h-full"
                  style={{ width: `${Math.max(4, pctRemoved)}%` }}
                />
              )}
            </div>
          )}

          <span className="text-slate-500 dark:text-slate-400 font-sans">
            {formatRelativeTime(oldRevision.createdAt)} → {formatRelativeTime(newRevision.createdAt)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {totalChangeAnchors > 0 && (
            <div className="inline-flex items-center gap-1 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#0b0f17] px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => jumpToChange(activeChangeIndex - 1)}
                title="Jump to previous change"
                aria-label="Jump to previous change"
                className="p-1 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <span className="px-1 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                {activeChangeIndex + 1}/{totalChangeAnchors}
              </span>
              <button
                type="button"
                onClick={() => jumpToChange(activeChangeIndex + 1)}
                title="Jump to next change"
                aria-label="Jump to next change"
                className="p-1 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {(displayMode !== 'rendered' || visualSubMode === 'inline') && (
            <>
              {!showFullDocument && collapsedGapCount > 0 && (
                <button
                  type="button"
                  onClick={expandAllGaps}
                  className="text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Expand unchanged ({collapsedGapCount})
                </button>
              )}

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap shrink-0">
                <input
                  type="checkbox"
                  checked={showFullDocument}
                  onChange={(e) => setShowFullDocument(e.target.checked)}
                />
                <span>
                  {displayMode === 'rendered' ? 'Full article' : 'Show full source'}
                </span>
              </label>
            </>
          )}
        </div>
      </div>

      {/* Main Diff Content Area */}
      {displayMode === 'rendered' ? (
        <div className="space-y-3">
          {/* Visual Sub-mode Bar & Color-Accessible Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <ins className="no-underline bg-emerald-100 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-100 underline decoration-emerald-600 px-1.5 py-0.5 rounded-[2px] font-medium">
                  + Added
                </ins>
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <del className="line-through decoration-red-600 bg-red-100 dark:bg-red-950/80 text-red-900 dark:text-red-100 px-1.5 py-0.5 rounded-[2px]">
                  − Removed
                </del>
              </span>
              <span className="text-blue-700 dark:text-blue-400 font-medium">
                ~ Modified inline
              </span>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setVisualSubMode('inline')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  visualSubMode === 'inline'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Inline redline
              </button>
              <button
                type="button"
                onClick={() => setVisualSubMode('split')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  visualSubMode === 'split'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Split preview
              </button>
              <button
                type="button"
                onClick={() => setVisualSubMode('old')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  visualSubMode === 'old'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                v{oldRevision.version} only
              </button>
              <button
                type="button"
                onClick={() => setVisualSubMode('new')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  visualSubMode === 'new'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                v{newRevision.version} only
              </button>
            </div>
          </div>

          {visualSubMode === 'inline' ? (
            !hasVisualChanges && !showFullDocument ? (
              <div className="p-6 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17] space-y-2">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  No visual content differences between v{oldRevision.version} and v{newRevision.version}.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {hasTextChanges
                    ? 'Whitespace or invisible source formatting changed. Switch to Side-by-side source diff to inspect exact lines.'
                    : 'Only page metadata or visibility settings changed in this edit.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowFullDocument(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Show full article
                  </button>
                  {hasTextChanges && (
                    <button
                      type="button"
                      onClick={() => setDisplayMode('side-by-side')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Inspect source diff
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-[#0b0f17] space-y-3">
                {visualHunks.map((hunk) => {
                  const isCollapsed = hunk.collapsed && !expandedHunkIds.has(hunk.id);
                  if (isCollapsed) {
                    const firstBlock = hunk.rows[0]?.newBlock || hunk.rows[0]?.oldBlock;
                    const sectionHint = firstBlock?.sectionTitle;
                    return (
                      <button
                        key={hunk.id}
                        type="button"
                        onClick={() => expandHunk(hunk.id)}
                        className="w-full py-2 px-3 my-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/75 dark:bg-slate-900/45 flex items-center justify-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span>
                          Show {hunk.rows.length} unchanged{' '}
                          {hunk.rows.length === 1 ? 'block' : 'blocks'}
                          {sectionHint ? ` (in “${sectionHint}”)` : ''}
                        </span>
                      </button>
                    );
                  }

                  // Group contiguous unchanged context blocks so MarkdownRenderer renders continuous prose/lists cleanly
                  const elements: React.ReactNode[] = [];
                  let contextBuffer: VisualDiffBlock[] = [];

                  const flushContextBuffer = (keySuffix: string) => {
                    if (contextBuffer.length === 0) return;
                    const combinedMarkdown = contextBuffer
                      .map((b) => b.newBlock?.raw ?? b.oldBlock?.raw ?? '')
                      .filter(Boolean)
                      .join('\n\n');
                    contextBuffer = [];
                    if (!combinedMarkdown) return;
                    elements.push(
                      <div key={`ctx-${hunk.id}-${keySuffix}`} className="opacity-90">
                        <MarkdownRenderer
                          content={combinedMarkdown}
                          existingSlugs={existingSlugs}
                          wikiPages={wikiPages}
                          currentSlug={currentSlug}
                          showToc={false}
                          enableInfoboxes={enableInfoboxes}
                          enableReferences={enableReferences}
                          enableTemplates={false}
                          externalLinkPrefix={externalLinkPrefix}
                          encodeExternalLinkTarget={encodeExternalLinkTarget}
                          showReferencesFooter={false}
                          showCategoriesFooter={false}
                          onNavigateSlug={onNavigateSlug}
                        />
                      </div>
                    );
                  };

                  hunk.rows.forEach((vBlock, rIdx) => {
                    if (vBlock.kind === 'context') {
                      contextBuffer.push(vBlock);
                      return;
                    }

                    flushContextBuffer(`before-${rIdx}`);
                    const anchorIdx = visualAnchorIndexById.get(vBlock.id) ?? 0;

                    if (vBlock.kind === 'added' && vBlock.newBlock) {
                      const blk = vBlock.newBlock;
                      elements.push(
                        <div
                          key={vBlock.id}
                          data-diff-change-anchor={anchorIdx}
                          className="rounded-xl border border-emerald-300/90 dark:border-emerald-800/80 bg-emerald-50/45 dark:bg-emerald-950/20 overflow-hidden my-2.5"
                        >
                          <div className="px-3.5 py-1.5 bg-emerald-100/60 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-900/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-300">
                                + Added
                              </span>
                              <span className="text-emerald-700/60 dark:text-emerald-400/60" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-medium text-emerald-900 dark:text-emerald-200">
                                {getVisualBlockKindLabel(blk)}
                              </span>
                              {blk.sectionTitle && blk.kind !== 'heading' && (
                                <>
                                  <span className="text-emerald-700/60 dark:text-emerald-400/60" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-emerald-800/80 dark:text-emerald-300/80">
                                    In {blk.sectionTitle}
                                  </span>
                                </>
                              )}
                            </div>
                            <span className="font-mono tabular-nums text-emerald-800/80 dark:text-emerald-300/80">
                              Line {blk.lineStart}
                            </span>
                          </div>
                          <div className="px-4 py-2.5">
                            <MarkdownRenderer
                              content={blk.raw}
                              existingSlugs={existingSlugs}
                              wikiPages={wikiPages}
                              currentSlug={currentSlug}
                              showToc={false}
                              enableInfoboxes={enableInfoboxes}
                              enableReferences={enableReferences}
                              enableTemplates={false}
                              externalLinkPrefix={externalLinkPrefix}
                              encodeExternalLinkTarget={encodeExternalLinkTarget}
                              showReferencesFooter={false}
                              showCategoriesFooter={false}
                              onNavigateSlug={onNavigateSlug}
                            />
                          </div>
                        </div>
                      );
                    } else if (vBlock.kind === 'removed' && vBlock.oldBlock) {
                      const blk = vBlock.oldBlock;
                      elements.push(
                        <div
                          key={vBlock.id}
                          data-diff-change-anchor={anchorIdx}
                          className="rounded-xl border border-red-300/90 dark:border-red-900/80 bg-red-50/45 dark:bg-red-950/20 overflow-hidden my-2.5"
                        >
                          <div className="px-3.5 py-1.5 bg-red-100/60 dark:bg-red-950/50 border-b border-red-200 dark:border-red-900/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span className="font-mono font-semibold text-red-800 dark:text-red-300">
                                − Removed
                              </span>
                              <span className="text-red-700/60 dark:text-red-400/60" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-medium text-red-900 dark:text-red-200">
                                {getVisualBlockKindLabel(blk)}
                              </span>
                              {blk.sectionTitle && blk.kind !== 'heading' && (
                                <>
                                  <span className="text-red-700/60 dark:text-red-400/60" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-red-800/80 dark:text-red-300/80">
                                    From {blk.sectionTitle}
                                  </span>
                                </>
                              )}
                            </div>
                            <span className="font-mono tabular-nums text-red-800/80 dark:text-red-300/80">
                              Line {blk.lineStart}
                            </span>
                          </div>
                          <div className="px-4 py-2.5 opacity-85 line-through decoration-red-500/45">
                            <MarkdownRenderer
                              content={blk.raw}
                              existingSlugs={existingSlugs}
                              wikiPages={wikiPages}
                              currentSlug={currentSlug}
                              showToc={false}
                              enableInfoboxes={enableInfoboxes}
                              enableReferences={enableReferences}
                              enableTemplates={false}
                              externalLinkPrefix={externalLinkPrefix}
                              encodeExternalLinkTarget={encodeExternalLinkTarget}
                              showReferencesFooter={false}
                              showCategoriesFooter={false}
                              onNavigateSlug={onNavigateSlug}
                            />
                          </div>
                        </div>
                      );
                    } else if (vBlock.kind === 'modified') {
                      elements.push(renderModifiedVisualBlock(vBlock, anchorIdx));
                    }
                  });

                  flushContextBuffer('tail');
                  return <React.Fragment key={hunk.id}>{elements}</React.Fragment>;
                })}

                {/* Citation / References Changes Summary */}
                {referenceDiffs.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      Citations &amp; References Changed ({referenceDiffs.length})
                    </h4>
                    <div className="space-y-1.5">
                      {referenceDiffs.map((refDiff, idx) => (
                        <div
                          key={`${refDiff.key}-${idx}`}
                          className={`px-3 py-2 rounded-lg border text-xs flex items-start gap-2 ${
                            refDiff.kind === 'added'
                              ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/45 dark:bg-emerald-950/20'
                              : refDiff.kind === 'removed'
                              ? 'border-red-200 dark:border-red-900/70 bg-red-50/45 dark:bg-red-950/20'
                              : 'border-blue-200 dark:border-blue-900/70 bg-blue-50/30 dark:bg-blue-950/15'
                          }`}
                        >
                          <span
                            className={`font-mono font-semibold shrink-0 ${
                              refDiff.kind === 'added'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : refDiff.kind === 'removed'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-blue-700 dark:text-blue-400'
                            }`}
                          >
                            {refDiff.kind === 'added' ? '+' : refDiff.kind === 'removed' ? '−' : '~'}
                          </span>
                          <div className="flex-1 min-w-0 text-slate-800 dark:text-slate-200 break-words">
                            {renderUnifiedVisualTokens(
                              refDiff.tokens,
                              refDiff.newContent || refDiff.oldContent || ''
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Category Tag Changes Summary */}
                {(categoryChanges.added.length > 0 || categoryChanges.removed.length > 0) && (
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                    <span className="font-semibold text-slate-600 dark:text-slate-400">
                      Categories:
                    </span>
                    {categoryChanges.added.map((cat) => (
                      <span
                        key={`add-${cat}`}
                        className="font-medium text-emerald-700 dark:text-emerald-400"
                      >
                        + {cat}
                      </span>
                    ))}
                    {categoryChanges.removed.map((cat) => (
                      <span
                        key={`rem-${cat}`}
                        className="line-through text-red-700 dark:text-red-400"
                      >
                        − {cat}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          ) : (
            <div
              className={`grid gap-4 ${
                visualSubMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {visualSubMode !== 'new' && (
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

              {visualSubMode !== 'old' && (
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
          )}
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
                  <th
                    colSpan={3}
                    className="py-2 px-3 text-left border-r border-slate-200 dark:border-slate-800"
                  >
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
                    const sectionTitle = findSectionForLine(newHeadings, hunk.newStartLine);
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
                              <span className="font-mono tabular-nums">{hunk.oldStartLine}</span>
                              {sectionTitle ? ` · ${sectionTitle}` : ''})
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  }

                  const hasChangesInHunk = hunk.rows.some((r) => r.kind !== 'context');
                  const anchorAttr = hasChangesInHunk ? sideChangeAnchorCursor++ : undefined;
                  const oldSec = findSectionForLine(oldHeadings, hunk.oldStartLine);
                  const newSec = findSectionForLine(newHeadings, hunk.newStartLine);
                  const displaySec = newSec || oldSec;

                  return (
                    <React.Fragment key={hunk.id}>
                      {!showFullDocument && hasChangesInHunk && (
                        <tr
                          data-diff-change-anchor={anchorAttr}
                          className="bg-slate-100/75 dark:bg-slate-900/70 border-y border-slate-200 dark:border-slate-800 text-[11px] font-sans text-slate-500 dark:text-slate-400"
                        >
                          <td colSpan={3} className="py-1 px-3 border-r border-slate-200 dark:border-slate-800">
                            <span className="font-mono tabular-nums">
                              Line {hunk.oldStartLine}
                            </span>
                            {oldSec && (
                              <span className="ml-2 text-slate-600 dark:text-slate-300">
                                · {oldSec}
                              </span>
                            )}
                          </td>
                          <td colSpan={3} className="py-1 px-3">
                            <span className="font-mono tabular-nums">
                              Line {hunk.newStartLine}
                            </span>
                            {displaySec && (
                              <span className="ml-2 text-slate-600 dark:text-slate-300">
                                · {displaySec}
                              </span>
                            )}
                          </td>
                        </tr>
                      )}
                      {hunk.rows.map((row, rowIdx) => {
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
                      })}
                    </React.Fragment>
                  );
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
                    const sectionTitle = findSectionForLine(newHeadings, hunk.newStartLine);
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
                              <span className="font-mono tabular-nums">{hunk.oldStartLine}</span>
                              {sectionTitle ? ` · ${sectionTitle}` : ''})
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  }

                  const hasChangesInHunk = hunk.rows.some((r) => r.kind !== 'context');
                  const anchorAttr = hasChangesInHunk ? unifiedChangeAnchorCursor++ : undefined;
                  const sectionTitle =
                    findSectionForLine(newHeadings, hunk.newStartLine) ||
                    findSectionForLine(oldHeadings, hunk.oldStartLine);

                  return (
                    <React.Fragment key={hunk.id}>
                      {!showFullDocument && hasChangesInHunk && (
                        <tr
                          data-diff-change-anchor={anchorAttr}
                          className="bg-slate-100/75 dark:bg-slate-900/70 border-y border-slate-200 dark:border-slate-800 text-[11px] font-sans text-slate-500 dark:text-slate-400"
                        >
                          <td colSpan={4} className="py-1 px-3">
                            <span className="font-mono tabular-nums">
                              @@ v{oldRevision.version}:{hunk.oldStartLine} → v{newRevision.version}:{hunk.newStartLine} @@
                            </span>
                            {sectionTitle && (
                              <span className="ml-2 text-slate-600 dark:text-slate-300">
                                {sectionTitle}
                              </span>
                            )}
                          </td>
                        </tr>
                      )}
                      {hunk.rows.map((row, rowIdx) => {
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
                      })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
