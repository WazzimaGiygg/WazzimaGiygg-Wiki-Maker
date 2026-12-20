import React from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSearch,
  GitCompare,
  Loader2,
  MailCheck,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  analyzeSockpuppetSignals,
  createSockpuppetCase,
  deleteSockpuppetCase,
  type SockpuppetSignalPair,
  updateSockpuppetCase,
} from '../lib/adminGovernanceService';
import {
  type AdminEditEntry,
  type AdminUserRow,
  blockUserAccount,
} from '../lib/adminService';
import type { PageHashOptions } from '../lib/diffLinks';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import {
  dispatchImmediateSockpuppetNotifications,
  isExcludedBureaucratTarget,
  isHighRiskSockpuppetPair,
} from '../lib/notificationService';
import {
  computeAccountTrustProfile,
  reviewAccountVerification,
  setPairSpiClearance,
  type VerificationReviewDecision,
} from '../lib/verificationService';
import {
  type AccountSpiClearanceState,
  type AccountVerificationMethod,
  type AccountVerificationTier,
  type SockpuppetCase,
  type SockpuppetCaseStatus,
  VALIDATION_LIMITS,
} from '../types/wiki';
import { VerificationBadge } from './VerificationBadge';

type SockpuppetSubTab = 'verification' | 'scanner' | 'compare' | 'cases';
type VerificationFilter =
  | 'all'
  | 'pending'
  | 'verified'
  | 'autoconfirmed'
  | 'unverified-email'
  | 'rejected-revoked';

interface AdminSockpuppetPanelProps {
  currentUser: User;
  isBureaucrat: boolean;
  users: AdminUserRow[];
  recentEdits: AdminEditEntry[];
  cases: SockpuppetCase[];
  focusVerifyUid?: string | null;
  onClearFocusVerifyUid?: () => void;
  onSelectPage: (slug: string, options?: PageHashOptions) => void;
  onBlockUser: (target: { uid: string; displayName: string }) => void;
  onReloadCases: () => Promise<void>;
  onReloadDashboard?: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

const STATUS_STYLE: Record<SockpuppetCaseStatus, string> = {
  open: 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300',
  confirmed:
    'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300',
  inconclusive:
    'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
  dismissed:
    'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300',
};

const CONFIDENCE_STYLE = {
  high: 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300',
  medium:
    'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300',
  low: 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
};

const BADGE_PRESETS: Array<{ label: string; tier: AccountVerificationTier; method: AccountVerificationMethod }> = [
  { label: 'Official Account', tier: 'official', method: 'institutional' },
  { label: 'Trusted Editor', tier: 'trusted', method: 'admin-review' },
  { label: 'Institutional Partner', tier: 'official', method: 'institutional' },
  { label: 'Domain Verified', tier: 'trusted', method: 'email-domain' },
];

export const AdminSockpuppetPanel: React.FC<AdminSockpuppetPanelProps> = ({
  currentUser,
  isBureaucrat,
  users,
  recentEdits,
  cases,
  focusVerifyUid,
  onClearFocusVerifyUid,
  onSelectPage,
  onBlockUser,
  onReloadCases,
  onReloadDashboard,
  onFeedback,
  onError,
}) => {
  const [subTab, setSubTab] = React.useState<SockpuppetSubTab>('verification');
  const [verifySearch, setVerifySearch] = React.useState('');
  const [verifyFilter, setVerifyFilter] = React.useState<VerificationFilter>('all');

  const [confidenceFilter, setConfidenceFilter] = React.useState<'all' | 'medium' | 'high'>('all');
  const [showClearedSignals, setShowClearedSignals] = React.useState(false);

  const [caseSearch, setCaseSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | SockpuppetCaseStatus>('all');

  // Side-by-side manual account comparator
  const [compareUidA, setCompareUidA] = React.useState<string>('');
  const [compareUidB, setCompareUidB] = React.useState<string>('');

  // Verification review modal
  const [reviewUser, setReviewUser] = React.useState<AdminUserRow | null>(null);
  const [reviewDecision, setReviewDecision] = React.useState<VerificationReviewDecision>('verify');
  const [reviewTier, setReviewTier] = React.useState<AccountVerificationTier>('trusted');
  const [reviewBadgeLabel, setReviewBadgeLabel] = React.useState('Trusted Editor');
  const [reviewMethod, setReviewMethod] = React.useState<AccountVerificationMethod>('admin-review');
  const [reviewNote, setReviewNote] = React.useState('');
  const [reviewClearance, setReviewClearance] = React.useState<AccountSpiClearanceState>('none');
  const [savingReview, setSavingReview] = React.useState(false);

  // Create/Edit case modal
  const [caseModalOpen, setCaseModalOpen] = React.useState(false);
  const [editingCase, setEditingCase] = React.useState<SockpuppetCase | null>(null);
  const [caseTitle, setCaseTitle] = React.useState('');
  const [caseMasterUid, setCaseMasterUid] = React.useState('');
  const [caseSuspectUids, setCaseSuspectUids] = React.useState<string[]>([]);
  const [caseEvidence, setCaseEvidence] = React.useState('');
  const [caseStatus, setCaseStatus] = React.useState<SockpuppetCaseStatus>('open');
  const [caseResolutionNotes, setCaseResolutionNotes] = React.useState('');
  const [savingCase, setSavingCase] = React.useState(false);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const userByUid = React.useMemo(() => {
    const map = new Map<string, AdminUserRow>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  const openReviewModal = React.useCallback((userRow: AdminUserRow) => {
    const existing = userRow.verification;
    setReviewUser(userRow);
    setReviewDecision(
      existing?.status === 'pending' || existing?.status === 'verified'
        ? 'verify'
        : existing?.status === 'rejected'
        ? 'verify'
        : 'verify'
    );
    setReviewTier(
      existing?.tier && existing.tier !== 'standard' ? existing.tier : 'trusted'
    );
    setReviewBadgeLabel(
      existing?.badgeLabel ||
        (existing?.tier === 'official' ? 'Official Account' : 'Trusted Editor')
    );
    setReviewMethod(
      existing?.verificationMethod && existing.verificationMethod !== 'none'
        ? existing.verificationMethod
        : 'admin-review'
    );
    setReviewNote(existing?.reviewNote ?? '');
    setReviewClearance(existing?.clearanceState ?? 'none');
  }, []);

  React.useEffect(() => {
    if (!focusVerifyUid) return;
    const target = userByUid.get(focusVerifyUid);
    if (target) {
      setSubTab('verification');
      openReviewModal(target);
      onClearFocusVerifyUid?.();
    }
  }, [focusVerifyUid, userByUid, openReviewModal, onClearFocusVerifyUid]);

  const userTrustRows = React.useMemo(() => {
    return users
      .filter((u) => u.uid !== 'lgpd-anonymized' && u.uid !== 'builtin-editorial')
      .map((u) => ({
        user: u,
        trust: computeAccountTrustProfile({
          emailVerified: u.emailVerified,
          role: u.role,
          isBootstrappedOwner: u.isBootstrappedOwner,
          editCount: u.editCount,
          createdAt: u.createdAt,
          accountCreatedAt: u.accountCreatedAt,
          verification: u.verification,
        }),
      }));
  }, [users]);

  const kpiStats = React.useMemo(() => {
    let pending = 0;
    let verified = 0;
    let autoconfirmed = 0;
    let unverifiedEmail = 0;
    for (const { user, trust } of userTrustRows) {
      if (user.verification?.status === 'pending') pending += 1;
      if (trust.isVerifiedBadge) verified += 1;
      if (trust.autoconfirmed.isAutoconfirmed) autoconfirmed += 1;
      if (user.emailVerified === false) unverifiedEmail += 1;
    }
    return { pending, verified, autoconfirmed, unverifiedEmail };
  }, [userTrustRows]);

  const filteredVerifyRows = React.useMemo(() => {
    const q = verifySearch.trim().toLowerCase();
    return userTrustRows
      .filter(({ user, trust }) => {
        if (verifyFilter === 'pending' && user.verification?.status !== 'pending') return false;
        if (verifyFilter === 'verified' && !trust.isVerifiedBadge) return false;
        if (verifyFilter === 'autoconfirmed' && !trust.autoconfirmed.isAutoconfirmed) return false;
        if (verifyFilter === 'unverified-email' && user.emailVerified !== false) return false;
        if (
          verifyFilter === 'rejected-revoked' &&
          user.verification?.status !== 'rejected' &&
          user.verification?.status !== 'revoked'
        ) {
          return false;
        }
        if (!q) return true;
        return (
          user.displayName.toLowerCase().includes(q) ||
          (user.email ?? '').toLowerCase().includes(q) ||
          user.uid.toLowerCase().includes(q) ||
          (user.verification?.badgeLabel ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aPending = a.user.verification?.status === 'pending' ? 0 : 1;
        const bPending = b.user.verification?.status === 'pending' ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        return b.user.editCount - a.user.editCount;
      });
  }, [userTrustRows, verifySearch, verifyFilter]);

  const allSignalPairs = React.useMemo(
    () => analyzeSockpuppetSignals(users, recentEdits, cases),
    [users, recentEdits, cases]
  );

  const visibleSignalPairs = React.useMemo(() => {
    return allSignalPairs.filter((pair) => {
      if (!showClearedSignals && pair.isClearedPair) return false;
      if (confidenceFilter === 'high' && pair.confidence !== 'high') return false;
      if (confidenceFilter === 'medium' && pair.confidence === 'low') return false;
      return true;
    });
  }, [allSignalPairs, showClearedSignals, confidenceFilter]);

  const activeSignalCount = React.useMemo(
    () => allSignalPairs.filter((p) => !p.isClearedPair).length,
    [allSignalPairs]
  );

  const autoNotifySigRef = React.useRef<string>('');
  React.useEffect(() => {
    const highRiskKeys = allSignalPairs
      .filter((p) => isHighRiskSockpuppetPair(p))
      .filter((p) => !isExcludedBureaucratTarget(p.userA) && !isExcludedBureaucratTarget(p.userB))
      .map((p) => p.pairKey);
    const activeCaseKeys = cases
      .filter((c) => c.status === 'open' || c.status === 'confirmed')
      .map((c) => `${c.id}:${c.status}`);
    if (highRiskKeys.length === 0 && activeCaseKeys.length === 0) return;

    const sig = [...highRiskKeys, ...activeCaseKeys].sort().join('|');
    if (autoNotifySigRef.current === sig) return;
    autoNotifySigRef.current = sig;

    void dispatchImmediateSockpuppetNotifications({
      pairs: allSignalPairs,
      cases,
      users,
      actor: currentUser,
    }).then((res) => {
      if (res.notifiedSuspectCount > 0 || res.notifiedAdminCount > 0) {
        onFeedback(
          `Immediate SPI alert dispatched (${res.notifiedSuspectCount} suspect notice(s), ${res.notifiedAdminCount} staff alert(s); bureaucrat accounts excluded).`
        );
      }
    });
  }, [allSignalPairs, cases, users, currentUser, onFeedback]);

  const handleDispatchPairAlert = async (pair: SockpuppetSignalPair, key: string) => {
    if (isExcludedBureaucratTarget(pair.userA) || isExcludedBureaucratTarget(pair.userB)) {
      onFeedback('Bureaucrat accounts are strictly excluded from sockpuppet suspect notifications.');
      return;
    }
    setBusyKey(key);
    try {
      const res = await dispatchImmediateSockpuppetNotifications({
        pairs: [pair],
        cases: [],
        users,
        actor: currentUser,
        includeMediumPairs: true,
      });
      if (res.notifiedSuspectCount > 0 || res.notifiedAdminCount > 0) {
        onFeedback(
          `Dispatched immediate sockpuppet alert for ${pair.userA.displayName} & ${pair.userB.displayName} (${res.notifiedSuspectCount} suspect notice(s), ${res.notifiedAdminCount} staff alert(s)).`
        );
      } else {
        onFeedback(
          `Immediate SPI alerts for ${pair.userA.displayName} & ${pair.userB.displayName} were already dispatched.`
        );
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to dispatch SPI notification.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDispatchAllVisibleAlerts = async () => {
    setBusyKey('dispatch-all-spi');
    try {
      const res = await dispatchImmediateSockpuppetNotifications({
        pairs: allSignalPairs,
        cases,
        users,
        actor: currentUser,
        includeMediumPairs: true,
      });
      onFeedback(
        res.notifiedSuspectCount > 0 || res.notifiedAdminCount > 0
          ? `Immediate SPI alerts dispatched: ${res.notifiedSuspectCount} suspect notice(s), ${res.notifiedAdminCount} staff alert(s) (${res.excludedBureaucratCount} bureaucrat match(es) excluded).`
          : `All eligible non-bureaucrat SPI matches and active cases already have immediate alerts dispatched (${res.excludedBureaucratCount} bureaucrat match(es) excluded).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to dispatch batch SPI notifications.');
    } finally {
      setBusyKey(null);
    }
  };

  const editsByUser = React.useMemo(() => {
    const map = new Map<string, AdminEditEntry[]>();
    for (const edit of recentEdits) {
      const list = map.get(edit.editorId) ?? [];
      list.push(edit);
      map.set(edit.editorId, list);
    }
    return map;
  }, [recentEdits]);

  const comparisonResult = React.useMemo(() => {
    if (!compareUidA || !compareUidB || compareUidA === compareUidB) return null;
    const uA = userByUid.get(compareUidA);
    const uB = userByUid.get(compareUidB);
    if (!uA || !uB) return null;
    const editsA = editsByUser.get(uA.uid) ?? [];
    const editsB = editsByUser.get(uB.uid) ?? [];
    const pagesA = new Map<string, AdminEditEntry[]>();
    for (const e of editsA) {
      const list = pagesA.get(e.pageSlug) ?? [];
      list.push(e);
      pagesA.set(e.pageSlug, list);
    }
    const sharedPages: Array<{
      slug: string;
      title: string;
      countA: number;
      countB: number;
      minGapMinutes: number | null;
    }> = [];
    const seen = new Set<string>();
    for (const eB of editsB) {
      if (seen.has(eB.pageSlug)) continue;
      const listA = pagesA.get(eB.pageSlug);
      if (!listA) continue;
      seen.add(eB.pageSlug);
      const listB = editsB.filter((x) => x.pageSlug === eB.pageSlug);
      let minGapMs: number | null = null;
      for (const aItem of listA) {
        for (const bItem of listB) {
          const ta = aItem.createdAt?.toMillis() ?? 0;
          const tb = bItem.createdAt?.toMillis() ?? 0;
          if (ta > 0 && tb > 0) {
            const diff = Math.abs(ta - tb);
            if (minGapMs === null || diff < minGapMs) minGapMs = diff;
          }
        }
      }
      sharedPages.push({
        slug: eB.pageSlug,
        title: eB.pageTitle,
        countA: listA.length,
        countB: listB.length,
        minGapMinutes: minGapMs !== null ? Math.round(minGapMs / 60000) : null,
      });
    }

    const timeline = [
      ...editsA.map((e) => ({ side: 'A' as const, account: uA, edit: e })),
      ...editsB.map((e) => ({ side: 'B' as const, account: uB, edit: e })),
    ]
      .sort((x, y) => (y.edit.createdAt?.toMillis() ?? 0) - (x.edit.createdAt?.toMillis() ?? 0))
      .slice(0, 60);

    const isClearedPair = Boolean(
      uA.verification?.clearedWithUids?.includes(uB.uid) ||
        uB.verification?.clearedWithUids?.includes(uA.uid)
    );

    return { uA, uB, editsA, editsB, sharedPages, timeline, isClearedPair };
  }, [compareUidA, compareUidB, userByUid, editsByUser]);

  const filteredCases = React.useMemo(() => {
    const q = caseSearch.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      const masterName = userByUid.get(c.masterUid)?.displayName.toLowerCase() ?? '';
      return (
        c.title.toLowerCase().includes(q) ||
        c.evidenceSummary.toLowerCase().includes(q) ||
        c.masterUid.toLowerCase().includes(q) ||
        masterName.includes(q) ||
        c.suspectedUids.some((id) => id.toLowerCase().includes(q))
      );
    });
  }, [cases, caseSearch, statusFilter, userByUid]);

  const canModifyVerificationTarget = (target: AdminUserRow): boolean => {
    if (target.isBootstrappedOwner && target.uid !== currentUser.uid && !isBureaucrat) {
      return false;
    }
    if (target.uid === currentUser.uid && !isBureaucrat) {
      return false;
    }
    if (target.isBootstrappedOwner && !isBureaucrat) {
      return false;
    }
    return true;
  };

  const handleSaveVerificationReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewUser) return;
    setSavingReview(true);
    try {
      const { notification } = await reviewAccountVerification({
        targetUid: reviewUser.uid,
        targetDisplayName: reviewUser.displayName,
        decision: reviewDecision,
        tier: reviewTier,
        badgeLabel: reviewBadgeLabel,
        verificationMethod: reviewMethod,
        reviewNote,
        clearanceState: reviewClearance,
        actor: currentUser,
      });
      setReviewUser(null);
      if (onReloadDashboard) {
        await onReloadDashboard();
      }
      onFeedback(
        [
          `Verification status for ${reviewUser.displayName} updated (${reviewDecision}).`,
          notification.notified && notification.discussionPageSlug
            ? `Notice posted on :${notification.discussionPageSlug}.`
            : null,
        ]
          .filter(Boolean)
          .join(' ')
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save verification review.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleTogglePairClearance = async (
    userA: AdminUserRow,
    userB: AdminUserRow,
    action: 'clear' | 'reset',
    key: string
  ) => {
    if (!canModifyVerificationTarget(userA) || !canModifyVerificationTarget(userB)) {
      onError(
        'Clearing this pair requires Bureaucrat privileges because one account is protected or your own account.'
      );
      return;
    }
    setBusyKey(key);
    try {
      await setPairSpiClearance({
        userA: {
          uid: userA.uid,
          displayName: userA.displayName,
          isBootstrappedOwner: userA.isBootstrappedOwner,
        },
        userB: {
          uid: userB.uid,
          displayName: userB.displayName,
          isBootstrappedOwner: userB.isBootstrappedOwner,
        },
        action,
        reason:
          action === 'clear'
            ? `Cleared pair (${userA.displayName} & ${userB.displayName}) as legitimate accounts.`
            : `Reset SPI clearance between ${userA.displayName} & ${userB.displayName}.`,
        actor: currentUser,
      });
      if (onReloadDashboard) {
        await onReloadDashboard();
      }
      onFeedback(
        action === 'clear'
          ? `Marked ${userA.displayName} and ${userB.displayName} as a cleared legitimate pair.`
          : `Reset SPI clearance for ${userA.displayName} and ${userB.displayName}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update SPI pair clearance.');
    } finally {
      setBusyKey(null);
    }
  };

  const openNewCaseFromPair = (pair?: SockpuppetSignalPair) => {
    setEditingCase(null);
    if (pair) {
      setCaseTitle(`Verification: ${pair.userA.displayName} & ${pair.userB.displayName}`);
      setCaseMasterUid(pair.userA.uid);
      setCaseSuspectUids([pair.userB.uid]);
      setCaseEvidence(
        [
          `Automated Check Signals (score ${pair.score}):`,
          ...pair.reasons.map((r) => `- ${r}`),
          pair.sharedPages.length > 0
            ? `Shared pages: ${pair.sharedPages.map((s) => `:${s}`).join(', ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n')
      );
    } else {
      const defaultFirst = users[0]?.uid ?? '';
      const defaultSecond = users[1]?.uid ?? '';
      setCaseTitle('');
      setCaseMasterUid(defaultFirst);
      setCaseSuspectUids(defaultSecond ? [defaultSecond] : []);
      setCaseEvidence('');
    }
    setCaseStatus('open');
    setCaseResolutionNotes('');
    setCaseModalOpen(true);
  };

  const openEditCase = (item: SockpuppetCase) => {
    setEditingCase(item);
    setCaseTitle(item.title);
    setCaseMasterUid(item.masterUid);
    setCaseSuspectUids(item.suspectedUids);
    setCaseEvidence(item.evidenceSummary);
    setCaseStatus(item.status);
    setCaseResolutionNotes(item.resolutionNotes);
    setCaseModalOpen(true);
  };

  const toggleSuspectUid = (uid: string) => {
    if (uid === caseMasterUid) return;
    setCaseSuspectUids((prev) => {
      if (prev.includes(uid)) return prev.filter((id) => id !== uid);
      if (prev.length >= VALIDATION_LIMITS.SOCKPUPPET_SUSPECTS_MAX_COUNT) return prev;
      return [...prev, uid];
    });
  };

  const handleSaveCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseMasterUid || caseSuspectUids.length === 0) {
      onError('Select a primary (master) account and at least one suspected alternate account.');
      return;
    }
    setSavingCase(true);
    try {
      if (editingCase) {
        await updateSockpuppetCase(
          editingCase.id,
          {
            title: caseTitle,
            masterUid: caseMasterUid,
            suspectedUids: caseSuspectUids,
            evidenceSummary: caseEvidence,
            status: caseStatus,
            resolutionNotes: caseResolutionNotes,
          },
          currentUser
        );
        onFeedback(`Updated sockpuppet verification case "${caseTitle}".`);
      } else {
        await createSockpuppetCase({
          title: caseTitle,
          masterUid: caseMasterUid,
          suspectedUids: caseSuspectUids,
          evidenceSummary: caseEvidence,
          status: caseStatus,
          resolutionNotes: caseResolutionNotes,
          actor: currentUser,
        });
        onFeedback(`Opened new sockpuppet investigation case "${caseTitle}".`);
      }
      setCaseModalOpen(false);
      await onReloadCases();
      setSubTab('cases');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save verification case.');
    } finally {
      setSavingCase(false);
    }
  };

  const handleDeleteCase = async (item: SockpuppetCase) => {
    if (!isBureaucrat) return;
    setBusyKey(`delete-case:${item.id}`);
    try {
      await deleteSockpuppetCase(item.id);
      onFeedback(`Deleted verification case "${item.title}".`);
      await onReloadCases();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete verification case.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleBatchBlockConfirmedCase = async (item: SockpuppetCase) => {
    const eligibleSuspects = item.suspectedUids
      .map((uid) => userByUid.get(uid))
      .filter((suspect): suspect is AdminUserRow =>
        Boolean(
          suspect &&
            !suspect.blocked &&
            !suspect.isBootstrappedOwner &&
            suspect.uid !== currentUser.uid &&
            (isBureaucrat || suspect.role === 'member')
        )
      );

    if (eligibleSuspects.length === 0) return;
    setBusyKey(`batch-block:${item.id}`);
    try {
      let blockedCount = 0;
      for (const suspect of eligibleSuspects) {
        await blockUserAccount(
          suspect.uid,
          suspect.displayName,
          `Confirmed sockpuppetry under case "${item.title}" (${item.id}).`,
          currentUser
        );
        blockedCount += 1;
      }
      if (onReloadDashboard) {
        await onReloadDashboard();
      }
      onFeedback(
        `Blocked ${blockedCount} confirmed sockpuppet ${
          blockedCount === 1 ? 'account' : 'accounts'
        } from case "${item.title}".`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed while blocking confirmed suspects.');
    } finally {
      setBusyKey(null);
    }
  };

  const openCasesCount = cases.filter((c) => c.status === 'open').length;

  return (
    <div className="space-y-5">
      {/* Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17]">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <UserCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <span>Account Verification, Trust Tiers &amp; Sockpuppet Investigation (SPI)</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Review identity badge requests, monitor Firebase email verification and Autoconfirmed
            progress, clear legitimate alternate accounts, and detect or block sockpuppet networks.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openNewCaseFromPair()}
          disabled={users.length < 2}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New SPI Case</span>
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('verification')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            subTab === 'verification'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <BadgeCheck className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
          <span>
            Identity &amp; Badges ({kpiStats.pending > 0 ? `${kpiStats.pending} pending` : userTrustRows.length})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('scanner')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            subTab === 'scanner'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <FileSearch className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
          <span>Automated SPI Signals ({activeSignalCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('compare')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            subTab === 'compare'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <GitCompare className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
          <span>Compare Two Accounts</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('cases')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            subTab === 'cases'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
          <span>
            Investigation Cases ({cases.length}
            {openCasesCount > 0 ? ` · ${openCasesCount} open` : ''})
          </span>
        </button>
      </div>

      {/* SUBTAB 0: IDENTITY & BADGES QUEUE */}
      {subTab === 'verification' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/50 dark:bg-[#0b0f17]">
            <div className="p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Pending Requests</div>
              <div className="font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {kpiStats.pending}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Verified / Staff Badges
              </div>
              <div className="font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {kpiStats.verified}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Autoconfirmed Accounts
              </div>
              <div className="font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {kpiStats.autoconfirmed}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Unverified Email</div>
              <div className="font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {kpiStats.unverifiedEmail}
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: `Pending (${kpiStats.pending})` },
                  { id: 'verified', label: 'Verified' },
                  { id: 'autoconfirmed', label: 'Autoconfirmed' },
                  { id: 'unverified-email', label: 'Unverified Email' },
                  { id: 'rejected-revoked', label: 'Declined / Revoked' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setVerifyFilter(item.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    verifyFilter === item.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={verifySearch}
                onChange={(e) => setVerifySearch(e.target.value)}
                placeholder="Search name, email, UID, or badge..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          {filteredVerifyRows.length === 0 ? (
            <div className="py-12 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17] text-xs text-slate-500 dark:text-slate-400">
              No collaborator accounts match this verification filter.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredVerifyRows.map(({ user: row, trust }) => {
                const v = row.verification;
                const canReview = canModifyVerificationTarget(row);
                return (
                  <div
                    key={row.uid}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {row.displayName}
                          </span>
                          <VerificationBadge profile={trust} />
                          {row.blocked && (
                            <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300">
                              Blocked
                            </span>
                          )}
                          {v?.clearanceState === 'cleared-alt' && (
                            <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300">
                              SPI Cleared Alt ({v.clearedWithUids.length})
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                          <span>{row.email ?? 'no-email'}</span>
                          <span>
                            Email:{' '}
                            {row.emailVerified === true
                              ? 'verified'
                              : row.emailVerified === false
                              ? 'unverified'
                              : 'legacy/unknown'}
                          </span>
                          {row.authProvider && <span>Provider: {row.authProvider}</span>}
                          <span className="tabular-nums">
                            Autoconfirmed: {trust.autoconfirmed.ageDays}d · {row.editCount} edits (
                            {trust.autoconfirmed.percent}%)
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {row.personalPageSlug && (
                          <button
                            type="button"
                            onClick={() => onSelectPage(row.personalPageSlug!)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Profile</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!canReview}
                          onClick={() => openReviewModal(row)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-45 ${
                            v?.status === 'pending'
                              ? 'bg-blue-700 text-white hover:bg-blue-800'
                              : 'border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{v?.status === 'pending' ? 'Review Request' : 'Verify / Edit Badge'}</span>
                        </button>
                      </div>
                    </div>

                    {v && (v.requestNote || v.evidenceRef || v.reviewNote) && (
                      <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1623] text-xs space-y-1">
                        {v.requestNote && (
                          <div className="text-slate-700 dark:text-slate-300">
                            <strong className="text-slate-900 dark:text-slate-100">
                              Request note:
                            </strong>{' '}
                            {v.requestNote}
                          </div>
                        )}
                        {v.evidenceRef && (
                          <div className="text-slate-600 dark:text-slate-400">
                            <strong className="text-slate-800 dark:text-slate-200">
                              Evidence ref:
                            </strong>{' '}
                            {/^https?:\/\/[^\s"'<>]+$/i.test(v.evidenceRef) ? (
                              <a
                                href={v.evidenceRef}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono text-blue-700 dark:text-blue-400 hover:underline break-all"
                              >
                                {v.evidenceRef}
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSelectPage(v.evidenceRef.replace(/^:/, ''))}
                                className="font-mono text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                :{v.evidenceRef.replace(/^:/, '')}
                              </button>
                            )}
                          </div>
                        )}
                        {v.reviewNote && (
                          <div className="text-slate-600 dark:text-slate-400">
                            <strong className="text-slate-800 dark:text-slate-200">
                              Governance note ({v.reviewedByName || 'Admin'}):
                            </strong>{' '}
                            {v.reviewNote}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 1: AUTOMATED SIGNALS */}
      {subTab === 'scanner' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All Signals' },
                  { id: 'medium', label: 'Medium+' },
                  { id: 'high', label: 'High Confidence' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setConfidenceFilter(item.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    confidenceFilter === item.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busyKey === 'dispatch-all-spi' || activeSignalCount === 0}
                onClick={() => void handleDispatchAllVisibleAlerts()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-300 dark:border-red-800 bg-red-50/80 dark:bg-red-950/35 text-red-800 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-950/55 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
              >
                {busyKey === 'dispatch-all-spi' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Bell className="w-3.5 h-3.5" />
                )}
                <span>Notify Suspects &amp; Staff (Excl. Bureaucrats)</span>
              </button>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showClearedSignals}
                  onChange={(e) => setShowClearedSignals(e.target.checked)}
                />
                <span>Show cleared &amp; dismissed pairs</span>
              </label>
            </div>
          </div>

          {visibleSignalPairs.length === 0 ? (
            <div className="py-12 px-4 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17] space-y-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No active sockpuppet correlation signals match the current filter
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Use &ldquo;Compare Two Accounts&rdquo; to manually inspect any pair of collaborators,
                or open a manual investigation case above.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleSignalPairs.map((pair) => {
                const clearBusy = busyKey === `pair-clear:${pair.pairKey}`;
                const notifyBusy = busyKey === `pair-notify:${pair.pairKey}`;
                const involvesBureaucrat =
                  isExcludedBureaucratTarget(pair.userA) || isExcludedBureaucratTarget(pair.userB);
                return (
                  <div
                    key={pair.pairKey}
                    className={`p-4 rounded-xl border bg-white dark:bg-[#0b0f17] space-y-3 ${
                      pair.isClearedPair
                        ? 'border-emerald-200 dark:border-emerald-900/50 opacity-85'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide rounded-md border tabular-nums ${CONFIDENCE_STYLE[pair.confidence]}`}
                          >
                            {pair.confidence} signal · {pair.score} pts
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {pair.userA.displayName}
                          </span>
                          <span className="text-xs text-slate-400">↔</span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {pair.userB.displayName}
                          </span>
                          {pair.isClearedPair && (
                            <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300">
                              Cleared Pair
                            </span>
                          )}
                          {involvesBureaucrat && (
                            <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              Bureaucrat Excluded
                            </span>
                          )}
                          {pair.existingCase && (
                            <span
                              className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${STATUS_STYLE[pair.existingCase.status]}`}
                            >
                              Case: {pair.existingCase.status}
                            </span>
                          )}
                        </div>

                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-0.5">
                          <span>
                            A: {pair.userA.email ?? 'no-email'} ({pair.userA.editCount} edits
                            {pair.userA.emailVerified === false ? ' · unverified email' : ''}
                            {pair.userA.blocked ? ' · BLOCKED' : ''})
                          </span>
                          <span>
                            B: {pair.userB.email ?? 'no-email'} ({pair.userB.editCount} edits
                            {pair.userB.emailVerified === false ? ' · unverified email' : ''}
                            {pair.userB.blocked ? ' · BLOCKED' : ''})
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setCompareUidA(pair.userA.uid);
                            setCompareUidB(pair.userB.uid);
                            setSubTab('compare');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <GitCompare className="w-3.5 h-3.5" />
                          <span>Compare</span>
                        </button>
                        {!pair.isClearedPair && pair.score >= 30 && !involvesBureaucrat && (
                          <button
                            type="button"
                            disabled={notifyBusy}
                            onClick={() =>
                              void handleDispatchPairAlert(pair, `pair-notify:${pair.pairKey}`)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/50 cursor-pointer disabled:opacity-50"
                          >
                            {notifyBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Bell className="w-3.5 h-3.5" />
                            )}
                            <span>Alert Suspects</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={clearBusy}
                          onClick={() =>
                            void handleTogglePairClearance(
                              pair.userA,
                              pair.userB,
                              pair.isClearedPair ? 'reset' : 'clear',
                              `pair-clear:${pair.pairKey}`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/35 cursor-pointer disabled:opacity-50"
                        >
                          {clearBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>{pair.isClearedPair ? 'Reset Clearance' : 'Clear Pair'}</span>
                        </button>
                        {pair.existingCase ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCaseSearch(pair.existingCase!.title);
                              setStatusFilter('all');
                              setSubTab('cases');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/35 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 cursor-pointer"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>View Case</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openNewCaseFromPair(pair)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Open Case</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {pair.signalTags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {pair.signalTags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-600 dark:text-slate-300"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 pl-4 list-disc">
                      {pair.reasons.map((reason, idx) => (
                        <li key={idx}>{reason}</li>
                      ))}
                    </ul>

                    {pair.sharedPages.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-medium">Shared articles:</span>
                        {pair.sharedPages.slice(0, 8).map((slug) => (
                          <button
                            key={slug}
                            type="button"
                            onClick={() => onSelectPage(slug)}
                            className="font-mono px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            :{slug}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: COMPARE TWO ACCOUNTS */}
      {subTab === 'compare' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17]">
            <div className="space-y-1.5">
              <label
                htmlFor="spi-compare-a"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Account A (Suspected Master)
              </label>
              <select
                id="spi-compare-a"
                value={compareUidA}
                onChange={(e) => setCompareUidA(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              >
                <option value="">Select first account...</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.email ?? u.uid.slice(0, 10)})
                    {u.blocked ? ' [BLOCKED]' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="spi-compare-b"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Account B (Suspected Sockpuppet)
              </label>
              <select
                id="spi-compare-b"
                value={compareUidB}
                onChange={(e) => setCompareUidB(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              >
                <option value="">Select second account...</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.email ?? u.uid.slice(0, 10)})
                    {u.blocked ? ' [BLOCKED]' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!comparisonResult ? (
            <div className="py-10 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17] text-xs text-slate-500 dark:text-slate-400">
              Select two distinct collaborator accounts above to inspect Auth/verification metadata,
              page overlaps, and chronological edit timelines side-by-side.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[comparisonResult.uA, comparisonResult.uB].map((account, idx) => {
                  const trust = computeAccountTrustProfile({
                    emailVerified: account.emailVerified,
                    role: account.role,
                    isBootstrappedOwner: account.isBootstrappedOwner,
                    editCount: account.editCount,
                    createdAt: account.createdAt,
                    accountCreatedAt: account.accountCreatedAt,
                    verification: account.verification,
                  });
                  return (
                    <div
                      key={account.uid}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {idx === 0 ? 'Account A' : 'Account B'} · {account.role}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {account.displayName}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <VerificationBadge profile={trust} compact />
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${
                              account.blocked
                                ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300'
                                : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {account.blocked ? 'Blocked' : 'Active'}
                          </span>
                        </div>
                      </div>

                      <dl className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500 dark:text-slate-400">Email (PII):</dt>
                          <dd className="font-mono">
                            {account.email ?? '—'}{' '}
                            {account.emailVerified === true
                              ? '(verified)'
                              : account.emailVerified === false
                              ? '(unverified)'
                              : ''}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500 dark:text-slate-400">Auth provider:</dt>
                          <dd className="font-mono">{account.authProvider ?? '—'}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500 dark:text-slate-400">UID:</dt>
                          <dd className="font-mono truncate max-w-[200px]">{account.uid}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500 dark:text-slate-400">Registered:</dt>
                          <dd className="font-mono">
                            {account.accountCreatedAt
                              ? account.accountCreatedAt.slice(0, 10)
                              : account.createdAt
                              ? formatAbsoluteTime(account.createdAt)
                              : '—'}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500 dark:text-slate-400">Last sign-in:</dt>
                          <dd className="font-mono">
                            {account.lastSignInAt ? account.lastSignInAt.slice(0, 16).replace('T', ' ') : '—'}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500 dark:text-slate-400">Pages / Edits:</dt>
                          <dd className="font-mono tabular-nums">
                            {account.pageCount} / {account.editCount}
                          </dd>
                        </div>
                      </dl>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        {account.personalPageSlug && (
                          <button
                            type="button"
                            onClick={() => onSelectPage(account.personalPageSlug!)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>User page</span>
                          </button>
                        )}
                        {!account.blocked &&
                          !account.isBootstrappedOwner &&
                          account.uid !== currentUser.uid &&
                          (isBureaucrat || account.role === 'member') && (
                            <button
                              type="button"
                              onClick={() =>
                                onBlockUser({ uid: account.uid, displayName: account.displayName })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                            >
                              <Ban className="w-3 h-3" />
                              <span>Block account</span>
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Shared Page Editing Overlap */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0f1623] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Shared Page Editing Overlap ({comparisonResult.sharedPages.length})
                    </span>
                    {comparisonResult.isClearedPair && (
                      <span className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300">
                        Cleared Legitimate Pair
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyKey === 'compare-clear'}
                      onClick={() =>
                        void handleTogglePairClearance(
                          comparisonResult.uA,
                          comparisonResult.uB,
                          comparisonResult.isClearedPair ? 'reset' : 'clear',
                          'compare-clear'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/35 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>
                        {comparisonResult.isClearedPair
                          ? 'Reset Pair Clearance'
                          : 'Mark Legitimate Pair'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingCase(null);
                        setCaseTitle(
                          `Verification: ${comparisonResult.uA.displayName} & ${comparisonResult.uB.displayName}`
                        );
                        setCaseMasterUid(comparisonResult.uA.uid);
                        setCaseSuspectUids([comparisonResult.uB.uid]);
                        setCaseEvidence(
                          `Manual comparison between ${comparisonResult.uA.displayName} and ${comparisonResult.uB.displayName}. Shared edited pages: ${comparisonResult.sharedPages.length}.`
                        );
                        setCaseStatus('open');
                        setCaseResolutionNotes('');
                        setCaseModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>File Investigation Case</span>
                    </button>
                  </div>
                </div>

                {comparisonResult.sharedPages.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    These two accounts have not edited any shared pages.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2 px-4">Article</th>
                        <th className="py-2 px-4 text-right">
                          {comparisonResult.uA.displayName} edits
                        </th>
                        <th className="py-2 px-4 text-right">
                          {comparisonResult.uB.displayName} edits
                        </th>
                        <th className="py-2 px-4 text-right">Closest edit gap</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {comparisonResult.sharedPages.map((row) => (
                        <tr key={row.slug}>
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() => onSelectPage(row.slug)}
                              className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              {row.title}
                            </button>{' '}
                            <span className="font-mono text-slate-400">:{row.slug}</span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {row.countA}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {row.countB}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {row.minGapMinutes !== null ? `${row.minGapMinutes} min` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Interleaved Chronological Timeline */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#0b0f17]">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0f1623] flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Interleaved Chronological Edit Timeline ({comparisonResult.timeline.length})
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Highlights rapid back-to-back activity between Account A &amp; B (&le; 30 min)
                  </span>
                </div>

                {comparisonResult.timeline.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Neither account has recorded revision edits yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-96 overflow-y-auto">
                    {comparisonResult.timeline.map((entry, idx) => {
                      const nextEntry = comparisonResult.timeline[idx + 1];
                      const currentMs = entry.edit.createdAt?.toMillis() ?? 0;
                      const nextMs = nextEntry?.edit.createdAt?.toMillis() ?? 0;
                      const isAlternating = Boolean(nextEntry && nextEntry.side !== entry.side);
                      const gapMinutes =
                        isAlternating && currentMs > 0 && nextMs > 0
                          ? Math.round(Math.abs(currentMs - nextMs) / 60000)
                          : null;
                      const isRapidSwitch = gapMinutes !== null && gapMinutes <= 30;

                      return (
                        <div
                          key={`${entry.edit.pageSlug}-${entry.edit.id}`}
                          className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                            isRapidSwitch ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border shrink-0 ${
                                entry.side === 'A'
                                  ? 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300'
                                  : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {entry.side}: {entry.account.displayName}
                            </span>
                            <button
                              type="button"
                              onClick={() => onSelectPage(entry.edit.pageSlug)}
                              className="font-medium text-blue-700 dark:text-blue-400 hover:underline truncate cursor-pointer"
                            >
                              {entry.edit.pageTitle}
                            </button>
                            <span className="text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                              {entry.edit.summary || 'No summary'}
                            </span>
                            {isRapidSwitch && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded border border-amber-300 dark:border-amber-800 bg-amber-100/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">
                                <Clock className="w-2.5 h-2.5" />
                                <span>{gapMinutes}m switch</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                            <span>v{entry.edit.version}</span>
                            <span>(</span>
                            {entry.edit.version > 1 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectPage(entry.edit.pageSlug, {
                                    tab: 'history',
                                    diff: entry.edit.version,
                                    oldid: 'prev',
                                  })
                                }
                                className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                diff
                              </button>
                            ) : (
                              <span className="opacity-50">diff</span>
                            )}
                            <span>|</span>
                            <button
                              type="button"
                              onClick={() => onSelectPage(entry.edit.pageSlug, { tab: 'history' })}
                              className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              hist
                            </button>
                            <span>)</span>
                            <span>· {formatRelativeTime(entry.edit.createdAt)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: SAVED INVESTIGATION CASES */}
      {subTab === 'cases' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              {(['all', 'open', 'confirmed', 'inconclusive', 'dismissed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={caseSearch}
                onChange={(e) => setCaseSearch(e.target.value)}
                placeholder="Filter cases by title, UID, or evidence..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          {filteredCases.length === 0 ? (
            <div className="py-12 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-[#0b0f17] text-xs text-slate-500 dark:text-slate-400">
              No sockpuppet investigation cases match the current filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCases.map((item) => {
                const master = userByUid.get(item.masterUid);
                const eligibleBatchSuspects = item.suspectedUids
                  .map((uid) => userByUid.get(uid))
                  .filter((suspect): suspect is AdminUserRow =>
                    Boolean(
                      suspect &&
                        !suspect.blocked &&
                        !suspect.isBootstrappedOwner &&
                        suspect.uid !== currentUser.uid &&
                        (isBureaucrat || suspect.role === 'member')
                    )
                  );
                const batchBusy = busyKey === `batch-block:${item.id}`;

                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold uppercase rounded-md border ${STATUS_STYLE[item.status]}`}
                          >
                            {item.status}
                          </span>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </h3>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Primary account:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {master?.displayName ?? item.masterUid}
                          </strong>{' '}
                          · Filed by {item.createdByName} · Updated{' '}
                          {formatRelativeTime(item.updatedAt)}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {item.status === 'confirmed' && eligibleBatchSuspects.length > 0 && (
                          <button
                            type="button"
                            disabled={batchBusy}
                            onClick={() => void handleBatchBlockConfirmedCase(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer disabled:opacity-50"
                          >
                            {batchBusy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Ban className="w-3 h-3" />
                            )}
                            <span>Block Confirmed Suspects ({eligibleBatchSuspects.length})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditCase(item)}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Update / Verdict
                        </button>
                        {isBureaucrat && (
                          <button
                            type="button"
                            disabled={busyKey === `delete-case:${item.id}`}
                            onClick={() => void handleDeleteCase(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0f1623] text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {item.evidenceSummary}
                    </div>

                    {item.resolutionNotes && (
                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        <strong className="text-slate-800 dark:text-slate-200">
                          Resolution notes:
                        </strong>{' '}
                        {item.resolutionNotes}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Suspected accounts:
                      </span>
                      {item.suspectedUids.map((uid) => {
                        const suspect = userByUid.get(uid);
                        const canBlock =
                          suspect &&
                          !suspect.blocked &&
                          !suspect.isBootstrappedOwner &&
                          suspect.uid !== currentUser.uid &&
                          (isBureaucrat || suspect.role === 'member');
                        return (
                          <span
                            key={uid}
                            className="inline-flex items-center gap-1.5 px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1623]"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {suspect?.displayName ?? uid}
                            </span>
                            {suspect?.blocked ? (
                              <span className="text-[11px] text-red-700 dark:text-red-400 font-medium">
                                (Blocked)
                              </span>
                            ) : (
                              canBlock && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onBlockUser({
                                      uid: suspect.uid,
                                      displayName: suspect.displayName,
                                    })
                                  }
                                  className="text-[11px] text-amber-700 dark:text-amber-400 hover:underline font-medium cursor-pointer"
                                >
                                  Block
                                </button>
                              )
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VERIFICATION REVIEW / BADGE GRANT MODAL */}
      {reviewUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]">
          <form
            onSubmit={(e) => void handleSaveVerificationReview(e)}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0f1623] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs font-mono text-blue-700 dark:text-blue-400">
                Governance Verification · Identity Review
              </p>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                Review Account Verification: {reviewUser.displayName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                {reviewUser.email ?? reviewUser.uid} ·{' '}
                {reviewUser.emailVerified === true
                  ? 'Email confirmed'
                  : reviewUser.emailVerified === false
                  ? 'Email unverified'
                  : 'Email status unknown'}
              </p>
            </div>

            {reviewUser.verification?.requestNote && (
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] text-xs space-y-1">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  User request summary:
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  {reviewUser.verification.requestNote}
                </div>
                {reviewUser.verification.evidenceRef && (
                  <div className="font-mono text-[11px] text-blue-700 dark:text-blue-400 break-all">
                    Ref: {reviewUser.verification.evidenceRef}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'verify', label: 'Verify', icon: BadgeCheck },
                  { id: 'reject', label: 'Decline', icon: XCircle },
                  { id: 'revoke', label: 'Revoke', icon: Ban },
                  { id: 'reset', label: 'Reset', icon: MailCheck },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = reviewDecision === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setReviewDecision(opt.id)}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {reviewDecision === 'verify' && (
              <>
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Quick badge presets
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {BADGE_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setReviewBadgeLabel(preset.label);
                          setReviewTier(preset.tier);
                          setReviewMethod(preset.method);
                        }}
                        className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="verify-tier"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Trust tier
                    </label>
                    <select
                      id="verify-tier"
                      value={reviewTier}
                      onChange={(e) => setReviewTier(e.target.value as AccountVerificationTier)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                    >
                      <option value="autoconfirmed">Autoconfirmed</option>
                      <option value="trusted">Trusted Collaborator</option>
                      <option value="official">Official / Institutional</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="verify-method"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Verification method
                    </label>
                    <select
                      id="verify-method"
                      value={reviewMethod}
                      onChange={(e) =>
                        setReviewMethod(e.target.value as AccountVerificationMethod)
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                    >
                      <option value="admin-review">Administrative Review</option>
                      <option value="institutional">Institutional / Public Affiliation</option>
                      <option value="email-domain">Verified Domain Match</option>
                      <option value="self-request">User Self-Request</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="verify-badge-label"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Public badge label
                  </label>
                  <input
                    id="verify-badge-label"
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.VERIFICATION_BADGE_MAX_LENGTH}
                    value={reviewBadgeLabel}
                    onChange={(e) => setReviewBadgeLabel(e.target.value)}
                    placeholder="e.g., Official Account"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="verify-clearance"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                SPI Clearance Flag
              </label>
              <select
                id="verify-clearance"
                value={reviewClearance}
                onChange={(e) => setReviewClearance(e.target.value as AccountSpiClearanceState)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              >
                <option value="none">Standard (No special flag)</option>
                <option value="cleared-alt">Cleared Alternate / Legitimate Relationship</option>
                <option value="flagged">Flagged for Closer SPI Scrutiny</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="verify-review-note"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Review note (also posted to user discussion page when applicable)
              </label>
              <textarea
                id="verify-review-note"
                rows={3}
                maxLength={VALIDATION_LIMITS.VERIFICATION_REVIEW_NOTE_MAX_LENGTH}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Reason or verification confirmation note..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewUser(null)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingReview}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {savingReview && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Verification Decision</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE / UPDATE INVESTIGATION CASE MODAL */}
      {caseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]">
          <form
            onSubmit={handleSaveCase}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0f1623] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs font-mono text-blue-700 dark:text-blue-400">
                Account Verification · Sockpuppet Investigation
              </p>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {editingCase ? 'Update Investigation Case' : 'Open Sockpuppet Investigation Case'}
              </h2>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="spi-case-title"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Case title
              </label>
              <input
                id="spi-case-title"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.TITLE_MAX_LENGTH}
                value={caseTitle}
                onChange={(e) => setCaseTitle(e.target.value)}
                placeholder="e.g., Suspected duplicate accounts editing :MainPage"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="spi-master-uid"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Primary / Master Account
                </label>
                <select
                  id="spi-master-uid"
                  required
                  value={caseMasterUid}
                  onChange={(e) => {
                    const nextMaster = e.target.value;
                    setCaseMasterUid(nextMaster);
                    setCaseSuspectUids((prev) => prev.filter((id) => id !== nextMaster));
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                >
                  <option value="">Select primary account...</option>
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.email ?? u.uid.slice(0, 8)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="spi-case-status"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Case status / verdict
                </label>
                <select
                  id="spi-case-status"
                  value={caseStatus}
                  onChange={(e) => setCaseStatus(e.target.value as SockpuppetCaseStatus)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
                >
                  <option value="open">Open (Under Investigation)</option>
                  <option value="confirmed">Confirmed Sockpuppetry</option>
                  <option value="inconclusive">Inconclusive</option>
                  <option value="dismissed">Dismissed / Unrelated</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Suspected Alternate Accounts (up to {VALIDATION_LIMITS.SOCKPUPPET_SUSPECTS_MAX_COUNT})
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {caseSuspectUids.length} selected
                </span>
              </div>
              <div className="max-h-36 overflow-y-auto p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {users
                  .filter((u) => u.uid !== caseMasterUid)
                  .map((u) => {
                    const checked = caseSuspectUids.includes(u.uid);
                    return (
                      <label
                        key={u.uid}
                        className="flex items-center gap-2 px-2 py-1 rounded text-xs cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSuspectUid(u.uid)}
                        />
                        <span className="truncate text-slate-800 dark:text-slate-200">
                          {u.displayName}
                          {u.blocked ? ' [BLOCKED]' : ''}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="spi-evidence"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Behavioral &amp; account evidence summary
              </label>
              <textarea
                id="spi-evidence"
                required
                rows={4}
                maxLength={VALIDATION_LIMITS.SOCKPUPPET_EVIDENCE_MAX_LENGTH}
                value={caseEvidence}
                onChange={(e) => setCaseEvidence(e.target.value)}
                placeholder="Document overlapping edits, email domain/alias matches, timing correlations..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="spi-resolution"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Resolution / CheckUser notes (optional)
              </label>
              <textarea
                id="spi-resolution"
                rows={2}
                maxLength={VALIDATION_LIMITS.SOCKPUPPET_RESOLUTION_MAX_LENGTH}
                value={caseResolutionNotes}
                onChange={(e) => setCaseResolutionNotes(e.target.value)}
                placeholder="Summary of administrative conclusion or actions applied..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>

            {caseStatus === 'confirmed' && (
              <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  After saving as Confirmed, use the Block buttons on the case card to suspend
                  confirmed sockpuppet accounts and post automated block notices.
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCaseModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCase || !caseTitle.trim() || !caseEvidence.trim()}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {savingCase ? 'Saving...' : editingCase ? 'Save Changes' : 'Create Case'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
