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
      });
    }
  }

  return Array.from(byUid.values()).sort((a, b) => {
    if (a.isBlocked !== b.isBlocked) return a.isBlocked ? 1 : -1;
    return a.displayName.localeCompare(b.displayName, 'pt-BR', { sensitivity: 'base' });
  });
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
 * Extracts all `@` user mentions from Markdown/comment text, ignoring code blocks,
 * Markdown link targets, raw URLs, and email addresses (`user@domain.com`).
 */
export function extractUserMentions(
  text: string,
  directory: UserMentionDirectoryEntry[]
): ExtractedUserMention[] {
  if (!text || !text.includes('@')) return [];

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
  const match = /(^|[\s(>\[,;:—–-])@([^\s@\]\[()]{0,40})$/.exec(beforeCaret);
  if (!match) return null;
  const query = match[2];
  const replaceStart = caretPos - query.length - 1;
  return {
    query,
    replaceStart,
    replaceEnd: caretPos,
  };
}
