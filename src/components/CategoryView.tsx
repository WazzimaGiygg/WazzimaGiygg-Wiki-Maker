import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderTree,
  Home,
  LayoutGrid,
  List,
  Lock,
  Search,
  X,
} from 'lucide-react';
import type { WikiPage } from '../types/wiki';
import {
  buildWikiCategoryDirectory,
  formatCategoryDisplayName,
  getCategoryDescriptionPageSlug,
} from '../lib/categoryUtils';
import { normalizeExplorerPath } from '../lib/databaseFileSystem';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import { ArticleViewer } from './ArticleViewer';

interface CategoryViewProps {
  siteTitle?: string;
  selectedCategorySlug: string | null;
  pages: WikiPage[];
  existingSlugs: Set<string>;
  isSignedIn: boolean;
  isBlocked?: boolean;
  enableInfoboxes?: boolean;
  enableReferences?: boolean;
  enableTemplates?: boolean;
  referencesTitle?: string;
  externalLinkPrefix?: string;
  encodeExternalLinkTarget?: boolean;
  onSelectCategory: (slug: string | null) => void;
  onSelectPage: (slug: string) => void;
  onCreateCategoryDescription: (descPageSlug: string, categoryDisplayName: string) => void;
  onNewPage: () => void;
}

type DirectoryFilter = 'all' | 'with-pages' | 'builtin';
type DirectorySort = 'alpha' | 'count';
type ExplorerViewMode = 'details' | 'icons';

const OS_CLASSIFICATION = 'Navegador de Arquivos (OS)' as const;
const ROOT_PATH = '/categories';

function getCategoryPath(slug: string | null): string {
  return slug ? `${ROOT_PATH}/${slug}` : ROOT_PATH;
}

export const CategoryView: React.FC<CategoryViewProps> = ({
  siteTitle,
  selectedCategorySlug,
  pages,
  existingSlugs,
  isSignedIn,
  isBlocked = false,
  enableInfoboxes = true,
  enableReferences = true,
  enableTemplates = true,
  referencesTitle = 'References',
  externalLinkPrefix,
  encodeExternalLinkTarget = false,
  onSelectCategory,
  onSelectPage,
  onCreateCategoryDescription,
  onNewPage,
}) => {
  const [directorySearch, setDirectorySearch] = React.useState('');
  const [directoryFilter, setDirectoryFilter] = React.useState<DirectoryFilter>('all');
  const [directorySort, setDirectorySort] = React.useState<DirectorySort>('alpha');
  const [pageSearch, setPageSearch] = React.useState('');
  const [viewMode, setViewMode] = React.useState<ExplorerViewMode>('details');

  const [treeExpanded, setTreeExpanded] = React.useState(true);
  const [editingPath, setEditingPath] = React.useState(false);
  const [pathInput, setPathInput] = React.useState(() => getCategoryPath(selectedCategorySlug));
  const [pathError, setPathError] = React.useState<string | null>(null);
  const [copiedPath, setCopiedPath] = React.useState(false);
  const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);

  const [navState, setNavState] = React.useState<{
    stack: Array<string | null>;
    index: number;
  }>(() => ({
    stack: [selectedCategorySlug],
    index: 0,
  }));

  const isInternalHistoryMoveRef = React.useRef(false);

  // Sync history when route prop changes externally
  React.useEffect(() => {
    setPageSearch('');
    setSelectedItemId(null);
    setPathError(null);
    if (isInternalHistoryMoveRef.current) {
      isInternalHistoryMoveRef.current = false;
      return;
    }
    setNavState((prev) => {
      if (prev.stack[prev.index] === selectedCategorySlug) return prev;
      const sliced = prev.stack.slice(0, prev.index + 1);
      return {
        stack: [...sliced, selectedCategorySlug],
        index: sliced.length,
      };
    });
  }, [selectedCategorySlug]);

  const directory = React.useMemo(
    () =>
      buildWikiCategoryDirectory(pages, {
        enableTemplates,
        ensureCategorySlugs: selectedCategorySlug ? [selectedCategorySlug] : undefined,
      }),
    [pages, enableTemplates, selectedCategorySlug]
  );

  const selectedCategory = React.useMemo(() => {
    if (!selectedCategorySlug) return null;
    return directory.find((c) => c.slug === selectedCategorySlug) ?? null;
  }, [directory, selectedCategorySlug]);

  const categoryPages = selectedCategory?.pages ?? [];
  const subcategories = selectedCategory?.subcategories ?? [];
  const displayName = selectedCategorySlug
    ? selectedCategory?.name ?? formatCategoryDisplayName(selectedCategorySlug)
    : 'Categories';
  const descriptionSlug = selectedCategorySlug
    ? getCategoryDescriptionPageSlug(selectedCategorySlug)
    : null;
  const descriptionPage = selectedCategory?.descriptionPage ?? null;
  const currentPath = getCategoryPath(selectedCategorySlug);

  const filteredDirectory = React.useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    const filtered = directory.filter((cat) => {
      if (directoryFilter === 'with-pages' && cat.totalCount === 0) return false;
      if (directoryFilter === 'builtin' && !cat.isBuiltinPrimary) return false;
      if (q) {
        return cat.name.toLowerCase().includes(q) || cat.slug.toLowerCase().includes(q);
      }
      return true;
    });

    if (directorySort === 'count') {
      return [...filtered].sort((a, b) => {
        if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
        return a.name.localeCompare(b.name, 'en-US', { sensitivity: 'base' });
      });
    }
    return filtered;
  }, [directory, directorySearch, directoryFilter, directorySort]);

  const filteredSubcategories = React.useMemo(() => {
    const q = pageSearch.trim().toLowerCase();
    if (!q) return subcategories;
    return subcategories.filter(
      (sub) => sub.name.toLowerCase().includes(q) || sub.slug.toLowerCase().includes(q)
    );
  }, [subcategories, pageSearch]);

  const filteredCategoryPages = React.useMemo(() => {
    const q = pageSearch.trim().toLowerCase();
    if (!q) return categoryPages;
    return categoryPages.filter(
      (item) =>
        item.page.title.toLowerCase().includes(q) ||
        item.page.slug.toLowerCase().includes(q) ||
        item.sortKey.toLowerCase().includes(q)
    );
  }, [categoryPages, pageSearch]);

  const canGoBack = navState.index > 0;
  const canGoForward = navState.index < navState.stack.length - 1;
  const canGoUp = selectedCategorySlug !== null;

  const navigateCategory = (slug: string | null) => {
    setPathError(null);
    setEditingPath(false);
    setSelectedItemId(null);
    onSelectCategory(slug);
  };

  const handleGoBack = () => {
    if (!canGoBack) return;
    const nextIndex = Math.max(0, navState.index - 1);
    const targetSlug = navState.stack[nextIndex] ?? null;
    isInternalHistoryMoveRef.current = true;
    setNavState((prev) => ({ ...prev, index: nextIndex }));
    setSelectedItemId(null);
    onSelectCategory(targetSlug);
  };

  const handleGoForward = () => {
    if (!canGoForward) return;
    const nextIndex = Math.min(navState.stack.length - 1, navState.index + 1);
    const targetSlug = navState.stack[nextIndex] ?? null;
    isInternalHistoryMoveRef.current = true;
    setNavState((prev) => ({ ...prev, index: nextIndex }));
    setSelectedItemId(null);
    onSelectCategory(targetSlug);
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
      trimmed.startsWith(ROOT_PATH)
        ? trimmed
        : trimmed === '/'
        ? ROOT_PATH
        : `${ROOT_PATH}/${trimmed.replace(/^\/+/, '')}`
    );
    if (normalized === ROOT_PATH) {
      navigateCategory(null);
      return;
    }
    if (normalized.startsWith(`${ROOT_PATH}/`)) {
      const slug = normalized.slice(`${ROOT_PATH}/`.length).trim();
      if (slug && !slug.includes('/')) {
        navigateCategory(slug);
        return;
      }
    }
    setPathError(`Caminho inválido: ${normalized}`);
  };

  const visibleItemIds = React.useMemo(() => {
    if (!selectedCategorySlug) {
      return filteredDirectory.map((cat) => `cat:${cat.slug}`);
    }
    return [
      ...filteredSubcategories.map((sub) => `sub:${sub.slug}`),
      ...filteredCategoryPages.map((item) => `page:${item.page.slug}`),
    ];
  }, [selectedCategorySlug, filteredDirectory, filteredSubcategories, filteredCategoryPages]);

  const selectedFolder = React.useMemo(() => {
    if (!selectedItemId?.startsWith('cat:')) return null;
    const slug = selectedItemId.slice(4);
    return directory.find((c) => c.slug === slug) ?? null;
  }, [selectedItemId, directory]);

  const selectedSub = React.useMemo(() => {
    if (!selectedItemId?.startsWith('sub:')) return null;
    const slug = selectedItemId.slice(4);
    return subcategories.find((s) => s.slug === slug) ?? null;
  }, [selectedItemId, subcategories]);

  const selectedPageItem = React.useMemo(() => {
    if (!selectedItemId?.startsWith('page:')) return null;
    const slug = selectedItemId.slice(5);
    return categoryPages.find((item) => item.page.slug === slug) ?? null;
  }, [selectedItemId, categoryPages]);

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (editingPath || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'Backspace' && canGoUp) {
      e.preventDefault();
      navigateCategory(null);
      return;
    }

    if (e.key === 'Enter') {
      if (tag === 'BUTTON' || tag === 'A') return;
      if (selectedFolder) {
        e.preventDefault();
        navigateCategory(selectedFolder.slug);
        return;
      }
      if (selectedSub) {
        e.preventDefault();
        navigateCategory(selectedSub.slug);
        return;
      }
      if (selectedPageItem) {
        e.preventDefault();
        onSelectPage(selectedPageItem.page.slug);
        return;
      }
    }

    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && visibleItemIds.length > 0) {
      e.preventDefault();
      const idx = selectedItemId ? visibleItemIds.indexOf(selectedItemId) : -1;
      const nextIdx =
        e.key === 'ArrowDown'
          ? Math.min(visibleItemIds.length - 1, idx + 1)
          : Math.max(0, idx <= 0 ? 0 : idx - 1);
      setSelectedItemId(visibleItemIds[nextIdx]);
    }
  };

  const statusSelectedLabel = selectedFolder
    ? `${selectedFolder.name} · Pasta (${
        selectedFolder.isBuiltinPrimary ? 'Primary folder' : 'Article tag'
      })`
    : selectedSub
    ? `${selectedSub.name} · Pasta (Subcategoria)`
    : selectedPageItem
    ? `${selectedPageItem.page.title} · Página (Artigo)`
    : selectedCategorySlug
    ? `Category:${displayName} · Pasta`
    : 'categories · Diretório raiz';

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0f1623] shadow-xs">
      {/* OS Title Bar */}
      <div className="px-4 py-2.5 bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-400/35 flex items-center justify-center shrink-0">
            <FolderTree className="w-4 h-4 text-amber-300" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xs sm:text-sm font-semibold text-white truncate">
                {selectedCategorySlug ? `Category:${displayName}` : 'Categories'}
              </h1>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-950/90 border border-blue-700/80 text-blue-200 whitespace-nowrap">
                {OS_CLASSIFICATION}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {selectedCategorySlug
                ? `${categoryPages.length} ${categoryPages.length === 1 ? 'page' : 'pages'}${
                    subcategories.length > 0
                      ? ` · ${subcategories.length} ${
                          subcategories.length === 1 ? 'subcategory' : 'subcategories'
                        }`
                      : ''
                  }`
                : `Browse every Wikipedia-style category and folder index across ${
                    siteTitle || 'this wiki'
                  }.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedCategorySlug ? (
            <>
              <button
                type="button"
                onClick={() => navigateCategory(null)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All Categories</span>
              </button>

              {descriptionPage ? (
                <button
                  type="button"
                  onClick={() => onSelectPage(descriptionPage.slug)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 bg-slate-800 text-blue-200 hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Open description page</span>
                </button>
              ) : (
                isSignedIn &&
                !isBlocked &&
                descriptionSlug && (
                  <button
                    type="button"
                    onClick={() => onCreateCategoryDescription(descriptionSlug, displayName)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Add category description</span>
                  </button>
                )
              )}
            </>
          ) : (
            isSignedIn &&
            !isBlocked && (
              <button
                type="button"
                onClick={onNewPage}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderTree className="w-3.5 h-3.5" />
                <span>New Page</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* OS Navigation, Address & Filter Toolbar */}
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
            onClick={() => navigateCategory(null)}
            disabled={!canGoUp}
            title="Um nível acima (Backspace)"
            aria-label="Voltar para raiz de categorias"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigateCategory(null)}
            disabled={!canGoUp}
            title="Ir para raiz (/categories)"
            aria-label="Ir para pasta raiz de categorias"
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
                placeholder="/categories/..."
                aria-label="Endereço da pasta"
                className="w-full px-2.5 py-1 text-xs font-mono rounded-md border border-blue-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            </form>
          ) : (
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs overflow-x-auto">
              <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0 mr-1" />
              <div className="flex items-center gap-0.5 flex-1 min-w-0 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => navigateCategory(null)}
                  className={`px-1.5 py-0.5 rounded font-mono text-[11px] whitespace-nowrap cursor-pointer ${
                    !selectedCategorySlug
                      ? 'font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  categories
                </button>
                {selectedCategorySlug && (
                  <>
                    <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="px-1.5 py-0.5 rounded font-mono text-[11px] whitespace-nowrap font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800">
                      {selectedCategorySlug}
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

        {/* Search Input */}
        <div className="relative w-full sm:w-52">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={selectedCategorySlug ? pageSearch : directorySearch}
            onChange={(e) =>
              selectedCategorySlug
                ? setPageSearch(e.target.value)
                : setDirectorySearch(e.target.value)
            }
            placeholder={
              selectedCategorySlug
                ? 'Filter pages in category...'
                : 'Search categories by name...'
            }
            aria-label={
              selectedCategorySlug ? 'Filter pages in this category' : 'Search categories'
            }
            className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
          />
        </div>

        {/* View Toggle */}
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

      {/* Contextual Action Bar */}
      <div className="px-3 py-1.5 bg-white dark:bg-[#0f1623] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {pathError ? (
            <span className="text-[11px] text-red-700 dark:text-red-400 font-medium">
              {pathError}
            </span>
          ) : selectedFolder ? (
            <>
              <button
                type="button"
                onClick={() => navigateCategory(selectedFolder.slug)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
              >
                <FolderOpen className="w-3 h-3" />
                <span>Abrir</span>
              </button>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                Category:{selectedFolder.name} ·{' '}
                {selectedFolder.isBuiltinPrimary ? 'Primary folder' : 'Article tag'}
              </span>
            </>
          ) : selectedSub ? (
            <>
              <button
                type="button"
                onClick={() => navigateCategory(selectedSub.slug)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
              >
                <FolderOpen className="w-3 h-3" />
                <span>Abrir subcategoria</span>
              </button>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                {selectedSub.name} · Pasta (Subcategoria)
              </span>
            </>
          ) : selectedPageItem ? (
            <>
              <button
                type="button"
                onClick={() => onSelectPage(selectedPageItem.page.slug)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
              >
                <FileText className="w-3 h-3" />
                <span>Abrir página</span>
              </button>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                :{selectedPageItem.page.slug} · Página (Artigo)
              </span>
            </>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Clique para selecionar · Duplo clique para abrir pasta ou artigo · Use{' '}
              <code className="font-mono">[[Category:Name]]</code> em qualquer artigo.
            </span>
          )}
        </div>

        {/* Preserved Directory Filters & Sort */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <select
            value={directoryFilter}
            onChange={(e) => setDirectoryFilter(e.target.value as DirectoryFilter)}
            aria-label="Filter categories"
            className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-700"
          >
            <option value="all">All categories ({directory.length})</option>
            <option value="with-pages">
              Non-empty ({directory.filter((c) => c.totalCount > 0).length})
            </option>
            <option value="builtin">
              Primary folders ({directory.filter((c) => c.isBuiltinPrimary).length})
            </option>
          </select>

          <select
            value={directorySort}
            onChange={(e) => setDirectorySort(e.target.value as DirectorySort)}
            aria-label="Sort categories"
            className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-700"
          >
            <option value="alpha">Sort: A–Z</option>
            <option value="count">Sort: Most pages</option>
          </select>
        </div>
      </div>

      {/* Split OS Explorer Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[500px]">
        {/* Left Category Tree */}
        <aside
          aria-label="Category directory tree"
          className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] overflow-y-auto p-2 max-h-64 lg:max-h-[680px]"
        >
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Árvore de Categorias
          </div>
          <div role="tree" aria-label="All categories" className="space-y-0.5">
            <div
              role="treeitem"
              aria-selected={!selectedCategorySlug}
              aria-expanded={treeExpanded}
              onClick={() => navigateCategory(null)}
              className={`flex items-center gap-1 pl-1.5 pr-2 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                !selectedCategorySlug
                  ? 'bg-blue-600 text-white font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
              }`}
            >
              <button
                type="button"
                aria-label={treeExpanded ? 'Collapse categories' : 'Expand categories'}
                onClick={(e) => {
                  e.stopPropagation();
                  setTreeExpanded((prev) => !prev);
                }}
                className={`w-4 h-4 flex items-center justify-center shrink-0 rounded ${
                  !selectedCategorySlug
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
              <FolderTree
                className={`w-3.5 h-3.5 shrink-0 ${
                  !selectedCategorySlug ? 'text-white' : 'text-amber-500 dark:text-amber-400'
                }`}
              />
              <span className="truncate flex-1 font-mono text-[11px]">categories</span>
              <span
                className={`text-[10px] font-mono tabular-nums px-1 rounded ${
                  !selectedCategorySlug
                    ? 'text-white/90 bg-white/15'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {filteredDirectory.length}
              </span>
            </div>

            {treeExpanded && (
              <div role="group" className="space-y-0.5">
                {filteredDirectory.map((cat) => {
                  const isActive = selectedCategorySlug === cat.slug;
                  return (
                    <div
                      key={cat.slug}
                      role="treeitem"
                      aria-selected={isActive}
                      onClick={() => navigateCategory(cat.slug)}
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
                      <span className="truncate flex-1">{cat.name}</span>
                      <span
                        className={`text-[10px] font-mono tabular-nums px-1 rounded ${
                          isActive
                            ? 'text-white/90 bg-white/15'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {cat.pages.length}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Content Pane */}
        <div
          tabIndex={0}
          onKeyDown={handleCanvasKeyDown}
          className="lg:col-span-8 xl:col-span-9 overflow-y-auto focus:outline-none bg-white dark:bg-[#0f1623]"
        >
          {!selectedCategorySlug ? (
            /* All Categories Directory View (#/categories) */
            filteredDirectory.length === 0 ? (
              <div className="py-12 px-4 text-center text-sm text-slate-600 dark:text-slate-400">
                No categories match your current filter.
              </div>
            ) : viewMode === 'details' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4 text-right">Pages</th>
                      <th className="py-2.5 px-4 text-right">Subcategories</th>
                      <th className="py-2.5 px-4 text-right">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {filteredDirectory.map((cat) => {
                      const rowId = `cat:${cat.slug}`;
                      const isSelected = selectedItemId === rowId;
                      return (
                        <tr
                          key={cat.slug}
                          onClick={() => setSelectedItemId(rowId)}
                          onDoubleClick={() => navigateCategory(cat.slug)}
                          className={`transition-colors cursor-pointer select-none ${
                            isSelected
                              ? 'bg-blue-50 dark:bg-blue-950/40'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                          }`}
                        >
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2 font-medium text-blue-700 dark:text-blue-400">
                              <Folder className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigateCategory(cat.slug);
                                }}
                                className="hover:underline cursor-pointer text-left"
                              >
                                {cat.name}
                              </button>
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pl-6">
                              Category:{cat.name}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                            {cat.isBuiltinPrimary ? 'Primary folder' : 'Article tag'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                            {cat.pages.length}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {cat.subcategories.length}
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {cat.descriptionPage ? (
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                Updated {formatRelativeTime(cat.descriptionPage.updatedAt)}
                              </span>
                            ) : (
                              <span>Auto-indexed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                {filteredDirectory.map((cat) => {
                  const itemId = `cat:${cat.slug}`;
                  const isSelected = selectedItemId === itemId;
                  return (
                    <button
                      key={cat.slug}
                      type="button"
                      onClick={() => setSelectedItemId(itemId)}
                      onDoubleClick={() => navigateCategory(cat.slug)}
                      className={`p-3 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                          : 'border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                      }`}
                    >
                      <Folder className="w-9 h-9 text-amber-500 dark:text-amber-400" />
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 break-words">
                        {cat.name}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {cat.pages.length} {cat.pages.length === 1 ? 'page' : 'pages'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            /* Single Category Page View (#/category/<slug>) */
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {/* Category Description (editable wiki page category-<slug>) */}
              <div className="p-4 sm:p-5 bg-slate-50/40 dark:bg-[#0b0f17]/40">
                {descriptionPage ? (
                  <ArticleViewer
                    content={descriptionPage.content}
                    existingSlugs={existingSlugs}
                    wikiPages={pages}
                    currentSlug={descriptionPage.slug}
                    currentTitle={descriptionPage.title}
                    onNavigateSlug={onSelectPage}
                    onSelectCategory={(slug) => navigateCategory(slug)}
                    showToc={false}
                    enableReferences={enableReferences}
                    referencesTitle={referencesTitle}
                    enableInfoboxes={enableInfoboxes}
                    enableTemplates={enableTemplates}
                    showReferencesFooter={false}
                    externalLinkPrefix={externalLinkPrefix}
                    encodeExternalLinkTarget={encodeExternalLinkTarget}
                  />
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Pages below are listed in <strong>Category:{displayName}</strong> via their page
                    tags, primary folder,{' '}
                    <code className="font-mono">[[Category:{displayName}]]</code> tags, or category
                    links inside articles.
                  </p>
                )}
              </div>

              {/* Subcategories & Pages displayed as OS file items */}
              {filteredSubcategories.length === 0 && filteredCategoryPages.length === 0 ? (
                <div className="py-12 px-5 text-center space-y-2.5">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {pageSearch.trim()
                      ? `No pages match "${pageSearch.trim()}" inside Category:${displayName}.`
                      : `No pages belong to Category:${displayName} yet.`}
                  </p>
                  {pageSearch.trim() ? (
                    <button
                      type="button"
                      onClick={() => setPageSearch('')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Clear filter</span>
                    </button>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Tag any page with <code className="font-mono">#{selectedCategorySlug}</code>,
                      add <code className="font-mono">[[Category:{displayName}]]</code>, or insert{' '}
                      <code className="font-mono">[[:Category:{displayName}]]</code> inside an
                      article to cite it here automatically.
                    </p>
                  )}
                </div>
              ) : viewMode === 'details' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <tr>
                        <th className="py-2 px-4">Item</th>
                        <th className="py-2 px-3">Type / Folder</th>
                        <th className="py-2 px-3">Last Editor</th>
                        <th className="py-2 px-4 text-right">Updated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                      {filteredSubcategories.map((sub) => {
                        const rowId = `sub:${sub.slug}`;
                        const isSelected = selectedItemId === rowId;
                        return (
                          <tr
                            key={rowId}
                            onClick={() => setSelectedItemId(rowId)}
                            onDoubleClick={() => navigateCategory(sub.slug)}
                            className={`transition-colors cursor-pointer select-none ${
                              isSelected
                                ? 'bg-blue-50 dark:bg-blue-950/40'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                            }`}
                          >
                            <td className="py-2 px-4">
                              <div className="flex items-center gap-2">
                                <FolderOpen className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigateCategory(sub.slug);
                                  }}
                                  className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer text-left"
                                >
                                  {sub.name}
                                </button>
                              </div>
                            </td>
                            <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                              Subcategoria
                            </td>
                            <td className="py-2 px-3 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {sub.pageCount} {sub.pageCount === 1 ? 'page' : 'pages'}
                            </td>
                            <td className="py-2 px-4 text-right text-slate-400">—</td>
                          </tr>
                        );
                      })}

                      {filteredCategoryPages.map(({ page, sortKey }) => {
                        const rowId = `page:${page.slug}`;
                        const isSelected = selectedItemId === rowId;
                        return (
                          <tr
                            key={page.slug}
                            onClick={() => setSelectedItemId(rowId)}
                            onDoubleClick={() => onSelectPage(page.slug)}
                            className={`transition-colors cursor-pointer select-none ${
                              isSelected
                                ? 'bg-blue-50 dark:bg-blue-950/40'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                            }`}
                          >
                            <td className="py-2 px-4 align-top">
                              <div className="flex items-start gap-2">
                                <FileText className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectPage(page.slug);
                                    }}
                                    title={
                                      sortKey !== page.title
                                        ? `Sorted under "${sortKey}" · :${page.slug}`
                                        : `:${page.slug}`
                                    }
                                    className="text-left font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer break-words"
                                  >
                                    {page.title}
                                  </button>
                                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                                    <span>:{page.slug}</span>
                                    <span>·</span>
                                    <span className="tabular-nums">v{page.version}</span>
                                    {(page.isLocked || page.visibility === 'private') && (
                                      <>
                                        <span>·</span>
                                        <span className="inline-flex items-center gap-1">
                                          <Lock className="w-3 h-3" />
                                          <span>
                                            {page.visibility === 'private' ? 'Private' : 'Locked'}
                                          </span>
                                        </span>
                                      </>
                                    )}
                                    {sortKey !== page.title && (
                                      <>
                                        <span>·</span>
                                        <span>Sorted as {sortKey}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap align-top">
                              {formatCategoryDisplayName(page.category)}
                            </td>
                            <td className="py-2 px-3 text-slate-600 dark:text-slate-300 align-top">
                              {page.lastEditorName || page.authorName}
                            </td>
                            <td
                              className="py-2 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap align-top"
                              title={formatAbsoluteTime(page.updatedAt)}
                            >
                              {formatRelativeTime(page.updatedAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                  {filteredSubcategories.map((sub) => {
                    const itemId = `sub:${sub.slug}`;
                    const isSelected = selectedItemId === itemId;
                    return (
                      <button
                        key={itemId}
                        type="button"
                        onClick={() => setSelectedItemId(itemId)}
                        onDoubleClick={() => navigateCategory(sub.slug)}
                        className={`p-3 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                            : 'border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                        }`}
                      >
                        <FolderOpen className="w-9 h-9 text-amber-500 dark:text-amber-400" />
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 break-words">
                          {sub.name}
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          Subcat. · {sub.pageCount}
                        </span>
                      </button>
                    );
                  })}

                  {filteredCategoryPages.map(({ page }) => {
                    const itemId = `page:${page.slug}`;
                    const isSelected = selectedItemId === itemId;
                    return (
                      <button
                        key={itemId}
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
                          {(page.isLocked || page.visibility === 'private') && (
                            <Lock className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-[#0f1623] rounded-full p-0.5 absolute -bottom-0.5 -right-1" />
                          )}
                        </div>
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 break-words">
                          {page.title}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-full">
                          :{page.slug}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* OS Status Bar */}
      <div className="px-3 py-1.5 bg-slate-50 dark:bg-[#0b0f17] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <span className="tabular-nums">
            {visibleItemIds.length} {visibleItemIds.length === 1 ? 'item' : 'itens'}
          </span>
          <span className="truncate">{statusSelectedLabel}</span>
        </div>
        <span className="truncate">{currentPath}</span>
      </div>
    </div>
  );
};
