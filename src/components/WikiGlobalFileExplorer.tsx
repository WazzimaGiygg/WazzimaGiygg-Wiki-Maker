import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BadgeCheck,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderTree,
  HardDrive,
  History,
  Home,
  LayoutGrid,
  List,
  Lock,
  MessageSquare,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type { WikiPage } from '../types/wiki';
import { buildWikiCategoryDirectory, getCategoryDescriptionPageSlug } from '../lib/categoryUtils';
import { normalizeExplorerPath } from '../lib/databaseFileSystem';
import type { PageHashOptions } from '../lib/diffLinks';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import { isTemplatePage } from '../services/templateService';

type ExplorerViewMode = 'details' | 'icons';
type SortKey = 'name' | 'type' | 'editor' | 'version' | 'updated';
type SortDir = 'asc' | 'desc';

interface VirtualFolder {
  path: string;
  name: string;
  parentPath: string | null;
  description: string;
  badge?: string;
  accent?: 'blue' | 'amber' | 'emerald' | 'purple' | 'slate';
  childFolderPaths: string[];
  pages: WikiPage[];
  categorySlug?: string;
}

interface WikiGlobalFileExplorerProps {
  siteTitle?: string;
  pages: WikiPage[];
  isSignedIn: boolean;
  isBlocked?: boolean;
  enableTemplates?: boolean;
  onSelectPage: (slug: string, options?: PageHashOptions) => void;
  onOpenCategoryPage?: (categorySlug: string) => void;
  onCreateCategoryDescription?: (descPageSlug: string, categoryDisplayName: string) => void;
  onNewPage: () => void;
}

const ROOT_PATH = '/wiki';

function safeTimestampMillis(raw: unknown): number {
  if (!raw) return 0;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.getTime();
  if (
    typeof raw === 'object' &&
    'toMillis' in raw &&
    typeof (raw as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (raw as { toMillis: () => number }).toMillis();
  }
  if (
    typeof raw === 'object' &&
    'toDate' in raw &&
    typeof (raw as { toDate?: unknown }).toDate === 'function'
  ) {
    const d = (raw as { toDate: () => Date }).toDate();
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d.getTime() : 0;
  }
  return 0;
}

function getMonthKey(page: WikiPage): string {
  const ms = safeTimestampMillis(page.updatedAt || page.createdAt);
  if (!ms) return 'sem-data';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthLabel(key: string): string {
  if (key === 'sem-data') return 'Sem data';
  const [y, m] = key.split('-').map(Number);
  if (!y || !m) return key;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

function getLetterBucket(title: string): string {
  const first = (title || '#').trim().charAt(0).toUpperCase();
  if (/^[A-Z]$/.test(first)) return first;
  const normalized = first.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /^[A-Z]$/.test(normalized) ? normalized : '0-9';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const WikiGlobalFileExplorer: React.FC<WikiGlobalFileExplorerProps> = ({
  siteTitle = 'WazzimaGiygg Maker',
  pages,
  isSignedIn,
  isBlocked = false,
  enableTemplates = true,
  onSelectPage,
  onOpenCategoryPage,
  onCreateCategoryDescription,
  onNewPage,
}) => {
  const [history, setHistory] = React.useState<string[]>([ROOT_PATH]);
  const [historyIdx, setHistoryIdx] = React.useState(0);
  const currentPath = history[historyIdx] ?? ROOT_PATH;

  const [viewMode, setViewMode] = React.useState<ExplorerViewMode>('details');
  const [sortKey, setSortKey] = React.useState<SortKey>('name');
  const [sortDir, setSortDir] = React.useState<SortDir>('asc');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedKey, setSelectedKey] = React.useState<string | null>(null);
  const [expandedPaths, setExpandedPaths] = React.useState<Set<string>>(
    () => new Set([ROOT_PATH, `${ROOT_PATH}/categorias`])
  );
  const [editingPath, setEditingPath] = React.useState(false);
  const [pathDraft, setPathDraft] = React.useState(ROOT_PATH);
  const [pathError, setPathError] = React.useState<string | null>(null);
  const [copiedPath, setCopiedPath] = React.useState(false);

  const visiblePages = React.useMemo(
    () => (isSignedIn ? pages : pages.filter((p) => p.visibility !== 'private')),
    [pages, isSignedIn]
  );

  const fileSystem = React.useMemo(() => {
    const folders: Record<string, VirtualFolder> = {};
    const addFolder = (folder: VirtualFolder) => {
      folders[folder.path] = folder;
    };

    const categoriesDir = buildWikiCategoryDirectory(visiblePages, { enableTemplates });
    const templatePages = visiblePages.filter((p) => isTemplatePage(p));
    const talkPages = visiblePages.filter(
      (p) => p.slug.startsWith('talk-') || p.slug.includes('-discussao') || p.category === 'discussion'
    );
    const certifiedPages = visiblePages.filter((p) => p.isCertified);
    const privatePages = visiblePages.filter((p) => p.visibility === 'private');
    const regularArticles = visiblePages.filter((p) => !isTemplatePage(p));

    const rootChildren = [
      `${ROOT_PATH}/categorias`,
      `${ROOT_PATH}/todos-artigos`,
      `${ROOT_PATH}/por-mes`,
      `${ROOT_PATH}/predefinicoes`,
      `${ROOT_PATH}/discussoes`,
      `${ROOT_PATH}/certificados`,
    ];
    if (isSignedIn) {
      rootChildren.push(`${ROOT_PATH}/privados`);
    }

    addFolder({
      path: ROOT_PATH,
      name: siteTitle,
      parentPath: null,
      description: 'Raiz do navegador geral de arquivos da Wiki.',
      accent: 'blue',
      childFolderPaths: rootChildren,
      pages: [],
    });

    // /wiki/categorias
    const categoryChildPaths: string[] = [];
    for (const cat of categoriesDir) {
      const catPath = `${ROOT_PATH}/categorias/${cat.slug}`;
      categoryChildPaths.push(catPath);
      const catPages = cat.pages.map((item) => item.page);
      addFolder({
        path: catPath,
        name: cat.name,
        parentPath: `${ROOT_PATH}/categorias`,
        description: `Artigos classificados na categoria "${cat.name}".`,
        badge: `${catPages.length}`,
        accent: cat.isBuiltinPrimary ? 'blue' : 'amber',
        childFolderPaths: [],
        pages: catPages,
        categorySlug: cat.slug,
      });
    }
    addFolder({
      path: `${ROOT_PATH}/categorias`,
      name: 'Categorias',
      parentPath: ROOT_PATH,
      description: 'Todas as categorias Wiki organizadas como pastas navegáveis.',
      badge: `${categoriesDir.length}`,
      accent: 'blue',
      childFolderPaths: categoryChildPaths,
      pages: [],
    });

    // /wiki/todos-artigos (A-Z buckets)
    const letterMap = new Map<string, WikiPage[]>();
    for (const page of regularArticles) {
      const bucket = getLetterBucket(page.title || page.slug);
      const list = letterMap.get(bucket) ?? [];
      list.push(page);
      letterMap.set(bucket, list);
    }
    const sortedLetters = Array.from(letterMap.keys()).sort((a, b) => a.localeCompare(b));
    const letterPaths: string[] = [];
    for (const letter of sortedLetters) {
      const lp = `${ROOT_PATH}/todos-artigos/${letter}`;
      letterPaths.push(lp);
      addFolder({
        path: lp,
        name: letter,
        parentPath: `${ROOT_PATH}/todos-artigos`,
        description: `Páginas e artigos iniciados com "${letter}".`,
        accent: 'slate',
        childFolderPaths: [],
        pages: letterMap.get(letter) ?? [],
      });
    }
    addFolder({
      path: `${ROOT_PATH}/todos-artigos`,
      name: 'Todos os Artigos (A–Z)',
      parentPath: ROOT_PATH,
      description: 'Navegação alfabética por todas as páginas e artigos publicados.',
      badge: `${regularArticles.length}`,
      accent: 'slate',
      childFolderPaths: letterPaths,
      pages: regularArticles,
    });

    // /wiki/por-mes
    const monthMap = new Map<string, WikiPage[]>();
    for (const page of visiblePages) {
      const mk = getMonthKey(page);
      const list = monthMap.get(mk) ?? [];
      list.push(page);
      monthMap.set(mk, list);
    }
    const sortedMonths = Array.from(monthMap.keys()).sort((a, b) => {
      if (a === 'sem-data') return 1;
      if (b === 'sem-data') return -1;
      return b.localeCompare(a);
    });
    const monthPaths: string[] = [];
    for (const mk of sortedMonths) {
      const mp = `${ROOT_PATH}/por-mes/${mk}`;
      monthPaths.push(mp);
      addFolder({
        path: mp,
        name: getMonthLabel(mk),
        parentPath: `${ROOT_PATH}/por-mes`,
        description: `Páginas atualizadas em ${getMonthLabel(mk)}.`,
        accent: 'blue',
        childFolderPaths: [],
        pages: monthMap.get(mk) ?? [],
      });
    }
    addFolder({
      path: `${ROOT_PATH}/por-mes`,
      name: 'Por Mês',
      parentPath: ROOT_PATH,
      description: 'Cronologia mensal de edições e artigos.',
      badge: `${sortedMonths.length}`,
      accent: 'blue',
      childFolderPaths: monthPaths,
      pages: [],
    });

    addFolder({
      path: `${ROOT_PATH}/predefinicoes`,
      name: 'Predefinições',
      parentPath: ROOT_PATH,
      description: 'Páginas de predefinição reutilizáveis da Wiki.',
      badge: `${templatePages.length}`,
      accent: 'purple',
      childFolderPaths: [],
      pages: templatePages,
    });

    addFolder({
      path: `${ROOT_PATH}/discussoes`,
      name: 'Discussões',
      parentPath: ROOT_PATH,
      description: 'Páginas de discussão e debate editorial.',
      badge: `${talkPages.length}`,
      accent: 'amber',
      childFolderPaths: [],
      pages: talkPages,
    });

    addFolder({
      path: `${ROOT_PATH}/certificados`,
      name: 'Artigos Certificados',
      parentPath: ROOT_PATH,
      description: 'Artigos com selo oficial de certificação da burocracia.',
      badge: `${certifiedPages.length}`,
      accent: 'emerald',
      childFolderPaths: [],
      pages: certifiedPages,
    });

    if (isSignedIn) {
      addFolder({
        path: `${ROOT_PATH}/privados`,
        name: 'Páginas Privadas',
        parentPath: ROOT_PATH,
        description: 'Páginas visíveis apenas para contas autenticadas.',
        badge: `${privatePages.length}`,
        accent: 'slate',
        childFolderPaths: [],
        pages: privatePages,
      });
    }

    return folders;
  }, [visiblePages, enableTemplates, isSignedIn, siteTitle]);

  const activeFolder = fileSystem[currentPath] ?? fileSystem[ROOT_PATH];

  const navigateTo = React.useCallback(
    (rawPath: string) => {
      const normalized = normalizeExplorerPath(rawPath);
      const target = fileSystem[normalized] ? normalized : null;
      if (!target) {
        setPathError(`Caminho não encontrado: ${rawPath}`);
        return;
      }
      setPathError(null);
      setEditingPath(false);
      setPathDraft(target);
      setSelectedKey(null);
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        if (sliced[sliced.length - 1] === target) return sliced;
        return [...sliced, target];
      });
      setHistoryIdx((idx) => (history[idx] === target ? idx : idx + 1));
      setExpandedPaths((prev) => {
        const next = new Set(prev);
        let cur: string | null = target;
        while (cur) {
          next.add(cur);
          cur = fileSystem[cur]?.parentPath ?? null;
        }
        return next;
      });
    },
    [fileSystem, history, historyIdx]
  );

  React.useEffect(() => {
    setPathDraft(currentPath);
  }, [currentPath]);

  const goBack = () => {
    if (historyIdx > 0) {
      setHistoryIdx((i) => i - 1);
      setSelectedKey(null);
    }
  };

  const goForward = () => {
    if (historyIdx < history.length - 1) {
      setHistoryIdx((i) => i + 1);
      setSelectedKey(null);
    }
  };

  const goUp = () => {
    if (activeFolder.parentPath) {
      navigateTo(activeFolder.parentPath);
    }
  };

  const toggleExpand = (path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(currentPath);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      // Ignore clipboard denials
    }
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'updated' || key === 'version' ? 'desc' : 'asc');
    }
  };

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const displayedSubfolders = React.useMemo(() => {
    const list = activeFolder.childFolderPaths
      .map((p) => fileSystem[p])
      .filter((f): f is VirtualFolder => Boolean(f));
    const filtered = trimmedQuery
      ? list.filter(
          (f) =>
            f.name.toLowerCase().includes(trimmedQuery) ||
            f.description.toLowerCase().includes(trimmedQuery)
        )
      : list;
    const sorted = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    return sortDir === 'desc' && sortKey === 'name' ? sorted.reverse() : sorted;
  }, [activeFolder, fileSystem, trimmedQuery, sortDir, sortKey]);

  const displayedPages = React.useMemo(() => {
    const source = trimmedQuery
      ? activeFolder.path === ROOT_PATH
        ? visiblePages
        : activeFolder.pages
      : activeFolder.pages;
    const filtered = trimmedQuery
      ? source.filter(
          (p) =>
            p.title.toLowerCase().includes(trimmedQuery) ||
            p.slug.toLowerCase().includes(trimmedQuery) ||
            p.category.toLowerCase().includes(trimmedQuery) ||
            p.tags.some((t) => t.toLowerCase().includes(trimmedQuery))
        )
      : source;
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'editor':
          return (a.lastEditorName || a.authorName).localeCompare(b.lastEditorName || b.authorName) * mult;
        case 'version':
          return (a.version - b.version) * mult;
        case 'updated':
          return (safeTimestampMillis(a.updatedAt || a.createdAt) - safeTimestampMillis(b.updatedAt || b.createdAt)) * mult;
        case 'type':
          return (a.category || '').localeCompare(b.category || '') * mult;
        default:
          return (a.title || a.slug).localeCompare(b.title || b.slug) * mult;
      }
    });
  }, [activeFolder, visiblePages, trimmedQuery, sortKey, sortDir]);

  const selectedPage = React.useMemo(() => {
    if (!selectedKey || !selectedKey.startsWith('file:')) return null;
    const slug = selectedKey.slice(5);
    return visiblePages.find((p) => p.slug === slug) ?? null;
  }, [selectedKey, visiblePages]);

  const selectedFolder = React.useMemo(() => {
    if (!selectedKey || !selectedKey.startsWith('folder:')) return null;
    return fileSystem[selectedKey.slice(7)] ?? null;
  }, [selectedKey, fileSystem]);

  const breadcrumbs = React.useMemo(() => {
    const items: Array<{ label: string; path: string }> = [];
    let cur: VirtualFolder | undefined = activeFolder;
    while (cur) {
      items.unshift({ label: cur.name, path: cur.path });
      cur = cur.parentPath ? fileSystem[cur.parentPath] : undefined;
    }
    return items;
  }, [activeFolder, fileSystem]);

  const renderTreeNode = (path: string, depth = 0): React.ReactNode => {
    const node = fileSystem[path];
    if (!node) return null;
    const hasKids = node.childFolderPaths.length > 0;
    const isExpanded = expandedPaths.has(path);
    const isCurrent = currentPath === path;
    const folderCount = node.pages.length || node.childFolderPaths.length;

    return (
      <div key={path}>
        <div
          className={`flex items-center gap-1 pr-2 py-1 rounded-md text-xs cursor-pointer transition-colors ${
            isCurrent
              ? 'bg-blue-700/12 dark:bg-blue-500/20 text-blue-800 dark:text-blue-200 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          onClick={() => navigateTo(path)}
        >
          {hasKids ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(path);
              }}
              className="p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
            >
              {isExpanded ? (
                <ChevronDown className="w-3 h-3 shrink-0" />
              ) : (
                <ChevronRight className="w-3 h-3 shrink-0" />
              )}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}
          {isCurrent || isExpanded ? (
            <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          ) : (
            <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          )}
          <span className="truncate flex-1">{node.name}</span>
          <span className="text-[10px] font-mono text-slate-400 tabular-nums">{folderCount}</span>
        </div>
        {hasKids && isExpanded && (
          <div>{node.childFolderPaths.map((child) => renderTreeNode(child, depth + 1))}</div>
        )}
      </div>
    );
  };

  return (
    <div
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] overflow-hidden shadow-sm"
      onKeyDown={(e) => {
        if (editingPath || e.target instanceof HTMLInputElement) return;
        if (e.key === 'Backspace' && activeFolder.parentPath) {
          e.preventDefault();
          goUp();
        } else if (e.key === 'Enter') {
          if (selectedFolder) navigateTo(selectedFolder.path);
          else if (selectedPage) onSelectPage(selectedPage.slug);
        }
      }}
      tabIndex={0}
    >
      {/* Top Window Chrome / Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0f1623] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <HardDrive className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              Explorador de Arquivos da Wiki (OS)
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Categorias, artigos, predefinições, discussões e arquivo mensal em árvore unificada
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!isBlocked && (
            <button
              type="button"
              onClick={onNewPage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Nova página</span>
            </button>
          )}
        </div>
      </div>

      {/* Navigation Toolbar & Address Bar */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goBack}
            disabled={historyIdx <= 0}
            title="Voltar"
            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={goForward}
            disabled={historyIdx >= history.length - 1}
            title="Avançar"
            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={goUp}
            disabled={!activeFolder.parentPath}
            title="Pasta acima"
            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigateTo(ROOT_PATH)}
            title="Início (/wiki)"
            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Address Bar / Breadcrumb */}
        <div className="flex-1 min-w-[200px] flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]">
          {editingPath ? (
            <form
              className="flex-1 flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                navigateTo(pathDraft);
              }}
            >
              <input
                type="text"
                autoFocus
                value={pathDraft}
                onChange={(e) => setPathDraft(e.target.value)}
                onBlur={() => setEditingPath(false)}
                className="flex-1 bg-transparent text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            </form>
          ) : (
            <div
              className="flex-1 flex items-center gap-1 overflow-x-auto text-xs cursor-text"
              onClick={() => setEditingPath(true)}
            >
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.path}>
                  {idx > 0 && <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigateTo(crumb.path);
                    }}
                    className="whitespace-nowrap hover:underline text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                  >
                    {crumb.label}
                  </button>
                </React.Fragment>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleCopyPath()}
            title="Copiar caminho"
            className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            {copiedPath ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>

        {/* Search & View Toggle */}
        <div className="flex items-center gap-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar na Wiki..."
              className="pl-7 pr-6 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 w-44 focus:outline-none focus:border-blue-700"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="flex items-center rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('details')}
              title="Detalhes"
              className={`p-1.5 cursor-pointer ${
                viewMode === 'details'
                  ? 'bg-blue-700 text-white'
                  : 'bg-white dark:bg-[#0f1623] text-slate-600 dark:text-slate-300'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('icons')}
              title="Ícones"
              className={`p-1.5 cursor-pointer ${
                viewMode === 'icons'
                  ? 'bg-blue-700 text-white'
                  : 'bg-white dark:bg-[#0f1623] text-slate-600 dark:text-slate-300'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {pathError && (
        <div className="px-4 py-1.5 text-xs bg-red-50 dark:bg-red-950/30 border-b border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300">
          {pathError}
        </div>
      )}

      {/* Main Split Pane: Tree | Content | Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)_250px] min-h-[520px]">
        {/* Left Folder Tree */}
        <aside className="border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d121d] p-2 overflow-y-auto max-h-[300px] lg:max-h-[600px]">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <FolderTree className="w-3 h-3" />
            <span>Árvore de Pastas</span>
          </div>
          {renderTreeNode(ROOT_PATH)}
        </aside>

        {/* Center File List / Grid */}
        <section className="flex flex-col min-w-0 bg-white dark:bg-[#0b0f17] overflow-hidden">
          {activeFolder.categorySlug && (
            <div className="px-4 py-2 border-b border-slate-200/80 dark:border-slate-800 bg-amber-50/40 dark:bg-amber-950/10 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-700 dark:text-slate-300">
                Pasta de categoria: <strong>{activeFolder.name}</strong> ({activeFolder.pages.length}{' '}
                artigos)
              </span>
              <div className="flex items-center gap-2">
                {onOpenCategoryPage && (
                  <button
                    type="button"
                    onClick={() => onOpenCategoryPage(activeFolder.categorySlug!)}
                    className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                  >
                    Abrir página da categoria
                  </button>
                )}
                {onCreateCategoryDescription && !isBlocked && (
                  <button
                    type="button"
                    onClick={() =>
                      onCreateCategoryDescription(
                        getCategoryDescriptionPageSlug(activeFolder.categorySlug!),
                        activeFolder.name
                      )
                    }
                    className="text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                  >
                    Criar/editar descrição
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex-1 overflow-auto">
            {displayedSubfolders.length === 0 && displayedPages.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-500 dark:text-slate-400">
                Esta pasta está vazia ou nenhum item corresponde à busca.
              </div>
            ) : viewMode === 'details' ? (
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-[#0f1623] border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 cursor-pointer" onClick={() => toggleSort('name')}>
                      Nome
                    </th>
                    <th className="px-2 py-2 cursor-pointer hidden sm:table-cell" onClick={() => toggleSort('type')}>
                      Tipo / Categoria
                    </th>
                    <th className="px-2 py-2 cursor-pointer hidden md:table-cell" onClick={() => toggleSort('editor')}>
                      Editor
                    </th>
                    <th className="px-2 py-2 cursor-pointer hidden sm:table-cell" onClick={() => toggleSort('version')}>
                      Ver.
                    </th>
                    <th className="px-3 py-2 cursor-pointer text-right" onClick={() => toggleSort('updated')}>
                      Modificado
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {displayedSubfolders.map((folder) => {
                    const key = `folder:${folder.path}`;
                    const selected = selectedKey === key;
                    return (
                      <tr
                        key={key}
                        onClick={() => setSelectedKey(key)}
                        onDoubleClick={() => navigateTo(folder.path)}
                        className={`cursor-pointer transition-colors ${
                          selected
                            ? 'bg-blue-700/10 dark:bg-blue-500/15'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-3 py-2 flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                          <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </td>
                        <td className="px-2 py-2 text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                          Pasta
                        </td>
                        <td className="px-2 py-2 text-slate-400 hidden md:table-cell">—</td>
                        <td className="px-2 py-2 font-mono text-slate-500 hidden sm:table-cell">
                          {folder.pages.length || folder.childFolderPaths.length}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-400 font-mono text-[11px]">
                          {folder.badge ? `${folder.badge} itens` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                  {displayedPages.map((page) => {
                    const key = `file:${page.slug}`;
                    const selected = selectedKey === key;
                    return (
                      <tr
                        key={key}
                        onClick={() => setSelectedKey(key)}
                        onDoubleClick={() => onSelectPage(page.slug)}
                        className={`cursor-pointer transition-colors ${
                          selected
                            ? 'bg-blue-700/10 dark:bg-blue-500/15'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-3 py-2 flex items-center gap-2 text-slate-800 dark:text-slate-200">
                          {isTemplatePage(page) ? (
                            <Sparkles className="w-4 h-4 text-purple-500 shrink-0" />
                          ) : page.visibility === 'private' ? (
                            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          )}
                          <span className="truncate font-medium">{page.title || page.slug}</span>
                          {page.isCertified && (
                            <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </td>
                        <td className="px-2 py-2 text-slate-500 dark:text-slate-400 hidden sm:table-cell truncate max-w-[140px]">
                          {page.category || 'geral'}
                        </td>
                        <td className="px-2 py-2 text-slate-500 dark:text-slate-400 hidden md:table-cell truncate max-w-[120px]">
                          {page.lastEditorName || page.authorName}
                        </td>
                        <td className="px-2 py-2 font-mono text-slate-500 hidden sm:table-cell">
                          v{page.version}
                        </td>
                        <td
                          className="px-3 py-2 text-right text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap"
                          title={page.updatedAt ? formatAbsoluteTime(page.updatedAt) : undefined}
                        >
                          {page.updatedAt ? formatRelativeTime(page.updatedAt) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {displayedSubfolders.map((folder) => {
                  const key = `folder:${folder.path}`;
                  const selected = selectedKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedKey(key)}
                      onDoubleClick={() => navigateTo(folder.path)}
                      className={`p-3 rounded-lg border text-center flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <Folder className="w-9 h-9 text-amber-500" />
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-100 line-clamp-2">
                        {folder.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {folder.pages.length || folder.childFolderPaths.length} itens
                      </span>
                    </button>
                  );
                })}
                {displayedPages.map((page) => {
                  const key = `file:${page.slug}`;
                  const selected = selectedKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedKey(key)}
                      onDoubleClick={() => onSelectPage(page.slug)}
                      className={`p-3 rounded-lg border text-center flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {isTemplatePage(page) ? (
                        <Sparkles className="w-8 h-8 text-purple-500" />
                      ) : (
                        <FileText className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                      )}
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-100 line-clamp-2">
                        {page.title || page.slug}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">v{page.version}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Status Bar */}
          <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 font-mono">
            <span>
              {displayedSubfolders.length} pastas · {displayedPages.length} arquivos
            </span>
            <span className="truncate">{currentPath}</span>
          </div>
        </section>

        {/* Right Properties Inspector */}
        <aside className="border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d121d] p-3 space-y-3 text-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Propriedades
          </div>
          {selectedPage ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2">
                <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 break-words">
                    {selectedPage.title || selectedPage.slug}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    /{selectedPage.slug}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-[11px] border-t border-slate-200 dark:border-slate-800 pt-2">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Categoria:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {selectedPage.category || 'geral'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Tamanho:</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {formatBytes(new TextEncoder().encode(selectedPage.content || '').length)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Versão:</span>
                  <span className="font-mono">v{selectedPage.version}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Visibilidade:</span>
                  <span className="capitalize">{selectedPage.visibility}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Editor:</span>
                  <span className="truncate">{selectedPage.lastEditorName || selectedPage.authorName}</span>
                </div>
              </div>

              {selectedPage.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {selectedPage.tags.slice(0, 8).map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300"
                    >
                      <Tag className="w-2.5 h-2.5" />
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onSelectPage(selectedPage.slug)}
                  className="w-full px-2.5 py-1.5 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800 cursor-pointer"
                >
                  Abrir artigo
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectPage(selectedPage.slug, { tab: 'history' })}
                    className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <History className="w-3 h-3" />
                    <span>Histórico</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectPage(selectedPage.slug, { tab: 'comments' })}
                    className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>Debate</span>
                  </button>
                </div>
              </div>
            </div>
          ) : selectedFolder ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Folder className="w-5 h-5 text-amber-500 shrink-0" />
                <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {selectedFolder.name}
                </div>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {selectedFolder.description}
              </p>
              <button
                type="button"
                onClick={() => navigateTo(selectedFolder.path)}
                className="w-full px-2.5 py-1.5 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800 cursor-pointer"
              >
                Abrir pasta
              </button>
            </div>
          ) : (
            <div className="space-y-2 text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <Calendar className="w-3.5 h-3.5" />
                <span>Resumo da pasta atual</span>
              </div>
              <p>{activeFolder.description}</p>
              <p>Clique em um item para inspecionar ou dê duplo clique para abrir.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
