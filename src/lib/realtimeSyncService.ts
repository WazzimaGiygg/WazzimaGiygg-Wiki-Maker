import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { toWikiSlug } from './markdownUtils';

export type LivePresenceActivity = 'viewing' | 'editing' | 'creating';

export interface LivePresenceEntry {
  uid: string;
  displayName: string;
  activity: LivePresenceActivity;
  pageSlug: string;
  pageTitle: string;
  sessionId: string;
  updatedAtMs: number;
}

const LIVE_PRESENCE_COLLECTION = 'live_presence';
export const LIVE_PRESENCE_TTL_MS = 90_000;
const BROADCAST_CHANNEL_NAME = 'wazzimagiygg-live-sync';

export function createClientSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  }
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeDisplayName(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim().slice(0, 80);
  return trimmed || 'Collaborator';
}

function normalizePageSlug(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  return toWikiSlug(trimmed).slice(0, 128);
}

function normalizePageTitle(raw: string | null | undefined): string {
  return (raw ?? '').trim().slice(0, 160);
}

function parseTimestampMs(raw: unknown): number {
  if (raw && typeof (raw as Timestamp).toMillis === 'function') {
    return (raw as Timestamp).toMillis();
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  return Date.now();
}

function postLocalPresenceBroadcast(entry: LivePresenceEntry | { type: 'remove'; uid: string; sessionId: string }): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.postMessage(entry);
    channel.close();
  } catch {
    // BroadcastChannel unavailable in restricted contexts
  }
}

export async function upsertOwnLivePresence(params: {
  uid: string;
  displayName: string;
  activity: LivePresenceActivity;
  pageSlug: string;
  pageTitle: string;
  sessionId: string;
}): Promise<void> {
  const safeUid = params.uid.trim();
  if (!safeUid) return;

  const cleanName = normalizeDisplayName(params.displayName);
  const cleanSlug = normalizePageSlug(params.pageSlug);
  const cleanTitle = normalizePageTitle(params.pageTitle);
  const cleanSession = params.sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'session';

  postLocalPresenceBroadcast({
    uid: safeUid,
    displayName: cleanName,
    activity: params.activity,
    pageSlug: cleanSlug,
    pageTitle: cleanTitle,
    sessionId: cleanSession,
    updatedAtMs: Date.now(),
  });

  try {
    await setDoc(doc(db, LIVE_PRESENCE_COLLECTION, safeUid), {
      uid: safeUid,
      displayName: cleanName,
      activity: params.activity,
      pageSlug: cleanSlug,
      pageTitle: cleanTitle,
      scope: 'site',
      sessionId: cleanSession,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Gracefully skip if unverified/blocked or signing out
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
      return;
    }
    handleFirestoreError(err, OperationType.WRITE, `${LIVE_PRESENCE_COLLECTION}/${safeUid}`);
  }
}

export async function clearOwnLivePresence(uid: string, sessionId: string): Promise<void> {
  const safeUid = uid.trim();
  if (!safeUid) return;

  postLocalPresenceBroadcast({ type: 'remove', uid: safeUid, sessionId });

  try {
    await deleteDoc(doc(db, LIVE_PRESENCE_COLLECTION, safeUid));
  } catch {
    // Best-effort cleanup on sign-out / unload
  }
}

export function subscribeLivePresence(
  onUpdate: (entries: LivePresenceEntry[]) => void
): Unsubscribe {
  let firestoreEntries: LivePresenceEntry[] = [];
  const localBroadcastMap = new Map<string, LivePresenceEntry>();

  const emitMerged = () => {
    const now = Date.now();
    const byKey = new Map<string, LivePresenceEntry>();

    for (const item of firestoreEntries) {
      if (now - item.updatedAtMs <= LIVE_PRESENCE_TTL_MS) {
        byKey.set(`${item.uid}:${item.sessionId}`, item);
      }
    }

    for (const [key, item] of localBroadcastMap.entries()) {
      if (now - item.updatedAtMs > LIVE_PRESENCE_TTL_MS) {
        localBroadcastMap.delete(key);
        continue;
      }
      const prev = byKey.get(key);
      if (!prev || item.updatedAtMs >= prev.updatedAtMs) {
        byKey.set(key, item);
      }
    }

    const sorted = Array.from(byKey.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    onUpdate(sorted);
  };

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent) => {
        const raw = event.data as Record<string, unknown> | null;
        if (!raw || typeof raw !== 'object') return;
        const uid = typeof raw.uid === 'string' ? raw.uid.trim().slice(0, 128) : '';
        const sessionId =
          typeof raw.sessionId === 'string'
            ? raw.sessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
            : '';
        if (!uid || !sessionId) return;
        if (raw.type === 'remove') {
          localBroadcastMap.delete(`${uid}:${sessionId}`);
          emitMerged();
          return;
        }
        const activityRaw = raw.activity;
        const activity: LivePresenceActivity =
          activityRaw === 'editing' || activityRaw === 'creating' ? activityRaw : 'viewing';
        const rawTime =
          typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs)
            ? Math.min(raw.updatedAtMs, Date.now() + 5_000)
            : Date.now();
        const entry: LivePresenceEntry = {
          uid,
          displayName: normalizeDisplayName(typeof raw.displayName === 'string' ? raw.displayName : 'Collaborator'),
          activity,
          pageSlug: normalizePageSlug(typeof raw.pageSlug === 'string' ? raw.pageSlug : ''),
          pageTitle: normalizePageTitle(typeof raw.pageTitle === 'string' ? raw.pageTitle : ''),
          sessionId,
          updatedAtMs: rawTime,
        };
        localBroadcastMap.set(`${uid}:${sessionId}`, entry);
        emitMerged();
      };
    } catch {
      channel = null;
    }
  }

  const q = query(
    collection(db, LIVE_PRESENCE_COLLECTION),
    where('scope', '==', 'site'),
    limit(50)
  );

  const unsubFirestore = onSnapshot(
    q,
    (snapshot) => {
      const next: LivePresenceEntry[] = [];
      snapshot.forEach((snapDoc) => {
        const d = snapDoc.data() as Record<string, unknown>;
        const uid = typeof d.uid === 'string' ? d.uid : snapDoc.id;
        const displayName = normalizeDisplayName(
          typeof d.displayName === 'string' ? d.displayName : 'Collaborator'
        );
        const activityRaw = d.activity;
        const activity: LivePresenceActivity =
          activityRaw === 'editing' || activityRaw === 'creating' ? activityRaw : 'viewing';
        const pageSlug = typeof d.pageSlug === 'string' ? d.pageSlug : '';
        const pageTitle = typeof d.pageTitle === 'string' ? d.pageTitle : '';
        const sessionId = typeof d.sessionId === 'string' ? d.sessionId : snapDoc.id;
        const updatedAtMs = parseTimestampMs(d.updatedAt);

        next.push({
          uid,
          displayName,
          activity,
          pageSlug,
          pageTitle,
          sessionId,
          updatedAtMs,
        });
      });
      firestoreEntries = next;
      emitMerged();
    },
    (error) => {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('permission-denied') && !msg.includes('Missing or insufficient permissions')) {
        console.warn('Live presence listener warning:', error);
      }
      emitMerged();
    }
  );

  const sweepTimer = window.setInterval(emitMerged, 20_000);

  return () => {
    window.clearInterval(sweepTimer);
    unsubFirestore();
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close error
      }
    }
  };
}
