import React from 'react';
import { Timestamp } from 'firebase/firestore';
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  Folder,
  FolderCog,
  FolderLock,
  FolderOpen,
  HardDrive,
  Home,
  LayoutGrid,
  List,
  Loader2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  WrapText,
  X,
} from 'lucide-react';
import { downloadJsonAsTextFile } from '../lib/databaseBackupService';
import {
  buildFolderJsonTextBundle,
  EDITABLE_APP_FILE_CLASSIFICATION,
  formatFileByteSize,
  getBreadcrumbSegments,
  getParentFolderPath,
  listFolderEntries,
  normalizeExplorerPath,
  type OsExplorerTree,
  type OsFolderNode,
  type OsTextFileNode,
  type OsTreeEntry,
  searchExplorerTree,
  TEXT_FILE_CLASSIFICATION,
} from '../lib/databaseFileSystem';
import { formatAbsoluteTime } from '../lib/markdownUtils';

interface FirebaseFileExplorerProps {
  tree: OsExplorerTree | null;
  loading: boolean;
  isBureaucrat: boolean;
  onRefresh: () => Promise<void> | void;
  onOpenExtensionEditor?: (extensionId: string) => void;
  onFeedback: (message: string) => void;
  onError: (message: string) => void;
}

type ExplorerViewMode = 'details' | 'icons';
type SortField = 'name' | 'type' | 'size' | 'modified';
type SortDirection = 'asc' | 'desc';
type SearchScope = 'folder' | 'global';

function formatExplorerTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return formatAbsoluteTime(Timestamp.fromDate(new Date(ms)));
}

export const FirebaseFileExplorer: React.FC<FirebaseFileExplorerProps> = ({
  tree,
  loading,
  isBureaucrat,
  onRefresh,
  onOpenExtensionEditor,
  onFeedback,
  onError,
}) => {
  const [history, setHistory] = React.useState<string[]>(['/']);
  const [historyIndex, setHistoryIndex] = React.useState(0);
  const currentPath = history[historyIndex] ?? '/';

  const [viewMode, setViewMode] = React.useState<ExplorerViewMode>('details');
  const [sortField, setSortField] = React.useState<SortField>('name');
  const [sortDirection, setSortDirection] = React.useState<SortDirection>('asc');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchScope, setSearchScope] = React.useState<SearchScope>('folder');

  const [editingPath, setEditingPath] = React.useState(false);
  const [pathInput, setPathInput] = React.useState('/');

  const [expandedTreeFolders, setExpandedTreeFolders] = React.useState<Set<string>>(
    () =>
      new Set([
        '/',
        '/sistema',
        '/sistema/extensoes',
        '/pages',
        '/collaborators',
        '/users',
        '/admin_discussions',
      ])
  );

  const [selectedEntryPath, setSelectedEntryPath] = React.useState<string | null>(null);
  const [viewerFile, setViewerFile] = React.useState<OsTextFileNode | null>(null);
  const [viewerSearch, setViewerSearch] = React.useState('');
  const [viewerWrap, setViewerWrap] = React.useState(false);
  const [viewerLineNumbers, setViewerLineNumbers] = React.useState(true);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  // Ensure currentPath remains valid when tree reloads
  React.useEffect(() => {
    if (!tree) return;
    if (!tree.folders[currentPath]) {
      setHistory(['/']);
      setHistoryIndex(0);
      setSelectedEntryPath(null);
    }
  }, [tree, currentPath]);

  React.useEffect(() => {
    setPathInput(currentPath);
  }, [currentPath]);

  const navigateTo = React.useCallback(
    (targetPath: string) => {
      if (!tree) return;
      const norm = normalizeExplorerPath(targetPath);
      if (!tree.folders[norm]) {
        onError(`Pasta não encontrada: ${norm}`);
        return;
      }

      setHistory((prev) => {
        const current = prev[historyIndex];
        if (current === norm) return prev;
        const next = prev.slice(0, historyIndex + 1);
        next.push(norm);
        setHistoryIndex(next.length - 1);
        return next;
      });
      setSelectedEntryPath(null);
      setEditingPath(false);

      // Expand ancestor folders in sidebar tree automatically
      setExpandedTreeFolders((prev) => {
        const next = new Set(prev);
        next.add('/');
        let cursor: string | null = norm;
        while (cursor) {
          next.add(cursor);
          cursor = getParentFolderPath(cursor);
        }
        return next;
      });
    },
    [tree, historyIndex, onError]
  );

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;
  const parentPath = getParentFolderPath(currentPath);

  const handleGoBack = () => {
    if (!canGoBack) return;
    setHistoryIndex((i) => Math.max(0, i - 1));
    setSelectedEntryPath(null);
  };

  const handleGoForward = () => {
    if (!canGoForward) return;
    setHistoryIndex((i) => Math.min(history.length - 1, i + 1));
    setSelectedEntryPath(null);
  };

  const handleGoUp = () => {
    if (!parentPath) return;
    navigateTo(parentPath);
  };

  const toggleTreeExpand = (folderPath: string) => {
    setExpandedTreeFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  };

  const currentFolder = tree ? tree.folders[currentPath] ?? tree.folders['/'] : null;

  const { displayedFolders, displayedFiles } = React.useMemo(() => {
    if (!tree) {
      return { displayedFolders: [] as OsFolderNode[], displayedFiles: [] as OsTextFileNode[] };
    }

    const raw =
      searchQuery.trim() !== ''
        ? searchExplorerTree(
            tree,
            searchQuery,
            searchScope === 'global' ? '/' : currentPath
          )
        : listFolderEntries(tree, currentPath);

    const dirMultiplier = sortDirection === 'asc' ? 1 : -1;

    const sortFolders = (a: OsFolderNode, b: OsFolderNode) => {
      if (sortField === 'name') {
        return a.name.localeCompare(b.name, 'en-US') * dirMultiplier;
      }
      if (sortField === 'type') {
        const cmp = a.typeLabel.localeCompare(b.typeLabel, 'pt-BR');
        return (cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'en-US')) * dirMultiplier;
      }
      if (sortField === 'size') {
        const cmp = a.totalSizeBytes - b.totalSizeBytes;
        return (cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'en-US')) * dirMultiplier;
      }
      const modA = a.modifiedAtIso ?? '';
      const modB = b.modifiedAtIso ?? '';
      const cmp = modA.localeCompare(modB);
      return (cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'en-US')) * dirMultiplier;
    };

    const sortFiles = (a: OsTextFileNode, b: OsTextFileNode) => {
      if (sortField === 'name') {
        return a.name.localeCompare(b.name, 'en-US') * dirMultiplier;
      }
      if (sortField === 'type') {
        const cmp = a.typeLabel.localeCompare(b.typeLabel, 'pt-BR');
        return (cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'en-US')) * dirMultiplier;
      }
      if (sortField === 'size') {
        const cmp = a.sizeBytes - b.sizeBytes;
        return (cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'en-US')) * dirMultiplier;
      }
      const modA = a.modifiedAtIso ?? '';
      const modB = b.modifiedAtIso ?? '';
      const cmp = modA.localeCompare(modB);
      return (cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'en-US')) * dirMultiplier;
    };

    return {
      displayedFolders: [...raw.folders].sort(sortFolders),
      displayedFiles: [...raw.files].sort(sortFiles),
    };
  }, [tree, currentPath, searchQuery, searchScope, sortField, sortDirection]);

  const orderedVisibleEntries = React.useMemo(
    () => [...displayedFolders, ...displayedFiles],
    [displayedFolders, displayedFiles]
  );

  const selectedEntry = React.useMemo((): OsTreeEntry | null => {
    if (!tree || !selectedEntryPath) return null;
    if (Object.prototype.hasOwnProperty.call(tree.folders, selectedEntryPath)) {
      return tree.folders[selectedEntryPath];
    }
    if (Object.prototype.hasOwnProperty.call(tree.files, selectedEntryPath)) {
      return tree.files[selectedEntryPath];
    }
    return null;
  }, [tree, selectedEntryPath]);

  const handleSortColumn = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleOpenEntry = (entry: OsFolderNode | OsTextFileNode) => {
    if (entry.kind === 'folder') {
      navigateTo(entry.path);
    } else {
      setViewerFile(entry);
      setViewerSearch('');
    }
  };

  const handleCopyText = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onFeedback(`${label} copiado para a área de transferência.`);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      onError('Não foi possível copiar para a área de transferência.');
    }
  };

  const handleDownloadTextFile = (file: OsTextFileNode, ext: '.json' | '.txt') => {
    const outName =
      ext === '.txt' ? file.name.replace(/\.json$/i, '.txt') : file.name;
    const size = downloadJsonAsTextFile(file.textContent, outName);
    onFeedback(
      `Arquivo de texto "${outName}" (${formatFileByteSize(size)}) baixado.`
    );
  };

  const handleDownloadCurrentFolderBundle = () => {
    if (!tree || !currentFolder) return;
    const bundle = buildFolderJsonTextBundle(tree, currentFolder.path);
    const size = downloadJsonAsTextFile(bundle.textContent, bundle.fileName);
    onFeedback(
      `Exportada pasta "${currentFolder.name}" com ${bundle.documentCount} arquivo(s) de texto em ${bundle.fileName} (${formatFileByteSize(
        size
      )}).`
    );
  };

  const handlePathFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeExplorerPath(pathInput);
    if (tree?.files[cleaned]) {
      const file = tree.files[cleaned];
      navigateTo(file.parentPath);
      setSelectedEntryPath(file.path);
      setViewerFile(file);
      return;
    }
    navigateTo(cleaned);
  };

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editingPath) return;
    if (e.key === 'Backspace' && parentPath) {
      e.preventDefault();
      handleGoUp();
      return;
    }
    if (e.key === 'Enter' && selectedEntry) {
      e.preventDefault();
      handleOpenEntry(selectedEntry);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (orderedVisibleEntries.length === 0) return;
      e.preventDefault();
      const idx = selectedEntryPath
        ? orderedVisibleEntries.findIndex((item) => item.path === selectedEntryPath)
        : -1;
      const nextIdx =
        e.key === 'ArrowDown'
          ? Math.min(orderedVisibleEntries.length - 1, idx + 1)
          : Math.max(0, idx <= 0 ? 0 : idx - 1);
      setSelectedEntryPath(orderedVisibleEntries[nextIdx].path);
    }
  };

  const breadcrumbs = React.useMemo(
    () => getBreadcrumbSegments(currentPath),
    [currentPath]
  );

  const currentFolderTotalBytes = React.useMemo(
    () =>
      displayedFolders.reduce((sum, f) => sum + f.totalSizeBytes, 0) +
      displayedFiles.reduce((sum, f) => sum + f.sizeBytes, 0),
    [displayedFolders, displayedFiles]
  );

  const renderSidebarBranch = (folderPath: string, depth: number) => {
    if (!tree) return null;
    const folder = tree.folders[folderPath];
    if (!folder) return null;

    const isExpanded = expandedTreeFolders.has(folder.path);
    const isActive = currentPath === folder.path;
    const hasSubfolders = folder.childFolderPaths.length > 0;

    return (
      <div key={folder.path}>
        <div
          className={`group flex items-center gap-1 pr-2 py-1 rounded-md text-xs transition-colors cursor-pointer ${
            isActive
              ? 'bg-blue-600 text-white font-medium'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
          }`}
          style={{ paddingLeft: `${depth * 12 + 6}px` }}
          onClick={() => navigateTo(folder.path)}
        >
          <button
            type="button"
            aria-label={isExpanded ? `Recolher ${folder.name}` : `Expandir ${folder.name}`}
            onClick={(e) => {
              e.stopPropagation();
              if (hasSubfolders) {
                toggleTreeExpand(folder.path);
              }
            }}
            className={`w-4 h-4 flex items-center justify-center shrink-0 rounded ${
              hasSubfolders
                ? isActive
                  ? 'text-white/90 hover:bg-white/15'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                : 'opacity-0 pointer-events-none'
            }`}
          >
            {isExpanded ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
          </button>

          {folder.restricted ? (
            <FolderLock
              className={`w-3.5 h-3.5 shrink-0 ${
                isActive ? 'text-amber-200' : 'text-amber-600 dark:text-amber-400'
              }`}
            />
          ) : folder.group === 'system' ? (
            <FolderCog
              className={`w-3.5 h-3.5 shrink-0 ${
                isActive ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'
              }`}
            />
          ) : isActive || isExpanded ? (
            <FolderOpen
              className={`w-3.5 h-3.5 shrink-0 ${
                isActive ? 'text-white' : 'text-amber-500 dark:text-amber-400'
              }`}
            />
          ) : (
            <Folder
              className={`w-3.5 h-3.5 shrink-0 ${
                isActive ? 'text-white' : 'text-amber-500 dark:text-amber-400'
              }`}
            />
          )}

          <span className="truncate flex-1 font-mono text-[11px]">{folder.name}</span>

          <span
            className={`text-[10px] font-mono tabular-nums px-1 rounded ${
              isActive
                ? 'text-white/90 bg-white/15'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {folder.restricted ? '—' : folder.recursiveFileCount}
          </span>
        </div>

        {hasSubfolders && isExpanded && (
          <div>
            {folder.childFolderPaths
              .slice()
              .sort((a, b) => a.localeCompare(b, 'en-US'))
              .map((subPath) => renderSidebarBranch(subPath, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const viewerLines = React.useMemo(() => {
    if (!viewerFile) return [];
    return viewerFile.textContent.replace(/\n$/, '').split('\n');
  }, [viewerFile]);

  const viewerMatchCount = React.useMemo(() => {
    if (!viewerFile || !viewerSearch.trim()) return 0;
    const q = viewerSearch.trim().toLowerCase();
    return viewerLines.filter((line) => line.toLowerCase().includes(q)).length;
  }, [viewerFile, viewerLines, viewerSearch]);

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0f1623] shadow-xs">
      {/* OS Window Title Bar */}
      <div className="px-4 py-2.5 bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs sm:text-sm font-semibold text-white truncate">
                Explorador de Arquivos do Firebase (Firestore)
              </h2>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 whitespace-nowrap">
                Coleções = Pastas · JSON = {TEXT_FILE_CLASSIFICATION} · Extensões = {EDITABLE_APP_FILE_CLASSIFICATION}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Navegue pelas coleções e subcoleções como pastas (com extensões em /sistema/extensoes/extensions) e abra registros JSON.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {tree && (
            <span className="hidden md:inline-block text-[11px] font-mono tabular-nums text-slate-300">
              {tree.totalFolders} pastas · {tree.totalTextFiles} arquivos texto (
              {formatFileByteSize(tree.totalBytes)})
            </span>
          )}
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Sincronizando...' : 'Atualizar'}</span>
          </button>
        </div>
      </div>

      {/* OS Navigation & Address Bar */}
      <div className="px-3 py-2 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
        {/* Back / Forward / Up / Home */}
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
            disabled={!parentPath}
            title="Um nível acima (Backspace)"
            aria-label="Subir um nível de pasta"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/')}
            disabled={!tree || currentPath === '/'}
            title="Ir para raiz (/)"
            aria-label="Ir para pasta raiz"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Address / Breadcrumb Bar */}
        <div className="flex-1 min-w-[220px]">
          {editingPath ? (
            <form onSubmit={handlePathFormSubmit} className="flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={pathInput}
                onChange={(e) => setPathInput(e.target.value)}
                onBlur={() => setEditingPath(false)}
                placeholder="/pages"
                className="w-full px-2.5 py-1 text-xs font-mono rounded-md border border-blue-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            </form>
          ) : (
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs overflow-x-auto">
              <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0 mr-1" />
              <div className="flex items-center gap-0.5 flex-1 min-w-0 overflow-x-auto">
                {breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={crumb.path}>
                    {idx > 0 && (
                      <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                    )}
                    <button
                      type="button"
                      onClick={() => navigateTo(crumb.path)}
                      className={`px-1.5 py-0.5 rounded font-mono text-[11px] whitespace-nowrap transition-colors cursor-pointer ${
                        idx === breadcrumbs.length - 1
                          ? 'font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {crumb.label}
                    </button>
                  </React.Fragment>
                ))}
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
                onClick={() => void handleCopyText(currentPath, 'path', 'Caminho')}
                className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
                title="Copiar caminho"
                aria-label="Copiar caminho atual"
              >
                {copiedKey === 'path' ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Search inside Explorer */}
        <div className="flex items-center gap-1 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                searchScope === 'global'
                  ? 'Buscar em todo o Firebase...'
                  : 'Filtrar nesta pasta...'
              }
              className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
            />
          </div>
          <select
            aria-label="Escopo da busca"
            value={searchScope}
            onChange={(e) => setSearchScope(e.target.value as SearchScope)}
            className="px-2 py-1 text-[11px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="folder">Pasta atual</option>
            <option value="global">Todo banco</option>
          </select>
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
        <div className="flex flex-wrap items-center gap-1.5">
          {selectedEntry ? (
            selectedEntry.kind === 'folder' ? (
              <>
                <button
                  type="button"
                  onClick={() => navigateTo(selectedEntry.path)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Abrir pasta</span>
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {selectedEntry.name} · {selectedEntry.typeLabel}
                </span>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleOpenEntry(selectedEntry)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  <span>
                    {selectedEntry.isEditableApp
                      ? 'Inspecionar aplicação'
                      : 'Abrir arquivo texto'}
                  </span>
                </button>
                {selectedEntry.isEditableApp &&
                  selectedEntry.extensionId &&
                  onOpenExtensionEditor && (
                    <button
                      type="button"
                      onClick={() => onOpenExtensionEditor(selectedEntry.extensionId!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Editar no Navegador de Extensões</span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      selectedEntry.textContent,
                      `file:${selectedEntry.path}`,
                      selectedEntry.name
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copiar conteúdo</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTextFile(selectedEntry, '.json')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Baixar .json</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTextFile(selectedEntry, '.txt')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <FileText className="w-3 h-3" />
                  <span>Baixar .txt</span>
                </button>
                {selectedEntry.subcollectionFolderPath && (
                  <button
                    type="button"
                    onClick={() => navigateTo(selectedEntry.subcollectionFolderPath!)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50 cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>Abrir subpastas</span>
                  </button>
                )}
              </>
            )
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Clique para selecionar · Duplo clique para abrir pasta ou visualizar arquivo
            </span>
          )}
        </div>

        {currentFolder && !currentFolder.restricted && (
          <button
            type="button"
            onClick={handleDownloadCurrentFolderBundle}
            disabled={!tree || loading}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>Exportar pasta ({currentFolder.name}) como JSON texto</span>
          </button>
        )}
      </div>

      {/* Main Split Explorer Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[430px] max-h-[560px]">
        {/* Left Navigation Tree (Folders) */}
        <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] overflow-y-auto p-2 space-y-2 max-h-60 lg:max-h-[560px]">
          {!tree ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Montando árvore de pastas...</span>
            </div>
          ) : (
            <>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Árvore de Coleções (Pastas)
              </div>
              {renderSidebarBranch('/', 0)}
            </>
          )}
        </aside>

        {/* Right File & Folder View */}
        <div
          tabIndex={0}
          onKeyDown={handleCanvasKeyDown}
          className="lg:col-span-8 xl:col-span-9 overflow-y-auto focus:outline-none bg-white dark:bg-[#0f1623]"
        >
          {loading && !tree ? (
            <div className="h-full min-h-[320px] flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 p-6">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              <span>Carregando pastas e arquivos de texto do Firestore...</span>
            </div>
          ) : currentFolder?.restricted ? (
            <div className="p-8 text-center space-y-2">
              <FolderLock className="w-9 h-9 text-amber-600 dark:text-amber-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Pasta restrita a Burocratas
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                {currentFolder.restrictedReason}
              </p>
            </div>
          ) : orderedVisibleEntries.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {searchQuery.trim()
                  ? 'Nenhuma pasta ou arquivo de texto corresponde à busca.'
                  : 'Esta pasta está vazia.'}
              </div>
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="px-3 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Limpar filtro
                </button>
              )}
            </div>
          ) : viewMode === 'details' ? (
            <table className="w-full text-left border-collapse text-xs select-none">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 px-3">
                    <button
                      type="button"
                      onClick={() => handleSortColumn('name')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <span>Nome</span>
                      {sortField === 'name' && (
                        <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                      )}
                    </button>
                  </th>
                  <th className="py-2 px-3">
                    <button
                      type="button"
                      onClick={() => handleSortColumn('type')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <span>Tipo / Classificação</span>
                      {sortField === 'type' && (
                        <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                      )}
                    </button>
                  </th>
                  <th className="py-2 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSortColumn('size')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <span>Tamanho</span>
                      {sortField === 'size' && (
                        <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                      )}
                    </button>
                  </th>
                  <th className="py-2 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSortColumn('modified')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <span>Modificado em</span>
                      {sortField === 'modified' && (
                        <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                      )}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {displayedFolders.map((folder) => {
                  const isSelected = selectedEntryPath === folder.path;
                  return (
                    <tr
                      key={folder.path}
                      onClick={() => setSelectedEntryPath(folder.path)}
                      onDoubleClick={() => handleOpenEntry(folder)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/40'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {folder.restricted ? (
                            <FolderLock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          ) : folder.group === 'system' ? (
                            <FolderCog className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          ) : (
                            <Folder className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                              {folder.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-md">
                              {searchQuery.trim()
                                ? `${folder.path} · ${folder.description}`
                                : folder.description}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {folder.typeLabel}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {folder.restricted
                          ? 'Restrito'
                          : `${folder.recursiveFileCount} arq. (${formatFileByteSize(
                              folder.totalSizeBytes
                            )})`}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatExplorerTimestamp(folder.modifiedAtIso)}
                      </td>
                    </tr>
                  );
                })}

                {displayedFiles.map((file) => {
                  const isSelected = selectedEntryPath === file.path;
                  return (
                    <tr
                      key={file.path}
                      onClick={() => setSelectedEntryPath(file.path)}
                      onDoubleClick={() => handleOpenEntry(file)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/40'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {file.isEditableApp ? (
                            <AppWindow className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                              {file.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-md">
                              {searchQuery.trim()
                                ? `${file.path} · ${file.summaryLabel}`
                                : file.summaryLabel}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-medium">
                          <span>{file.typeLabel}</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {file.isEditableApp ? '(editável)' : '(text/plain)'}
                          </span>
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatFileByteSize(file.sizeBytes)}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatExplorerTimestamp(file.modifiedAtIso)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            /* OS Icons Grid View */
            <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 select-none">
              {displayedFolders.map((folder) => {
                const isSelected = selectedEntryPath === folder.path;
                return (
                  <button
                    key={folder.path}
                    type="button"
                    onClick={() => setSelectedEntryPath(folder.path)}
                    onDoubleClick={() => handleOpenEntry(folder)}
                    className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-lg border flex items-center justify-center mb-2 ${
                        folder.group === 'system'
                          ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200/70 dark:border-indigo-900/50'
                          : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200/70 dark:border-amber-900/50'
                      }`}
                    >
                      {folder.restricted ? (
                        <FolderLock className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                      ) : folder.group === 'system' ? (
                        <FolderCog className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                      ) : (
                        <Folder className="w-6 h-6 text-amber-500 dark:text-amber-400" />
                      )}
                    </div>
                    <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 truncate w-full">
                      {folder.name}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {folder.typeLabel}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400">
                      {folder.restricted ? 'Burocrata' : `${folder.recursiveFileCount} itens`}
                    </span>
                  </button>
                );
              })}

              {displayedFiles.map((file) => {
                const isSelected = selectedEntryPath === file.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedEntryPath(file.path)}
                    onDoubleClick={() => handleOpenEntry(file)}
                    className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                    }`}
                  >
                    <div
                      className={`relative w-11 h-11 rounded-lg border flex items-center justify-center mb-2 ${
                        file.isEditableApp
                          ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200/70 dark:border-indigo-900/50'
                          : 'bg-blue-50 dark:bg-blue-950/30 border-blue-200/70 dark:border-blue-900/50'
                      }`}
                    >
                      {file.isEditableApp ? (
                        <AppWindow className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                      ) : (
                        <FileText className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                      )}
                      <span
                        className={`absolute -bottom-1 -right-1 px-1 rounded text-white font-mono text-[8px] font-semibold ${
                          file.isEditableApp ? 'bg-indigo-700' : 'bg-slate-800'
                        }`}
                      >
                        {file.isEditableApp ? 'APP' : 'TXT'}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 truncate w-full">
                      {file.name}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {file.typeLabel}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400">
                      {formatFileByteSize(file.sizeBytes)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom OS Status Bar */}
      <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-[#0b0f17] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          <span>
            {orderedVisibleEntries.length} itens ({displayedFolders.length} pastas,{' '}
            {displayedFiles.length} arquivos de texto)
          </span>
          <span>Tamanho exibido: {formatFileByteSize(currentFolderTotalBytes)}</span>
        </div>
        <div className="truncate max-w-full">
          {selectedEntry
            ? selectedEntry.kind === 'folder'
              ? `Selecionado: ${selectedEntry.name} (${selectedEntry.typeLabel})`
              : `Selecionado: ${selectedEntry.name} (${selectedEntry.typeLabel} · ${formatFileByteSize(
                  selectedEntry.sizeBytes
                )})`
            : `Caminho atual: ${currentPath}`}
        </div>
      </div>

      {/* Integrated Text File Reader Modal */}
      {viewerFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Visualizador de arquivo de texto: ${viewerFile.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f1623] overflow-hidden shadow-xl">
            {/* Reader Title Bar */}
            <div className="px-4 py-3 bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                {viewerFile.isEditableApp ? (
                  <AppWindow className="w-4 h-4 text-indigo-400 shrink-0" />
                ) : (
                  <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-white truncate">
                      {viewerFile.name}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                        viewerFile.isEditableApp
                          ? 'bg-indigo-950 border-indigo-700 text-indigo-200'
                          : 'bg-blue-950 border-blue-700 text-blue-200'
                      }`}
                    >
                      {viewerFile.fileClassification} · {viewerFile.mimeType}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    Explorador: {viewerFile.path} · Firestore: {viewerFile.firestorePath} ·{' '}
                    {viewerFile.lineCount} linhas · {formatFileByteSize(viewerFile.sizeBytes)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setViewerFile(null)}
                aria-label="Fechar visualizador de texto"
                className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Reader Toolbar */}
            <div className="px-4 py-2 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={viewerSearch}
                    onChange={(e) => setViewerSearch(e.target.value)}
                    placeholder="Buscar no conteúdo de texto..."
                    className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                  />
                </div>
                {viewerSearch.trim() !== '' && (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {viewerMatchCount} linha(s)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setViewerLineNumbers((v) => !v)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                    viewerLineNumbers
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Linhas
                </button>
                <button
                  type="button"
                  onClick={() => setViewerWrap((w) => !w)}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                    viewerWrap
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <WrapText className="w-3 h-3" />
                  <span>Quebra</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      viewerFile.textContent,
                      `modal:${viewerFile.path}`,
                      viewerFile.name
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copiedKey === `modal:${viewerFile.path}` ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>Copiar texto</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTextFile(viewerFile, '.json')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Baixar .json (texto)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTextFile(viewerFile, '.txt')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <FileText className="w-3 h-3" />
                  <span>Baixar .txt</span>
                </button>
                {viewerFile.isEditableApp &&
                  viewerFile.extensionId &&
                  onOpenExtensionEditor && (
                    <button
                      type="button"
                      onClick={() => {
                        const extId = viewerFile.extensionId!;
                        setViewerFile(null);
                        onOpenExtensionEditor(extId);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-indigo-700 text-white hover:bg-indigo-800 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Editar no Navegador de Extensões</span>
                    </button>
                  )}
                {viewerFile.subcollectionFolderPath && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewerFile.subcollectionFolderPath!;
                      setViewerFile(null);
                      navigateTo(target);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>Abrir subcoleções</span>
                  </button>
                )}
              </div>
            </div>

            {/* Plain-Text Content Area */}
            <div className="flex-1 overflow-auto bg-white dark:bg-[#090d14] font-mono text-xs leading-relaxed p-3">
              {viewerLines.map((line, idx) => {
                const match =
                  viewerSearch.trim() !== '' &&
                  line.toLowerCase().includes(viewerSearch.trim().toLowerCase());
                return (
                  <div
                    key={idx}
                    className={`flex items-start gap-3 px-2 py-0.5 rounded ${
                      match ? 'bg-amber-100/80 dark:bg-amber-950/50' : ''
                    }`}
                  >
                    {viewerLineNumbers && (
                      <span className="w-10 text-right select-none text-slate-400 dark:text-slate-600 tabular-nums shrink-0">
                        {idx + 1}
                      </span>
                    )}
                    <span
                      className={`text-slate-800 dark:text-slate-200 flex-1 ${
                        viewerWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'
                      }`}
                    >
                      {line || ' '}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
