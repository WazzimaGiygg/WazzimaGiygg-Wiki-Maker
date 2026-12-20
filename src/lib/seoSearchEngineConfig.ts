import type { ResolvedWikiExtension, WikiExtensionSettings, WikiPage } from '../types/wiki.ts';
import { CHATBOT_USER_AGENT_RULES, detectChatbotRequest } from './chatbotBlocker.ts';
import { detectWaybackRequest } from './waybackGuard.ts';

export const DEFAULT_CANONICAL_ORIGIN = 'https://wikimaker.wazzimagiygg.com';

export type SearchSnippetPolicy = 'full' | 'standard' | 'minimal' | 'none';
export type SearchImagePreviewPolicy = 'large' | 'standard' | 'none';
export type SearchVideoPreviewPolicy = 'full' | 'short' | 'none';
export type SearchPrimaryLocale = 'en_US' | 'pt_BR' | 'es_ES';

export type SearchBotSettingKey =
  | 'seoEnableGooglebot'
  | 'seoEnableBingbot'
  | 'seoEnableDuckDuckBot'
  | 'seoEnableApplebot'
  | 'seoEnableSlurp'
  | 'seoEnableYandex'
  | 'seoEnableBaidu'
  | 'seoEnableBraveAndPrivacyBots';

export interface SearchEngineRobotDef {
  id: string;
  userAgent: string;
  metaName?: string;
  label: string;
  provider: string;
  settingKey: SearchBotSettingKey;
  usesCrawlDelay?: boolean;
  notes?: string;
}

export const SEARCH_ENGINE_ROBOTS: SearchEngineRobotDef[] = [
  {
    id: 'googlebot',
    userAgent: 'Googlebot',
    metaName: 'googlebot',
    label: 'Google Search',
    provider: 'Google',
    settingKey: 'seoEnableGooglebot',
    notes: 'Core web indexing (distinct from blocked Google-Extended AI trainer).',
  },
  {
    id: 'googlebot-image',
    userAgent: 'Googlebot-Image',
    label: 'Google Images',
    provider: 'Google',
    settingKey: 'seoEnableGooglebot',
  },
  {
    id: 'googlebot-video',
    userAgent: 'Googlebot-Video',
    label: 'Google Video',
    provider: 'Google',
    settingKey: 'seoEnableGooglebot',
  },
  {
    id: 'googlebot-news',
    userAgent: 'Googlebot-News',
    label: 'Google News',
    provider: 'Google',
    settingKey: 'seoEnableGooglebot',
  },
  {
    id: 'google-inspection',
    userAgent: 'Google-InspectionTool',
    label: 'Google Search Console Inspector',
    provider: 'Google',
    settingKey: 'seoEnableGooglebot',
  },
  {
    id: 'bingbot',
    userAgent: 'Bingbot',
    metaName: 'bingbot',
    label: 'Microsoft Bing',
    provider: 'Microsoft',
    settingKey: 'seoEnableBingbot',
  },
  {
    id: 'msnbot',
    userAgent: 'msnbot',
    label: 'MSN / Legacy Bing',
    provider: 'Microsoft',
    settingKey: 'seoEnableBingbot',
  },
  {
    id: 'bingpreview',
    userAgent: 'BingPreview',
    label: 'Bing Link Preview',
    provider: 'Microsoft',
    settingKey: 'seoEnableBingbot',
  },
  {
    id: 'duckduckbot',
    userAgent: 'DuckDuckBot',
    metaName: 'duckduckbot',
    label: 'DuckDuckGo Search',
    provider: 'DuckDuckGo',
    settingKey: 'seoEnableDuckDuckBot',
    notes: 'Standard search crawler (distinct from blocked DuckAssistBot).',
  },
  {
    id: 'applebot',
    userAgent: 'Applebot',
    metaName: 'applebot',
    label: 'Apple / Siri / Safari Search',
    provider: 'Apple',
    settingKey: 'seoEnableApplebot',
    notes: 'Standard search crawler (distinct from blocked Applebot-Extended).',
  },
  {
    id: 'slurp',
    userAgent: 'Slurp',
    metaName: 'slurp',
    label: 'Yahoo Search',
    provider: 'Yahoo',
    settingKey: 'seoEnableSlurp',
    usesCrawlDelay: true,
  },
  {
    id: 'yandexbot',
    userAgent: 'YandexBot',
    metaName: 'yandex',
    label: 'Yandex Search',
    provider: 'Yandex',
    settingKey: 'seoEnableYandex',
    usesCrawlDelay: true,
  },
  {
    id: 'yandeximages',
    userAgent: 'YandexImages',
    label: 'Yandex Images',
    provider: 'Yandex',
    settingKey: 'seoEnableYandex',
    usesCrawlDelay: true,
  },
  {
    id: 'baiduspider',
    userAgent: 'Baiduspider',
    metaName: 'baiduspider',
    label: 'Baidu Search',
    provider: 'Baidu',
    settingKey: 'seoEnableBaidu',
    usesCrawlDelay: true,
  },
  {
    id: 'bravebot',
    userAgent: 'Bravebot',
    label: 'Brave Search',
    provider: 'Brave',
    settingKey: 'seoEnableBraveAndPrivacyBots',
    usesCrawlDelay: true,
  },
  {
    id: 'qwantify',
    userAgent: 'Qwantify',
    label: 'Qwant Search',
    provider: 'Qwant',
    settingKey: 'seoEnableBraveAndPrivacyBots',
    usesCrawlDelay: true,
  },
  {
    id: 'mojeekbot',
    userAgent: 'MojeekBot',
    label: 'Mojeek Search',
    provider: 'Mojeek',
    settingKey: 'seoEnableBraveAndPrivacyBots',
    usesCrawlDelay: true,
  },
  {
    id: 'seznambot',
    userAgent: 'SeznamBot',
    label: 'Seznam Search',
    provider: 'Seznam',
    settingKey: 'seoEnableBraveAndPrivacyBots',
    usesCrawlDelay: true,
  },
  {
    id: 'yeti',
    userAgent: 'Yeti',
    label: 'Naver Search',
    provider: 'Naver',
    settingKey: 'seoEnableBraveAndPrivacyBots',
    usesCrawlDelay: true,
  },
];

export const PER_ENGINE_META_NAMES = [
  'googlebot',
  'bingbot',
  'duckduckbot',
  'applebot',
  'slurp',
  'yandex',
  'baiduspider',
] as const;

export const WAYBACK_ROBOTS_TXT_AGENTS = [
  'ia_archiver',
  'ia_archiver-web.archive.org',
  'archive.org_bot',
  'heritrix',
  'special_archiver',
  'wayback',
  'WaybackMachine',
  'SavePageNow',
  'Archive-It',
  'Arquivo-web-crawler',
] as const;

export const AI_ROBOTS_TXT_AGENTS = [
  'ChatGPT-User',
  'OAI-SearchBot',
  'GPTBot',
  'SearchGPT',
  'ChatGPT-Operator',
  'ClaudeBot',
  'Claude-User',
  'Claude-Web',
  'anthropic-ai',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Google-NotebookLM',
  'Google-CloudVertexBot',
  'Gemini-Deep-Research',
  'Meta-ExternalAgent',
  'Meta-ExternalFetcher',
  'FacebookBot',
  'Applebot-Extended',
  'Bytespider',
  'ByteDance',
  'DeepSeekBot',
  'MistralAI-User',
  'xAI-Bot',
  'GrokBot',
  'cohere-ai',
  'cohere-training-data-crawler',
  'DuckAssistBot',
  'YouBot',
  'PhindBot',
  'PoeBot',
  'CharacterAI',
  'Manus-User',
  'Amazonbot',
  'CCBot',
  'Diffbot',
  'ImagesiftBot',
  'Omgilibot',
  'Omgili',
  'Webzio-Extended',
  'AI2Bot',
  'Ai2Bot-Dolma',
  'Timpibot',
  'Kangaroo Bot',
  'iaskspider',
  'ISSCyberRiskCrawler',
  'Scrapy',
  'Firecrawl',
  'JinaReader',
  'HeadlessChrome',
] as const;

export interface ResolvedSearchRobotsConfig {
  extensionEnabled: boolean;
  indexingEnabled: boolean;
  followLinks: boolean;
  snippetPolicy: SearchSnippetPolicy;
  imagePreview: SearchImagePreviewPolicy;
  videoPreview: SearchVideoPreviewPolicy;
  allowNoArchive: boolean;
  blockAiTrainingMeta: boolean;
  enableGooglebot: boolean;
  enableBingbot: boolean;
  enableDuckDuckBot: boolean;
  enableApplebot: boolean;
  enableSlurp: boolean;
  enableYandex: boolean;
  enableBaidu: boolean;
  enableBraveAndPrivacyBots: boolean;
  primaryLocale: SearchPrimaryLocale;
  canonicalOrigin: string;
  defaultMetaDescription: string;
  googleVerification: string;
  bingVerification: string;
  yandexVerification: string;
  crawlDelaySeconds: number;
}

export const DEFAULT_SEARCH_ROBOTS_CONFIG: ResolvedSearchRobotsConfig = {
  extensionEnabled: true,
  indexingEnabled: true,
  followLinks: true,
  snippetPolicy: 'full',
  imagePreview: 'large',
  videoPreview: 'full',
  allowNoArchive: true,
  blockAiTrainingMeta: true,
  enableGooglebot: true,
  enableBingbot: true,
  enableDuckDuckBot: true,
  enableApplebot: true,
  enableSlurp: true,
  enableYandex: true,
  enableBaidu: true,
  enableBraveAndPrivacyBots: true,
  primaryLocale: 'en_US',
  canonicalOrigin: DEFAULT_CANONICAL_ORIGIN,
  defaultMetaDescription:
    'WazzimaGiygg Maker & Ecosystem: collaborative Markdown wiki, NotMediaWiki, WikiWazzimaGiygg, Jornal, Core, and public dossiers.',
  googleVerification: '',
  bingVerification: '',
  yandexVerification: '',
  crawlDelaySeconds: 2,
};

export function normalizeCanonicalOrigin(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_CANONICAL_ORIGIN;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_CANONICAL_ORIGIN;
  if (/[\s<>"']/.test(trimmed)) return DEFAULT_CANONICAL_ORIGIN;
  if (!/^https:\/\/[a-z0-9.-]+(?::\d{1,5})?$/i.test(trimmed)) {
    return DEFAULT_CANONICAL_ORIGIN;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return DEFAULT_CANONICAL_ORIGIN;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_CANONICAL_ORIGIN;
  }
}

export function normalizeVerificationToken(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 120);
  return /^[a-zA-Z0-9._\-=]+$/.test(trimmed) ? trimmed : '';
}

export function resolveSearchRobotsSettings(
  raw?: WikiExtensionSettings | null,
  extensionEnabled = true
): ResolvedSearchRobotsConfig {
  const src = raw ?? {};
  const snippetPolicy: SearchSnippetPolicy =
    src.seoSnippetPolicy === 'full' ||
    src.seoSnippetPolicy === 'standard' ||
    src.seoSnippetPolicy === 'minimal' ||
    src.seoSnippetPolicy === 'none'
      ? src.seoSnippetPolicy
      : DEFAULT_SEARCH_ROBOTS_CONFIG.snippetPolicy;

  const imagePreview: SearchImagePreviewPolicy =
    src.seoImagePreview === 'large' ||
    src.seoImagePreview === 'standard' ||
    src.seoImagePreview === 'none'
      ? src.seoImagePreview
      : DEFAULT_SEARCH_ROBOTS_CONFIG.imagePreview;

  const videoPreview: SearchVideoPreviewPolicy =
    src.seoVideoPreview === 'full' ||
    src.seoVideoPreview === 'short' ||
    src.seoVideoPreview === 'none'
      ? src.seoVideoPreview
      : DEFAULT_SEARCH_ROBOTS_CONFIG.videoPreview;

  const primaryLocale: SearchPrimaryLocale =
    src.seoPrimaryLocale === 'pt_BR' ||
    src.seoPrimaryLocale === 'en_US' ||
    src.seoPrimaryLocale === 'es_ES'
      ? src.seoPrimaryLocale
      : DEFAULT_SEARCH_ROBOTS_CONFIG.primaryLocale;

  const rawDelay =
    typeof src.seoCrawlDelaySeconds === 'number' && Number.isFinite(src.seoCrawlDelaySeconds)
      ? Math.round(src.seoCrawlDelaySeconds)
      : DEFAULT_SEARCH_ROBOTS_CONFIG.crawlDelaySeconds;

  const rawDesc =
    typeof src.seoMetaDescription === 'string'
      ? src.seoMetaDescription.replace(/\s+/g, ' ').trim().slice(0, 180)
      : '';

  return {
    extensionEnabled,
    indexingEnabled:
      typeof src.seoIndexingEnabled === 'boolean'
        ? src.seoIndexingEnabled
        : DEFAULT_SEARCH_ROBOTS_CONFIG.indexingEnabled,
    followLinks:
      typeof src.seoFollowLinks === 'boolean'
        ? src.seoFollowLinks
        : DEFAULT_SEARCH_ROBOTS_CONFIG.followLinks,
    snippetPolicy,
    imagePreview,
    videoPreview,
    allowNoArchive:
      typeof src.seoAllowNoArchive === 'boolean'
        ? src.seoAllowNoArchive
        : DEFAULT_SEARCH_ROBOTS_CONFIG.allowNoArchive,
    blockAiTrainingMeta:
      typeof src.seoBlockAiTrainingMeta === 'boolean'
        ? src.seoBlockAiTrainingMeta
        : DEFAULT_SEARCH_ROBOTS_CONFIG.blockAiTrainingMeta,
    enableGooglebot:
      typeof src.seoEnableGooglebot === 'boolean'
        ? src.seoEnableGooglebot
        : DEFAULT_SEARCH_ROBOTS_CONFIG.enableGooglebot,
    enableBingbot:
      typeof src.seoEnableBingbot === 'boolean'
        ? src.seoEnableBingbot
        : DEFAULT_SEARCH_ROBOTS_CONFIG.enableBingbot,
    enableDuckDuckBot:
      typeof src.seoEnableDuckDuckBot === 'boolean'
        ? src.seoEnableDuckDuckBot
        : DEFAULT_SEARCH_ROBOTS_CONFIG.enableDuckDuckBot,
    enableApplebot:
      typeof src.seoEnableApplebot === 'boolean'
        ? src.seoEnableApplebot
        : DEFAULT_SEARCH_ROBOTS_CONFIG.enableApplebot,
    enableSlurp:
      typeof src.seoEnableSlurp === 'boolean'
        ? src.seoEnableSlurp
        : DEFAULT_SEARCH_ROBOTS_CONFIG.enableSlurp,
    enableYandex:
      typeof src.seoEnableYandex === 'boolean'
        ? src.seoEnableYandex
        : DEFAULT_SEARCH_ROBOTS_CONFIG.enableYandex,
    enableBaidu:
      typeof src.seoEnableBaidu === 'boolean'
        ? src.seoEnableBaidu
        : DEFAULT_SEARCH_ROBOTS_CONFIG.enableBaidu,
    enableBraveAndPrivacyBots:
      typeof src.seoEnableBraveAndPrivacyBots === 'boolean'
        ? src.seoEnableBraveAndPrivacyBots
        : DEFAULT_SEARCH_ROBOTS_CONFIG.enableBraveAndPrivacyBots,
    primaryLocale,
    canonicalOrigin: normalizeCanonicalOrigin(src.seoCanonicalOrigin),
    defaultMetaDescription: rawDesc || DEFAULT_SEARCH_ROBOTS_CONFIG.defaultMetaDescription,
    googleVerification: normalizeVerificationToken(src.seoGoogleVerification),
    bingVerification: normalizeVerificationToken(src.seoBingVerification),
    yandexVerification: normalizeVerificationToken(src.seoYandexVerification),
    crawlDelaySeconds: Math.max(0, Math.min(30, rawDelay)),
  };
}

export function resolveSearchRobotsFromExtension(
  ext?: ResolvedWikiExtension | null
): ResolvedSearchRobotsConfig {
  if (!ext) return { ...DEFAULT_SEARCH_ROBOTS_CONFIG };
  return resolveSearchRobotsSettings(ext.settings, ext.enabled);
}

export function isSearchBotEnabled(
  bot: SearchEngineRobotDef,
  config: ResolvedSearchRobotsConfig
): boolean {
  if (!config.extensionEnabled || !config.indexingEnabled) return false;
  switch (bot.settingKey) {
    case 'seoEnableGooglebot':
      return config.enableGooglebot;
    case 'seoEnableBingbot':
      return config.enableBingbot;
    case 'seoEnableDuckDuckBot':
      return config.enableDuckDuckBot;
    case 'seoEnableApplebot':
      return config.enableApplebot;
    case 'seoEnableSlurp':
      return config.enableSlurp;
    case 'seoEnableYandex':
      return config.enableYandex;
    case 'seoEnableBaidu':
      return config.enableBaidu;
    case 'seoEnableBraveAndPrivacyBots':
      return config.enableBraveAndPrivacyBots;
  }
}

function getMaxSnippetDirective(policy: SearchSnippetPolicy): string {
  switch (policy) {
    case 'full':
      return 'max-snippet:-1';
    case 'standard':
      return 'max-snippet:320';
    case 'minimal':
      return 'max-snippet:160';
    case 'none':
      return 'max-snippet:0';
  }
}

function getMaxVideoPreviewDirective(policy: SearchVideoPreviewPolicy): string {
  switch (policy) {
    case 'full':
      return 'max-video-preview:-1';
    case 'short':
      return 'max-video-preview:15';
    case 'none':
      return 'max-video-preview:0';
  }
}

export function buildRobotsDirective(
  config: ResolvedSearchRobotsConfig,
  overrides?: { forceNoIndex?: boolean; forceNoFollow?: boolean }
): string {
  const tokens: string[] = [];
  const allowIndex =
    !overrides?.forceNoIndex && config.extensionEnabled && config.indexingEnabled;
  const allowFollow =
    !overrides?.forceNoFollow && config.extensionEnabled && config.followLinks;

  tokens.push(allowIndex ? 'index' : 'noindex');
  tokens.push(allowFollow ? 'follow' : 'nofollow');

  if (config.allowNoArchive) {
    tokens.push('noarchive');
  }
  if (config.blockAiTrainingMeta) {
    tokens.push('noai', 'noimageai');
  }
  if (allowIndex) {
    tokens.push(
      `max-image-preview:${config.imagePreview}`,
      getMaxSnippetDirective(config.snippetPolicy),
      getMaxVideoPreviewDirective(config.videoPreview)
    );
  }
  return tokens.join(', ');
}

export function buildPerEngineMetaDirectives(
  config: ResolvedSearchRobotsConfig,
  overrides?: { forceNoIndex?: boolean; forceNoFollow?: boolean }
): Record<(typeof PER_ENGINE_META_NAMES)[number], string> {
  const result = {} as Record<(typeof PER_ENGINE_META_NAMES)[number], string>;
  for (const metaName of PER_ENGINE_META_NAMES) {
    const def = SEARCH_ENGINE_ROBOTS.find((item) => item.metaName === metaName);
    const botAllowed = def ? isSearchBotEnabled(def, config) : false;
    result[metaName] = buildRobotsDirective(config, {
      forceNoIndex: overrides?.forceNoIndex || !botAllowed,
      forceNoFollow: overrides?.forceNoFollow || (!botAllowed && !config.followLinks),
    });
  }
  return result;
}

export function getSearchEngineCounts(config: ResolvedSearchRobotsConfig): {
  enabledAgents: number;
  totalSearchAgents: number;
  blockedArchiveAndAiAgents: number;
} {
  const enabledAgents = SEARCH_ENGINE_ROBOTS.filter((b) => isSearchBotEnabled(b, config)).length;
  return {
    enabledAgents,
    totalSearchAgents: SEARCH_ENGINE_ROBOTS.length,
    blockedArchiveAndAiAgents:
      WAYBACK_ROBOTS_TXT_AGENTS.length + AI_ROBOTS_TXT_AGENTS.length,
  };
}

export function generateRobotsTxt(config: ResolvedSearchRobotsConfig): string {
  const origin = normalizeCanonicalOrigin(config.canonicalOrigin);
  const lines: string[] = [
    '# High-Definition Search Engine Discovery & Protection Policy — WazzimaGiygg Maker',
    '# Legitimate search engines are explicitly configured for clean indexing.',
    '# Wayback Machine archivers, automated chatbots, and AI/LLM scrapers remain strictly prohibited.',
    '',
    '# === 1. Legitimate Search Engine Crawlers ===',
  ];

  for (const bot of SEARCH_ENGINE_ROBOTS) {
    const allowed = isSearchBotEnabled(bot, config);
    lines.push(`User-agent: ${bot.userAgent}`);
    if (allowed) {
      lines.push('Allow: /');
      lines.push('Allow: /assets/');
      lines.push('Allow: /sitemap.xml');
      lines.push('Allow: /sitemap-index.xml');
      lines.push('Allow: /opensearch.xml');
      lines.push('Allow: /feed.xml');
      lines.push('Disallow: /api/');
      lines.push('Disallow: /#/admin');
      lines.push('Disallow: /#/import');
      lines.push('Disallow: /#/new');
      lines.push('Disallow: /#/appearance');
      if (bot.usesCrawlDelay && config.crawlDelaySeconds > 0) {
        lines.push(`Crawl-delay: ${config.crawlDelaySeconds}`);
      }
      if (bot.userAgent === 'YandexBot') {
        lines.push('Clean-param: utm_source&utm_medium&utm_campaign&utm_term&utm_content&fbclid&gclid /');
      }
    } else {
      lines.push('Disallow: /');
    }
    lines.push('');
  }

  lines.push('# === 2. Blocked Wayback Machine & Archive Crawlers ===');
  for (const agent of WAYBACK_ROBOTS_TXT_AGENTS) {
    lines.push(`User-agent: ${agent}`);
    lines.push('Disallow: /');
    lines.push('');
  }

  lines.push('# === 3. Blocked AI Chatbots, LLM Trainers & Automated Scrapers ===');
  for (const agent of AI_ROBOTS_TXT_AGENTS) {
    lines.push(`User-agent: ${agent}`);
    lines.push('Disallow: /');
    lines.push('');
  }

  lines.push('# === 4. Default Policy ===');
  lines.push('User-agent: *');
  if (config.extensionEnabled && config.indexingEnabled) {
    lines.push('Allow: /');
    lines.push('Disallow: /api/');
    lines.push('Disallow: /#/admin');
    lines.push('Disallow: /#/import');
    lines.push('Disallow: /#/new');
    lines.push('Disallow: /#/appearance');
  } else {
    lines.push('Disallow: /');
  }
  lines.push('');
  lines.push('# === 5. Sitemaps & Discovery Feeds ===');
  lines.push(`Sitemap: ${origin}/sitemap-index.xml`);
  lines.push(`Sitemap: ${origin}/sitemap.xml`);
  lines.push(`# OpenSearch: ${origin}/opensearch.xml`);
  lines.push(`# Feed: ${origin}/feed.xml`);
  lines.push('');
  return lines.join('\n');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(raw: unknown, fallback: string): string {
  if (!raw) return fallback;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (
    typeof raw === 'object' &&
    raw !== null &&
    'toDate' in raw &&
    typeof (raw as { toDate?: unknown }).toDate === 'function'
  ) {
    const d = (raw as { toDate: () => Date }).toDate();
    if (d instanceof Date && !Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  if (typeof raw === 'string') {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return fallback;
}

export function generateSitemapXml(
  config: ResolvedSearchRobotsConfig,
  pages: WikiPage[] = []
): string {
  const origin = normalizeCanonicalOrigin(config.canonicalOrigin);
  const today = new Date().toISOString().slice(0, 10);
  const bannerUrl = `${origin}/assets/aistudio/image_c25fcad0.png`;

  interface SitemapEntry {
    loc: string;
    lastmod: string;
    changefreq: 'daily' | 'weekly' | 'monthly';
    priority: string;
    imageUrl?: string;
    imageTitle?: string;
  }

  const entries: SitemapEntry[] = [
    { loc: `${origin}/`, lastmod: today, changefreq: 'daily', priority: '1.0', imageUrl: bannerUrl, imageTitle: 'WazzimaGiygg Maker' },
    { loc: `${origin}/#/ecosystem`, lastmod: today, changefreq: 'daily', priority: '0.95' },
    { loc: `${origin}/#/ecosystem/services`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
    { loc: `${origin}/#/ecosystem/dossier`, lastmod: today, changefreq: 'weekly', priority: '0.95' },
    { loc: `${origin}/#/ecosystem/administrators`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
    { loc: `${origin}/#/comparison`, lastmod: today, changefreq: 'weekly', priority: '0.95' },
    { loc: `${origin}/#/pages`, lastmod: today, changefreq: 'daily', priority: '0.85' },
    { loc: `${origin}/#/categories`, lastmod: today, changefreq: 'weekly', priority: '0.8' },
    { loc: `${origin}/#/recent`, lastmod: today, changefreq: 'daily', priority: '0.8' },
    { loc: `${origin}/#/tags`, lastmod: today, changefreq: 'weekly', priority: '0.75' },
    { loc: `${origin}/#/special`, lastmod: today, changefreq: 'weekly', priority: '0.75' },
    { loc: `${origin}/#/privacy`, lastmod: today, changefreq: 'monthly', priority: '0.6' },
    { loc: `${origin}/#/terms`, lastmod: today, changefreq: 'monthly', priority: '0.6' },
  ];

  const seenLocs = new Set(entries.map((e) => e.loc));
  for (const page of pages) {
    if (!page || page.visibility === 'private' || !page.slug) continue;
    const loc = page.slug === 'start' ? `${origin}/` : `${origin}/#/page/${encodeURIComponent(page.slug)}`;
    if (seenLocs.has(loc)) continue;
    seenLocs.add(loc);
    const safeImage =
      typeof page.headerImageUrl === 'string' &&
      /^https:\/\/[^\s"'<>]+$/i.test(page.headerImageUrl.trim())
        ? page.headerImageUrl.trim()
        : undefined;
    entries.push({
      loc,
      lastmod: toIsoDate(page.updatedAt || page.createdAt, today),
      changefreq: page.isCertified ? 'daily' : 'weekly',
      priority: page.isCertified ? '0.9' : '0.8',
      imageUrl: safeImage,
      imageTitle: page.title || page.slug,
    });
  }

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml"',
    '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
  ];

  for (const entry of entries) {
    const escapedLoc = escapeXml(entry.loc);
    lines.push('  <url>');
    lines.push(`    <loc>${escapedLoc}</loc>`);
    lines.push(`    <lastmod>${entry.lastmod}</lastmod>`);
    lines.push(`    <changefreq>${entry.changefreq}</changefreq>`);
    lines.push(`    <priority>${entry.priority}</priority>`);
    lines.push(`    <xhtml:link rel="alternate" hreflang="pt-BR" href="${escapedLoc}" />`);
    lines.push(`    <xhtml:link rel="alternate" hreflang="en" href="${escapedLoc}" />`);
    lines.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${escapedLoc}" />`);
    if (entry.imageUrl) {
      lines.push('    <image:image>');
      lines.push(`      <image:loc>${escapeXml(entry.imageUrl)}</image:loc>`);
      if (entry.imageTitle) {
        lines.push(`      <image:title>${escapeXml(entry.imageTitle.slice(0, 120))}</image:title>`);
      }
      lines.push('    </image:image>');
    }
    lines.push('  </url>');
  }

  lines.push('</urlset>');
  return lines.join('\n') + '\n';
}

export function generateOpenSearchXml(
  config: ResolvedSearchRobotsConfig,
  siteTitle = 'WazzimaGiygg Maker'
): string {
  const origin = normalizeCanonicalOrigin(config.canonicalOrigin);
  const safeTitle = escapeXml((siteTitle || 'WazzimaGiygg Maker').slice(0, 64));
  const safeDesc = escapeXml(config.defaultMetaDescription.slice(0, 200));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">',
    `  <ShortName>${safeTitle}</ShortName>`,
    `  <Description>${safeDesc}</Description>`,
    '  <InputEncoding>UTF-8</InputEncoding>',
    `  <Image height="64" width="64" type="image/png">${escapeXml(`${origin}/assets/aistudio/image_370f9ede_370f9ede.png`)}</Image>`,
    `  <Url type="text/html" method="get" template="${escapeXml(`${origin}/#/pages?q={searchTerms}`)}" />`,
    `  <Url type="application/opensearchdescription+xml" rel="self" template="${escapeXml(`${origin}/opensearch.xml`)}" />`,
    '</OpenSearchDescription>',
    '',
  ].join('\n');
}

export interface SearchCrawlerSimulationResult {
  status: 'allowed' | 'disabled-by-policy' | 'blocked-wayback' | 'blocked-ai' | 'generic-allowed';
  label: string;
  detail: string;
  directive: string;
}

export function simulateSearchCrawler(
  rawInput: string,
  config: ResolvedSearchRobotsConfig
): SearchCrawlerSimulationResult {
  const trimmed = rawInput.trim();
  const isUrl = /^https?:\/\//i.test(trimmed);

  const wayback = detectWaybackRequest(
    isUrl ? { referer: trimmed, url: trimmed } : { userAgent: trimmed }
  );
  if (wayback.blocked) {
    return {
      status: 'blocked-wayback',
      label: 'Bloqueado (Escudo Wayback / Arquivo)',
      detail: wayback.detail || wayback.matchedRule || 'Crawler de arquivo bloqueado (HTTP 403).',
      directive: 'noindex, nofollow, noarchive, nosnippet, noai, noimageai',
    };
  }

  const ai = detectChatbotRequest(
    isUrl ? { referer: trimmed, url: trimmed } : { userAgent: trimmed }
  );
  if (ai.blocked) {
    return {
      status: 'blocked-ai',
      label: 'Bloqueado (Escudo Anti-Chatbot / IA)',
      detail: ai.detail || ai.matchedRule || 'Crawler de IA bloqueado (HTTP 403).',
      directive: 'noindex, nofollow, noarchive, noai, noimageai',
    };
  }

  const lower = trimmed.toLowerCase();
  const matchedSearchBot = SEARCH_ENGINE_ROBOTS.find((bot) =>
    lower.includes(bot.userAgent.toLowerCase())
  );

  if (matchedSearchBot) {
    const allowed = isSearchBotEnabled(matchedSearchBot, config);
    return {
      status: allowed ? 'allowed' : 'disabled-by-policy',
      label: allowed
        ? `Autorizado para indexação (${matchedSearchBot.label})`
        : `Desativado pela política (${matchedSearchBot.label})`,
      detail: allowed
        ? `${matchedSearchBot.provider} pode rastrear rotas públicas e sitemap.xml.`
        : `${matchedSearchBot.label} está desabilitado nas configurações da extensão de robôs de busca.`,
      directive: buildRobotsDirective(config, {
        forceNoIndex: !allowed,
        forceNoFollow: !allowed && !config.followLinks,
      }),
    };
  }

  const genericAllowed = config.extensionEnabled && config.indexingEnabled;
  return {
    status: genericAllowed ? 'generic-allowed' : 'disabled-by-policy',
    label: genericAllowed
      ? 'Permitido pela regra geral (User-agent: *)'
      : 'Indexação geral desativada',
    detail: genericAllowed
      ? `Não correspondeu a nenhum bloqueio de IA/arquivo (${CHATBOT_USER_AGENT_RULES.length} regras ativas).`
      : 'A chave geral de indexação ou a extensão está desativada.',
    directive: buildRobotsDirective(config),
  };
}
