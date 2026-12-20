import JSZip from 'jszip';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  type DocumentReference,
  getDoc,
  getDocs,
  query,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { VALIDATION_LIMITS } from '../types/wiki';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './firebase';
import { toWikiSlug } from './markdownUtils';

export type BackupCollectionKey =
  | 'collaborators'
  | 'user_private'
  | 'admins'
  | 'blocked_users'
  | 'extensions'
  | 'pages'
  | 'sockpuppet_cases'
  | 'account_verifications'
  | 'lgpd_requests'
  | 'lgpd_logs'
  | 'admin_discussions'
  | 'admin_notifications'
  | 'wiki_media'
  | 'page_revisions'
  | 'page_comments'
  | 'page_ratings'
  | 'collaborator_edits'
  | 'collaborator_watchlist'
  | 'collaborator_notifications'
  | 'admin_discussion_posts';

export type BackupCollectionCategory = 'core' | 'subcollection' | 'governance' | 'media';

export const JSON_TEXT_MIME_TYPE = 'text/plain;charset=utf-8';
export const JSON_TEXT_FILE_TYPE_LABEL = 'Arquivo de texto';
export const EDITABLE_APP_FILE_CLASSIFICATION = 'Arquivo de aplicação editável';
export const COLLECTION_FOLDER_TYPE_LABEL = 'Pasta (Coleção)';
export const SUBCOLLECTION_FOLDER_TYPE_LABEL = 'Pasta (Subcoleção)';

export interface BackupCollectionMeta {
  key: BackupCollectionKey;
  label: string;
  fileName: string;
  firestorePathPattern: string;
  category: BackupCollectionCategory;
  restoreOrder: number;
  appendOnly?: boolean;
  description: string;
}

export const BACKUP_COLLECTIONS: BackupCollectionMeta[] = [
  {
    key: 'collaborators',
    label: 'Collaborator Profiles',
    fileName: 'collaborators.json',
    firestorePathPattern: '/collaborators/{userId}',
    category: 'core',
    restoreOrder: 1,
    description: 'Non-PII collaborator display names, avatars, and personal page slugs.',
  },
  {
    key: 'user_private',
    label: 'User Private Info (PII)',
    fileName: 'user_private.json',
    firestorePathPattern: '/users/{userId}/private/{docId}',
    category: 'governance',
    restoreOrder: 2,
    description: 'Isolated account email records under /users/{uid}/private/info.',
  },
  {
    key: 'admins',
    label: 'Admin & Bureaucrat Roles',
    fileName: 'admins.json',
    firestorePathPattern: '/admins/{userId}',
    category: 'governance',
    restoreOrder: 3,
    description: 'Governance role assignments (protects self and primary owner).',
  },
  {
    key: 'blocked_users',
    label: 'Blocked Users',
    fileName: 'blocked_users.json',
    firestorePathPattern: '/blocked_users/{userId}',
    category: 'governance',
    restoreOrder: 4,
    description: 'Suspended accounts and moderation block reasons.',
  },
  {
    key: 'extensions',
    label: 'Site Extensions',
    fileName: 'extensions.json',
    firestorePathPattern: '/extensions/{extensionId}',
    category: 'governance',
    restoreOrder: 5,
    description: 'Feature extensions, site title, theme policy, and Blaze upload settings.',
  },
  {
    key: 'pages',
    label: 'Wiki Pages',
    fileName: 'pages.json',
    firestorePathPattern: '/pages/{slug}',
    category: 'core',
    restoreOrder: 6,
    description: 'All public and private articles, templates, personal pages, and talk pages.',
  },
  {
    key: 'sockpuppet_cases',
    label: 'Sockpuppet Investigations',
    fileName: 'sockpuppet_cases.json',
    firestorePathPattern: '/sockpuppet_cases/{caseId}',
    category: 'governance',
    restoreOrder: 7,
    description: 'Account verification and sockpuppet investigation dossiers.',
  },
  {
    key: 'account_verifications',
    label: 'Account Verifications & Badges',
    fileName: 'account_verifications.json',
    firestorePathPattern: '/account_verifications/{userId}',
    category: 'governance',
    restoreOrder: 8,
    description: 'Verified badges, trust tiers, verification requests, and SPI clearance lists.',
  },
  {
    key: 'lgpd_requests',
    label: 'LGPD Requests',
    fileName: 'lgpd_requests.json',
    firestorePathPattern: '/lgpd_requests/{requestId}',
    category: 'governance',
    restoreOrder: 8,
    description: 'Data subject requests queue and resolution notes.',
  },
  {
    key: 'lgpd_logs',
    label: 'LGPD Audit Logs',
    fileName: 'lgpd_logs.json',
    firestorePathPattern: '/lgpd_logs/{logId}',
    category: 'governance',
    restoreOrder: 9,
    appendOnly: true,
    description: 'Immutable LGPD erasure audit trail (existing records cannot be overwritten).',
  },
  {
    key: 'admin_discussions',
    label: 'Admin Discussion Threads',
    fileName: 'admin_discussions.json',
    firestorePathPattern: '/admin_discussions/{threadId}',
    category: 'governance',
    restoreOrder: 10,
    description: 'Staff-only governance discussion threads.',
  },
  {
    key: 'admin_notifications',
    label: 'Admin Notifications',
    fileName: 'admin_notifications.json',
    firestorePathPattern: '/admin_notifications/{notificationId}',
    category: 'governance',
    restoreOrder: 11,
    description: 'Staff alerts for verifications, LGPD requests, discussions, and SPI.',
  },
  {
    key: 'wiki_media',
    label: 'Uploaded Media Metadata',
    fileName: 'wiki_media.json',
    firestorePathPattern: '/wiki_media/{mediaId}',
    category: 'media',
    restoreOrder: 12,
    description: 'Metadata and Storage URLs for uploaded wiki images.',
  },
  {
    key: 'page_revisions',
    label: 'Page Revisions',
    fileName: 'page_revisions.json',
    firestorePathPattern: '/pages/{slug}/revisions/{revisionId}',
    category: 'subcollection',
    restoreOrder: 13,
    description: 'Versioned historical snapshots for every wiki page.',
  },
  {
    key: 'page_comments',
    label: 'Page Comments',
    fileName: 'page_comments.json',
    firestorePathPattern: '/pages/{slug}/comments/{commentId}',
    category: 'subcollection',
    restoreOrder: 14,
    description: 'Reader comments and discussion replies on pages.',
  },
  {
    key: 'page_ratings',
    label: 'Page Ratings',
    fileName: 'page_ratings.json',
    firestorePathPattern: '/pages/{slug}/ratings/{userId}',
    category: 'subcollection',
    restoreOrder: 15,
    description: '1–5 star article ratings per collaborator.',
  },
  {
    key: 'collaborator_edits',
    label: 'Collaborator Edit History',
    fileName: 'collaborator_edits.json',
    firestorePathPattern: '/collaborators/{userId}/edits/{editId}',
    category: 'subcollection',
    restoreOrder: 16,
    description: 'Per-user contribution logs.',
  },
  {
    key: 'collaborator_watchlist',
    label: 'Collaborator Watchlists',
    fileName: 'collaborator_watchlist.json',
    firestorePathPattern: '/collaborators/{userId}/watchlist/{pageSlug}',
    category: 'subcollection',
    restoreOrder: 17,
    description: 'Monitored pages per collaborator.',
  },
  {
    key: 'collaborator_notifications',
    label: 'Collaborator Notifications',
    fileName: 'collaborator_notifications.json',
    firestorePathPattern: '/collaborators/{userId}/notifications/{notificationId}',
    category: 'subcollection',
    restoreOrder: 18,
    description: 'Per-user watchlist, talk page, verification, LGPD, and SPI notifications.',
  },
  {
    key: 'admin_discussion_posts',
    label: 'Admin Discussion Replies',
    fileName: 'admin_discussion_posts.json',
    firestorePathPattern: '/admin_discussions/{threadId}/posts/{postId}',
    category: 'subcollection',
    restoreOrder: 19,
    description: 'Replies inside staff governance threads.',
  },
];

const COLLECTION_META_BY_KEY = new Map<BackupCollectionKey, BackupCollectionMeta>(
  BACKUP_COLLECTIONS.map((meta) => [meta.key, meta])
);

const COLLECTION_KEY_BY_FILENAME = new Map<string, BackupCollectionKey>(
  BACKUP_COLLECTIONS.map((meta) => [meta.fileName.toLowerCase(), meta.key])
);

export interface SerializedBackupRecord {
  id: string;
  path: string;
  parentIds?: Record<string, string>;
  data: Record<string, unknown>;
}

export interface CollectionBackupFilePayload {
  format: 'wazzimagiygg-firestore-collection-v1';
  collection: BackupCollectionKey;
  firestorePathPattern: string;
  exportedAt: string;
  count: number;
  records: SerializedBackupRecord[];
}

export interface UnifiedDatabaseBackupPayload {
  format: 'wazzimagiygg-firestore-backup-v1';
  siteTitle: string;
  projectId: string;
  databaseId: string;
  exportedAt: string;
  exportedBy: {
    uid: string;
    email: string | null;
    displayName: string;
  };
  totalDocuments: number;
  collections: Partial<Record<BackupCollectionKey, SerializedBackupRecord[]>>;
}

export interface DatabaseBackupExportResult {
  fileName: string;
  fileCount: number;
  totalDocuments: number;
  byteSize: number;
  counts: Record<BackupCollectionKey, number>;
}

export interface ParsedCollectionPreview {
  key: BackupCollectionKey;
  meta: BackupCollectionMeta;
  records: SerializedBackupRecord[];
  invalidCount: number;
  warnings: string[];
  sourceFiles: string[];
}

export interface ParsedBackupBundle {
  loadedFileNames: string[];
  exportedAt: string | null;
  sourceProjectId: string | null;
  sourceDatabaseId: string | null;
  datasets: Partial<Record<BackupCollectionKey, ParsedCollectionPreview>>;
  orderedKeys: BackupCollectionKey[];
  totalValidRecords: number;
  totalInvalidRecords: number;
  warnings: string[];
}

export type BackupRestoreMode = 'merge-skip' | 'overwrite';

export interface RestoreProgressState {
  currentCollection: BackupCollectionKey;
  currentLabel: string;
  processedRecords: number;
  totalRecords: number;
}

export interface CollectionRestoreSummary {
  key: BackupCollectionKey;
  label: string;
  totalAttempted: number;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  messages: string[];
}

export interface BackupRestoreReport {
  mode: BackupRestoreMode;
  startedAt: string;
  finishedAt: string;
  totalCreated: number;
  totalUpdated: number;
  totalSkipped: number;
  totalErrors: number;
  collections: CollectionRestoreSummary[];
}

const TIMESTAMP_MARKER = '__firestoreTimestamp';
const TIMESTAMP_FIELD_NAMES = new Set([
  'createdAt',
  'updatedAt',
  'lastActivityAt',
  'requestedAt',
  'verifiedAt',
  'readAt',
]);

export function isValidFirestoreId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= VALIDATION_LIMITS.SLUG_MAX_LENGTH &&
    VALIDATION_LIMITS.SLUG_PATTERN.test(value)
  );
}

export function sanitizeBaseFileName(siteTitle?: string): string {
  return toWikiSlug(siteTitle || 'wazzimagiygg-wiki') || 'wazzimagiygg-wiki';
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

export function downloadJsonAsTextFile(text: string, fileName: string): number {
  const normalized = text.endsWith('\n') ? text : `${text}\n`;
  const blob = new Blob([normalized], { type: JSON_TEXT_MIME_TYPE });
  triggerBlobDownload(blob, fileName);
  return blob.size;
}

export function serializeFirestoreValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;

  if (
    typeof value === 'object' &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      const date = (value as Timestamp).toDate();
      return {
        [TIMESTAMP_MARKER]: date.toISOString(),
        seconds: (value as Timestamp).seconds,
        nanoseconds: (value as Timestamp).nanoseconds,
      };
    } catch {
      return null;
    }
  }

  if (value instanceof Date) {
    return {
      [TIMESTAMP_MARKER]: value.toISOString(),
      seconds: Math.floor(value.getTime() / 1000),
      nanoseconds: (value.getTime() % 1000) * 1_000_000,
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => serializeFirestoreValue(item));
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (v !== undefined) {
        out[k] = serializeFirestoreValue(v);
      }
    }
    return out;
  }

  return value;
}

export function reviveFirestoreValue(value: unknown, fieldName?: string): unknown {
  if (value === null || value === undefined) {
    if (fieldName && TIMESTAMP_FIELD_NAMES.has(fieldName)) {
      return Timestamp.now();
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => reviveFirestoreValue(item));
  }

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;

    if (typeof obj[TIMESTAMP_MARKER] === 'string') {
      const parsed = new Date(obj[TIMESTAMP_MARKER]);
      if (!Number.isNaN(parsed.getTime())) {
        return Timestamp.fromDate(parsed);
      }
    }

    if (
      typeof obj.seconds === 'number' &&
      typeof obj.nanoseconds === 'number' &&
      Object.keys(obj).every(
        (k) => k === 'seconds' || k === 'nanoseconds' || k === TIMESTAMP_MARKER
      )
    ) {
      return new Timestamp(obj.seconds, obj.nanoseconds);
    }

    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (v !== undefined) {
        out[k] = reviveFirestoreValue(v, k);
      }
    }
    return out;
  }

  if (typeof value === 'string' && fieldName && TIMESTAMP_FIELD_NAMES.has(fieldName)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return Timestamp.fromDate(parsed);
    }
  }

  return value;
}

function createEmptyDatasetMap(): Record<BackupCollectionKey, SerializedBackupRecord[]> {
  return {
    collaborators: [],
    user_private: [],
    admins: [],
    blocked_users: [],
    extensions: [],
    pages: [],
    sockpuppet_cases: [],
    account_verifications: [],
    lgpd_requests: [],
    lgpd_logs: [],
    admin_discussions: [],
    admin_notifications: [],
    wiki_media: [],
    page_revisions: [],
    page_comments: [],
    page_ratings: [],
    collaborator_edits: [],
    collaborator_watchlist: [],
    collaborator_notifications: [],
    admin_discussion_posts: [],
  };
}

function buildEmptyCounts(): Record<BackupCollectionKey, number> {
  return {
    collaborators: 0,
    user_private: 0,
    admins: 0,
    blocked_users: 0,
    extensions: 0,
    pages: 0,
    sockpuppet_cases: 0,
    account_verifications: 0,
    lgpd_requests: 0,
    lgpd_logs: 0,
    admin_discussions: 0,
    admin_notifications: 0,
    wiki_media: 0,
    page_revisions: 0,
    page_comments: 0,
    page_ratings: 0,
    collaborator_edits: 0,
    collaborator_watchlist: 0,
    collaborator_notifications: 0,
    admin_discussion_posts: 0,
  };
}

export async function readTopLevelCollectionRecords(
  collectionName: string
): Promise<SerializedBackupRecord[]> {
  try {
    const targetQuery =
      collectionName === 'live_presence' || collectionName === 'extensions'
        ? query(collection(db, collectionName), where('scope', '==', 'site'))
        : collection(db, collectionName);
    const snap = await getDocs(targetQuery);
    return snap.docs.map((docSnap) => ({
      id: docSnap.id,
      path: `${collectionName}/${docSnap.id}`,
      data: serializeFirestoreValue(docSnap.data()) as Record<string, unknown>,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

async function readTopLevelCollection(
  collectionName: string
): Promise<SerializedBackupRecord[]> {
  return readTopLevelCollectionRecords(collectionName);
}

async function readPageSubcollections(
  pageSlugs: string[]
): Promise<{
  revisions: SerializedBackupRecord[];
  comments: SerializedBackupRecord[];
  ratings: SerializedBackupRecord[];
}> {
  const revisions: SerializedBackupRecord[] = [];
  const comments: SerializedBackupRecord[] = [];
  const ratings: SerializedBackupRecord[] = [];

  const CONCURRENCY = 12;
  for (let i = 0; i < pageSlugs.length; i += CONCURRENCY) {
    const chunk = pageSlugs.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (slug) => {
        try {
          const [revSnap, commentSnap, ratingSnap] = await Promise.all([
            getDocs(collection(db, 'pages', slug, 'revisions')),
            getDocs(collection(db, 'pages', slug, 'comments')),
            getDocs(collection(db, 'pages', slug, 'ratings')),
          ]);

          revSnap.docs.forEach((d) => {
            revisions.push({
              id: d.id,
              path: `pages/${slug}/revisions/${d.id}`,
              parentIds: { slug },
              data: serializeFirestoreValue(d.data()) as Record<string, unknown>,
            });
          });

          commentSnap.docs.forEach((d) => {
            comments.push({
              id: d.id,
              path: `pages/${slug}/comments/${d.id}`,
              parentIds: { slug },
              data: serializeFirestoreValue(d.data()) as Record<string, unknown>,
            });
          });

          ratingSnap.docs.forEach((d) => {
            ratings.push({
              id: d.id,
              path: `pages/${slug}/ratings/${d.id}`,
              parentIds: { slug },
              data: serializeFirestoreValue(d.data()) as Record<string, unknown>,
            });
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.LIST, `pages/${slug}/subcollections`);
        }
      })
    );
  }

  return { revisions, comments, ratings };
}

async function readCollaboratorSubcollections(
  userIds: string[]
): Promise<{
  edits: SerializedBackupRecord[];
  watchlist: SerializedBackupRecord[];
  notifications: SerializedBackupRecord[];
}> {
  const edits: SerializedBackupRecord[] = [];
  const watchlist: SerializedBackupRecord[] = [];
  const notifications: SerializedBackupRecord[] = [];

  const CONCURRENCY = 12;
  for (let i = 0; i < userIds.length; i += CONCURRENCY) {
    const chunk = userIds.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (userId) => {
        try {
          const [editsSnap, watchSnap, notifSnap] = await Promise.all([
            getDocs(collection(db, 'collaborators', userId, 'edits')),
            getDocs(collection(db, 'collaborators', userId, 'watchlist')),
            getDocs(collection(db, 'collaborators', userId, 'notifications')),
          ]);

          editsSnap.docs.forEach((d) => {
            edits.push({
              id: d.id,
              path: `collaborators/${userId}/edits/${d.id}`,
              parentIds: { userId },
              data: serializeFirestoreValue(d.data()) as Record<string, unknown>,
            });
          });

          watchSnap.docs.forEach((d) => {
            watchlist.push({
              id: d.id,
              path: `collaborators/${userId}/watchlist/${d.id}`,
              parentIds: { userId },
              data: serializeFirestoreValue(d.data()) as Record<string, unknown>,
            });
          });

          notifSnap.docs.forEach((d) => {
            notifications.push({
              id: d.id,
              path: `collaborators/${userId}/notifications/${d.id}`,
              parentIds: { userId },
              data: serializeFirestoreValue(d.data()) as Record<string, unknown>,
            });
          });
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.LIST,
            `collaborators/${userId}/subcollections`
          );
        }
      })
    );
  }

  return { edits, watchlist, notifications };
}

async function readUserPrivateRecords(userIds: string[]): Promise<SerializedBackupRecord[]> {
  const results: SerializedBackupRecord[] = [];
  const uniqueIds = Array.from(
    new Set(
      userIds.filter(
        (uid) =>
          isValidFirestoreId(uid) &&
          uid !== 'lgpd-anonymized' &&
          uid !== 'builtin-editorial'
      )
    )
  );

  const CONCURRENCY = 15;
  for (let i = 0; i < uniqueIds.length; i += CONCURRENCY) {
    const chunk = uniqueIds.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (userId) => {
        try {
          const snap = await getDoc(doc(db, 'users', userId, 'private', 'info'));
          if (snap.exists()) {
            results.push({
              id: snap.id,
              path: `users/${userId}/private/${snap.id}`,
              parentIds: { userId },
              data: serializeFirestoreValue(snap.data()) as Record<string, unknown>,
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${userId}/private/info`);
        }
      })
    );
  }

  return results;
}

async function readAdminDiscussionPosts(
  threadIds: string[]
): Promise<SerializedBackupRecord[]> {
  const posts: SerializedBackupRecord[] = [];
  const CONCURRENCY = 12;
  for (let i = 0; i < threadIds.length; i += CONCURRENCY) {
    const chunk = threadIds.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (threadId) => {
        try {
          const snap = await getDocs(collection(db, 'admin_discussions', threadId, 'posts'));
          snap.docs.forEach((d) => {
            posts.push({
              id: d.id,
              path: `admin_discussions/${threadId}/posts/${d.id}`,
              parentIds: { threadId },
              data: serializeFirestoreValue(d.data()) as Record<string, unknown>,
            });
          });
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.LIST,
            `admin_discussions/${threadId}/posts`
          );
        }
      })
    );
  }
  return posts;
}

function collectKnownUids(datasets: Record<BackupCollectionKey, SerializedBackupRecord[]>): string[] {
  const uids = new Set<string>();

  const add = (val: unknown) => {
    if (typeof val === 'string' && val.trim()) {
      uids.add(val.trim());
    }
  };

  datasets.collaborators.forEach((r) => add(r.id));
  datasets.admins.forEach((r) => add(r.id));
  datasets.blocked_users.forEach((r) => add(r.id));
  datasets.account_verifications.forEach((r) => add(r.id));
  datasets.pages.forEach((r) => {
    add(r.data.authorId);
    add(r.data.lastEditorId);
  });
  datasets.sockpuppet_cases.forEach((r) => {
    add(r.data.masterUid);
    if (Array.isArray(r.data.suspectedUids)) {
      r.data.suspectedUids.forEach(add);
    }
  });
  datasets.lgpd_requests.forEach((r) => add(r.data.requesterUid));
  datasets.admin_discussions.forEach((r) => add(r.data.authorId));
  datasets.wiki_media.forEach((r) => add(r.data.uploadedBy));

  return Array.from(uids);
}

/**
 * Reads the complete Firestore database across all 17 collections and subcollections.
 */
export async function fetchFullDatabaseBackup(
  onProgress?: (message: string) => void
): Promise<{
  datasets: Record<BackupCollectionKey, SerializedBackupRecord[]>;
  counts: Record<BackupCollectionKey, number>;
  totalDocuments: number;
}> {
  const datasets = createEmptyDatasetMap();

  onProgress?.('Reading top-level wiki collections...');
  const [
    collaborators,
    admins,
    blockedUsers,
    extensions,
    pages,
    sockpuppetCases,
    accountVerifications,
    lgpdRequests,
    lgpdLogs,
    adminDiscussions,
    adminNotifications,
    wikiMedia,
  ] = await Promise.all([
    readTopLevelCollection('collaborators'),
    readTopLevelCollection('admins'),
    readTopLevelCollection('blocked_users'),
    readTopLevelCollection('extensions'),
    readTopLevelCollection('pages'),
    readTopLevelCollection('sockpuppet_cases'),
    readTopLevelCollection('account_verifications'),
    readTopLevelCollection('lgpd_requests'),
    readTopLevelCollection('lgpd_logs'),
    readTopLevelCollection('admin_discussions'),
    readTopLevelCollection('admin_notifications'),
    readTopLevelCollection('wiki_media'),
  ]);

  datasets.collaborators = collaborators;
  datasets.admins = admins;
  datasets.blocked_users = blockedUsers;
  datasets.extensions = extensions;
  datasets.pages = pages;
  datasets.sockpuppet_cases = sockpuppetCases;
  datasets.account_verifications = accountVerifications;
  datasets.lgpd_requests = lgpdRequests;
  datasets.lgpd_logs = lgpdLogs;
  datasets.admin_discussions = adminDiscussions;
  datasets.admin_notifications = adminNotifications;
  datasets.wiki_media = wikiMedia;

  const pageSlugs = pages.map((p) => p.id);
  const collaboratorUids = collaborators.map((c) => c.id);
  const threadIds = adminDiscussions.map((t) => t.id);
  const knownUids = collectKnownUids(datasets);

  onProgress?.(
    `Reading subcollections (${pageSlugs.length} pages, ${collaboratorUids.length} collaborators)...`
  );

  const [pageSubs, collabSubs, userPrivate, discussionPosts] = await Promise.all([
    readPageSubcollections(pageSlugs),
    readCollaboratorSubcollections(collaboratorUids),
    readUserPrivateRecords(knownUids),
    readAdminDiscussionPosts(threadIds),
  ]);

  datasets.page_revisions = pageSubs.revisions;
  datasets.page_comments = pageSubs.comments;
  datasets.page_ratings = pageSubs.ratings;
  datasets.collaborator_edits = collabSubs.edits;
  datasets.collaborator_watchlist = collabSubs.watchlist;
  datasets.collaborator_notifications = collabSubs.notifications;
  datasets.user_private = userPrivate;
  datasets.admin_discussion_posts = discussionPosts;

  const counts = buildEmptyCounts();
  let totalDocuments = 0;
  for (const meta of BACKUP_COLLECTIONS) {
    const count = datasets[meta.key].length;
    counts[meta.key] = count;
    totalDocuments += count;
  }

  return { datasets, counts, totalDocuments };
}

function buildCollectionFilePayload(
  key: BackupCollectionKey,
  records: SerializedBackupRecord[],
  exportedAt: string
): CollectionBackupFilePayload {
  const meta = COLLECTION_META_BY_KEY.get(key)!;
  return {
    format: 'wazzimagiygg-firestore-collection-v1',
    collection: key,
    firestorePathPattern: meta.firestorePathPattern,
    exportedAt,
    count: records.length,
    records,
  };
}

/**
 * Exports all 17 Firestore collections as separate `.json` files inside a single `.zip` archive.
 */
export async function exportAllCollectionsZip(
  actor: User,
  siteTitle?: string,
  onProgress?: (message: string) => void
): Promise<DatabaseBackupExportResult> {
  const { datasets, counts, totalDocuments } = await fetchFullDatabaseBackup(onProgress);
  const exportedAt = new Date().toISOString();
  const dateStamp = exportedAt.slice(0, 10);
  const baseName = sanitizeBaseFileName(siteTitle);
  const fileName = `${baseName}-firestore-json-backup-${dateStamp}.zip`;

  onProgress?.('Compressing JSON backup files into ZIP archive...');
  const zip = new JSZip();

  for (const meta of BACKUP_COLLECTIONS) {
    const payload = buildCollectionFilePayload(meta.key, datasets[meta.key], exportedAt);
    zip.file(meta.fileName, `${JSON.stringify(payload, null, 2)}\n`);
  }

  const manifest = {
    format: 'wazzimagiygg-firestore-backup-manifest-v1',
    siteTitle: siteTitle || 'WazzimaGiygg Maker',
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
    exportedAt,
    exportedBy: {
      uid: actor.uid,
      email: actor.email ?? null,
      displayName: actor.displayName || actor.email?.split('@')[0] || 'Bureaucrat',
    },
    totalDocuments,
    collections: BACKUP_COLLECTIONS.map((meta) => ({
      key: meta.key,
      file: meta.fileName,
      firestorePathPattern: meta.firestorePathPattern,
      count: counts[meta.key],
    })),
  };

  zip.file('manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  triggerBlobDownload(blob, fileName);

  return {
    fileName,
    fileCount: BACKUP_COLLECTIONS.length + 1,
    totalDocuments,
    byteSize: blob.size,
    counts,
  };
}

/**
 * Exports the entire Firestore database into a single unified `.json` file.
 */
export async function exportUnifiedDatabaseJson(
  actor: User,
  siteTitle?: string,
  onProgress?: (message: string) => void
): Promise<DatabaseBackupExportResult> {
  const { datasets, counts, totalDocuments } = await fetchFullDatabaseBackup(onProgress);
  const exportedAt = new Date().toISOString();
  const dateStamp = exportedAt.slice(0, 10);
  const baseName = sanitizeBaseFileName(siteTitle);
  const fileName = `${baseName}-firestore-backup-${dateStamp}.json`;

  const payload: UnifiedDatabaseBackupPayload = {
    format: 'wazzimagiygg-firestore-backup-v1',
    siteTitle: siteTitle || 'WazzimaGiygg Maker',
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
    exportedAt,
    exportedBy: {
      uid: actor.uid,
      email: actor.email ?? null,
      displayName: actor.displayName || actor.email?.split('@')[0] || 'Bureaucrat',
    },
    totalDocuments,
    collections: datasets,
  };

  const jsonText = `${JSON.stringify(payload, null, 2)}\n`;
  const blob = new Blob([jsonText], { type: JSON_TEXT_MIME_TYPE });
  triggerBlobDownload(blob, fileName);

  return {
    fileName,
    fileCount: 1,
    totalDocuments,
    byteSize: blob.size,
    counts,
  };
}

/**
 * Exports a single collection or subcollection to its own `.json` file.
 */
export async function exportSingleCollectionJson(
  key: BackupCollectionKey,
  onProgress?: (message: string) => void
): Promise<{ fileName: string; count: number; byteSize: number }> {
  const meta = COLLECTION_META_BY_KEY.get(key);
  if (!meta) {
    throw new Error(`Unknown backup collection key: ${key}`);
  }

  onProgress?.(`Exporting ${meta.label}...`);
  let records: SerializedBackupRecord[] = [];

  if (
    key === 'collaborators' ||
    key === 'admins' ||
    key === 'blocked_users' ||
    key === 'extensions' ||
    key === 'pages' ||
    key === 'sockpuppet_cases' ||
    key === 'account_verifications' ||
    key === 'lgpd_requests' ||
    key === 'lgpd_logs' ||
    key === 'admin_discussions' ||
    key === 'admin_notifications' ||
    key === 'wiki_media'
  ) {
    records = await readTopLevelCollection(key);
  } else if (key === 'page_revisions' || key === 'page_comments' || key === 'page_ratings') {
    const pages = await readTopLevelCollection('pages');
    const subs = await readPageSubcollections(pages.map((p) => p.id));
    records =
      key === 'page_revisions'
        ? subs.revisions
        : key === 'page_comments'
        ? subs.comments
        : subs.ratings;
  } else if (
    key === 'collaborator_edits' ||
    key === 'collaborator_watchlist' ||
    key === 'collaborator_notifications'
  ) {
    const collaborators = await readTopLevelCollection('collaborators');
    const subs = await readCollaboratorSubcollections(collaborators.map((c) => c.id));
    records =
      key === 'collaborator_edits'
        ? subs.edits
        : key === 'collaborator_watchlist'
        ? subs.watchlist
        : subs.notifications;
  } else if (key === 'admin_discussion_posts') {
    const threads = await readTopLevelCollection('admin_discussions');
    records = await readAdminDiscussionPosts(threads.map((t) => t.id));
  } else if (key === 'user_private') {
    const [collaborators, admins, blocked, pages, cases, verifications, requests] = await Promise.all([
      readTopLevelCollection('collaborators'),
      readTopLevelCollection('admins'),
      readTopLevelCollection('blocked_users'),
      readTopLevelCollection('pages'),
      readTopLevelCollection('sockpuppet_cases'),
      readTopLevelCollection('account_verifications'),
      readTopLevelCollection('lgpd_requests'),
    ]);
    const temp = createEmptyDatasetMap();
    temp.collaborators = collaborators;
    temp.admins = admins;
    temp.blocked_users = blocked;
    temp.pages = pages;
    temp.sockpuppet_cases = cases;
    temp.account_verifications = verifications;
    temp.lgpd_requests = requests;
    records = await readUserPrivateRecords(collectKnownUids(temp));
  }

  const exportedAt = new Date().toISOString();
  const payload = buildCollectionFilePayload(key, records, exportedAt);
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
    type: JSON_TEXT_MIME_TYPE,
  });
  triggerBlobDownload(blob, meta.fileName);

  return {
    fileName: meta.fileName,
    count: records.length,
    byteSize: blob.size,
  };
}

function inferCollectionKeyFromFileName(fileName: string): BackupCollectionKey | null {
  const base = fileName.split('/').pop()?.trim().toLowerCase() ?? '';
  if (!base) return null;
  if (COLLECTION_KEY_BY_FILENAME.has(base)) {
    return COLLECTION_KEY_BY_FILENAME.get(base)!;
  }
  const stem = base.replace(/\.(json|txt)$/i, '');
  if (COLLECTION_META_BY_KEY.has(stem as BackupCollectionKey)) {
    return stem as BackupCollectionKey;
  }
  return null;
}

function resolveRecordPathAndId(
  key: BackupCollectionKey,
  raw: unknown
): { record: SerializedBackupRecord | null; error?: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { record: null, error: 'Record entry is not a JSON object.' };
  }

  const item = raw as Record<string, unknown>;
  const data =
    item.data && typeof item.data === 'object' && !Array.isArray(item.data)
      ? (item.data as Record<string, unknown>)
      : null;

  if (!data) {
    return { record: null, error: 'Missing "data" object inside backup record.' };
  }

  const pathStr = typeof item.path === 'string' ? item.path.trim() : '';
  const pathSegments = pathStr ? pathStr.split('/').filter(Boolean) : [];
  const parentIds =
    item.parentIds && typeof item.parentIds === 'object' && !Array.isArray(item.parentIds)
      ? (item.parentIds as Record<string, string>)
      : {};

  let id = typeof item.id === 'string' ? item.id.trim() : '';
  if (!id && pathSegments.length > 0) {
    id = pathSegments[pathSegments.length - 1];
  }

  let resolvedPath = '';
  let normalizedParentIds: Record<string, string> | undefined;

  if (
    key === 'collaborators' ||
    key === 'admins' ||
    key === 'blocked_users' ||
    key === 'extensions' ||
    key === 'pages' ||
    key === 'sockpuppet_cases' ||
    key === 'account_verifications' ||
    key === 'lgpd_requests' ||
    key === 'lgpd_logs' ||
    key === 'admin_discussions' ||
    key === 'admin_notifications' ||
    key === 'wiki_media'
  ) {
    if (!id) {
      const fallback =
        key === 'pages'
          ? data.slug
          : key === 'collaborators' ||
            key === 'admins' ||
            key === 'blocked_users' ||
            key === 'account_verifications'
          ? data.uid
          : data.id;
      if (typeof fallback === 'string') id = fallback.trim();
    }
    if (!isValidFirestoreId(id)) {
      return { record: null, error: `Invalid document ID "${id || '(empty)'}" for ${key}.` };
    }
    resolvedPath = `${key}/${id}`;
  } else if (key === 'user_private') {
    const userId =
      parentIds.userId ||
      (pathSegments.length === 4 ? pathSegments[1] : '') ||
      (typeof data.uid === 'string' ? data.uid.trim() : '');
    const docId = id || 'info';
    if (!isValidFirestoreId(userId) || docId !== 'info') {
      return {
        record: null,
        error: `Invalid user_private path (userId="${userId}", docId="${docId}").`,
      };
    }
    id = docId;
    normalizedParentIds = { userId };
    resolvedPath = `users/${userId}/private/${docId}`;
  } else if (key === 'page_revisions' || key === 'page_comments' || key === 'page_ratings') {
    const subCol =
      key === 'page_revisions'
        ? 'revisions'
        : key === 'page_comments'
        ? 'comments'
        : 'ratings';
    const slug =
      parentIds.slug ||
      (pathSegments.length === 4 ? pathSegments[1] : '') ||
      (typeof data.pageSlug === 'string' ? data.pageSlug.trim() : '');
    if (!id && key === 'page_revisions' && typeof data.version === 'number') {
      id = `v_${data.version}`;
    } else if (!id && key === 'page_ratings' && typeof data.userId === 'string') {
      id = data.userId.trim();
    }
    if (!isValidFirestoreId(slug) || !isValidFirestoreId(id)) {
      return {
        record: null,
        error: `Invalid ${key} identifiers (slug="${slug}", id="${id}").`,
      };
    }
    normalizedParentIds = { slug };
    resolvedPath = `pages/${slug}/${subCol}/${id}`;
  } else if (
    key === 'collaborator_edits' ||
    key === 'collaborator_watchlist' ||
    key === 'collaborator_notifications'
  ) {
    const subCol =
      key === 'collaborator_edits'
        ? 'edits'
        : key === 'collaborator_watchlist'
        ? 'watchlist'
        : 'notifications';
    const userId =
      parentIds.userId ||
      (pathSegments.length === 4 ? pathSegments[1] : '') ||
      (typeof data.editorId === 'string'
        ? data.editorId.trim()
        : typeof data.recipientUid === 'string'
        ? data.recipientUid.trim()
        : typeof data.userId === 'string'
        ? data.userId.trim()
        : '');
    if (!id && key === 'collaborator_watchlist' && typeof data.pageSlug === 'string') {
      id = data.pageSlug.trim();
    }
    if (!isValidFirestoreId(userId) || !isValidFirestoreId(id)) {
      return {
        record: null,
        error: `Invalid ${key} identifiers (userId="${userId}", id="${id}").`,
      };
    }
    normalizedParentIds = { userId };
    resolvedPath = `collaborators/${userId}/${subCol}/${id}`;
  } else if (key === 'admin_discussion_posts') {
    const threadId =
      parentIds.threadId ||
      (pathSegments.length === 4 ? pathSegments[1] : '') ||
      (typeof data.threadId === 'string' ? data.threadId.trim() : '');
    if (!isValidFirestoreId(threadId) || !isValidFirestoreId(id)) {
      return {
        record: null,
        error: `Invalid admin_discussion_posts identifiers (threadId="${threadId}", id="${id}").`,
      };
    }
    normalizedParentIds = { threadId };
    resolvedPath = `admin_discussions/${threadId}/posts/${id}`;
  }

  return {
    record: {
      id,
      path: resolvedPath,
      ...(normalizedParentIds ? { parentIds: normalizedParentIds } : {}),
      data,
    },
  };
}

/**
 * Parses uploaded `.json` files (single unified backup or multiple per-collection JSON files)
 * and/or `.zip` backup archives into a validated preview bundle ready for restoration.
 */
export async function parseBackupUploadFiles(files: File[]): Promise<ParsedBackupBundle> {
  if (!files || files.length === 0) {
    throw new Error('Select at least one .json or .zip backup file.');
  }

  const jsonEntries: Array<{ name: string; text: string }> = [];
  const loadedFileNames: string[] = [];
  const globalWarnings: string[] = [];

  for (const file of files) {
    loadedFileNames.push(file.name);
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.zip')) {
      try {
        const MAX_ZIP_ENTRIES = 2000;
        const MAX_ZIP_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
        const zip = await JSZip.loadAsync(file);
        const allNames = Object.keys(zip.files);
        if (allNames.length > MAX_ZIP_ENTRIES) {
          globalWarnings.push(
            `ZIP archive "${file.name}" rejected: exceeds maximum entry count (${MAX_ZIP_ENTRIES}).`
          );
          continue;
        }
        const entryNames = allNames.filter((name) => {
          if (zip.files[name].dir) return false;
          if (
            name.includes('\0') ||
            name.includes('\\') ||
            name.startsWith('/') ||
            name.split('/').includes('..')
          ) {
            globalWarnings.push(`Skipped unsafe ZIP path "${name}" in "${file.name}".`);
            return false;
          }
          return name.toLowerCase().endsWith('.json') || name.toLowerCase().endsWith('.txt');
        });
        if (entryNames.length === 0) {
          globalWarnings.push(`ZIP archive "${file.name}" does not contain any .json or .txt files.`);
          continue;
        }
        let totalUncompressed = 0;
        for (const entryName of entryNames) {
          const text = await zip.files[entryName].async('string');
          totalUncompressed += text.length;
          if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
            globalWarnings.push(
              `ZIP archive "${file.name}" stopped: exceeded maximum extracted size (64 MB).`
            );
            break;
          }
          jsonEntries.push({ name: `${file.name}:${entryName}`, text });
        }
      } catch (err) {
        globalWarnings.push(
          `Could not open ZIP archive "${file.name}": ${
            err instanceof Error ? err.message : 'Invalid ZIP file'
          }.`
        );
      }
    } else if (lower.endsWith('.json') || lower.endsWith('.txt')) {
      const text = await file.text();
      jsonEntries.push({ name: file.name, text });
    } else {
      globalWarnings.push(`Skipped unsupported file "${file.name}" (expected .json, .txt, or .zip).`);
    }
  }

  if (jsonEntries.length === 0) {
    throw new Error(
      globalWarnings[0] || 'No readable JSON backup data found in the selected files.'
    );
  }

  const collectedByKey = new Map<
    BackupCollectionKey,
    {
      recordsByPath: Map<string, SerializedBackupRecord>;
      invalidCount: number;
      warnings: string[];
      sourceFiles: Set<string>;
    }
  >();

  let exportedAt: string | null = null;
  let sourceProjectId: string | null = null;
  let sourceDatabaseId: string | null = null;

  const ensureBucket = (key: BackupCollectionKey) => {
    let bucket = collectedByKey.get(key);
    if (!bucket) {
      bucket = {
        recordsByPath: new Map(),
        invalidCount: 0,
        warnings: [],
        sourceFiles: new Set(),
      };
      collectedByKey.set(key, bucket);
    }
    return bucket;
  };

  const ingestCollectionArray = (
    key: BackupCollectionKey,
    rawRecords: unknown[],
    sourceName: string
  ) => {
    const bucket = ensureBucket(key);
    bucket.sourceFiles.add(sourceName);

    for (const rawItem of rawRecords) {
      const { record, error } = resolveRecordPathAndId(key, rawItem);
      if (record) {
        bucket.recordsByPath.set(record.path, record);
      } else {
        bucket.invalidCount += 1;
        if (error && bucket.warnings.length < 5) {
          bucket.warnings.push(error);
        }
      }
    }
  };

  for (const entry of jsonEntries) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(entry.text);
    } catch {
      globalWarnings.push(`Invalid JSON syntax in "${entry.name}".`);
      continue;
    }

    if (!parsed || typeof parsed !== 'object') {
      globalWarnings.push(`"${entry.name}" does not contain a JSON object or record array.`);
      continue;
    }

    // Case 1: Array of records inferred from filename (e.g. pages.json)
    if (Array.isArray(parsed)) {
      const inferredKey = inferCollectionKeyFromFileName(entry.name.split(':').pop() || entry.name);
      if (!inferredKey) {
        globalWarnings.push(
          `Could not identify target collection for JSON array file "${entry.name}".`
        );
        continue;
      }
      ingestCollectionArray(inferredKey, parsed, entry.name);
      continue;
    }

    const obj = parsed as Record<string, unknown>;

    // Case 2: Manifest file inside ZIP archive
    if (
      obj.format === 'wazzimagiygg-firestore-backup-manifest-v1' ||
      obj.format === 'wazzimagiygg-pages-json-backup-v1' ||
      entry.name.toLowerCase().endsWith('manifest.json') ||
      entry.name.toLowerCase().endsWith('archive-manifest.json')
    ) {
      if (typeof obj.exportedAt === 'string' && !exportedAt) exportedAt = obj.exportedAt;
      if (typeof obj.projectId === 'string' && !sourceProjectId) sourceProjectId = obj.projectId;
      if (typeof obj.databaseId === 'string' && !sourceDatabaseId) {
        sourceDatabaseId = obj.databaseId;
      }
      continue;
    }

    // Case 3: Unified full-database JSON backup
    if (
      obj.format === 'wazzimagiygg-firestore-backup-v1' ||
      (obj.collections && typeof obj.collections === 'object' && !Array.isArray(obj.collections))
    ) {
      if (typeof obj.exportedAt === 'string' && !exportedAt) exportedAt = obj.exportedAt;
      if (typeof obj.projectId === 'string' && !sourceProjectId) sourceProjectId = obj.projectId;
      if (typeof obj.databaseId === 'string' && !sourceDatabaseId) {
        sourceDatabaseId = obj.databaseId;
      }

      const collectionsObj = obj.collections as Record<string, unknown>;
      for (const [colKey, value] of Object.entries(collectionsObj)) {
        if (!COLLECTION_META_BY_KEY.has(colKey as BackupCollectionKey)) {
          globalWarnings.push(`Ignored unrecognized collection "${colKey}" in "${entry.name}".`);
          continue;
        }
        if (Array.isArray(value)) {
          ingestCollectionArray(colKey as BackupCollectionKey, value, entry.name);
        }
      }
      continue;
    }

    // Case 4: Per-collection JSON file (CollectionBackupFilePayload)
    const rawKey =
      (typeof obj.collection === 'string' ? obj.collection.trim() : '') ||
      inferCollectionKeyFromFileName(entry.name.split(':').pop() || entry.name) ||
      '';

    if (
      COLLECTION_META_BY_KEY.has(rawKey as BackupCollectionKey) &&
      Array.isArray(obj.records)
    ) {
      if (typeof obj.exportedAt === 'string' && !exportedAt) exportedAt = obj.exportedAt;
      ingestCollectionArray(rawKey as BackupCollectionKey, obj.records, entry.name);
      continue;
    }

    // Case 5: Individual wiki page JSON file (wrapped wazzimagiygg-wiki-page-v1 or plain WikiPage object)
    if (
      obj.format === 'wazzimagiygg-wiki-page-v1' ||
      (obj.data &&
        typeof obj.data === 'object' &&
        !Array.isArray(obj.data) &&
        typeof (obj.data as Record<string, unknown>).title === 'string' &&
        typeof (obj.data as Record<string, unknown>).content === 'string')
    ) {
      if (typeof obj.exportedAt === 'string' && !exportedAt) exportedAt = obj.exportedAt;
      ingestCollectionArray('pages', [obj], entry.name);
      continue;
    }

    if (
      typeof obj.title === 'string' &&
      typeof obj.content === 'string' &&
      (typeof obj.slug === 'string' || typeof obj.id === 'string')
    ) {
      const slug =
        (typeof obj.slug === 'string' && obj.slug.trim()) ||
        (typeof obj.id === 'string' && obj.id.trim()) ||
        '';
      ingestCollectionArray(
        'pages',
        [{ id: slug, path: `pages/${slug}`, data: { ...obj, slug } }],
        entry.name
      );
      continue;
    }

    globalWarnings.push(`Unrecognized backup JSON structure in "${entry.name}".`);
  }

  const datasets: Partial<Record<BackupCollectionKey, ParsedCollectionPreview>> = {};
  const orderedKeys: BackupCollectionKey[] = [];
  let totalValidRecords = 0;
  let totalInvalidRecords = 0;

  for (const meta of BACKUP_COLLECTIONS) {
    const bucket = collectedByKey.get(meta.key);
    if (!bucket) continue;
    const records = Array.from(bucket.recordsByPath.values());
    orderedKeys.push(meta.key);
    totalValidRecords += records.length;
    totalInvalidRecords += bucket.invalidCount;
    datasets[meta.key] = {
      key: meta.key,
      meta,
      records,
      invalidCount: bucket.invalidCount,
      warnings: bucket.warnings,
      sourceFiles: Array.from(bucket.sourceFiles),
    };
  }

  if (orderedKeys.length === 0) {
    throw new Error(
      globalWarnings[0] ||
        'No valid Firestore collection backup files were recognized in the upload.'
    );
  }

  return {
    loadedFileNames,
    exportedAt,
    sourceProjectId,
    sourceDatabaseId,
    datasets,
    orderedKeys,
    totalValidRecords,
    totalInvalidRecords,
    warnings: globalWarnings,
  };
}

function getDocRefForBackupRecord(
  key: BackupCollectionKey,
  record: SerializedBackupRecord
): DocumentReference {
  if (
    key === 'collaborators' ||
    key === 'admins' ||
    key === 'blocked_users' ||
    key === 'extensions' ||
    key === 'pages' ||
    key === 'sockpuppet_cases' ||
    key === 'account_verifications' ||
    key === 'lgpd_requests' ||
    key === 'lgpd_logs' ||
    key === 'admin_discussions' ||
    key === 'admin_notifications' ||
    key === 'wiki_media'
  ) {
    return doc(db, key, record.id);
  }

  if (key === 'user_private') {
    const userId = record.parentIds?.userId || record.path.split('/')[1];
    return doc(db, 'users', userId, 'private', record.id);
  }

  if (key === 'page_revisions' || key === 'page_comments' || key === 'page_ratings') {
    const slug = record.parentIds?.slug || record.path.split('/')[1];
    const subCol =
      key === 'page_revisions'
        ? 'revisions'
        : key === 'page_comments'
        ? 'comments'
        : 'ratings';
    return doc(db, 'pages', slug, subCol, record.id);
  }

  if (
    key === 'collaborator_edits' ||
    key === 'collaborator_watchlist' ||
    key === 'collaborator_notifications'
  ) {
    const userId = record.parentIds?.userId || record.path.split('/')[1];
    const subCol =
      key === 'collaborator_edits'
        ? 'edits'
        : key === 'collaborator_watchlist'
        ? 'watchlist'
        : 'notifications';
    return doc(db, 'collaborators', userId, subCol, record.id);
  }

  const threadId = record.parentIds?.threadId || record.path.split('/')[1];
  return doc(db, 'admin_discussions', threadId, 'posts', record.id);
}

function formatRestoreErrorMessage(error: unknown, path: string): string {
  try {
    handleFirestoreError(error, OperationType.WRITE, path);
  } catch (wrapped) {
    if (wrapped instanceof Error) {
      try {
        const parsed = JSON.parse(wrapped.message) as { error?: string };
        return parsed.error || wrapped.message;
      } catch {
        return wrapped.message;
      }
    }
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * Restores selected backup collections back into Firestore in strict parent-before-subcollection order.
 * Requires Bureaucrat permissions enforced by `firestore.rules`.
 */
export async function restoreDatabaseBackupBundle(input: {
  bundle: ParsedBackupBundle;
  selectedCollections: BackupCollectionKey[];
  mode: BackupRestoreMode;
  actor: User;
  onProgress?: (progress: RestoreProgressState) => void;
}): Promise<BackupRestoreReport> {
  const { bundle, selectedCollections, mode, actor, onProgress } = input;
  const startedAt = new Date().toISOString();

  const selectedSet = new Set(selectedCollections);
  const orderedToRestore = BACKUP_COLLECTIONS.filter(
    (meta) => selectedSet.has(meta.key) && Boolean(bundle.datasets[meta.key])
  );

  const totalRecords = orderedToRestore.reduce(
    (sum, meta) => sum + (bundle.datasets[meta.key]?.records.length ?? 0),
    0
  );

  // Identify the primary bootstrapped bureaucrat UID if present in uploaded/live data
  // so governance restores never touch the protected owner document.
  const protectedOwnerUids = new Set<string>();
  if (actor.email === ADMIN_EMAIL) {
    protectedOwnerUids.add(actor.uid);
  }
  bundle.datasets.user_private?.records.forEach((r) => {
    if (r.data.email === ADMIN_EMAIL && typeof r.parentIds?.userId === 'string') {
      protectedOwnerUids.add(r.parentIds.userId);
    }
  });

  let processedRecords = 0;
  let totalCreated = 0;
  let totalUpdated = 0;
  let totalSkipped = 0;
  let totalErrors = 0;

  const collectionSummaries: CollectionRestoreSummary[] = [];

  for (const meta of orderedToRestore) {
    const preview = bundle.datasets[meta.key];
    if (!preview) continue;

    const summary: CollectionRestoreSummary = {
      key: meta.key,
      label: meta.label,
      totalAttempted: preview.records.length,
      created: 0,
      updated: 0,
      skipped: 0,
      errors: 0,
      messages: [],
    };

    const records = preview.records;
    const CHUNK_SIZE = 25;

    for (let i = 0; i < records.length; i += CHUNK_SIZE) {
      const chunk = records.slice(i, i + CHUNK_SIZE);

      onProgress?.({
        currentCollection: meta.key,
        currentLabel: meta.label,
        processedRecords,
        totalRecords,
      });

      const prepared = await Promise.all(
        chunk.map(async (record) => {
          // Protect current actor and primary bootstrapped owner on governance role/block tables
          if (
            (meta.key === 'admins' || meta.key === 'blocked_users') &&
            (record.id === actor.uid || protectedOwnerUids.has(record.id))
          ) {
            return {
              kind: 'skip' as const,
              reason: `${record.path}: skipped protected governance account.`,
            };
          }

          const ref = getDocRefForBackupRecord(meta.key, record);
          let existsInDb = false;

          try {
            const snap = await getDoc(ref);
            existsInDb = snap.exists();
          } catch (err) {
            return {
              kind: 'error' as const,
              reason: `${record.path}: ${formatRestoreErrorMessage(err, record.path)}`,
            };
          }

          if (existsInDb && meta.appendOnly) {
            return {
              kind: 'skip' as const,
              reason: `${record.path}: skipped existing immutable audit record.`,
            };
          }

          if (existsInDb && mode === 'merge-skip') {
            return { kind: 'skip' as const, reason: null };
          }

          const revivedData = reviveFirestoreValue(record.data) as Record<string, unknown>;
          return {
            kind: 'write' as const,
            ref,
            path: record.path,
            data: revivedData,
            existsInDb,
          };
        })
      );

      const writes = prepared.filter(
        (item): item is Extract<(typeof prepared)[number], { kind: 'write' }> =>
          item.kind === 'write'
      );

      for (const item of prepared) {
        if (item.kind === 'skip') {
          summary.skipped += 1;
          if (item.reason && summary.messages.length < 15) {
            summary.messages.push(item.reason);
          }
        } else if (item.kind === 'error') {
          summary.errors += 1;
          if (summary.messages.length < 15) {
            summary.messages.push(item.reason);
          }
        }
      }

      if (writes.length > 0) {
        const batch = writeBatch(db);
        for (const w of writes) {
          batch.set(w.ref, w.data);
        }

        try {
          await batch.commit();
          for (const w of writes) {
            if (w.existsInDb) {
              summary.updated += 1;
            } else {
              summary.created += 1;
            }
          }
        } catch {
          // Fall back to individual document writes so valid documents commit and
          // exact failing paths/errors are surfaced cleanly.
          for (const w of writes) {
            try {
              await setDoc(w.ref, w.data);
              if (w.existsInDb) {
                summary.updated += 1;
              } else {
                summary.created += 1;
              }
            } catch (docError) {
              summary.errors += 1;
              if (summary.messages.length < 15) {
                summary.messages.push(
                  `${w.path}: ${formatRestoreErrorMessage(docError, w.path)}`
                );
              }
            }
          }
        }
      }

      processedRecords += chunk.length;
    }

    totalCreated += summary.created;
    totalUpdated += summary.updated;
    totalSkipped += summary.skipped;
    totalErrors += summary.errors;
    collectionSummaries.push(summary);
  }

  onProgress?.({
    currentCollection: orderedToRestore[orderedToRestore.length - 1]?.key ?? 'pages',
    currentLabel: 'Completed',
    processedRecords: totalRecords,
    totalRecords,
  });

  return {
    mode,
    startedAt,
    finishedAt: new Date().toISOString(),
    totalCreated,
    totalUpdated,
    totalSkipped,
    totalErrors,
    collections: collectionSummaries,
  };
}
