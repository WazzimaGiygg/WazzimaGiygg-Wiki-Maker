import { DOSSIER_PAGE_SLUG } from './dossierArticle';
import {
  ECOSYSTEM_FAQ_ITEMS,
  ECOSYSTEM_PAGE_SLUG,
  type EcosystemSubpage,
  WAZZIMAGIYGG_ECOSYSTEM_PRODUCTS,
  WIKIPEDIA_ABUSE_SUBJECTS,
  WIKIPEDIA_ABUSES_PAGE_SLUG,
  WIKIPEDIA_DOSSIER_URL,
  WMF_DOSSIER_PILLARS,
} from './ecosystemContent';
import { LEGAL_GOVERNANCE } from './legalConfig';
import { WIKI_COMPARISON_PAGE_SLUG } from './wikiComparisonContent';
import { formatCategoryDisplayName } from './categoryUtils';
import type { WikiPage, WorkspaceView } from '../types/wiki';
import type { LegalSectionTab } from '../components/LegalComplianceView';
import {
  buildPerEngineMetaDirectives,
  buildRobotsDirective,
  DEFAULT_CANONICAL_ORIGIN,
  DEFAULT_SEARCH_ROBOTS_CONFIG,
  PER_ENGINE_META_NAMES,
  type ResolvedSearchRobotsConfig,
} from './seoSearchEngineConfig';

const DYNAMIC_JSONLD_SCRIPT_ID = 'wazzimagiygg-dynamic-jsonld';

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLdScript(graph: Record<string, unknown>[]): void {
  if (typeof document === 'undefined') return;
  let script = document.getElementById(DYNAMIC_JSONLD_SCRIPT_ID) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = DYNAMIC_JSONLD_SCRIPT_ID;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': graph,
  });
}

function removeMetaTag(attr: 'name' | 'property', key: string): void {
  if (typeof document === 'undefined') return;
  const el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (el) el.remove();
}

function upsertHreflangLink(hreflang: string, href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${hreflang}"]`);
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'alternate');
    link.setAttribute('hreflang', hreflang);
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function resolveCanonicalBaseUrl(canonicalOrigin: string): string {
  const safeOrigin = canonicalOrigin || DEFAULT_CANONICAL_ORIGIN;
  if (typeof window === 'undefined') return `${safeOrigin}/`;
  const { hostname, origin, pathname } = window.location;
  const isLocalOrPreview =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.run.app') ||
    hostname.endsWith('.web.app');
  if (isLocalOrPreview) {
    return `${safeOrigin}/`;
  }
  const normalizedPath = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return `${origin}${normalizedPath}`;
}

function getEcosystemSubpageHash(subpage: EcosystemSubpage): string {
  switch (subpage) {
    case 'services':
      return '#/ecosystem/services';
    case 'dossier':
      return '#/ecosystem/dossier';
    case 'administrators':
      return '#/ecosystem/administrators';
    default:
      return '#/ecosystem';
  }
}

export interface DynamicSeoParams {
  siteTitle: string;
  view: WorkspaceView;
  ecosystemSubpage: EcosystemSubpage;
  legalSection: LegalSectionTab;
  selectedCategorySlug?: string | null;
  activePage: WikiPage | null;
  isBootError: boolean;
  searchRobotsConfig?: ResolvedSearchRobotsConfig;
}

export function applyDynamicSeo({
  siteTitle,
  view,
  ecosystemSubpage,
  legalSection,
  selectedCategorySlug,
  activePage,
  isBootError,
  searchRobotsConfig,
}: DynamicSeoParams): void {
  if (typeof document === 'undefined') return;
  if (
    typeof window !== 'undefined' &&
    (window as unknown as { __WAZZIMA_WAYBACK_BLOCKED__?: { blocked?: boolean } })
      .__WAZZIMA_WAYBACK_BLOCKED__?.blocked
  ) {
    return;
  }

  const robotsConfig = searchRobotsConfig ?? DEFAULT_SEARCH_ROBOTS_CONFIG;
  const CANONICAL_PROD_ORIGIN = robotsConfig.canonicalOrigin || DEFAULT_CANONICAL_ORIGIN;
  const baseUrl = resolveCanonicalBaseUrl(CANONICAL_PROD_ORIGIN);
  const baseKeywords = [
    'WazzimaGiygg',
    'WazzimaGiygg Maker',
    'WazzimaGiygg Ecosystem',
    'WikiZero',
    'WikiMinimo',
    'NotMediaWiki',
    'WikiWazzimaGiygg',
    'Jornal WazzimaGiygg',
    'Portal Científico WazzimaGiygg',
    'cientifico.wazzimagiygg.com',
    'WazzimaGiygg Core',
    'Wiki Metrô SP',
    'wazzimagiygg.com',
    'wazzimagiygg.com/averdade',
  ];

  let nextTitle = `${siteTitle} — Collaborative Markdown Wiki`;
  let nextDesc =
    robotsConfig.defaultMetaDescription ||
    `Create, edit, and organize collaborative Markdown wiki pages, infoboxes, and revision histories in real time with ${siteTitle}.`;
  let nextKeywords = [...baseKeywords];
  let forceNoIndex = false;
  let forceNoFollow = false;
  let canonicalUrl = baseUrl;
  let ogType = 'website';

  const organizationNode: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': 'https://wazzimagiygg.com/#organization',
    name: 'WazzimaGiygg',
    alternateName: 'WazzimaGiygg Ecosystem',
    url: 'https://wazzimagiygg.com/',
    logo: `${CANONICAL_PROD_ORIGIN}/assets/aistudio/image_370f9ede_370f9ede.png`,
    sameAs: [
      ...WAZZIMAGIYGG_ECOSYSTEM_PRODUCTS.map((p) => p.url),
      CANONICAL_PROD_ORIGIN + '/',
      WIKIPEDIA_DOSSIER_URL,
    ],
  };

  const websiteNode: Record<string, unknown> = {
    '@type': 'WebSite',
    '@id': `${CANONICAL_PROD_ORIGIN}/#website`,
    name: siteTitle,
    alternateName: 'WikiMaker',
    url: baseUrl,
    inLanguage: ['en', 'pt-BR'],
    publisher: { '@id': 'https://wazzimagiygg.com/#organization' },
    potentialAction: {
      '@type': 'SearchAction',
      target: `${baseUrl}#/pages?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  const graphNodes: Record<string, unknown>[] = [organizationNode, websiteNode];

  if (isBootError) {
    nextTitle = `Unavailable — ${siteTitle}`;
    forceNoIndex = true;
    forceNoFollow = true;
  } else if (view === 'admin') {
    nextTitle = `Administration Console — ${siteTitle}`;
    forceNoIndex = true;
    forceNoFollow = true;
    canonicalUrl = `${baseUrl}#/admin`;
  } else if (view === 'create') {
    nextTitle = `Create New Page — ${siteTitle}`;
    forceNoIndex = true;
    canonicalUrl = `${baseUrl}#/new`;
  } else if (view === 'import') {
    nextTitle = `Bureaucrat Certified Article Importer — ${siteTitle}`;
    nextDesc = `Bureaucrat-only certified English article importer (Wikipedia excluded) for ${siteTitle}.`;
    forceNoIndex = true;
    forceNoFollow = true;
    canonicalUrl = `${baseUrl}#/import`;
  } else if (view === 'ecosystem') {
    const subpageHash = getEcosystemSubpageHash(ecosystemSubpage);
    canonicalUrl = `${baseUrl}${subpageHash}`;

    const serviceSchemaNodes: Record<string, unknown>[] = WAZZIMAGIYGG_ECOSYSTEM_PRODUCTS.map(
      (product, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'WebApplication',
          name: product.name,
          url: product.url,
          applicationCategory: product.categoryLabel,
          operatingSystem: 'All',
          description: product.description,
          provider: { '@id': 'https://wazzimagiygg.com/#organization' },
        },
      })
    );

    const dossierReportNode: Record<string, unknown> = {
      '@type': 'Report',
      '@id': `${WIKIPEDIA_DOSSIER_URL}#dossier`,
      name: 'A Verdade — Public Dossier Against Wikipedia, Wikimedia Foundation, and Investigated Administrators',
      headline:
        'Public Dossier Against Wikipedia, Wikimedia Foundation (WMF), Chronus, LittleSunshine, Conde Edmond Dantès, Teles, and Johannnes89',
      url: WIKIPEDIA_DOSSIER_URL,
      mainEntityOfPage: `${baseUrl}#/ecosystem/dossier`,
      publisher: { '@id': 'https://wazzimagiygg.com/#organization' },
      description:
        'Public investigation documenting contested administrative blocks, governance opacity at the Wikimedia Foundation (WMF), and LGPD / Marco Civil da Internet concerns on Wikipedia involving Chronus, LittleSunshine, Conde Edmond Dantès, Teles, and Johannnes89.',
      about: [
        { '@type': 'Organization', name: 'Wikimedia Foundation', alternateName: 'WMF' },
        { '@type': 'WebSite', name: 'Wikipedia', url: 'https://pt.wikipedia.org/' },
        ...WIKIPEDIA_ABUSE_SUBJECTS.map((subject) => ({
          '@type': 'Person',
          name: subject.name,
          description: `${subject.scope} (${subject.platform}) — ${subject.focus}`,
        })),
      ],
      hasPart: WMF_DOSSIER_PILLARS.map((pillar) => ({
        '@type': 'CreativeWork',
        name: pillar.title,
        about: pillar.targetEntity,
        description: pillar.summary,
      })),
    };

    const adminsItemListNode: Record<string, unknown> = {
      '@type': 'ItemList',
      '@id': `${baseUrl}#/ecosystem/administrators#list`,
      name: 'Wikipedia & Wikimedia Administrators Investigated in the A Verdade Dossier',
      url: `${baseUrl}#/ecosystem/administrators`,
      numberOfItems: WIKIPEDIA_ABUSE_SUBJECTS.length,
      itemListElement: WIKIPEDIA_ABUSE_SUBJECTS.map((subject, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'Person',
          name: subject.name,
          jobTitle: subject.scope,
          affiliation: subject.platform,
          description: subject.focus,
          url: WIKIPEDIA_DOSSIER_URL,
        },
      })),
    };

    const faqNode: Record<string, unknown> = {
      '@type': 'FAQPage',
      mainEntity: ECOSYSTEM_FAQ_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    };

    let subpageLabel = 'Ecosystem Overview';
    if (ecosystemSubpage === 'services') {
      subpageLabel = 'WazzimaGiygg Services';
      nextTitle = `WazzimaGiygg Services — WikiZero, WikiMinimo, NotMediaWiki, WikiWazzimaGiygg, Jornal, Portal Científico & Core | ${siteTitle}`;
      nextDesc =
        'Explore every service and channel in the WazzimaGiygg ecosystem: WikiZero, WikiMinimo, WikiWazzimaGiygg, NotMediaWiki, WazzimaGiygg Maker, Core, Portal, Jornal, Portal Científico, Wiki Metrô SP, GitHub, Steam, YouTube, DeviantArt, and VK Video.';
      nextKeywords = [
        ...baseKeywords,
        'WazzimaGiygg Services',
        'independent wiki platform',
        'MediaWiki alternative',
        'WazzimaGiygg network',
      ];
    } else if (ecosystemSubpage === 'dossier') {
      subpageLabel = 'Wikipedia & Wikimedia Foundation Dossier';
      nextTitle = `A Verdade Dossier — Wikipedia & Wikimedia Foundation (WMF) Investigation | ${siteTitle}`;
      nextDesc =
        'Read the A Verdade public dossier investigating Wikipedia moderation abuses, Wikimedia Foundation (WMF) institutional omission, LGPD and Marco Civil compliance, and documented administrators.';
      nextKeywords = [
        ...baseKeywords,
        'Wikipedia dossier',
        'Wikimedia Foundation',
        'WMF',
        'A Verdade',
        'LGPD Wikipedia',
        'Marco Civil da Internet Wikimedia',
        'Chronus',
        'LittleSunshine',
        'Conde Edmond Dantès',
        'Teles',
        'Johannnes89',
      ];
    } else if (ecosystemSubpage === 'administrators') {
      subpageLabel = 'Investigated Administrators';
      nextTitle = `Investigated Wikipedia Administrators — Chronus, LittleSunshine, Conde Edmond Dantès, Teles, Johannnes89 | ${siteTitle}`;
      nextDesc =
        'Profiles and dossier index of investigated Wikipedia and Wikimedia administrators: Chronus, LittleSunshine, Conde Edmond Dantès, Teles, and Johannnes89 at wazzimagiygg.com/averdade/.';
      nextKeywords = [
        ...baseKeywords,
        'Chronus Wikipedia',
        'LittleSunshine Wikipedia',
        'Conde Edmond Dantès Wikipedia',
        'Teles Wikipedia',
        'Johannnes89 Wikimedia',
        'Wikipedia administrators dossier',
      ];
    } else {
      nextTitle = `WazzimaGiygg Ecosystem Products & Wikipedia/WMF Dossier — ${siteTitle}`;
      nextDesc =
        'Official directory of WazzimaGiygg services (NotMediaWiki, WikiWazzimaGiygg, Jornal, Core, Portal) and the A Verdade dossier against Wikipedia, Wikimedia Foundation (WMF), and investigated administrators.';
      nextKeywords = [
        ...baseKeywords,
        'Wikipedia dossier',
        'Wikimedia Foundation',
        'Chronus',
        'LittleSunshine',
        'Conde Edmond Dantès',
        'Teles',
        'Johannnes89',
      ];
    }

    const breadcrumbItems: Record<string, unknown>[] = [
      {
        '@type': 'ListItem',
        position: 1,
        name: siteTitle,
        item: baseUrl,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'WazzimaGiygg Ecosystem',
        item: `${baseUrl}#/ecosystem`,
      },
    ];
    if (ecosystemSubpage !== 'overview') {
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: 3,
        name: subpageLabel,
        item: canonicalUrl,
      });
    }

    graphNodes.push(
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#webpage`,
        name: nextTitle,
        description: nextDesc,
        url: canonicalUrl,
        isPartOf: { '@id': `${CANONICAL_PROD_ORIGIN}/#website` },
        about: { '@id': 'https://wazzimagiygg.com/#organization' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
      },
      {
        '@type': 'ItemList',
        '@id': `${baseUrl}#/ecosystem/services#list`,
        name: 'WazzimaGiygg Services & Platforms',
        numberOfItems: serviceSchemaNodes.length,
        itemListElement: serviceSchemaNodes,
      },
      dossierReportNode,
      adminsItemListNode,
      faqNode
    );
  } else if (view === 'legal') {
    canonicalUrl = `${baseUrl}#/${legalSection === 'terms' ? 'terms' : 'privacy'}`;
    nextTitle =
      legalSection === 'terms'
        ? `Terms, Marco Civil & EU Governance — ${siteTitle}`
        : `Privacy Policy, LGPD & European GDPR — ${siteTitle}`;
    nextDesc = `${LEGAL_GOVERNANCE.lgpdLaw}, ${LEGAL_GOVERNANCE.marcoCivilLaw}, ${LEGAL_GOVERNANCE.gdprLaw}, and ${LEGAL_GOVERNANCE.ePrivacyLaw} compliance portal. DPO: ${LEGAL_GOVERNANCE.dpoName}.`;
    nextKeywords = [
      ...baseKeywords,
      'LGPD',
      'Marco Civil da Internet',
      'GDPR',
      'ePrivacy',
      'Privacy Policy',
      'DPO',
    ];
  } else if (view === 'comparison') {
    canonicalUrl = `${baseUrl}#/comparison`;
    nextTitle = `This Wiki vs. Wikimedia Foundation & Competing Wikis — LGPD, Marco Civil & GDPR Compliance | ${siteTitle}`;
    nextDesc = `Side-by-side comparison proving how ${siteTitle} complies with LGPD, Marco Civil da Internet, and EU GDPR/ePrivacy laws while the Wikimedia Foundation (WMF) and commercial wikis fail to comply.`;
    nextKeywords = [
      ...baseKeywords,
      'Wikimedia Foundation LGPD',
      'Wikipedia Marco Civil',
      'Wikipedia GDPR',
      'Wiki comparison',
      'WazzimaGiygg vs Wikipedia',
    ];
    graphNodes.push(
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        name: nextTitle,
        description: nextDesc,
        url: canonicalUrl,
        about: [
          { '@type': 'Organization', name: 'Wikimedia Foundation', alternateName: 'WMF' },
          { '@type': 'WebSite', name: 'Wikipedia' },
        ],
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: siteTitle, item: baseUrl },
          { '@type': 'ListItem', position: 2, name: 'Wiki Comparison', item: canonicalUrl },
        ],
      }
    );
  } else if (view === 'index') {
    canonicalUrl = `${baseUrl}#/pages`;
    nextTitle = `All Wiki Pages — ${siteTitle}`;
    nextDesc = `Browse every collaborative Markdown page published on ${siteTitle}.`;
  } else if (view === 'categories') {
    if (selectedCategorySlug) {
      const catName = formatCategoryDisplayName(selectedCategorySlug);
      canonicalUrl = `${baseUrl}#/category/${selectedCategorySlug}`;
      nextTitle = `Category:${catName} — ${siteTitle}`;
      nextDesc = `Browse all collaborative wiki articles and subcategories filed under Category:${catName} on ${siteTitle}.`;
      graphNodes.push({
        '@type': 'CollectionPage',
        name: `Category:${catName}`,
        description: nextDesc,
        url: canonicalUrl,
      });
    } else {
      canonicalUrl = `${baseUrl}#/categories`;
      nextTitle = `Categories — ${siteTitle}`;
      nextDesc = `Directory of all Wikipedia-style categories and article collections on ${siteTitle}.`;
    }
  } else if (view === 'recent') {
    canonicalUrl = `${baseUrl}#/recent`;
    nextTitle = `Recent Wiki Changes — ${siteTitle}`;
    nextDesc = `Inspect recent collaborative edits and page updates on ${siteTitle}.`;
  } else if (view === 'tags') {
    canonicalUrl = `${baseUrl}#/tags`;
    nextTitle = `Tag Management — ${siteTitle}`;
    nextDesc = `View, filter, and bulk-manage wiki pages by their associated tags on ${siteTitle}.`;
  } else if (view === 'special') {
    canonicalUrl = `${baseUrl}#/special`;
    nextTitle = `Special Pages Hub — ${siteTitle}`;
    nextDesc = `Explore categories and associated articles, manage tags, and browse special maintenance indexes on ${siteTitle}.`;
  } else if (view === 'appearance') {
    canonicalUrl = `${baseUrl}#/appearance`;
    nextTitle = `Appearance Settings — ${siteTitle}`;
    nextDesc = `Switch between Light, Dark, and System color modes on ${siteTitle}.`;
    forceNoIndex = true;
  } else if (view === 'page' && activePage) {
    canonicalUrl = activePage.slug === 'start' ? baseUrl : `${baseUrl}#/page/${activePage.slug}`;
    nextTitle = `${activePage.title} — ${siteTitle}`;
    ogType = 'article';

    const plainExcerpt = activePage.content
      .replace(/:::(?:infobox|predefinicao)[\s\S]*?:::/g, '')
      .replace(/<\/?(?:noinclude|includeonly)>/gi, '')
      .replace(/[#>*_`[\]()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 155);
    if (plainExcerpt) {
      nextDesc = plainExcerpt;
    }

    if (activePage.visibility === 'private') {
      forceNoIndex = true;
      forceNoFollow = true;
    } else {
      nextKeywords = [...baseKeywords, ...activePage.tags];

      const isDossierOrEcosystemPage =
        activePage.slug === ECOSYSTEM_PAGE_SLUG ||
        activePage.slug === WIKIPEDIA_ABUSES_PAGE_SLUG ||
        activePage.slug === DOSSIER_PAGE_SLUG ||
        activePage.slug === WIKI_COMPARISON_PAGE_SLUG;

      if (isDossierOrEcosystemPage) {
        nextKeywords.push(
          'Wikipedia',
          'Wikimedia Foundation',
          'Chronus',
          'LittleSunshine',
          'Conde Edmond Dantès',
          'Teles',
          'Johannnes89'
        );
      }

      graphNodes.push(
        {
          '@type': 'Article',
          headline: activePage.title,
          description: nextDesc,
          url: canonicalUrl,
          author: {
            '@type': 'Person',
            name: activePage.authorName || 'WazzimaGiygg Contributor',
          },
          publisher: { '@id': 'https://wazzimagiygg.com/#organization' },
          keywords: nextKeywords.join(', '),
          ...(isDossierOrEcosystemPage
            ? {
                about: [
                  { '@type': 'Organization', name: 'Wikimedia Foundation' },
                  { '@type': 'WebSite', name: 'Wikipedia' },
                  ...WIKIPEDIA_ABUSE_SUBJECTS.map((s) => ({
                    '@type': 'Person',
                    name: s.name,
                  })),
                ],
              }
            : {}),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: siteTitle, item: baseUrl },
            { '@type': 'ListItem', position: 2, name: activePage.title, item: canonicalUrl },
          ],
        }
      );
    }
  }

  const robotsValue = buildRobotsDirective(robotsConfig, {
    forceNoIndex,
    forceNoFollow,
  });
  const perEngineDirectives = buildPerEngineMetaDirectives(robotsConfig, {
    forceNoIndex,
    forceNoFollow,
  });

  document.title = nextTitle;
  upsertCanonicalLink(canonicalUrl);
  upsertHreflangLink('pt-BR', canonicalUrl);
  upsertHreflangLink('pt', canonicalUrl);
  upsertHreflangLink('en', canonicalUrl);
  upsertHreflangLink('x-default', canonicalUrl);

  upsertMetaTag('name', 'description', nextDesc);
  upsertMetaTag('name', 'keywords', Array.from(new Set(nextKeywords)).join(', '));
  upsertMetaTag('name', 'robots', robotsValue);
  for (const botMetaName of PER_ENGINE_META_NAMES) {
    upsertMetaTag('name', botMetaName, perEngineDirectives[botMetaName]);
  }

  if (robotsConfig.googleVerification) {
    upsertMetaTag('name', 'google-site-verification', robotsConfig.googleVerification);
  } else {
    removeMetaTag('name', 'google-site-verification');
  }
  if (robotsConfig.bingVerification) {
    upsertMetaTag('name', 'msvalidate.01', robotsConfig.bingVerification);
  } else {
    removeMetaTag('name', 'msvalidate.01');
  }
  if (robotsConfig.yandexVerification) {
    upsertMetaTag('name', 'yandex-verification', robotsConfig.yandexVerification);
  } else {
    removeMetaTag('name', 'yandex-verification');
  }

  upsertMetaTag('property', 'og:type', ogType);
  upsertMetaTag('property', 'og:locale', robotsConfig.primaryLocale);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:title', nextTitle);
  upsertMetaTag('property', 'og:description', nextDesc);
  upsertMetaTag('property', 'og:image:alt', nextTitle);
  upsertMetaTag('name', 'twitter:title', nextTitle);
  upsertMetaTag('name', 'twitter:description', nextDesc);
  upsertMetaTag('name', 'twitter:image:alt', nextTitle);

  if (ogType === 'article' && activePage) {
    const toIso = (raw: unknown): string => {
      if (!raw) return '';
      if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
        return raw.toISOString();
      }
      if (
        typeof raw === 'object' &&
        'toDate' in raw &&
        typeof (raw as { toDate?: unknown }).toDate === 'function'
      ) {
        const d = (raw as { toDate: () => Date }).toDate();
        if (d instanceof Date && !Number.isNaN(d.getTime())) return d.toISOString();
      }
      if (typeof raw === 'string') {
        const parsed = new Date(raw);
        if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
      }
      return '';
    };
    const publishedIso = toIso(activePage.createdAt);
    const modifiedIso = toIso(activePage.updatedAt);
    if (publishedIso) {
      upsertMetaTag('property', 'article:published_time', publishedIso);
    } else {
      removeMetaTag('property', 'article:published_time');
    }
    if (modifiedIso) {
      upsertMetaTag('property', 'article:modified_time', modifiedIso);
    } else {
      removeMetaTag('property', 'article:modified_time');
    }
    if (activePage.category) {
      upsertMetaTag('property', 'article:section', activePage.category);
    } else {
      removeMetaTag('property', 'article:section');
    }
  } else {
    removeMetaTag('property', 'article:published_time');
    removeMetaTag('property', 'article:modified_time');
    removeMetaTag('property', 'article:section');
  }

  upsertJsonLdScript(graphNodes);
}
