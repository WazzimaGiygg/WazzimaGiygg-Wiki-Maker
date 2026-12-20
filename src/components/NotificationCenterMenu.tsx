import React from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  Check,
  CheckCheck,
  ExternalLink,
  Eye,
  Lock,
  MessageSquare,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { PageHashOptions } from '../lib/diffLinks';
import { formatRelativeTime } from '../lib/markdownUtils';
import {
  clearReadUserNotifications,
  deleteAdminNotification,
  deleteUserNotification,
  markAllUserNotificationsRead,
  markUserNotificationRead,
  updateAdminNotificationStatus,
} from '../lib/notificationService';
import type {
  AdminNotification,
  AdminNotificationKind,
  UserNotification,
  UserNotificationKind,
} from '../types/wiki';

export type NotificationFilterTab = 'all' | 'watchlist' | 'discussion' | 'admin' | 'staff';

interface NotificationCenterMenuProps {
  user: User;
  isAdmin: boolean;
  isBureaucrat: boolean;
  userNotifications: UserNotification[];
  adminNotifications: AdminNotification[];
  onOpenPage: (slug: string, options?: PageHashOptions) => void;
  onOpenAdminTab: (tab: 'users' | 'sockpuppets' | 'edits' | 'lgpd' | 'discussions') => void;
  onOpenVerification?: () => void;
  onFeedbackToast?: (toast: {
    tone: 'info' | 'success' | 'warning';
    title: string;
    description: string;
  }) => void;
}

const ADMIN_KIND_LABEL: Record<AdminNotificationKind, string> = {
  'sockpuppet-alert': 'SPI Suspect',
  'verification-request': 'Verification',
  'lgpd-request': 'LGPD',
  'admin-discussion': 'Staff Talk',
  'vandalism-alert': 'Vandalismo',
};

function renderUserKindIcon(kind: UserNotificationKind, severity: UserNotification['severity']) {
  const colorClass =
    severity === 'critical'
      ? 'text-red-600 dark:text-red-400'
      : severity === 'warning'
      ? 'text-amber-600 dark:text-amber-400'
      : severity === 'success'
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-blue-700 dark:text-blue-400';

  switch (kind) {
    case 'watchlist':
      return <Eye className={`w-4 h-4 shrink-0 ${colorClass}`} />;
    case 'discussion-edit':
    case 'discussion-comment':
      return <MessageSquare className={`w-4 h-4 shrink-0 ${colorClass}`} />;
    case 'verification':
      return <BadgeCheck className={`w-4 h-4 shrink-0 ${colorClass}`} />;
    case 'lgpd-update':
      return <Lock className={`w-4 h-4 shrink-0 ${colorClass}`} />;
    case 'sockpuppet-suspect':
      return <ShieldAlert className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />;
    case 'admin-notice':
    default:
      return <AlertTriangle className={`w-4 h-4 shrink-0 ${colorClass}`} />;
  }
}

export const NotificationCenterMenu: React.FC<NotificationCenterMenuProps> = ({
  user,
  isAdmin,
  isBureaucrat,
  userNotifications,
  adminNotifications,
  onOpenPage,
  onOpenAdminTab,
  onOpenVerification,
  onFeedbackToast,
}) => {
  const [open, setOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<NotificationFilterTab>('all');
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!isAdmin && activeTab === 'staff') {
      setActiveTab('all');
    }
  }, [isAdmin, activeTab]);

  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const unreadUserCount = React.useMemo(
    () => userNotifications.filter((n) => !n.isRead).length,
    [userNotifications]
  );

  const openStaffCount = React.useMemo(
    () => (isAdmin ? adminNotifications.filter((a) => a.status === 'open').length : 0),
    [isAdmin, adminNotifications]
  );

  const totalBadgeCount = unreadUserCount + openStaffCount;

  const hasUrgentAlert = React.useMemo(() => {
    const urgentUser = userNotifications.some(
      (n) => !n.isRead && (n.kind === 'sockpuppet-suspect' || n.severity === 'critical')
    );
    const urgentStaff =
      isAdmin &&
      adminNotifications.some(
        (a) =>
          a.status === 'open' &&
          (a.kind === 'sockpuppet-alert' || a.kind === 'vandalism-alert')
      );
    return urgentUser || urgentStaff;
  }, [userNotifications, adminNotifications, isAdmin]);

  const tabCounts = React.useMemo(() => {
    let watchlist = 0;
    let discussion = 0;
    let admin = 0;
    for (const n of userNotifications) {
      if (!n.isRead) {
        if (n.kind === 'watchlist') watchlist += 1;
        else if (n.kind === 'discussion-edit' || n.kind === 'discussion-comment') discussion += 1;
        else admin += 1;
      }
    }
    return {
      all: unreadUserCount,
      watchlist,
      discussion,
      admin,
      staff: openStaffCount,
    };
  }, [userNotifications, unreadUserCount, openStaffCount]);

  const filteredUserItems = React.useMemo(() => {
    return userNotifications.filter((n) => {
      if (activeTab === 'all') return true;
      if (activeTab === 'watchlist') return n.kind === 'watchlist';
      if (activeTab === 'discussion') {
        return n.kind === 'discussion-edit' || n.kind === 'discussion-comment';
      }
      if (activeTab === 'admin') {
        return (
          n.kind === 'admin-notice' ||
          n.kind === 'verification' ||
          n.kind === 'lgpd-update' ||
          n.kind === 'sockpuppet-suspect'
        );
      }
      return false;
    });
  }, [userNotifications, activeTab]);

  const handleOpenUserNotification = async (item: UserNotification) => {
    if (!item.isRead) {
      void markUserNotificationRead(user.uid, item.id, true).catch(() => {});
    }
    setOpen(false);
    if (item.pageSlug) {
      if (item.kind === 'watchlist' && item.targetVersion > 1) {
        onOpenPage(item.pageSlug, {
          tab: 'history',
          diff: item.targetVersion,
          oldid: 'prev',
        });
      } else if (item.kind === 'discussion-comment') {
        onOpenPage(item.pageSlug, { tab: 'comments' });
      } else {
        onOpenPage(item.pageSlug, { tab: 'read' });
      }
      return;
    }
    if (item.kind === 'sockpuppet-suspect' || item.kind === 'verification') {
      onOpenVerification?.();
    }
  };

  const handleMarkAllRead = async () => {
    setBusyId('mark-all');
    try {
      await markAllUserNotificationsRead(user.uid, userNotifications);
    } catch (err) {
      onFeedbackToast?.({
        tone: 'warning',
        title: 'Could not update notifications',
        description: err instanceof Error ? err.message : 'Unable to mark notifications as read.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleClearRead = async () => {
    setBusyId('clear-read');
    try {
      await clearReadUserNotifications(user.uid, userNotifications);
    } catch (err) {
      onFeedbackToast?.({
        tone: 'warning',
        title: 'Could not clear notifications',
        description: err instanceof Error ? err.message : 'Unable to delete read notifications.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAdminNavigate = async (item: AdminNotification) => {
    if (item.status === 'open') {
      void updateAdminNotificationStatus(item.id, 'acknowledged', user).catch(() => {});
    }
    setOpen(false);
    if (item.kind === 'sockpuppet-alert' || item.kind === 'verification-request') {
      onOpenAdminTab('sockpuppets');
    } else if (item.kind === 'vandalism-alert') {
      onOpenAdminTab('edits');
    } else if (item.kind === 'lgpd-request') {
      onOpenAdminTab('lgpd');
    } else if (item.kind === 'admin-discussion') {
      onOpenAdminTab('discussions');
    } else {
      onOpenAdminTab('users');
    }
  };

  const hasReadItems = userNotifications.some((n) => n.isRead);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Notifications${totalBadgeCount > 0 ? ` (${totalBadgeCount} unread)` : ''}`}
        title="Notifications (Watchlist, Personal Discussion, Governance & SPI)"
        className={`relative inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          open
            ? 'border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200'
            : hasUrgentAlert
            ? 'border-red-300 dark:border-red-800 bg-red-50/80 dark:bg-red-950/35 text-red-800 dark:text-red-200 hover:bg-red-100/80 dark:hover:bg-red-950/55'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
        }`}
      >
        <Bell className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Alerts</span>
        {totalBadgeCount > 0 && (
          <span
            className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold leading-none rounded-md tabular-nums ${
              hasUrgentAlert
                ? 'bg-red-700 text-white'
                : 'bg-blue-700 text-white'
            }`}
          >
            {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notification Center"
          className="absolute right-0 mt-2 w-[min(92vw,440px)] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f1623] shadow-xl z-50 flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-[#0b0f17]">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                Notifications
              </span>
              {totalBadgeCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 tabular-nums">
                  {totalBadgeCount}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeTab !== 'staff' && unreadUserCount > 0 && (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <CheckCheck className="w-3 h-3" />
                  <span>Mark all read</span>
                </button>
              )}
              {activeTab !== 'staff' && hasReadItems && (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleClearRead()}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="p-1 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Filter tabs */}
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1 bg-white dark:bg-[#0f1623]">
            {(
              [
                { id: 'all', label: 'All', count: tabCounts.all },
                { id: 'watchlist', label: 'Watchlist', count: tabCounts.watchlist },
                { id: 'discussion', label: 'Talk', count: tabCounts.discussion },
                { id: 'admin', label: 'Admin', count: tabCounts.admin },
                ...(isAdmin
                  ? [{ id: 'staff' as const, label: 'Staff / SPI', count: tabCounts.staff }]
                  : []),
              ] satisfies Array<{ id: NotificationFilterTab; label: string; count: number }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{t.label}</span>
                {t.count > 0 && (
                  <span
                    className={`px-1 py-0.2 text-[10px] font-mono rounded tabular-nums ${
                      activeTab === t.id
                        ? 'bg-white/20 dark:bg-slate-900/20'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Content List */}
          <div className="max-h-[min(65vh,460px)] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
            {activeTab === 'staff' && isAdmin ? (
              adminNotifications.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  No staff governance or SPI alerts recorded yet.
                </div>
              ) : (
                adminNotifications.map((item) => {
                  const isBusy = busyId === item.id;
                  const statusStyle =
                    item.status === 'open'
                      ? 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/25'
                      : item.status === 'acknowledged'
                      ? 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/15'
                      : 'bg-white dark:bg-[#0f1623] opacity-80';

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 text-xs space-y-2 transition-colors ${statusStyle}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <ShieldAlert
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              item.kind === 'sockpuppet-alert' || item.kind === 'vandalism-alert'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-blue-700 dark:text-blue-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                              <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold uppercase rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200">
                                {ADMIN_KIND_LABEL[item.kind]}
                              </span>
                              <span className="px-1.5 py-0.5 text-[10px] font-mono rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                                {item.status}
                              </span>
                            </div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                              {item.title}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>

                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed break-words pl-6">
                        {item.message}
                      </p>

                      <div className="pl-6 flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {item.targetName ? `Target: ${item.targetName}` : `By ${item.actorName}`}
                        </span>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {item.kind === 'vandalism-alert' && item.relatedId && (
                            <button
                              type="button"
                              onClick={() => {
                                if (item.status === 'open') {
                                  void updateAdminNotificationStatus(item.id, 'acknowledged', user).catch(
                                    () => {}
                                  );
                                }
                                setOpen(false);
                                onOpenPage(item.relatedId, { tab: 'read' });
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md border border-red-300 dark:border-red-800 bg-white dark:bg-[#0b0f17] text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Open Page</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleAdminNavigate(item)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Inspect</span>
                          </button>

                          {item.status === 'open' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setBusyId(item.id);
                                void updateAdminNotificationStatus(item.id, 'acknowledged', user)
                                  .catch(() => {})
                                  .finally(() => setBusyId(null));
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3 h-3" />
                              <span>Acknowledge</span>
                            </button>
                          )}

                          {item.status !== 'resolved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setBusyId(item.id);
                                void updateAdminNotificationStatus(item.id, 'resolved', user)
                                  .catch(() => {})
                                  .finally(() => setBusyId(null));
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/35 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <span>Resolve</span>
                            </button>
                          )}

                          {isBureaucrat && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setBusyId(item.id);
                                void deleteAdminNotification(item.id)
                                  .catch(() => {})
                                  .finally(() => setBusyId(null));
                              }}
                              aria-label="Delete staff alert"
                              className="p-1 rounded-md text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            ) : filteredUserItems.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No notifications in this category yet.
              </div>
            ) : (
              filteredUserItems.map((item) => {
                const isBusy = busyId === item.id;
                const isCritical = item.severity === 'critical' || item.kind === 'sockpuppet-suspect';
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 text-xs transition-colors ${
                      !item.isRead
                        ? isCritical
                          ? 'bg-red-50/75 dark:bg-red-950/25'
                          : 'bg-blue-50/55 dark:bg-blue-950/20'
                        : 'bg-white dark:bg-[#0f1623] opacity-85'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5">{renderUserKindIcon(item.kind, item.severity)}</div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void handleOpenUserNotification(item)}
                            className="text-left font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 leading-snug cursor-pointer flex items-center gap-1.5"
                          >
                            {!item.isRead && (
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  isCritical ? 'bg-red-600' : 'bg-blue-600'
                                }`}
                              />
                            )}
                            <span>{item.title}</span>
                          </button>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>

                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                          {item.message}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {item.actorName}
                            {item.pageSlug ? ` · :${item.pageSlug}` : ''}
                            {item.targetVersion > 0 ? ` · v${item.targetVersion}` : ''}
                          </span>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {(item.pageSlug ||
                              item.kind === 'sockpuppet-suspect' ||
                              item.kind === 'verification') && (
                              <button
                                type="button"
                                onClick={() => void handleOpenUserNotification(item)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                              >
                                <span>
                                  {item.kind === 'watchlist' && item.targetVersion > 1
                                    ? 'View diff'
                                    : item.pageSlug
                                    ? 'Open page'
                                    : 'Review'}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setBusyId(item.id);
                                void markUserNotificationRead(user.uid, item.id, !item.isRead)
                                  .catch(() => {})
                                  .finally(() => setBusyId(null));
                              }}
                              title={item.isRead ? 'Mark as unread' : 'Mark as read'}
                              className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              {item.isRead ? 'Unread' : 'Read'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setBusyId(item.id);
                                void deleteUserNotification(user.uid, item.id)
                                  .catch(() => {})
                                  .finally(() => setBusyId(null));
                              }}
                              aria-label="Delete notification"
                              className="p-1 rounded-md text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
