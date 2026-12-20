import React from 'react';
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Database,
  Download,
  Folder,
  FolderCog,
  FolderOpen,
  HardDrive,
  Home,
  LayoutGrid,
  List,
  Power,
  Save,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { downloadJsonAsTextFile } from '../lib/databaseBackupService';
import {
  EDITABLE_APP_FILE_CLASSIFICATION,
  EDITABLE_APP_MIME_TYPE,
  FOLDER_EXTENSIONS_COLLECTION_TYPE_LABEL,
  FOLDER_EXTENSIONS_CONTAINER_TYPE_LABEL,
  FOLDER_SYSTEM_TYPE_LABEL,
  formatFileByteSize,
  normalizeExplorerPath,
} from '../lib/databaseFileSystem';
import {
  EXTENSION_CATEGORY_LABELS,
  sanitizeExtensionSettings,
  type SiteExtensionsState,
} from '../lib/extensionsService';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import type {
  ResolvedWikiExtension,
  WikiExtensionCategory,
  WikiExtensionSettings,
  WikiPage,
} from '../types/wiki';
import {
  type ExtensionDraftValue,
  ExtensionSettingsForm,
} from './ExtensionSettingsForm';

interface ExtensionsFileExplorerProps {
  extensionsState: SiteExtensionsState;
  drafts: Record<string, ExtensionDraftValue>;
  isBureaucrat: boolean;
  busyKey: string | null;
  downloadingBundle: boolean;
  focusExtensionId?: string | null;
  onClearFocusExtensionId?: () => void;
  onToggleExtension: (ext: ResolvedWikiExtension) => Promise<void> | void;
  onUpdateDraftSetting: (
    ext: ResolvedWikiExtension,
    key: keyof WikiExtensionSettings,
    value: boolean | number | string
  ) => void;
  onApplyDraft: (
    ext: ResolvedWikiExtension,
    nextEnabled: boolean,
    nextSettings: WikiExtensionSettings
  ) => void;
  onSaveExtension: (ext: ResolvedWikiExtension) => Promise<void> | void;
  onApplyJsonAndSave: (
    ext: ResolvedWikiExtension,
    nextEnabled: boolean,
    nextSettings: WikiExtensionSettings
  ) => Promise<void> | void;
  onDiscardDraft: (ext: ResolvedWikiExtension) => void;
  onDownloadBrowserExtension: () => Promise<void> | void;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
  existingPages?: WikiPage[];
  siteTitle?: string;
}

type ExplorerViewMode = 'details' | 'icons';
type SortField = 'name' | 'classification' | 'category' | 'status' | 'size' | 'modified';
type SortDirection = 'asc' | 'desc';
type SearchScope = 'folder' | 'global';
type ModalTab = 'visual' | 'json';

interface VirtualExtFolder {
  path: string;
  parentPath: string | null;
  name: string;
  typeLabel: string;
  description: string;
  isSystem?: boolean;
  childFolderPaths: string[];
}

interface ExtensionAppFile {
  ext: ResolvedWikiExtension;
  draft: ExtensionDraftValue;
  dirty: boolean;
  path: string;
  parentPath: '/sistema/extensoes/extensions';
  fileName: string;
  classification: typeof EDITABLE_APP_FILE_CLASSIFICATION;
  mimeType: typeof EDITABLE_APP_MIME_TYPE;
  categoryLabel: string;
  jsonContent: string;
  sizeBytes: number;
  modifiedMs: number;
}

const SYSTEM_ROOT_PATH = '/';
const SYSTEM_DIR_PATH = '/sistema';
const EXT_CONTAINER_PATH = '/sistema/extensoes';
const EXT_COLLECTION_PATH = '/sistema/extensoes/extensions';

function areSettingsEqual(a: WikiExtensionSettings, b: WikiExtensionSettings): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<
    keyof WikiExtensionSettings
  >;
  for (const key of keys) {
    if (a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

function measureUtf8Bytes(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

function serializeExtensionAsEditableAppJson(
  ext: ResolvedWikiExtension,
  draft: ExtensionDraftValue
): string {
  const payload = {
    id: ext.id,
    classification: EDITABLE_APP_FILE_CLASSIFICATION,
    mimeType: EDITABLE_APP_MIME_TYPE,
    explorerPath: `${EXT_COLLECTION_PATH}/${ext.id}.json`,
    firestorePath: `extensions/${ext.id}`,
    name: ext.name,
    description: ext.description,
    category: ext.category,
    enabled: draft.enabled,
    persisted: ext.persisted,
    settings: draft.settings,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

function getTreeDepthPaddingClass(depth: number): string {
  if (depth === 0) return 'pl-1.5';
  if (depth === 1) return 'pl-4';
  if (depth === 2) return 'pl-7';
  return 'pl-10';
}

function getExtParentPath(path: string): string | null {
  if (path === SYSTEM_ROOT_PATH) return null;
  if (path === SYSTEM_DIR_PATH) return SYSTEM_ROOT_PATH;
  if (path === EXT_CONTAINER_PATH) return SYSTEM_DIR_PATH;
  if (path === EXT_COLLECTION_PATH) return EXT_CONTAINER_PATH;
  return EXT_COLLECTION_PATH;
}

export const ExtensionsFileExplorer: React.FC<ExtensionsFileExplorerProps> = ({
  extensionsState,
  drafts,
  isBureaucrat,
  busyKey,
  downloadingBundle,
  focusExtensionId,
  onClearFocusExtensionId,
  onToggleExtension,
  onUpdateDraftSetting,
  onApplyDraft,
  onSaveExtension,
  onApplyJsonAndSave,
  onDiscardDraft,
  onDownloadBrowserExtension,
  onFeedback,
  onError,
  existingPages = [],
  siteTitle,
}) => {
  const [history, setHistory] = React.useState<string[]>([EXT_COLLECTION_PATH]);
  const [historyIndex, setHistoryIndex] = React.useState(0);
  const currentPath = history[historyIndex] ?? EXT_COLLECTION_PATH;

  const [viewMode, setViewMode] = React.useState<ExplorerViewMode>('details');
  const [sortField, setSortField] = React.useState<SortField>('name');
  const [sortDirection, setSortDirection] = React.useState<SortDirection>('asc');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchScope, setSearchScope] = React.useState<SearchScope>('folder');
  const [categoryFilter, setCategoryFilter] = React.useState<'all' | WikiExtensionCategory>('all');

  const [editingPath, setEditingPath] = React.useState(false);
  const [pathInput, setPathInput] = React.useState(EXT_COLLECTION_PATH);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  const [expandedTreeFolders, setExpandedTreeFolders] = React.useState<Set<string>>(
    () =>
      new Set([
        SYSTEM_ROOT_PATH,
        SYSTEM_DIR_PATH,
        EXT_CONTAINER_PATH,
        EXT_COLLECTION_PATH,
      ])
  );

  const [selectedEntryPath, setSelectedEntryPath] = React.useState<string | null>(null);
  const [openedExtId, setOpenedExtId] = React.useState<string | null>(null);
  const [modalTab, setModalTab] = React.useState<ModalTab>('visual');
  const [jsonEditorText, setJsonEditorText] = React.useState('');
  const [jsonParseError, setJsonParseError] = React.useState<string | null>(null);

  const virtualFolders = React.useMemo<Record<string, VirtualExtFolder>>(
    () => ({
      [SYSTEM_ROOT_PATH]: {
        path: SYSTEM_ROOT_PATH,
        parentPath: null,
        name: 'Meu Sistema',
        typeLabel: 'Pasta Raiz (Sistema)',
        description: 'Diretório raiz do sistema operacional da Wiki.',
        isSystem: true,
        childFolderPaths: [SYSTEM_DIR_PATH],
      },
      [SYSTEM_DIR_PATH]: {
        path: SYSTEM_DIR_PATH,
        parentPath: SYSTEM_ROOT_PATH,
        name: 'sistema',
        typeLabel: FOLDER_SYSTEM_TYPE_LABEL,
        description: 'Pasta principal chamada sistema contendo a pasta de extensões.',
        isSystem: true,
        childFolderPaths: [EXT_CONTAINER_PATH],
      },
      [EXT_CONTAINER_PATH]: {
        path: EXT_CONTAINER_PATH,
        parentPath: SYSTEM_DIR_PATH,
        name: 'extensoes',
        typeLabel: FOLDER_EXTENSIONS_CONTAINER_TYPE_LABEL,
        description: 'Pasta de extensões dentro da pasta principal sistema.',
        isSystem: true,
        childFolderPaths: [EXT_COLLECTION_PATH],
      },
      [EXT_COLLECTION_PATH]: {
        path: EXT_COLLECTION_PATH,
        parentPath: EXT_CONTAINER_PATH,
        name: 'extensions',
        typeLabel: `${FOLDER_EXTENSIONS_COLLECTION_TYPE_LABEL} · ${extensionsState.list.length} aplicações`,
        description:
          'Pasta das extensões contendo todas as aplicações editáveis (.json) carregadas pela Wiki.',
        isSystem: true,
        childFolderPaths: [],
      },
    }),
    [extensionsState.list.length]
  );

  const appFiles = React.useMemo<ExtensionAppFile[]>(() => {
    return extensionsState.list.map((ext) => {
      const draft: ExtensionDraftValue = drafts[ext.id] ?? {
        enabled: ext.enabled,
        settings: { ...ext.settings },
      };
      const dirty =
        draft.enabled !== ext.enabled || !areSettingsEqual(draft.settings, ext.settings);
      const jsonContent = serializeExtensionAsEditableAppJson(ext, draft);
      return {
        ext,
        draft,
        dirty,
        path: `${EXT_COLLECTION_PATH}/${ext.id}.json`,
        parentPath: EXT_COLLECTION_PATH,
        fileName: `${ext.id}.json`,
        classification: EDITABLE_APP_FILE_CLASSIFICATION,
        mimeType: EDITABLE_APP_MIME_TYPE,
        categoryLabel: EXTENSION_CATEGORY_LABELS[ext.category],
        jsonContent,
        sizeBytes: measureUtf8Bytes(jsonContent),
        modifiedMs: ext.updatedAt ? ext.updatedAt.toMillis() : 0,
      };
    });
  }, [extensionsState.list, drafts]);

  const appFilesByPath = React.useMemo(() => {
    const map = new Map<string, ExtensionAppFile>();
    for (const item of appFiles) {
      map.set(item.path, item);
    }
    return map;
  }, [appFiles]);

  const appFilesById = React.useMemo(() => {
    const map = new Map<string, ExtensionAppFile>();
    for (const item of appFiles) {
      map.set(item.ext.id, item);
    }
    return map;
  }, [appFiles]);

  const totalBytesAllApps = React.useMemo(
    () => appFiles.reduce((sum, item) => sum + item.sizeBytes, 0),
    [appFiles]
  );

  const navigateTo = React.useCallback(
    (targetPath: string) => {
      const norm = normalizeExplorerPath(targetPath);
      if (!virtualFolders[norm]) {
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

      setExpandedTreeFolders((prev) => {
        const next = new Set(prev);
        let cursor: string | null = norm;
        while (cursor) {
          next.add(cursor);
          cursor = getExtParentPath(cursor);
        }
        return next;
      });
    },
    [virtualFolders, historyIndex, onError]
  );

  React.useEffect(() => {
    setPathInput(currentPath);
  }, [currentPath]);

  const openApplicationModal = React.useCallback(
    (item: ExtensionAppFile, initialTab: ModalTab = 'visual') => {
      setOpenedExtId(item.ext.id);
      setModalTab(initialTab);
      setJsonEditorText(item.jsonContent);
      setJsonParseError(null);
    },
    []
  );

  // Jump directly to a specific extension when requested from Database & Explorer
  React.useEffect(() => {
    if (!focusExtensionId) return;
    const match = appFilesById.get(focusExtensionId);
    if (match) {
      navigateTo(EXT_COLLECTION_PATH);
      setSelectedEntryPath(match.path);
      openApplicationModal(match, 'visual');
    }
    onClearFocusExtensionId?.();
  }, [focusExtensionId, appFilesById, navigateTo, openApplicationModal, onClearFocusExtensionId]);

  const openedAppFile = openedExtId ? appFilesById.get(openedExtId) ?? null : null;

  // Keep JSON editor synced when switching back from visual edits or after save if no parse error
  React.useEffect(() => {
    if (!openedAppFile || modalTab !== 'visual') return;
    setJsonEditorText(openedAppFile.jsonContent);
    setJsonParseError(null);
  }, [openedAppFile, modalTab]);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;
  const parentPath = getExtParentPath(currentPath);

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

  const currentFolder = virtualFolders[currentPath] ?? virtualFolders[EXT_COLLECTION_PATH];

  const { displayedFolders, displayedFiles } = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isSearchingGlobal = q !== '' && searchScope === 'global';

    const baseFolders: VirtualExtFolder[] = isSearchingGlobal
      ? Object.values(virtualFolders).filter(
          (f) =>
            f.path !== SYSTEM_ROOT_PATH &&
            (f.name.toLowerCase().includes(q) ||
              f.path.toLowerCase().includes(q) ||
              f.typeLabel.toLowerCase().includes(q) ||
              f.description.toLowerCase().includes(q))
        )
      : (currentFolder?.childFolderPaths ?? [])
          .map((p) => virtualFolders[p])
          .filter((f): f is VirtualExtFolder => Boolean(f))
          .filter(
            (f) =>
              !q ||
              f.name.toLowerCase().includes(q) ||
              f.typeLabel.toLowerCase().includes(q) ||
              f.description.toLowerCase().includes(q)
          );

    const shouldShowFiles = currentPath === EXT_COLLECTION_PATH || isSearchingGlobal;
    const baseFiles: ExtensionAppFile[] = shouldShowFiles
      ? appFiles.filter((item) => {
          if (categoryFilter !== 'all' && item.ext.category !== categoryFilter) return false;
          if (!q) return true;
          return (
            item.fileName.toLowerCase().includes(q) ||
            item.ext.id.toLowerCase().includes(q) ||
            item.ext.name.toLowerCase().includes(q) ||
            item.ext.description.toLowerCase().includes(q) ||
            item.categoryLabel.toLowerCase().includes(q) ||
            item.classification.toLowerCase().includes(q)
          );
        })
      : [];

    const dirMult = sortDirection === 'asc' ? 1 : -1;

    const sortedFolders = [...baseFolders].sort((a, b) => {
      if (sortField === 'classification') {
        const cmp = a.typeLabel.localeCompare(b.typeLabel, 'pt-BR');
        return (cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'pt-BR')) * dirMult;
      }
      if (sortField === 'size') {
        return a.name.localeCompare(b.name, 'pt-BR') * dirMult;
      }
      return a.name.localeCompare(b.name, 'pt-BR') * dirMult;
    });

    const sortedFiles = [...baseFiles].sort((a, b) => {
      if (sortField === 'name') {
        return a.fileName.localeCompare(b.fileName, 'en-US') * dirMult;
      }
      if (sortField === 'classification') {
        const cmp = a.classification.localeCompare(b.classification, 'pt-BR');
        return (cmp !== 0 ? cmp : a.fileName.localeCompare(b.fileName, 'en-US')) * dirMult;
      }
      if (sortField === 'category') {
        const cmp = a.categoryLabel.localeCompare(b.categoryLabel, 'pt-BR');
        return (cmp !== 0 ? cmp : a.fileName.localeCompare(b.fileName, 'en-US')) * dirMult;
      }
      if (sortField === 'status') {
        const valA = a.draft.enabled ? 1 : 0;
        const valB = b.draft.enabled ? 1 : 0;
        const cmp = valA - valB;
        return (cmp !== 0 ? cmp : a.fileName.localeCompare(b.fileName, 'en-US')) * dirMult;
      }
      if (sortField === 'size') {
        const cmp = a.sizeBytes - b.sizeBytes;
        return (cmp !== 0 ? cmp : a.fileName.localeCompare(b.fileName, 'en-US')) * dirMult;
      }
      const cmp = a.modifiedMs - b.modifiedMs;
      return (cmp !== 0 ? cmp : a.fileName.localeCompare(b.fileName, 'en-US')) * dirMult;
    });

    return { displayedFolders: sortedFolders, displayedFiles: sortedFiles };
  }, [
    virtualFolders,
    currentFolder,
    currentPath,
    appFiles,
    searchQuery,
    searchScope,
    categoryFilter,
    sortField,
    sortDirection,
  ]);

  const orderedVisiblePaths = React.useMemo(
    () => [
      ...displayedFolders.map((f) => f.path),
      ...displayedFiles.map((f) => f.path),
    ],
    [displayedFolders, displayedFiles]
  );

  const selectedFolder =
    selectedEntryPath && virtualFolders[selectedEntryPath]
      ? virtualFolders[selectedEntryPath]
      : null;
  const selectedAppFile =
    selectedEntryPath && appFilesByPath.has(selectedEntryPath)
      ? appFilesByPath.get(selectedEntryPath)!
      : null;

  const breadcrumbs = React.useMemo(() => {
    const crumbs: Array<{ label: string; path: string }> = [
      { label: 'Meu Sistema', path: SYSTEM_ROOT_PATH },
    ];
    if (currentPath === SYSTEM_ROOT_PATH) return crumbs;
    if (currentPath.startsWith(SYSTEM_DIR_PATH)) {
      crumbs.push({ label: 'sistema', path: SYSTEM_DIR_PATH });
    }
    if (currentPath.startsWith(EXT_CONTAINER_PATH)) {
      crumbs.push({ label: 'extensoes', path: EXT_CONTAINER_PATH });
    }
    if (currentPath === EXT_COLLECTION_PATH) {
      crumbs.push({ label: 'extensions', path: EXT_COLLECTION_PATH });
    }
    return crumbs;
  }, [currentPath]);

  const handleSortColumn = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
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

  const handleDownloadExtensionFile = (item: ExtensionAppFile) => {
    const size = downloadJsonAsTextFile(item.jsonContent, item.fileName);
    onFeedback(
      `Aplicação editável "${item.fileName}" (${formatFileByteSize(size)}) baixada.`
    );
  };

  const handleExportExtensionsFolderBundle = () => {
    const payload = {
      classification: EDITABLE_APP_FILE_CLASSIFICATION,
      mimeType: EDITABLE_APP_MIME_TYPE,
      folderPath: EXT_COLLECTION_PATH,
      folderType: FOLDER_EXTENSIONS_COLLECTION_TYPE_LABEL,
      exportedAt: new Date().toISOString(),
      applicationsCount: appFiles.length,
      applications: appFiles.map((item) => ({
        file: item.fileName,
        explorerPath: item.path,
        firestorePath: `extensions/${item.ext.id}`,
        classification: item.classification,
        mimeType: item.mimeType,
        enabled: item.draft.enabled,
        persisted: item.ext.persisted,
        settings: item.draft.settings,
      })),
    };
    const text = `${JSON.stringify(payload, null, 2)}\n`;
    const size = downloadJsonAsTextFile(text, 'sistema-extensoes-extensions.json');
    onFeedback(
      `Pasta "${EXT_COLLECTION_PATH}" (${appFiles.length} aplicações editáveis · ${formatFileByteSize(
        size
      )}) exportada.`
    );
  };

  const handlePathFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeExplorerPath(pathInput);
    if (virtualFolders[cleaned]) {
      navigateTo(cleaned);
      return;
    }

    const normalizedWithJson = cleaned.endsWith('.json') ? cleaned : `${cleaned}.json`;
    const directFile =
      appFilesByPath.get(cleaned) ??
      appFilesByPath.get(normalizedWithJson) ??
      appFilesById.get(cleaned.replace(/^\//, '').replace(/\.json$/i, ''));

    if (directFile) {
      navigateTo(EXT_COLLECTION_PATH);
      setSelectedEntryPath(directFile.path);
      openApplicationModal(directFile, 'visual');
      return;
    }

    navigateTo(cleaned);
  };

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editingPath || openedExtId) return;
    if (e.key === 'Backspace' && parentPath) {
      e.preventDefault();
      handleGoUp();
      return;
    }
    if (e.key === 'Enter') {
      if (selectedFolder) {
        e.preventDefault();
        navigateTo(selectedFolder.path);
        return;
      }
      if (selectedAppFile) {
        e.preventDefault();
        openApplicationModal(selectedAppFile, 'visual');
        return;
      }
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (orderedVisiblePaths.length === 0) return;
      e.preventDefault();
      const idx = selectedEntryPath ? orderedVisiblePaths.indexOf(selectedEntryPath) : -1;
      const nextIdx =
        e.key === 'ArrowDown'
          ? Math.min(orderedVisiblePaths.length - 1, idx + 1)
          : Math.max(0, idx <= 0 ? 0 : idx - 1);
      setSelectedEntryPath(orderedVisiblePaths[nextIdx]);
    }
  };

  const parseJsonEditorPayload = (
    item: ExtensionAppFile
  ): { enabled: boolean; settings: WikiExtensionSettings } | null => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonEditorText);
    } catch (err) {
      setJsonParseError(
        err instanceof Error ? `JSON inválido: ${err.message}` : 'JSON inválido.'
      );
      return null;
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setJsonParseError('O arquivo JSON deve conter um objeto raiz válido.');
      return null;
    }

    const obj = parsed as Record<string, unknown>;
    if (typeof obj.id === 'string' && obj.id !== item.ext.id) {
      setJsonParseError(
        `O campo "id" ("${obj.id}") não pode divergir da extensão "${item.ext.id}".`
      );
      return null;
    }

    const nextEnabled =
      typeof obj.enabled === 'boolean' ? obj.enabled : item.draft.enabled;
    const rawSettings =
      obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
        ? (obj.settings as WikiExtensionSettings)
        : item.draft.settings;

    const sanitizedSettings = sanitizeExtensionSettings(item.ext.id, rawSettings);
    setJsonParseError(null);
    return { enabled: nextEnabled, settings: sanitizedSettings };
  };

  const handleApplyJsonToDraft = (item: ExtensionAppFile) => {
    const parsed = parseJsonEditorPayload(item);
    if (!parsed) return;
    onApplyDraft(item.ext, parsed.enabled, parsed.settings);
    const updatedJson = serializeExtensionAsEditableAppJson(item.ext, parsed);
    setJsonEditorText(updatedJson);
    onFeedback(
      `Alterações JSON aplicadas ao rascunho de "${item.ext.name}". Clique em "Salvar no Firebase" para persistir.`
    );
  };

  const handleSaveJsonToFirebase = async (item: ExtensionAppFile) => {
    const parsed = parseJsonEditorPayload(item);
    if (!parsed) return;
    await onApplyJsonAndSave(item.ext, parsed.enabled, parsed.settings);
    const updatedJson = serializeExtensionAsEditableAppJson(item.ext, parsed);
    setJsonEditorText(updatedJson);
  };

  const renderSidebarBranch = (folderPath: string, depth: number) => {
    const folder = virtualFolders[folderPath];
    if (!folder) return null;

    const isExpanded = expandedTreeFolders.has(folder.path);
    const isActive = currentPath === folder.path;
    const hasSubfolders = folder.childFolderPaths.length > 0;
    const isCollectionFolder = folder.path === EXT_COLLECTION_PATH;

    return (
      <div key={folder.path}>
        <div
          onClick={() => navigateTo(folder.path)}
          className={`group flex items-center gap-1 pr-2 py-1 rounded-md text-xs transition-colors cursor-pointer ${getTreeDepthPaddingClass(
            depth
          )} ${
            isActive
              ? 'bg-blue-600 text-white font-medium'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
          }`}
        >
          <button
            type="button"
            aria-label={isExpanded ? `Recolher ${folder.name}` : `Expandir ${folder.name}`}
            onClick={(e) => {
              e.stopPropagation();
              if (hasSubfolders) toggleTreeExpand(folder.path);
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

          {folder.path === SYSTEM_DIR_PATH || folder.path === EXT_CONTAINER_PATH ? (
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
              isActive ? 'text-white/90 bg-white/15' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isCollectionFolder ? appFiles.length : appFiles.length}
          </span>
        </div>

        {hasSubfolders && isExpanded && (
          <div>
            {folder.childFolderPaths.map((subPath) => renderSidebarBranch(subPath, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0f1623] shadow-xs">
      {/* OS Title Bar */}
      <div className="px-4 py-2.5 bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4 text-indigo-300" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs sm:text-sm font-semibold text-white truncate">
                Navegador de Arquivos de Extensões (/sistema/extensoes/extensions)
              </h2>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-950/90 border border-indigo-700/80 text-indigo-200 whitespace-nowrap">
                Extensões = {EDITABLE_APP_FILE_CLASSIFICATION}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Pasta das extensões alocada dentro de extensoes, dentro da pasta principal sistema.
            </p>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-300 shrink-0">
          <span>
            3 pastas · {appFiles.length} aplicações ({formatFileByteSize(totalBytesAllApps)})
          </span>
        </div>
      </div>

      {/* OS Navigation, Breadcrumb & Filter Toolbar */}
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
            disabled={!parentPath}
            title="Subir um nível (Backspace)"
            aria-label="Subir um nível de pasta"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigateTo(SYSTEM_DIR_PATH)}
            disabled={currentPath === SYSTEM_DIR_PATH}
            title="Ir para pasta principal (/sistema)"
            aria-label="Ir para pasta principal sistema"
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
                placeholder="/sistema/extensoes/extensions"
                className="w-full px-2.5 py-1 text-xs font-mono rounded-md border border-blue-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            </form>
          ) : (
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs overflow-x-auto">
              <FolderCog className="w-3.5 h-3.5 text-indigo-500 shrink-0 mr-1" />
              <div className="flex items-center gap-0.5 flex-1 min-w-0 overflow-x-auto">
                {breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={crumb.path}>
                    {idx > 0 && <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />}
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
                onClick={() => void handleCopyText(currentPath, 'ext-path', 'Caminho')}
                className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
                title="Copiar caminho"
                aria-label="Copiar caminho atual"
              >
                {copiedKey === 'ext-path' ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Search + Scope + Category */}
        <div className="flex flex-wrap items-center gap-1.5 w-full xl:w-auto">
          <div className="relative flex-1 sm:w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                searchScope === 'global' ? 'Buscar em /sistema...' : 'Filtrar nesta pasta...'
              }
              className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
            />
          </div>

          <select
            aria-label="Escopo da busca de extensões"
            value={searchScope}
            onChange={(e) => setSearchScope(e.target.value as SearchScope)}
            className="px-2 py-1 text-[11px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="folder">Pasta atual</option>
            <option value="global">Todo sistema</option>
          </select>

          <select
            aria-label="Filtrar categoria de extensão"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | WikiExtensionCategory)}
            className="px-2 py-1 text-[11px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="all">Todas categorias</option>
            {(Object.keys(EXTENSION_CATEGORY_LABELS) as WikiExtensionCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {EXTENSION_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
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
        <div className="flex flex-wrap items-center gap-1.5">
          {selectedFolder ? (
            <>
              <button
                type="button"
                onClick={() => navigateTo(selectedFolder.path)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
              >
                <FolderOpen className="w-3 h-3" />
                <span>Abrir pasta</span>
              </button>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                {selectedFolder.name} · {selectedFolder.typeLabel}
              </span>
            </>
          ) : selectedAppFile ? (
            <>
              <button
                type="button"
                onClick={() => openApplicationModal(selectedAppFile, 'visual')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-indigo-700 text-white hover:bg-indigo-800 cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Abrir / Editar aplicação</span>
              </button>

              <button
                type="button"
                disabled={
                  !isBureaucrat ||
                  busyKey === `ext:${selectedAppFile.ext.id}` ||
                  busyKey === `save:${selectedAppFile.ext.id}`
                }
                onClick={() => void onToggleExtension(selectedAppFile.ext)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  selectedAppFile.draft.enabled
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100'
                    : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                }`}
              >
                <Power className="w-3 h-3" />
                <span>{selectedAppFile.draft.enabled ? 'Desativar' : 'Ativar'}</span>
              </button>

              <button
                type="button"
                onClick={() => openApplicationModal(selectedAppFile, 'json')}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Code2 className="w-3 h-3" />
                <span>Editar JSON</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleCopyText(
                    selectedAppFile.jsonContent,
                    `app:${selectedAppFile.ext.id}`,
                    selectedAppFile.fileName
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>Copiar JSON</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadExtensionFile(selectedAppFile)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Baixar .json</span>
              </button>
            </>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Clique para selecionar · Duplo clique para abrir pasta ou editar aplicação
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportExtensionsFolderBundle}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3 h-3" />
          <span>Exportar pasta (extensions) como JSON texto</span>
        </button>
      </div>

      {/* Main Split OS Explorer Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[440px] max-h-[580px]">
        {/* Left Folder Tree */}
        <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] overflow-y-auto p-2 space-y-2 max-h-56 lg:max-h-[580px]">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Árvore do Sistema
          </div>
          {renderSidebarBranch(SYSTEM_ROOT_PATH, 0)}

          <div className="mt-3 mx-1 p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f1623] text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <AppWindow className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Hierarquia do Sistema</span>
            </div>
            <div className="font-mono text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
              /sistema → /extensoes → /extensions
            </div>
            <p className="text-[10px] leading-snug">
              Todas as extensões estão classificadas como{' '}
              <strong className="text-slate-700 dark:text-slate-300">
                {EDITABLE_APP_FILE_CLASSIFICATION}
              </strong>
              .
            </p>
          </div>
        </aside>

        {/* Right File & Folder View */}
        <div
          tabIndex={0}
          onKeyDown={handleCanvasKeyDown}
          className="lg:col-span-8 xl:col-span-9 overflow-y-auto focus:outline-none bg-white dark:bg-[#0f1623]"
        >
          {displayedFolders.length === 0 && displayedFiles.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Nenhuma pasta ou aplicação editável corresponde ao filtro atual.
              </div>
              {(searchQuery.trim() || categoryFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('all');
                  }}
                  className="px-3 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Limpar filtros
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
                      onClick={() => handleSortColumn('classification')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <span>Classificação</span>
                      {sortField === 'classification' && (
                        <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                      )}
                    </button>
                  </th>
                  <th className="py-2 px-3">
                    <button
                      type="button"
                      onClick={() => handleSortColumn('category')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <span>Categoria</span>
                      {sortField === 'category' && (
                        <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                      )}
                    </button>
                  </th>
                  <th className="py-2 px-3">
                    <button
                      type="button"
                      onClick={() => handleSortColumn('status')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <span>Estado</span>
                      {sortField === 'status' && (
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
                      <span>Modificado</span>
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
                      onDoubleClick={() => navigateTo(folder.path)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/40'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {folder.path === EXT_COLLECTION_PATH ? (
                            <Folder className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                          ) : (
                            <FolderCog className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                              {folder.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-md">
                              {folder.description}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {folder.typeLabel}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                        Sistema
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                        Diretório
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {appFiles.length} arq. ({formatFileByteSize(totalBytesAllApps)})
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        —
                      </td>
                    </tr>
                  );
                })}

                {displayedFiles.map((item) => {
                  const isSelected = selectedEntryPath === item.path;
                  return (
                    <tr
                      key={item.path}
                      onClick={() => setSelectedEntryPath(item.path)}
                      onDoubleClick={() => openApplicationModal(item, 'visual')}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/40'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AppWindow className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                              <span>{item.fileName}</span>
                              {item.dirty && (
                                <span className="text-[10px] px-1 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                  não salvo
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-md">
                              {item.ext.name}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300 font-medium">
                          <span>{item.classification}</span>
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {item.categoryLabel}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              item.draft.enabled
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                item.draft.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            <span>{item.draft.enabled ? 'Ativa' : 'Desativada'}</span>
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {item.ext.persisted ? '· Firebase' : '· Padrão'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatFileByteSize(item.sizeBytes)}
                      </td>
                      <td
                        className="py-2 px-3 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap"
                        title={item.ext.updatedAt ? formatAbsoluteTime(item.ext.updatedAt) : undefined}
                      >
                        {item.ext.updatedAt ? formatRelativeTime(item.ext.updatedAt) : 'Padrão'}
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
                    onDoubleClick={() => navigateTo(folder.path)}
                    className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/50 flex items-center justify-center mb-2">
                      {folder.path === EXT_COLLECTION_PATH ? (
                        <Folder className="w-6 h-6 text-amber-500 dark:text-amber-400" />
                      ) : (
                        <FolderCog className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                      )}
                    </div>
                    <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 truncate w-full">
                      {folder.name}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                      {folder.typeLabel}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400">
                      {appFiles.length} apps
                    </span>
                  </button>
                );
              })}

              {displayedFiles.map((item) => {
                const isSelected = selectedEntryPath === item.path;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => setSelectedEntryPath(item.path)}
                    onDoubleClick={() => openApplicationModal(item, 'visual')}
                    className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/50 flex items-center justify-center mb-2 relative">
                      <AppWindow className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                      <span className="absolute -bottom-1 -right-1 px-1 py-px text-[8px] font-mono font-bold rounded bg-indigo-700 text-white">
                        APP
                      </span>
                      <span
                        title={item.draft.enabled ? 'Ativa' : 'Desativada'}
                        className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border border-white dark:border-slate-900 ${
                          item.draft.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                    </div>
                    <span className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 truncate w-full">
                      {item.fileName}
                    </span>
                    <span className="text-[10px] text-indigo-700 dark:text-indigo-300 mt-0.5 truncate w-full">
                      {item.classification}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400">
                      {item.draft.enabled ? 'Ativa' : 'Desativada'} ·{' '}
                      {formatFileByteSize(item.sizeBytes)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* OS Explorer Status Bar */}
      <div className="px-4 py-1.5 bg-slate-50 dark:bg-[#0b0f17] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            {displayedFolders.length + displayedFiles.length} itens exibidos (
            {displayedFolders.length} pastas, {displayedFiles.length} aplicações editáveis)
          </span>
          {selectedAppFile && (
            <span className="text-slate-700 dark:text-slate-200">
              Selecionado: {selectedAppFile.fileName} ({selectedAppFile.classification} ·{' '}
              {formatFileByteSize(selectedAppFile.sizeBytes)})
            </span>
          )}
          {selectedFolder && (
            <span className="text-slate-700 dark:text-slate-200">
              Selecionado: {selectedFolder.name} ({selectedFolder.typeLabel})
            </span>
          )}
        </div>
        <div>
          <span>Caminho: {currentPath}</span>
        </div>
      </div>

      {/* Editable Application Modal */}
      {openedAppFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Editar aplicação ${openedAppFile.fileName}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/60 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f1623] overflow-hidden shadow-xl">
            {/* Modal Title Bar */}
            <div className="px-4 py-3 bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <AppWindow className="w-4 h-4 text-indigo-300 shrink-0" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs sm:text-sm font-semibold text-white truncate">
                      {openedAppFile.fileName}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-900/90 text-indigo-200 border border-indigo-700">
                      {openedAppFile.classification}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      {openedAppFile.ext.persisted ? 'Firebase' : 'Padrão local'}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    {openedAppFile.path} · Firestore: extensions/{openedAppFile.ext.id}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={openedAppFile.draft.enabled}
                  disabled={
                    !isBureaucrat ||
                    busyKey === `ext:${openedAppFile.ext.id}` ||
                    busyKey === `save:${openedAppFile.ext.id}`
                  }
                  onClick={() => void onToggleExtension(openedAppFile.ext)}
                  className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                    openedAppFile.draft.enabled
                      ? 'border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      openedAppFile.draft.enabled ? 'bg-emerald-200' : 'bg-slate-400'
                    }`}
                  />
                  <span>{openedAppFile.draft.enabled ? 'Ativa' : 'Desativada'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenedExtId(null)}
                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  aria-label="Fechar editor da aplicação"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Subheader: Summary & Tabs */}
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {openedAppFile.ext.name}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {openedAppFile.ext.description}
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalTab('visual')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    modalTab === 'visual'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Configuração Visual</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setJsonEditorText(openedAppFile.jsonContent);
                    setJsonParseError(null);
                    setModalTab('json');
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    modalTab === 'json'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>JSON Editável</span>
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {modalTab === 'visual' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-500 dark:text-slate-400 pb-2 border-b border-slate-200/70 dark:border-slate-800">
                    <span>Categoria: {openedAppFile.categoryLabel}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Database className="w-3 h-3" />
                      <span>
                        {openedAppFile.ext.persisted
                          ? 'Persistida no Firebase'
                          : 'Padrão local (ainda não fixada)'}
                      </span>
                    </span>
                  </div>

                  <ExtensionSettingsForm
                    ext={openedAppFile.ext}
                    draft={openedAppFile.draft}
                    isBureaucrat={isBureaucrat}
                    isBusy={
                      busyKey === `ext:${openedAppFile.ext.id}` ||
                      busyKey === `save:${openedAppFile.ext.id}`
                    }
                    idPrefix="explorer-modal"
                    onUpdateSetting={(key, value) =>
                      onUpdateDraftSetting(openedAppFile.ext, key, value)
                    }
                    onDownloadBrowserExtension={onDownloadBrowserExtension}
                    downloadingBundle={downloadingBundle}
                    onError={onError}
                    existingPages={existingPages}
                    siteTitle={siteTitle}
                  />

                  {openedAppFile.ext.id !== 'anti-chatbot-shield' &&
                    openedAppFile.ext.id !== 'image-upload' &&
                    openedAppFile.ext.id !== 'seo-search-robots' &&
                    Object.keys(openedAppFile.ext.settings).length === 0 && (
                      <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] text-xs text-slate-600 dark:text-slate-400">
                        Esta extensão é controlada diretamente pela chave{' '}
                        <strong>Ativa / Desativada</strong> no topo ou pelo editor{' '}
                        <strong>JSON Editável</strong>.
                      </div>
                    )}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Edite diretamente o manifesto JSON desta aplicação editável (
                    <code className="font-mono">enabled</code> e{' '}
                    <code className="font-mono">settings</code>). Configurações são validadas pelo
                    esquema oficial antes de salvar no Firestore.
                  </p>

                  {jsonParseError && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300"
                    >
                      {jsonParseError}
                    </div>
                  )}

                  <textarea
                    aria-label="Código JSON editável da extensão"
                    rows={16}
                    readOnly={!isBureaucrat}
                    value={jsonEditorText}
                    onChange={(e) => {
                      setJsonEditorText(e.target.value);
                      if (jsonParseError) setJsonParseError(null);
                    }}
                    spellCheck={false}
                    className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed focus:outline-none focus:border-blue-500"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(
                          jsonEditorText,
                          `modal-json:${openedAppFile.ext.id}`,
                          openedAppFile.fileName
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar JSON</span>
                    </button>

                    {isBureaucrat && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleApplyJsonToDraft(openedAppFile)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Aplicar JSON no rascunho
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `save:${openedAppFile.ext.id}`}
                          onClick={() => void handleSaveJsonToFirebase(openedAppFile)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>
                            {busyKey === `save:${openedAppFile.ext.id}`
                              ? 'Salvando...'
                              : 'Salvar arquivo no Firebase'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0b0f17] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <div
                className="truncate"
                title={
                  openedAppFile.ext.updatedAt
                    ? formatAbsoluteTime(openedAppFile.ext.updatedAt)
                    : undefined
                }
              >
                {openedAppFile.ext.persisted ? (
                  <span>
                    Configurado por <strong>{openedAppFile.ext.updatedByName}</strong> ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatRelativeTime(openedAppFile.ext.updatedAt)}
                    </span>
                  </span>
                ) : (
                  <span>Aguardando salvamento inicial por Burocrata</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadExtensionFile(openedAppFile)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Baixar .json</span>
                </button>

                {isBureaucrat && openedAppFile.dirty && (
                  <button
                    type="button"
                    disabled={busyKey === `save:${openedAppFile.ext.id}`}
                    onClick={() => onDiscardDraft(openedAppFile.ext)}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Descartar
                  </button>
                )}

                {isBureaucrat &&
                  modalTab === 'visual' &&
                  (openedAppFile.dirty || !openedAppFile.ext.persisted) && (
                    <button
                      type="button"
                      disabled={busyKey === `save:${openedAppFile.ext.id}`}
                      onClick={() => void onSaveExtension(openedAppFile.ext)}
                      className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                    >
                      {busyKey === `save:${openedAppFile.ext.id}` ? (
                        <span>Salvando...</span>
                      ) : !openedAppFile.dirty && !openedAppFile.ext.persisted ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Fixar no Firebase</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-3 h-3" />
                          <span>Salvar no Firebase</span>
                        </>
                      )}
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
