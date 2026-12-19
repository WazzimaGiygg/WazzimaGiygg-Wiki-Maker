import React from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  EyeOff,
  FileQuestion,
  FileText,
  Folder,
  FolderCog,
  FolderLock,
  FolderOpen,
  FolderTree,
  Globe,
  HardDrive,
  History,
  Home,
  Layers,
  LayoutGrid,
  List,
  Lock,
  Palette,
  Plus,
  Scale,
  Search,
  Shield,
  Shuffle,
  Tag,
} from 'lucide-react';
import type { ThemePreference, WikiColorSchemePolicy, WikiPage } from '../types/wiki';
import type { WikiThemeDefinition } from '../lib/wikiThemes';
import {
  buildWikiCategoryDirectory,
  formatCategoryDisplayName,
  isCategoryDescriptionSlug,
} from '../lib/categoryUtils';
import { normalizeExplorerPath } from '../lib/databaseFileSystem';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import { buildEditDiffHash, buildPageHistoryHash, type PageHashOptions } from '../lib/diffLinks';
import { buildTagDirectory } from '../lib/tagUtils';
import { AppearanceSettingsView } from './AppearanceSettingsView';
import { CategoryExplorer } from './CategoryExplorer';
import { TagManagementPanel } from './TagManagementPanel';

export type SpecialPagesTab = 'categories' | 'tags' | 'appearance' | 'directory' | 'recent';

type MaintenanceSlice = 'untagged' | 'locked' | 'private' | 'category-docs';
type ExplorerViewMode = 'details' | 'icons';
type SortDirection = 'asc' | 'desc';
type FolderSortField = 'name' | 'classification' | 'count';
type PageSortField = 'title' | 'category' | 'editor' | 'updated';

const HUB_CLASSIFICATION = 'Navegador de Arquivos (OS)' as const;
const ROOT_PATH = '/special-pages';
const CATEGORIES_PATH = '/special-pages/categories';
const TAGS_PATH = '/special-pages/tags';
const APPEARANCE_PATH = '/special-pages/appearance';
const DIRECTORY_PATH = '/special-pages/directory';
const RECENT_PATH = '/special-pages/recent';

const MAINTENANCE_PATHS: Record<MaintenanceSlice, string> = {
  untagged: `${DIRECTORY_PATH}/untagged`,
  locked: `${DIRECTORY_PATH}/locked`,
  private: `${DIRECTORY_PATH}/private`,
  'category-docs': `${DIRECTORY_PATH}/category-docs`,
};

function pathForTab(tab: SpecialPagesTab): string {
  switch (tab) {
    case 'categories':
      return CATEGORIES_PATH;
    case 'tags':
      return TAGS_PATH;
    case 'appearance':
      return APPEARANCE_PATH;
    case 'directory':
      return DIRECTORY_PATH;
    case 'recent':
      return RECENT_PATH;
  }
}

function tabForPath(path: string): SpecialPagesTab | null {
  if (path === CATEGORIES_PATH) return 'categories';
  if (path === TAGS_PATH) return 'tags';
  if (path === APPEARANCE_PATH) return 'appearance';
  if (path === DIRECTORY_PATH || path.startsWith(`${DIRECTORY_PATH}/`)) return 'directory';
  if (path === RECENT_PATH) return 'recent';
  return null;
}

function getParentPath(path: string): string | null {
  if (path === ROOT_PATH) return null;
  if (path.startsWith(`${DIRECTORY_PATH}/`)) return DIRECTORY_PATH;
  return ROOT_PATH;
}

function getTreeDepthPaddingClass(depth: number): string {
  if (depth === 0) return 'pl-1.5';
  if (depth === 1) return 'pl-4';
  if (depth === 2) return 'pl-7';
  return 'pl-10';
}

interface ExplorerFolderNode {
  path: string;
  name: string;
  label: string;
  classification: string;
  description: string;
  count?: number;
  icon: 'root' | 'categories' | 'tags' | 'appearance' | 'directory' | 'recent' | 'untagged' | 'locked' | 'private' | 'category-docs';
  childPaths: string[];
}

interface ExplorerShortcutEntry {
  id: string;
  kind: 'folder' | 'shortcut';
  path?: string;
  name: string;
  classification: string;
  description: string;
  countLabel: string;
  countNum: number;
  icon:
    | 'categories'
    | 'tags'
    | 'appearance'
    | 'directory'
    | 'recent'
    | 'index'
    | 'cat-index'
    | 'ecosystem'
    | 'comparison'
    | 'import'
    | 'admin'
    | 'legal'
    | 'untagged'
    | 'locked'
    | 'private'
    | 'category-docs';
  onOpen: () => void;
}

interface SpecialPagesHubProps {
  siteTitle?: string;
  pages: WikiPage[];
  user: User | null;
  isAdmin: boolean;
  isBlocked: boolean;
  enableTemplates?: boolean;
  enablePageIndex?: boolean;
  enableRandomArticle?: boolean;
  enableEcosystem?: boolean;
  initialTab?: SpecialPagesTab;
  initialCategorySlug?: string | null;
  themePreference?: ThemePreference;
  effectiveIsDark?: boolean;
  systemPrefersDark?: boolean;
  activeTheme?: WikiThemeDefinition;
  colorSchemePolicy?: WikiColorSchemePolicy;
  onChangeThemePreference?: (next: ThemePreference) => void;
  onTabChange?: (tab: SpecialPagesTab) => void;
  onSelectPage: (slug: string, options?: PageHashOptions) => void;
  onOpenCategoryPage: (categorySlug?: string) => void;
  onOpenPageIndex: (mode: 'index' | 'recent') => void;
  onRandomPage?: () => void;
  onOpenEcosystem?: () => void;
  onOpenComparison?: () => void;
  onOpenAdmin?: () => void;
  onOpenLegal?: (section: 'privacy' | 'terms') => void;
  onOpenImport?: () => void;
  onCreatePage: (presetSlug?: string) => void;
  onSignIn?: () => void;
  onNotify?: (notice: {
    tone: 'success' | 'info' | 'warning';
    title: string;
    description: string;
  }) => void;
}

function renderEntryIcon(
  icon: ExplorerShortcutEntry['icon'] | ExplorerFolderNode['icon'],
  sizeClass: string,
  isActive = false
): React.ReactNode {
  const activeCls = isActive ? 'text-white' : undefined;
  switch (icon) {
    case 'root':
      return <FolderCog className={`${sizeClass} shrink-0 ${activeCls ?? 'text-indigo-600 dark:text-indigo-400'}`} />;
    case 'categories':
      return <FolderTree className={`${sizeClass} shrink-0 ${activeCls ?? 'text-amber-500 dark:text-amber-400'}`} />;
    case 'tags':
      return <Tag className={`${sizeClass} shrink-0 ${activeCls ?? 'text-blue-600 dark:text-blue-400'}`} />;
    case 'appearance':
      return <Palette className={`${sizeClass} shrink-0 ${activeCls ?? 'text-violet-600 dark:text-violet-400'}`} />;
    case 'directory':
      return <Compass className={`${sizeClass} shrink-0 ${activeCls ?? 'text-amber-500 dark:text-amber-400'}`} />;
    case 'recent':
      return <Clock className={`${sizeClass} shrink-0 ${activeCls ?? 'text-emerald-600 dark:text-emerald-400'}`} />;
    case 'untagged':
      return <FileQuestion className={`${sizeClass} shrink-0 ${activeCls ?? 'text-amber-600 dark:text-amber-400'}`} />;
    case 'locked':
      return <FolderLock className={`${sizeClass} shrink-0 ${activeCls ?? 'text-rose-600 dark:text-rose-400'}`} />;
    case 'private':
      return <EyeOff className={`${sizeClass} shrink-0 ${activeCls ?? 'text-slate-600 dark:text-slate-300'}`} />;
    case 'category-docs':
      return <FolderOpen className={`${sizeClass} shrink-0 ${activeCls ?? 'text-blue-600 dark:text-blue-400'}`} />;
    case 'index':
      return <List className={`${sizeClass} shrink-0 ${activeCls ?? 'text-blue-600 dark:text-blue-400'}`} />;
    case 'cat-index':
      return <FolderTree className={`${sizeClass} shrink-0 ${activeCls ?? 'text-amber-600 dark:text-amber-400'}`} />;
    case 'ecosystem':
      return <Layers className={`${sizeClass} shrink-0 ${activeCls ?? 'text-indigo-600 dark:text-indigo-400'}`} />;
    case 'comparison':
      return <Scale className={`${sizeClass} shrink-0 ${activeCls ?? 'text-teal-600 dark:text-teal-400'}`} />;
    case 'import':
      return <Globe className={`${sizeClass} shrink-0 ${activeCls ?? 'text-blue-600 dark:text-blue-400'}`} />;
    case 'admin':
    case 'legal':
      return <Shield className={`${sizeClass} shrink-0 ${activeCls ?? 'text-slate-700 dark:text-slate-300'}`} />;
  }
}

export const SpecialPagesHub: React.FC<SpecialPagesHubProps> = ({
  siteTitle,
  pages,
  user,
  isAdmin,
  isBlocked,
  enableTemplates = true,
  enablePageIndex = true,
  enableRandomArticle = true,
  enableEcosystem = true,
  initialTab = 'categories',
  initialCategorySlug = null,
  themePreference = 'system',
  effectiveIsDark = false,
  systemPrefersDark = false,
  activeTheme,
  colorSchemePolicy = 'user',
  onChangeThemePreference,
  onTabChange,
  onSelectPage,
  onOpenCategoryPage,
  onOpenPageIndex,
  onRandomPage,
  onOpenEcosystem,
  onOpenComparison,
  onOpenAdmin,
  onOpenLegal,
  onOpenImport,
  onCreatePage,
  onSignIn,
  onNotify,
}) => {
  const initialPath = pathForTab(initialTab);
  const [history, setHistory] = React.useState<string[]>([initialPath]);
  const [historyIndex, setHistoryIndex] = React.useState(0);
  const currentPath = history[historyIndex] ?? initialPath;

  const [viewMode, setViewMode] = React.useState<ExplorerViewMode>('details');
  const [folderSortField, setFolderSortField] = React.useState<FolderSortField>('name');
  const [pageSortField, setPageSortField] = React.useState<PageSortField>('updated');
  const [sortDirection, setSortDirection] = React.useState<SortDirection>(
    initialTab === 'recent' ? 'desc' : 'asc'
  );
  const [searchQuery, setSearchQuery] = React.useState('');
  const [recentMonthFilter, setRecentMonthFilter] = React.useState<string>('all');
  const [recentLimitPerMonth, setRecentLimitPerMonth] = React.useState<number>(20);

  const [editingPath, setEditingPath] = React.useState(false);
  const [pathInput, setPathInput] = React.useState(initialPath);
  const [copiedPath, setCopiedPath] = React.useState(false);

  const [expandedFolders, setExpandedFolders] = React.useState<Set<string>>(
    () => new Set([ROOT_PATH, DIRECTORY_PATH])
  );
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [pathError, setPathError] = React.useState<string | null>(null);

  const lastSyncedTabRef = React.useRef<SpecialPagesTab>(initialTab);

  // Sync external route/tab changes without overriding subfolder navigation in directory
  React.useEffect(() => {
    if (lastSyncedTabRef.current === initialTab) return;
    lastSyncedTabRef.current = initialTab;
    const mapped = pathForTab(initialTab);
    const currentMapped = tabForPath(currentPath);
    if (currentMapped !== initialTab) {
      setHistory((prev) => {
        const next = prev.slice(0, historyIndex + 1);
        next.push(mapped);
        setHistoryIndex(next.length - 1);
        return next;
      });
      setSelectedId(null);
      setPathError(null);
      if (mapped === DIRECTORY_PATH) {
        setExpandedFolders((prev) => {
          const next = new Set(prev);
          next.add(ROOT_PATH);
          next.add(DIRECTORY_PATH);
          return next;
        });
      }
    }
  }, [initialTab, currentPath, historyIndex]);

  React.useEffect(() => {
    setPathInput(currentPath);
  }, [currentPath]);

  const categoryCount = React.useMemo(
    () => buildWikiCategoryDirectory(pages, { enableTemplates }).length,
    [pages, enableTemplates]
  );

  const tagStats = React.useMemo(
    () => buildTagDirectory(pages, user, isAdmin, isBlocked),
    [pages, user, isAdmin, isBlocked]
  );

  const maintenanceGroups = React.useMemo(() => {
    const locked = pages.filter((p) => p.isLocked);
    const priv = pages.filter((p) => p.visibility === 'private');
    const untagged = pages.filter((p) => (p.tags ?? []).filter((t) => t.trim()).length === 0);
    const categoryDocs = pages.filter((p) => isCategoryDescriptionSlug(p.slug));
    return { locked, private: priv, untagged, 'category-docs': categoryDocs };
  }, [pages]);

  const folderTree = React.useMemo<Record<string, ExplorerFolderNode>>(() => {
    const rootChildren = [
      CATEGORIES_PATH,
      TAGS_PATH,
      ...(onChangeThemePreference ? [APPEARANCE_PATH] : []),
      DIRECTORY_PATH,
      RECENT_PATH,
    ];

    const nodes: Record<string, ExplorerFolderNode> = {
      [ROOT_PATH]: {
        path: ROOT_PATH,
        name: 'special-pages',
        label: 'Special Pages Hub',
        classification: 'Pasta Principal (Sistema)',
        description: `Explore every category and its associated articles, bulk-manage tags, and inspect special maintenance lists across ${siteTitle || 'this wiki'}.`,
        count: rootChildren.length,
        icon: 'root',
        childPaths: rootChildren,
      },
      [CATEGORIES_PATH]: {
        path: CATEGORIES_PATH,
        name: 'categories',
        label: 'Category Explorer',
        classification: 'Pasta (Seção)',
        description: 'Browse every category and inspect all articles assigned to each folder or tag.',
        count: categoryCount,
        icon: 'categories',
        childPaths: [],
      },
      [TAGS_PATH]: {
        path: TAGS_PATH,
        name: 'tags',
        label: 'Tag Management',
        classification: 'Pasta (Seção)',
        description: 'Filter pages by tag combinations and run bulk tag renames, removals, or additions.',
        count: tagStats.tags.length,
        icon: 'tags',
        childPaths: [],
      },
      [DIRECTORY_PATH]: {
        path: DIRECTORY_PATH,
        name: 'directory',
        label: 'Special Directory',
        classification: 'Pasta (Diretório)',
        description: 'Quick shortcuts to special wiki utilities and maintenance report folders.',
        count: 4,
        icon: 'directory',
        childPaths: [
          MAINTENANCE_PATHS.untagged,
          MAINTENANCE_PATHS.locked,
          MAINTENANCE_PATHS.private,
          MAINTENANCE_PATHS['category-docs'],
        ],
      },
      [RECENT_PATH]: {
        path: RECENT_PATH,
        name: 'recent',
        label: 'Recent Activity',
        classification: 'Pasta (Seção)',
        description: 'Recently updated articles across the wiki with diff and revision history links.',
        count: pages.length,
        icon: 'recent',
        childPaths: [],
      },
      [MAINTENANCE_PATHS.untagged]: {
        path: MAINTENANCE_PATHS.untagged,
        name: 'untagged',
        label: 'Untagged',
        classification: 'Pasta (Relatório)',
        description: 'Pages without any assigned #tags for curation and housekeeping.',
        count: maintenanceGroups.untagged.length,
        icon: 'untagged',
        childPaths: [],
      },
      [MAINTENANCE_PATHS.locked]: {
        path: MAINTENANCE_PATHS.locked,
        name: 'locked',
        label: 'Locked',
        classification: 'Pasta (Relatório)',
        description: 'Protected pages locked against standard editing.',
        count: maintenanceGroups.locked.length,
        icon: 'locked',
        childPaths: [],
      },
      [MAINTENANCE_PATHS.private]: {
        path: MAINTENANCE_PATHS.private,
        name: 'private',
        label: 'Private',
        classification: 'Pasta (Relatório)',
        description: 'Pages restricted to private visibility.',
        count: maintenanceGroups.private.length,
        icon: 'private',
        childPaths: [],
      },
      [MAINTENANCE_PATHS['category-docs']]: {
        path: MAINTENANCE_PATHS['category-docs'],
        name: 'category-docs',
        label: 'Category descriptions',
        classification: 'Pasta (Relatório)',
        description: 'Dedicated description articles for wiki categories.',
        count: maintenanceGroups['category-docs'].length,
        icon: 'category-docs',
        childPaths: [],
      },
    };

    if (onChangeThemePreference) {
      nodes[APPEARANCE_PATH] = {
        path: APPEARANCE_PATH,
        name: 'appearance',
        label: 'Appearance',
        classification: 'Pasta (Configuração)',
        description: 'Switch between Light, Dark, or OS System theme modes stored locally.',
        icon: 'appearance',
        childPaths: [],
      };
    }

    return nodes;
  }, [
    siteTitle,
    categoryCount,
    tagStats.tags.length,
    pages.length,
    maintenanceGroups,
    onChangeThemePreference,
  ]);

  const navigateTo = React.useCallback(
    (rawTarget: string) => {
      const normalized = normalizeExplorerPath(rawTarget);
      const target =
        normalized === '/' ? ROOT_PATH : normalized;
      if (!folderTree[target]) {
        setPathError(`Pasta não encontrada: ${target}`);
        return;
      }
      setPathError(null);
      setHistory((prev) => {
        if (prev[historyIndex] === target) return prev;
        const next = prev.slice(0, historyIndex + 1);
        next.push(target);
        setHistoryIndex(next.length - 1);
        return next;
      });
      setSelectedId(null);
      setEditingPath(false);
      setSearchQuery('');

      setExpandedFolders((prev) => {
        const next = new Set(prev);
        next.add(ROOT_PATH);
        let cursor: string | null = target;
        while (cursor) {
          next.add(cursor);
          cursor = getParentPath(cursor);
        }
        return next;
      });

      const mappedTab = tabForPath(target);
      if (mappedTab) {
        lastSyncedTabRef.current = mappedTab;
        onTabChange?.(mappedTab);
      }

      if (target === RECENT_PATH) {
        setPageSortField('updated');
        setSortDirection('desc');
      } else if (target.startsWith(`${DIRECTORY_PATH}/`)) {
        setPageSortField('title');
        setSortDirection('asc');
      } else {
        setFolderSortField('name');
        setSortDirection('asc');
      }
    },
    [folderTree, historyIndex, onTabChange]
  );

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;
  const parentPath = getParentPath(currentPath);

  const handleGoBack = () => {
    if (!canGoBack) return;
    const nextIdx = Math.max(0, historyIndex - 1);
    const target = history[nextIdx] ?? ROOT_PATH;
    setHistoryIndex(nextIdx);
    setSelectedId(null);
    setPathError(null);
    const mappedTab = tabForPath(target);
    if (mappedTab) {
      lastSyncedTabRef.current = mappedTab;
      onTabChange?.(mappedTab);
    }
  };

  const handleGoForward = () => {
    if (!canGoForward) return;
    const nextIdx = Math.min(history.length - 1, historyIndex + 1);
    const target = history[nextIdx] ?? ROOT_PATH;
    setHistoryIndex(nextIdx);
    setSelectedId(null);
    setPathError(null);
    const mappedTab = tabForPath(target);
    if (mappedTab) {
      lastSyncedTabRef.current = mappedTab;
      onTabChange?.(mappedTab);
    }
  };

  const handleGoUp = () => {
    if (!parentPath) return;
    navigateTo(parentPath);
  };

  const toggleTreeExpand = (folderPath: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  };

  const currentFolder = folderTree[currentPath] ?? folderTree[ROOT_PATH];

  // Root entries (the main Special Pages Hub sections)
  const rootEntries = React.useMemo<ExplorerShortcutEntry[]>(() => {
    const list: ExplorerShortcutEntry[] = [
      {
        id: CATEGORIES_PATH,
        kind: 'folder',
        path: CATEGORIES_PATH,
        name: 'categories',
        classification: 'Pasta (Seção)',
        description: 'Category Explorer — browse every category and its assigned articles.',
        countLabel: `${categoryCount} categorias`,
        countNum: categoryCount,
        icon: 'categories',
        onOpen: () => navigateTo(CATEGORIES_PATH),
      },
      {
        id: TAGS_PATH,
        kind: 'folder',
        path: TAGS_PATH,
        name: 'tags',
        classification: 'Pasta (Seção)',
        description: 'Tag Management — filter by tags and perform bulk updates.',
        countLabel: `${tagStats.tags.length} tags`,
        countNum: tagStats.tags.length,
        icon: 'tags',
        onOpen: () => navigateTo(TAGS_PATH),
      },
    ];

    if (onChangeThemePreference) {
      list.push({
        id: APPEARANCE_PATH,
        kind: 'folder',
        path: APPEARANCE_PATH,
        name: 'appearance',
        classification: 'Pasta (Configuração)',
        description: 'Appearance — switch between Light, Dark, or System themes.',
        countLabel: themePreference,
        countNum: 0,
        icon: 'appearance',
        onOpen: () => navigateTo(APPEARANCE_PATH),
      });
    }

    list.push(
      {
        id: DIRECTORY_PATH,
        kind: 'folder',
        path: DIRECTORY_PATH,
        name: 'directory',
        classification: 'Pasta (Diretório)',
        description: 'Special Directory — utilities, indexes, and maintenance reports.',
        countLabel: '4 relatórios',
        countNum: 4,
        icon: 'directory',
        onOpen: () => navigateTo(DIRECTORY_PATH),
      },
      {
        id: RECENT_PATH,
        kind: 'folder',
        path: RECENT_PATH,
        name: 'recent',
        classification: 'Pasta (Seção)',
        description: 'Recent Activity — latest edits with diff and history links.',
        countLabel: `${pages.length} páginas`,
        countNum: pages.length,
        icon: 'recent',
        onOpen: () => navigateTo(RECENT_PATH),
      }
    );

    return list;
  }, [
    categoryCount,
    tagStats.tags.length,
    onChangeThemePreference,
    themePreference,
    pages.length,
    navigateTo,
  ]);

  // Directory entries (Maintenance Report Folders + Special Quick Links)
  const directoryEntries = React.useMemo<ExplorerShortcutEntry[]>(() => {
    const items: ExplorerShortcutEntry[] = [
      // Maintenance Report Folders
      {
        id: MAINTENANCE_PATHS.untagged,
        kind: 'folder',
        path: MAINTENANCE_PATHS.untagged,
        name: 'untagged',
        classification: 'Pasta (Relatório)',
        description: 'Untagged — pages with no #tags assigned.',
        countLabel: `${maintenanceGroups.untagged.length} páginas`,
        countNum: maintenanceGroups.untagged.length,
        icon: 'untagged',
        onOpen: () => navigateTo(MAINTENANCE_PATHS.untagged),
      },
      {
        id: MAINTENANCE_PATHS.locked,
        kind: 'folder',
        path: MAINTENANCE_PATHS.locked,
        name: 'locked',
        classification: 'Pasta (Relatório)',
        description: 'Locked — protected pages restricted from editing.',
        countLabel: `${maintenanceGroups.locked.length} páginas`,
        countNum: maintenanceGroups.locked.length,
        icon: 'locked',
        onOpen: () => navigateTo(MAINTENANCE_PATHS.locked),
      },
      {
        id: MAINTENANCE_PATHS.private,
        kind: 'folder',
        path: MAINTENANCE_PATHS.private,
        name: 'private',
        classification: 'Pasta (Relatório)',
        description: 'Private — pages with private visibility.',
        countLabel: `${maintenanceGroups.private.length} páginas`,
        countNum: maintenanceGroups.private.length,
        icon: 'private',
        onOpen: () => navigateTo(MAINTENANCE_PATHS.private),
      },
      {
        id: MAINTENANCE_PATHS['category-docs'],
        kind: 'folder',
        path: MAINTENANCE_PATHS['category-docs'],
        name: 'category-docs',
        classification: 'Pasta (Relatório)',
        description: 'Category descriptions — standalone category documentation pages.',
        countLabel: `${maintenanceGroups['category-docs'].length} páginas`,
        countNum: maintenanceGroups['category-docs'].length,
        icon: 'category-docs',
        onOpen: () => navigateTo(MAINTENANCE_PATHS['category-docs']),
      },
      // Existing Special Directory Quick Links (all preserved!)
      {
        id: 'shortcut:categories',
        kind: 'shortcut',
        name: 'Category Explorer',
        classification: 'Atalho (Seção)',
        description: 'Browse every category and inspect all articles assigned to each folder or tag.',
        countLabel: `${categoryCount}`,
        countNum: categoryCount,
        icon: 'categories',
        onOpen: () => navigateTo(CATEGORIES_PATH),
      },
      {
        id: 'shortcut:tags',
        kind: 'shortcut',
        name: 'Tag Management',
        classification: 'Atalho (Seção)',
        description: 'Filter pages by tag combinations and run bulk tag renames, removals, or additions.',
        countLabel: `${tagStats.tags.length}`,
        countNum: tagStats.tags.length,
        icon: 'tags',
        onOpen: () => navigateTo(TAGS_PATH),
      },
    ];

    if (onChangeThemePreference) {
      items.push({
        id: 'shortcut:appearance',
        kind: 'shortcut',
        name: 'Appearance Settings',
        classification: 'Atalho (Configuração)',
        description: 'Switch between Light, Dark, or OS System theme modes stored locally.',
        countLabel: themePreference,
        countNum: 0,
        icon: 'appearance',
        onOpen: () => navigateTo(APPEARANCE_PATH),
      });
    }

    if (enablePageIndex) {
      items.push({
        id: 'shortcut:page-index',
        kind: 'shortcut',
        name: 'Complete Page Index',
        classification: 'Atalho (Aplicação)',
        description: 'Full alphabetical index with advanced date, editor, and ZIP export tools.',
        countLabel: `${pages.length}`,
        countNum: pages.length,
        icon: 'index',
        onOpen: () => onOpenPageIndex('index'),
      });
    }

    items.push({
      id: 'shortcut:cat-index',
      kind: 'shortcut',
      name: 'MediaWiki Categories Index',
      classification: 'Atalho (Aplicação)',
      description: 'Standalone table of categories and individual Category:Slug landing pages.',
      countLabel: `${categoryCount}`,
      countNum: categoryCount,
      icon: 'cat-index',
      onOpen: () => onOpenCategoryPage(),
    });

    if (enableEcosystem && onOpenEcosystem) {
      items.push({
        id: 'shortcut:ecosystem',
        kind: 'shortcut',
        name: 'WazzimaGiygg Ecosystem',
        classification: 'Atalho (Aplicação)',
        description: 'Directory of official WazzimaGiygg platforms, services, and public dossiers.',
        countLabel: 'Portal',
        countNum: 0,
        icon: 'ecosystem',
        onOpen: onOpenEcosystem,
      });
    }

    if (onOpenComparison) {
      items.push({
        id: 'shortcut:comparison',
        kind: 'shortcut',
        name: 'Wiki vs. WMF & Competitors',
        classification: 'Atalho (Documento)',
        description: 'Statutory comparison of LGPD, Marco Civil & GDPR compliance vs. Wikimedia Foundation and competing wikis.',
        countLabel: 'LGPD',
        countNum: 0,
        icon: 'comparison',
        onOpen: onOpenComparison,
      });
    }

    if (onOpenImport) {
      items.push({
        id: 'shortcut:import',
        kind: 'shortcut',
        name: 'Import English Articles',
        classification: 'Atalho (Ferramenta)',
        description: 'Import top English articles across the web into Wiki Markdown with sources (Wikipedia excluded).',
        countLabel: 'Import',
        countNum: 0,
        icon: 'import',
        onOpen: onOpenImport,
      });
    }

    if (isAdmin && onOpenAdmin) {
      items.push({
        id: 'shortcut:admin',
        kind: 'shortcut',
        name: 'Administration Console',
        classification: 'Atalho (Administração)',
        description: 'Manage extensions, collaborator governance, revisions, and LGPD compliance.',
        countLabel: 'Admin',
        countNum: 0,
        icon: 'admin',
        onOpen: onOpenAdmin,
      });
    } else if (onOpenLegal) {
      items.push({
        id: 'shortcut:legal',
        kind: 'shortcut',
        name: 'Privacy & Usage Rules',
        classification: 'Atalho (Documento)',
        description: 'LGPD, Marco Civil & GDPR data protection disclosures, terms of use, and governance policies.',
        countLabel: 'Legal',
        countNum: 0,
        icon: 'legal',
        onOpen: () => onOpenLegal('privacy'),
      });
    }

    return items;
  }, [
    maintenanceGroups,
    categoryCount,
    tagStats.tags.length,
    onChangeThemePreference,
    themePreference,
    enablePageIndex,
    pages.length,
    enableEcosystem,
    onOpenEcosystem,
    onOpenComparison,
    onOpenImport,
    isAdmin,
    onOpenAdmin,
    onOpenLegal,
    onOpenPageIndex,
    onOpenCategoryPage,
    navigateTo,
  ]);

  const activeMaintenanceSlice: MaintenanceSlice | null = React.useMemo(() => {
    for (const [key, p] of Object.entries(MAINTENANCE_PATHS) as Array<[MaintenanceSlice, string]>) {
      if (currentPath === p) return key;
    }
    return null;
  }, [currentPath]);

  const isFolderListView = currentPath === ROOT_PATH || currentPath === DIRECTORY_PATH;
  const isPageListView = currentPath === RECENT_PATH || activeMaintenanceSlice !== null;

  const displayedFolderEntries = React.useMemo(() => {
    if (!isFolderListView) return [];
    const base = currentPath === ROOT_PATH ? rootEntries : directoryEntries;
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? base.filter(
          (entry) =>
            entry.name.toLowerCase().includes(q) ||
            entry.description.toLowerCase().includes(q) ||
            entry.classification.toLowerCase().includes(q)
        )
      : base;

    const dirMult = sortDirection === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      // Keep folders before shortcuts in directory view
      if (a.kind !== b.kind) {
        return a.kind === 'folder' ? -1 : 1;
      }
      if (folderSortField === 'classification') {
        const cmp = a.classification.localeCompare(b.classification, 'pt-BR');
        return (cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'en-US')) * dirMult;
      }
      if (folderSortField === 'count') {
        const cmp = a.countNum - b.countNum;
        return (cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'en-US')) * dirMult;
      }
      return a.name.localeCompare(b.name, 'en-US') * dirMult;
    });
  }, [isFolderListView, currentPath, rootEntries, directoryEntries, searchQuery, folderSortField, sortDirection]);

  const availableRecentMonths = React.useMemo(() => {
    const keys = new Set<string>();
    for (const p of pages) {
      if (!p.updatedAt) {
        keys.add('sem-data');
        continue;
      }
      const d = p.updatedAt.toDate();
      keys.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return Array.from(keys).sort((a, b) => {
      if (a === 'sem-data') return 1;
      if (b === 'sem-data') return -1;
      return b.localeCompare(a);
    });
  }, [pages]);

  const displayedPages = React.useMemo(() => {
    if (!isPageListView) return [];
    const base =
      currentPath === RECENT_PATH
        ? pages
        : activeMaintenanceSlice
        ? maintenanceGroups[activeMaintenanceSlice]
        : [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = base.filter((p) => {
      if (currentPath === RECENT_PATH && recentMonthFilter !== 'all') {
        const key = p.updatedAt
          ? `${p.updatedAt.toDate().getFullYear()}-${String(
              p.updatedAt.toDate().getMonth() + 1
            ).padStart(2, '0')}`
          : 'sem-data';
        if (key !== recentMonthFilter) return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.lastEditorName || p.authorName).toLowerCase().includes(q) ||
        formatCategoryDisplayName(p.category).toLowerCase().includes(q)
      );
    });

    const dirMult = sortDirection === 'asc' ? 1 : -1;
    const sorted = [...filtered].sort((a, b) => {
      if (pageSortField === 'updated') {
        const ta = a.updatedAt?.toMillis() ?? 0;
        const tb = b.updatedAt?.toMillis() ?? 0;
        const cmp = ta - tb;
        return cmp !== 0 ? cmp * dirMult : a.title.localeCompare(b.title, 'en-US');
      }
      if (pageSortField === 'category') {
        const cmp = formatCategoryDisplayName(a.category).localeCompare(
          formatCategoryDisplayName(b.category),
          'en-US'
        );
        return (cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'en-US')) * dirMult;
      }
      if (pageSortField === 'editor') {
        const edA = a.lastEditorName || a.authorName;
        const edB = b.lastEditorName || b.authorName;
        const cmp = edA.localeCompare(edB, 'en-US');
        return (cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'en-US')) * dirMult;
      }
      return a.title.localeCompare(b.title, 'en-US') * dirMult;
    });

    if (currentPath !== RECENT_PATH) return sorted;

    const perMonthCounts = new Map<string, number>();
    return sorted.filter((p) => {
      const key = p.updatedAt
        ? `${p.updatedAt.toDate().getFullYear()}-${String(
            p.updatedAt.toDate().getMonth() + 1
          ).padStart(2, '0')}`
        : 'sem-data';
      const count = perMonthCounts.get(key) ?? 0;
      if (count >= recentLimitPerMonth) return false;
      perMonthCounts.set(key, count + 1);
      return true;
    });
  }, [
    isPageListView,
    currentPath,
    activeMaintenanceSlice,
    pages,
    maintenanceGroups,
    searchQuery,
    pageSortField,
    sortDirection,
    recentMonthFilter,
    recentLimitPerMonth,
  ]);

  const selectedFolderEntry = React.useMemo(
    () =>
      isFolderListView
        ? displayedFolderEntries.find((item) => item.id === selectedId) ?? null
        : null,
    [isFolderListView, displayedFolderEntries, selectedId]
  );

  const selectedPageEntry = React.useMemo(
    () =>
      isPageListView
        ? displayedPages.find((p) => `page:${p.slug}` === selectedId) ?? null
        : null,
    [isPageListView, displayedPages, selectedId]
  );

  const breadcrumbs = React.useMemo(() => {
    const crumbs: Array<{ label: string; path: string }> = [
      { label: 'special-pages', path: ROOT_PATH },
    ];
    if (currentPath === ROOT_PATH) return crumbs;
    if (currentPath === DIRECTORY_PATH) {
      crumbs.push({ label: 'directory', path: DIRECTORY_PATH });
      return crumbs;
    }
    if (currentPath.startsWith(`${DIRECTORY_PATH}/`)) {
      crumbs.push({ label: 'directory', path: DIRECTORY_PATH });
      crumbs.push({
        label: currentFolder.name,
        path: currentPath,
      });
      return crumbs;
    }
    crumbs.push({ label: currentFolder.name, path: currentPath });
    return crumbs;
  }, [currentPath, currentFolder.name]);

  const handleSortFolder = (field: FolderSortField) => {
    if (folderSortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setFolderSortField(field);
      setSortDirection(field === 'count' ? 'desc' : 'asc');
    }
  };

  const handleSortPage = (field: PageSortField) => {
    if (pageSortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setPageSortField(field);
      setSortDirection(field === 'updated' ? 'desc' : 'asc');
    }
  };

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(currentPath);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      onNotify?.({
        tone: 'warning',
        title: 'Clipboard unavailable',
        description: 'Could not copy the current path.',
      });
    }
  };

  const handlePathFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pathInput.trim();
    if (!trimmed) {
      setEditingPath(false);
      return;
    }
    // Accept shorthand like "categories", "directory/locked", or full "/special-pages/..."
    const candidate = trimmed.startsWith('/special-pages')
      ? trimmed
      : trimmed === '/'
      ? ROOT_PATH
      : `${ROOT_PATH}/${trimmed.replace(/^\/+/, '')}`;
    navigateTo(candidate);
  };

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (editingPath || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!isFolderListView && !isPageListView) return;

    if (e.key === 'Backspace' && parentPath) {
      e.preventDefault();
      handleGoUp();
      return;
    }

    const ids = isFolderListView
      ? displayedFolderEntries.map((item) => item.id)
      : displayedPages.map((p) => `page:${p.slug}`);

    if (e.key === 'Enter') {
      if (tag === 'BUTTON' || tag === 'A') return;
      if (selectedFolderEntry) {
        e.preventDefault();
        selectedFolderEntry.onOpen();
        return;
      }
      if (selectedPageEntry) {
        e.preventDefault();
        onSelectPage(selectedPageEntry.slug);
        return;
      }
    }

    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && ids.length > 0) {
      e.preventDefault();
      const idx = selectedId ? ids.indexOf(selectedId) : -1;
      const nextIdx =
        e.key === 'ArrowDown'
          ? Math.min(ids.length - 1, idx + 1)
          : Math.max(0, idx <= 0 ? 0 : idx - 1);
      setSelectedId(ids[nextIdx]);
    }
  };

  const renderSidebarBranch = (folderPath: string, depth: number): React.ReactNode => {
    const node = folderTree[folderPath];
    if (!node) return null;

    const isExpanded = expandedFolders.has(node.path);
    const isActive = currentPath === node.path;
    const hasChildren = node.childPaths.length > 0;

    return (
      <div key={node.path}>
        <div
          role="treeitem"
          aria-selected={isActive}
          aria-expanded={hasChildren ? isExpanded : undefined}
          onClick={() => navigateTo(node.path)}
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
            aria-label={isExpanded ? `Collapse ${node.label}` : `Expand ${node.label}`}
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) toggleTreeExpand(node.path);
            }}
            className={`w-4 h-4 flex items-center justify-center shrink-0 rounded ${
              hasChildren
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

          {node.icon === 'directory' && (isActive || isExpanded) ? (
            <FolderOpen
              className={`w-3.5 h-3.5 shrink-0 ${
                isActive ? 'text-white' : 'text-amber-500 dark:text-amber-400'
              }`}
            />
          ) : (
            renderEntryIcon(node.icon, 'w-3.5 h-3.5', isActive)
          )}

          <span className="truncate flex-1 font-mono text-[11px]">{node.name}</span>

          {typeof node.count === 'number' && (
            <span
              className={`text-[10px] font-mono tabular-nums px-1 rounded ${
                isActive ? 'text-white/90 bg-white/15' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {node.count}
            </span>
          )}
        </div>

        {hasChildren && isExpanded && (
          <div role="group">
            {node.childPaths.map((child) => renderSidebarBranch(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const renderPageLinks = (page: WikiPage) => (
    <div className="text-xs font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
      <span>:{page.slug}</span>
      <span>·</span>
      <span className="tabular-nums">v{page.version}</span>
      <span>
        (
        {page.version > 1 ? (
          <a
            href={buildEditDiffHash(page.slug, page.version)}
            onClick={(e) => {
              e.stopPropagation();
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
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
            e.stopPropagation();
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            onSelectPage(page.slug, { tab: 'history' });
          }}
          title="View revision history"
          className="text-blue-700 dark:text-blue-400 hover:underline"
        >
          hist
        </a>
        )
      </span>
      {(page.isLocked || page.visibility === 'private') && (
        <Lock className="w-3 h-3 inline ml-0.5" />
      )}
    </div>
  );

  const visibleCount = isFolderListView
    ? displayedFolderEntries.length
    : isPageListView
    ? displayedPages.length
    : 1;

  return (
    <div className="space-y-4">
      {/* OS File Browser Window */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0f1623] shadow-xs">
        {/* OS Title Bar */}
        <div className="px-4 py-2.5 bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-blue-500/20 border border-blue-400/35 flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4 text-blue-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xs sm:text-sm font-semibold text-white truncate">
                  Special Pages Hub
                </h1>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-950/90 border border-blue-700/80 text-blue-200 whitespace-nowrap">
                  {HUB_CLASSIFICATION}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {currentFolder.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {enableRandomArticle && onRandomPage && (
              <button
                type="button"
                disabled={pages.length === 0}
                onClick={onRandomPage}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Shuffle className="w-3.5 h-3.5 text-blue-300" />
                <span>Random Article</span>
              </button>
            )}

            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-blue-300" />
                <span>Import English Articles</span>
              </button>
            )}

            {user && !isBlocked && (
              <button
                type="button"
                onClick={() => onCreatePage('')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Page</span>
              </button>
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
              onClick={() => navigateTo(ROOT_PATH)}
              disabled={currentPath === ROOT_PATH}
              title="Ir para raiz (/special-pages)"
              aria-label="Ir para pasta raiz do Special Pages Hub"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Breadcrumb / Editable Address Bar */}
          <div className="flex-1 min-w-[220px]">
            {editingPath ? (
              <form onSubmit={handlePathFormSubmit} className="flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  value={pathInput}
                  onChange={(e) => setPathInput(e.target.value)}
                  onBlur={() => setEditingPath(false)}
                  placeholder="/special-pages/categories"
                  aria-label="Endereço da pasta"
                  className="w-full px-2.5 py-1 text-xs font-mono rounded-md border border-blue-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </form>
            ) : (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs overflow-x-auto">
                <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0 mr-1" />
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

          {/* Search & View Toggle (shown in OS list views) */}
          {(isFolderListView || isPageListView) && (
            <>
              <div className="relative w-full sm:w-52">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    currentPath === RECENT_PATH
                      ? 'Filter recent pages...'
                      : 'Filtrar nesta pasta...'
                  }
                  aria-label="Filtrar nesta pasta"
                  className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                />
              </div>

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
            </>
          )}
        </div>

        {/* Contextual Action Bar */}
        <div className="px-3 py-1.5 bg-white dark:bg-[#0f1623] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {pathError ? (
              <span className="text-[11px] text-red-700 dark:text-red-400 font-medium">
                {pathError}
              </span>
            ) : selectedFolderEntry ? (
              <>
                <button
                  type="button"
                  onClick={selectedFolderEntry.onOpen}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Abrir</span>
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {selectedFolderEntry.name} · {selectedFolderEntry.classification}
                </span>
              </>
            ) : selectedPageEntry ? (
              <>
                <button
                  type="button"
                  onClick={() => onSelectPage(selectedPageEntry.slug)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                >
                  <FileText className="w-3 h-3" />
                  <span>Abrir página</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectPage(selectedPageEntry.slug, { tab: 'history' })}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <History className="w-3 h-3" />
                  <span>Histórico</span>
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate max-w-xs">
                  :{selectedPageEntry.slug} · Página (Artigo)
                </span>
              </>
            ) : (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFolderListView || isPageListView
                  ? 'Clique para selecionar · Duplo clique para abrir pasta, atalho ou artigo'
                  : `${currentFolder.label} · ${currentFolder.classification}`}
              </span>
            )}
          </div>

          {currentPath === RECENT_PATH && (
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={recentMonthFilter}
                onChange={(e) => setRecentMonthFilter(e.target.value)}
                aria-label="Filtrar recentes por mês"
                className="px-2 py-1 text-[11px] font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-700"
              >
                <option value="all">Todos os meses</option>
                {availableRecentMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {mk === 'sem-data' ? 'Sem data' : mk}
                  </option>
                ))}
              </select>

              <select
                value={recentLimitPerMonth}
                onChange={(e) => setRecentLimitPerMonth(Number(e.target.value))}
                aria-label="Limite de páginas recentes por mês"
                className="px-2 py-1 text-[11px] font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-700"
              >
                <option value={10}>10 / mês</option>
                <option value={20}>20 / mês</option>
                <option value={30}>30 / mês</option>
                <option value={50}>50 / mês</option>
              </select>

              {enablePageIndex && (
                <button
                  type="button"
                  onClick={() => onOpenPageIndex('recent')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <Clock className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                  <span>Open Full Recent Changes</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Split OS Explorer Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[480px]">
          {/* Left Navigation Tree */}
          <aside
            aria-label="Special pages sections"
            role="tree"
            className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b0f17] overflow-y-auto p-2 space-y-2 max-h-64 lg:max-h-none"
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Árvore do Hub
            </div>
            {renderSidebarBranch(ROOT_PATH, 0)}

            <div className="mt-3 mx-1 p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f1623] text-[11px] text-slate-600 dark:text-slate-400 space-y-1.5">
              <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <FolderTree className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                <span>Resumo do Sistema</span>
              </div>
              <div className="grid grid-cols-2 gap-1 font-mono text-[10px] tabular-nums">
                <span>Páginas: {pages.length}</span>
                <span>Cat.: {categoryCount}</span>
                <span>Tags: {tagStats.tags.length}</span>
                <span>Sem tag: {maintenanceGroups.untagged.length}</span>
              </div>
            </div>
          </aside>

          {/* Right Explorer Content Pane */}
          <div
            tabIndex={0}
            onKeyDown={handleCanvasKeyDown}
            className="lg:col-span-8 xl:col-span-9 overflow-y-auto focus:outline-none bg-white dark:bg-[#0f1623]"
          >
            {/* View: Category Explorer */}
            {currentPath === CATEGORIES_PATH && (
              <div className="p-4 sm:p-5">
                <CategoryExplorer
                  pages={pages}
                  enableTemplates={enableTemplates}
                  initialCategorySlug={initialCategorySlug}
                  isSignedIn={Boolean(user)}
                  isBlocked={isBlocked}
                  onSelectPage={onSelectPage}
                  onOpenCategoryPage={(slug) => onOpenCategoryPage(slug)}
                  onCreateCategoryDescription={(descSlug) => onCreatePage(descSlug)}
                />
              </div>
            )}

            {/* View: Tag Management */}
            {currentPath === TAGS_PATH && (
              <div className="p-4 sm:p-5">
                <TagManagementPanel
                  pages={pages}
                  user={user}
                  isAdmin={isAdmin}
                  isBlocked={isBlocked}
                  onSelectPage={onSelectPage}
                  onSignIn={onSignIn}
                  onNotify={onNotify}
                />
              </div>
            )}

            {/* View: Appearance Settings */}
            {currentPath === APPEARANCE_PATH && onChangeThemePreference && (
              <div className="p-4 sm:p-5">
                <AppearanceSettingsView
                  embedded
                  themePreference={themePreference}
                  effectiveIsDark={effectiveIsDark}
                  systemPrefersDark={systemPrefersDark}
                  activeTheme={activeTheme}
                  colorSchemePolicy={colorSchemePolicy}
                  onChangeThemePreference={onChangeThemePreference}
                />
              </div>
            )}

            {/* View: Root (/special-pages) or Special Directory (/special-pages/directory) */}
            {isFolderListView && (
              displayedFolderEntries.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma pasta ou atalho corresponde à busca.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-3 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Limpar filtro
                  </button>
                </div>
              ) : viewMode === 'details' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs select-none">
                    <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => handleSortFolder('name')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <span>Nome</span>
                            {folderSortField === 'name' && (
                              <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                            )}
                          </button>
                        </th>
                        <th className="py-2 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortFolder('classification')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <span>Classificação</span>
                            {folderSortField === 'classification' && (
                              <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                            )}
                          </button>
                        </th>
                        <th className="py-2 px-3">Descrição</th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortFolder('count')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <span>Itens</span>
                            {folderSortField === 'count' && (
                              <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                            )}
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {displayedFolderEntries.map((entry) => {
                        const isSelected = selectedId === entry.id;
                        return (
                          <tr
                            key={entry.id}
                            onClick={() => setSelectedId(entry.id)}
                            onDoubleClick={entry.onOpen}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-blue-50 dark:bg-blue-950/40'
                                : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/40'
                            }`}
                          >
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                {renderEntryIcon(entry.icon, 'w-4 h-4')}
                                <span
                                  className={`font-medium text-slate-900 dark:text-slate-100 ${
                                    entry.kind === 'folder' ? 'font-mono' : ''
                                  }`}
                                >
                                  {entry.name}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                              {entry.classification}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-500 dark:text-slate-400 max-w-md truncate">
                              {entry.description}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {entry.countLabel}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 select-none">
                  {displayedFolderEntries.map((entry) => {
                    const isSelected = selectedId === entry.id;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => setSelectedId(entry.id)}
                        onDoubleClick={entry.onOpen}
                        className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                            : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                        }`}
                      >
                        <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center mb-2">
                          {renderEntryIcon(entry.icon, 'w-6 h-6')}
                        </div>
                        <span
                          className={`text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-1 w-full ${
                            entry.kind === 'folder' ? 'font-mono' : ''
                          }`}
                        >
                          {entry.name}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                          {entry.classification}
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-slate-400">
                          {entry.countLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            )}

            {/* View: Maintenance Report Subfolders & Recent Activity */}
            {isPageListView && (
              displayedPages.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {currentPath === RECENT_PATH
                      ? 'No recently edited pages match your filter.'
                      : 'No pages match this maintenance report.'}
                  </p>
                </div>
              ) : viewMode === 'details' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs select-none">
                    <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0b0f17] border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => handleSortPage('title')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <span>{currentPath === RECENT_PATH ? 'Article' : 'Page'}</span>
                            {pageSortField === 'title' && (
                              <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                            )}
                          </button>
                        </th>
                        <th className="py-2 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortPage('category')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <span>Category</span>
                            {pageSortField === 'category' && (
                              <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                            )}
                          </button>
                        </th>
                        <th className="py-2 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortPage('editor')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <span>Last Editor</span>
                            {pageSortField === 'editor' && (
                              <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                            )}
                          </button>
                        </th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortPage('updated')}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <span>Updated</span>
                            {pageSortField === 'updated' && (
                              <span>{sortDirection === 'asc' ? '▲' : '▼'}</span>
                            )}
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {displayedPages.map((page) => {
                        const rowId = `page:${page.slug}`;
                        const isSelected = selectedId === rowId;
                        return (
                          <tr
                            key={page.slug}
                            onClick={() => setSelectedId(rowId)}
                            onDoubleClick={() => onSelectPage(page.slug)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-blue-50 dark:bg-blue-950/40'
                                : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/40'
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="flex items-start gap-2">
                                <FileText className="w-3.5 h-3.5 mt-1 text-blue-600 dark:text-blue-400 shrink-0" />
                                <div className="min-w-0">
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
                                  {renderPageLinks(page)}
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {formatCategoryDisplayName(page.category)}
                            </td>
                            <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {page.lastEditorName || page.authorName}
                            </td>
                            <td
                              className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap"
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
                <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 select-none">
                  {displayedPages.map((page) => {
                    const rowId = `page:${page.slug}`;
                    const isSelected = selectedId === rowId;
                    return (
                      <button
                        key={page.slug}
                        type="button"
                        onClick={() => setSelectedId(rowId)}
                        onDoubleClick={() => onSelectPage(page.slug)}
                        className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                            : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                        }`}
                      >
                        <div className="w-11 h-11 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 flex items-center justify-center mb-2 relative">
                          <FileText className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                          {(page.isLocked || page.visibility === 'private') && (
                            <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400 absolute -top-1 -right-1 bg-white dark:bg-slate-900 rounded-full p-0.5" />
                          )}
                        </div>
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-1 w-full">
                          {page.title}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate w-full">
                          :{page.slug}
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-slate-400 mt-0.5">
                          v{page.version} · {formatRelativeTime(page.updatedAt)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            )}
          </div>
        </div>

        {/* OS Status Bar */}
        <div className="px-4 py-1.5 bg-slate-50 dark:bg-[#0b0f17] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {isFolderListView
                ? `${visibleCount} itens exibidos`
                : isPageListView
                ? `${visibleCount} página(s) exibida(s)`
                : `${currentFolder.label} (${currentFolder.classification})`}
            </span>
            {selectedFolderEntry && (
              <span className="text-slate-700 dark:text-slate-200">
                Selecionado: {selectedFolderEntry.name} ({selectedFolderEntry.classification})
              </span>
            )}
            {selectedPageEntry && (
              <span className="text-slate-700 dark:text-slate-200 truncate max-w-xs">
                Selecionado: {selectedPageEntry.title} (:{selectedPageEntry.slug})
              </span>
            )}
          </div>
          <div>
            <span>Caminho: {currentPath}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
