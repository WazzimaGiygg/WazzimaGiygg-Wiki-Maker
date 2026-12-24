import React from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  BadgeCheck,
  Ban,
  ExternalLink,
  FileArchive,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  Unlock,
  Upload,
  UserX,
} from 'lucide-react';
import {
  analyzeSockpuppetSignals,
  fetchAdminDiscussionThreads,
  fetchAllLgpdRequests,
  fetchSockpuppetCases,
} from '../lib/adminGovernanceService';
import {
  type AdminDashboardSnapshot,
  type AdminEditEntry,
  type AdminUserRow,
  applySanctionToUser,
  blockUserAccount,
  deletePageAsAdmin,
  executeLgpdUserRemoval,
  fetchAdminDashboardData,
  notifyUserDiscussionPage,
  removeRevisionEditAsAdmin,
  type SanctionSeverity,
  setUserGovernanceRole,
  unblockUserAccount,
} from '../lib/adminService';
import { exportPublicWikiArchiveZip } from '../lib/archiveExportService';
import { exportAllWikiPagesJsonZip } from '../lib/wikiPagesBackupService';
import {
  resolveExternalLinkConfig,
  type SiteExtensionsState,
} from '../lib/extensionsService';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import {
  buildEditDiffHash,
  buildPageHistoryHash,
  buildPageInspectHash,
  type PageHashOptions,
} from '../lib/diffLinks';
import {
  fetchGovernanceBotFindings,
  fetchGovernanceBots,
  type ResolvedGovernanceBot,
  syncNewArticleFindingsForBureaucrat,
} from '../lib/governanceBotsService';
import { updateWikiPage } from '../lib/wikiService';
import { isTemplatePage } from '../services/templateService';
import type {
  AdminDiscussionThread,
  AdminNotification,
  GovernanceBotFinding,
  GovernanceRole,
  LgpdErasureMode,
  LgpdRequest,
  SockpuppetCase,
  WikiPage,
} from '../types/wiki';
import {
  dispatchImmediateSockpuppetNotifications,
  isExcludedBureaucratTarget,
  isHighRiskSockpuppetPair,
  updateAdminNotificationStatus,
} from '../lib/notificationService';
import { computeAccountTrustProfile } from '../lib/verificationService';
import { AdminDiscussionPanel } from './AdminDiscussionPanel';
import { AdminExclusiveCollectionsPanel } from './AdminExclusiveCollectionsPanel';
import { AdminLgpdRequestsPanel } from './AdminLgpdRequestsPanel';
import { AdminSockpuppetPanel } from './AdminSockpuppetPanel';
import { AdminTemplatesPanel } from './AdminTemplatesPanel';
import { BureaucratAuditBotsPanel } from './BureaucratAuditBotsPanel';
import { DatabaseBackupPanel } from './DatabaseBackupPanel';
import { ExtensionsManagerPanel } from './ExtensionsManagerPanel';
import { RepoUpdatesPanel } from './RepoUpdatesPanel';
import { TagManagementPanel } from './TagManagementPanel';
import { VerificationBadge } from './VerificationBadge';
import { WikiPagesJsonBackupTool } from './WikiPagesJsonBackupTool';

export type AdminTab =
  | 'users'
  | 'sockpuppets'
  | 'edits'
  | 'pages'
  | 'tags'
  | 'templates'
  | 'lgpd'
  | 'discussions'
  | 'bots'
  | 'extensions'
  | 'vault'
  | 'backup'
  | 'updates';

interface AdminConsoleViewProps {
  currentUser: User;
  currentUserRole: GovernanceRole;
  extensionsState: SiteExtensionsState;
  siteTitle?: string;
  allPublicPages?: WikiPage[];
  adminNotifications?: AdminNotification[];
  requestedTab?: { tab: AdminTab; nonce: number } | null;
  onSelectPage: (slug: string, options?: PageHashOptions) => void;
  onRefreshGlobalPages?: () => void;
}

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  currentUser,
  currentUserRole,
  extensionsState,
  siteTitle,
  allPublicPages,
  adminNotifications = [],
  requestedTab,
  onSelectPage,
  onRefreshGlobalPages,
}) => {
  const isBureaucrat = currentUserRole === 'bureaucrat';
  const isZipExportEnabled = extensionsState.byId['zip-archive']?.enabled !== false;
  const externalLinkConfig = React.useMemo(
    () => resolveExternalLinkConfig(extensionsState),
    [extensionsState]
  );

  const [tab, setTab] = React.useState<AdminTab>(requestedTab?.tab ?? 'users');
  const [snapshot, setSnapshot] = React.useState<AdminDashboardSnapshot | null>(null);
  const [sockpuppetCases, setSockpuppetCases] = React.useState<SockpuppetCase[]>([]);
  const [lgpdRequests, setLgpdRequests] = React.useState<LgpdRequest[]>([]);
  const [adminThreads, setAdminThreads] = React.useState<AdminDiscussionThread[]>([]);
  const [governanceBots, setGovernanceBots] = React.useState<ResolvedGovernanceBot[]>([]);
  const [botFindings, setBotFindings] = React.useState<GovernanceBotFinding[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = React.useState<string | null>(null);
  const [feedbackDiscussionSlug, setFeedbackDiscussionSlug] = React.useState<string | null>(null);

  const [userSearch, setUserSearch] = React.useState('');
  const [userFilter, setUserFilter] = React.useState<'all' | 'staff' | 'blocked'>('all');
  const [editSearch, setEditSearch] = React.useState('');
  const [pageSearch, setPageSearch] = React.useState('');
  const [focusVerifyUid, setFocusVerifyUid] = React.useState<string | null>(null);
  const [focusExtensionId, setFocusExtensionId] = React.useState<string | null>(null);

  // Action states
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [blockModalUser, setBlockModalUser] = React.useState<{
    uid: string;
    displayName: string;
    pageSlug?: string;
    pageTitle?: string;
    version?: number;
  } | null>(null);
  const [blockReason, setBlockReason] = React.useState('');

  const [sanctionModalTarget, setSanctionModalTarget] = React.useState<{
    uid: string;
    displayName: string;
    pageSlug?: string;
    pageTitle?: string;
    version?: number;
  } | null>(null);
  const [sanctionSeverity, setSanctionSeverity] = React.useState<SanctionSeverity>('warning');
  const [sanctionLabel, setSanctionLabel] = React.useState('');
  const [sanctionReason, setSanctionReason] = React.useState('');

  const [lgpdModalUser, setLgpdModalUser] = React.useState<AdminUserRow | null>(null);
  const [lgpdMode, setLgpdMode] = React.useState<LgpdErasureMode>('anonymize');
  const [lgpdConfirmText, setLgpdConfirmText] = React.useState('');

  const [confirmDeletePageSlug, setConfirmDeletePageSlug] = React.useState<string | null>(null);
  const [showPagesRestorePanel, setShowPagesRestorePanel] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data, cases, requests, threads, botsData, findingsData] = await Promise.all([
        fetchAdminDashboardData(),
        fetchSockpuppetCases(),
        fetchAllLgpdRequests(),
        fetchAdminDiscussionThreads(),
        isBureaucrat ? fetchGovernanceBots() : Promise.resolve([]),
        isBureaucrat ? fetchGovernanceBotFindings() : Promise.resolve([]),
      ]);
      setSnapshot(data);
      setSockpuppetCases(cases);
      setLgpdRequests(requests);
      setAdminThreads(threads);
      setGovernanceBots(botsData);
      setBotFindings(findingsData);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load administration data.');
    } finally {
      setLoading(false);
    }
  }, [isBureaucrat]);

  const reloadCases = React.useCallback(async () => {
    const cases = await fetchSockpuppetCases();
    setSockpuppetCases(cases);
  }, []);

  const reloadThreads = React.useCallback(async () => {
    const threads = await fetchAdminDiscussionThreads();
    setAdminThreads(threads);
  }, []);

  const reloadBotsData = React.useCallback(async () => {
    if (!isBureaucrat) return;
    const [botsData, findingsData] = await Promise.all([
      fetchGovernanceBots(),
      fetchGovernanceBotFindings(),
    ]);
    setGovernanceBots(botsData);
    setBotFindings(findingsData);
  }, [isBureaucrat]);

  const handlePanelFeedback = React.useCallback((msg: string) => {
    setErrorMsg(null);
    setFeedbackDiscussionSlug(null);
    setFeedbackMsg(msg);
  }, []);

  const handlePanelError = React.useCallback((msg: string) => {
    setFeedbackMsg(null);
    setFeedbackDiscussionSlug(null);
    setErrorMsg(msg);
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  React.useEffect(() => {
    if (requestedTab) {
      setTab(requestedTab.tab);
    }
  }, [requestedTab]);

  const autoSpiSigRef = React.useRef<string>('');
  React.useEffect(() => {
    if (!snapshot) return;
    const pairs = analyzeSockpuppetSignals(
      snapshot.users,
      snapshot.recentEdits,
      sockpuppetCases
    );
    const highRiskKeys = pairs
      .filter((p) => isHighRiskSockpuppetPair(p))
      .filter((p) => !isExcludedBureaucratTarget(p.userA) && !isExcludedBureaucratTarget(p.userB))
      .map((p) => p.pairKey);
    const activeCaseKeys = sockpuppetCases
      .filter((c) => c.status === 'open' || c.status === 'confirmed')
      .map((c) => `${c.id}:${c.status}`);
    if (highRiskKeys.length === 0 && activeCaseKeys.length === 0) return;

    const sig = [...highRiskKeys, ...activeCaseKeys].sort().join('|');
    if (autoSpiSigRef.current === sig) return;
    autoSpiSigRef.current = sig;

    void dispatchImmediateSockpuppetNotifications({
      pairs,
      cases: sockpuppetCases,
      users: snapshot.users,
      actor: currentUser,
    });
  }, [snapshot, sockpuppetCases, currentUser]);

  const autoNewArticlesBotSigRef = React.useRef<string>('');
  React.useEffect(() => {
    if (!isBureaucrat || !snapshot || governanceBots.length === 0) return;
    const newArticlesBot = governanceBots.find((b) => b.id === 'bot-new-articles-audit');
    if (!newArticlesBot?.enabled) return;

    const v1Slugs = snapshot.pages
      .filter((p) => p.version === 1)
      .map((p) => p.slug)
      .sort()
      .join(',');
    const sig = `${newArticlesBot.enabled}:${newArticlesBot.severityThreshold}:${v1Slugs}`;
    if (autoNewArticlesBotSigRef.current === sig) return;
    autoNewArticlesBotSigRef.current = sig;

    let cancelled = false;
    void syncNewArticleFindingsForBureaucrat({
      bots: governanceBots,
      existingFindings: botFindings,
      snapshot,
      actor: currentUser,
    }).then((res) => {
      if (!cancelled && res.newFindingsCount > 0) {
        void reloadBotsData();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isBureaucrat, snapshot, governanceBots, botFindings, currentUser, reloadBotsData]);

  const pagesBySlug = React.useMemo(() => {
    const map = new Map<string, WikiPage>();
    for (const p of snapshot?.pages ?? []) {
      map.set(p.slug, p);
    }
    return map;
  }, [snapshot?.pages]);

  const filteredUsers = React.useMemo(() => {
    const users = snapshot?.users ?? [];
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'staff' && u.role === 'member') return false;
      if (userFilter === 'blocked' && !u.blocked) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [snapshot?.users, userSearch, userFilter]);

  const filteredEdits = React.useMemo(() => {
    const edits = snapshot?.recentEdits ?? [];
    const q = editSearch.trim().toLowerCase();
    if (!q) return edits;
    return edits.filter(
      (e) =>
        e.pageTitle.toLowerCase().includes(q) ||
        e.pageSlug.toLowerCase().includes(q) ||
        e.editorName.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q)
    );
  }, [snapshot?.recentEdits, editSearch]);

  const filteredPages = React.useMemo(() => {
    const pages = snapshot?.pages ?? [];
    const q = pageSearch.trim().toLowerCase();
    const sorted = [...pages].sort(
      (a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0)
    );
    if (!q) return sorted;
    return sorted.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.lastEditorName.toLowerCase().includes(q)
    );
  }, [snapshot?.pages, pageSearch]);

  const templatePages = React.useMemo(
    () => (snapshot?.pages ?? []).filter((p) => isTemplatePage(p)),
    [snapshot?.pages]
  );

  const exportSourcePages = React.useMemo(
    () => (allPublicPages && allPublicPages.length > 0 ? allPublicPages : snapshot?.pages ?? []),
    [allPublicPages, snapshot?.pages]
  );

  const publicArchiveCount = React.useMemo(
    () => exportSourcePages.filter((p) => p.visibility === 'public').length,
    [exportSourcePages]
  );

  const handleExportPublicZip = async () => {
    setBusyKey('export:zip');
    setErrorMsg(null);
    setFeedbackMsg(null);
    setFeedbackDiscussionSlug(null);
    try {
      const result = await exportPublicWikiArchiveZip(exportSourcePages, siteTitle);
      const sizeKb = Math.max(1, Math.round(result.byteSize / 1024));
      setFeedbackMsg(
        `Exported ${result.pageCount} public Markdown ${
          result.pageCount === 1 ? 'file' : 'files'
        } into ${result.fileName} (${sizeKb} KB).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create ZIP archive.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportAllPagesJsonZip = async () => {
    setBusyKey('export:pages-json-zip');
    setErrorMsg(null);
    setFeedbackMsg(null);
    setFeedbackDiscussionSlug(null);
    try {
      const result = await exportAllWikiPagesJsonZip(currentUser, siteTitle);
      const sizeKb = Math.max(1, Math.round(result.byteSize / 1024));
      setFeedbackMsg(
        `Exported ${result.pageCount} wiki ${
          result.pageCount === 1 ? 'page' : 'pages'
        } (${result.publicCount} public, ${result.privateCount} private) as individual .json files into ${result.fileName} (${sizeKb} KB).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to export wiki pages JSON ZIP.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRoleChange = async (target: AdminUserRow, nextRole: GovernanceRole) => {
    if (!isBureaucrat || target.isBootstrappedOwner || target.uid === currentUser.uid) return;
    setBusyKey(`role:${target.uid}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    setFeedbackDiscussionSlug(null);
    try {
      await setUserGovernanceRole(target.uid, nextRole, currentUser);
      setFeedbackMsg(`Updated role for ${target.displayName} to ${nextRole}.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update governance role.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockModalUser) return;
    setBusyKey(`block:${blockModalUser.uid}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    setFeedbackDiscussionSlug(null);
    try {
      const notice = await blockUserAccount(
        blockModalUser.uid,
        blockModalUser.displayName,
        blockReason || 'Blocked by wiki moderation',
        currentUser,
        {
          pageSlug: blockModalUser.pageSlug,
          pageTitle: blockModalUser.pageTitle,
          version: blockModalUser.version,
        }
      );
      setFeedbackMsg(
        [
          `Blocked user ${blockModalUser.displayName}. Write permissions revoked`,
          notice.personalPageSlug
            ? `{{Bloqueio}} inserted on :${notice.personalPageSlug}`
            : null,
          notice.notified && notice.discussionPageSlug
            ? `notification inserted into :${notice.discussionPageSlug}`
            : null,
        ]
          .filter(Boolean)
          .join('; ') + '.'
      );
      setFeedbackDiscussionSlug(notice.notified ? notice.discussionPageSlug : null);
      setBlockModalUser(null);
      setBlockReason('');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to block user.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnblock = async (target: AdminUserRow) => {
    setBusyKey(`unblock:${target.uid}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    setFeedbackDiscussionSlug(null);
    try {
      const notice = await unblockUserAccount(target.uid, target.displayName, currentUser);
      setFeedbackMsg(
        notice.notified && notice.discussionPageSlug
          ? `Unblocked user ${target.displayName}. Notification inserted into :${notice.discussionPageSlug}.`
          : `Unblocked user ${target.displayName}.`
      );
      setFeedbackDiscussionSlug(notice.notified ? notice.discussionPageSlug : null);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to unblock user.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmSanction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sanctionModalTarget) return;
    setBusyKey(`sanction:${sanctionModalTarget.uid}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    setFeedbackDiscussionSlug(null);
    try {
      const res = await applySanctionToUser({
        targetUid: sanctionModalTarget.uid,
        targetDisplayName: sanctionModalTarget.displayName,
        actor: currentUser,
        severity: sanctionSeverity,
        sanctionLabel: sanctionLabel.trim() || undefined,
        reason: sanctionReason.trim(),
        pageSlug: sanctionModalTarget.pageSlug,
        pageTitle: sanctionModalTarget.pageTitle,
        version: sanctionModalTarget.version,
      });
      const actionDesc = res.blockedApplied
        ? `Sanction & account block applied to ${sanctionModalTarget.displayName}`
        : `Sanction applied to ${sanctionModalTarget.displayName}`;
      setFeedbackMsg(
        [
          actionDesc,
          res.blockedApplied && res.personalPageSlug
            ? `{{Bloqueio}} inserted on :${res.personalPageSlug}`
            : null,
          res.notified && res.discussionPageSlug
            ? `Notification inserted into :${res.discussionPageSlug}`
            : null,
        ]
          .filter(Boolean)
          .join('. ') + '.'
      );
      setFeedbackDiscussionSlug(res.notified ? res.discussionPageSlug : null);
      setSanctionModalTarget(null);
      setSanctionLabel('');
      setSanctionReason('');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to apply sanction.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveEdit = async (edit: AdminEditEntry) => {
    const parentPage = pagesBySlug.get(edit.pageSlug);
    if (!parentPage) return;
    const revsForPage = (snapshot?.recentEdits ?? []).filter((r) => r.pageSlug === edit.pageSlug);

    setBusyKey(`edit:${edit.pageSlug}:${edit.id}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    setFeedbackDiscussionSlug(null);
    try {
      const { outcome, discussionPageSlug, notified } = await removeRevisionEditAsAdmin(
        parentPage,
        edit,
        revsForPage,
        currentUser
      );
      const noticeSuffix =
        notified && discussionPageSlug
          ? ` Notification inserted into :${discussionPageSlug}.`
          : '';
      if (outcome === 'deleted-page') {
        setFeedbackMsg(`Deleted single-revision page :${edit.pageSlug}.${noticeSuffix}`);
      } else if (outcome === 'reverted-and-removed') {
        setFeedbackMsg(
          `Reverted :${edit.pageSlug} to previous revision and removed edit v${edit.version}.${noticeSuffix}`
        );
      } else {
        setFeedbackMsg(
          `Removed revision v${edit.version} from :${edit.pageSlug}.${noticeSuffix}`
        );
      }
      setFeedbackDiscussionSlug(notified ? discussionPageSlug : null);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove edit.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePageLock = async (page: WikiPage) => {
    setBusyKey(`lock:${page.slug}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    setFeedbackDiscussionSlug(null);
    try {
      const nextLocked = !page.isLocked;
      await updateWikiPage(
        page,
        {
          slug: page.slug,
          title: page.title,
          content: page.content,
          category: page.category,
          tags: page.tags,
          visibility: page.visibility,
          isLocked: nextLocked,
          summary: nextLocked ? 'Moderation: locked page' : 'Moderation: unlocked page',
        },
        currentUser,
        true
      );

      let noticeSlug: string | null = null;
      if (page.authorId !== currentUser.uid) {
        const notice = await notifyUserDiscussionPage({
          targetUid: page.authorId,
          targetDisplayName: page.authorName,
          actor: currentUser,
          kind: nextLocked ? 'page-locked' : 'page-unlocked',
          reason: nextLocked
            ? `Page :${page.slug} was locked for editing by administration.`
            : `Editing protection for page :${page.slug} was lifted by administration.`,
          pageSlug: page.slug,
          pageTitle: page.title,
          version: page.version + 1,
        });
        if (notice.notified && notice.discussionPageSlug) {
          noticeSlug = notice.discussionPageSlug;
        }
      }

      setFeedbackMsg(
        noticeSlug
          ? `${nextLocked ? 'Locked' : 'Unlocked'} page :${page.slug}. Notification inserted into :${noticeSlug}.`
          : `${nextLocked ? 'Locked' : 'Unlocked'} page :${page.slug}.`
      );
      setFeedbackDiscussionSlug(noticeSlug);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update page lock.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePage = async (slug: string) => {
    setBusyKey(`delpage:${slug}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    setFeedbackDiscussionSlug(null);
    try {
      const notice = await deletePageAsAdmin(slug, currentUser);
      setConfirmDeletePageSlug(null);
      setFeedbackMsg(
        notice.notified && notice.discussionPageSlug
          ? `Deleted page :${slug} and all revisions/comments. Notification inserted into :${notice.discussionPageSlug}.`
          : `Deleted page :${slug} and all revisions/comments.`
      );
      setFeedbackDiscussionSlug(notice.notified ? notice.discussionPageSlug : null);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete page.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExecuteLgpd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lgpdModalUser || lgpdConfirmText.trim().toUpperCase() !== 'ERASE') return;

    setBusyKey(`lgpd:${lgpdModalUser.uid}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const result = await executeLgpdUserRemoval(
        lgpdModalUser.uid,
        lgpdMode,
        currentUser,
        isBureaucrat
      );
      setFeedbackMsg(`LGPD erasure completed for ${lgpdModalUser.displayName}. ${result.summary}`);
      setLgpdModalUser(null);
      setLgpdConfirmText('');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to execute LGPD data erasure.');
    } finally {
      setBusyKey(null);
    }
  };

  const blockedCount = (snapshot?.users ?? []).filter((u) => Boolean(u.blocked)).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
            wiki / governance / {isBureaucrat ? 'bureaucrat' : 'administrator'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 mt-1">
            Bureaucrats & Administrators Console
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Manage collaborators, review recent edits across all pages, enforce blocks, and process
            LGPD data erasure requests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh data</span>
        </button>
      </div>

      {/* Feedback & Error Notices */}
      {errorMsg && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300">
          {errorMsg}
        </div>
      )}
      {feedbackMsg && (
        <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2">
          <span>{feedbackMsg}</span>
          {feedbackDiscussionSlug && (
            <button
              type="button"
              onClick={() => onSelectPage(feedbackDiscussionSlug)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-400/60 dark:border-emerald-700 bg-white dark:bg-[#0b0f17] text-emerald-800 dark:text-emerald-300 font-medium hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-3 h-3" />
              <span>Open discussion page</span>
            </button>
          )}
        </div>
      )}

      {/* 4-Column Summary Strip (Single Elevation Hairline Grid) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/60 dark:bg-[#0b0f17]">
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Collaborators</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {loading ? '—' : snapshot?.users.length ?? 0}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Blocked Accounts</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {loading ? '—' : blockedCount}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Pages</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {loading ? '—' : snapshot?.pages.length ?? 0}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Recorded Edits</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {loading ? '—' : snapshot?.recentEdits.length ?? 0}
          </div>
        </div>
      </div>

      {/* Segmented Console Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'users'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Users & Roles ({snapshot?.users.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('sockpuppets')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'sockpuppets'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Account Verification (
            {(snapshot?.users ?? []).filter((u) => u.verification?.status === 'pending').length +
              sockpuppetCases.filter((c) => c.status === 'open').length}
            )
          </button>
          <button
            type="button"
            onClick={() => setTab('edits')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              tab === 'edits'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <span>Recent Edits ({snapshot?.recentEdits.length ?? 0})</span>
            {adminNotifications.some((n) => n.kind === 'vandalism-alert' && n.status === 'open') && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-red-700 text-white leading-none tabular-nums">
                {
                  adminNotifications.filter(
                    (n) => n.kind === 'vandalism-alert' && n.status === 'open'
                  ).length
                }
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('pages')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'pages'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            All Pages ({snapshot?.pages.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('tags')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'tags'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Tags
          </button>
          <button
            type="button"
            onClick={() => setTab('templates')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'templates'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Templates ({templatePages.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('lgpd')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'lgpd'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            LGPD Requests (
            {lgpdRequests.filter((r) => r.status === 'pending' || r.status === 'in-review').length})
          </button>
          <button
            type="button"
            onClick={() => setTab('discussions')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'discussions'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Admin Discussion ({adminThreads.filter((t) => t.status === 'open').length})
          </button>
          {isBureaucrat && (
            <button
              type="button"
              onClick={() => setTab('bots')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'bots'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Audit Bots ({botFindings.filter((f) => f.status === 'open').length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('extensions')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'extensions'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Extensions ({extensionsState.list.filter((e) => e.enabled).length}/
            {extensionsState.list.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('vault')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'vault'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Cofre Admin
          </button>
          <button
            type="button"
            onClick={() => setTab('backup')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'backup'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Database & Explorer
          </button>
          <button
            type="button"
            onClick={() => setTab('updates')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'updates'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Repo Updates
          </button>
        </div>

        {!isBureaucrat && (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Signed in as Administrator · Role promotions require Bureaucrat privileges
          </span>
        )}
      </div>

      {/* Loading Skeleton */}
      {loading && !snapshot ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <>
          {/* TAB 1: USERS & ROLES */}
          {tab === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setUserFilter('all')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      userFilter === 'all'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserFilter('staff')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      userFilter === 'staff'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    Bureaucrats & Admins
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserFilter('blocked')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      userFilter === 'blocked'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    Blocked ({blockedCount})
                  </button>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Filter by name, email, or UID..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                  />
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="py-12 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17]">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No users match the selected filters.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0f1623] text-xs font-semibold text-slate-600 dark:text-slate-400">
                          <th className="py-2.5 px-4">Collaborator</th>
                          <th className="py-2.5 px-4">Email (Private PII)</th>
                          <th className="py-2.5 px-4">Role</th>
                          <th className="py-2.5 px-4">Verification</th>
                          <th className="py-2.5 px-4 text-right">Pages / Edits</th>
                          <th className="py-2.5 px-4">Status</th>
                          <th className="py-2.5 px-4 text-right">Moderation & LGPD</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                        {filteredUsers.map((u) => {
                          const isSelf = u.uid === currentUser.uid;
                          const canModerateTarget =
                            !isSelf &&
                            !u.isBootstrappedOwner &&
                            (isBureaucrat || u.role === 'member');

                          return (
                            <tr
                              key={u.uid}
                              className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5">
                                  {u.photoURL ? (
                                    <img
                                      src={u.photoURL}
                                      alt={u.displayName}
                                      referrerPolicy="no-referrer"
                                      className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                    />
                                  ) : (
                                    <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center shrink-0">
                                      {u.displayName.charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                        {u.displayName}
                                      </span>
                                      {u.personalPageSlug && (
                                        <button
                                          type="button"
                                          onClick={() => onSelectPage(u.personalPageSlug!)}
                                          title={`Open :${u.personalPageSlug}`}
                                          className="text-blue-700 dark:text-blue-400 hover:text-blue-800 shrink-0"
                                        >
                                          <ExternalLink className="w-3 h-3" />
                                        </button>
                                      )}
                                      {u.discussionPageSlug && (
                                        <button
                                          type="button"
                                          onClick={() => onSelectPage(u.discussionPageSlug!)}
                                          title={`Open discussion page :${u.discussionPageSlug}`}
                                          className="text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 shrink-0"
                                        >
                                          <MessageSquare className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                                      {u.uid}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 px-4 text-xs font-mono text-slate-600 dark:text-slate-300">
                                {u.email ?? '—'}
                              </td>

                              <td className="py-3 px-4 text-xs">
                                {isBureaucrat && !u.isBootstrappedOwner && !isSelf ? (
                                  <select
                                    aria-label={`Governance role for ${u.displayName}`}
                                    value={u.role}
                                    disabled={busyKey === `role:${u.uid}`}
                                    onChange={(e) =>
                                      void handleRoleChange(u, e.target.value as GovernanceRole)
                                    }
                                    className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-700"
                                  >
                                    <option value="member">Member</option>
                                    <option value="admin">Administrator</option>
                                    <option value="bureaucrat">Bureaucrat</option>
                                  </select>
                                ) : (
                                  <span
                                    className={`inline-flex items-center gap-1 font-medium ${
                                      u.role === 'bureaucrat'
                                        ? 'text-blue-700 dark:text-blue-400'
                                        : u.role === 'admin'
                                        ? 'text-slate-900 dark:text-slate-100'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {u.role === 'bureaucrat' && <ShieldAlert className="w-3.5 h-3.5" />}
                                    {u.role === 'admin' && <Shield className="w-3.5 h-3.5" />}
                                    <span>
                                      {u.role === 'bureaucrat'
                                        ? 'Bureaucrat'
                                        : u.role === 'admin'
                                        ? 'Administrator'
                                        : 'Member'}
                                    </span>
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-4 text-xs">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <VerificationBadge
                                      profile={computeAccountTrustProfile({
                                        emailVerified: u.emailVerified,
                                        role: u.role,
                                        isBootstrappedOwner: u.isBootstrappedOwner,
                                        editCount: u.editCount,
                                        createdAt: u.createdAt,
                                        accountCreatedAt: u.accountCreatedAt,
                                        verification: u.verification,
                                      })}
                                      compact
                                    />
                                    {(isBureaucrat || (!isSelf && !u.isBootstrappedOwner)) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFocusVerifyUid(u.uid);
                                          setTab('sockpuppets');
                                        }}
                                        title="Review or grant verification badge"
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                      >
                                        <BadgeCheck className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                                        <span>
                                          {u.verification?.status === 'pending' ? 'Review' : 'Verify'}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                    {u.emailVerified === true
                                      ? 'email confirmed'
                                      : u.emailVerified === false
                                      ? 'email unverified'
                                      : 'legacy session'}
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                                {u.pageCount} / {u.editCount}
                              </td>

                              <td className="py-3 px-4 text-xs">
                                {u.blocked ? (
                                  <div>
                                    <span className="font-medium text-red-700 dark:text-red-400">
                                      Blocked
                                    </span>
                                    <div
                                      className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]"
                                      title={u.blocked.reason}
                                    >
                                      {u.blocked.reason}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                    Active
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  {canModerateTarget ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSanctionModalTarget({
                                            uid: u.uid,
                                            displayName: u.displayName,
                                          });
                                          setSanctionSeverity('warning');
                                          setSanctionLabel('');
                                          setSanctionReason('');
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap shrink-0"
                                      >
                                        <AlertTriangle className="w-3 h-3" />
                                        <span>Sanction</span>
                                      </button>

                                      {u.blocked ? (
                                        <button
                                          type="button"
                                          disabled={busyKey === `unblock:${u.uid}`}
                                          onClick={() => void handleUnblock(u)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50"
                                        >
                                          <Unlock className="w-3 h-3" />
                                          <span>Unblock</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setBlockModalUser({
                                              uid: u.uid,
                                              displayName: u.displayName,
                                            });
                                            setBlockReason('');
                                          }}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 whitespace-nowrap shrink-0"
                                        >
                                          <Ban className="w-3 h-3" />
                                          <span>Block</span>
                                        </button>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setLgpdModalUser(u);
                                          setLgpdMode('anonymize');
                                          setLgpdConfirmText('');
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0"
                                      >
                                        <UserX className="w-3 h-3" />
                                        <span>LGPD Erase</span>
                                      </button>
                                    </>
                                  ) : (
                                    <span className="text-xs text-slate-400">
                                      {isSelf
                                        ? 'Current session'
                                        : u.isBootstrappedOwner
                                        ? 'Primary Bureaucrat'
                                        : 'Protected'}
                                    </span>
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
            </div>
          )}

          {/* TAB 1B: ACCOUNT VERIFICATION & SOCKPUPPET INVESTIGATION */}
          {tab === 'sockpuppets' && (
            <AdminSockpuppetPanel
              currentUser={currentUser}
              isBureaucrat={isBureaucrat}
              users={snapshot?.users ?? []}
              recentEdits={snapshot?.recentEdits ?? []}
              cases={sockpuppetCases}
              focusVerifyUid={focusVerifyUid}
              onClearFocusVerifyUid={() => setFocusVerifyUid(null)}
              onSelectPage={onSelectPage}
              onBlockUser={(target) => {
                setBlockModalUser(target);
                setBlockReason('');
              }}
              onReloadCases={reloadCases}
              onReloadDashboard={loadData}
              onFeedback={handlePanelFeedback}
              onError={handlePanelError}
            />
          )}

          {/* TAB 2: RECENT EDITS MODERATION */}
          {tab === 'edits' && (
            <div className="space-y-4">
              {(() => {
                const vandalismAlerts = adminNotifications.filter(
                  (n) => n.kind === 'vandalism-alert'
                );
                if (vandalismAlerts.length === 0) return null;
                const openCount = vandalismAlerts.filter((n) => n.status === 'open').length;
                return (
                  <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/25 overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-red-200/80 dark:border-red-900/50 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-red-900 dark:text-red-200">
                        <ShieldAlert className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                        <span>
                          Alertas de Possível Vandalismo ({openCount} aberto
                          {openCount === 1 ? '' : 's'} / {vandalismAlerts.length} total)
                        </span>
                      </div>
                      <span className="text-[11px] text-red-800/80 dark:text-red-300/80">
                        Editores que ignoraram o aviso e receberam a predefinição {'{{Possível vandalismo}}'}
                      </span>
                    </div>
                    <div className="divide-y divide-red-200/60 dark:divide-red-900/40 max-h-64 overflow-y-auto">
                      {vandalismAlerts.slice(0, 20).map((alert) => {
                        const alertBusy = busyKey === `vand-alert:${alert.id}`;
                        return (
                          <div
                            key={alert.id}
                            className={`px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              alert.status === 'resolved'
                                ? 'bg-white/60 dark:bg-[#0b0f17]/60 opacity-75'
                                : 'bg-white/90 dark:bg-[#0f1623]/90'
                            }`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold uppercase rounded ${
                                    alert.severity === 'critical'
                                      ? 'bg-red-700 text-white'
                                      : 'bg-amber-600 text-white'
                                  }`}
                                >
                                  {alert.severity}
                                </span>
                                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                                  {alert.status}
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {alert.title}
                                </span>
                                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                  · {formatRelativeTime(alert.createdAt)}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                                {alert.message}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {alert.relatedId && (
                                <button
                                  type="button"
                                  onClick={() => onSelectPage(alert.relatedId, { tab: 'read' })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Abrir página</span>
                                </button>
                              )}
                              {alert.relatedId && (
                                <button
                                  type="button"
                                  onClick={() => onSelectPage(alert.relatedId, { tab: 'history' })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                                >
                                  <span>Histórico</span>
                                </button>
                              )}
                              {alert.status !== 'resolved' && (
                                <button
                                  type="button"
                                  disabled={alertBusy}
                                  onClick={() => {
                                    setBusyKey(`vand-alert:${alert.id}`);
                                    void updateAdminNotificationStatus(
                                      alert.id,
                                      alert.status === 'open' ? 'acknowledged' : 'resolved',
                                      currentUser
                                    )
                                      .then(() =>
                                        handlePanelFeedback(
                                          alert.status === 'open'
                                            ? 'Alerta de possível vandalismo marcado como ciente.'
                                            : 'Alerta de possível vandalismo marcado como resolvido.'
                                        )
                                      )
                                      .catch((err) =>
                                        handlePanelError(
                                          err instanceof Error
                                            ? err.message
                                            : 'Falha ao atualizar status do alerta.'
                                        )
                                      )
                                      .finally(() => setBusyKey(null));
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                  {alert.status === 'open' ? 'Dar ciência' : 'Resolver'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Every revision saved across all public and private pages. Removing a live edit
                  reverts the page to its previous clean snapshot.
                </p>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={editSearch}
                    onChange={(e) => setEditSearch(e.target.value)}
                    placeholder="Filter page, :slug, editor, or summary..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                  />
                </div>
              </div>

              {filteredEdits.length === 0 ? (
                <div className="py-12 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17]">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No edits match your search filter.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0f1623] text-xs font-semibold text-slate-600 dark:text-slate-400">
                          <th className="py-2.5 px-4">Page</th>
                          <th className="py-2.5 px-4">Editor</th>
                          <th className="py-2.5 px-4">Change summary</th>
                          <th className="py-2.5 px-4 text-right">Version</th>
                          <th className="py-2.5 px-4 text-right">When</th>
                          <th className="py-2.5 px-4 text-right">Moderation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                        {filteredEdits.map((edit) => {
                          const editBusy = busyKey === `edit:${edit.pageSlug}:${edit.id}`;
                          const editorUser = (snapshot?.users ?? []).find(
                            (u) => u.uid === edit.editorId
                          );
                          const canBlockEditor =
                            edit.editorId !== currentUser.uid &&
                            edit.editorId !== 'lgpd-anonymized' &&
                            !editorUser?.isBootstrappedOwner &&
                            !editorUser?.blocked &&
                            (isBureaucrat || !editorUser || editorUser.role === 'member');

                          return (
                            <tr
                              key={`${edit.pageSlug}-${edit.id}`}
                              className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                            >
                              <td className="py-3 px-4">
                                <button
                                  type="button"
                                  onClick={() => onSelectPage(edit.pageSlug)}
                                  className="text-left font-medium text-blue-700 dark:text-blue-400 hover:underline"
                                >
                                  {edit.pageTitle}
                                </button>
                                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                                  :{edit.pageSlug}
                                  {edit.pageVisibility === 'private' ? ' · Private' : ''}
                                </div>
                              </td>

                              <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                                <div>{edit.editorName}</div>
                                <div className="font-mono text-[11px] text-slate-400 truncate max-w-[140px]">
                                  {edit.editorId}
                                </div>
                              </td>

                              <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-[240px] truncate">
                                {edit.summary || 'No summary'}
                              </td>

                              <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <a
                                    href={buildPageInspectHash(edit.pageSlug, edit.version)}
                                    onClick={(e) => {
                                      if (
                                        e.metaKey ||
                                        e.ctrlKey ||
                                        e.shiftKey ||
                                        e.altKey ||
                                        e.button !== 0
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      onSelectPage(edit.pageSlug, {
                                        tab: 'history',
                                        oldid: edit.version,
                                      });
                                    }}
                                    title={`Inspect revision v${edit.version}`}
                                    className="hover:text-blue-700 dark:hover:text-blue-400 hover:underline"
                                  >
                                    v{edit.version}
                                  </a>
                                  <span className="text-slate-400 dark:text-slate-500">
                                    (
                                    {edit.version > 1 ? (
                                      <a
                                        href={buildEditDiffHash(edit.pageSlug, edit.version)}
                                        onClick={(e) => {
                                          if (
                                            e.metaKey ||
                                            e.ctrlKey ||
                                            e.shiftKey ||
                                            e.altKey ||
                                            e.button !== 0
                                          ) {
                                            return;
                                          }
                                          e.preventDefault();
                                          onSelectPage(edit.pageSlug, {
                                            tab: 'history',
                                            diff: edit.version,
                                            oldid: 'prev',
                                          });
                                        }}
                                        title={`View diff for v${edit.version}`}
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
                                      href={buildPageHistoryHash(edit.pageSlug)}
                                      onClick={(e) => {
                                        if (
                                          e.metaKey ||
                                          e.ctrlKey ||
                                          e.shiftKey ||
                                          e.altKey ||
                                          e.button !== 0
                                        ) {
                                          return;
                                        }
                                        e.preventDefault();
                                        onSelectPage(edit.pageSlug, { tab: 'history' });
                                      }}
                                      title="View revision history"
                                      className="text-blue-700 dark:text-blue-400 hover:underline"
                                    >
                                      hist
                                    </a>
                                    )
                                  </span>
                                  {edit.isCurrentVersion ? ' · Live' : ''}
                                </div>
                              </td>

                              <td
                                className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap"
                                title={formatAbsoluteTime(edit.createdAt)}
                              >
                                {formatRelativeTime(edit.createdAt)}
                              </td>

                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    disabled={editBusy}
                                    onClick={() => void handleRemoveEdit(edit)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 disabled:opacity-50"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>
                                      {editBusy
                                        ? 'Removing...'
                                        : edit.isCurrentVersion
                                        ? 'Revert & Remove'
                                        : 'Remove'}
                                    </span>
                                  </button>

                                  {edit.editorId !== currentUser.uid &&
                                    edit.editorId !== 'lgpd-anonymized' &&
                                    !editorUser?.isBootstrappedOwner &&
                                    (isBureaucrat || !editorUser || editorUser.role === 'member') && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSanctionModalTarget({
                                            uid: edit.editorId,
                                            displayName: edit.editorName,
                                            pageSlug: edit.pageSlug,
                                            pageTitle: edit.pageTitle,
                                            version: edit.version,
                                          });
                                          setSanctionSeverity('edit-sanction');
                                          setSanctionLabel('');
                                          setSanctionReason(
                                            `Sanction applied to edit v${edit.version} on :${edit.pageSlug}`
                                          );
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap shrink-0"
                                      >
                                        <AlertTriangle className="w-3 h-3" />
                                        <span>Sanction Edit</span>
                                      </button>
                                    )}

                                  {canBlockEditor && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setBlockModalUser({
                                          uid: edit.editorId,
                                          displayName: edit.editorName,
                                          pageSlug: edit.pageSlug,
                                          pageTitle: edit.pageTitle,
                                          version: edit.version,
                                        });
                                        setBlockReason(
                                          `Moderation action on :${edit.pageSlug} (v${edit.version})`
                                        );
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 whitespace-nowrap shrink-0"
                                    >
                                      <Ban className="w-3 h-3" />
                                      <span>Block Editor</span>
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
            </div>
          )}

          {/* TAB 3: ALL PAGES */}
          {tab === 'pages' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Complete administrative view of all wiki pages including private drafts and
                  personal pages.
                </p>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    disabled={busyKey === 'export:pages-json-zip' || (snapshot?.pages.length ?? 0) === 0}
                    onClick={() => void handleExportAllPagesJsonZip()}
                    title="Export all wiki pages (public and private) to a ZIP file of individual JSON files"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {busyKey === 'export:pages-json-zip' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <FileArchive className="w-3.5 h-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                    )}
                    <span className="tabular-nums">
                      {busyKey === 'export:pages-json-zip'
                        ? 'Exporting JSON...'
                        : `Export Pages JSON (.zip) (${snapshot?.pages.length ?? 0})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPagesRestorePanel((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      showPagesRestorePanel
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>Bulk Restore (.zip / .json)</span>
                  </button>

                  {isZipExportEnabled && (
                    <button
                      type="button"
                      disabled={busyKey === 'export:zip' || publicArchiveCount === 0}
                      onClick={() => void handleExportPublicZip()}
                      title="Export all public wiki pages into a ZIP archive of Markdown files"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {busyKey === 'export:zip' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Archive className="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-slate-400" />
                      )}
                      <span className="tabular-nums">
                        {busyKey === 'export:zip'
                          ? 'Archiving...'
                          : `Export Public MD (.zip) (${publicArchiveCount})`}
                      </span>
                    </button>
                  )}

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={pageSearch}
                      onChange={(e) => setPageSearch(e.target.value)}
                      placeholder="Filter pages by title, :slug, or author..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                    />
                  </div>
                </div>
              </div>

              {showPagesRestorePanel && (
                <WikiPagesJsonBackupTool
                  currentUser={currentUser}
                  isBureaucrat={isBureaucrat}
                  siteTitle={siteTitle}
                  existingPages={snapshot?.pages ?? []}
                  variant="restore-panel"
                  inputId="pages-tab-wiki-pages-json-input"
                  onClose={() => setShowPagesRestorePanel(false)}
                  onAfterRestore={async () => {
                    await loadData();
                    onRefreshGlobalPages?.();
                  }}
                  onFeedback={handlePanelFeedback}
                  onError={handlePanelError}
                />
              )}

              {filteredPages.length === 0 ? (
                <div className="py-12 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17]">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No pages match your search filter.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0f1623] text-xs font-semibold text-slate-600 dark:text-slate-400">
                          <th className="py-2.5 px-4">Page</th>
                          <th className="py-2.5 px-4">Author / Last Editor</th>
                          <th className="py-2.5 px-4">Access</th>
                          <th className="py-2.5 px-4 text-right">Updated</th>
                          <th className="py-2.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                        {filteredPages.map((p) => (
                          <tr
                            key={p.slug}
                            className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() => onSelectPage(p.slug)}
                                className="text-left font-medium text-blue-700 dark:text-blue-400 hover:underline"
                              >
                                {p.title}
                              </button>
                              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                                <span>:{p.slug}</span>
                                <span>·</span>
                                <span className="tabular-nums">v{p.version}</span>
                                <span>
                                  (
                                  {p.version > 1 ? (
                                    <a
                                      href={buildEditDiffHash(p.slug, p.version)}
                                      onClick={(e) => {
                                        if (
                                          e.metaKey ||
                                          e.ctrlKey ||
                                          e.shiftKey ||
                                          e.altKey ||
                                          e.button !== 0
                                        ) {
                                          return;
                                        }
                                        e.preventDefault();
                                        onSelectPage(p.slug, {
                                          tab: 'history',
                                          diff: p.version,
                                          oldid: 'prev',
                                        });
                                      }}
                                      title={`View diff for v${p.version}`}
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
                                    href={buildPageHistoryHash(p.slug)}
                                    onClick={(e) => {
                                      if (
                                        e.metaKey ||
                                        e.ctrlKey ||
                                        e.shiftKey ||
                                        e.altKey ||
                                        e.button !== 0
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      onSelectPage(p.slug, { tab: 'history' });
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

                            <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                              <div>By {p.authorName}</div>
                              <div className="text-slate-400">Edited by {p.lastEditorName}</div>
                            </td>

                            <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                              {p.visibility === 'private' ? 'Private' : 'Public'}
                              {p.isLocked ? ' · Locked' : ''}
                            </td>

                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatRelativeTime(p.updatedAt)}
                            </td>

                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={busyKey === `lock:${p.slug}`}
                                  onClick={() => void handleTogglePageLock(p)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50"
                                >
                                  {p.isLocked ? (
                                    <>
                                      <Unlock className="w-3 h-3" />
                                      <span>Unlock</span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="w-3 h-3" />
                                      <span>Lock</span>
                                    </>
                                  )}
                                </button>

                                {confirmDeletePageSlug === p.slug ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyKey === `delpage:${p.slug}`}
                                      onClick={() => void handleDeletePage(p.slug)}
                                      className="px-2.5 py-1 text-xs font-medium rounded-md bg-red-700 text-white hover:bg-red-800 whitespace-nowrap shrink-0 disabled:opacity-50"
                                    >
                                      Confirm Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeletePageSlug(null)}
                                      className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeletePageSlug(p.slug)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3A: TAG MANAGEMENT */}
          {tab === 'tags' && (
            <TagManagementPanel
              pages={snapshot?.pages ?? []}
              user={currentUser}
              isAdmin={true}
              isBlocked={false}
              onSelectPage={onSelectPage}
              onAfterBulkUpdate={loadData}
              onNotify={(notice) => {
                setFeedbackDiscussionSlug(null);
                if (notice.tone === 'warning') {
                  setErrorMsg(notice.description);
                } else {
                  setFeedbackMsg(notice.description);
                }
              }}
            />
          )}

          {/* TAB 3B: COMMUNITY TEMPLATES MANAGEMENT */}
          {tab === 'templates' && (
            <AdminTemplatesPanel
              pages={templatePages}
              allWikiPages={snapshot?.pages ?? []}
              currentUser={currentUser}
              onSelectPage={onSelectPage}
              onReloadData={loadData}
              onFeedback={setFeedbackMsg}
              onError={setErrorMsg}
              externalLinkPrefix={externalLinkConfig.prefix}
              encodeExternalLinkTarget={externalLinkConfig.encodeTargetUrl}
            />
          )}

          {/* TAB 4: LGPD REQUESTS QUEUE & AUDIT LOG */}
          {tab === 'lgpd' && (
            <AdminLgpdRequestsPanel
              currentUser={currentUser}
              isBureaucrat={isBureaucrat}
              users={snapshot?.users ?? []}
              requests={lgpdRequests}
              lgpdLogs={snapshot?.lgpdLogs ?? []}
              onReloadData={loadData}
              onFeedback={handlePanelFeedback}
              onError={handlePanelError}
            />
          )}

          {/* TAB 4B: ADMINISTRATORS & BUREAUCRATS DISCUSSION AREA */}
          {tab === 'discussions' && (
            <AdminDiscussionPanel
              currentUser={currentUser}
              isBureaucrat={isBureaucrat}
              threads={adminThreads}
              onReloadThreads={reloadThreads}
              onFeedback={handlePanelFeedback}
              onError={handlePanelError}
            />
          )}

          {/* TAB 4B: BUREAUCRAT AUDIT BOTS */}
          {tab === 'bots' && (
            <BureaucratAuditBotsPanel
              currentUser={currentUser}
              isBureaucrat={isBureaucrat}
              bots={governanceBots}
              findings={botFindings}
              snapshot={snapshot}
              sockpuppetCases={sockpuppetCases}
              lgpdRequests={lgpdRequests}
              adminThreads={adminThreads}
              onReloadBotsData={reloadBotsData}
              onReloadThreads={reloadThreads}
              onInspectUser={(uidOrQuery) => {
                setUserSearch(uidOrQuery);
                setUserFilter('all');
                setTab('users');
              }}
              onSelectPage={onSelectPage}
              onFeedback={handlePanelFeedback}
              onError={handlePanelError}
            />
          )}

          {/* TAB 5: EXTENSIONS MANAGEMENT (Bureaucrat Config) */}
          {tab === 'extensions' && (
            <ExtensionsManagerPanel
              currentUser={currentUser}
              isBureaucrat={isBureaucrat}
              extensionsState={extensionsState}
              focusExtensionId={focusExtensionId}
              onClearFocusExtensionId={() => setFocusExtensionId(null)}
              existingPages={snapshot?.pages ?? []}
              siteTitle={siteTitle}
            />
          )}

          {/* TAB 5A: EXCLUSIVE ADMIN COLLECTIONS & SUBCOLLECTIONS */}
          {tab === 'vault' && (
            <AdminExclusiveCollectionsPanel
              currentUser={currentUser}
              currentUserRole={currentUserRole}
              pageCount={snapshot?.pages.length ?? allPublicPages?.length ?? 0}
              userCount={snapshot?.users.length ?? 0}
              onFeedback={handlePanelFeedback}
              onError={handlePanelError}
            />
          )}

          {/* TAB 5B: DATABASE JSON BACKUP & RESTORE */}
          {tab === 'backup' && (
            <DatabaseBackupPanel
              currentUser={currentUser}
              isBureaucrat={isBureaucrat}
              siteTitle={siteTitle}
              existingPages={snapshot?.pages ?? []}
              onAfterRestore={async () => {
                await loadData();
                onRefreshGlobalPages?.();
              }}
              onOpenExtensionManager={(extId) => {
                setFocusExtensionId(extId);
                setTab('extensions');
              }}
              onFeedback={handlePanelFeedback}
              onError={handlePanelError}
            />
          )}

          {/* TAB 6: GITHUB REPOSITORY UPDATES */}
          {tab === 'updates' && <RepoUpdatesPanel isBureaucrat={isBureaucrat} />}
        </>
      )}

      {/* BLOCK USER MODAL */}
      {blockModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]">
          <form
            onSubmit={handleConfirmBlock}
            className="w-full max-w-md bg-white dark:bg-[#0f1623] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Block Collaborator Account
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Blocking <strong>{blockModalUser.displayName}</strong> immediately revokes
                permission to create, edit, or delete pages and comments. A notification will be
                inserted automatically into the user&apos;s discussion page.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="block-reason-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Reason for block
              </label>
              <textarea
                id="block-reason-input"
                required
                rows={3}
                maxLength={300}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g., Repeated spam edits or policy violation"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBlockModalUser(null)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === `block:${blockModalUser.uid}` || !blockReason.trim()}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-700 text-white hover:bg-amber-800 disabled:opacity-50"
              >
                {busyKey === `block:${blockModalUser.uid}` ? 'Blocking...' : 'Confirm Block'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SANCTION / DISCUSSION NOTICE MODAL */}
      {sanctionModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]">
          <form
            onSubmit={handleConfirmSanction}
            className="w-full max-w-md bg-white dark:bg-[#0f1623] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs font-mono text-blue-700 dark:text-blue-400">
                Governance · Discussion Page Notification
              </p>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                Apply Sanction: {sanctionModalTarget.displayName}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                The official notification of this sanction will be inserted automatically into{' '}
                <strong>{sanctionModalTarget.displayName}</strong>&apos;s discussion page
                {sanctionModalTarget.pageSlug
                  ? ` (ref: :${sanctionModalTarget.pageSlug}${
                      typeof sanctionModalTarget.version === 'number'
                        ? ` v${sanctionModalTarget.version}`
                        : ''
                    })`
                  : ''}
                .
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="sanction-severity-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Sanction / action type
              </label>
              <select
                id="sanction-severity-select"
                value={sanctionSeverity}
                onChange={(e) => setSanctionSeverity(e.target.value as SanctionSeverity)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              >
                <option value="warning">Formal warning (Notice)</option>
                <option value="edit-sanction">Edit sanction / review</option>
                <option value="block">Sanction with immediate account block</option>
              </select>
            </div>

            {sanctionSeverity !== 'block' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="sanction-label-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Short sanction title (optional)
                </label>
                <input
                  id="sanction-label-input"
                  type="text"
                  maxLength={100}
                  value={sanctionLabel}
                  onChange={(e) => setSanctionLabel(e.target.value)}
                  placeholder="e.g., Editorial conduct warning"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="sanction-reason-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Reason / Notification description
              </label>
              <textarea
                id="sanction-reason-input"
                required
                rows={3}
                maxLength={300}
                value={sanctionReason}
                onChange={(e) => setSanctionReason(e.target.value)}
                placeholder="Describe the sanction or administrative action that will appear on the discussion page..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSanctionModalTarget(null)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === `sanction:${sanctionModalTarget.uid}` || !sanctionReason.trim()}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {busyKey === `sanction:${sanctionModalTarget.uid}`
                  ? 'Applying...'
                  : 'Apply & Notify'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LGPD DATA ERASURE MODAL */}
      {lgpdModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]">
          <form
            onSubmit={handleExecuteLgpd}
            className="w-full max-w-lg bg-white dark:bg-[#0f1623] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs font-mono text-red-700 dark:text-red-400">
                LGPD Compliance · Art. 18, VI
              </p>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                Erase Personal Data: {lgpdModalUser.displayName}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                This permanently removes the user&apos;s private email, collaborator profile,
                activity log, personal pages, and private drafts from Firestore.
              </p>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50">
                <input
                  type="radio"
                  name="lgpd-mode"
                  checked={lgpdMode === 'anonymize'}
                  onChange={() => setLgpdMode('anonymize')}
                  className="mt-0.5"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Erase PII & Anonymize Shared Contributions (Recommended)
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Deletes all personal/private data and personal pages, and replaces the
                    user&apos;s name/UID on shared public pages, revisions, and comments with
                    &ldquo;Removed User (LGPD)&rdquo;.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50">
                <input
                  type="radio"
                  name="lgpd-mode"
                  checked={lgpdMode === 'purge'}
                  onChange={() => setLgpdMode('purge')}
                  className="mt-0.5"
                />
                <div className="text-xs">
                  <div className="font-semibold text-red-700 dark:text-red-400">
                    Complete Account & Content Purge
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Deletes all PII, profile records, comments, and permanently deletes every page
                    originally created by this user across the entire wiki.
                  </div>
                </div>
              </label>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="lgpd-confirm-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Type <span className="font-mono font-semibold">ERASE</span> to confirm permanent
                execution
              </label>
              <input
                id="lgpd-confirm-input"
                type="text"
                required
                value={lgpdConfirmText}
                onChange={(e) => setLgpdConfirmText(e.target.value)}
                placeholder="ERASE"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-700"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLgpdModalUser(null)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  busyKey === `lgpd:${lgpdModalUser.uid}` ||
                  lgpdConfirmText.trim().toUpperCase() !== 'ERASE'
                }
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 text-white hover:bg-red-800 disabled:opacity-50"
              >
                {busyKey === `lgpd:${lgpdModalUser.uid}`
                  ? 'Executing LGPD Erasure...'
                  : 'Execute LGPD Erasure'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
