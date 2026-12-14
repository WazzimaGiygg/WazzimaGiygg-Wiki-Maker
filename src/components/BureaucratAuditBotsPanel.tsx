import React from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ExternalLink,
  Eye,
  Lock,
  MessageSquareWarning,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserSearch,
  XCircle,
} from 'lucide-react';
import { createAdminDiscussionThread } from '../lib/adminGovernanceService';
import type { AdminDashboardSnapshot as AdminSnapshot } from '../lib/adminService';
import {
  deleteGovernanceBotFinding,
  fetchAdminNotificationsForAudit,
  notifyArticleAuthorForBotFinding,
  type ResolvedGovernanceBot,
  runGovernanceBotsScan,
  saveGovernanceBotConfig,
  toggleAllGovernanceBots,
  updateGovernanceBotFindingStatus,
} from '../lib/governanceBotsService';
import { isUserOrDiscussionPage } from '../lib/wikiService';
import type { PageHashOptions } from '../lib/diffLinks';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import type {
  AdminDiscussionThread,
  GovernanceBotCategory,
  GovernanceBotFinding,
  GovernanceBotFindingStatus,
  GovernanceBotSeverity,
  LgpdRequest,
  SockpuppetCase,
} from '../types/wiki';

interface BureaucratAuditBotsPanelProps {
  currentUser: User;
  isBureaucrat: boolean;
  bots: ResolvedGovernanceBot[];
  findings: GovernanceBotFinding[];
  snapshot: AdminSnapshot | null;
  sockpuppetCases: SockpuppetCase[];
  lgpdRequests: LgpdRequest[];
  adminThreads: AdminDiscussionThread[];
  onReloadBotsData: () => Promise<void>;
  onReloadThreads: () => Promise<void>;
  onInspectUser: (uidOrQuery: string) => void;
  onSelectPage: (slug: string, options?: PageHashOptions) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

const CATEGORY_LABELS: Record<GovernanceBotCategory, string> = {
  'moderation-abuse': 'Moderation & Blocks',
  'lgpd-sla': 'LGPD & Erasure SLA',
  'editorial-integrity': 'Editorial & Certification',
  'staff-integrity': 'Staff Integrity & SPI',
  'security-compliance': 'Incident & Queue SLA',
};

const SEVERITY_BADGE_CLASSES: Record<GovernanceBotSeverity, string> = {
  critical:
    'border-red-300 dark:border-red-800/80 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300',
  warning:
    'border-amber-300 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300',
  info:
    'border-blue-300 dark:border-blue-800/80 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300',
};

const STATUS_BADGE_CLASSES: Record<GovernanceBotFindingStatus, string> = {
  open: 'border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300',
  acknowledged:
    'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300',
  resolved:
    'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300',
  dismissed:
    'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300',
};

export const BureaucratAuditBotsPanel: React.FC<BureaucratAuditBotsPanelProps> = ({
  currentUser,
  isBureaucrat,
  bots,
  findings,
  snapshot,
  sockpuppetCases,
  lgpdRequests,
  adminThreads,
  onReloadBotsData,
  onReloadThreads,
  onInspectUser,
  onSelectPage,
  onFeedback,
  onError,
}) => {
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | GovernanceBotFindingStatus>('open');
  const [severityFilter, setSeverityFilter] = React.useState<'all' | GovernanceBotSeverity>('all');
  const [botFilter, setBotFilter] = React.useState<string>('all');
  const [noteDrafts, setNoteDrafts] = React.useState<Record<string, string>>({});
  const [expandedBotChecks, setExpandedBotChecks] = React.useState<Record<string, boolean>>({});

  if (!isBureaucrat) {
    return (
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center bg-slate-50/50 dark:bg-[#0b0f17]">
        <Lock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Bureaucrat Privileges Required
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
          Administrative Audit Bots and their irregularity findings are isolated from regular
          administrators and can only be activated, configured, and reviewed by a Bureaucrat.
        </p>
      </div>
    );
  }

  const activeBotsCount = bots.filter((b) => b.enabled).length;
  const openFindings = findings.filter((f) => f.status === 'open');
  const criticalOpenCount = openFindings.filter((f) => f.severity === 'critical').length;
  const closedCount = findings.filter(
    (f) => f.status === 'resolved' || f.status === 'dismissed'
  ).length;

  const handleToggleBot = async (bot: ResolvedGovernanceBot) => {
    setBusyKey(`toggle:${bot.id}`);
    try {
      await saveGovernanceBotConfig(bot, { enabled: !bot.enabled }, currentUser);
      await onReloadBotsData();
      onFeedback(
        `${bot.name} ${!bot.enabled ? 'activated' : 'deactivated'} by Bureaucrat.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update bot activation state.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleThresholdChange = async (
    bot: ResolvedGovernanceBot,
    severityThreshold: GovernanceBotSeverity
  ) => {
    setBusyKey(`threshold:${bot.id}`);
    try {
      await saveGovernanceBotConfig(bot, { severityThreshold }, currentUser);
      await onReloadBotsData();
      onFeedback(`Updated minimum severity threshold for ${bot.name} to ${severityThreshold}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update severity threshold.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleAll = async (enabled: boolean) => {
    setBusyKey(enabled ? 'toggle-all-on' : 'toggle-all-off');
    try {
      await toggleAllGovernanceBots(enabled, bots, currentUser);
      await onReloadBotsData();
      onFeedback(
        enabled
          ? `All ${bots.length} verification bots activated.`
          : `All ${bots.length} verification bots deactivated.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to toggle all bots.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunScan = async (singleBotId?: string) => {
    if (!snapshot) {
      onError('Administration snapshot is still loading. Try again in a moment.');
      return;
    }

    if (singleBotId) {
      const target = bots.find((b) => b.id === singleBotId);
      if (!target?.enabled) {
        onError('Activate this verification bot before running a scan.');
        return;
      }
    } else if (activeBotsCount === 0) {
      onError('Activate at least one verification bot before running an administration scan.');
      return;
    }

    setBusyKey(singleBotId ? `scan:${singleBotId}` : 'scan:all');
    try {
      const adminNotifications = await fetchAdminNotificationsForAudit();
      const result = await runGovernanceBotsScan({
        bots,
        singleBotId,
        existingFindings: findings,
        snapshot,
        sockpuppetCases,
        lgpdRequests,
        adminThreads,
        adminNotifications,
        actor: currentUser,
      });
      await onReloadBotsData();
      const noticeSuffix =
        result.authorNoticesInserted > 0
          ? ` Inserted ${result.authorNoticesInserted} {{Aviso}} preset notice(s) on article authors' discussion pages.`
          : '';
      onFeedback(
        `Scanned ${result.botsScanned} active ${
          result.botsScanned === 1 ? 'bot' : 'bots'
        }: ${result.totalDetected} irregularity signal(s) checked (${result.newFindingsCount} new, ${result.updatedFindingsCount} refreshed).${noticeSuffix}`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to run verification bot scan.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleNotifyArticleAuthor = async (finding: GovernanceBotFinding) => {
    if (!snapshot) return;
    setBusyKey(`finding:${finding.id}:notify`);
    try {
      const res = await notifyArticleAuthorForBotFinding({
        finding,
        pages: snapshot.pages,
        actor: currentUser,
      });
      if (res.notified && res.discussionPageSlug) {
        onFeedback(
          `Inserted {{Aviso}} bot notice onto article author's discussion page (:${res.discussionPageSlug}).`
        );
      } else {
        onFeedback(
          'Notice was already present on the author discussion page or this finding does not target a third-party article.'
        );
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to insert author discussion notice.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateFindingStatus = async (
    finding: GovernanceBotFinding,
    status: GovernanceBotFindingStatus
  ) => {
    setBusyKey(`finding:${finding.id}:${status}`);
    try {
      const note = noteDrafts[finding.id] ?? finding.resolutionNote ?? '';
      await updateGovernanceBotFindingStatus(finding.id, status, note, currentUser);
      await onReloadBotsData();
      onFeedback(`Marked finding "${finding.title}" as ${status}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update finding status.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteFinding = async (finding: GovernanceBotFinding) => {
    setBusyKey(`finding:${finding.id}:delete`);
    try {
      await deleteGovernanceBotFinding(finding.id);
      await onReloadBotsData();
      onFeedback(`Deleted finding "${finding.title}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete finding.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleEscalateToThread = async (finding: GovernanceBotFinding) => {
    setBusyKey(`finding:${finding.id}:escalate`);
    try {
      const threadBody = [
        `[Bureaucrat Audit Escalation · ${finding.botName}]`,
        `Severity: ${finding.severity.toUpperCase()}`,
        finding.adminName ? `Flagged Administrator: ${finding.adminName} (${finding.adminUid})` : '',
        finding.targetName ? `Affected Account: ${finding.targetName} (${finding.targetUid})` : '',
        finding.pageSlug ? `Affected Page: :${finding.pageSlug}` : '',
        '',
        `Summary: ${finding.summary}`,
        finding.evidence ? `Evidence: ${finding.evidence}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      await createAdminDiscussionThread({
        title: `[Audit] ${finding.title}`.slice(0, 120),
        category: 'incident',
        body: threadBody,
        isPinned: finding.severity === 'critical',
        actor: currentUser,
        actorIsBureaucrat: true,
      });

      await updateGovernanceBotFindingStatus(
        finding.id,
        'acknowledged',
        noteDrafts[finding.id] || 'Escalated to Admin Discussion incident thread.',
        currentUser
      );
      await Promise.all([onReloadBotsData(), onReloadThreads()]);
      onFeedback(`Escalated "${finding.title}" to a Staff Incident Discussion thread.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to escalate finding to staff thread.');
    } finally {
      setBusyKey(null);
    }
  };

  const filteredFindings = findings.filter((f) => {
    if (statusFilter !== 'all' && f.status !== statusFilter) return false;
    if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
    if (botFilter !== 'all' && f.botId !== botFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      f.title.toLowerCase().includes(q) ||
      f.summary.toLowerCase().includes(q) ||
      f.evidence.toLowerCase().includes(q) ||
      f.adminName.toLowerCase().includes(q) ||
      f.adminUid.toLowerCase().includes(q) ||
      f.targetName.toLowerCase().includes(q) ||
      f.pageSlug.toLowerCase().includes(q) ||
      f.botName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header & Global Controls */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-[#0b0f17] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-700 dark:text-blue-400">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Bureaucrat-Exclusive Oversight · Administration Audit Bots</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Verification Bots for Administrative Irregularities
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              Activate specific verification bots below and run scans across moderation logs,
              LGPD timelines, SPI conflicts, certification provenance, and newly added articles.
              The New Articles Verification Bot also checks new articles automatically upon
              publication or import.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleToggleAll(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <Power className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Activate All</span>
            </button>

            <button
              type="button"
              disabled={busyKey !== null || activeBotsCount === 0}
              onClick={() => void handleToggleAll(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <Power className="w-3.5 h-3.5 text-slate-400" />
              <span>Deactivate All</span>
            </button>

            <button
              type="button"
              disabled={busyKey !== null || activeBotsCount === 0 || !snapshot}
              onClick={() => void handleRunScan()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {busyKey === 'scan:all' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>
                {busyKey === 'scan:all'
                  ? 'Scanning Administration...'
                  : `Run Active Bots (${activeBotsCount})`}
              </span>
            </button>
          </div>
        </div>

        {/* 4-cell KPI strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-lg divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/60 dark:bg-[#0f1623]">
          <div className="p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Bots</div>
            <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {activeBotsCount} / {bots.length}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Open Irregularities</div>
            <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {openFindings.length}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Critical Open</div>
            <div
              className={`font-mono text-lg font-semibold tabular-nums mt-0.5 ${
                criticalOpenCount > 0
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {criticalOpenCount}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Resolved / Dismissed</div>
            <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {closedCount}
            </div>
          </div>
        </div>
      </div>

      {/* Verification Bot Fleet */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Bot className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <span>Verification Bot Fleet ({bots.length})</span>
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            New articles are verified automatically on creation when enabled
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {bots.map((bot) => {
            const isToggling = busyKey === `toggle:${bot.id}`;
            const isScanningThis = busyKey === `scan:${bot.id}`;
            const openForBot = findings.filter(
              (f) => f.botId === bot.id && f.status === 'open'
            ).length;
            const showChecks = Boolean(expandedBotChecks[bot.id]);

            return (
              <div
                key={bot.id}
                className={`border rounded-xl p-4 transition-colors ${
                  bot.enabled
                    ? 'border-blue-300 dark:border-blue-800/70 bg-white dark:bg-[#0b0f17]'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0b0f17]/70'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        {bot.name}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/70">
                        {CATEGORY_LABELS[bot.category]}
                      </span>
                      {openForBot > 0 && (
                        <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300">
                          {openForBot} open
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {bot.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={bot.enabled}
                    aria-label={`Toggle ${bot.name}`}
                    disabled={busyKey !== null}
                    onClick={() => void handleToggleBot(bot)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:opacity-50 ${
                      bot.enabled ? 'bg-blue-700' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        bot.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Expandable audit rules summary */}
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedBotChecks((prev) => ({
                        ...prev,
                        [bot.id]: !prev[bot.id],
                      }))
                    }
                    className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    {showChecks
                      ? 'Hide verification rules'
                      : `View ${bot.checksSummary.length} verification rules`}
                  </button>
                  {showChecks && (
                    <ul className="mt-1.5 space-y-1 pl-4 list-disc text-[11px] text-slate-600 dark:text-slate-400">
                      {bot.checksSummary.map((rule) => (
                        <li key={rule}>{rule}</li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Footer controls */}
                <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <label htmlFor={`threshold-${bot.id}`} className="sr-only">
                      Minimum severity threshold
                    </label>
                    <select
                      id={`threshold-${bot.id}`}
                      value={bot.severityThreshold}
                      disabled={busyKey !== null}
                      onChange={(e) =>
                        void handleThresholdChange(bot, e.target.value as GovernanceBotSeverity)
                      }
                      className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-700"
                    >
                      <option value="info">Threshold: All (Info+)</option>
                      <option value="warning">Threshold: Warning+</option>
                      <option value="critical">Threshold: Critical Only</option>
                    </select>

                    <span className="font-mono truncate max-w-[190px]">
                      {isToggling
                        ? 'Saving...'
                        : bot.lastRunAt
                        ? `Ran ${formatRelativeTime(bot.lastRunAt)} (${bot.lastFindingCount})`
                        : 'Never scanned'}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={busyKey !== null || !bot.enabled || !snapshot}
                    onClick={() => void handleRunScan(bot.id)}
                    title={
                      bot.enabled
                        ? `Run ${bot.name} now`
                        : 'Activate this bot with the switch above before running'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45"
                  >
                    {isScanningThis ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <Play className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                    )}
                    <span>{isScanningThis ? 'Scanning...' : 'Run Bot'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Findings Queue */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Detected Administrative Irregularities ({filteredFindings.length})</span>
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search admin, page, evidence..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>

            <select
              aria-label="Filter findings by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | GovernanceBotFindingStatus)
              }
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-700"
            >
              <option value="open">Open ({openFindings.length})</option>
              <option value="acknowledged">
                Acknowledged ({findings.filter((f) => f.status === 'acknowledged').length})
              </option>
              <option value="resolved">
                Resolved ({findings.filter((f) => f.status === 'resolved').length})
              </option>
              <option value="dismissed">
                Dismissed ({findings.filter((f) => f.status === 'dismissed').length})
              </option>
              <option value="all">All ({findings.length})</option>
            </select>

            <select
              aria-label="Filter findings by severity"
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(e.target.value as 'all' | GovernanceBotSeverity)
              }
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-700"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>

            <select
              aria-label="Filter findings by bot"
              value={botFilter}
              onChange={(e) => setBotFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-700"
            >
              <option value="all">All Bots</option>
              {bots.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredFindings.length === 0 ? (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center bg-slate-50/40 dark:bg-[#0b0f17]">
            <ShieldCheck className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No administrative irregularities match the current filter.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Activate one or more verification bots above and click &ldquo;Run Active Bots&rdquo;
              to audit current records.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredFindings.map((finding) => {
              const noteValue =
                noteDrafts[finding.id] !== undefined
                  ? noteDrafts[finding.id]
                  : finding.resolutionNote;
              const isBusy = busyKey?.startsWith(`finding:${finding.id}:`) ?? false;

              return (
                <div
                  key={finding.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-[#0b0f17] space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded border ${
                            SEVERITY_BADGE_CLASSES[finding.severity]
                          }`}
                        >
                          {finding.severity}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide rounded border ${
                            STATUS_BADGE_CLASSES[finding.status]
                          }`}
                        >
                          {finding.status}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {finding.botName}
                        </span>
                      </div>

                      <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        {finding.title}
                      </h4>
                    </div>

                    <div
                      className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0"
                      title={formatAbsoluteTime(finding.detectedAt)}
                    >
                      Detected {formatRelativeTime(finding.detectedAt)}
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {finding.summary}
                  </p>

                  {finding.evidence && (
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0f1623] border border-slate-200/80 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300 break-words">
                      {finding.evidence}
                    </div>
                  )}

                  {/* Quick inspection links */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {finding.adminUid && (
                      <button
                        type="button"
                        onClick={() => onInspectUser(finding.adminUid)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <UserSearch className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                        <span>Admin: {finding.adminName || finding.adminUid}</span>
                      </button>
                    )}

                    {finding.targetUid && finding.targetUid !== finding.adminUid && (
                      <button
                        type="button"
                        onClick={() => onInspectUser(finding.targetUid)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <UserSearch className="w-3 h-3 text-slate-500" />
                        <span>Target: {finding.targetName || finding.targetUid}</span>
                      </button>
                    )}

                    {finding.pageSlug && (
                      <button
                        type="button"
                        onClick={() => onSelectPage(finding.pageSlug)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-mono"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>:{finding.pageSlug}</span>
                      </button>
                    )}

                    {(() => {
                      if (!finding.pageSlug || !snapshot) return null;
                      const article = snapshot.pages.find((p) => p.slug === finding.pageSlug);
                      if (
                        !article ||
                        isUserOrDiscussionPage(article) ||
                        !article.authorId ||
                        article.authorId === currentUser.uid ||
                        article.authorId === 'builtin-editorial' ||
                        article.authorId === 'lgpd-anonymized'
                      ) {
                        return null;
                      }
                      return (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleNotifyArticleAuthor(finding)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-50"
                        >
                          <MessageSquareWarning className="w-3 h-3" />
                          <span>Notify Author (&#123;&#123;Aviso&#125;&#125;)</span>
                        </button>
                      );
                    })()}

                    {finding.reviewedByName && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-auto">
                        Last reviewed by {finding.reviewedByName}
                      </span>
                    )}
                  </div>

                  {/* Resolution Note & Action Bar */}
                  <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center gap-2">
                    <input
                      type="text"
                      maxLength={500}
                      value={noteValue}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({
                          ...prev,
                          [finding.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional Bureaucrat audit note..."
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                    />

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {finding.status === 'open' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUpdateFindingStatus(finding, 'acknowledged')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-50"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Acknowledge</span>
                        </button>
                      )}

                      {(finding.status === 'open' || finding.status === 'acknowledged') && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateFindingStatus(finding, 'resolved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Resolve</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateFindingStatus(finding, 'dismissed')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>Dismiss</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleEscalateToThread(finding)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
                          >
                            <MessageSquareWarning className="w-3 h-3" />
                            <span>Escalate</span>
                          </button>
                        </>
                      )}

                      {(finding.status === 'resolved' || finding.status === 'dismissed') && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUpdateFindingStatus(finding, 'open')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reopen</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteFinding(finding)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
