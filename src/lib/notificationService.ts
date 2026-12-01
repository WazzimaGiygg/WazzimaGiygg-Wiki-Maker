import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  type AdminNotification,
  type AdminNotificationKind,
  type AdminNotificationSeverity,
  type AdminNotificationStatus,
  type GovernanceRole,
  type SockpuppetCase,
  type UserNotification,
  type UserNotificationKind,
  type UserNotificationSeverity,
  VALIDATION_LIMITS,
} from '../types/wiki';
import type { SockpuppetSignalPair } from './adminGovernanceService';
import type { AdminUserRow } from './adminService';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './firebase';

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function clampVersion(version?: number): number {
  if (typeof version !== 'number' || !Number.isFinite(version) || version < 0) {
    return 0;
  }
  return Math.min(1_000_000, Math.floor(version));
}

function getActorDisplayName(user: User, fallback = 'System'): string {
  const raw = user.displayName || user.email?.split('@')[0] || fallback;
  return sanitizeString(raw, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || fallback;
}

export function buildDeterministicNotificationId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH);
  return cleaned || `notif_${Date.now()}`;
}

export function makeNotificationId(prefix: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'notif';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${safePrefix}_${Date.now()}_${rand}`.slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH);
}

export function isValidDocId(id: string): boolean {
  return (
    id.length >= 1 &&
    id.length <= VALIDATION_LIMITS.SLUG_MAX_LENGTH &&
    VALIDATION_LIMITS.SLUG_PATTERN.test(id)
  );
}

export function isExcludedBureaucratTarget(info?: {
  role?: GovernanceRole | null;
  isBootstrappedOwner?: boolean;
  email?: string | null;
}): boolean {
  if (!info) return false;
  if (info.role === 'bureaucrat' || info.isBootstrappedOwner) return true;
  if (info.email && info.email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  return false;
}

async function checkRemoteIsBureaucrat(uid: string): Promise<boolean> {
  if (!isValidDocId(uid)) return false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists() && adminSnap.data()?.role === 'bureaucrat') {
      return true;
    }
  } catch {
    // Non-admins cannot inspect other users' /admins docs when not staff; rules enforce !isTargetBureaucrat anyway.
  }
  try {
    const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (
      privSnap.exists() &&
      typeof privSnap.data()?.email === 'string' &&
      privSnap.data()!.email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()
    ) {
      return true;
    }
  } catch {
    // Ignore when caller lacks access to private info.
  }
  return false;
}

function getDefaultUserSeverity(kind: UserNotificationKind): UserNotificationSeverity {
  switch (kind) {
    case 'sockpuppet-suspect':
      return 'critical';
    case 'admin-notice':
      return 'warning';
    case 'verification':
    case 'lgpd-update':
      return 'info';
    case 'discussion-edit':
    case 'discussion-comment':
    case 'watchlist':
    default:
      return 'info';
  }
}

export interface CreateUserNotificationInput {
  docId?: string;
  recipientUid: string;
  kind: UserNotificationKind;
  title: string;
  message: string;
  actorUid: string;
  actorName: string;
  pageSlug?: string;
  pageTitle?: string;
  targetVersion?: number;
  severity?: UserNotificationSeverity;
  dedupeKey?: string;
  isRecipientBureaucrat?: boolean;
  silentFail?: boolean;
}

export async function createUserNotification(
  input: CreateUserNotificationInput
): Promise<UserNotification | null> {
  const recipientUid = sanitizeString(input.recipientUid, VALIDATION_LIMITS.SLUG_MAX_LENGTH);
  if (
    !isValidDocId(recipientUid) ||
    recipientUid === 'lgpd-anonymized' ||
    recipientUid === 'builtin-editorial'
  ) {
    return null;
  }

  if (input.kind !== 'watchlist' && recipientUid === input.actorUid) {
    return null;
  }

  if (input.kind === 'sockpuppet-suspect') {
    if (input.isRecipientBureaucrat) {
      return null;
    }
    if (input.isRecipientBureaucrat === undefined) {
      const isBureau = await checkRemoteIsBureaucrat(recipientUid);
      if (isBureau) {
        return null;
      }
    }
  }

  const notificationId = input.docId
    ? buildDeterministicNotificationId(input.docId)
    : makeNotificationId('unotif');

  if (!isValidDocId(notificationId) || !isValidDocId(input.actorUid)) {
    return null;
  }

  const notifRef = doc(db, 'collaborators', recipientUid, 'notifications', notificationId);
  const notifPath = `collaborators/${recipientUid}/notifications/${notificationId}`;

  const rawSlug = sanitizeString(input.pageSlug ?? '', VALIDATION_LIMITS.SLUG_MAX_LENGTH);
  const safePageSlug = rawSlug && isValidDocId(rawSlug) ? rawSlug : '';
  const safePageTitle = sanitizeString(
    input.pageTitle ?? '',
    VALIDATION_LIMITS.NOTIFICATION_TITLE_MAX_LENGTH
  );
  const safeTitle =
    sanitizeString(input.title, VALIDATION_LIMITS.NOTIFICATION_TITLE_MAX_LENGTH) ||
    'Wiki notification';
  const safeMessage =
    sanitizeString(input.message, VALIDATION_LIMITS.NOTIFICATION_MESSAGE_MAX_LENGTH) ||
    safeTitle;
  const safeActorName =
    sanitizeString(input.actorName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || 'Collaborator';
  const safeDedupeKey = sanitizeString(
    input.dedupeKey ?? `${input.kind}:${notificationId}`,
    VALIDATION_LIMITS.NOTIFICATION_DEDUPE_KEY_MAX_LENGTH
  );
  const safeVersion = clampVersion(input.targetVersion);
  const severity = input.severity ?? getDefaultUserSeverity(input.kind);

  try {
    const collabSnap = await getDoc(doc(db, 'collaborators', recipientUid));
    if (!collabSnap.exists()) {
      return null;
    }

    if (input.docId) {
      const existingSnap = await getDoc(notifRef);
      if (existingSnap.exists()) {
        return {
          id: existingSnap.id,
          ...(existingSnap.data() as Omit<UserNotification, 'id'>),
        };
      }
    }

    const payload = {
      id: notificationId,
      recipientUid,
      kind: input.kind,
      title: safeTitle,
      message: safeMessage,
      actorUid: input.actorUid,
      actorName: safeActorName,
      pageSlug: safePageSlug,
      pageTitle: safePageTitle,
      targetVersion: safeVersion,
      severity,
      dedupeKey: safeDedupeKey,
      isRead: false,
      createdAt: serverTimestamp(),
    };

    await setDoc(notifRef, payload);

    return {
      ...payload,
      createdAt: null,
    };
  } catch (error) {
    if (input.silentFail) {
      console.warn(`Non-fatal user notification skip (${notifPath}):`, error);
      return null;
    }
    handleFirestoreError(error, OperationType.CREATE, notifPath);
  }
}

export async function markUserNotificationRead(
  userId: string,
  notificationId: string,
  isRead = true
): Promise<void> {
  const path = `collaborators/${userId}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'collaborators', userId, 'notifications', notificationId), {
      isRead,
      readAt: isRead ? serverTimestamp() : deleteField(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllUserNotificationsRead(
  userId: string,
  notifications: UserNotification[]
): Promise<number> {
  const unread = notifications.filter((n) => !n.isRead);
  if (unread.length === 0) return 0;

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < unread.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const n of unread.slice(i, i + CHUNK_SIZE)) {
        batch.update(doc(db, 'collaborators', userId, 'notifications', n.id), {
          isRead: true,
          readAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return unread.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `collaborators/${userId}/notifications`);
  }
}

export async function deleteUserNotification(
  userId: string,
  notificationId: string
): Promise<void> {
  const path = `collaborators/${userId}/notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'collaborators', userId, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearReadUserNotifications(
  userId: string,
  notifications: UserNotification[]
): Promise<number> {
  const readItems = notifications.filter((n) => n.isRead);
  if (readItems.length === 0) return 0;

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < readItems.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const n of readItems.slice(i, i + CHUNK_SIZE)) {
        batch.delete(doc(db, 'collaborators', userId, 'notifications', n.id));
      }
      await batch.commit();
    }
    return readItems.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `collaborators/${userId}/notifications`);
  }
}

export interface CreateAdminNotificationInput {
  docId?: string;
  kind: AdminNotificationKind;
  title: string;
  message: string;
  actorUid: string;
  actorName: string;
  targetUid?: string;
  targetName?: string;
  relatedId?: string;
  severity?: AdminNotificationSeverity;
  isTargetBureaucrat?: boolean;
  silentFail?: boolean;
}

export async function createAdminNotification(
  input: CreateAdminNotificationInput
): Promise<AdminNotification | null> {
  const rawTargetUid = sanitizeString(input.targetUid ?? '', VALIDATION_LIMITS.SLUG_MAX_LENGTH);
  const safeTargetUid = rawTargetUid && isValidDocId(rawTargetUid) ? rawTargetUid : '';

  if (input.kind === 'sockpuppet-alert' && safeTargetUid) {
    if (input.isTargetBureaucrat) {
      return null;
    }
    if (input.isTargetBureaucrat === undefined) {
      const isBureau = await checkRemoteIsBureaucrat(safeTargetUid);
      if (isBureau) {
        return null;
      }
    }
  }

  const notificationId = input.docId
    ? buildDeterministicNotificationId(input.docId)
    : makeNotificationId('anotif');

  if (!isValidDocId(notificationId) || !isValidDocId(input.actorUid)) {
    return null;
  }

  const notifRef = doc(db, 'admin_notifications', notificationId);
  const notifPath = `admin_notifications/${notificationId}`;

  const safeTitle =
    sanitizeString(input.title, VALIDATION_LIMITS.NOTIFICATION_TITLE_MAX_LENGTH) ||
    'Administrative alert';
  const safeMessage =
    sanitizeString(input.message, VALIDATION_LIMITS.NOTIFICATION_MESSAGE_MAX_LENGTH) ||
    safeTitle;
  const safeActorName =
    sanitizeString(input.actorName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || 'Collaborator';
  const safeTargetName = sanitizeString(
    input.targetName ?? '',
    VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH
  );
  const safeRelatedId = sanitizeString(
    input.relatedId ?? '',
    VALIDATION_LIMITS.NOTIFICATION_RELATED_ID_MAX_LENGTH
  );
  const severity: AdminNotificationSeverity =
    input.severity ?? (input.kind === 'sockpuppet-alert' ? 'critical' : 'warning');

  try {
    if (input.docId) {
      const existingSnap = await getDoc(notifRef);
      if (existingSnap.exists()) {
        return {
          id: existingSnap.id,
          ...(existingSnap.data() as Omit<AdminNotification, 'id'>),
        };
      }
    }

    const payload = {
      id: notificationId,
      scope: 'admins' as const,
      kind: input.kind,
      title: safeTitle,
      message: safeMessage,
      actorUid: input.actorUid,
      actorName: safeActorName,
      targetUid: safeTargetUid,
      targetName: safeTargetName,
      relatedId: safeRelatedId,
      severity,
      status: 'open' as const,
      acknowledgedBy: '',
      acknowledgedByName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(notifRef, payload);

    return {
      ...payload,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    if (input.silentFail) {
      console.warn(`Non-fatal admin notification skip (${notifPath}):`, error);
      return null;
    }
    handleFirestoreError(error, OperationType.CREATE, notifPath);
  }
}

export async function updateAdminNotificationStatus(
  notificationId: string,
  status: AdminNotificationStatus,
  actor: User
): Promise<void> {
  const path = `admin_notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'admin_notifications', notificationId), {
      status,
      acknowledgedBy: actor.uid,
      acknowledgedByName: getActorDisplayName(actor, 'Administrator'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminNotification(notificationId: string): Promise<void> {
  const path = `admin_notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'admin_notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface DispatchSockpuppetNotificationResult {
  notifiedSuspectCount: number;
  notifiedAdminCount: number;
  excludedBureaucratCount: number;
  newlyNotifiedKeys: string[];
}

export function isHighRiskSockpuppetPair(pair: SockpuppetSignalPair): boolean {
  if (pair.isClearedPair) return false;
  if (pair.confidence === 'high') return true;
  if (
    pair.score >= 40 &&
    pair.signalTags.some(
      (tag) =>
        tag === 'Email alias' ||
        tag === 'Block evasion' ||
        tag === 'Synchronized timing' ||
        tag === 'Handle match'
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Immediately dispatches persistent alerts for Administrators/Bureaucrats (`/admin_notifications`)
 * AND critical suspect notices (`/collaborators/{uid}/notifications`) for approximated / matched
 * sockpuppet accounts in SPI Verification Control.
 *
 * Strictly excludes ANY bureaucrat account (`role === 'bureaucrat'` or primary bootstrapped owner).
 */
export async function dispatchImmediateSockpuppetNotifications(input: {
  pairs: SockpuppetSignalPair[];
  cases: SockpuppetCase[];
  users: AdminUserRow[];
  actor: User;
  includeMediumPairs?: boolean;
}): Promise<DispatchSockpuppetNotificationResult> {
  const actorName = getActorDisplayName(input.actor, 'Administrator');
  const userByUid = new Map<string, AdminUserRow>();
  const bureaucratUids = new Set<string>();

  for (const row of input.users) {
    userByUid.set(row.uid, row);
    if (isExcludedBureaucratTarget(row)) {
      bureaucratUids.add(row.uid);
    }
  }

  // Defensive direct check against /admins collection to guarantee bureaucrat exclusion
  try {
    const adminsSnap = await getDocs(collection(db, 'admins'));
    adminsSnap.docs.forEach((d) => {
      if (d.data()?.role === 'bureaucrat') {
        bureaucratUids.add(d.id);
      }
    });
  } catch {
    // Fallback to userByUid role flags if collection read fails
  }

  let notifiedSuspectCount = 0;
  let notifiedAdminCount = 0;
  let excludedBureaucratCount = 0;
  const newlyNotifiedKeys: string[] = [];

  const sendSuspectNotice = async (params: {
    docId: string;
    suspectUid: string;
    title: string;
    message: string;
    pageSlug?: string;
    pageTitle?: string;
    dedupeKey: string;
  }) => {
    if (
      !isValidDocId(params.suspectUid) ||
      params.suspectUid === 'lgpd-anonymized' ||
      params.suspectUid === 'builtin-editorial'
    ) {
      return;
    }

    if (bureaucratUids.has(params.suspectUid)) {
      excludedBureaucratCount += 1;
      return;
    }

    const row = userByUid.get(params.suspectUid);
    if (isExcludedBureaucratTarget(row)) {
      bureaucratUids.add(params.suspectUid);
      excludedBureaucratCount += 1;
      return;
    }

    const docId = buildDeterministicNotificationId(params.docId);
    const existingSnap = await getDoc(
      doc(db, 'collaborators', params.suspectUid, 'notifications', docId)
    ).catch(() => null);
    if (existingSnap?.exists()) {
      return;
    }

    const created = await createUserNotification({
      docId,
      recipientUid: params.suspectUid,
      kind: 'sockpuppet-suspect',
      title: params.title,
      message: params.message,
      actorUid: input.actor.uid,
      actorName,
      pageSlug: params.pageSlug ?? row?.discussionPageSlug ?? '',
      pageTitle: params.pageTitle ?? (row ? `Discussion: ${row.displayName}` : ''),
      targetVersion: 0,
      severity: 'critical',
      dedupeKey: params.dedupeKey,
      isRecipientBureaucrat: false,
      silentFail: true,
    });

    if (created) {
      notifiedSuspectCount += 1;
      newlyNotifiedKeys.push(docId);
    }
  };

  const sendStaffAlert = async (params: {
    docId: string;
    title: string;
    message: string;
    targetUid: string;
    targetName: string;
    relatedId: string;
  }) => {
    if (params.targetUid && bureaucratUids.has(params.targetUid)) {
      excludedBureaucratCount += 1;
      return;
    }

    const docId = buildDeterministicNotificationId(params.docId);
    const existingSnap = await getDoc(doc(db, 'admin_notifications', docId)).catch(() => null);
    if (existingSnap?.exists()) {
      return;
    }

    const created = await createAdminNotification({
      docId,
      kind: 'sockpuppet-alert',
      title: params.title,
      message: params.message,
      actorUid: input.actor.uid,
      actorName,
      targetUid: params.targetUid,
      targetName: params.targetName,
      relatedId: params.relatedId,
      severity: 'critical',
      isTargetBureaucrat: false,
      silentFail: true,
    });

    if (created) {
      notifiedAdminCount += 1;
      newlyNotifiedKeys.push(docId);
    }
  };

  // 1. Immediate alerts for active / confirmed SPI cases (excluding bureaucrat accounts)
  for (const spiCase of input.cases) {
    if (spiCase.status !== 'open' && spiCase.status !== 'confirmed') {
      continue;
    }

    const rawParticipants = Array.from(
      new Set([spiCase.masterUid, ...spiCase.suspectedUids].filter((uid) => isValidDocId(uid)))
    );
    const nonBureaucratParticipants = rawParticipants.filter((uid) => !bureaucratUids.has(uid));
    excludedBureaucratCount += rawParticipants.length - nonBureaucratParticipants.length;

    if (nonBureaucratParticipants.length === 0) {
      continue;
    }

    const primaryTargetUid = nonBureaucratParticipants[0];
    const primaryTargetName = userByUid.get(primaryTargetUid)?.displayName || primaryTargetUid;
    const statusLabel = spiCase.status === 'confirmed' ? 'Confirmed SPI Case' : 'Active SPI Investigation';

    await sendStaffAlert({
      docId: `spi_adm_case_${spiCase.id}_${spiCase.status}`,
      title: `${statusLabel}: ${spiCase.title}`,
      message: `${nonBureaucratParticipants.length} suspected account(s) flagged (${primaryTargetName}). ${spiCase.evidenceSummary}`,
      targetUid: primaryTargetUid,
      targetName: primaryTargetName,
      relatedId: spiCase.id,
    });

    for (const suspectUid of nonBureaucratParticipants) {
      await sendSuspectNotice({
        docId: `spi_usr_case_${spiCase.id}_${spiCase.status}_${suspectUid}`,
        suspectUid,
        title: `SPI Verification Alert: ${spiCase.title}`,
        message: `Your account was flagged for Sockpuppet Verification review (${statusLabel}). Explain any shared network or legitimate alternative account in your Verification panel or personal discussion page.`,
        dedupeKey: `spi_case:${spiCase.id}:${spiCase.status}:${suspectUid}`,
      });
    }
  }

  // 2. Immediate alerts for non-cleared approximated signal pairs (excluding any bureaucrat)
  for (const pair of input.pairs) {
    const shouldTrigger = input.includeMediumPairs
      ? !pair.isClearedPair && pair.score >= 30
      : isHighRiskSockpuppetPair(pair);

    if (!shouldTrigger) continue;

    if (bureaucratUids.has(pair.userA.uid) || bureaucratUids.has(pair.userB.uid)) {
      excludedBureaucratCount += 1;
      continue;
    }

    const sortedUids = [pair.userA.uid, pair.userB.uid].sort();
    const pairTag = `${sortedUids[0].slice(0, 24)}_${sortedUids[1].slice(0, 24)}`;
    const primaryReason = pair.reasons[0] || pair.signalTags.join(', ') || 'Correlated signals';

    await sendStaffAlert({
      docId: `spi_adm_pair_${pairTag}`,
      title: `Immediate SPI Match (${pair.score} pts): ${pair.userA.displayName} & ${pair.userB.displayName}`,
      message: `Approximated accounts detected in Verification Control (${pair.confidence} confidence). Primary signal: ${primaryReason}.`,
      targetUid: pair.userA.uid,
      targetName: `${pair.userA.displayName} / ${pair.userB.displayName}`.slice(0, 80),
      relatedId: pair.existingCase?.id || pair.pairKey.slice(0, 128),
    });

    for (const suspect of [pair.userA, pair.userB]) {
      const counterpart = suspect.uid === pair.userA.uid ? pair.userB : pair.userA;
      await sendSuspectNotice({
        docId: `spi_usr_pair_${pairTag}_${suspect.uid.slice(0, 36)}`,
        suspectUid: suspect.uid,
        title: 'Immediate Account Verification Alert (Sockpuppet Check)',
        message: `Automated Verification Control detected strong similarity signals between your account and "${counterpart.displayName}" (${pair.score} pts: ${pair.signalTags.slice(0, 3).join(', ')}). Submit an alternative-account explanation or verification request immediately.`,
        pageSlug: suspect.discussionPageSlug ?? '',
        pageTitle: `Discussion: ${suspect.displayName}`,
        dedupeKey: `spi_pair:${pairTag}:${suspect.uid}`,
      });
    }
  }

  return {
    notifiedSuspectCount,
    notifiedAdminCount,
    excludedBureaucratCount,
    newlyNotifiedKeys,
  };
}
