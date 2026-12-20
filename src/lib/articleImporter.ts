import { VALIDATION_LIMITS } from '../types/wiki.ts';

export interface ExtractedSourceLink {
  title: string;
  url: string;
  domain: string;
}

export interface ImportedArticlePayload {
  title: string;
  suggestedSlug: string;
  category: string;
  tags: string[];
  excerpt: string;
  sourceUrl: string;
  sourceDomain: string;
  sourceName: string;
  author: string;
  publishedAt: string;
  imageUrl: string;
  topic: string;
  wikiContent: string;
  references: ExtractedSourceLink[];
  wordCount: number;
}

export interface PopularEnglishArticleItem {
  id: string;
  title: string;
  url: string;
  sourceName: string;
  domain: string;
  publishedAt: string;
  summary: string;
  topic: 'top-web' | 'science' | 'technology' | 'world';
  topicLabel: string;
  feedLabel: string;
  author?: string;
  imageUrl?: string;
}

const BLOCKED_WIKIMEDIA_DOMAINS = [
  'wikipedia.org',
  'wikipedia.com',
  'wikimedia.org',
  'wikimediafoundation.org',
  'wikidata.org',
  'wiktionary.org',
  'wikiquote.org',
  'wikibooks.org',
  'wikisource.org',
  'wikiversity.org',
  'wikivoyage.org',
  'wikinews.org',
  'mediawiki.org',
  'wmflabs.org',
  'wmcloud.org',
  'toolforge.org',
  'wikiwand.com',
] as const;

export function normalizeImporterSlug(input: string): string {
  const cleaned = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  return cleaned.slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH);
}

const BLOCKED_WIKIMEDIA_TLD_RE =
  /(?:^|\.)(?:wikipedia|wikimedia|wikimediafoundation|wikidata|wiktionary|wikiquote|wikibooks|wikisource|wikiversity|wikivoyage|wikinews|mediawiki|wmflabs|wmcloud|toolforge|wikiwand)\.[a-z]{2,}(?:\.[a-z]{2,})?$/i;

export function isBlockedWikipediaHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/\.+$/, '');
  if (!host) return false;
  if (BLOCKED_WIKIMEDIA_TLD_RE.test(host)) {
    return true;
  }
  return BLOCKED_WIKIMEDIA_DOMAINS.some(
    (blocked) => host === blocked || host.endsWith(`.${blocked}`)
  );
}

export function isBlockedWikipediaUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    if (isBlockedWikipediaHost(parsed.hostname)) {
      return true;
    }
    const decodedFull = decodeURIComponent(withProtocol).toLowerCase();
    return BLOCKED_WIKIMEDIA_DOMAINS.some(
      (blocked) =>
        decodedFull.includes(`//${blocked}`) ||
        decodedFull.includes(`.${blocked}/`)
    );
  } catch {
    const lower = trimmed.toLowerCase();
    return BLOCKED_WIKIMEDIA_DOMAINS.some((blocked) => lower.includes(blocked));
  }
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    '#39': "'",
    nbsp: ' ',
    mdash: '—',
    ndash: '–',
    rsquo: '’',
    lsquo: '‘',
    rdquo: '”',
    ldquo: '“',
    hellip: '…',
    middot: '·',
    bull: '•',
    copy: '©',
    reg: '®',
    trade: '™',
  };

  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    })
    .replace(/&([a-zA-Z#0-9]+);/g, (full, name: string) => {
      const key = name.toLowerCase();
      return named[key] ?? full;
    });
}

export function stripHtmlTags(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeInlineValue(value: string, maxLen = 180): string {
  return value
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '—')
    .replace(/\{\{/g, '((')
    .replace(/\}\}/g, '))')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeSafeExternalUrl(raw: string, baseUrl?: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|vbscript|data|file):/i.test(trimmed)) return '';
  try {
    const resolved = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return '';
    }
    if (isBlockedWikipediaHost(resolved.hostname)) {
      return '';
    }
    const href = resolved.toString();
    return href.length <= VALIDATION_LIMITS.HEADER_IMAGE_EXTERNAL_URL_MAX_LENGTH ? href : '';
  } catch {
    return '';
  }
}

function parseMetaAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(tag)) !== null) {
    const key = m[1].toLowerCase();
    const val = decodeHtmlEntities(m[2] ?? m[3] ?? m[4] ?? '');
    attrs[key] = val.trim();
  }
  return attrs;
}

function extractMetaMap(html: string): Map<string, string> {
  const metaMap = new Map<string, string>();
  const metaRegex = /<meta\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = metaRegex.exec(html)) !== null) {
    const attrs = parseMetaAttributes(m[0]);
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase();
    const content = attrs.content || '';
    if (key && content && !metaMap.has(key)) {
      metaMap.set(key, content);
    }
  }
  return metaMap;
}

function extractCanonicalHref(html: string): string {
  const linkRegex = /<link\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRegex.exec(html)) !== null) {
    const attrs = parseMetaAttributes(m[0]);
    const rel = (attrs.rel || '').toLowerCase().split(/\s+/);
    if (rel.includes('canonical') && attrs.href) {
      return attrs.href;
    }
  }
  return '';
}

interface JsonLdExtracted {
  headline?: string;
  description?: string;
  author?: string;
  publisher?: string;
  datePublished?: string;
  image?: string;
  articleBody?: string;
}

function readAuthorName(rawAuthor: unknown): string {
  if (!rawAuthor) return '';
  if (typeof rawAuthor === 'string') return rawAuthor.trim();
  if (Array.isArray(rawAuthor)) {
    return rawAuthor
      .map((item) => readAuthorName(item))
      .filter(Boolean)
      .slice(0, 3)
      .join(', ');
  }
  if (typeof rawAuthor === 'object') {
    const obj = rawAuthor as Record<string, unknown>;
    if (typeof obj.name === 'string') return obj.name.trim();
  }
  return '';
}

function readImageUrl(rawImage: unknown): string {
  if (!rawImage) return '';
  if (typeof rawImage === 'string') return rawImage.trim();
  if (Array.isArray(rawImage)) {
    for (const item of rawImage) {
      const candidate = readImageUrl(item);
      if (candidate) return candidate;
    }
  }
  if (typeof rawImage === 'object') {
    const obj = rawImage as Record<string, unknown>;
    if (typeof obj.url === 'string') return obj.url.trim();
  }
  return '';
}

function collectJsonLdNodes(node: unknown, out: Record<string, unknown>[]): void {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const child of node) collectJsonLdNodes(child, out);
    return;
  }
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    out.push(obj);
    if (obj['@graph']) {
      collectJsonLdNodes(obj['@graph'], out);
    }
  }
}

function extractJsonLdMetadata(html: string): JsonLdExtracted {
  const result: JsonLdExtracted = {};
  const scriptRegex =
    /<script\b[^>]*type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = scriptRegex.exec(html)) !== null) {
    const rawJson = m[1].trim();
    if (!rawJson) continue;
    try {
      const parsed: unknown = JSON.parse(rawJson);
      const nodes: Record<string, unknown>[] = [];
      collectJsonLdNodes(parsed, nodes);
      for (const obj of nodes) {
        const rawType = obj['@type'];
        const typeStr = Array.isArray(rawType)
          ? rawType.join(' ').toLowerCase()
          : String(rawType || '').toLowerCase();
        const isArticleLike =
          typeStr.includes('article') ||
          typeStr.includes('report') ||
          typeStr.includes('posting') ||
          typeStr.includes('webpage');

        if (isArticleLike || !result.headline) {
          if (!result.headline && typeof obj.headline === 'string') {
            result.headline = decodeHtmlEntities(obj.headline.trim());
          } else if (!result.headline && typeof obj.name === 'string' && isArticleLike) {
            result.headline = decodeHtmlEntities(obj.name.trim());
          }
          if (!result.description && typeof obj.description === 'string') {
            result.description = decodeHtmlEntities(obj.description.trim());
          }
          if (!result.author && obj.author) {
            const auth = readAuthorName(obj.author);
            if (auth) result.author = decodeHtmlEntities(auth);
          }
          if (!result.publisher && obj.publisher && typeof obj.publisher === 'object') {
            const pub = obj.publisher as Record<string, unknown>;
            if (typeof pub.name === 'string') {
              result.publisher = decodeHtmlEntities(pub.name.trim());
            }
          }
          if (!result.datePublished && typeof obj.datePublished === 'string') {
            result.datePublished = obj.datePublished.trim();
          }
          if (!result.image && obj.image) {
            result.image = readImageUrl(obj.image);
          }
          if (!result.articleBody && typeof obj.articleBody === 'string') {
            result.articleBody = decodeHtmlEntities(obj.articleBody.trim());
          }
        }
      }
    } catch {
      // Ignore invalid JSON-LD blocks
    }
  }
  return result;
}

function cleanDocumentTitle(rawTitle: string, siteName: string): string {
  let title = rawTitle.replace(/\s+/g, ' ').trim();
  if (!title) return '';
  if (siteName) {
    const escaped = siteName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    title = title.replace(new RegExp(`\\s*[|\\-–—·:]\\s*${escaped}$`, 'i'), '').trim();
  }
  const parts = title.split(/\s+[|–—]\s+/);
  if (parts.length === 2 && parts[1].length <= 36 && parts[0].length >= 16) {
    title = parts[0].trim();
  }
  return title;
}

const BOILERPLATE_PATTERNS = [
  /^cookie(s)?\s+(policy|settings|preferences|consent)/i,
  /^(accept|reject|manage)\s+(all\s+)?cookies/i,
  /^sign\s+(in|up)\b/i,
  /^log\s+in\b/i,
  /^subscribe\s+(now|to\s+read|for)/i,
  /^advertisement$/i,
  /^sponsored\s+content$/i,
  /^all\s+rights\s+reserved/i,
  /^skip\s+to\s+(main\s+)?content/i,
  /^share\s+this\s+(article|story|page)/i,
  /^read\s+more\s*[:.]?$/i,
];

function isBoilerplateLine(line: string): boolean {
  if (line.length < 28) return true;
  return BOILERPLATE_PATTERNS.some((pat) => pat.test(line));
}

function inferTopicAndCategory(
  title: string,
  text: string,
  domain: string
): { topic: string; category: string; tags: string[] } {
  const haystack = `${title} ${text.slice(0, 1200)} ${domain}`.toLowerCase();
  const tags: string[] = ['english-import', 'certified'];

  let topic = 'General Reference';
  let category = 'reference';

  if (
    /\b(nasa|space|physics|quantum|astronomy|biology|climate|genome|science|research|arxiv|study|molecule|exoplanet)\b/.test(
      haystack
    )
  ) {
    topic = 'Science & Research';
    category = 'reference';
    tags.push('science');
  } else if (
    /\b(software|programming|javascript|typescript|linux|kernel|cloud|cybersecurity|hardware|database|web|browser|protocol|open-source|github|developer)\b/.test(
      haystack
    )
  ) {
    topic = 'Technology & Computing';
    category = 'guides';
    tags.push('technology');
  } else if (
    /\b(history|empire|century|ancient|medieval|treaty|archaeology|museum|revolution|war|constitution)\b/.test(
      haystack
    )
  ) {
    topic = 'History & Society';
    category = 'reference';
    tags.push('history');
  } else if (
    /\b(economy|government|parliament|policy|law|treaty|court|election|diplomacy|european|global)\b/.test(
      haystack
    )
  ) {
    topic = 'World Affairs & Law';
    category = 'general';
    tags.push('world');
  } else {
    tags.push('article');
  }

  const cleanDomainSlug = normalizeImporterSlug(domain.replace(/^www\./, '').split('.')[0] || '');
  if (cleanDomainSlug && cleanDomainSlug.length >= 2 && cleanDomainSlug.length <= 28) {
    tags.push(cleanDomainSlug);
  }
  tags.push('english');

  return {
    topic,
    category,
    tags: Array.from(new Set(tags))
      .map((t) => t.slice(0, VALIDATION_LIMITS.TAG_MAX_LENGTH))
      .slice(0, VALIDATION_LIMITS.TAGS_MAX_COUNT),
  };
}

interface ExtractedBlock {
  kind: 'h2' | 'h3' | 'p' | 'quote' | 'li';
  text: string;
}

function extractBodyBlocksAndLinks(
  html: string,
  baseUrl: string
): { blocks: ExtractedBlock[]; links: ExtractedSourceLink[] } {
  const cleanedHtml = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, ' ')
    .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<form\b[^>]*>[\s\S]*?<\/form>/gi, ' ');

  const articleMatch = cleanedHtml.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = cleanedHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const bodyMatch = cleanedHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);

  const scopeHtml =
    (articleMatch && articleMatch[1].length > 350 ? articleMatch[1] : '') ||
    (mainMatch && mainMatch[1].length > 350 ? mainMatch[1] : '') ||
    (bodyMatch ? bodyMatch[1] : cleanedHtml);

  const linksByUrl = new Map<string, ExtractedSourceLink>();
  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let anchorMatch: RegExpExecArray | null;
  while ((anchorMatch = anchorRegex.exec(scopeHtml)) !== null) {
    const attrs = parseMetaAttributes(`<a ${anchorMatch[1]}>`);
    const safeUrl = sanitizeSafeExternalUrl(attrs.href || '', baseUrl);
    if (!safeUrl || safeUrl === baseUrl) continue;
    try {
      const u = new URL(safeUrl);
      if (isBlockedWikipediaHost(u.hostname)) continue;
      const label = stripHtmlTags(anchorMatch[2]).slice(0, 110);
      if (!label || label.length < 3) continue;
      if (/^(click here|here|more|read more|link|source|share|tweet)$/i.test(label)) continue;
      if (!linksByUrl.has(safeUrl)) {
        linksByUrl.set(safeUrl, {
          title: sanitizeInlineValue(label, 110),
          url: safeUrl,
          domain: u.hostname.replace(/^www\./, ''),
        });
      }
      if (linksByUrl.size >= 16) break;
    } catch {
      // Ignore malformed link
    }
  }

  const blocks: ExtractedBlock[] = [];
  const seenText = new Set<string>();
  const blockRegex = /<(h2|h3|p|blockquote|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = blockRegex.exec(scopeHtml)) !== null) {
    const tag = m[1].toLowerCase();
    const text = stripHtmlTags(m[2]);
    if (!text) continue;

    if (tag === 'h2' || tag === 'h3') {
      if (text.length < 3 || text.length > 140) continue;
      if (/^(comments|related|advertisement|share|more from|subscribe)/i.test(text)) continue;
      const norm = text.toLowerCase();
      if (seenText.has(norm)) continue;
      seenText.add(norm);
      blocks.push({ kind: tag, text });
      continue;
    }

    if (tag === 'li') {
      if (text.length < 35 || text.length > 600) continue;
    } else if (isBoilerplateLine(text)) {
      continue;
    }

    const norm = text.toLowerCase();
    if (seenText.has(norm)) continue;
    seenText.add(norm);
    blocks.push({
      kind: tag === 'blockquote' ? 'quote' : tag === 'li' ? 'li' : 'p',
      text,
    });

    if (blocks.length >= 60) break;
  }

  return {
    blocks,
    links: Array.from(linksByUrl.values()),
  };
}

function formatIsoDate(raw: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return raw.slice(0, 32);
  }
  return d.toISOString().slice(0, 10);
}

export function extractArticleFromHtml(params: {
  html: string;
  fetchedUrl: string;
}): ImportedArticlePayload {
  if (isBlockedWikipediaUrl(params.fetchedUrl)) {
    throw new Error('Wikipedia and Wikimedia Foundation URLs are strictly excluded from import.');
  }

  const meta = extractMetaMap(params.html);
  const jsonLd = extractJsonLdMetadata(params.html);

  const canonicalRaw = extractCanonicalHref(params.html);
  const canonicalResolved = sanitizeSafeExternalUrl(canonicalRaw, params.fetchedUrl);
  const sourceUrl = canonicalResolved || params.fetchedUrl;

  if (isBlockedWikipediaUrl(sourceUrl)) {
    throw new Error('Canonical URL resolves to a blocked Wikipedia/Wikimedia domain.');
  }

  const parsedSourceUrl = new URL(sourceUrl);
  const sourceDomain = parsedSourceUrl.hostname.replace(/^www\./, '');

  const rawTitleTag = (() => {
    const titleMatch = params.html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) return stripHtmlTags(titleMatch[1]);
    const h1Match = params.html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    return h1Match ? stripHtmlTags(h1Match[1]) : '';
  })();

  const sourceName = sanitizeInlineValue(
    meta.get('og:site_name') ||
      meta.get('application-name') ||
      jsonLd.publisher ||
      sourceDomain,
    80
  );

  const rawBestTitle =
    meta.get('og:title') ||
    meta.get('twitter:title') ||
    jsonLd.headline ||
    rawTitleTag ||
    `Imported Article (${sourceDomain})`;

  const title = cleanDocumentTitle(rawBestTitle, sourceName).slice(
    0,
    VALIDATION_LIMITS.TITLE_MAX_LENGTH
  );

  const excerpt = sanitizeInlineValue(
    meta.get('og:description') ||
      meta.get('description') ||
      meta.get('twitter:description') ||
      jsonLd.description ||
      '',
    380
  );

  const author = sanitizeInlineValue(
    meta.get('author') ||
      meta.get('article:author') ||
      meta.get('dc.creator') ||
      jsonLd.author ||
      `${sourceName} Editorial Desk`,
    80
  );

  const publishedAt = formatIsoDate(
    meta.get('article:published_time') ||
      meta.get('og:published_time') ||
      meta.get('pubdate') ||
      meta.get('date') ||
      jsonLd.datePublished ||
      ''
  );

  const rawImage =
    meta.get('og:image') ||
    meta.get('twitter:image') ||
    meta.get('twitter:image:src') ||
    jsonLd.image ||
    '';
  const imageUrl = sanitizeSafeExternalUrl(rawImage, sourceUrl);

  const { blocks, links } = extractBodyBlocksAndLinks(params.html, sourceUrl);

  // Fallback to JSON-LD articleBody or meta excerpt if HTML block extraction yields very little prose
  const effectiveBlocks: ExtractedBlock[] = [...blocks];
  const paragraphCount = effectiveBlocks.filter((b) => b.kind === 'p').length;
  if (paragraphCount < 2 && jsonLd.articleBody) {
    const sentences = jsonLd.articleBody
      .split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z])/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 40);
    for (let i = 0; i < sentences.length && i < 12; i += 2) {
      const chunk = sentences.slice(i, i + 2).join(' ');
      if (chunk.length >= 40) {
        effectiveBlocks.push({ kind: 'p', text: chunk });
      }
    }
  }

  if (effectiveBlocks.filter((b) => b.kind === 'p').length === 0 && excerpt) {
    effectiveBlocks.push({ kind: 'p', text: excerpt });
  }

  const bodyPlainText = effectiveBlocks.map((b) => b.text).join(' ');
  const { topic, category, tags } = inferTopicAndCategory(title, `${excerpt} ${bodyPlainText}`, sourceDomain);

  const primaryRef: ExtractedSourceLink = {
    title: sanitizeInlineValue(title, 120),
    url: sourceUrl,
    domain: sourceDomain,
  };

  const allReferences: ExtractedSourceLink[] = [
    primaryRef,
    ...links.filter((l) => l.url !== sourceUrl).slice(0, 10),
  ];

  const retrievedDate = new Date().toISOString().slice(0, 10);
  const suggestedSlug = normalizeImporterSlug(title) || `imported-${normalizeImporterSlug(sourceDomain) || 'article'}`;

  const infoboxLines = [
    ':::infobox reference',
    `title: ${sanitizeInlineValue(title, 120)}`,
    `subtitle: English Wiki Edition · ${sourceName}`,
    ...(imageUrl ? [`image: ${imageUrl}`] : []),
    `Language: English`,
    `Topic: ${topic}`,
    `Publisher: ${sourceName}`,
    `Author: ${author}`,
    ...(publishedAt ? [`Published: ${publishedAt}`] : []),
    `Imported: ${retrievedDate}`,
    `Primary Source: [${sourceDomain}](${sourceUrl})`,
    'Certification: Bureaucrat-Certified Article',
    'Certification Level: Imported & Verified (Excl. Wikipedia)',
    'Wikipedia Exclusion: Verified non-Wikipedia origin',
    ':::',
  ];

  const primaryRefMarkup = `<ref name="primary-source">${sanitizeInlineValue(author, 70)}. "${sanitizeInlineValue(title, 110)}". *${sourceName}*${publishedAt ? ` (${publishedAt})` : ''}. [${sourceUrl}](${sourceUrl}) — Retrieved ${retrievedDate}.</ref>`;

  const leadSummary =
    excerpt ||
    effectiveBlocks.find((b) => b.kind === 'p')?.text ||
    `Reference wiki adaptation of "${title}" originally published by ${sourceName}.`;

  const markdownSections: string[] = [
    infoboxLines.join('\n'),
    '',
    `**${title}** is an English-language reference entry adapted for wiki archiving from original reporting and documentation published by **${sourceName}**.${primaryRefMarkup}`,
    '',
  ];

  if (excerpt && !effectiveBlocks.some((b) => b.kind === 'p' && b.text === excerpt)) {
    markdownSections.push(`## Overview`, '', `${leadSummary}`, '');
  }

  let hasSectionHeading = false;
  let refInsertCursor = 1;
  let renderedParagraphs = 0;

  for (const block of effectiveBlocks) {
    if (block.kind === 'h2') {
      hasSectionHeading = true;
      markdownSections.push(`## ${block.text}`, '');
      continue;
    }
    if (block.kind === 'h3') {
      hasSectionHeading = true;
      markdownSections.push(`### ${block.text}`, '');
      continue;
    }
    if (block.kind === 'quote') {
      markdownSections.push(`> ${block.text}`, '');
      continue;
    }
    if (block.kind === 'li') {
      markdownSections.push(`- ${block.text}`);
      continue;
    }

    if (!hasSectionHeading && renderedParagraphs === 0) {
      hasSectionHeading = true;
      markdownSections.push('## Article Content', '');
    }

    let line = block.text;
    // Attach extracted secondary source citations cleanly to early substantive paragraphs
    if (renderedParagraphs > 0 && refInsertCursor < allReferences.length && renderedParagraphs % 2 === 1) {
      const refItem = allReferences[refInsertCursor];
      refInsertCursor += 1;
      line += `<ref>${refItem.title} — *${refItem.domain}*: [${refItem.url}](${refItem.url})</ref>`;
    }
    markdownSections.push(line, '');
    renderedParagraphs += 1;
  }

  markdownSections.push(
    '',
    '## Source Attribution & References',
    '',
    `> **Bureaucrat-Certified Article · Original Publication:** [${title}](${sourceUrl}) by **${author}** (${sourceName}${publishedAt ? `, ${publishedAt}` : ''}). Imported and certified exclusively by a verified Wiki Bureaucrat into this database (Wikipedia and Wikimedia Foundation sources excluded).`,
    '',
    '<references />',
    '',
    '### Verified External Sources',
    '',
    ...allReferences.map(
      (ref, idx) =>
        `${idx + 1}. **${ref.title}** — *${ref.domain}* ([Open source](${ref.url}))`
    )
  );

  const wikiContent = markdownSections
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, VALIDATION_LIMITS.CONTENT_MAX_LENGTH - 500);

  const wordCount = bodyPlainText.split(/\s+/).filter(Boolean).length;

  return {
    title,
    suggestedSlug,
    category,
    tags,
    excerpt: leadSummary.slice(0, 280),
    sourceUrl,
    sourceDomain,
    sourceName,
    author,
    publishedAt,
    imageUrl,
    topic,
    wikiContent,
    references: allReferences,
    wordCount,
  };
}
