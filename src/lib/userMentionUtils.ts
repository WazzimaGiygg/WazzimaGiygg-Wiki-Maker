import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query as firestoreQuery,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { toWikiSlug } from './markdownUtils';
import { buildPersonalSlugs } from './wikiService';
import type { WikiPage } from '../types/wiki';

export interface UserMentionDirectoryEntry {
  uid: string;
  displayName: string;
  handle: string;
  personalPageSlug: string;
  discussionPageSlug: string;
  isBlocked: boolean;
  blockReason?: string;
  photoURL?: string;
  source?: 'page' | 'collaborator' | 'presence' | 'direct-id';
}

export interface LiveUserSearchResult {
  matches: UserMentionDirectoryEntry[];
  mergedDirectory: UserMentionDirectoryEntry[];
  exactMatch: UserMentionDirectoryEntry | null;
  searchedRemote: boolean;
}

export interface ExtractedUserMention {
  raw: string;
  token: string;
  label: string;
  start: number;
  end: number;
  entry: UserMentionDirectoryEntry | null;
  isBlocked: boolean;
}

export interface BlockedUserPageInfo {
  isBlockedPage: boolean;
  targetUid: string | null;
  targetName: string;
  pageKind: 'personal' | 'discussion';
  reason?: string;
}

const LEADING_BLOCK_TEMPLATE_MATCH_REGEX =
  /^\s*\{\{(?:Bloqueio|Bloqueado|Block|Blocked|User\s+blocked)\b([\s\S]*?)\}\}/i;

const BRACKET_MENTION_EXACT_REGEX =
  /^@\[([^\]\r\n]{1,80})\]\(([a-zA-Z0-9_-]{2,128})\)$/;

const WIKI_USER_LINK_EXACT_REGEX =
  /^\[@?([^\]\r\n]{1,80})\]\(https:\/\/wiki\.user\/([^)\s]+)\)$/i;

const CODE_OR_LINK_OR_URL_REGEX =
  /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`|<!--[\s\S]*?-->|\$\$[\s\S]*?\$\$|@\[[^\]\r\n]{1,80}\]\([a-zA-Z0-9_-]{2,128}\)|\[[^\]]*\]\([^)]+\)|https?:\/\/[^\s)>\]]+)/g;

function cleanPersonalPageTitle(rawTitle: string, fallbackName: string): string {
  const cleaned = (rawTitle || '')
    .replace(/^(?:User|Usu[aá]rio|Collaborator|Colaborador)\s*:\s*/i, '')
    .trim();
  return cleaned || fallbackName || 'Collaborator';
}

function extractReasonFromBlockTemplate(content: string): {
  hasBlockTemplate: boolean;
  reason?: string;
} {
  const m = LEADING_BLOCK_TEMPLATE_MATCH_REGEX.exec(content || '');
  if (!m) return { hasBlockTemplate: false };
  const params = m[1] ?? '';
  const reasonMatch = /\|\s*(?:reason|motivo)\s*=\s*([^|\n}]+)/i.exec(params);
  return {
    hasBlockTemplate: true,
    reason: reasonMatch ? reasonMatch[1].trim() : undefined,
  };
}

function hasActiveBlockNoticeInDiscussion(content: string): boolean {
  if (!content) return false;
  const blockPos = Math.max(
    content.lastIndexOf('Account block applied'),
    content.lastIndexOf('Bloqueio aplicado'),
    content.lastIndexOf('Account suspended')
  );
  if (blockPos === -1) return false;
  const unblockPos = Math.max(
    content.lastIndexOf('Account block lifted'),
    content.lastIndexOf('Account unblocked'),
    content.lastIndexOf('Bloqueio removido'),
    content.lastIndexOf('Desbloqueio')
  );
  return blockPos > unblockPos;
}

/**
 * Builds a real-time collaborator mention directory from public wiki pages
 * and optional admin-only blocked UID sets (never querying /blocked_users as non-admin).
 */
export function buildUserMentionDirectory(
  wikiPages: WikiPage[] = [],
  blockedUids?: Set<string> | string[]
): UserMentionDirectoryEntry[] {
  const adminBlockedSet =
    blockedUids instanceof Set
      ? blockedUids
      : new Set((blockedUids ?? []).filter(Boolean));

  const byUid = new Map<string, UserMentionDirectoryEntry>();
  const pagesBySlug = new Map<string, WikiPage>();
  for (const page of wikiPages) {
    pagesBySlug.set(page.slug, page);
  }

  // Pass 1: Authoritative personal pages (`user-*` without `-discussion`)
  for (const page of wikiPages) {
    const isPersonal =
      ((page.tags ?? []).includes('personal') || page.slug.startsWith('user-')) &&
      !page.slug.endsWith('-discussion') &&
      !(page.tags ?? []).includes('discussion');
    if (!isPersonal) continue;
    if (!page.authorId || page.authorId === 'builtin-editorial' || page.authorId === 'lgpd-anonymized') {
      continue;
    }

    const displayName = cleanPersonalPageTitle(page.title, page.authorName);
    const discussionSlug = `${page.slug}-discussion`;
    const discussionPage = pagesBySlug.get(discussionSlug);
    const tplInfo = extractReasonFromBlockTemplate(page.content);
    const discussionBlocked = discussionPage
      ? hasActiveBlockNoticeInDiscussion(discussionPage.content)
      : false;
    const isBlocked =
      adminBlockedSet.has(page.authorId) || tplInfo.hasBlockTemplate || discussionBlocked;

    byUid.set(page.authorId, {
      uid: page.authorId,
      displayName,
      handle: page.slug,
      personalPageSlug: page.slug,
      discussionPageSlug: discussionSlug,
      isBlocked,
      ...(tplInfo.reason ? { blockReason: tplInfo.reason } : {}),
    });
  }

  // Pass 2: Discussion pages whose personal page hasn't been seen yet
  for (const page of wikiPages) {
    const isPersonalDiscussion =
      ((page.tags ?? []).includes('personal') || page.slug.startsWith('user-')) &&
      (page.slug.endsWith('-discussion') || (page.tags ?? []).includes('discussion'));
    if (!isPersonalDiscussion) continue;
    if (!page.authorId || page.authorId === 'builtin-editorial' || page.authorId === 'lgpd-anonymized') {
      continue;
    }
    if (byUid.has(page.authorId)) continue;

    const personalSlug = page.slug.endsWith('-discussion')
      ? page.slug.slice(0, -'-discussion'.length)
      : buildPersonalSlugs(page.authorName, page.authorId).personalPageSlug;
    const isBlocked =
      adminBlockedSet.has(page.authorId) || hasActiveBlockNoticeInDiscussion(page.content);

    byUid.set(page.authorId, {
      uid: page.authorId,
      displayName: page.authorName || 'Collaborator',
      handle: personalSlug,
      personalPageSlug: personalSlug,
      discussionPageSlug: page.slug,
      isBlocked,
    });
  }

  // Pass 3: Active authors & recent editors across all wiki pages
  for (const page of wikiPages) {
    const candidates: Array<{ uid: string; name: string }> = [
      { uid: page.authorId, name: page.authorName },
      { uid: page.lastEditorId, name: page.lastEditorName },
      ...(page.recentEditors ?? []),
    ];
    for (const c of candidates) {
      if (!c.uid || c.uid === 'builtin-editorial' || c.uid === 'lgpd-anonymized') continue;
      if (byUid.has(c.uid)) continue;
      const slugs = buildPersonalSlugs(c.name || 'collaborator', c.uid);
      byUid.set(c.uid, {
        uid: c.uid,
        displayName: c.name || 'Collaborator',
        handle: slugs.personalPageSlug,
        personalPageSlug: slugs.personalPageSlug,
        discussionPageSlug: slugs.discussionPageSlug,
        isBlocked: adminBlockedSet.has(c.uid),
        source: 'page',
      });
    }
  }

  // Pass 4: Cached live system collaborators resolved from Firestore
  for (const cached of liveSystemCollaboratorCache.values()) {
    const existing = byUid.get(cached.uid);
    if (!existing) {
      byUid.set(cached.uid, {
        ...cached,
        isBlocked: cached.isBlocked || adminBlockedSet.has(cached.uid),
      });
    } else if (cached.photoURL && !existing.photoURL) {
      byUid.set(cached.uid, {
        ...existing,
        photoURL: cached.photoURL,
        isBlocked: existing.isBlocked || cached.isBlocked || adminBlockedSet.has(cached.uid),
      });
    }
  }

  return Array.from(byUid.values()).sort((a, b) => {
    if (a.isBlocked !== b.isBlocked) return a.isBlocked ? 1 : -1;
    return a.displayName.localeCompare(b.displayName, 'pt-BR', { sensitivity: 'base' });
  });
}

const LIVE_DIRECTORY_CACHE_TTL_MS = 45_000;
const liveSystemCollaboratorCache = new Map<string, UserMentionDirectoryEntry>();
let lastLiveDirectoryFetchAt = 0;
let inflightLiveDirectoryFetch: Promise<void> | null = null;

function normalizeSearchText(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function clearLiveSystemUsersCache(): void {
  liveSystemCollaboratorCache.clear();
  lastLiveDirectoryFetchAt = 0;
  inflightLiveDirectoryFetch = null;
}

export function getCachedSystemCollaborators(): UserMentionDirectoryEntry[] {
  return Array.from(liveSystemCollaboratorCache.values());
}

export function mergeLiveSystemUsersIntoCache(entries: UserMentionDirectoryEntry[]): void {
  for (const entry of entries) {
    if (!entry.uid || entry.uid === 'builtin-editorial' || entry.uid === 'lgpd-anonymized') {
      continue;
    }
    const prev = liveSystemCollaboratorCache.get(entry.uid);
    if (!prev) {
      liveSystemCollaboratorCache.set(entry.uid, entry);
      continue;
    }
    liveSystemCollaboratorCache.set(entry.uid, {
      ...prev,
      ...entry,
      displayName: entry.displayName || prev.displayName,
      personalPageSlug: entry.personalPageSlug || prev.personalPageSlug,
      discussionPageSlug: entry.discussionPageSlug || prev.discussionPageSlug,
      photoURL: entry.photoURL ?? prev.photoURL,
      isBlocked: prev.isBlocked || entry.isBlocked,
      blockReason: entry.blockReason ?? prev.blockReason,
    });
  }
}

export function mergeMentionDirectories(
  ...lists: UserMentionDirectoryEntry[][]
): UserMentionDirectoryEntry[] {
  const byUid = new Map<string, UserMentionDirectoryEntry>();
  for (const list of lists) {
    for (const entry of list) {
      if (!entry.uid) continue;
      const existing = byUid.get(entry.uid);
      if (!existing) {
        byUid.set(entry.uid, entry);
      } else {
        byUid.set(entry.uid, {
          ...existing,
          displayName: existing.displayName || entry.displayName,
          personalPageSlug: existing.personalPageSlug || entry.personalPageSlug,
          discussionPageSlug: existing.discussionPageSlug || entry.discussionPageSlug,
          photoURL: existing.photoURL ?? entry.photoURL,
          isBlocked: existing.isBlocked || entry.isBlocked,
          blockReason: existing.blockReason ?? entry.blockReason,
          source: existing.source ?? entry.source,
        });
      }
    }
  }
  return Array.from(byUid.values()).sort((a, b) => {
    if (a.isBlocked !== b.isBlocked) return a.isBlocked ? 1 : -1;
    return a.displayName.localeCompare(b.displayName, 'pt-BR', { sensitivity: 'base' });
  });
}

export function filterMentionDirectory(
  directory: UserMentionDirectoryEntry[],
  queryText: string,
  maxResults = 7
): UserMentionDirectoryEntry[] {
  const rawQ = queryText.trim().replace(/^@+/, '');
  if (!rawQ) {
    return directory.slice(0, maxResults);
  }

  const qLower = rawQ.toLowerCase();
  const qNorm = normalizeSearchText(rawQ);

  const scored: Array<{ entry: UserMentionDirectoryEntry; score: number }> = [];
  for (const entry of directory) {
    const uidLower = entry.uid.toLowerCase();
    const nameLower = entry.displayName.toLowerCase();
    const nameNorm = normalizeSearchText(entry.displayName);
    const handleLower = entry.handle.toLowerCase();
    const slugLower = entry.personalPageSlug.toLowerCase();

    let score = 0;
    if (uidLower === qLower) {
      score = 120;
    } else if (uidLower.startsWith(qLower)) {
      score = 100;
    } else if (nameLower === qLower || nameNorm === qNorm) {
      score = 95;
    } else if (slugLower === qLower || handleLower === qLower) {
      score = 90;
    } else if (nameLower.startsWith(qLower) || nameNorm.startsWith(qNorm)) {
      score = 80;
    } else if (slugLower.startsWith(qLower) || slugLower.startsWith(`user-${qLower}`)) {
      score = 70;
    } else if (
      nameLower.includes(qLower) ||
      nameNorm.includes(qNorm) ||
      handleLower.includes(qLower) ||
      slugLower.includes(qLower) ||
      uidLower.includes(qLower)
    ) {
      score = 50;
    }

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.entry.isBlocked !== b.entry.isBlocked) return a.entry.isBlocked ? 1 : -1;
    return a.entry.displayName.localeCompare(b.entry.displayName, 'pt-BR', { sensitivity: 'base' });
  });

  return scored.slice(0, maxResults).map((item) => item.entry);
}

export function resolveExactOrBestUserMatch(
  queryText: string,
  entries: UserMentionDirectoryEntry[]
): UserMentionDirectoryEntry | null {
  const rawQ = queryText.trim().replace(/^@+/, '');
  if (!rawQ || entries.length === 0) return null;
  const qLower = rawQ.toLowerCase();
  const qNorm = normalizeSearchText(rawQ);

  const exactUid = entries.find((e) => e.uid.toLowerCase() === qLower);
  if (exactUid) return exactUid;

  const exactName = entries.find(
    (e) => e.displayName.toLowerCase() === qLower || normalizeSearchText(e.displayName) === qNorm
  );
  if (exactName) return exactName;

  const exactSlug = entries.find(
    (e) =>
      e.personalPageSlug.toLowerCase() === qLower ||
      e.handle.toLowerCase() === qLower ||
      e.personalPageSlug.toLowerCase() === `user-${qLower}`
  );
  if (exactSlug) return exactSlug;

  if (rawQ.length >= 2 && entries.length === 1) {
    return entries[0];
  }

  if (rawQ.length >= 4) {
    const uidPrefixMatches = entries.filter((e) => e.uid.toLowerCase().startsWith(qLower));
    if (uidPrefixMatches.length === 1) return uidPrefixMatches[0];
  }

  return null;
}

function mapCollaboratorDocToEntry(
  rawData: Record<string, unknown>,
  fallbackDocId: string,
  adminBlockedSet: Set<string>,
  source: 'collaborator' | 'direct-id'
): UserMentionDirectoryEntry | null {
  const uid =
    typeof rawData.uid === 'string' && rawData.uid.trim() ? rawData.uid.trim() : fallbackDocId;
  if (!uid || uid === 'builtin-editorial' || uid === 'lgpd-anonymized') return null;
  const displayName =
    typeof rawData.displayName === 'string' && rawData.displayName.trim()
      ? rawData.displayName.trim()
      : 'Collaborator';
  const fallbackSlugs = buildPersonalSlugs(displayName, uid);
  const personalPageSlug =
    typeof rawData.personalPageSlug === 'string' && rawData.personalPageSlug.trim()
      ? rawData.personalPageSlug.trim()
      : fallbackSlugs.personalPageSlug;
  const discussionPageSlug =
    typeof rawData.discussionPageSlug === 'string' && rawData.discussionPageSlug.trim()
      ? rawData.discussionPageSlug.trim()
      : fallbackSlugs.discussionPageSlug;
  const photoURL =
    typeof rawData.photoURL === 'string' && rawData.photoURL.trim()
      ? rawData.photoURL.trim()
      : undefined;

  return {
    uid,
    displayName,
    handle: personalPageSlug,
    personalPageSlug,
    discussionPageSlug,
    photoURL,
    isBlocked: adminBlockedSet.has(uid),
    source,
  };
}

/**
 * Queries Firestore (`/collaborators` and `/live_presence`) in real time while typing
 * to resolve matching collaborators and their system IDs (`uid`), using a short TTL cache
 * plus targeted UID prefix/direct lookups to remain quota-safe.
 */
export async function searchSystemUsersLive(params: {
  query: string;
  localDirectory: UserMentionDirectoryEntry[];
  isSignedIn: boolean;
  blockedUids?: Set<string> | string[];
  maxResults?: number;
  forceRefresh?: boolean;
}): Promise<LiveUserSearchResult> {
  const {
    query,
    localDirectory,
    isSignedIn,
    blockedUids,
    maxResults = 7,
    forceRefresh = false,
  } = params;
  const adminBlockedSet =
    blockedUids instanceof Set
      ? blockedUids
      : new Set((blockedUids ?? []).filter(Boolean));

  const trimmedQuery = query.trim().replace(/^@+/, '');
  let searchedRemote = false;

  // 1. Refresh bounded directory cache if signed in and TTL expired (or forceRefresh when <10s old cache not fresh)
  const effectiveTtl = forceRefresh ? 8_000 : LIVE_DIRECTORY_CACHE_TTL_MS;
  if (isSignedIn && Date.now() - lastLiveDirectoryFetchAt > effectiveTtl) {
    searchedRemote = true;
    if (!inflightLiveDirectoryFetch) {
      inflightLiveDirectoryFetch = (async () => {
        try {
          const [collabRes, presenceRes] = await Promise.allSettled([
            getDocs(
              firestoreQuery(
                collection(db, 'collaborators'),
                where('uid', '>=', ''),
                limit(200)
              )
            ),
            getDocs(
              firestoreQuery(
                collection(db, 'live_presence'),
                where('scope', '==', 'site'),
                limit(50)
              )
            ),
          ]);

          const discovered: UserMentionDirectoryEntry[] = [];
          if (collabRes.status === 'fulfilled') {
            for (const snapDoc of collabRes.value.docs) {
              const entry = mapCollaboratorDocToEntry(
                snapDoc.data() as Record<string, unknown>,
                snapDoc.id,
                adminBlockedSet,
                'collaborator'
              );
              if (entry) discovered.push(entry);
            }
          }
          if (presenceRes.status === 'fulfilled') {
            for (const snapDoc of presenceRes.value.docs) {
              const data = snapDoc.data() as Record<string, unknown>;
              const uid =
                typeof data.uid === 'string' && data.uid.trim() ? data.uid.trim() : snapDoc.id;
              if (!uid || uid === 'builtin-editorial' || uid === 'lgpd-anonymized') continue;
              const displayName =
                typeof data.displayName === 'string' && data.displayName.trim()
                  ? data.displayName.trim()
                  : 'Collaborator';
              const slugs = buildPersonalSlugs(displayName, uid);
              discovered.push({
                uid,
                displayName,
                handle: slugs.personalPageSlug,
                personalPageSlug: slugs.personalPageSlug,
                discussionPageSlug: slugs.discussionPageSlug,
                isBlocked: adminBlockedSet.has(uid),
                source: 'presence',
              });
            }
          }

          if (discovered.length > 0) {
            mergeLiveSystemUsersIntoCache(discovered);
          }
          if (collabRes.status === 'fulfilled' || presenceRes.status === 'fulfilled') {
            lastLiveDirectoryFetchAt = Date.now();
          }
        } catch {
          // Graceful fallback to local directory when offline or restricted
        } finally {
          inflightLiveDirectoryFetch = null;
        }
      })();
    }
    await inflightLiveDirectoryFetch;
  }

  // 2. Targeted UID prefix / exact document lookup while typing an ID
  if (/^[a-zA-Z0-9_-]{4,128}$/.test(trimmedQuery)) {
    const preMerged = mergeMentionDirectories(localDirectory, getCachedSystemCollaborators());
    const alreadyHasUidMatch = preMerged.some((e) =>
      e.uid.toLowerCase().startsWith(trimmedQuery.toLowerCase())
    );

    if (!alreadyHasUidMatch) {
      searchedRemote = true;
      const tasks: Promise<void>[] = [];

      if (isSignedIn) {
        tasks.push(
          getDocs(
            firestoreQuery(
              collection(db, 'collaborators'),
              where('uid', '>=', trimmedQuery),
              where('uid', '<=', `${trimmedQuery}\uf8ff`),
              limit(10)
            )
          )
            .then((snap) => {
              const found: UserMentionDirectoryEntry[] = [];
              for (const snapDoc of snap.docs) {
                const entry = mapCollaboratorDocToEntry(
                  snapDoc.data() as Record<string, unknown>,
                  snapDoc.id,
                  adminBlockedSet,
                  'direct-id'
                );
                if (entry) found.push(entry);
              }
              if (found.length > 0) mergeLiveSystemUsersIntoCache(found);
            })
            .catch(() => undefined)
        );
      }

      if (trimmedQuery.length >= 12) {
        tasks.push(
          getDoc(doc(db, 'collaborators', trimmedQuery))
            .then((snap) => {
              if (!snap.exists()) return;
              const entry = mapCollaboratorDocToEntry(
                snap.data() as Record<string, unknown>,
                snap.id,
                adminBlockedSet,
                'direct-id'
              );
              if (entry) mergeLiveSystemUsersIntoCache([entry]);
            })
            .catch(() => undefined)
        );
      }

      if (tasks.length > 0) {
        await Promise.all(tasks);
      }
    }
  }

  const mergedDirectory = mergeMentionDirectories(
    localDirectory,
    getCachedSystemCollaborators()
  ).map((entry) => ({
    ...entry,
    isBlocked: entry.isBlocked || adminBlockedSet.has(entry.uid),
  }));

  const matches = filterMentionDirectory(mergedDirectory, query, maxResults);
  const exactMatch = resolveExactOrBestUserMatch(query, matches);

  return {
    matches,
    mergedDirectory,
    exactMatch,
    searchedRemote,
  };
}

function buildLookupIndex(directory: UserMentionDirectoryEntry[]): {
  bySlugOrHandle: Map<string, UserMentionDirectoryEntry>;
  byNameSlug: Map<string, UserMentionDirectoryEntry>;
} {
  const bySlugOrHandle = new Map<string, UserMentionDirectoryEntry>();
  const byNameSlug = new Map<string, UserMentionDirectoryEntry>();

  for (const entry of directory) {
    bySlugOrHandle.set(entry.personalPageSlug.toLowerCase(), entry);
    bySlugOrHandle.set(entry.discussionPageSlug.toLowerCase(), entry);
    bySlugOrHandle.set(entry.handle.toLowerCase(), entry);
    bySlugOrHandle.set(entry.uid.toLowerCase(), entry);

    const nameSlug = toWikiSlug(entry.displayName);
    if (nameSlug) {
      const existing = byNameSlug.get(nameSlug);
      if (!existing || (!existing.isBlocked && entry.isBlocked)) {
        byNameSlug.set(nameSlug, entry);
      }
    }
  }

  return { bySlugOrHandle, byNameSlug };
}

export function resolveMentionEntry(
  rawToken: string,
  directory: UserMentionDirectoryEntry[]
): UserMentionDirectoryEntry | null {
  const clean = rawToken.trim().replace(/^@+/, '').toLowerCase();
  if (!clean) return null;
  const { bySlugOrHandle, byNameSlug } = buildLookupIndex(directory);

  const direct = bySlugOrHandle.get(clean);
  if (direct) return direct;

  const normalized = toWikiSlug(clean);
  if (normalized) {
    return (
      bySlugOrHandle.get(normalized) ??
      bySlugOrHandle.get(`user-${normalized}`) ??
      byNameSlug.get(normalized) ??
      null
    );
  }

  return null;
}

/**
 * Formats a collaborator mention using the WikiMaker `@` special character syntax.
 */
export function formatUserMentionSnippet(entry: UserMentionDirectoryEntry): string {
  const safeLabel = entry.displayName.replace(/[\[\]\r\n]/g, '').trim() || entry.handle;
  return `@[${safeLabel}](${entry.personalPageSlug})`;
}

/**
 * Formats a collaborator mention as a formatted Wiki-user Markdown link (`[@Nome](https://wiki.user/slug)`).
 */
export function formatFormattedUserMentionSnippet(entry: UserMentionDirectoryEntry): string {
  const safeLabel = entry.displayName.replace(/[\[\]\r\n]/g, '').trim() || entry.handle;
  return `[@${safeLabel}](https://wiki.user/${encodeURIComponent(entry.personalPageSlug)})`;
}

/**
 * Extracts all `@` user mentions (including formatted `https://wiki.user/...` citations) from Markdown/comment text,
 * ignoring code blocks, unrelated Markdown link targets, raw URLs, and email addresses (`user@domain.com`).
 */
export function extractUserMentions(
  text: string,
  directory: UserMentionDirectoryEntry[]
): ExtractedUserMention[] {
  if (!text || (!text.includes('@') && !text.includes('https://wiki.user/'))) return [];

  const mentions: ExtractedUserMention[] = [];
  const parts = text.split(CODE_OR_LINK_OR_URL_REGEX);
  let offset = 0;

  for (let i = 0; i < parts.length; i += 1) {
    const segment = parts[i];
    if (!segment) continue;

    if (i % 2 === 1) {
      const bm = BRACKET_MENTION_EXACT_REGEX.exec(segment);
      if (bm) {
        const label = bm[1].trim();
        const target = bm[2].trim();
        const entry = resolveMentionEntry(target, directory) ?? resolveMentionEntry(label, directory);
        mentions.push({
          raw: segment,
          token: target,
          label,
          start: offset,
          end: offset + segment.length,
          entry,
          isBlocked: Boolean(entry?.isBlocked),
        });
      } else {
        const wl = WIKI_USER_LINK_EXACT_REGEX.exec(segment);
        if (wl) {
          const label = wl[1].trim();
          let target = wl[2].trim();
          try {
            target = decodeURIComponent(target);
          } catch {
            // Keep raw target if malformed URI component
          }
          const entry =
            resolveMentionEntry(target, directory) ?? resolveMentionEntry(label, directory);
          mentions.push({
            raw: segment,
            token: target,
            label,
            start: offset,
            end: offset + segment.length,
            entry,
            isBlocked: Boolean(entry?.isBlocked),
          });
        }
      }
      offset += segment.length;
      continue;
    }

    const tokenRegex =
      /(^|[^A-Za-zÀ-ÖØ-öø-ÿ0-9._+-])(@([A-Za-zÀ-ÖØ-öø-ÿ0-9][A-Za-zÀ-ÖØ-öø-ÿ0-9_-]{1,126}))(?=$|[\s),;:!?\]}<—–-]|\.(?![A-Za-zÀ-ÖØ-öø-ÿ0-9]))/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRegex.exec(segment)) !== null) {
      const prefixLen = m[1].length;
      const fullMention = m[2];
      const token = m[3];
      const start = offset + m.index + prefixLen;
      const end = start + fullMention.length;
      const entry = resolveMentionEntry(token, directory);
      mentions.push({
        raw: fullMention,
        token,
        label: entry?.displayName ?? token,
        start,
        end,
        entry,
        isBlocked: Boolean(entry?.isBlocked),
      });
    }

    offset += segment.length;
  }

  return mentions.sort((a, b) => a.start - b.start);
}

/**
 * Rewrites `@` special-character user mentions into internal `https://wiki.user/<target>` links
 * outside code blocks, comments, URLs, and existing Markdown links.
 */
export function preprocessUserMentionsInMarkdown(markdown: string): string {
  if (!markdown || !markdown.includes('@')) return markdown;

  const parts = markdown.split(CODE_OR_LINK_OR_URL_REGEX);
  return parts
    .map((segment, index) => {
      if (!segment) return segment;
      if (index % 2 === 1) {
        const bm = BRACKET_MENTION_EXACT_REGEX.exec(segment);
        if (bm) {
          const cleanName = bm[1].trim();
          const cleanSlug = bm[2].trim();
          return `[@${cleanName}](https://wiki.user/${encodeURIComponent(cleanSlug)})`;
        }
        const wl = WIKI_USER_LINK_EXACT_REGEX.exec(segment);
        if (wl) {
          const cleanName = wl[1].trim().replace(/^@+/, '');
          let cleanSlug = wl[2].trim();
          try {
            cleanSlug = decodeURIComponent(cleanSlug);
          } catch {
            // Keep raw target if malformed URI component
          }
          return `[@${cleanName}](https://wiki.user/${encodeURIComponent(cleanSlug)})`;
        }
        return segment;
      }

      if (!segment.includes('@')) return segment;

      return segment.replace(
        /(^|[^A-Za-zÀ-ÖØ-öø-ÿ0-9._+-])@([A-Za-zÀ-ÖØ-öø-ÿ0-9][A-Za-zÀ-ÖØ-öø-ÿ0-9_-]{1,126})(?=$|[\s),;:!?\]}<—–-]|\.(?![A-Za-zÀ-ÖØ-öø-ÿ0-9]))/g,
        (_full, prefix: string, handle: string) => {
          return `${prefix}[@${handle}](https://wiki.user/${encodeURIComponent(handle)})`;
        }
      );
    })
    .join('');
}

/**
 * Determines whether the target page is a personal or discussion page of a blocked user.
 */
export function detectBlockedUserPage(
  page: Pick<WikiPage, 'slug' | 'title' | 'authorId' | 'authorName' | 'content' | 'tags'> | null | undefined,
  directory: UserMentionDirectoryEntry[],
  blockedUids?: Set<string> | string[]
): BlockedUserPageInfo | null {
  if (!page) return null;

  const slug = page.slug.toLowerCase();
  const tags = page.tags ?? [];
  const isDiscussion =
    slug.endsWith('-discussion') || tags.includes('discussion');
  const isPersonal =
    !isDiscussion && (tags.includes('personal') || slug.startsWith('user-'));

  if (!isPersonal && !isDiscussion) return null;
  if (isDiscussion && !slug.startsWith('user-') && !tags.includes('personal')) {
    return null;
  }

  const adminBlockedSet =
    blockedUids instanceof Set
      ? blockedUids
      : new Set((blockedUids ?? []).filter(Boolean));

  const dirMatch = directory.find(
    (entry) =>
      entry.uid === page.authorId ||
      entry.personalPageSlug.toLowerCase() === slug ||
      entry.discussionPageSlug.toLowerCase() === slug
  );

  const tplInfo = isPersonal ? extractReasonFromBlockTemplate(page.content) : { hasBlockTemplate: false };
  const discussionFlag = isDiscussion ? hasActiveBlockNoticeInDiscussion(page.content) : false;

  const isBlockedPage = Boolean(
    (page.authorId && adminBlockedSet.has(page.authorId)) ||
      dirMatch?.isBlocked ||
      tplInfo.hasBlockTemplate ||
      discussionFlag
  );

  if (!isBlockedPage) return null;

  return {
    isBlockedPage: true,
    targetUid: dirMatch?.uid ?? (page.authorId || null),
    targetName: dirMatch?.displayName ?? cleanPersonalPageTitle(page.title, page.authorName),
    pageKind: isDiscussion ? 'discussion' : 'personal',
    reason: tplInfo.reason ?? dirMatch?.blockReason,
  };
}

/**
 * Detects an active `@query` autocomplete trigger right before the caret in a textarea.
 */
export function getActiveMentionAutocompleteQuery(
  text: string,
  caretPos: number
): {
  query: string;
  replaceStart: number;
  replaceEnd: number;
} | null {
  if (caretPos < 1 || caretPos > text.length) return null;
  const beforeCaret = text.slice(0, caretPos);
  const match = /(^|[\s(>\[,;:—–-])@([^\r\n\t@\]\[()]{0,48})$/.exec(beforeCaret);
  if (!match) return null;
  const query = match[2];
  if (query.includes('  ')) return null;
  if ((query.match(/ /g) ?? []).length > 3) return null;
  if (/[.,;:!?]\s/.test(query)) return null;
  const replaceStart = caretPos - query.length - 1;
  return {
    query,
    replaceStart,
    replaceEnd: caretPos,
  };
}
