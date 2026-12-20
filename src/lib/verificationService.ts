import { sendEmailVerification, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  type AccountSpiClearanceState,
  type AccountVerification,
  type AccountVerificationMethod,
  type AccountVerificationStatus,
  type AccountVerificationTier,
  type CollaboratorProfile,
  type GovernanceRole,
  VALIDATION_LIMITS,
} from '../types/wiki';
import { notifyUserDiscussionPage, type DiscussionNotificationResult } from './adminService';
import { db, handleFirestoreError, OperationType } from './firebase';
import { createAdminNotification, makeNotificationId } from './notificationService';
import { syncUserDocuments } from './wikiService';

export type EffectiveTrustLevel =
  | 'unverified-email'
  | 'email-verified'
  | 'autoconfirmed'
  | 'verified-trusted'
  | 'verified-official'
  | 'staff';

export interface AutoconfirmedProgress {
  emailVerified: boolean;
  ageDays: number;
  requiredAgeDays: number;
  editCount: number;
  requiredEdits: number;
  percent: number;
  isAutoconfirmed: boolean;
}

export interface AccountTrustProfile {
  effectiveLevel: EffectiveTrustLevel;
  label: string;
  shortLabel: string;
  verificationStatus: AccountVerificationStatus;
  tier: AccountVerificationTier;
  badgeLabel: string;
  isStaff: boolean;
  isVerifiedBadge: boolean;
  clearanceState: AccountSpiClearanceState;
  autoconfirmed: AutoconfirmedProgress;
}

export const AUTOCONFIRMED_REQUIRED_AGE_DAYS = 4;
export const AUTOCONFIRMED_REQUIRED_EDITS = 10;

const SAFE_EVIDENCE_URL_PATTERN = /^https?:\/\/[^\s"'<>]+$/i;
const SAFE_EVIDENCE_SLUG_PATTERN = /^:?[a-zA-Z0-9_-]+$/;

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function getActorDisplayName(user: User): string {
  const raw = user.displayName || user.email?.split('@')[0] || 'Administrator';
  return sanitizeString(raw, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || 'Administrator';
}

export function validateVerificationEvidenceRef(raw: string): string {
  const trimmed = sanitizeString(raw, VALIDATION_LIMITS.VERIFICATION_EVIDENCE_REF_MAX_LENGTH);
  if (!trimmed) return '';
  if (SAFE_EVIDENCE_URL_PATTERN.test(trimmed) || SAFE_EVIDENCE_SLUG_PATTERN.test(trimmed)) {
    return trimmed;
  }
  throw new Error(
    'Evidence reference must be an https:// URL or a valid wiki page slug (for example :start).'
  );
}

function resolveAccountAgeDays(
  accountCreatedAt?: string | null,
  createdAt?: CollaboratorProfile['createdAt']
): number {
  let startMs: number | null = null;
  if (accountCreatedAt) {
    const parsed = Date.parse(accountCreatedAt);
    if (!Number.isNaN(parsed) && parsed > 0) {
      startMs = parsed;
    }
  }
  if (startMs === null && createdAt) {
    try {
      startMs = createdAt.toMillis();
    } catch {
      startMs = null;
    }
  }
  if (startMs === null) return 0;
  const diffMs = Math.max(0, Date.now() - startMs);
  return Math.floor(diffMs / 86400000);
}

export function computeAccountTrustProfile(input: {
  emailVerified?: boolean | null;
  role?: GovernanceRole;
  isBootstrappedOwner?: boolean;
  editCount?: number;
  createdAt?: CollaboratorProfile['createdAt'];
  accountCreatedAt?: string | null;
  verification?: AccountVerification | null;
}): AccountTrustProfile {
  const emailVerified = Boolean(input.emailVerified);
  const editCount = Math.max(0, input.editCount ?? 0);
  const ageDays = resolveAccountAgeDays(input.accountCreatedAt, input.createdAt);
  const isAutoconfirmed =
    emailVerified &&
    ageDays >= AUTOCONFIRMED_REQUIRED_AGE_DAYS &&
    editCount >= AUTOCONFIRMED_REQUIRED_EDITS;

  const emailScore = emailVerified ? 34 : 0;
  const ageScore = Math.min(
    33,
    Math.round((Math.min(ageDays, AUTOCONFIRMED_REQUIRED_AGE_DAYS) / AUTOCONFIRMED_REQUIRED_AGE_DAYS) * 33)
  );
  const editScore = Math.min(
    33,
    Math.round((Math.min(editCount, AUTOCONFIRMED_REQUIRED_EDITS) / AUTOCONFIRMED_REQUIRED_EDITS) * 33)
  );
  const percent = isAutoconfirmed ? 100 : Math.min(99, emailScore + ageScore + editScore);

  const v = input.verification ?? null;
  const isStaff =
    Boolean(input.isBootstrappedOwner) ||
    input.role === 'bureaucrat' ||
    input.role === 'admin';

  let effectiveLevel: EffectiveTrustLevel;
  if (v?.status === 'verified' && v.tier === 'official') {
    effectiveLevel = 'verified-official';
  } else if (isStaff) {
    effectiveLevel = 'staff';
  } else if (v?.status === 'verified' && v.tier === 'trusted') {
    effectiveLevel = 'verified-trusted';
  } else if (v?.status === 'verified' && v.tier === 'autoconfirmed') {
    effectiveLevel = 'autoconfirmed';
  } else if (v?.status === 'verified') {
    effectiveLevel = 'verified-trusted';
  } else if (isAutoconfirmed) {
    effectiveLevel = 'autoconfirmed';
  } else if (emailVerified) {
    effectiveLevel = 'email-verified';
  } else {
    effectiveLevel = 'unverified-email';
  }

  const customBadge = v?.status === 'verified' ? v.badgeLabel.trim() : '';

  let label = 'Email Unverified';
  let shortLabel = 'Unverified';
  if (effectiveLevel === 'verified-official') {
    label = customBadge || 'Verified Official Account';
    shortLabel = customBadge || 'Official';
  } else if (effectiveLevel === 'staff') {
    label = input.role === 'bureaucrat' || input.isBootstrappedOwner ? 'Verified Bureaucrat' : 'Verified Administrator';
    shortLabel = input.role === 'bureaucrat' || input.isBootstrappedOwner ? 'Bureaucrat' : 'Staff';
  } else if (effectiveLevel === 'verified-trusted') {
    label = customBadge || 'Verified Trusted Editor';
    shortLabel = customBadge || 'Verified';
  } else if (effectiveLevel === 'autoconfirmed') {
    label = customBadge || 'Autoconfirmed Collaborator';
    shortLabel = customBadge || 'Autoconfirmed';
  } else if (effectiveLevel === 'email-verified') {
    label = 'Email Verified';
    shortLabel = 'Email OK';
  }

  return {
    effectiveLevel,
    label,
    shortLabel,
    verificationStatus: v?.status ?? 'unverified',
    tier: v?.tier ?? (isAutoconfirmed ? 'autoconfirmed' : 'standard'),
    badgeLabel: customBadge,
    isStaff,
    isVerifiedBadge:
      effectiveLevel === 'verified-official' ||
      effectiveLevel === 'verified-trusted' ||
      effectiveLevel === 'staff',
    clearanceState: v?.clearanceState ?? 'none',
    autoconfirmed: {
      emailVerified,
      ageDays,
      requiredAgeDays: AUTOCONFIRMED_REQUIRED_AGE_DAYS,
      editCount,
      requiredEdits: AUTOCONFIRMED_REQUIRED_EDITS,
      percent,
      isAutoconfirmed,
    },
  };
}

export async function fetchAccountVerification(uid: string): Promise<AccountVerification | null> {
  if (!uid || !VALIDATION_LIMITS.SLUG_PATTERN.test(uid)) return null;
  try {
    const snap = await getDoc(doc(db, 'account_verifications', uid));
    if (!snap.exists()) return null;
    return snap.data() as AccountVerification;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `account_verifications/${uid}`);
  }
}

export async function fetchAllAccountVerifications(): Promise<AccountVerification[]> {
  try {
    const snap = await getDocs(collection(db, 'account_verifications'));
    return snap.docs.map((d) => d.data() as AccountVerification);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'account_verifications');
  }
}

export async function resendUserVerificationEmail(user: User): Promise<void> {
  if (user.emailVerified) return;
  await sendEmailVerification(user);
}

export async function refreshUserVerificationStatus(user: User): Promise<{
  emailVerified: boolean;
}> {
  await user.reload();
  await user.getIdToken(true);
  if (user.emailVerified) {
    await syncUserDocuments(user);
  }
  return { emailVerified: user.emailVerified };
}

export async function submitVerificationRequest(input: {
  user: User;
  displayName: string;
  requestNote: string;
  evidenceRef: string;
}): Promise<AccountVerification> {
  if (!input.user.emailVerified) {
    throw new Error('Verify your email address first before submitting an account verification request.');
  }

  const safeName =
    sanitizeString(input.displayName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || 'Collaborator';
  const safeNote = sanitizeString(
    input.requestNote,
    VALIDATION_LIMITS.VERIFICATION_REQUEST_NOTE_MAX_LENGTH
  );
  if (safeNote.length < 10) {
    throw new Error('Provide at least 10 characters explaining your verification request.');
  }
  const safeEvidence = validateVerificationEvidenceRef(input.evidenceRef);

  const ref = doc(db, 'account_verifications', input.user.uid);
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const payload = {
        uid: input.user.uid,
        displayName: safeName,
        status: 'pending' as const,
        tier: 'standard' as const,
        badgeLabel: '',
        verificationMethod: 'self-request' as const,
        requestNote: safeNote,
        evidenceRef: safeEvidence,
        reviewNote: '',
        clearanceState: 'none' as const,
        clearedWithUids: [] as string[],
        reviewedBy: '',
        reviewedByName: '',
        requestedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      void createAdminNotification({
        docId: makeNotificationId('admver'),
        kind: 'verification-request',
        title: `Verification request from ${safeName}`,
        message: safeNote,
        actorUid: input.user.uid,
        actorName: safeName,
        targetUid: input.user.uid,
        targetName: safeName,
        relatedId: input.user.uid,
        severity: 'info',
        silentFail: true,
      });
      return {
        ...payload,
        requestedAt: null,
        updatedAt: null,
      };
    }

    const existing = existingSnap.data() as AccountVerification;
    if (existing.status === 'verified') {
      throw new Error('Your account is already verified.');
    }
    if (existing.status === 'revoked') {
      throw new Error(
        'Your verification badge was revoked by governance. Contact an administrator via your discussion page.'
      );
    }

    await updateDoc(ref, {
      displayName: safeName,
      status: 'pending',
      verificationMethod: 'self-request',
      requestNote: safeNote,
      evidenceRef: safeEvidence,
      requestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    void createAdminNotification({
      docId: makeNotificationId('admver'),
      kind: 'verification-request',
      title: `Verification re-request from ${safeName}`,
      message: safeNote,
      actorUid: input.user.uid,
      actorName: safeName,
      targetUid: input.user.uid,
      targetName: safeName,
      relatedId: input.user.uid,
      severity: 'info',
      silentFail: true,
    });

    const refreshed = await getDoc(ref);
    return refreshed.exists()
      ? (refreshed.data() as AccountVerification)
      : {
          ...existing,
          displayName: safeName,
          status: 'pending',
          verificationMethod: 'self-request',
          requestNote: safeNote,
          evidenceRef: safeEvidence,
        };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already verified') ||
        error.message.includes('revoked by governance') ||
        error.message.includes('Evidence reference'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `account_verifications/${input.user.uid}`);
  }
}

export type VerificationReviewDecision = 'verify' | 'reject' | 'revoke' | 'reset';

export async function reviewAccountVerification(input: {
  targetUid: string;
  targetDisplayName: string;
  decision: VerificationReviewDecision;
  tier: AccountVerificationTier;
  badgeLabel: string;
  verificationMethod: AccountVerificationMethod;
  reviewNote: string;
  clearanceState?: AccountSpiClearanceState;
  clearedWithUids?: string[];
  actor: User;
}): Promise<{
  record: AccountVerification;
  notification: DiscussionNotificationResult;
}> {
  const actorName = getActorDisplayName(input.actor);
  const safeTargetName =
    sanitizeString(input.targetDisplayName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || 'Collaborator';
  const safeReviewNote = sanitizeString(
    input.reviewNote,
    VALIDATION_LIMITS.VERIFICATION_REVIEW_NOTE_MAX_LENGTH
  );

  const nextStatus: AccountVerificationStatus =
    input.decision === 'verify'
      ? 'verified'
      : input.decision === 'reject'
      ? 'rejected'
      : input.decision === 'revoke'
      ? 'revoked'
      : 'unverified';

  const nextTier: AccountVerificationTier =
    input.decision === 'verify' ? input.tier : 'standard';

  const defaultBadge =
    nextTier === 'official'
      ? 'Official Account'
      : nextTier === 'trusted'
      ? 'Trusted Editor'
      : nextTier === 'autoconfirmed'
      ? 'Autoconfirmed'
      : 'Verified';

  const safeBadge =
    input.decision === 'verify'
      ? sanitizeString(input.badgeLabel || defaultBadge, VALIDATION_LIMITS.VERIFICATION_BADGE_MAX_LENGTH)
      : '';

  const nextMethod: AccountVerificationMethod =
    input.decision === 'verify'
      ? input.verificationMethod === 'none'
        ? 'admin-review'
        : input.verificationMethod
      : input.verificationMethod;

  const safeClearedUids = Array.from(
    new Set(
      (input.clearedWithUids ?? [])
        .map((u) => u.trim())
        .filter((u) => u && u !== input.targetUid && VALIDATION_LIMITS.SLUG_PATTERN.test(u))
    )
  ).slice(0, VALIDATION_LIMITS.VERIFICATION_CLEARED_UIDS_MAX_COUNT);

  const ref = doc(db, 'account_verifications', input.targetUid);
  let record: AccountVerification;

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const basePayload: Record<string, unknown> = {
        uid: input.targetUid,
        displayName: safeTargetName,
        status: nextStatus,
        tier: nextTier,
        badgeLabel: safeBadge,
        verificationMethod: nextMethod,
        requestNote: '',
        evidenceRef: '',
        reviewNote: safeReviewNote,
        clearanceState: input.clearanceState ?? 'none',
        clearedWithUids: safeClearedUids,
        reviewedBy: input.actor.uid,
        reviewedByName: actorName,
        requestedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (nextStatus === 'verified') {
        basePayload.verifiedAt = serverTimestamp();
      }
      await setDoc(ref, basePayload);
      const created = await getDoc(ref);
      record = created.data() as AccountVerification;
    } else {
      const existing = existingSnap.data() as AccountVerification;
      const updatePayload: Record<string, unknown> = {
        displayName: safeTargetName,
        status: nextStatus,
        tier: nextTier,
        badgeLabel: safeBadge,
        verificationMethod: nextMethod,
        reviewNote: safeReviewNote,
        clearanceState: input.clearanceState ?? existing.clearanceState ?? 'none',
        clearedWithUids:
          input.clearedWithUids !== undefined
            ? safeClearedUids
            : existing.clearedWithUids ?? [],
        reviewedBy: input.actor.uid,
        reviewedByName: actorName,
        updatedAt: serverTimestamp(),
      };
      if (nextStatus === 'verified') {
        updatePayload.verifiedAt = serverTimestamp();
      }
      await updateDoc(ref, updatePayload);
      const updatedSnap = await getDoc(ref);
      record = updatedSnap.data() as AccountVerification;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `account_verifications/${input.targetUid}`);
  }

  let notification: DiscussionNotificationResult = {
    notified: false,
    discussionPageSlug: null,
  };

  if (input.targetUid !== input.actor.uid && input.decision !== 'reset') {
    try {
      notification = await notifyUserDiscussionPage({
        targetUid: input.targetUid,
        targetDisplayName: safeTargetName,
        actor: input.actor,
        kind:
          input.decision === 'verify'
            ? 'account-verified'
            : input.decision === 'reject'
            ? 'verification-rejected'
            : 'verification-revoked',
        sanctionLabel:
          input.decision === 'verify'
            ? `Account verified (${safeBadge || nextTier})`
            : undefined,
        reason:
          safeReviewNote ||
          (input.decision === 'verify'
            ? `Account granted ${safeBadge || nextTier} verification status.`
            : input.decision === 'reject'
            ? 'Account verification request was declined after administrative review.'
            : 'Account verification badge was revoked by wiki administration.'),
      });
    } catch (notifyErr) {
      console.warn('Could not notify user discussion page after verification decision:', notifyErr);
    }
  }

  return { record, notification };
}

export async function setPairSpiClearance(input: {
  userA: { uid: string; displayName: string; isBootstrappedOwner?: boolean };
  userB: { uid: string; displayName: string; isBootstrappedOwner?: boolean };
  action: 'clear' | 'reset';
  reason: string;
  actor: User;
}): Promise<void> {
  const actorName = getActorDisplayName(input.actor);
  const safeReason =
    sanitizeString(input.reason, VALIDATION_LIMITS.VERIFICATION_REVIEW_NOTE_MAX_LENGTH) ||
    (input.action === 'clear'
      ? 'Pair reviewed and cleared as legitimate unrelated/disclosed accounts.'
      : 'SPI clearance flag reset for re-evaluation.');

  const applyForOne = async (
    subject: { uid: string; displayName: string },
    partnerUid: string
  ) => {
    const ref = doc(db, 'account_verifications', subject.uid);
    const snap = await getDoc(ref);
    const safeName =
      sanitizeString(subject.displayName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) ||
      'Collaborator';

    if (!snap.exists()) {
      const clearedWithUids = input.action === 'clear' ? [partnerUid] : [];
      await setDoc(ref, {
        uid: subject.uid,
        displayName: safeName,
        status: 'unverified',
        tier: 'standard',
        badgeLabel: '',
        verificationMethod: 'admin-review',
        requestNote: '',
        evidenceRef: '',
        reviewNote: safeReason,
        clearanceState: input.action === 'clear' ? 'cleared-alt' : 'none',
        clearedWithUids,
        reviewedBy: input.actor.uid,
        reviewedByName: actorName,
        requestedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existing = snap.data() as AccountVerification;
    const prevCleared = Array.isArray(existing.clearedWithUids) ? existing.clearedWithUids : [];
    const nextCleared =
      input.action === 'clear'
        ? Array.from(new Set([...prevCleared, partnerUid])).slice(
            0,
            VALIDATION_LIMITS.VERIFICATION_CLEARED_UIDS_MAX_COUNT
          )
        : prevCleared.filter((id) => id !== partnerUid);

    const nextClearance: AccountSpiClearanceState =
      input.action === 'clear'
        ? 'cleared-alt'
        : nextCleared.length > 0
        ? 'cleared-alt'
        : 'none';

    await updateDoc(ref, {
      displayName: safeName,
      clearanceState: nextClearance,
      clearedWithUids: nextCleared,
      reviewNote: safeReason,
      reviewedBy: input.actor.uid,
      reviewedByName: actorName,
      updatedAt: serverTimestamp(),
    });
  };

  try {
    await applyForOne(input.userA, input.userB.uid);
    await applyForOne(input.userB, input.userA.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'account_verifications');
  }
}
