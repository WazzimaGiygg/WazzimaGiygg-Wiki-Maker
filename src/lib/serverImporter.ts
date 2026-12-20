import dns from 'node:dns/promises';
import net from 'node:net';
import {
  decodeHtmlEntities,
  extractArticleFromHtml,
  type ImportedArticlePayload,
  isBlockedWikipediaHost,
  isBlockedWikipediaUrl,
  type PopularEnglishArticleItem,
  stripHtmlTags,
} from './articleImporter.ts';

const FETCH_TIMEOUT_MS = 9500;
const MAX_HTML_BYTES = 1_500_000;
const MAX_FEED_BYTES = 900_000;
const MAX_REDIRECTS = 4;
const USER_AGENT =
  'WazzimaGiyggWikiImporter/1.0 (+https://wikimaker.wazzimagiygg.com/; Editorial Research)';

export class ImporterValidationError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = 'INVALID_REQUEST') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // Link-local & cloud metadata 169.254.169.254
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark testing
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  if (!ip) return true;

  if (net.isIPv4(ip)) {
    return isPrivateIpv4(ip);
  }

  if (net.isIPv6(ip)) {
    const clean = ip.split('%')[0];
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) {
        return isPrivateIpv4(mapped);
      }
      return true;
    }
    if (/^fe[89ab]/i.test(clean)) return true; // Link-local fe80::/10
    if (/^f[cd]/i.test(clean)) return true; // Unique local fc00::/7
    if (/^ff/i.test(clean)) return true; // Multicast
    return false;
  }

  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) {
    throw new ImporterValidationError('Please enter a valid English article URL.', 400, 'INVALID_URL');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ImporterValidationError('Malformed URL. Include https:// or http://.', 400, 'INVALID_URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ImporterValidationError('Only HTTP and HTTPS article URLs are allowed.', 400, 'UNSUPPORTED_SCHEME');
  }

  if (parsed.username || parsed.password) {
    throw new ImporterValidationError('URLs with embedded credentials are not allowed.', 400, 'INVALID_URL');
  }

  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new ImporterValidationError('Only standard HTTP/HTTPS web ports are permitted.', 400, 'FORBIDDEN_PORT');
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) {
    throw new ImporterValidationError('Internal or localhost addresses cannot be imported.', 400, 'PRIVATE_HOST_BLOCKED');
  }

  if (isBlockedWikipediaHost(host) || isBlockedWikipediaUrl(parsed.toString())) {
    throw new ImporterValidationError(
      'Wikipedia and Wikimedia Foundation URLs are strictly excluded from this importer.',
      400,
      'WIKIPEDIA_BLOCKED'
    );
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new ImporterValidationError('Private or reserved IP targets are blocked.', 400, 'PRIVATE_IP_BLOCKED');
    }
    return parsed;
  }

  let records: { address: string; family: number }[];
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new ImporterValidationError(`Could not resolve domain "${host}".`, 422, 'DNS_LOOKUP_FAILED');
  }

  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new ImporterValidationError('Resolved target network address is not a public web server.', 400, 'PRIVATE_IP_BLOCKED');
  }

  return parsed;
}

async function readBoundedResponseText(res: globalThis.Response, maxBytes: number): Promise<string> {
  const declaredLen = Number(res.headers.get('content-length') || '0');
  if (declaredLen > maxBytes) {
    throw new ImporterValidationError('Source document exceeds maximum supported size (1.5 MB).', 413, 'PAYLOAD_TOO_LARGE');
  }

  if (!res.body) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new ImporterValidationError('Source document exceeds maximum supported size.', 413, 'PAYLOAD_TOO_LARGE');
    }
    return text;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new ImporterValidationError('Source document exceeds maximum supported size.', 413, 'PAYLOAD_TOO_LARGE');
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

async function safeFetchPublicText(
  initialUrl: string,
  acceptHeader: string,
  maxBytes: number
): Promise<{ body: string; finalUrl: string; contentType: string }> {
  let currentUrl = (await assertSafePublicUrl(initialUrl)).toString();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let res: globalThis.Response;
    try {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: acceptHeader,
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ImporterValidationError('Upstream source timed out while responding.', 504, 'UPSTREAM_TIMEOUT');
      }
      throw new ImporterValidationError('Unable to connect to the source website.', 502, 'UPSTREAM_ERROR');
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new ImporterValidationError('Upstream returned an incomplete redirect.', 502, 'UPSTREAM_REDIRECT_ERROR');
      }
      const nextTarget = new URL(location, currentUrl).toString();
      currentUrl = (await assertSafePublicUrl(nextTarget)).toString();
      continue;
    }

    if (!res.ok) {
      throw new ImporterValidationError(
        `Source server responded with HTTP ${res.status}.`,
        res.status === 404 ? 404 : 502,
        'UPSTREAM_HTTP_ERROR'
      );
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const body = await readBoundedResponseText(res, maxBytes);
    return { body, finalUrl: currentUrl, contentType };
  }

  throw new ImporterValidationError('Too many redirects from source URL.', 502, 'TOO_MANY_REDIRECTS');
}

export async function fetchAndImportEnglishArticle(rawUrl: string): Promise<ImportedArticlePayload> {
  const { body, finalUrl, contentType } = await safeFetchPublicText(
    rawUrl,
    'text/html,application/xhtml+xml;q=0.9,text/plain;q=0.8',
    MAX_HTML_BYTES
  );

  if (
    contentType &&
    !contentType.includes('text/html') &&
    !contentType.includes('application/xhtml+xml') &&
    !contentType.includes('text/plain')
  ) {
    throw new ImporterValidationError(
      `Unsupported content type (${contentType.split(';')[0]}). Please provide an HTML article page.`,
      415,
      'UNSUPPORTED_CONTENT_TYPE'
    );
  }

  return extractArticleFromHtml({
    html: body,
    fetchedUrl: finalUrl,
  });
}

function extractXmlTag(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(regex);
  if (!m) return '';
  let content = m[1].trim();
  const cdata = content.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i);
  if (cdata) {
    content = cdata[1];
  }
  return stripHtmlTags(content);
}

function extractAtomLink(block: string): string {
  const linkTags = block.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    const hrefMatch = tag.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (hrefMatch) {
      const relMatch = tag.match(/rel\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const rel = (relMatch?.[1] || relMatch?.[2] || 'alternate').toLowerCase();
      if (rel === 'alternate' || rel === '') {
        return decodeHtmlEntities(hrefMatch[1] || hrefMatch[2] || '').trim();
      }
    }
  }
  return extractXmlTag(block, 'id');
}

function extractXmlThumbnail(block: string): string {
  const mediaMatch = block.match(/<(?:media:thumbnail|media:content|enclosure)\b[^>]*url\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const candidate = mediaMatch ? decodeHtmlEntities(mediaMatch[1] || mediaMatch[2] || '').trim() : '';
  if (!candidate || isBlockedWikipediaUrl(candidate)) return '';
  return /^https?:\/\//i.test(candidate) ? candidate : '';
}

function parseRssOrAtomFeed(params: {
  xml: string;
  sourceName: string;
  topic: PopularEnglishArticleItem['topic'];
  topicLabel: string;
  feedLabel: string;
  limit: number;
}): PopularEnglishArticleItem[] {
  const items: PopularEnglishArticleItem[] = [];
  const isAtom = /<feed\b/i.test(params.xml) && /<entry\b/i.test(params.xml);
  const entryRegex = isAtom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi;
  const blocks = params.xml.match(entryRegex) || [];

  for (const block of blocks) {
    const title = extractXmlTag(block, 'title').slice(0, 160);
    const link = isAtom ? extractAtomLink(block) : extractXmlTag(block, 'link');
    if (!title || !link) continue;
    if (!/^https?:\/\//i.test(link) || isBlockedWikipediaUrl(link)) continue;

    let domain = '';
    try {
      domain = new URL(link).hostname.replace(/^www\./, '');
    } catch {
      continue;
    }

    const rawDesc = isAtom
      ? extractXmlTag(block, 'summary') || extractXmlTag(block, 'content')
      : extractXmlTag(block, 'description');
    const summary = rawDesc.slice(0, 260);

    const rawDate = isAtom
      ? extractXmlTag(block, 'published') || extractXmlTag(block, 'updated')
      : extractXmlTag(block, 'pubDate') || extractXmlTag(block, 'dc:date');
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const publishedAt =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toISOString().slice(0, 10)
        : '';

    const author = isAtom
      ? extractXmlTag(block, 'name') || extractXmlTag(block, 'author')
      : extractXmlTag(block, 'dc:creator') || extractXmlTag(block, 'author');

    items.push({
      id: `${params.feedLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${items.length}-${domain}`,
      title,
      url: link,
      sourceName: params.sourceName,
      domain,
      publishedAt,
      summary: summary || `Featured English report from ${params.sourceName}.`,
      topic: params.topic,
      topicLabel: params.topicLabel,
      feedLabel: params.feedLabel,
      ...(author ? { author: author.slice(0, 80) } : {}),
      ...(extractXmlThumbnail(block) ? { imageUrl: extractXmlThumbnail(block) } : {}),
    });

    if (items.length >= params.limit) break;
  }

  return items;
}

async function fetchHackerNewsTopEnglish(): Promise<PopularEnglishArticleItem[]> {
  const { body } = await safeFetchPublicText(
    'https://hacker-news.firebaseio.com/v0/topstories.json',
    'application/json',
    MAX_FEED_BYTES
  );
  const rawIds = JSON.parse(body) as unknown;
  const ids = Array.isArray(rawIds)
    ? rawIds
        .filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0)
        .slice(0, 16)
    : [];
  const storyResults = await Promise.allSettled(
    ids.map(async (id) => {
      const { body: itemBody } = await safeFetchPublicText(
        `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
        'application/json',
        64_000
      );
      return JSON.parse(itemBody) as {
        id?: number;
        title?: string;
        url?: string;
        by?: string;
        score?: number;
        time?: number;
      };
    })
  );

  const out: PopularEnglishArticleItem[] = [];
  for (const res of storyResults) {
    if (res.status !== 'fulfilled' || !res.value) continue;
    const s = res.value;
    if (!s.title || !s.url || !/^https?:\/\//i.test(s.url)) continue;
    if (isBlockedWikipediaUrl(s.url)) continue;

    let domain = '';
    try {
      domain = new URL(s.url).hostname.replace(/^www\./, '');
    } catch {
      continue;
    }

    const publishedAt =
      typeof s.time === 'number' ? new Date(s.time * 1000).toISOString().slice(0, 10) : '';

    out.push({
      id: `hn-${s.id ?? out.length}`,
      title: decodeHtmlEntities(s.title).slice(0, 160),
      url: s.url,
      sourceName: domain,
      domain,
      publishedAt,
      summary: `Trending English web article on Hacker News (${s.score ?? 0} points · ${domain}).`,
      topic: 'technology',
      topicLabel: 'Technology & Web',
      feedLabel: 'Hacker News Top',
      ...(s.by ? { author: s.by } : {}),
    });

    if (out.length >= 8) break;
  }

  return out;
}

const POPULAR_FEEDS: Array<{
  url: string;
  sourceName: string;
  topic: PopularEnglishArticleItem['topic'];
  topicLabel: string;
  feedLabel: string;
  limit: number;
}> = [
  {
    url: 'https://feeds.bbci.co.uk/news/rss.xml',
    sourceName: 'BBC News',
    topic: 'top-web',
    topicLabel: 'Top Web News',
    feedLabel: 'BBC Top Stories',
    limit: 6,
  },
  {
    url: 'https://feeds.npr.org/1001/rss.xml',
    sourceName: 'NPR News',
    topic: 'top-web',
    topicLabel: 'Top Web News',
    feedLabel: 'NPR Top Stories',
    limit: 5,
  },
  {
    url: 'https://www.theguardian.com/world/rss',
    sourceName: 'The Guardian',
    topic: 'world',
    topicLabel: 'World Affairs',
    feedLabel: 'The Guardian World',
    limit: 5,
  },
  {
    url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss',
    sourceName: 'NASA',
    topic: 'science',
    topicLabel: 'Science & Space',
    feedLabel: 'NASA Breaking News',
    limit: 5,
  },
  {
    url: 'https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:astro-ph&sortBy=submittedDate&sortOrder=descending&max_results=6',
    sourceName: 'arXiv',
    topic: 'science',
    topicLabel: 'Science & Research',
    feedLabel: 'arXiv Preprints',
    limit: 5,
  },
];

let popularCache: { expiresAt: number; items: PopularEnglishArticleItem[] } | null = null;
const POPULAR_CACHE_TTL_MS = 180_000;

export async function getPopularEnglishArticles(forceRefresh = false): Promise<{
  items: PopularEnglishArticleItem[];
  fetchedAt: string;
  cached: boolean;
}> {
  const now = Date.now();
  if (!forceRefresh && popularCache && popularCache.expiresAt > now) {
    return {
      items: popularCache.items,
      fetchedAt: new Date(popularCache.expiresAt - POPULAR_CACHE_TTL_MS).toISOString(),
      cached: true,
    };
  }

  const [hnResult, ...rssResults] = await Promise.allSettled([
    fetchHackerNewsTopEnglish(),
    ...POPULAR_FEEDS.map(async (feed) => {
      const { body } = await safeFetchPublicText(
        feed.url,
        'application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9',
        MAX_FEED_BYTES
      );
      return parseRssOrAtomFeed({
        xml: body,
        sourceName: feed.sourceName,
        topic: feed.topic,
        topicLabel: feed.topicLabel,
        feedLabel: feed.feedLabel,
        limit: feed.limit,
      });
    }),
  ]);

  const buckets: PopularEnglishArticleItem[][] = [];
  for (const res of rssResults) {
    if (res.status === 'fulfilled' && res.value.length > 0) {
      buckets.push(res.value);
    }
  }
  if (hnResult.status === 'fulfilled' && hnResult.value.length > 0) {
    buckets.push(hnResult.value);
  }

  // Interleave sources cleanly so the user gets diverse high-readership articles up front
  const merged: PopularEnglishArticleItem[] = [];
  const seenUrls = new Set<string>();
  const maxLen = buckets.reduce((max, b) => Math.max(max, b.length), 0);

  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      const item = bucket[i];
      if (!item) continue;
      if (isBlockedWikipediaUrl(item.url)) continue;
      if (seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);
      merged.push(item);
    }
  }

  popularCache = {
    expiresAt: now + POPULAR_CACHE_TTL_MS,
    items: merged,
  };

  return {
    items: merged,
    fetchedAt: new Date(now).toISOString(),
    cached: false,
  };
}
