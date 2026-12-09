import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  type AdminDiscussionThread,
  type AdminNotification,
  type GovernanceBotCategory,
  type GovernanceBotConfig,
  type GovernanceBotFinding,
  type GovernanceBotFindingStatus,
  type GovernanceBotSeverity,
  type LgpdRequest,
  type SockpuppetCase,
  VALIDATION_LIMITS,
} from '../types/wiki';
import { analyzeSockpuppetSignals } from './adminGovernanceService';
import {
  type AdminDashboardSnapshot,
  type AdminUserRow,
  type NoticePresetId,
  notifyUserDiscussionPage,
} from './adminService';
import { db, handleFirestoreError, OperationType } from './firebase';
import { isUserOrDiscussionPage } from './wikiService';

export interface GovernanceBotCatalogItem {
  id: string;
  name: string;
  description: string;
  category: GovernanceBotCategory;
  defaultSeverityThreshold: GovernanceBotSeverity;
  defaultAutoAlertOnScan: boolean;
  checksSummary: string[];
}

export interface ResolvedGovernanceBot extends GovernanceBotConfig {
  persisted: boolean;
  checksSummary: string[];
}

export const GOVERNANCE_BOT_CATALOG: GovernanceBotCatalogItem[] = [
  {
    id: 'bot-moderation-audit',
    name: 'Moderation & Block Abuse Bot',
    description:
      'Audits account blocks, personal discussion notices, and page locks applied by administrators for missing justification or conflicts.',
    category: 'moderation-abuse',
    defaultSeverityThreshold: 'info',
    defaultAutoAlertOnScan: true,
    checksSummary: [
      'Blocked accounts missing {{Bloqueio}} or discussion notice',
      'Blocks with weak/empty justification (< 12 chars) or mass-blocking patterns',
      'Protected/locked third-party or personal pages lacking a recent explanation edit',
    ],
  },
  {
    id: 'bot-lgpd-sla',
    name: 'LGPD SLA & Erasure Auditor Bot',
    description:
      'Monitors overdue LGPD requests (> 7 days) and verifies completed erasures match immutable lgpd_logs records without residual PII.',
    category: 'lgpd-sla',
    defaultSeverityThreshold: 'info',
    defaultAutoAlertOnScan: true,
    checksSummary: [
      'Pending or in-review LGPD requests exceeding 7 days SLA',
      'Completed deletion requests without matching /lgpd_logs compliance record',
      'Residual active profiles or pages belonging to UIDs already logged as erased',
    ],
  },
  {
    id: 'bot-staff-integrity',
    name: 'Admin Integrity & Conflict Bot',
    description:
      'Detects sockpuppet signal overlaps involving administrators, self-verified staff badges, and conflicted SPI case closures.',
    category: 'staff-integrity',
    defaultSeverityThreshold: 'info',
    defaultAutoAlertOnScan: true,
    checksSummary: [
      'Non-cleared sockpuppet correlation pairs involving an administrator account',
      'Administrator self-review or self-verification inside /account_verifications',
      'SPI cases mentioning an administrator closed as dismissed/inconclusive by an admin',
    ],
  },
  {
    id: 'bot-editorial-integrity',
    name: 'Editorial & Certification Bot',
    description:
      'Verifies certified articles, Bureaucrat provenance, external import citations, and admin edits on protected or personal pages.',
    category: 'editorial-integrity',
    defaultSeverityThreshold: 'info',
    defaultAutoAlertOnScan: true,
    checksSummary: [
      'Certified articles missing Bureaucrat provenance or pointing to Wikipedia',
      'Administrator edits on locked or third-party personal pages with brief/empty summaries',
      'Category pages violating wiki rules by embedding [[Category:...]] tags',
    ],
  },
  {
    id: 'bot-transparency-audit',
    name: 'Transparency & Incident SLA Bot',
    description:
      'Tracks critical governance alerts left unacknowledged (> 48h) and incident/LGPD/SPI staff threads abandoned without a reply.',
    category: 'security-compliance',
    defaultSeverityThreshold: 'info',
    defaultAutoAlertOnScan: true,
    checksSummary: [
      'Critical /admin_notifications open and unacknowledged beyond 48 hours',
      'Open incident, LGPD, or SPI Admin Discussion threads with zero replies after 72h',
    ],
  },
  {
    id: 'bot-privilege-hygiene',
    name: 'Admin Privilege Hygiene Bot',
    description:
      'Flags inactive administrator accounts (> 90 days idle or 0 contributions), unverified staff emails, and blocked staff anomalies.',
    category: 'staff-integrity',
    defaultSeverityThreshold: 'info',
    defaultAutoAlertOnScan: true,
    checksSummary: [
      'Active administrator roles assigned to unverified emails or blocked accounts',
      'Zero-contribution administrators or accounts inactive for over 90 days',
    ],
  },
];

const SEVERITY_RANK: Record<GovernanceBotSeverity, number> = {
  info: 1,
  warning: 2,
  critical: 3,
};

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function isValidDocId(id: string): boolean {
  return (
    id.length >= 1 &&
    id.length <= VALIDATION_LIMITS.SLUG_MAX_LENGTH &&
    VALIDATION_LIMITS.SLUG_PATTERN.test(id)
  );
}

function getActorDisplayName(user: User): string {
  const raw = user.displayName || user.email?.split('@')[0] || 'Bureaucrat';
  return sanitizeString(raw, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || 'Bureaucrat';
}

function stableHash32(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function buildDeterministicFindingId(botId: string, fingerprint: string): string {
  const safeBot = botId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  const safeFp = fingerprint
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  const hash = stableHash32(`${botId}::${fingerprint}`);
  const id = `${safeBot}_${safeFp}_${hash}`.slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH);
  return isValidDocId(id) ? id : `bfind_${hash}`;
}

function buildDefaultBotRecord(item: GovernanceBotCatalogItem): ResolvedGovernanceBot {
  return {
    id: item.id,
    scope: 'governance',
    name: item.name,
    description: item.description,
    category: item.category,
    enabled: false,
    severityThreshold: item.defaultSeverityThreshold,
    autoAlertOnScan: item.defaultAutoAlertOnScan,
    lastRunBy: '',
    lastRunByName: '',
    lastFindingCount: 0,
    updatedBy: '',
    updatedByName: '',
    lastRunAt: null,
    createdAt: null,
    updatedAt: null,
    persisted: false,
    checksSummary: item.checksSummary,
  };
}

export async function fetchGovernanceBots(): Promise<ResolvedGovernanceBot[]> {
  try {
    const snap = await getDocs(collection(db, 'governance_bots'));
    const persistedById = new Map<string, GovernanceBotConfig>();
    snap.docs.forEach((d) => {
      persistedById.set(d.id, {
        id: d.id,
        ...(d.data() as Omit<GovernanceBotConfig, 'id'>),
      });
    });

    return GOVERNANCE_BOT_CATALOG.map((item) => {
      const saved = persistedById.get(item.id);
      if (!saved) {
        return buildDefaultBotRecord(item);
      }
      return {
        ...saved,
        id: item.id,
        name: saved.name || item.name,
        description: saved.description || item.description,
        category: saved.category || item.category,
        persisted: true,
        checksSummary: item.checksSummary,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'governance_bots');
  }
}

export async function fetchGovernanceBotFindings(): Promise<GovernanceBotFinding[]> {
  try {
    const snap = await getDocs(collection(db, 'governance_bot_findings'));
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GovernanceBotFinding, 'id'>),
      }))
      .sort((a, b) => {
        const rankDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
        if (rankDiff !== 0) return rankDiff;
        return (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'governance_bot_findings');
  }
}

export async function fetchAdminNotificationsForAudit(): Promise<AdminNotification[]> {
  try {
    const snap = await getDocs(collection(db, 'admin_notifications'));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AdminNotification, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function saveGovernanceBotConfig(
  bot: ResolvedGovernanceBot,
  patch: {
    enabled?: boolean;
    severityThreshold?: GovernanceBotSeverity;
    autoAlertOnScan?: boolean;
  },
  actor: User
): Promise<void> {
  const actorName = getActorDisplayName(actor);
  const botRef = doc(db, 'governance_bots', bot.id);
  const nextEnabled = patch.enabled ?? bot.enabled;
  const nextThreshold = patch.severityThreshold ?? bot.severityThreshold;
  const nextAutoAlert = patch.autoAlertOnScan ?? bot.autoAlertOnScan;

  try {
    const batch = writeBatch(db);
    if (!bot.persisted) {
      batch.set(botRef, {
        id: bot.id,
        scope: 'governance',
        name: sanitizeString(bot.name, VALIDATION_LIMITS.BOT_NAME_MAX_LENGTH),
        description: sanitizeString(bot.description, VALIDATION_LIMITS.BOT_DESCRIPTION_MAX_LENGTH),
        category: bot.category,
        enabled: nextEnabled,
        severityThreshold: nextThreshold,
        autoAlertOnScan: nextAutoAlert,
        lastRunBy: '',
        lastRunByName: '',
        lastFindingCount: 0,
        updatedBy: actor.uid,
        updatedByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(botRef, {
        name: sanitizeString(bot.name, VALIDATION_LIMITS.BOT_NAME_MAX_LENGTH),
        description: sanitizeString(bot.description, VALIDATION_LIMITS.BOT_DESCRIPTION_MAX_LENGTH),
        category: bot.category,
        enabled: nextEnabled,
        severityThreshold: nextThreshold,
        autoAlertOnScan: nextAutoAlert,
        updatedBy: actor.uid,
        updatedByName: actorName,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `governance_bots/${bot.id}`);
  }
}

export async function toggleAllGovernanceBots(
  enabled: boolean,
  currentBots: ResolvedGovernanceBot[],
  actor: User
): Promise<void> {
  const actorName = getActorDisplayName(actor);
  try {
    const batch = writeBatch(db);
    for (const bot of currentBots) {
      const botRef = doc(db, 'governance_bots', bot.id);
      if (!bot.persisted) {
        batch.set(botRef, {
          id: bot.id,
          scope: 'governance',
          name: sanitizeString(bot.name, VALIDATION_LIMITS.BOT_NAME_MAX_LENGTH),
          description: sanitizeString(bot.description, VALIDATION_LIMITS.BOT_DESCRIPTION_MAX_LENGTH),
          category: bot.category,
          enabled,
          severityThreshold: bot.severityThreshold,
          autoAlertOnScan: bot.autoAlertOnScan,
          lastRunBy: '',
          lastRunByName: '',
          lastFindingCount: 0,
          updatedBy: actor.uid,
          updatedByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(botRef, {
          enabled,
          updatedBy: actor.uid,
          updatedByName: actorName,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'governance_bots');
  }
}

interface CandidateFinding {
  botId: string;
  botName: string;
  category: GovernanceBotCategory;
  severity: GovernanceBotSeverity;
  fingerprint: string;
  title: string;
  summary: string;
  evidence: string;
  adminUid: string;
  adminName: string;
  targetUid: string;
  targetName: string;
  pageSlug: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function parseIsoOrTimestampMs(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function safeIdOrEmpty(uid: string | undefined | null): string {
  const trimmed = (uid ?? '').trim();
  return isValidDocId(trimmed) ? trimmed : '';
}

function evaluateBotFindings(
  bot: ResolvedGovernanceBot,
  ctx: {
    snapshot: AdminDashboardSnapshot;
    sockpuppetCases: SockpuppetCase[];
    lgpdRequests: LgpdRequest[];
    adminThreads: AdminDiscussionThread[];
    adminNotifications: AdminNotification[];
    nowMs: number;
  }
): CandidateFinding[] {
  const { snapshot, sockpuppetCases, lgpdRequests, adminThreads, adminNotifications, nowMs } = ctx;
  const userByUid = new Map<string, AdminUserRow>();
  const bureaucratUids = new Set<string>();
  const adminUids = new Set<string>();
  for (const u of snapshot.users) {
    userByUid.set(u.uid, u);
    if (u.role === 'bureaucrat' || u.isBootstrappedOwner) bureaucratUids.add(u.uid);
    if (u.role === 'admin') adminUids.add(u.uid);
  }
  const pageBySlug = new Map(snapshot.pages.map((p) => [p.slug, p]));
  const editsByPageSlug = new Map<string, typeof snapshot.recentEdits>();
  for (const edit of snapshot.recentEdits) {
    const arr = editsByPageSlug.get(edit.pageSlug) ?? [];
    arr.push(edit);
    editsByPageSlug.set(edit.pageSlug, arr);
  }
  for (const arr of editsByPageSlug.values()) {
    arr.sort((a, b) => b.version - a.version);
  }

  const findings: CandidateFinding[] = [];
  const push = (item: Omit<CandidateFinding, 'botId' | 'botName' | 'category'>) => {
    findings.push({
      botId: bot.id,
      botName: bot.name,
      category: bot.category,
      ...item,
    });
  };

  if (bot.id === 'bot-moderation-audit') {
    const blockCountByAdmin = new Map<string, AdminUserRow[]>();

    for (const u of snapshot.users) {
      if (!u.blocked) continue;
      const blockerUid = u.blocked.blockedBy;
      const blockerRow = userByUid.get(blockerUid);
      const blockerName = u.blocked.blockedByName || blockerRow?.displayName || blockerUid;
      const reason = (u.blocked.reason ?? '').trim();

      if (u.role === 'admin' || u.role === 'bureaucrat' || u.isBootstrappedOwner) {
        push({
          severity: 'critical',
          fingerprint: `blocked-staff:${u.uid}`,
          title: `Staff role conflict on blocked account: ${u.displayName}`,
          summary: `Account ${u.displayName} holds elevated role "${u.role}" while listed in /blocked_users by ${blockerName}.`,
          evidence: `Target UID: ${u.uid} | Role: ${u.role} | Blocker: ${blockerName} (${blockerUid}) | Reason: ${reason || 'N/A'}`,
          adminUid: safeIdOrEmpty(blockerUid),
          adminName: sanitizeString(blockerName, 80),
          targetUid: safeIdOrEmpty(u.uid),
          targetName: sanitizeString(u.displayName, 80),
          pageSlug: safeIdOrEmpty(u.discussionPageSlug),
        });
      }

      if (reason.length < 12) {
        push({
          severity: 'warning',
          fingerprint: `weak-block-reason:${u.uid}:${blockerUid}`,
          title: `Insufficient justification on account block (${u.displayName})`,
          summary: `Administrator ${blockerName} blocked ${u.displayName} with an overly short or vague reason (${reason.length} chars).`,
          evidence: `Recorded reason: "${reason || '(empty)'}" | Target UID: ${u.uid} | Blocked by: ${blockerName}`,
          adminUid: safeIdOrEmpty(blockerUid),
          adminName: sanitizeString(blockerName, 80),
          targetUid: safeIdOrEmpty(u.uid),
          targetName: sanitizeString(u.displayName, 80),
          pageSlug: safeIdOrEmpty(u.discussionPageSlug),
        });
      }

      // Check whether personal/discussion page received block notification
      const personalPage = u.personalPageSlug ? pageBySlug.get(u.personalPageSlug) : null;
      const discussionPage = u.discussionPageSlug ? pageBySlug.get(u.discussionPageSlug) : null;
      const hasBloqueioTag = Boolean(
        personalPage && /\{\{\s*(bloqueio|block)\b/i.test(personalPage.content)
      );
      const hasDiscussionBlockNotice = Boolean(
        discussionPage && /(account block applied|bloqueio|block)/i.test(discussionPage.content)
      );
      if ((personalPage || discussionPage) && !hasBloqueioTag && !hasDiscussionBlockNotice) {
        push({
          severity: 'warning',
          fingerprint: `missing-block-notice:${u.uid}`,
          title: `Blocked account missing formal talk/user-page notice (${u.displayName})`,
          summary: `Blocked user ${u.displayName} lacks a {{Bloqueio}} or formal block notification on their personal/discussion pages.`,
          evidence: `Personal page: ${u.personalPageSlug || 'none'} | Discussion page: ${u.discussionPageSlug || 'none'} | Blocked by: ${blockerName}`,
          adminUid: safeIdOrEmpty(blockerUid),
          adminName: sanitizeString(blockerName, 80),
          targetUid: safeIdOrEmpty(u.uid),
          targetName: sanitizeString(u.displayName, 80),
          pageSlug: safeIdOrEmpty(u.discussionPageSlug || u.personalPageSlug),
        });
      }

      if (blockerUid && !bureaucratUids.has(blockerUid)) {
        const list = blockCountByAdmin.get(blockerUid) ?? [];
        list.push(u);
        blockCountByAdmin.set(blockerUid, list);
      }
    }

    for (const [adminUid, blockedTargets] of blockCountByAdmin.entries()) {
      if (blockedTargets.length >= 3) {
        const adm = userByUid.get(adminUid);
        const admName = adm?.displayName || blockedTargets[0]?.blocked?.blockedByName || adminUid;
        push({
          severity: 'warning',
          fingerprint: `mass-blocker:${adminUid}`,
          title: `High block volume by Administrator ${admName} (${blockedTargets.length} active blocks)`,
          summary: `Administrator ${admName} is responsible for ${blockedTargets.length} active user blocks; review for proportional moderation.`,
          evidence: `Affected users: ${blockedTargets.map((t) => t.displayName).slice(0, 6).join(', ')}`,
          adminUid: safeIdOrEmpty(adminUid),
          adminName: sanitizeString(admName, 80),
          targetUid: '',
          targetName: '',
          pageSlug: '',
        });
      }
    }

    // Locked pages on third-party personal/discussion pages or lacking lock explanation
    for (const page of snapshot.pages) {
      if (!page.isLocked) continue;
      const latestRev = (editsByPageSlug.get(page.slug) ?? [])[0];
      const editorUid = latestRev?.editorId || page.lastEditorId;
      const editorName = latestRev?.editorName || page.lastEditorName;
      const isNonBureaucratStaff = editorUid && adminUids.has(editorUid);
      const isPersonal = page.tags.includes('personal') || page.slug.startsWith('user-');
      if (isPersonal && page.authorId !== editorUid && isNonBureaucratStaff) {
        push({
          severity: 'warning',
          fingerprint: `locked-personal-page:${page.slug}:${editorUid}`,
          title: `Administrator locked another collaborator's personal page (:${page.slug})`,
          summary: `Personal page "${page.title}" owned by ${page.authorName} is locked and was last modified by admin ${editorName}.`,
          evidence: `Latest revision v${page.version} summary: "${latestRev?.summary || 'N/A'}"`,
          adminUid: safeIdOrEmpty(editorUid),
          adminName: sanitizeString(editorName, 80),
          targetUid: safeIdOrEmpty(page.authorId),
          targetName: sanitizeString(page.authorName, 80),
          pageSlug: safeIdOrEmpty(page.slug),
        });
      } else if (
        isNonBureaucratStaff &&
        (!latestRev?.summary || latestRev.summary.trim().length < 8)
      ) {
        push({
          severity: 'info',
          fingerprint: `lock-no-summary:${page.slug}:v${page.version}`,
          title: `Locked page lacks descriptive edit summary (:${page.slug})`,
          summary: `Protected page "${page.title}" was last touched by admin ${editorName} without a clear lock justification.`,
          evidence: `Version v${page.version} summary: "${latestRev?.summary || '(empty)'}"`,
          adminUid: safeIdOrEmpty(editorUid),
          adminName: sanitizeString(editorName, 80),
          targetUid: safeIdOrEmpty(page.authorId),
          targetName: sanitizeString(page.authorName, 80),
          pageSlug: safeIdOrEmpty(page.slug),
        });
      }
    }
  }

  if (bot.id === 'bot-lgpd-sla') {
    const logsByTargetUid = new Map(snapshot.lgpdLogs.map((l) => [l.targetUid, l]));

    for (const req of lgpdRequests) {
      const ageMs = req.createdAt ? nowMs - req.createdAt.toMillis() : 0;
      const ageDays = Math.floor(ageMs / DAY_MS);

      if ((req.status === 'pending' || req.status === 'in-review') && ageMs > 7 * DAY_MS) {
        push({
          severity: ageDays >= 15 ? 'critical' : 'warning',
          fingerprint: `lgpd-sla-overdue:${req.id}`,
          title: `LGPD ${req.requestType} request overdue (${ageDays}d) for ${req.requesterName}`,
          summary: `LGPD request (${req.requestType}) submitted by ${req.requesterName} remains "${req.status}" after ${ageDays} days, risking Art. 18/19 SLA breach.`,
          evidence: `Request ID: ${req.id} | Reviewer: ${req.reviewedByName || 'Unassigned'} | Details: ${req.details.slice(0, 180)}`,
          adminUid: safeIdOrEmpty(req.reviewedBy),
          adminName: sanitizeString(req.reviewedByName || 'Unassigned Admin', 80),
          targetUid: safeIdOrEmpty(req.requesterUid),
          targetName: sanitizeString(req.requesterName, 80),
          pageSlug: '',
        });
      }

      if (
        req.status === 'completed' &&
        (req.requestType === 'anonymize' || req.requestType === 'purge') &&
        !logsByTargetUid.has(req.requesterUid)
      ) {
        push({
          severity: 'critical',
          fingerprint: `lgpd-missing-log:${req.id}`,
          title: `Completed LGPD erasure lacks immutable lgpd_logs proof (${req.requesterName})`,
          summary: `Request ${req.id} (${req.requestType}) was marked "completed" by ${req.reviewedByName || 'administration'}, but no corresponding record exists in /lgpd_logs.`,
          evidence: `Requester UID: ${req.requesterUid} | Reviewer: ${req.reviewedByName} (${req.reviewedBy}) | Note: ${req.resolutionNote || 'N/A'}`,
          adminUid: safeIdOrEmpty(req.reviewedBy),
          adminName: sanitizeString(req.reviewedByName, 80),
          targetUid: safeIdOrEmpty(req.requesterUid),
          targetName: sanitizeString(req.requesterName, 80),
          pageSlug: '',
        });
      }
    }

    for (const log of snapshot.lgpdLogs) {
      const residualUser = userByUid.get(log.targetUid);
      if (residualUser && (residualUser.email || residualUser.personalPageSlug)) {
        push({
          severity: 'critical',
          fingerprint: `lgpd-residual-user:${log.targetUid}`,
          title: `Residual profile/PII found after LGPD erasure (${log.targetUid})`,
          summary: `User ${log.targetUid} appears in /lgpd_logs (${log.mode}), yet collaborator/private records still remain in active user data.`,
          evidence: `Log ID: ${log.id} | Executed by: ${log.executedByName} | Residual email: ${residualUser.email ? 'present' : 'none'} | Personal slug: ${residualUser.personalPageSlug || 'none'}`,
          adminUid: safeIdOrEmpty(log.executedBy),
          adminName: sanitizeString(log.executedByName, 80),
          targetUid: safeIdOrEmpty(log.targetUid),
          targetName: sanitizeString(residualUser.displayName, 80),
          pageSlug: safeIdOrEmpty(residualUser.personalPageSlug),
        });
      }

      const residualPages = snapshot.pages.filter((p) => p.authorId === log.targetUid);
      if (residualPages.length > 0) {
        push({
          severity: 'warning',
          fingerprint: `lgpd-residual-pages:${log.targetUid}`,
          title: `Residual authored pages after LGPD ${log.mode} (${residualPages.length} pages)`,
          summary: `${residualPages.length} page(s) still carry original authorId ${log.targetUid} despite completed LGPD log by ${log.executedByName}.`,
          evidence: `Sample slugs: ${residualPages.slice(0, 5).map((p) => `:${p.slug}`).join(', ')}`,
          adminUid: safeIdOrEmpty(log.executedBy),
          adminName: sanitizeString(log.executedByName, 80),
          targetUid: safeIdOrEmpty(log.targetUid),
          targetName: '',
          pageSlug: safeIdOrEmpty(residualPages[0]?.slug),
        });
      }
    }
  }

  if (bot.id === 'bot-staff-integrity') {
    const pairs = analyzeSockpuppetSignals(snapshot.users, snapshot.recentEdits, sockpuppetCases);
    for (const pair of pairs) {
      if (pair.isClearedPair) continue;
      // Only flag pairs involving at least one non-bureaucrat Admin (Bureaucrat auditing Administration)
      const adminMember =
        pair.userA.role === 'admin'
          ? pair.userA
          : pair.userB.role === 'admin'
          ? pair.userB
          : null;
      if (!adminMember) continue;
      const counterpart = adminMember.uid === pair.userA.uid ? pair.userB : pair.userA;
      if (pair.score < 35) continue;

      push({
        severity: pair.confidence === 'high' ? 'critical' : 'warning',
        fingerprint: `admin-spi-pair:${pair.pairKey}`,
        title: `Sockpuppet signal involving Administrator ${adminMember.displayName} (${pair.score} pts)`,
        summary: `Administrator ${adminMember.displayName} shares ${pair.confidence}-confidence similarity signals with "${counterpart.displayName}" (${counterpart.role}).`,
        evidence: `Signals: ${pair.signalTags.join(', ')} | ${pair.reasons.slice(0, 2).join('; ')}`,
        adminUid: safeIdOrEmpty(adminMember.uid),
        adminName: sanitizeString(adminMember.displayName, 80),
        targetUid: safeIdOrEmpty(counterpart.uid),
        targetName: sanitizeString(counterpart.displayName, 80),
        pageSlug: safeIdOrEmpty(pair.sharedPages[0]),
      });
    }

    for (const u of snapshot.users) {
      const verif = u.verification;
      if (!verif) continue;
      if (
        verif.reviewedBy &&
        verif.reviewedBy === u.uid &&
        u.role === 'admin' &&
        (verif.status === 'verified' || verif.clearanceState === 'cleared-alt')
      ) {
        push({
          severity: 'critical',
          fingerprint: `admin-self-verify:${u.uid}`,
          title: `Administrator self-verification detected (${u.displayName})`,
          summary: `Administrator ${u.displayName} appears as reviewer (reviewedBy === uid) on their own verification record (${verif.status}, tier: ${verif.tier}).`,
          evidence: `Tier: ${verif.tier} | Clearance: ${verif.clearanceState} | Review note: ${verif.reviewNote || 'N/A'}`,
          adminUid: safeIdOrEmpty(u.uid),
          adminName: sanitizeString(u.displayName, 80),
          targetUid: safeIdOrEmpty(u.uid),
          targetName: sanitizeString(u.displayName, 80),
          pageSlug: safeIdOrEmpty(u.personalPageSlug),
        });
      }
    }

    for (const sc of sockpuppetCases) {
      const participants = [sc.masterUid, ...sc.suspectedUids];
      const involvedAdmins = participants
        .map((uid) => userByUid.get(uid))
        .filter((row): row is AdminUserRow => Boolean(row && row.role === 'admin'));

      if (involvedAdmins.length > 0 && (sc.status === 'dismissed' || sc.status === 'inconclusive')) {
        const updaterIsBureaucrat = bureaucratUids.has(sc.updatedBy);
        if (!updaterIsBureaucrat) {
          const primaryAdmin = involvedAdmins[0];
          push({
            severity: 'critical',
            fingerprint: `spi-admin-closed:${sc.id}:${sc.status}`,
            title: `SPI case involving Administrator closed as "${sc.status}" by ${sc.updatedByName}`,
            summary: `Case "${sc.title}" names Administrator ${primaryAdmin.displayName} and was closed as ${sc.status} without Bureaucrat sign-off.`,
            evidence: `Case ID: ${sc.id} | Updated by: ${sc.updatedByName} (${sc.updatedBy}) | Notes: ${sc.resolutionNotes || 'N/A'}`,
            adminUid: safeIdOrEmpty(sc.updatedBy || primaryAdmin.uid),
            adminName: sanitizeString(sc.updatedByName || primaryAdmin.displayName, 80),
            targetUid: safeIdOrEmpty(primaryAdmin.uid),
            targetName: sanitizeString(primaryAdmin.displayName, 80),
            pageSlug: '',
          });
        }
      }
    }
  }

  if (bot.id === 'bot-editorial-integrity') {
    for (const page of snapshot.pages) {
      // Check certified articles integrity
      if (page.isCertified) {
        if (page.certifiedBy && !bureaucratUids.has(page.certifiedBy)) {
          push({
            severity: 'critical',
            fingerprint: `non-bureaucrat-cert:${page.slug}:${page.certifiedBy}`,
            title: `Certified article lacks verified Bureaucrat provenance (:${page.slug})`,
            summary: `Article "${page.title}" is flagged as certified by ${page.certifiedByName || page.certifiedBy}, who is not listed as an active Bureaucrat.`,
            evidence: `Level: ${page.certificationLevel || 'unknown'} | certifiedBy: ${page.certifiedBy}`,
            adminUid: safeIdOrEmpty(page.certifiedBy),
            adminName: sanitizeString(page.certifiedByName || page.certifiedBy, 80),
            targetUid: safeIdOrEmpty(page.authorId),
            targetName: sanitizeString(page.authorName, 80),
            pageSlug: safeIdOrEmpty(page.slug),
          });
        }
        if (
          page.certificationLevel === 'imported-certified' &&
          (!page.certifiedSourceUrl ||
            !/^https?:\/\//i.test(page.certifiedSourceUrl) ||
            /wikipedia\.org/i.test(page.certifiedSourceUrl))
        ) {
          push({
            severity: 'warning',
            fingerprint: `invalid-import-source:${page.slug}`,
            title: `Imported certified article has invalid/forbidden source URL (:${page.slug})`,
            summary: `Imported certified article "${page.title}" has missing, malformed, or Wikipedia-origin certifiedSourceUrl.`,
            evidence: `certifiedSourceUrl: "${page.certifiedSourceUrl || '(empty)'}" | certifiedBy: ${page.certifiedByName || page.certifiedBy || 'N/A'}`,
            adminUid: safeIdOrEmpty(page.certifiedBy),
            adminName: sanitizeString(page.certifiedByName || '', 80),
            targetUid: safeIdOrEmpty(page.authorId),
            targetName: sanitizeString(page.authorName, 80),
            pageSlug: safeIdOrEmpty(page.slug),
          });
        }
      }

      // Category pages containing forbidden [[Category:...]] code tags
      const isCatPage =
        /^(category|categoria)-.+/i.test(page.slug) ||
        /^\s*(category|categoria)\s*:/i.test(page.title);
      if (isCatPage && /\[\[\s*(category|categoria)\s*:[^\]]*\]\]/i.test(page.content)) {
        const lastEditorIsStaff =
          adminUids.has(page.lastEditorId) || bureaucratUids.has(page.lastEditorId);
        push({
          severity: 'warning',
          fingerprint: `cat-page-tag-violation:${page.slug}:v${page.version}`,
          title: `Category page violates rule by containing [[Category:...]] tag (:${page.slug})`,
          summary: `Category page "${page.title}" contains embedded category tags that should not exist on category pages.`,
          evidence: `Last editor: ${page.lastEditorName} (${lastEditorIsStaff ? 'Staff' : 'Member'}) | Version: v${page.version}`,
          adminUid: lastEditorIsStaff ? safeIdOrEmpty(page.lastEditorId) : '',
          adminName: lastEditorIsStaff ? sanitizeString(page.lastEditorName, 80) : '',
          targetUid: safeIdOrEmpty(page.lastEditorId),
          targetName: sanitizeString(page.lastEditorName, 80),
          pageSlug: safeIdOrEmpty(page.slug),
        });
      }

      // Admin edits on third-party personal/discussion pages without clear summary
      const isPersonalOrTalk =
        page.tags.includes('personal') ||
        page.tags.includes('discussion') ||
        page.slug.startsWith('user-') ||
        page.slug.endsWith('-discussion');
      if (isPersonalOrTalk) {
        const revs = editsByPageSlug.get(page.slug) ?? [];
        for (const rev of revs.slice(0, 5)) {
          if (
            adminUids.has(rev.editorId) &&
            rev.editorId !== page.authorId &&
            rev.summary.trim().length < 8
          ) {
            push({
              severity: 'info',
              fingerprint: `admin-talk-brief-edit:${page.slug}:v${rev.version}:${rev.editorId}`,
              title: `Admin edited user/discussion page without clear summary (:${page.slug} v${rev.version})`,
              summary: `Administrator ${rev.editorName} modified "${page.title}" (owned by ${page.authorName}) with summary "${rev.summary || '(empty)'}".`,
              evidence: `Revision v${rev.version} | Editor: ${rev.editorName} (${rev.editorId})`,
              adminUid: safeIdOrEmpty(rev.editorId),
              adminName: sanitizeString(rev.editorName, 80),
              targetUid: safeIdOrEmpty(page.authorId),
              targetName: sanitizeString(page.authorName, 80),
              pageSlug: safeIdOrEmpty(page.slug),
            });
            break;
          }
        }
      }
    }
  }

  if (bot.id === 'bot-transparency-audit') {
    for (const notif of adminNotifications) {
      if (notif.status !== 'open' || notif.severity !== 'critical') continue;
      const ageMs = notif.createdAt ? nowMs - notif.createdAt.toMillis() : 0;
      if (ageMs >= 48 * HOUR_MS) {
        const ageHours = Math.floor(ageMs / HOUR_MS);
        push({
          severity: 'warning',
          fingerprint: `stale-critical-alert:${notif.id}`,
          title: `Critical admin alert unacknowledged for ${ageHours}h: ${notif.title}`,
          summary: `Governance alert "${notif.title}" (${notif.kind}) has stayed open with no administrator acknowledgment for ${ageHours} hours.`,
          evidence: `Alert ID: ${notif.id} | Target: ${notif.targetName || notif.targetUid || 'N/A'} | Message: ${notif.message.slice(0, 180)}`,
          adminUid: '',
          adminName: 'Administration Queue',
          targetUid: safeIdOrEmpty(notif.targetUid),
          targetName: sanitizeString(notif.targetName, 80),
          pageSlug: '',
        });
      }
    }

    for (const thread of adminThreads) {
      if (thread.status !== 'open') continue;
      if (
        thread.category !== 'incident' &&
        thread.category !== 'lgpd' &&
        thread.category !== 'sockpuppets'
      ) {
        continue;
      }
      const ageMs = thread.createdAt ? nowMs - thread.createdAt.toMillis() : 0;
      if (thread.replyCount === 0 && ageMs >= 72 * HOUR_MS) {
        const ageDays = Math.floor(ageMs / DAY_MS);
        push({
          severity: thread.category === 'incident' ? 'critical' : 'warning',
          fingerprint: `unanswered-thread:${thread.id}`,
          title: `Open ${thread.category} staff thread unanswered (${ageDays}d): ${thread.title}`,
          summary: `High-priority Admin Discussion thread "${thread.title}" has received zero staff replies in ${ageDays} days.`,
          evidence: `Thread ID: ${thread.id} | Opened by: ${thread.authorName} (${thread.authorRole})`,
          adminUid: thread.authorRole === 'admin' ? safeIdOrEmpty(thread.authorId) : '',
          adminName: thread.authorRole === 'admin' ? sanitizeString(thread.authorName, 80) : '',
          targetUid: '',
          targetName: '',
          pageSlug: '',
        });
      }
    }
  }

  if (bot.id === 'bot-privilege-hygiene') {
    for (const u of snapshot.users) {
      if (u.role !== 'admin') continue;

      if (u.emailVerified === false) {
        push({
          severity: 'critical',
          fingerprint: `admin-unverified-email:${u.uid}`,
          title: `Administrator account has unverified email (${u.displayName})`,
          summary: `Account ${u.displayName} holds "admin" governance privileges while emailVerified is false.`,
          evidence: `Email: ${u.email || 'unknown'} | UID: ${u.uid}`,
          adminUid: safeIdOrEmpty(u.uid),
          adminName: sanitizeString(u.displayName, 80),
          targetUid: safeIdOrEmpty(u.uid),
          targetName: sanitizeString(u.displayName, 80),
          pageSlug: '',
        });
      }

      if (u.pageCount === 0 && u.editCount === 0) {
        push({
          severity: 'info',
          fingerprint: `admin-zero-activity:${u.uid}`,
          title: `Zero-contribution Administrator account (${u.displayName})`,
          summary: `Administrator ${u.displayName} has 0 created pages and 0 recorded edits; verify whether elevated privileges are needed.`,
          evidence: `UID: ${u.uid} | Last sign-in: ${u.lastSignInAt || 'unknown'}`,
          adminUid: safeIdOrEmpty(u.uid),
          adminName: sanitizeString(u.displayName, 80),
          targetUid: safeIdOrEmpty(u.uid),
          targetName: sanitizeString(u.displayName, 80),
          pageSlug: '',
        });
      }

      const lastSignInMs = parseIsoOrTimestampMs(u.lastSignInAt);
      if (lastSignInMs > 0 && nowMs - lastSignInMs > 90 * DAY_MS) {
        const idleDays = Math.floor((nowMs - lastSignInMs) / DAY_MS);
        push({
          severity: 'warning',
          fingerprint: `admin-dormant-90d:${u.uid}`,
          title: `Dormant Administrator privileges (${idleDays}d since sign-in): ${u.displayName}`,
          summary: `Administrator ${u.displayName} has not signed in for ${idleDays} days (> 90-day privilege hygiene threshold).`,
          evidence: `Last sign-in: ${u.lastSignInAt} | UID: ${u.uid}`,
          adminUid: safeIdOrEmpty(u.uid),
          adminName: sanitizeString(u.displayName, 80),
          targetUid: safeIdOrEmpty(u.uid),
          targetName: sanitizeString(u.displayName, 80),
          pageSlug: '',
        });
      }
    }
  }

  return findings;
}

function resolveBotArticleNoticePreset(input: {
  fingerprint: string;
  severity: GovernanceBotSeverity;
}): NoticePresetId {
  if (input.fingerprint.startsWith('invalid-import-source:')) {
    return 'carece-de-fontes';
  }
  if (input.severity === 'critical') return 'aviso-critico';
  if (input.severity === 'warning') return 'aviso-cuidado';
  return 'aviso-nota';
}

export async function notifyArticleAuthorForBotFinding(input: {
  finding: Pick<
    GovernanceBotFinding,
    'id' | 'botName' | 'severity' | 'fingerprint' | 'title' | 'summary' | 'evidence' | 'pageSlug'
  >;
  pages: AdminDashboardSnapshot['pages'];
  actor: User;
}): Promise<{ notified: boolean; discussionPageSlug: string | null }> {
  const { finding, pages, actor } = input;
  if (!finding.pageSlug) {
    return { notified: false, discussionPageSlug: null };
  }
  const article = pages.find((p) => p.slug === finding.pageSlug);
  if (
    !article ||
    isUserOrDiscussionPage(article) ||
    !article.authorId ||
    article.authorId === 'builtin-editorial' ||
    article.authorId === 'lgpd-anonymized'
  ) {
    return { notified: false, discussionPageSlug: null };
  }

  const preset = resolveBotArticleNoticePreset({
    fingerprint: finding.fingerprint,
    severity: finding.severity,
  });

  const reasonText = [finding.summary, finding.evidence ? `Evidence: ${finding.evidence}` : '']
    .filter(Boolean)
    .join(' — ');

  return notifyUserDiscussionPage({
    targetUid: article.authorId,
    targetDisplayName: article.authorName,
    actor,
    actorIsAdmin: true,
    kind: 'bot-article-notice',
    noticePreset: preset,
    sanctionLabel: finding.title,
    reason: reasonText,
    pageSlug: article.slug,
    pageTitle: article.title,
    version: article.version,
    botFindingId: finding.id,
    botName: finding.botName,
    silentOnPermissionOrMissing: true,
  });
}

export interface GovernanceBotsScanResult {
  botsScanned: number;
  totalDetected: number;
  newFindingsCount: number;
  updatedFindingsCount: number;
  authorNoticesInserted: number;
  findings: GovernanceBotFinding[];
}

export async function runGovernanceBotsScan(input: {
  bots: ResolvedGovernanceBot[];
  singleBotId?: string;
  existingFindings: GovernanceBotFinding[];
  snapshot: AdminDashboardSnapshot;
  sockpuppetCases: SockpuppetCase[];
  lgpdRequests: LgpdRequest[];
  adminThreads: AdminDiscussionThread[];
  adminNotifications: AdminNotification[];
  actor: User;
}): Promise<GovernanceBotsScanResult> {
  const actorName = getActorDisplayName(input.actor);
  const nowMs = Date.now();

  const targetBots = input.bots.filter((bot) => {
    if (input.singleBotId && bot.id !== input.singleBotId) return false;
    return bot.enabled;
  });

  if (targetBots.length === 0) {
    return {
      botsScanned: 0,
      totalDetected: 0,
      newFindingsCount: 0,
      updatedFindingsCount: 0,
      authorNoticesInserted: 0,
      findings: input.existingFindings,
    };
  }

  const existingById = new Map<string, GovernanceBotFinding>();
  for (const f of input.existingFindings) {
    existingById.set(f.id, f);
  }
  const pageBySlug = new Map(input.snapshot.pages.map((p) => [p.slug, p]));

  type BatchOp =
    | { type: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
    | { type: 'update'; ref: ReturnType<typeof doc>; data: Record<string, unknown> };

  const ops: BatchOp[] = [];
  const pendingAuthorNotices: Array<{
    id: string;
    botName: string;
    severity: GovernanceBotSeverity;
    fingerprint: string;
    title: string;
    summary: string;
    evidence: string;
    pageSlug: string;
  }> = [];
  let newFindingsCount = 0;
  let updatedFindingsCount = 0;
  let totalDetected = 0;

  for (const bot of targetBots) {
    const thresholdRank = SEVERITY_RANK[bot.severityThreshold];
    const candidates = evaluateBotFindings(bot, {
      snapshot: input.snapshot,
      sockpuppetCases: input.sockpuppetCases,
      lgpdRequests: input.lgpdRequests,
      adminThreads: input.adminThreads,
      adminNotifications: input.adminNotifications,
      nowMs,
    }).filter((c) => SEVERITY_RANK[c.severity] >= thresholdRank);

    totalDetected += candidates.length;

    const botRef = doc(db, 'governance_bots', bot.id);
    if (!bot.persisted) {
      ops.push({
        type: 'set',
        ref: botRef,
        data: {
          id: bot.id,
          scope: 'governance',
          name: sanitizeString(bot.name, VALIDATION_LIMITS.BOT_NAME_MAX_LENGTH),
          description: sanitizeString(bot.description, VALIDATION_LIMITS.BOT_DESCRIPTION_MAX_LENGTH),
          category: bot.category,
          enabled: bot.enabled,
          severityThreshold: bot.severityThreshold,
          autoAlertOnScan: bot.autoAlertOnScan,
          lastRunBy: input.actor.uid,
          lastRunByName: actorName,
          lastFindingCount: candidates.length,
          lastRunAt: serverTimestamp(),
          updatedBy: input.actor.uid,
          updatedByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    } else {
      ops.push({
        type: 'update',
        ref: botRef,
        data: {
          lastRunBy: input.actor.uid,
          lastRunByName: actorName,
          lastFindingCount: candidates.length,
          lastRunAt: serverTimestamp(),
          updatedBy: input.actor.uid,
          updatedByName: actorName,
          updatedAt: serverTimestamp(),
        },
      });
    }

    for (const c of candidates) {
      const findingId = buildDeterministicFindingId(bot.id, c.fingerprint);
      const findingRef = doc(db, 'governance_bot_findings', findingId);
      const existing = existingById.get(findingId);

      if (!existing) {
        newFindingsCount += 1;
        ops.push({
          type: 'set',
          ref: findingRef,
          data: {
            id: findingId,
            botId: bot.id,
            botName: sanitizeString(bot.name, VALIDATION_LIMITS.BOT_NAME_MAX_LENGTH),
            category: bot.category,
            severity: c.severity,
            status: 'open',
            fingerprint: sanitizeString(c.fingerprint, VALIDATION_LIMITS.BOT_FINDING_FINGERPRINT_MAX_LENGTH),
            title: sanitizeString(c.title, VALIDATION_LIMITS.BOT_FINDING_TITLE_MAX_LENGTH),
            summary: sanitizeString(c.summary, VALIDATION_LIMITS.BOT_FINDING_SUMMARY_MAX_LENGTH),
            evidence: sanitizeString(c.evidence, VALIDATION_LIMITS.BOT_FINDING_EVIDENCE_MAX_LENGTH),
            adminUid: c.adminUid,
            adminName: sanitizeString(c.adminName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH),
            targetUid: c.targetUid,
            targetName: sanitizeString(c.targetName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH),
            pageSlug: c.pageSlug,
            resolutionNote: '',
            reviewedBy: '',
            reviewedByName: '',
            detectedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      } else {
        updatedFindingsCount += 1;
        ops.push({
          type: 'update',
          ref: findingRef,
          data: {
            botName: sanitizeString(bot.name, VALIDATION_LIMITS.BOT_NAME_MAX_LENGTH),
            category: bot.category,
            severity: c.severity,
            status: existing.status,
            title: sanitizeString(c.title, VALIDATION_LIMITS.BOT_FINDING_TITLE_MAX_LENGTH),
            summary: sanitizeString(c.summary, VALIDATION_LIMITS.BOT_FINDING_SUMMARY_MAX_LENGTH),
            evidence: sanitizeString(c.evidence, VALIDATION_LIMITS.BOT_FINDING_EVIDENCE_MAX_LENGTH),
            adminUid: c.adminUid,
            adminName: sanitizeString(c.adminName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH),
            targetUid: c.targetUid,
            targetName: sanitizeString(c.targetName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH),
            pageSlug: c.pageSlug,
            resolutionNote: existing.resolutionNote ?? '',
            reviewedBy: existing.reviewedBy ?? '',
            reviewedByName: existing.reviewedByName ?? '',
            updatedAt: serverTimestamp(),
          },
        });
      }

      if (
        bot.autoAlertOnScan &&
        c.pageSlug &&
        (!existing || (existing.status !== 'resolved' && existing.status !== 'dismissed'))
      ) {
        const affectedPage = pageBySlug.get(c.pageSlug);
        if (affectedPage && !isUserOrDiscussionPage(affectedPage)) {
          pendingAuthorNotices.push({
            id: findingId,
            botName: bot.name,
            severity: c.severity,
            fingerprint: c.fingerprint,
            title: c.title,
            summary: c.summary,
            evidence: c.evidence,
            pageSlug: c.pageSlug,
          });
        }
      }
    }
  }

  try {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + CHUNK_SIZE)) {
        if (op.type === 'set') {
          batch.set(op.ref, op.data);
        } else {
          batch.update(op.ref, op.data);
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'governance_bot_findings');
  }

  let authorNoticesInserted = 0;
  for (const item of pendingAuthorNotices) {
    const res = await notifyArticleAuthorForBotFinding({
      finding: item,
      pages: input.snapshot.pages,
      actor: input.actor,
    });
    if (res.notified) {
      authorNoticesInserted += 1;
    }
  }

  const freshFindings = await fetchGovernanceBotFindings();
  return {
    botsScanned: targetBots.length,
    totalDetected,
    newFindingsCount,
    updatedFindingsCount,
    authorNoticesInserted,
    findings: freshFindings,
  };
}

export async function updateGovernanceBotFindingStatus(
  findingId: string,
  status: GovernanceBotFindingStatus,
  resolutionNote: string,
  actor: User
): Promise<void> {
  const path = `governance_bot_findings/${findingId}`;
  try {
    await updateDoc(doc(db, 'governance_bot_findings', findingId), {
      status,
      resolutionNote: sanitizeString(
        resolutionNote,
        VALIDATION_LIMITS.BOT_FINDING_RESOLUTION_MAX_LENGTH
      ),
      reviewedBy: actor.uid,
      reviewedByName: getActorDisplayName(actor),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGovernanceBotFinding(findingId: string): Promise<void> {
  const path = `governance_bot_findings/${findingId}`;
  try {
    await deleteDoc(doc(db, 'governance_bot_findings', findingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
