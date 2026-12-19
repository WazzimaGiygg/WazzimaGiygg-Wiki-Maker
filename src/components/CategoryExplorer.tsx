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
  ExternalLink,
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
  type WikiCategorySummary,
} from '../lib/categoryUtils';
import { normalizeExplorerPath } from '../lib/databaseFileSystem';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';

type CategorySortMode = 'alpha' | 'count';
type CategoryFilterMode = 'all' | 'non-empty';
type ArticleSortMode = 'alpha' | 'recent';
type ExplorerViewMode = 'details' | 'icons';

const OS_CLASSIFICATION = 'Navegador de Arquivos (OS)' as const;
const ROOT_PATH = '/categories';

function getCategoryPath(slug: string): string {
  return `${ROOT_PATH}/${slug}`;
}

function getSlugFromPath(path: string): string | null {
  if (path === ROOT_PATH) return null;
  if (!path.startsWith(`${ROOT_PATH}/`)) return null;
  const rest = path.slice(`${ROOT_PATH}/`.length).trim();
  if (!rest || rest.includes('/')) return null;
  return rest;
}

export interface CategoryExplorerProps {
  pages: WikiPage[];
  enableTemplates?: boolean;
  initialCategorySlug?: string | null;
  isSignedIn?: boolean;
  isBlocked?: boolean;
  onSelectPage: (slug: string) => void;
  onOpenCategoryPage?: (categorySlug: string) => void;
  onCreateCategoryDescription?: (descPageSlug: string, categoryDisplayName: string) => void;
}

export const CategoryExplorer: React.FC<CategoryExplorerProps> = ({
  pages,
  enableTemplates = true,
  initialCategorySlug = null,
  isSignedIn = false,
  isBlocked = false,
  onSelectPage,
  onOpenCategoryPage,
  onCreateCategoryDescription,
}) => {
  const [categorySearch, setCategorySearch] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<CategoryFilterMode>('all');
  const [categorySort, setCategorySort] = React.useState<CategorySortMode>('alpha');

  const [articleSearch, setArticleSearch] = React.useState('');
  const [articleSort, setArticleSort] = React.useState<ArticleSortMode>('alpha');
  const [viewMode, setViewMode] = React.useState<ExplorerViewMode>('details');

  const [treeExpanded, setTreeExpanded] = React.useState(true);
  const [editingPath, setEditingPath] = React.useState(false);
  const [pathInput, setPathInput] = React.useState(ROOT_PATH);
  const [pathError, setPathError] = React.useState<string | null>(null);
  const [copiedPath, setCopiedPath] = React.useState(false);
  const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);

  const directory = React.useMemo(
    () => buildWikiCategoryDirectory(pages, { enableTemplates }),
    [pages, enableTemplates]
  );

  const initialPath = React.useMemo(
    () => (initialCategorySlug ? getCategoryPath(initialCategorySlug) : ROOT_PATH),
    [initialCategorySlug]
  );

  const [history, setHistory] = React.useState<string[]>(() => [initialPath]);
  const [historyIndex, setHistoryIndex] = React.useState(0);

  const currentPath = history[historyIndex] ?? ROOT_PATH;
  const currentCategorySlug = getSlugFromPath(currentPath);

  const pushPath = React.useCallback(
    (rawPath: string) => {
      const normalized = normalizeExplorerPath(rawPath);
      const validRoot = normalized === ROOT_PATH;
      const candidateSlug = getSlugFromPath(normalized);
      const exists =
        validRoot ||
        (candidateSlug !== null && directory.some((cat) => cat.slug === candidateSlug));

      if (!exists) {
        setPathError(`Caminho não encontrado: ${normalized}`);
        return;
      }

      setPathError(null);
      setEditingPath(false);
      setSelectedItemId(null);
      setArticleSearch('');

      if (normalized === currentPath) return;

      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced, normalized];
      });
      setHistoryIndex((prev) => prev + 1);
    },
    [currentPath, directory, historyIndex]
  );

  // Sync if caller passes an explicit initialCategorySlug
  React.useEffect(() => {
    if (!initialCategorySlug) return;
    const target = getCategoryPath(initialCategorySlug);
    if (directory.some((cat) => cat.slug === initialCategorySlug) && currentPath !== target) {
      pushPath(target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCategorySlug]);

  // If the current category disappears, fall back to root
  React.useEffect(() => {
    if (
      currentCategorySlug &&
      directory.length > 0 &&
      !directory.some((cat) => cat.slug === currentCategorySlug)
    ) {
      setHistory([ROOT_PATH]);
      setHistoryIndex(0);
      setSelectedItemId(null);
    }
  }, [directory, currentCategorySlug]);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;
  const canGoUp = currentPath !== ROOT_PATH;

  const handleGoBack = () => {
    if (!canGoBack) return;
    setPathError(null);
    setEditingPath(false);
    setSelectedItemId(null);
    setHistoryIndex((prev) => Math.max(0, prev - 1));
  };

  const handleGoForward = () => {
    if (!canGoForward) return;
    setPathError(null);
    setEditingPath(false);
    setSelectedItemId(null);
    setHistoryIndex((prev) => Math.min(history.length - 1, prev + 1));
  };

  const handleGoUp = () => {
    if (!canGoUp) return;
    pushPath(ROOT_PATH);
  };

  const activeCategoriesCount = React.useMemo(
    () => directory.filter((cat) => cat.pages.length > 0).length,
    [directory]
  );

  const categorizedArticlesCount = React.useMemo(() => {
    const slugs = new Set<string>();
    for (const cat of directory) {
      for (const item of cat.pages) {
        slugs.add(item.page.slug);
      }
    }
    return slugs.size;
  }, [directory]);

  const filteredCategories = React.useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    const list = directory.filter((cat) => {
      if (categoryFilter === 'non-empty' && cat.pages.length === 0) return false;
      if (!q) return true;
      return cat.name.toLowerCase().includes(q) || cat.slug.toLowerCase().includes(q);
    });

    if (categorySort === 'count') {
      return [...list].sort((a, b) => {
        if (b.pages.length !== a.pages.length) return b.pages.length - a.pages.length;
        return a.name.localeCompare(b.name, 'en-US', { sensitivity: 'base' });
      });
    }
    return list;
  }, [directory, categorySearch, categoryFilter, categorySort]);

  const selectedCategory: WikiCategorySummary | null = React.useMemo(() => {
    if (!currentCategorySlug) return null;
    return directory.find((cat) => cat.slug === currentCategorySlug) ?? null;
  }, [directory, currentCategorySlug]);

  const filteredArticles = React.useMemo(() => {
    if (!selectedCategory) return [];
    const q = articleSearch.trim().toLowerCase();
    const base = q
      ? selectedCategory.pages.filter(
          (item) =>
            item.page.title.toLowerCase().includes(q) ||
            item.page.slug.toLowerCase().includes(q) ||
            item.page.authorName.toLowerCase().includes(q) ||
            item.sortKey.toLowerCase().includes(q)
        )
      : selectedCategory.pages;

    if (articleSort === 'recent') {
      return [...base].sort((a, b) => {
        const ta = a.page.updatedAt?.toMillis() ?? 0;
        const tb = b.page.updatedAt?.toMillis() ?? 0;
        if (tb !== ta) return tb - ta;
        return a.page.title.localeCompare(b.page.title, 'en-US', { sensitivity: 'base' });
      });
    }
    return base;
  }, [selectedCategory, articleSearch, articleSort]);

  const filteredSubcategories = React.useMemo(() => {
    if (!selectedCategory) return [];
    const q = articleSearch.trim().toLowerCase();
    if (!q) return selectedCategory.subcategories;
    return selectedCategory.subcategories.filter(
      (sub) => sub.name.toLowerCase().includes(q) || sub.slug.toLowerCase().includes(q)
    );
  }, [selectedCategory, articleSearch]);

  const handleSelectCategory = (slug: string) => {
    pushPath(getCategoryPath(slug));
  };

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(currentPath);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      setPathError('Não foi possível copiar o caminho para a área de transferência.');
    }
  };

  const handlePathFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pathInput.trim();
    if (!trimmed) {
      setEditingPath(false);
      return;
    }
    const candidate = trimmed.startsWith(ROOT_PATH)
      ? trimmed
      : trimmed === '/'
      ? ROOT_PATH
      : `${ROOT_PATH}/${trimmed.replace(/^\/+/, '')}`;
    pushPath(candidate);
  };

  const selectedFolderRecord = React.useMemo(() => {
    if (!selectedItemId?.startsWith('cat:')) return null;
    const slug = selectedItemId.slice(4);
    return directory.find((cat) => cat.slug === slug) ?? null;
  }, [selectedItemId, directory]);

  const selectedSubcategoryRecord = React.useMemo(() => {
    if (!selectedCategory || !selectedItemId?.startsWith('sub:')) return null;
    const slug = selectedItemId.slice(4);
    return selectedCategory.subcategories.find((sub) => sub.slug === slug) ?? null;
  }, [selectedCategory, selectedItemId]);

  const selectedArticleRecord = React.useMemo(() => {
    if (!selectedCategory || !selectedItemId?.startsWith('page:')) return null;
    const slug = selectedItemId.slice(5);
    return selectedCategory.pages.find((item) => item.page.slug === slug) ?? null;
  }, [selectedCategory, selectedItemId]);

  const visibleItemIds = React.useMemo(() => {
    if (!selectedCategory) {
      return filteredCategories.map((cat) => `cat:${cat.slug}`);
    }
    return [
      ...filteredSubcategories.map((sub) => `sub:${sub.slug}`),
      ...filteredArticles.map((item) => `page:${item.page.slug}`),
    ];
  }, [selectedCategory, filteredCategories, filteredSubcategories, filteredArticles]);

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (editingPath || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'Backspace' && canGoUp) {
      e.preventDefault();
      handleGoUp();
      return;
    }

    if (e.key === 'Enter') {
      if (tag === 'BUTTON' || tag === 'A') return;
      if (selectedFolderRecord) {
        e.preventDefault();
        handleSelectCategory(selectedFolderRecord.slug);
        return;
      }
      if (selectedSubcategoryRecord) {
        e.preventDefault();
        handleSelectCategory(selectedSubcategoryRecord.slug);
        return;
      }
      if (selectedArticleRecord) {
        e.preventDefault();
        onSelectPage(selectedArticleRecord.page.slug);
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

  const statusSelectedLabel = selectedFolderRecord
    ? `${selectedFolderRecord.name} · Pasta (${
        selectedFolderRecord.isBuiltinPrimary ? 'Primary folder' : 'Wiki category'
      })`
    : selectedSubcategoryRecord
    ? `${selectedSubcategoryRecord.name} · Pasta (Subcategoria)`
    : selectedArticleRecord
    ? `${selectedArticleRecord.page.title} · Página (Artigo)`
    : selectedCategory
    ? `${selectedCategory.name} · Pasta (${
        selectedCategory.isBuiltinPrimary ? 'Primary folder' : 'Wiki category'
      })`
    : 'categories · Diretório raiz';

  return (
    <div className="space-y-4">
      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/60 dark:bg-[#0b0f17]">
        <div className="p-3.5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Categories</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {directory.length}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active Categories</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {activeCategoriesCount}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Categorized Articles</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {categorizedArticlesCount}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {selectedCategory ? `In ${selectedCategory.name}` : 'Filtered Folders'}
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {selectedCategory ? selectedCategory.pages.length : filteredCategories.length}
          </div>
        </div>
      </div>

      {/* OS File Browser Window */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0f1623] shadow-xs">
        {/* OS Title Bar */}
        <div className="px-4 py-2.5 bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-400/35 flex items-center justify-center shrink-0">
              <FolderTree className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xs sm:text-sm font-semibold text-white truncate">
                  {selectedCategory ? `Category:${selectedCategory.name}` : 'Categories'}
                </h2>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-950/90 border border-blue-700/80 text-blue-200 whitespace-nowrap">
                  {OS_CLASSIFICATION}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {selectedCategory
                  ? `${selectedCategory.isBuiltinPrimary ? 'Primary folder' : 'Article tag'} · ${
                      selectedCategory.pages.length
                    } ${selectedCategory.pages.length === 1 ? 'article' : 'articles'}${
                      selectedCategory.subcategories.length > 0
                        ? ` · ${selectedCategory.subcategories.length} ${
                            selectedCategory.subcategories.length === 1
                              ? 'subcategory'
                              : 'subcategories'
                          }`
                        : ''
                    }`
                  : 'Navegue pelas categorias do wiki como pastas e pelos artigos associados como arquivos.'}
              </p>
            </div>
          </div>

          {selectedCategory && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenCategoryPage && (
                <button
                  type="button"
                  onClick={() => onOpenCategoryPage(selectedCategory.slug)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-blue-300" />
                  <span>Open Category Page</span>
                </button>
              )}

              {selectedCategory.descriptionPage ? (
                <button
                  type="button"
                  onClick={() => onSelectPage(selectedCategory.descriptionPage!.slug)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 bg-slate-800 text-blue-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Description Page</span>
                </button>
              ) : (
                isSignedIn &&
                !isBlocked &&
                onCreateCategoryDescription && (
                  <button
                    type="button"
                    onClick={() =>
                      onCreateCategoryDescription(
                        getCategoryDescriptionPageSlug(selectedCategory.slug),
                        selectedCategory.name
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Add Description</span>
                  </button>
                )
              )}
            </div>
          )}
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
              onClick={handleGoUp}
              disabled={!canGoUp}
              title="Um nível acima (Backspace)"
              aria-label="Subir para raiz de categorias"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => pushPath(ROOT_PATH)}
              disabled={currentPath === ROOT_PATH}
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
                  aria-label="Endereço da pasta de categoria"
                  className="w-full px-2.5 py-1 text-xs font-mono rounded-md border border-blue-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </form>
            ) : (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs overflow-x-auto">
                <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0 mr-1" />
                <div className="flex items-center gap-0.5 flex-1 min-w-0 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => pushPath(ROOT_PATH)}
                    className={`px-1.5 py-0.5 rounded font-mono text-[11px] whitespace-nowrap transition-colors cursor-pointer ${
                      !selectedCategory
                        ? 'font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    categories
                  </button>
                  {selectedCategory && (
                    <>
                      <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="px-1.5 py-0.5 rounded font-mono text-[11px] whitespace-nowrap font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800">
                        {selectedCategory.slug}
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

          {/* Search inside current folder */}
          <div className="relative w-full sm:w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={selectedCategory ? articleSearch : categorySearch}
              onChange={(e) =>
                selectedCategory
                  ? setArticleSearch(e.target.value)
                  : setCategorySearch(e.target.value)
              }
              placeholder={
                selectedCategory
                  ? `Filter in ${selectedCategory.name}...`
                  : 'Find categories...'
              }
              aria-label={
                selectedCategory
                  ? `Filter articles in ${selectedCategory.name}`
                  : 'Filter categories'
              }
              className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
            />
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

        {/* Contextual Action Bar */}
        <div className="px-3 py-1.5 bg-white dark:bg-[#0f1623] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {pathError ? (
              <span className="text-[11px] text-red-700 dark:text-red-400 font-medium">
                {pathError}
              </span>
            ) : selectedFolderRecord ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSelectCategory(selectedFolderRecord.slug)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Abrir</span>
                </button>
                {onOpenCategoryPage && (
                  <button
                    type="button"
                    onClick={() => onOpenCategoryPage(selectedFolderRecord.slug)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Category Page</span>
                  </button>
                )}
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                  Category:{selectedFolderRecord.name} ·{' '}
                  {selectedFolderRecord.isBuiltinPrimary ? 'Primary folder' : 'Wiki category'}
                </span>
              </>
            ) : selectedSubcategoryRecord ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSelectCategory(selectedSubcategoryRecord.slug)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Abrir subcategoria</span>
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                  {selectedSubcategoryRecord.name} · Pasta (Subcategoria)
                </span>
              </>
            ) : selectedArticleRecord ? (
              <>
                <button
                  type="button"
                  onClick={() => onSelectPage(selectedArticleRecord.page.slug)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                >
                  <FileText className="w-3 h-3" />
                  <span>Abrir página</span>
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                  :{selectedArticleRecord.page.slug} · Página (Artigo)
                </span>
              </>
            ) : (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Clique para selecionar · Duplo clique para abrir categoria ou artigo
              </span>
            )}
          </div>

          {/* Sort Controls preserving existing configurations */}
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md shrink-0">
            {!selectedCategory ? (
              <>
                <button
                  type="button"
                  onClick={() => setCategorySort('alpha')}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    categorySort === 'alpha'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  A–Z
                </button>
                <button
                  type="button"
                  onClick={() => setCategorySort('count')}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    categorySort === 'count'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Most used
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setArticleSort('alpha')}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    articleSort === 'alpha'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  A–Z
                </button>
                <button
                  type="button"
                  onClick={() => setArticleSort('recent')}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    articleSort === 'recent'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Recently updated
                </button>
              </>
            )}
          </div>
        </div>

        {/* Split OS Explorer Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[440px]">
          {/* Left Navigation Tree */}
          <aside
            aria-label="All wiki categories"
            className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] flex flex-col max-h-72 lg:max-h-[540px]"
          >
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                Árvore de Categorias
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  placeholder="Find categories..."
                  aria-label="Filter category tree"
                  className="w-full pl-7 pr-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800/80 rounded-md">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`px-1.5 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    categoryFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  All ({directory.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryFilter('non-empty')}
                  className={`px-1.5 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    categoryFilter === 'non-empty'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  With articles ({activeCategoriesCount})
                </button>
              </div>
            </div>

            <div
              role="tree"
              aria-label="Category folder tree"
              className="flex-1 overflow-y-auto p-1.5 space-y-0.5"
            >
              {/* Root Node */}
              <div
                role="treeitem"
                aria-selected={currentPath === ROOT_PATH}
                aria-expanded={treeExpanded}
                onClick={() => pushPath(ROOT_PATH)}
                className={`flex items-center gap-1 pl-1.5 pr-2 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                  currentPath === ROOT_PATH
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
                    currentPath === ROOT_PATH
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
                    currentPath === ROOT_PATH ? 'text-white' : 'text-amber-500 dark:text-amber-400'
                  }`}
                />
                <span className="truncate flex-1 font-mono text-[11px]">categories</span>
                <span
                  className={`text-[10px] font-mono tabular-nums px-1 rounded ${
                    currentPath === ROOT_PATH
                      ? 'text-white/90 bg-white/15'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {filteredCategories.length}
                </span>
              </div>

              {treeExpanded && (
                <div role="group" className="space-y-0.5">
                  {filteredCategories.length === 0 ? (
                    <div className="pl-6 pr-2 py-4 text-[11px] text-slate-500 dark:text-slate-400 space-y-1.5">
                      <p>No categories match your filter.</p>
                      {(categorySearch.trim() || categoryFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setCategorySearch('');
                            setCategoryFilter('all');
                          }}
                          className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                        >
                          Reset filter
                        </button>
                      )}
                    </div>
                  ) : (
                    filteredCategories.map((cat) => {
                      const isActive = selectedCategory?.slug === cat.slug;
                      return (
                        <div
                          key={cat.slug}
                          role="treeitem"
                          aria-selected={isActive}
                          onClick={() => handleSelectCategory(cat.slug)}
                          title={`${cat.name} · ${
                            cat.isBuiltinPrimary ? 'Primary folder' : 'Wiki category'
                          }`}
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
                    })
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* Right Explorer Content Pane */}
          <div
            tabIndex={0}
            onKeyDown={handleCanvasKeyDown}
            aria-label={selectedCategory ? 'Articles in selected category' : 'Category directory'}
            className="lg:col-span-8 xl:col-span-9 overflow-y-auto focus:outline-none bg-white dark:bg-[#0f1623] max-h-[540px]"
          >
            {!selectedCategory ? (
              /* ROOT VIEW: All categories as OS folders */
              filteredCategories.length === 0 ? (
                <div className="py-14 px-6 text-center space-y-2.5">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No categories match your current filter.
                  </p>
                  {(categorySearch.trim() || categoryFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setCategorySearch('');
                        setCategoryFilter('all');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reset filter</span>
                    </button>
                  )}
                </div>
              ) : viewMode === 'details' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <tr>
                        <th className="py-2 px-4">Nome (Pasta)</th>
                        <th className="py-2 px-3">Classificação</th>
                        <th className="py-2 px-3 text-right">Artigos</th>
                        <th className="py-2 px-3 text-right">Subcat.</th>
                        <th className="py-2 px-4 text-right">Descrição</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                      {filteredCategories.map((cat) => {
                        const rowId = `cat:${cat.slug}`;
                        const isSelected = selectedItemId === rowId;
                        return (
                          <tr
                            key={cat.slug}
                            onClick={() => setSelectedItemId(rowId)}
                            onDoubleClick={() => handleSelectCategory(cat.slug)}
                            className={`transition-colors cursor-pointer select-none ${
                              isSelected
                                ? 'bg-blue-50 dark:bg-blue-950/40'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                            }`}
                          >
                            <td className="py-2 px-4">
                              <div className="flex items-center gap-2 min-w-0">
                                <Folder className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSelectCategory(cat.slug);
                                    }}
                                    className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer text-left truncate block"
                                  >
                                    {cat.name}
                                  </button>
                                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                    Category:{cat.name}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {cat.isBuiltinPrimary ? 'Primary folder' : 'Wiki category'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {cat.pages.length}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {cat.subcategories.length}
                            </td>
                            <td className="py-2 px-4 text-right whitespace-nowrap text-slate-500 dark:text-slate-400">
                              {cat.descriptionPage ? (
                                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                  {formatRelativeTime(cat.descriptionPage.updatedAt)}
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
                  {filteredCategories.map((cat) => {
                    const itemId = `cat:${cat.slug}`;
                    const isSelected = selectedItemId === itemId;
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => setSelectedItemId(itemId)}
                        onDoubleClick={() => handleSelectCategory(cat.slug)}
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
                          {cat.pages.length} {cat.pages.length === 1 ? 'artigo' : 'artigos'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            ) : selectedCategory.pages.length === 0 && selectedCategory.subcategories.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-2">
                <FolderOpen className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No articles are assigned to &ldquo;{selectedCategory.name}&rdquo; yet.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add{' '}
                  <code className="font-mono">
                    [[Category:{selectedCategory.name}]]
                  </code>{' '}
                  to any article or assign it as a primary folder to list it here.
                </p>
              </div>
            ) : filteredSubcategories.length === 0 && filteredArticles.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  No items match &ldquo;{articleSearch.trim()}&rdquo; in {selectedCategory.name}.
                </p>
                <button
                  type="button"
                  onClick={() => setArticleSearch('')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear filter</span>
                </button>
              </div>
            ) : viewMode === 'details' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="py-2 px-4">Item</th>
                      <th className="py-2 px-3">Primary Folder / Tipo</th>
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
                          onDoubleClick={() => handleSelectCategory(sub.slug)}
                          className={`transition-colors cursor-pointer select-none ${
                            isSelected
                              ? 'bg-blue-50 dark:bg-blue-950/40'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                          }`}
                        >
                          <td className="py-2 px-4">
                            <div className="flex items-center gap-2 min-w-0">
                              <FolderOpen className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectCategory(sub.slug);
                                }}
                                className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer text-left truncate"
                              >
                                {sub.name}
                              </button>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            Subcategoria
                          </td>
                          <td className="py-2 px-3 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {sub.pageCount} {sub.pageCount === 1 ? 'page' : 'pages'}
                          </td>
                          <td className="py-2 px-4 text-right text-slate-400">—</td>
                        </tr>
                      );
                    })}

                    {filteredArticles.map(({ page, sortKey }) => {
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
                      onDoubleClick={() => handleSelectCategory(sub.slug)}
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

                {filteredArticles.map(({ page }) => {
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
    </div>
  );
};
