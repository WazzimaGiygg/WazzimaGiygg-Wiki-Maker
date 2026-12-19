import React from 'react';
import type { User } from 'firebase/auth';
import type { Timestamp } from 'firebase/firestore';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BadgeCheck,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Folder,
  FolderOpen,
  FolderTree,
  History,
  Home,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  User as UserIcon,
  X,
} from 'lucide-react';
import { WIKI_CATEGORIES, type WikiPage } from '../types/wiki';
import { exportPublicWikiArchiveZip } from '../lib/archiveExportService';
import { normalizeExplorerPath } from '../lib/databaseFileSystem';
import {
  extractArticleCategories,
  formatAbsoluteTime,
  formatRelativeTime,
} from '../lib/markdownUtils';
import { buildEditDiffHash, buildPageHistoryHash, type PageHashOptions } from '../lib/diffLinks';
import { buildTagDirectory } from '../lib/tagUtils';
import { TagManagementPanel } from './TagManagementPanel';

type DateFilterMode = 'exact' | 'from' | 'to' | 'range';
type ExplorerViewMode = 'details' | 'icons';
type SortDirection = 'asc' | 'desc';
type PageSortField = 'title' | 'category' | 'editor' | 'version' | 'updated';

const OS_CLASSIFICATION = 'Navegador de Arquivos (OS)' as const;
const MONTH_LIMIT_OPTIONS = [10, 20, 30, 50] as const;
const NO_DATE_MONTH_KEY = 'sem-data';

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export interface MonthBucket {
  key: string; // YYYY-MM or 'sem-data'
  label: string; // e.g., "Dezembro de 2026"
  pages: WikiPage[];
  latestMillis: number;
}

interface PageIndexViewProps {
  mode: 'index' | 'recent' | 'tags';
  siteTitle?: string;
  pages: WikiPage[];
  isSignedIn: boolean;
  user?: User | null;
  isAdmin?: boolean;
  isBlocked?: boolean;
  enableZipExport?: boolean;
  onSelectPage: (slug: string, options?: PageHashOptions) => void;
  onOpenCategories?: (categorySlug?: string) => void;
  onNewPage: () => void;
  onSignIn?: () => void;
  onNotify?: (notice: {
    tone: 'success' | 'info' | 'warning';
    title: string;
    description: string;
  }) => void;
}

function toLocalDateInputValue(timestamp: Timestamp | null | undefined): string | null {
  if (!timestamp) return null;
  const date = timestamp.toDate();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toMonthKey(timestamp: Timestamp | null | undefined): string {
  if (!timestamp) return NO_DATE_MONTH_KEY;
  const date = timestamp.toDate();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function formatMonthLabel(monthKey: string): string {
  if (monthKey === NO_DATE_MONTH_KEY) return 'Sem data';
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const name = MONTH_NAMES_PT[monthIdx] ?? match[2];
  return `${name} de ${year}`;
}

function groupPagesByMonth(list: WikiPage[]): MonthBucket[] {
  const buckets = new Map<string, MonthBucket>();
  for (const page of list) {
    const key = toMonthKey(page.updatedAt);
    const ms = page.updatedAt?.toMillis() ?? 0;
    const existing = buckets.get(key);
    if (existing) {
      existing.pages.push(page);
      if (ms > existing.latestMillis) existing.latestMillis = ms;
    } else {
      buckets.set(key, {
        key,
        label: formatMonthLabel(key),
        pages: [page],
        latestMillis: ms,
      });
    }
  }
  return Array.from(buckets.values()).sort((a, b) => {
    if (a.key === NO_DATE_MONTH_KEY) return 1;
    if (b.key === NO_DATE_MONTH_KEY) return -1;
    return b.key.localeCompare(a.key);
  });
}

export const PageIndexView: React.FC<PageIndexViewProps> = ({
  mode,
  siteTitle,
  pages,
  isSignedIn,
  user = null,
  isAdmin = false,
  isBlocked = false,
  enableZipExport = true,
  onSelectPage,
  onOpenCategories,
  onNewPage,
  onSignIn,
  onNotify,
}) => {
  const [dashboardTab, setDashboardTab] = React.useState<'pages' | 'tags'>(
    mode === 'tags' ? 'tags' : 'pages'
  );
  React.useEffect(() => {
    setDashboardTab(mode === 'tags' ? 'tags' : 'pages');
  }, [mode]);

  const rootPath = mode === 'recent' ? '/recent' : '/pages';
  const rootLabel = mode === 'recent' ? 'recent' : 'pages';

  // Existing filter/search states (preserved intact)
  const [search, setSearch] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [onlyLastFiveEdits, setOnlyLastFiveEdits] = React.useState(false);
  const [advancedSearchOpen, setAdvancedSearchOpen] = React.useState(false);
  const [dateMode, setDateMode] = React.useState<DateFilterMode>('exact');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [editorFilter, setEditorFilter] = React.useState('');
  const [pageIdFilter, setPageIdFilter] = React.useState('');
  const [exportingZip, setExportingZip] = React.useState(false);
  const [exportNotice, setExportNotice] = React.useState<string | null>(null);
  const [exportError, setExportError] = React.useState<string | null>(null);

  // OS File Navigator display states
  const [viewMode, setViewMode] = React.useState<ExplorerViewMode>('details');
  const [limitPerMonth, setLimitPerMonth] = React.useState<number>(20);
  const [expandedMonthLimits, setExpandedMonthLimits] = React.useState<Record<string, number>>({});
  const [treeExpanded, setTreeExpanded] = React.useState(true);
  const [editingPath, setEditingPath] = React.useState(false);
  const [pathInput, setPathInput] = React.useState(rootPath);
  const [pathError, setPathError] = React.useState<string | null>(null);
  const [copiedPath, setCopiedPath] = React.useState(false);
  const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);

  const [sortField, setSortField] = React.useState<PageSortField>(
    mode === 'recent' ? 'updated' : 'title'
  );
  const [sortDirection, setSortDirection] = React.useState<SortDirection>(
    mode === 'recent' ? 'desc' : 'asc'
  );

  // Selected month folder: null means root (shows month folders); string means YYYY-MM or 'sem-data'
  const [navState, setNavState] = React.useState<{
    stack: Array<string | null>;
    index: number;
  }>(() => ({
    stack: [null],
    index: 0,
  }));

  const currentMonthKey = navState.stack[navState.index] ?? null;
  const currentPath = currentMonthKey ? `${rootPath}/${currentMonthKey}` : rootPath;

  // Reset navigator state when switching between recent / index modes
  React.useEffect(() => {
    setSortField(mode === 'recent' ? 'updated' : 'title');
    setSortDirection(mode === 'recent' ? 'desc' : 'asc');
    setSelectedItemId(null);
    setPathError(null);
    setEditingPath(false);
    setExpandedMonthLimits({});
    setNavState({ stack: [null], index: 0 });
  }, [mode]);

  const editorDatalistId = React.useId();

  const totalUniqueTags = React.useMemo(
    () => buildTagDirectory(pages, user, isAdmin, isBlocked).tags.length,
    [pages, user, isAdmin, isBlocked]
  );

  const publicPagesCount = React.useMemo(
    () => pages.filter((p) => p.visibility === 'public').length,
    [pages]
  );

  const availableEditors = React.useMemo(() => {
    const names = new Set<string>();
    for (const page of pages) {
      if (page.lastEditorName.trim()) {
        names.add(page.lastEditorName.trim());
      }
      for (const entry of page.recentEditors ?? []) {
        if (entry.name.trim()) {
          names.add(entry.name.trim());
        }
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [pages]);

  const hasActiveDateFilter =
    dateMode === 'range' ? Boolean(dateFrom || dateTo) : Boolean(dateFrom);
  const activeAdvancedCount =
    (hasActiveDateFilter ? 1 : 0) +
    (editorFilter.trim() ? 1 : 0) +
    (pageIdFilter.trim() ? 1 : 0);
  const hasAnyFilter =
    categoryFilter !== 'all' || Boolean(search.trim()) || activeAdvancedCount > 0;

  const clearAdvancedFilters = () => {
    setDateMode('exact');
    setDateFrom('');
    setDateTo('');
    setEditorFilter('');
    setPageIdFilter('');
  };

  const clearAllFilters = () => {
    setCategoryFilter('all');
    setSearch('');
    clearAdvancedFilters();
  };

  const handleExportArchive = async () => {
    setExportingZip(true);
    setExportNotice(null);
    setExportError(null);
    try {
      const result = await exportPublicWikiArchiveZip(pages, siteTitle);
      const sizeKb = Math.max(1, Math.round(result.byteSize / 1024));
      setExportNotice(
        `Exported ${result.pageCount} public Markdown ${
          result.pageCount === 1 ? 'file' : 'files'
        } into ${result.fileName} (${sizeKb} KB).`
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to create ZIP archive.');
    } finally {
      setExportingZip(false);
    }
  };

  const sortedAndFiltered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const eq = editorFilter.trim().toLowerCase();
    const idq = pageIdFilter.trim().replace(/^:+/, '').toLowerCase();

    const filtered = pages.filter((p) => {
      const matchesCat = categoryFilter === 'all' || p.category === categoryFilter;
      if (!matchesCat) return false;

      if (q) {
        const matchesQuick =
          p.title.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.lastEditorName.toLowerCase().includes(q) ||
          (p.recentEditors ?? []).some((ed) => ed.name.toLowerCase().includes(q));
        if (!matchesQuick) return false;
      }

      if (hasActiveDateFilter) {
        const updatedKey = toLocalDateInputValue(p.updatedAt);
        if (!updatedKey) return false;
        if (dateMode === 'exact' && updatedKey !== dateFrom) return false;
        if (dateMode === 'from' && updatedKey < dateFrom) return false;
        if (dateMode === 'to' && updatedKey > dateFrom) return false;
        if (dateMode === 'range') {
          if (dateFrom && dateTo) {
            const [minDate, maxDate] =
              dateFrom <= dateTo ? [dateFrom, dateTo] : [dateTo, dateFrom];
            if (updatedKey < minDate || updatedKey > maxDate) return false;
          } else if (dateFrom && updatedKey < dateFrom) {
            return false;
          } else if (dateTo && updatedKey > dateTo) {
            return false;
          }
        }
      }

      if (eq) {
        const matchesEditor =
          p.lastEditorName.toLowerCase().includes(eq) ||
          p.lastEditorId.toLowerCase().includes(eq) ||
          (p.recentEditors ?? []).some(
            (ed) =>
              ed.name.toLowerCase().includes(eq) || ed.uid.toLowerCase().includes(eq)
          );
        if (!matchesEditor) return false;
      }

      if (idq) {
        if (!p.slug.toLowerCase().includes(idq)) return false;
      }

      return true;
    });

    const dirMult = sortDirection === 'asc' ? 1 : -1;

    if (onlyLastFiveEdits) {
      return [...filtered].sort((a, b) => {
        const ta = a.updatedAt?.toMillis() ?? 0;
        const tb = b.updatedAt?.toMillis() ?? 0;
        if (tb !== ta) return tb - ta;
        return a.title.localeCompare(b.title, 'en-US');
      });
    }

    return [...filtered].sort((a, b) => {
      if (sortField === 'updated') {
        const ta = a.updatedAt?.toMillis() ?? 0;
        const tb = b.updatedAt?.toMillis() ?? 0;
        const cmp = ta - tb;
        return cmp !== 0 ? cmp * dirMult : a.title.localeCompare(b.title, 'en-US');
      }
      if (sortField === 'version') {
        const cmp = a.version - b.version;
        return cmp !== 0 ? cmp * dirMult : a.title.localeCompare(b.title, 'en-US');
      }
      if (sortField === 'category') {
        const catA = WIKI_CATEGORIES.find((c) => c.id === a.category)?.label ?? a.category;
        const catB = WIKI_CATEGORIES.find((c) => c.id === b.category)?.label ?? b.category;
        const cmp = catA.localeCompare(catB, 'en-US');
        return (cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'en-US')) * dirMult;
      }
      if (sortField === 'editor') {
        const cmp = a.lastEditorName.localeCompare(b.lastEditorName, 'en-US');
        return (cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'en-US')) * dirMult;
      }
      return a.title.localeCompare(b.title, 'en-US') * dirMult;
    });
  }, [
    pages,
    search,
    categoryFilter,
    onlyLastFiveEdits,
    hasActiveDateFilter,
    dateMode,
    dateFrom,
    dateTo,
    editorFilter,
    pageIdFilter,
    sortField,
    sortDirection,
  ]);

  const monthBuckets = React.useMemo(
    () => groupPagesByMonth(sortedAndFiltered),
    [sortedAndFiltered]
  );

  // If current month folder becomes invalid after filtering (unless explicitly empty), keep navigable
  const activeMonthBucket = React.useMemo(() => {
    if (!currentMonthKey) return null;
    return monthBuckets.find((b) => b.key === currentMonthKey) ?? {
      key: currentMonthKey,
      label: formatMonthLabel(currentMonthKey),
      pages: [],
      latestMillis: 0,
    };
  }, [currentMonthKey, monthBuckets]);

  const lastFivePages = React.useMemo(
    () => sortedAndFiltered.slice(0, 5),
    [sortedAndFiltered]
  );

  // Helper to get visible slice limit for a given month key
  const getVisibleLimitForMonth = (monthKey: string): number =>
    expandedMonthLimits[monthKey] ?? limitPerMonth;

  const handleLoadMoreInMonth = (monthKey: string, totalCount: number) => {
    setExpandedMonthLimits((prev) => ({
      ...prev,
      [monthKey]: Math.min(totalCount, (prev[monthKey] ?? limitPerMonth) + limitPerMonth),
    }));
  };

  const handleShowAllInMonth = (monthKey: string, totalCount: number) => {
    setExpandedMonthLimits((prev) => ({
      ...prev,
      [monthKey]: totalCount,
    }));
  };

  const handleChangeLimitPerMonth = (nextLimit: number) => {
    setLimitPerMonth(nextLimit);
    setExpandedMonthLimits({});
  };

  const pushMonth = React.useCallback((monthKey: string | null) => {
    setPathError(null);
    setEditingPath(false);
    setSelectedItemId(null);
    setNavState((prev) => {
      if (prev.stack[prev.index] === monthKey) return prev;
      const sliced = prev.stack.slice(0, prev.index + 1);
      return {
        stack: [...sliced, monthKey],
        index: sliced.length,
      };
    });
  }, []);

  const canGoBack = navState.index > 0;
  const canGoForward = navState.index < navState.stack.length - 1;
  const canGoUp = currentMonthKey !== null;

  const handleGoBack = () => {
    if (!canGoBack) return;
    setPathError(null);
    setEditingPath(false);
    setSelectedItemId(null);
    setNavState((prev) => ({ ...prev, index: Math.max(0, prev.index - 1) }));
  };

  const handleGoForward = () => {
    if (!canGoForward) return;
    setPathError(null);
    setEditingPath(false);
    setSelectedItemId(null);
    setNavState((prev) => ({ ...prev, index: Math.min(prev.stack.length - 1, prev.index + 1) }));
  };

  const handleSort = (field: PageSortField) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'updated' || field === 'version' ? 'desc' : 'asc');
    }
  };

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(currentPath);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      setPathError('Não foi possível copiar o caminho atual.');
    }
  };

  const handlePathFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pathInput.trim();
    if (!trimmed) {
      setEditingPath(false);
      return;
    }
    const normalized = normalizeExplorerPath(
      trimmed.startsWith(rootPath)
        ? trimmed
        : trimmed === '/'
        ? rootPath
        : `${rootPath}/${trimmed.replace(/^\/+/, '')}`
    );
    if (normalized === rootPath) {
      pushMonth(null);
      return;
    }
    if (normalized.startsWith(`${rootPath}/`)) {
      const candidate = normalized.slice(`${rootPath}/`.length).trim();
      if (monthBuckets.some((b) => b.key === candidate)) {
        pushMonth(candidate);
        return;
      }
    }
    setPathError(`Pasta mensal não encontrada: ${normalized}`);
  };

  // Determine which view mode is currently rendered inside the right pane:
  // 1) onlyLastFiveEdits -> flat 5 most recent edits
  // 2) activeMonthBucket -> pages in that month (capped by month limit)
  // 3) root + hasAnyFilter -> matching pages grouped by month (each capped by month limit)
  // 4) root + no filter -> OS month folders directory
  const isShowingLastFive = onlyLastFiveEdits;
  const isShowingSingleMonth = !isShowingLastFive && activeMonthBucket !== null;
  const isShowingFilteredGroups = !isShowingLastFive && !activeMonthBucket && hasAnyFilter;
  const isShowingMonthFolders = !isShowingLastFive && !activeMonthBucket && !hasAnyFilter;

  const visibleSelectableIds = React.useMemo(() => {
    if (isShowingLastFive) {
      return lastFivePages.map((p) => `page:${p.slug}`);
    }
    if (isShowingSingleMonth && activeMonthBucket) {
      const lim = getVisibleLimitForMonth(activeMonthBucket.key);
      return activeMonthBucket.pages.slice(0, lim).map((p) => `page:${p.slug}`);
    }
    if (isShowingFilteredGroups) {
      const ids: string[] = [];
      for (const bucket of monthBuckets) {
        const lim = getVisibleLimitForMonth(bucket.key);
        for (const p of bucket.pages.slice(0, lim)) {
          ids.push(`page:${p.slug}`);
        }
      }
      return ids;
    }
    return monthBuckets.map((b) => `month:${b.key}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isShowingLastFive,
    isShowingSingleMonth,
    isShowingFilteredGroups,
    lastFivePages,
    activeMonthBucket,
    monthBuckets,
    limitPerMonth,
    expandedMonthLimits,
  ]);

  const selectedMonthFolder = React.useMemo(() => {
    if (!selectedItemId?.startsWith('month:')) return null;
    const key = selectedItemId.slice(6);
    return monthBuckets.find((b) => b.key === key) ?? null;
  }, [selectedItemId, monthBuckets]);

  const selectedPageRecord = React.useMemo(() => {
    if (!selectedItemId?.startsWith('page:')) return null;
    const slug = selectedItemId.slice(5);
    return sortedAndFiltered.find((p) => p.slug === slug) ?? null;
  }, [selectedItemId, sortedAndFiltered]);

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (editingPath || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'Backspace' && canGoUp) {
      e.preventDefault();
      pushMonth(null);
      return;
    }

    if (e.key === 'Enter') {
      if (tag === 'BUTTON' || tag === 'A') return;
      if (selectedMonthFolder) {
        e.preventDefault();
        pushMonth(selectedMonthFolder.key);
        return;
      }
      if (selectedPageRecord) {
        e.preventDefault();
        onSelectPage(selectedPageRecord.slug);
        return;
      }
    }

    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && visibleSelectableIds.length > 0) {
      e.preventDefault();
      const idx = selectedItemId ? visibleSelectableIds.indexOf(selectedItemId) : -1;
      const nextIdx =
        e.key === 'ArrowDown'
          ? Math.min(visibleSelectableIds.length - 1, idx + 1)
          : Math.max(0, idx <= 0 ? 0 : idx - 1);
      setSelectedItemId(visibleSelectableIds[nextIdx]);
    }
  };

  const renderPageRows = (list: WikiPage[]) =>
    list.map((page) => {
      const rowId = `page:${page.slug}`;
      const isSelected = selectedItemId === rowId;
      const catLabel =
        WIKI_CATEGORIES.find((c) => c.id === page.category)?.label ?? page.category;
      const extraCats = extractArticleCategories(page.content).categories.filter(
        (c) => c.slug !== page.category
      );
      return (
        <tr
          key={page.slug}
          onClick={() => setSelectedItemId(rowId)}
          onDoubleClick={() => onSelectPage(page.slug)}
          className={`transition-colors cursor-pointer select-none ${
            isSelected
              ? 'bg-blue-50 dark:bg-blue-950/40'
              : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
          }`}
        >
          <td className="py-2.5 px-4">
            <div className="flex items-start gap-2">
              <FileText className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectPage(page.slug);
                    }}
                    className="text-left font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {page.title}
                  </button>
                  {page.isCertified && (
                    <span
                      title={
                        page.certifiedByName
                          ? `Certified Article · Verified by Bureaucrat ${page.certifiedByName}`
                          : 'Certified Article'
                      }
                      aria-label="Certified article"
                      className="inline-flex items-center text-emerald-700 dark:text-emerald-400 shrink-0"
                    >
                      <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                    </span>
                  )}
                  {(page.isLocked || page.visibility === 'private') && (
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  :{page.slug}
                  {page.visibility === 'private' ? ' · Private' : ''}
                </div>
              </div>
            </div>
          </td>
          <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              {onOpenCategories ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenCategories(page.category);
                  }}
                  className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                >
                  {catLabel}
                </button>
              ) : (
                <span>{catLabel}</span>
              )}
              {extraCats.slice(0, 3).map((extra) => (
                <React.Fragment key={extra.slug}>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    |
                  </span>
                  {onOpenCategories ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenCategories(extra.slug);
                      }}
                      className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {extra.name}
                    </button>
                  ) : (
                    <span>{extra.name}</span>
                  )}
                </React.Fragment>
              ))}
              {extraCats.length > 3 && (
                <span className="text-[11px] text-slate-400">+{extraCats.length - 3}</span>
              )}
            </div>
          </td>
          <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300">
            {page.lastEditorName}
          </td>
          <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
            <div className="inline-flex items-center justify-end gap-1.5">
              <span>v{page.version}</span>
              <span className="text-slate-400 dark:text-slate-500">
                (
                {page.version > 1 ? (
                  <a
                    href={buildEditDiffHash(page.slug, page.version)}
                    onClick={(e) => {
                      if (
                        e.metaKey ||
                        e.ctrlKey ||
                        e.shiftKey ||
                        e.altKey ||
                        e.button !== 0
                      ) {
                        e.stopPropagation();
                        return;
                      }
                      e.preventDefault();
                      e.stopPropagation();
                      onSelectPage(page.slug, {
                        tab: 'history',
                        diff: page.version,
                        oldid: 'prev',
                      });
                    }}
                    title={`View diff for v${page.version}`}
                    className="text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    diff
                  </a>
                ) : (
                  <span
                    className="text-slate-400 dark:text-slate-600"
                    title="Initial version has no previous revision to diff"
                  >
                    diff
                  </span>
                )}
                {' | '}
                <a
                  href={buildPageHistoryHash(page.slug)}
                  onClick={(e) => {
                    if (
                      e.metaKey ||
                      e.ctrlKey ||
                      e.shiftKey ||
                      e.altKey ||
                      e.button !== 0
                    ) {
                      e.stopPropagation();
                      return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    onSelectPage(page.slug, { tab: 'history' });
                  }}
                  title="View revision history"
                  className="text-blue-700 dark:text-blue-400 hover:underline"
                >
                  hist
                </a>
                )
              </span>
            </div>
          </td>
          <td
            className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap"
            title={formatAbsoluteTime(page.updatedAt)}
          >
            <div>{formatRelativeTime(page.updatedAt)}</div>
            {page.updatedAt && (
              <div className="text-[10px] text-slate-400 dark:text-slate-500">
                {formatAbsoluteTime(page.updatedAt)}
              </div>
            )}
          </td>
        </tr>
      );
    });

  const renderPageIcons = (list: WikiPage[]) => (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
      {list.map((page) => {
        const itemId = `page:${page.slug}`;
        const isSelected = selectedItemId === itemId;
        const catLabel =
          WIKI_CATEGORIES.find((c) => c.id === page.category)?.label ?? page.category;
        return (
          <button
            key={page.slug}
            type="button"
            onClick={() => setSelectedItemId(itemId)}
            onDoubleClick={() => onSelectPage(page.slug)}
            className={`p-3 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
              isSelected
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                : 'border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60'
            }`}
          >
            <div className="relative">
              <FileText className="w-9 h-9 text-blue-600 dark:text-blue-400" />
              {page.isCertified && (
                <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#0f1623] rounded-full absolute -top-0.5 -right-1" />
              )}
              {(page.isLocked || page.visibility === 'private') && (
                <Lock className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-[#0f1623] rounded-full p-0.5 absolute -bottom-0.5 -right-1" />
              )}
            </div>
            <span className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 break-words">
              {page.title}
            </span>
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-full">
              {catLabel} · v{page.version}
            </span>
          </button>
        );
      })}
    </div>
  );

  const renderTableHeader = () => (
    <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
      <tr>
        <th className="py-2 px-4">
          <button
            type="button"
            onClick={() => handleSort('title')}
            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <span>Page</span>
            {sortField === 'title' && <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>}
          </button>
        </th>
        <th className="py-2 px-3">
          <button
            type="button"
            onClick={() => handleSort('category')}
            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <span>Categories</span>
            {sortField === 'category' && <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>}
          </button>
        </th>
        <th className="py-2 px-3">
          <button
            type="button"
            onClick={() => handleSort('editor')}
            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <span>Last editor</span>
            {sortField === 'editor' && <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>}
          </button>
        </th>
        <th className="py-2 px-3 text-right">
          <button
            type="button"
            onClick={() => handleSort('version')}
            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <span>Version</span>
            {sortField === 'version' && <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>}
          </button>
        </th>
        <th className="py-2 px-4 text-right">
          <button
            type="button"
            onClick={() => handleSort('updated')}
            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <span>Updated</span>
            {sortField === 'updated' && <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>}
          </button>
        </th>
      </tr>
    </thead>
  );

  const renderMonthLimitFooter = (bucket: MonthBucket, shownCount: number) => {
    const remaining = bucket.pages.length - shownCount;
    if (remaining <= 0) return null;
    const nextBatch = Math.min(remaining, limitPerMonth);
    return (
      <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-[#0b0f17] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-500 dark:text-slate-400 font-mono text-[11px] tabular-nums">
          Mostrando {shownCount} de {bucket.pages.length} em {bucket.label} (limite: {limitPerMonth}/mês)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleLoadMoreInMonth(bucket.key, bucket.pages.length)}
            className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-blue-700 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Mostrar mais (+{nextBatch})
          </button>
          <button
            type="button"
            onClick={() => handleShowAllInMonth(bucket.key, bucket.pages.length)}
            className="px-2.5 py-1 text-[11px] font-medium rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Mostrar todos ({bucket.pages.length})
          </button>
        </div>
      </div>
    );
  };

  const statusSelectedLabel = selectedMonthFolder
    ? `${selectedMonthFolder.label} (${selectedMonthFolder.key}) · Pasta (Mês)`
    : selectedPageRecord
    ? `${selectedPageRecord.title} · Página (Artigo)`
    : activeMonthBucket
    ? `${activeMonthBucket.label} · Pasta (Mês)`
    : `${rootLabel} · Diretório raiz`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            wiki /{' '}
            {dashboardTab === 'tags'
              ? 'tag-management'
              : mode === 'recent'
              ? 'recent-changes'
              : 'page-index'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 mt-1">
            {dashboardTab === 'tags'
              ? 'Tag Management'
              : mode === 'recent'
              ? 'Recent Changes'
              : 'Page Index'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {dashboardTab === 'tags'
              ? 'Inspect wiki tags, filter articles by tag combinations, and bulk-manage tags across editable pages.'
              : mode === 'recent'
              ? 'Latest collaborative edits and page creations stored in Firestore.'
              : 'Complete catalog of wiki pages available in this workspace.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Dashboard Switcher: Pages Directory vs Tag Management */}
          <div
            role="tablist"
            aria-label="Dashboard view mode"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={dashboardTab === 'pages'}
              onClick={() => setDashboardTab('pages')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dashboardTab === 'pages'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <List className="w-3.5 h-3.5 shrink-0" />
              <span>{mode === 'recent' ? 'Recent Pages' : 'Page Directory'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={dashboardTab === 'tags'}
              onClick={() => setDashboardTab('tags')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dashboardTab === 'tags'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Tag className="w-3.5 h-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
              <span className="tabular-nums">Tag Management ({totalUniqueTags})</span>
            </button>
          </div>

          {onOpenCategories && (
            <button
              type="button"
              onClick={() => onOpenCategories()}
              title="Browse Wikipedia-style category pages and tags"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderTree className="w-4 h-4 shrink-0 text-blue-700 dark:text-blue-400" />
              <span>Categories</span>
            </button>
          )}

          {enableZipExport && (
            <button
              type="button"
              disabled={exportingZip || publicPagesCount === 0}
              onClick={() => void handleExportArchive()}
              title="Download all public wiki pages as individual Markdown files in a ZIP archive"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exportingZip ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Archive className="w-4 h-4 shrink-0 text-blue-700 dark:text-blue-400" />
              )}
              <span className="tabular-nums">
                {exportingZip ? 'Archiving...' : `Export Public ZIP (${publicPagesCount})`}
              </span>
            </button>
          )}

          {isSignedIn && (
            <button
              type="button"
              onClick={onNewPage}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Page</span>
            </button>
          )}
        </div>
      </div>

      {exportNotice && (
        <div
          role="status"
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200"
        >
          <Check className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <span>{exportNotice}</span>
        </div>
      )}

      {exportError && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-900 dark:text-red-200"
        >
          {exportError}
        </div>
      )}

      {dashboardTab === 'tags' ? (
        <TagManagementPanel
          pages={pages}
          user={user}
          isAdmin={isAdmin}
          isBlocked={isBlocked}
          onSelectPage={onSelectPage}
          onSignIn={onSignIn}
          onNotify={onNotify}
        />
      ) : (
        <div className="space-y-4">
          {/* Preserved Filters Row */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  All ({pages.length})
                </button>
                {WIKI_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      categoryFilter === cat.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                <button
                  type="button"
                  aria-pressed={onlyLastFiveEdits}
                  onClick={() => setOnlyLastFiveEdits((prev) => !prev)}
                  data-wiki-surface={onlyLastFiveEdits ? 'accent' : 'inset'}
                  title="Show only the 5 most recently edited pages"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    onlyLastFiveEdits
                      ? 'border-blue-700 bg-blue-700 text-white hover:bg-blue-800'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <History className="w-3.5 h-3.5 shrink-0" />
                  <span>Last 5 edits</span>
                </button>

                <button
                  type="button"
                  aria-expanded={advancedSearchOpen}
                  onClick={() => setAdvancedSearchOpen((prev) => !prev)}
                  data-wiki-surface={
                    advancedSearchOpen || activeAdvancedCount > 0 ? 'nav-active' : 'inset'
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    advancedSearchOpen || activeAdvancedCount > 0
                      ? 'border-blue-700/60 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Advanced search</span>
                  {activeAdvancedCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-blue-700 text-white font-mono text-[10px] tabular-nums">
                      {activeAdvancedCount}
                    </span>
                  )}
                </button>

                <div className="relative flex-1 sm:w-64 sm:flex-none">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search title, :slug, or author..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                  />
                </div>
              </div>
            </div>

            {/* Advanced Search Panel */}
            {advancedSearchOpen && (
              <section
                aria-label="Advanced page search"
                data-wiki-surface="inset"
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0b0f17] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                    <span>Advanced search by date, editor, or page ID</span>
                  </div>
                  {activeAdvancedCount > 0 && (
                    <button
                      type="button"
                      onClick={clearAdvancedFilters}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>Clear advanced search</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Date Filter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="page-index-date-from"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>Edit date</span>
                      </label>
                      <select
                        aria-label="Date filter mode"
                        value={dateMode}
                        onChange={(e) => {
                          const nextMode = e.target.value as DateFilterMode;
                          setDateMode(nextMode);
                          if (nextMode !== 'range') {
                            setDateTo('');
                          }
                        }}
                        className="px-2 py-0.5 text-[11px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-700"
                      >
                        <option value="exact">Exact day</option>
                        <option value="from">From</option>
                        <option value="to">Up to</option>
                        <option value="range">Range</option>
                      </select>
                    </div>

                    <div
                      className={`grid gap-2 ${dateMode === 'range' ? 'grid-cols-2' : 'grid-cols-1'}`}
                    >
                      <input
                        id="page-index-date-from"
                        type="date"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        aria-label={dateMode === 'range' ? 'Start edit date' : 'Edit date'}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                      />
                      {dateMode === 'range' && (
                        <input
                          id="page-index-date-to"
                          type="date"
                          value={dateTo}
                          onChange={(e) => setDateTo(e.target.value)}
                          aria-label="End edit date"
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                        />
                      )}
                    </div>
                  </div>

                  {/* Editor Filter */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="page-index-editor-filter"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                      <span>Editor</span>
                    </label>
                    <div className="relative">
                      <input
                        id="page-index-editor-filter"
                        type="text"
                        list={editorDatalistId}
                        value={editorFilter}
                        onChange={(e) => setEditorFilter(e.target.value)}
                        placeholder="Editor name or UID..."
                        className="w-full px-3 py-1.5 pr-7 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                      />
                      {editorFilter && (
                        <button
                          type="button"
                          onClick={() => setEditorFilter('')}
                          aria-label="Clear editor filter"
                          className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <datalist id={editorDatalistId}>
                        {availableEditors.map((name) => (
                          <option key={name} value={name} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {/* Page ID (:slug) Filter */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="page-index-id-filter"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      <span className="font-mono text-slate-400">:</span>
                      <span>Page ID (:slug)</span>
                    </label>
                    <div className="relative flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] overflow-hidden focus-within:border-blue-700">
                      <span className="pl-2.5 pr-1 text-xs font-mono text-slate-400 select-none">
                        :
                      </span>
                      <input
                        id="page-index-id-filter"
                        type="text"
                        value={pageIdFilter}
                        onChange={(e) => setPageIdFilter(e.target.value)}
                        placeholder="start, markdown-guide..."
                        className="w-full py-1.5 pr-7 text-xs font-mono bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                      />
                      {pageIdFilter && (
                        <button
                          type="button"
                          onClick={() => setPageIdFilter('')}
                          aria-label="Clear page ID filter"
                          className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Active Limit / Filter Summary Bar */}
            {(onlyLastFiveEdits || hasAnyFilter) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  {onlyLastFiveEdits ? (
                    <span>
                      Showing{' '}
                      <strong className="font-semibold text-slate-900 dark:text-slate-100">
                        {lastFivePages.length}
                      </strong>{' '}
                      {lastFivePages.length === 1 ? 'most recent edit' : 'most recent edits'}
                      {sortedAndFiltered.length > lastFivePages.length && (
                        <> (of {sortedAndFiltered.length} matching pages)</>
                      )}
                    </span>
                  ) : (
                    <span>
                      Matching{' '}
                      <strong className="font-semibold text-slate-900 dark:text-slate-100">
                        {sortedAndFiltered.length}
                      </strong>{' '}
                      of {pages.length} {pages.length === 1 ? 'page' : 'pages'} across{' '}
                      {monthBuckets.length} {monthBuckets.length === 1 ? 'mês' : 'meses'}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onlyLastFiveEdits && sortedAndFiltered.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setOnlyLastFiveEdits(false)}
                      className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                    >
                      Show all ({sortedAndFiltered.length})
                    </button>
                  )}
                  {hasAnyFilter && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer"
                    >
                      Clear all filters
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* OS File Browser Window */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0f1623] shadow-xs">
            {/* OS Title Bar */}
            <div className="px-4 py-2.5 bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
                  {mode === 'recent' ? (
                    <Clock className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <FolderOpen className="w-4 h-4 text-amber-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xs sm:text-sm font-semibold text-white truncate">
                      {mode === 'recent' ? 'Recent Changes' : 'Page Index'}
                      {activeMonthBucket ? ` — ${activeMonthBucket.label}` : ''}
                    </h2>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-950/90 border border-blue-700/80 text-blue-200 whitespace-nowrap">
                      {OS_CLASSIFICATION}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    Organizado em pastas mensais com limite de {limitPerMonth} itens por mês para manter o carregamento leve.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-300 shrink-0 tabular-nums">
                <span>
                  {monthBuckets.length} {monthBuckets.length === 1 ? 'mês' : 'meses'}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span>
                  {sortedAndFiltered.length}{' '}
                  {sortedAndFiltered.length === 1 ? 'página' : 'páginas'}
                </span>
              </div>
            </div>

            {/* OS Navigation, Address & View Toolbar */}
            <div className="px-3 py-2 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleGoBack}
                  disabled={!canGoBack}
                  title="Voltar"
                  aria-label="Voltar para pasta anterior"
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleGoForward}
                  disabled={!canGoForward}
                  title="Avançar"
                  aria-label="Avançar para próxima pasta"
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => pushMonth(null)}
                  disabled={!canGoUp}
                  title="Um nível acima (Backspace)"
                  aria-label="Voltar para lista de meses"
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => pushMonth(null)}
                  disabled={!canGoUp}
                  title={`Ir para raiz (${rootPath})`}
                  aria-label={`Ir para raiz (${rootPath})`}
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Breadcrumb / Editable Address Bar */}
              <div className="flex-1 min-w-[200px]">
                {editingPath ? (
                  <form onSubmit={handlePathFormSubmit} className="flex items-center gap-1">
                    <input
                      type="text"
                      autoFocus
                      value={pathInput}
                      onChange={(e) => setPathInput(e.target.value)}
                      onBlur={() => setEditingPath(false)}
                      placeholder={`${rootPath}/2026-12`}
                      aria-label="Endereço da pasta mensal"
                      className="w-full px-2.5 py-1 text-xs font-mono rounded-md border border-blue-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                  </form>
                ) : (
                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs overflow-x-auto">
                    <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0 mr-1" />
                    <div className="flex items-center gap-0.5 flex-1 min-w-0 overflow-x-auto">
                      <button
                        type="button"
                        onClick={() => pushMonth(null)}
                        className={`px-1.5 py-0.5 rounded font-mono text-[11px] whitespace-nowrap cursor-pointer ${
                          !currentMonthKey
                            ? 'font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {rootLabel}
                      </button>
                      {currentMonthKey && (
                        <>
                          <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="px-1.5 py-0.5 rounded font-mono text-[11px] whitespace-nowrap font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800">
                            {currentMonthKey}
                          </span>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPathInput(currentPath);
                        setEditingPath(true);
                      }}
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                      title="Editar caminho manualmente"
                    >
                      Editar caminho
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyPath()}
                      className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
                      title="Copiar caminho"
                      aria-label="Copiar caminho atual"
                    >
                      {copiedPath ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* View Mode Toggle */}
              <div className="flex items-center p-0.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('details')}
                  title="Visualização em Detalhes"
                  aria-label="Visualização em Detalhes"
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                    viewMode === 'details'
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Detalhes</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('icons')}
                  title="Visualização em Ícones"
                  aria-label="Visualização em Ícones"
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                    viewMode === 'icons'
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Ícones</span>
                </button>
              </div>
            </div>

            {/* Contextual Action Bar + Monthly Limit Control */}
            <div className="px-3 py-1.5 bg-white dark:bg-[#0f1623] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {pathError ? (
                  <span className="text-[11px] text-red-700 dark:text-red-400 font-medium">
                    {pathError}
                  </span>
                ) : selectedMonthFolder ? (
                  <>
                    <button
                      type="button"
                      onClick={() => pushMonth(selectedMonthFolder.key)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <FolderOpen className="w-3 h-3" />
                      <span>Abrir mês</span>
                    </button>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                      {selectedMonthFolder.label} ({selectedMonthFolder.pages.length}) · Pasta (Mês)
                    </span>
                  </>
                ) : selectedPageRecord ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectPage(selectedPageRecord.slug)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <FileText className="w-3 h-3" />
                      <span>Abrir página</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSelectPage(selectedPageRecord.slug, { tab: 'history' })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <History className="w-3 h-3" />
                      <span>Histórico</span>
                    </button>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                      :{selectedPageRecord.slug} · Página (Artigo)
                    </span>
                  </>
                ) : (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Clique para selecionar · Duplo clique para abrir pasta mensal ou página
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <label
                  htmlFor={`month-limit-${mode}`}
                  className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap"
                >
                  Limite por mês:
                </label>
                <select
                  id={`month-limit-${mode}`}
                  value={limitPerMonth}
                  onChange={(e) => handleChangeLimitPerMonth(Number(e.target.value))}
                  aria-label="Quantidade máxima de páginas exibidas por mês"
                  className="px-2 py-1 text-[11px] font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-700"
                >
                  {MONTH_LIMIT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt} / mês
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Split OS Explorer Body */}
            <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
              {/* Left Collapsible Month Folder Tree */}
              <aside
                aria-label="Pastas por mês"
                className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] overflow-y-auto p-2 max-h-64 lg:max-h-[640px]"
              >
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Árvore por Mês
                </div>

                <div role="tree" aria-label="Pastas mensais" className="space-y-0.5">
                  <div
                    role="treeitem"
                    aria-selected={currentMonthKey === null}
                    aria-expanded={treeExpanded}
                    onClick={() => pushMonth(null)}
                    className={`flex items-center gap-1 pl-1.5 pr-2 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                      currentMonthKey === null
                        ? 'bg-blue-600 text-white font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <button
                      type="button"
                      aria-label={treeExpanded ? 'Recolher meses' : 'Expandir meses'}
                      onClick={(e) => {
                        e.stopPropagation();
                        setTreeExpanded((prev) => !prev);
                      }}
                      className={`w-4 h-4 flex items-center justify-center shrink-0 rounded ${
                        currentMonthKey === null
                          ? 'text-white/90 hover:bg-white/15'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      {treeExpanded ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                    </button>
                    {mode === 'recent' ? (
                      <Clock
                        className={`w-3.5 h-3.5 shrink-0 ${
                          currentMonthKey === null
                            ? 'text-white'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      />
                    ) : (
                      <FolderTree
                        className={`w-3.5 h-3.5 shrink-0 ${
                          currentMonthKey === null
                            ? 'text-white'
                            : 'text-amber-500 dark:text-amber-400'
                        }`}
                      />
                    )}
                    <span className="truncate flex-1 font-mono text-[11px]">{rootLabel}</span>
                    <span
                      className={`text-[10px] font-mono tabular-nums px-1 rounded ${
                        currentMonthKey === null
                          ? 'text-white/90 bg-white/15'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {sortedAndFiltered.length}
                    </span>
                  </div>

                  {treeExpanded && (
                    <div role="group" className="space-y-0.5">
                      {monthBuckets.length === 0 ? (
                        <div className="pl-6 pr-2 py-3 text-[11px] text-slate-500 dark:text-slate-400">
                          Nenhum mês encontrado.
                        </div>
                      ) : (
                        monthBuckets.map((bucket) => {
                          const isActive = currentMonthKey === bucket.key;
                          return (
                            <div
                              key={bucket.key}
                              role="treeitem"
                              aria-selected={isActive}
                              onClick={() => pushMonth(bucket.key)}
                              title={`${bucket.label} (${bucket.pages.length})`}
                              className={`flex items-center gap-1.5 pl-6 pr-2 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                                isActive
                                  ? 'bg-blue-600 text-white font-medium'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                              }`}
                            >
                              {isActive ? (
                                <FolderOpen className="w-3.5 h-3.5 shrink-0 text-white" />
                              ) : (
                                <Folder className="w-3.5 h-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
                              )}
                              <span className="truncate flex-1">{bucket.label}</span>
                              <span
                                className={`text-[10px] font-mono tabular-nums px-1 rounded ${
                                  isActive
                                    ? 'text-white/90 bg-white/15'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {bucket.pages.length}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </aside>

              {/* Right Content Pane */}
              <div
                tabIndex={0}
                onKeyDown={handleCanvasKeyDown}
                className="lg:col-span-8 xl:col-span-9 overflow-y-auto focus:outline-none bg-white dark:bg-[#0f1623] max-h-[640px]"
              >
                {sortedAndFiltered.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      No pages found for the selected filters.
                    </p>
                    {hasAnyFilter && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Clear filters</span>
                      </button>
                    )}
                  </div>
                ) : isShowingLastFive ? (
                  viewMode === 'details' ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        {renderTableHeader()}
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                          {renderPageRows(lastFivePages)}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-4">{renderPageIcons(lastFivePages)}</div>
                  )
                ) : isShowingSingleMonth && activeMonthBucket ? (
                  (() => {
                    const visibleLimit = getVisibleLimitForMonth(activeMonthBucket.key);
                    const slice = activeMonthBucket.pages.slice(0, visibleLimit);
                    if (slice.length === 0) {
                      return (
                        <div className="py-12 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
                          Nenhuma página encontrada em {activeMonthBucket.label} para os filtros atuais.
                        </div>
                      );
                    }
                    return (
                      <div>
                        {viewMode === 'details' ? (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                              {renderTableHeader()}
                              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                                {renderPageRows(slice)}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div className="p-4">{renderPageIcons(slice)}</div>
                        )}
                        {renderMonthLimitFooter(activeMonthBucket, slice.length)}
                      </div>
                    );
                  })()
                ) : isShowingFilteredGroups ? (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {monthBuckets.map((bucket) => {
                      const visibleLimit = getVisibleLimitForMonth(bucket.key);
                      const slice = bucket.pages.slice(0, visibleLimit);
                      return (
                        <section key={bucket.key}>
                          <div className="px-4 py-2 bg-slate-50/80 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => pushMonth(bucket.key)}
                              className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                            >
                              <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              <span>{bucket.label}</span>
                            </button>
                            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {slice.length}/{bucket.pages.length}
                            </span>
                          </div>
                          {viewMode === 'details' ? (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse">
                                {renderTableHeader()}
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                                  {renderPageRows(slice)}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <div className="p-4">{renderPageIcons(slice)}</div>
                          )}
                          {renderMonthLimitFooter(bucket, slice.length)}
                        </section>
                      );
                    })}
                  </div>
                ) : isShowingMonthFolders && viewMode === 'details' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        <tr>
                          <th className="py-2 px-4">Pasta do Mês</th>
                          <th className="py-2 px-3">Caminho</th>
                          <th className="py-2 px-3 text-right">Páginas</th>
                          <th className="py-2 px-4 text-right">Última atualização</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                        {monthBuckets.map((bucket) => {
                          const rowId = `month:${bucket.key}`;
                          const isSelected = selectedItemId === rowId;
                          const latestPage = bucket.pages[0]?.updatedAt
                            ? bucket.pages.reduce((best, p) =>
                                (p.updatedAt?.toMillis() ?? 0) > (best.updatedAt?.toMillis() ?? 0)
                                  ? p
                                  : best
                              )
                            : null;
                          return (
                            <tr
                              key={bucket.key}
                              onClick={() => setSelectedItemId(rowId)}
                              onDoubleClick={() => pushMonth(bucket.key)}
                              className={`transition-colors cursor-pointer select-none ${
                                isSelected
                                  ? 'bg-blue-50 dark:bg-blue-950/40'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                              }`}
                            >
                              <td className="py-2.5 px-4">
                                <div className="flex items-center gap-2">
                                  <Folder className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      pushMonth(bucket.key);
                                    }}
                                    className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer text-left"
                                  >
                                    {bucket.label}
                                  </button>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {rootPath}/{bucket.key}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {bucket.pages.length}
                                {bucket.pages.length > limitPerMonth && (
                                  <span className="text-[10px] text-slate-400 ml-1">
                                    (lim. {limitPerMonth})
                                  </span>
                                )}
                              </td>
                              <td
                                className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap"
                                title={
                                  latestPage?.updatedAt
                                    ? formatAbsoluteTime(latestPage.updatedAt)
                                    : undefined
                                }
                              >
                                {latestPage?.updatedAt
                                  ? formatRelativeTime(latestPage.updatedAt)
                                  : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                    {monthBuckets.map((bucket) => {
                      const itemId = `month:${bucket.key}`;
                      const isSelected = selectedItemId === itemId;
                      return (
                        <button
                          key={bucket.key}
                          type="button"
                          onClick={() => setSelectedItemId(itemId)}
                          onDoubleClick={() => pushMonth(bucket.key)}
                          className={`p-3 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                              : 'border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                          }`}
                        >
                          <Folder className="w-9 h-9 text-amber-500 dark:text-amber-400" />
                          <span className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                            {bucket.label}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {bucket.pages.length}{' '}
                            {bucket.pages.length === 1 ? 'página' : 'páginas'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* OS Status Bar */}
            <div className="px-3 py-1.5 bg-slate-50 dark:bg-[#0b0f17] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <span className="tabular-nums">
                  {visibleSelectableIds.length}{' '}
                  {visibleSelectableIds.length === 1 ? 'item' : 'itens'}
                </span>
                <span className="truncate">{statusSelectedLabel}</span>
                <span className="tabular-nums text-slate-400">lim: {limitPerMonth}/mês</span>
              </div>
              <span className="truncate">{currentPath}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
