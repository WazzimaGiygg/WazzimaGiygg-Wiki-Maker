import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  type AdminDiscussionCategory,
  type AdminDiscussionPost,
  type AdminDiscussionStatus,
  type AdminDiscussionThread,
  type LgpdRequest,
  type LgpdRequestStatus,
  type LgpdRequestType,
  type SockpuppetCase,
  type SockpuppetCaseStatus,
  VALIDATION_LIMITS,
} from '../types/wiki';
import type { AdminEditEntry, AdminUserRow } from './adminService';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './firebase';
import {
  buildDeterministicNotificationId,
  createAdminNotification,
  createUserNotification,
  isValidDocId,
  makeNotificationId,
} from './notificationService';

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function getActorDisplayName(user: User): string {
  const raw = user.displayName || user.email?.split('@')[0] || 'Administrator';
  return sanitizeString(raw, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || 'Administrator';
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH);
}

// ============================================================================
// 1. ACCOUNT VERIFICATION & SOCKPUPPET INVESTIGATION SIGNALS + CASES
// ============================================================================

export type SignalConfidence = 'high' | 'medium' | 'low';

export interface SockpuppetSignalPair {
  pairKey: string;
  userA: AdminUserRow;
  userB: AdminUserRow;
  score: number;
  confidence: SignalConfidence;
  reasons: string[];
  signalTags: string[];
  sharedPages: string[];
  closestEditGapMinutes: number | null;
  isClearedPair: boolean;
  existingCase: {
    id: string;
    title: string;
    status: SockpuppetCaseStatus;
  } | null;
}

const GENERIC_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'yahoo.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
]);

const GENERIC_EDIT_SUMMARIES = new Set([
  'initial revision',
  'created page',
  'created personal collaborator page',
  'created personal discussion page',
  'updated article',
  'updated page',
  'minor edit',
  'fix',
  'fixes',
  'no summary',
]);

function normalizeEmailCanonicalLocal(email: string): { canonicalLocal: string; domain: string } | null {
  const lower = email.trim().toLowerCase();
  const atIdx = lower.indexOf('@');
  if (atIdx <= 0) return null;
  let local = lower.slice(0, atIdx);
  let domain = lower.slice(atIdx + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  const plusIdx = local.indexOf('+');
  if (plusIdx > 0) local = local.slice(0, plusIdx);
  if (domain === 'gmail.com') {
    local = local.replace(/\./g, '');
  }
  return { canonicalLocal: local, domain };
}

function normalizeHandle(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
}

function normalizeSummaryPhrase(summary: string): string {
  return summary
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function analyzeSockpuppetSignals(
  users: AdminUserRow[],
  recentEdits: AdminEditEntry[],
  cases: SockpuppetCase[] = []
): SockpuppetSignalPair[] {
  const activeUsers = users.filter(
    (u) => u.uid !== 'lgpd-anonymized' && u.uid !== 'builtin-editorial'
  );
  if (activeUsers.length < 2) return [];

  // Map user UID -> map of pageSlug -> timestamps (ms), plus edit summaries & active hour buckets
  const editsByUserPage = new Map<string, Map<string, number[]>>();
  const summariesByUser = new Map<string, Set<string>>();
  const activeHoursByUser = new Map<string, Set<number>>();
  const editTotalByUser = new Map<string, number>();

  for (const edit of recentEdits) {
    if (!edit.editorId || edit.editorId === 'lgpd-anonymized') continue;

    editTotalByUser.set(edit.editorId, (editTotalByUser.get(edit.editorId) ?? 0) + 1);

    let userPages = editsByUserPage.get(edit.editorId);
    if (!userPages) {
      userPages = new Map();
      editsByUserPage.set(edit.editorId, userPages);
    }
    let times = userPages.get(edit.pageSlug);
    if (!times) {
      times = [];
      userPages.set(edit.pageSlug, times);
    }
    const ms = edit.createdAt?.toMillis() ?? 0;
    if (ms > 0) {
      times.push(ms);
      let hours = activeHoursByUser.get(edit.editorId);
      if (!hours) {
        hours = new Set();
        activeHoursByUser.set(edit.editorId, hours);
      }
      hours.add(new Date(ms).getUTCHours());
    }

    const phrase = normalizeSummaryPhrase(edit.summary || '');
    if (phrase.length >= 12 && !GENERIC_EDIT_SUMMARIES.has(phrase)) {
      let phrases = summariesByUser.get(edit.editorId);
      if (!phrases) {
        phrases = new Set();
        summariesByUser.set(edit.editorId, phrases);
      }
      phrases.add(phrase);
    }
  }

  const findCaseForPair = (uidA: string, uidB: string): SockpuppetCase | null => {
    for (const c of cases) {
      const participants = new Set([c.masterUid, ...c.suspectedUids]);
      if (participants.has(uidA) && participants.has(uidB)) {
        return c;
      }
    }
    return null;
  };

  const pairs: SockpuppetSignalPair[] = [];

  for (let i = 0; i < activeUsers.length; i += 1) {
    for (let j = i + 1; j < activeUsers.length; j += 1) {
      const a = activeUsers[i];
      const b = activeUsers[j];
      let score = 0;
      const reasons: string[] = [];
      const signalTags = new Set<string>();

      // Signal 1: Email alias / shared local-part / shared custom domain
      if (a.email && b.email) {
        const parsedA = normalizeEmailCanonicalLocal(a.email);
        const parsedB = normalizeEmailCanonicalLocal(b.email);
        if (parsedA && parsedB) {
          if (parsedA.canonicalLocal === parsedB.canonicalLocal && parsedA.domain === parsedB.domain) {
            score += 60;
            signalTags.add('Email alias');
            reasons.push('Canonical email alias match (dot/+ variation on same mailbox)');
          } else if (
            parsedA.canonicalLocal.length >= 4 &&
            parsedA.canonicalLocal === parsedB.canonicalLocal
          ) {
            score += 35;
            signalTags.add('Shared mailbox prefix');
            reasons.push(`Identical email username "${parsedA.canonicalLocal}" across providers`);
          } else if (
            parsedA.domain === parsedB.domain &&
            !GENERIC_EMAIL_DOMAINS.has(parsedA.domain)
          ) {
            score += 25;
            signalTags.add('Custom domain');
            reasons.push(`Shared non-public email domain (@${parsedA.domain})`);
          }
        }
      }

      // Signal 2: Display name similarity (stripping numbers/punctuation)
      const handleA = normalizeHandle(a.displayName);
      const handleB = normalizeHandle(b.displayName);
      if (handleA.length >= 4 && handleB.length >= 4) {
        if (handleA === handleB) {
          score += 35;
          signalTags.add('Handle match');
          reasons.push('Near-identical normalized display name');
        } else if (handleA.includes(handleB) || handleB.includes(handleA)) {
          score += 18;
          signalTags.add('Handle pattern');
          reasons.push('Overlapping display name pattern');
        }
      }

      // Signal 3: Co-editing overlap & close temporal windows on identical articles
      const pagesA = editsByUserPage.get(a.uid);
      const pagesB = editsByUserPage.get(b.uid);
      const sharedPages: string[] = [];
      let minGapMs: number | null = null;

      if (pagesA && pagesB) {
        for (const [slug, timesA] of pagesA.entries()) {
          const timesB = pagesB.get(slug);
          if (!timesB) continue;
          sharedPages.push(slug);
          for (const ta of timesA) {
            for (const tb of timesB) {
              const diff = Math.abs(ta - tb);
              if (minGapMs === null || diff < minGapMs) {
                minGapMs = diff;
              }
            }
          }
        }
      }

      if (sharedPages.length >= 2) {
        score += 20 + Math.min(20, sharedPages.length * 5);
        signalTags.add('Co-editing');
        reasons.push(`Co-edited ${sharedPages.length} identical articles`);
      } else if (sharedPages.length === 1 && (a.blocked || b.blocked)) {
        score += 15;
        signalTags.add('Co-editing');
        reasons.push('Shared article editing overlap with a blocked account');
      }

      const closestEditGapMinutes =
        minGapMs !== null ? Math.round(minGapMs / 60000) : null;

      if (closestEditGapMinutes !== null && closestEditGapMinutes <= 30) {
        score += 25;
        signalTags.add('Synchronized timing');
        reasons.push(`Edited same page within ${closestEditGapMinutes} min`);
      } else if (closestEditGapMinutes !== null && closestEditGapMinutes <= 180) {
        score += 10;
        signalTags.add('Close timing');
        reasons.push(`Edited same page within ${closestEditGapMinutes} min`);
      }

      // Signal 4: Cross-editing each other's personal or talk pages (non-staff)
      const neitherStaff = a.role === 'member' && b.role === 'member';
      if (neitherStaff) {
        const aTargetsBPersonal = Boolean(
          (b.personalPageSlug && pagesA?.has(b.personalPageSlug)) ||
            (b.discussionPageSlug && pagesA?.has(b.discussionPageSlug))
        );
        const bTargetsAPersonal = Boolean(
          (a.personalPageSlug && pagesB?.has(a.personalPageSlug)) ||
            (a.discussionPageSlug && pagesB?.has(a.discussionPageSlug))
        );
        if (aTargetsBPersonal || bTargetsAPersonal) {
          score += 22;
          signalTags.add('Userpage cross-edit');
          reasons.push('Non-staff cross-edits on the other account’s user or discussion page');
        }
      }

      // Signal 5: Shared non-generic edit summary phrasing (>= 12 chars)
      const phrasesA = summariesByUser.get(a.uid);
      const phrasesB = summariesByUser.get(b.uid);
      if (phrasesA && phrasesB) {
        let sharedPhrase: string | null = null;
        for (const p of phrasesA) {
          if (phrasesB.has(p)) {
            sharedPhrase = p;
            break;
          }
        }
        if (sharedPhrase) {
          score += 16;
          signalTags.add('Shared phrasing');
          reasons.push(`Repeated identical edit summary phrasing ("${sharedPhrase.slice(0, 48)}")`);
        }
      }

      // Signal 6: Synchronized active hour window (when both have >= 3 timestamped edits)
      const hoursA = activeHoursByUser.get(a.uid);
      const hoursB = activeHoursByUser.get(b.uid);
      const totalA = editTotalByUser.get(a.uid) ?? 0;
      const totalB = editTotalByUser.get(b.uid) ?? 0;
      if (score > 0 && hoursA && hoursB && totalA >= 3 && totalB >= 3) {
        let overlapHours = 0;
        for (const hr of hoursA) {
          if (hoursB.has(hr)) overlapHours += 1;
        }
        if (overlapHours >= 2) {
          score += 10;
          signalTags.add('Activity window');
          reasons.push(`Shared ${overlapHours} active UTC editing hour windows`);
        }
      }

      // Signal 7: Block evasion risk (one blocked, one active with other overlap)
      if ((a.blocked && !b.blocked) || (!a.blocked && b.blocked)) {
        if (score > 0) {
          score += 15;
          signalTags.add('Block evasion');
          reasons.push('Potential block-evasion relationship (one account is blocked)');
        }
      }

      // Signal 8: Account creation proximity (within 24h) or unverified email overlap
      const createdA = a.createdAt?.toMillis() ?? 0;
      const createdB = b.createdAt?.toMillis() ?? 0;
      if (createdA > 0 && createdB > 0) {
        const createdGapHours = Math.abs(createdA - createdB) / 3600000;
        if (createdGapHours <= 24 && score > 0) {
          score += 12;
          signalTags.add('Batch signup');
          reasons.push('Accounts registered within 24 hours of each other');
        }
      }

      if (score > 0 && (a.emailVerified === false || b.emailVerified === false)) {
        score += 12;
        signalTags.add('Unverified email');
        reasons.push('Signal involves an account without verified email confirmation');
      }

      if (score >= 18 && reasons.length > 0) {
        const confidence: SignalConfidence =
          score >= 55 ? 'high' : score >= 30 ? 'medium' : 'low';
        const linkedCase = findCaseForPair(a.uid, b.uid);
        const mutuallyCleared = Boolean(
          a.verification?.clearedWithUids?.includes(b.uid) ||
            b.verification?.clearedWithUids?.includes(a.uid) ||
            linkedCase?.status === 'dismissed'
        );

        pairs.push({
          pairKey: `${a.uid}__${b.uid}`,
          userA: a,
          userB: b,
          score,
          confidence,
          reasons,
          signalTags: Array.from(signalTags),
          sharedPages,
          closestEditGapMinutes,
          isClearedPair: mutuallyCleared,
          existingCase: linkedCase
            ? {
                id: linkedCase.id,
                title: linkedCase.title,
                status: linkedCase.status,
              }
            : null,
        });
      }
    }
  }

  return pairs.sort((x, y) => {
    if (x.isClearedPair !== y.isClearedPair) return x.isClearedPair ? 1 : -1;
    return y.score - x.score;
  });
}

export async function fetchSockpuppetCases(): Promise<SockpuppetCase[]> {
  try {
    const snap = await getDocs(collection(db, 'sockpuppet_cases'));
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SockpuppetCase, 'id'>),
    }));
    return list.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sockpuppet_cases');
  }
}

async function notifyCaseParticipantsImmediately(input: {
  caseId: string;
  title: string;
  masterUid: string;
  suspectedUids: string[];
  evidenceSummary: string;
  status: SockpuppetCaseStatus;
  actor: User;
  actorName: string;
}): Promise<void> {
  if (input.status !== 'open' && input.status !== 'confirmed') {
    return;
  }

  const candidates = Array.from(
    new Set([input.masterUid, ...input.suspectedUids].filter((uid) => isValidDocId(uid)))
  );
  if (candidates.length === 0) return;

  const bureaucratUids = new Set<string>();
  try {
    const adminsSnap = await getDocs(collection(db, 'admins'));
    adminsSnap.docs.forEach((d) => {
      if (d.data()?.role === 'bureaucrat') {
        bureaucratUids.add(d.id);
      }
    });
  } catch {
    // Ignore if admin directory lookup fails
  }

  const nonBureaucratTargets: string[] = [];
  for (const uid of candidates) {
    if (uid === 'lgpd-anonymized' || uid === 'builtin-editorial' || bureaucratUids.has(uid)) {
      continue;
    }
    try {
      const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
      if (
        privSnap.exists() &&
        typeof privSnap.data()?.email === 'string' &&
        privSnap.data()!.email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()
      ) {
        bureaucratUids.add(uid);
        continue;
      }
    } catch {
      // Ignore private info error
    }
    nonBureaucratTargets.push(uid);
  }

  if (nonBureaucratTargets.length === 0) return;

  const primaryTargetUid = nonBureaucratTargets[0];
  let primaryTargetName = primaryTargetUid;
  try {
    const collabSnap = await getDoc(doc(db, 'collaborators', primaryTargetUid));
    if (collabSnap.exists() && typeof collabSnap.data()?.displayName === 'string') {
      primaryTargetName = collabSnap.data()!.displayName;
    }
  } catch {
    // Fallback to UID
  }

  const statusLabel = input.status === 'confirmed' ? 'Confirmed SPI Case' : 'Active SPI Investigation';

  await createAdminNotification({
    docId: buildDeterministicNotificationId(`spi_adm_case_${input.caseId}_${input.status}`),
    kind: 'sockpuppet-alert',
    title: `${statusLabel}: ${input.title}`,
    message: `${nonBureaucratTargets.length} suspected account(s) (${primaryTargetName}). ${input.evidenceSummary}`,
    actorUid: input.actor.uid,
    actorName: input.actorName,
    targetUid: primaryTargetUid,
    targetName: primaryTargetName,
    relatedId: input.caseId,
    severity: 'critical',
    isTargetBureaucrat: false,
    silentFail: true,
  });

  await Promise.all(
    nonBureaucratTargets.map((uid) =>
      createUserNotification({
        docId: buildDeterministicNotificationId(`spi_usr_case_${input.caseId}_${input.status}_${uid}`),
        recipientUid: uid,
        kind: 'sockpuppet-suspect',
        title: `SPI Verification Alert: ${input.title}`,
        message: `Your account was linked to a Sockpuppet Verification case (${statusLabel}). Explain any shared network or legitimate alternative account in your Verification panel.`,
        actorUid: input.actor.uid,
        actorName: input.actorName,
        pageSlug: '',
        pageTitle: 'Account Verification & SPI',
        targetVersion: 0,
        severity: 'critical',
        dedupeKey: `spi_case:${input.caseId}:${input.status}:${uid}`,
        isRecipientBureaucrat: false,
        silentFail: true,
      })
    )
  );
}

export async function createSockpuppetCase(input: {
  title: string;
  masterUid: string;
  suspectedUids: string[];
  evidenceSummary: string;
  status?: SockpuppetCaseStatus;
  resolutionNotes?: string;
  actor: User;
}): Promise<SockpuppetCase> {
  const caseId = makeDocId('spi');
  const actorName = getActorDisplayName(input.actor);
  const safeSuspects = Array.from(
    new Set(input.suspectedUids.map((u) => u.trim()).filter(Boolean))
  ).slice(0, VALIDATION_LIMITS.SOCKPUPPET_SUSPECTS_MAX_COUNT);

  if (safeSuspects.length === 0) {
    throw new Error('Select at least one suspected account for the investigation case.');
  }

  const nextStatus = input.status ?? 'open';
  const payload = {
    id: caseId,
    title: sanitizeString(input.title, VALIDATION_LIMITS.TITLE_MAX_LENGTH) || 'Account verification case',
    masterUid: input.masterUid.trim().slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH),
    suspectedUids: safeSuspects,
    evidenceSummary:
      sanitizeString(input.evidenceSummary, VALIDATION_LIMITS.SOCKPUPPET_EVIDENCE_MAX_LENGTH) ||
      'Opened for manual sockpuppet verification.',
    status: nextStatus,
    resolutionNotes: sanitizeString(
      input.resolutionNotes ?? '',
      VALIDATION_LIMITS.SOCKPUPPET_RESOLUTION_MAX_LENGTH
    ),
    createdBy: input.actor.uid,
    createdByName: actorName,
    updatedBy: input.actor.uid,
    updatedByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'sockpuppet_cases', caseId), payload);
    void notifyCaseParticipantsImmediately({
      caseId,
      title: payload.title,
      masterUid: payload.masterUid,
      suspectedUids: safeSuspects,
      evidenceSummary: payload.evidenceSummary,
      status: nextStatus,
      actor: input.actor,
      actorName,
    });
    return {
      ...payload,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sockpuppet_cases/${caseId}`);
  }
}

export async function updateSockpuppetCase(
  caseId: string,
  updates: {
    title: string;
    masterUid: string;
    suspectedUids: string[];
    evidenceSummary: string;
    status: SockpuppetCaseStatus;
    resolutionNotes: string;
  },
  actor: User
): Promise<void> {
  const actorName = getActorDisplayName(actor);
  const safeSuspects = Array.from(
    new Set(updates.suspectedUids.map((u) => u.trim()).filter(Boolean))
  ).slice(0, VALIDATION_LIMITS.SOCKPUPPET_SUSPECTS_MAX_COUNT);
  const safeTitle =
    sanitizeString(updates.title, VALIDATION_LIMITS.TITLE_MAX_LENGTH) || 'Account verification case';
  const safeMasterUid = updates.masterUid.trim().slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH);
  const safeEvidence =
    sanitizeString(updates.evidenceSummary, VALIDATION_LIMITS.SOCKPUPPET_EVIDENCE_MAX_LENGTH) ||
    'Updated investigation details.';

  try {
    await updateDoc(doc(db, 'sockpuppet_cases', caseId), {
      title: safeTitle,
      masterUid: safeMasterUid,
      suspectedUids: safeSuspects,
      evidenceSummary: safeEvidence,
      status: updates.status,
      resolutionNotes: sanitizeString(
        updates.resolutionNotes,
        VALIDATION_LIMITS.SOCKPUPPET_RESOLUTION_MAX_LENGTH
      ),
      updatedBy: actor.uid,
      updatedByName: actorName,
      updatedAt: serverTimestamp(),
    });
    void notifyCaseParticipantsImmediately({
      caseId,
      title: safeTitle,
      masterUid: safeMasterUid,
      suspectedUids: safeSuspects,
      evidenceSummary: safeEvidence,
      status: updates.status,
      actor,
      actorName,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sockpuppet_cases/${caseId}`);
  }
}

export async function deleteSockpuppetCase(caseId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'sockpuppet_cases', caseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sockpuppet_cases/${caseId}`);
  }
}

// ============================================================================
// 2. LGPD REQUESTS QUEUE (USER SUBMISSION + ADMIN REVIEW / EXECUTION)
// ============================================================================

export async function fetchAllLgpdRequests(): Promise<LgpdRequest[]> {
  try {
    const snap = await getDocs(collection(db, 'lgpd_requests'));
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LgpdRequest, 'id'>),
    }));
    const statusOrder: Record<LgpdRequestStatus, number> = {
      pending: 0,
      'in-review': 1,
      completed: 2,
      rejected: 3,
    };
    return list.sort((a, b) => {
      if (statusOrder[a.status] !== statusOrder[b.status]) {
        return statusOrder[a.status] - statusOrder[b.status];
      }
      return (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lgpd_requests');
  }
}

export async function fetchMyLgpdRequests(uid: string): Promise<LgpdRequest[]> {
  try {
    const q = query(collection(db, 'lgpd_requests'), where('requesterUid', '==', uid));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LgpdRequest, 'id'>),
    }));
    return list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lgpd_requests');
  }
}

export async function submitLgpdRequest(input: {
  requesterUid: string;
  requesterName: string;
  requestType: LgpdRequestType;
  details: string;
}): Promise<LgpdRequest> {
  const requestId = makeDocId('lgpd');
  const safeName =
    sanitizeString(input.requesterName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || 'Collaborator';
  const safeDetails =
    sanitizeString(input.details, VALIDATION_LIMITS.LGPD_REQUEST_DETAILS_MAX_LENGTH) ||
    'LGPD data subject request submitted.';

  const payload = {
    id: requestId,
    requesterUid: input.requesterUid.trim().slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH),
    requesterName: safeName,
    requestType: input.requestType,
    details: safeDetails,
    status: 'pending' as const,
    resolutionNote: '',
    reviewedBy: '',
    reviewedByName: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'lgpd_requests', requestId), payload);
    void createAdminNotification({
      docId: makeNotificationId('admlgpd'),
      kind: 'lgpd-request',
      title: `LGPD ${input.requestType} request from ${safeName}`,
      message: safeDetails,
      actorUid: payload.requesterUid,
      actorName: safeName,
      targetUid: payload.requesterUid,
      targetName: safeName,
      relatedId: requestId,
      severity: input.requestType === 'purge' || input.requestType === 'anonymize' ? 'warning' : 'info',
      silentFail: true,
    });
    return {
      ...payload,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lgpd_requests/${requestId}`);
  }
}

export async function updateLgpdRequestStatus(
  requestId: string,
  status: LgpdRequestStatus,
  resolutionNote: string,
  actor: User
): Promise<void> {
  const actorName = getActorDisplayName(actor);
  const reqRef = doc(db, 'lgpd_requests', requestId);
  try {
    const existingSnap = await getDoc(reqRef).catch(() => null);
    const existingReq = existingSnap?.exists() ? (existingSnap.data() as LgpdRequest) : null;
    await updateDoc(reqRef, {
      status,
      resolutionNote: sanitizeString(
        resolutionNote,
        VALIDATION_LIMITS.LGPD_REQUEST_RESOLUTION_MAX_LENGTH
      ),
      reviewedBy: actor.uid,
      reviewedByName: actorName,
      updatedAt: serverTimestamp(),
    });
    if (existingReq?.requesterUid && existingReq.requesterUid !== actor.uid) {
      void createUserNotification({
        docId: buildDeterministicNotificationId(`lgpd_${requestId}_${status}`),
        recipientUid: existingReq.requesterUid,
        kind: 'lgpd-update',
        title: `LGPD request (${existingReq.requestType}) updated: ${status}`,
        message:
          resolutionNote.trim() ||
          `Your LGPD privacy request status was updated to "${status}" by ${actorName}.`,
        actorUid: actor.uid,
        actorName,
        pageSlug: '',
        pageTitle: 'LGPD & Privacy',
        targetVersion: 0,
        severity: status === 'completed' ? 'success' : status === 'rejected' ? 'warning' : 'info',
        dedupeKey: `lgpd:${requestId}:${status}`,
        silentFail: true,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `lgpd_requests/${requestId}`);
  }
}

export async function deleteLgpdRequest(requestId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'lgpd_requests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `lgpd_requests/${requestId}`);
  }
}

// ============================================================================
// 3. ADMINISTRATORS & BUREAUCRATS PRIVATE DISCUSSION AREA
// ============================================================================

export async function fetchAdminDiscussionThreads(): Promise<AdminDiscussionThread[]> {
  try {
    const snap = await getDocs(collection(db, 'admin_discussions'));
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AdminDiscussionThread, 'id'>),
    }));
    return list.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      const ta = a.lastActivityAt?.toMillis() ?? a.updatedAt?.toMillis() ?? 0;
      const tb = b.lastActivityAt?.toMillis() ?? b.updatedAt?.toMillis() ?? 0;
      return tb - ta;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_discussions');
  }
}

export async function fetchAdminDiscussionPosts(
  threadId: string
): Promise<AdminDiscussionPost[]> {
  try {
    const snap = await getDocs(collection(db, 'admin_discussions', threadId, 'posts'));
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AdminDiscussionPost, 'id'>),
    }));
    return list.sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `admin_discussions/${threadId}/posts`);
  }
}

export async function createAdminDiscussionThread(input: {
  title: string;
  category: AdminDiscussionCategory;
  body: string;
  isPinned?: boolean;
  actor: User;
  actorIsBureaucrat: boolean;
}): Promise<AdminDiscussionThread> {
  const threadId = makeDocId('adm');
  const actorName = getActorDisplayName(input.actor);
  const authorRole = input.actorIsBureaucrat ? 'bureaucrat' : 'admin';

  const payload = {
    id: threadId,
    title: sanitizeString(input.title, VALIDATION_LIMITS.TITLE_MAX_LENGTH) || 'Staff discussion',
    category: input.category,
    body: sanitizeString(input.body, VALIDATION_LIMITS.ADMIN_THREAD_BODY_MAX_LENGTH),
    status: 'open' as const,
    isPinned: input.actorIsBureaucrat ? Boolean(input.isPinned) : false,
    authorId: input.actor.uid,
    authorName: actorName,
    authorRole: authorRole as 'admin' | 'bureaucrat',
    replyCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'admin_discussions', threadId), payload);
    void createAdminNotification({
      docId: makeNotificationId('admdisc'),
      kind: 'admin-discussion',
      title: `New staff thread: ${payload.title}`,
      message: payload.body,
      actorUid: input.actor.uid,
      actorName,
      targetUid: '',
      targetName: input.category,
      relatedId: threadId,
      severity: input.category === 'incident' || input.category === 'sockpuppets' ? 'warning' : 'info',
      silentFail: true,
    });
    return {
      ...payload,
      createdAt: null,
      updatedAt: null,
      lastActivityAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admin_discussions/${threadId}`);
  }
}

export async function replyAdminDiscussionThread(input: {
  thread: AdminDiscussionThread;
  body: string;
  actor: User;
  actorIsBureaucrat: boolean;
}): Promise<void> {
  const postId = makeDocId('post');
  const actorName = getActorDisplayName(input.actor);
  const authorRole = input.actorIsBureaucrat ? 'bureaucrat' : 'admin';
  const safeBody = sanitizeString(input.body, VALIDATION_LIMITS.ADMIN_POST_BODY_MAX_LENGTH);
  if (!safeBody) {
    throw new Error('Reply message cannot be empty.');
  }

  const threadRef = doc(db, 'admin_discussions', input.thread.id);
  const postRef = doc(db, 'admin_discussions', input.thread.id, 'posts', postId);

  try {
    const threadSnap = await getDoc(threadRef);
    const currentReplyCount =
      threadSnap.exists() && typeof threadSnap.data().replyCount === 'number'
        ? threadSnap.data().replyCount
        : input.thread.replyCount;
    const batch = writeBatch(db);
    batch.set(postRef, {
      threadId: input.thread.id,
      authorId: input.actor.uid,
      authorName: actorName,
      authorRole,
      body: safeBody,
      createdAt: serverTimestamp(),
    });
    batch.update(threadRef, {
      replyCount: currentReplyCount + 1,
      lastActivityAt: serverTimestamp(),
    });
    await batch.commit();
    void createAdminNotification({
      docId: makeNotificationId('admrep'),
      kind: 'admin-discussion',
      title: `Staff reply in: ${input.thread.title}`,
      message: safeBody,
      actorUid: input.actor.uid,
      actorName,
      targetUid: '',
      targetName: input.thread.category,
      relatedId: input.thread.id,
      severity: 'info',
      silentFail: true,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `admin_discussions/${input.thread.id}/posts/${postId}`
    );
  }
}

export async function updateAdminDiscussionStatus(
  threadId: string,
  status: AdminDiscussionStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'admin_discussions', threadId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `admin_discussions/${threadId}`);
  }
}

export async function updateAdminDiscussionPin(
  thread: AdminDiscussionThread,
  isPinned: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'admin_discussions', thread.id), {
      title: thread.title,
      category: thread.category,
      body: thread.body,
      status: thread.status,
      isPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `admin_discussions/${thread.id}`);
  }
}

export async function deleteAdminDiscussionPost(threadId: string, postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admin_discussions', threadId, 'posts', postId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `admin_discussions/${threadId}/posts/${postId}`
    );
  }
}

export async function deleteAdminDiscussionThread(threadId: string): Promise<void> {
  try {
    const postsSnap = await getDocs(collection(db, 'admin_discussions', threadId, 'posts'));
    const refs = [...postsSnap.docs.map((p) => p.ref), doc(db, 'admin_discussions', threadId)];
    const BATCH_LIMIT = 400;
    for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      for (const ref of refs.slice(i, i + BATCH_LIMIT)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admin_discussions/${threadId}`);
  }
}
