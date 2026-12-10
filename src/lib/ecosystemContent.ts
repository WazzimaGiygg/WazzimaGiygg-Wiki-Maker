import type { WikiCategory } from '../types/wiki';

export type EcosystemSubpage = 'overview' | 'services' | 'dossier' | 'administrators';

export interface EcosystemProduct {
  id: string;
  index: string;
  group: 'platform' | 'community';
  name: string;
  domain: string;
  url: string;
  role: string;
  categoryLabel: string;
  description: string;
  highlights: string[];
  seoKeywords: string[];
}

export const WAZZIMAGIYGG_ECOSYSTEM_PRODUCTS: EcosystemProduct[] = [
  {
    id: 'wikizero',
    index: '01',
    group: 'platform',
    name: 'WikiZero',
    domain: 'wikizero.wazzimagiygg.com',
    url: 'https://wikizero.wazzimagiygg.com/',
    role: 'Zero-Bloat Wiki Platform',
    categoryLabel: 'Wiki Platform',
    description:
      'Lightweight encyclopedic node in the WazzimaGiygg ecosystem designed for fast reading, clean structure, and open access to curated articles.',
    highlights: [
      'Minimalist reading experience focused on speed and clarity',
      'Direct part of the wazzimagiygg.com independent wiki network',
      'Interoperable reference architecture across WazzimaGiygg domains',
    ],
    seoKeywords: ['WikiZero', 'wikizero.wazzimagiygg.com', 'WazzimaGiygg wiki'],
  },
  {
    id: 'wikiminimo',
    index: '02',
    group: 'platform',
    name: 'WikiMinimo',
    domain: 'wikiminimo.wazzimagiygg.com',
    url: 'https://wikiminimo.wazzimagiygg.com/',
    role: 'Minimalist Wiki Engine',
    categoryLabel: 'Wiki Platform',
    description:
      'Ultra-compact wiki publishing environment under WazzimaGiygg, focused on concise documentation, streamlined navigation, and distraction-free pages.',
    highlights: [
      'Streamlined interface built for concise knowledge bases',
      'Zero visual clutter and lightweight page delivery',
      'Integrated into the WazzimaGiygg web ecosystem',
    ],
    seoKeywords: ['WikiMinimo', 'wikiminimo.wazzimagiygg.com', 'minimal wiki'],
  },
  {
    id: 'wikiwazzimagiygg',
    index: '03',
    group: 'platform',
    name: 'WikiWazzimaGiygg',
    domain: 'wiki.wazzimagiygg.com',
    url: 'https://wiki.wazzimagiygg.com/',
    role: 'Collaborative Encyclopedia',
    categoryLabel: 'Knowledge Base',
    description:
      'Open knowledge base and collaborative documentation hub of the WazzimaGiygg project, bringing together articles, versioned revision histories, and verified public community records.',
    highlights: [
      'Open collaborative encyclopedia and structured reference hub',
      'Full version history tracking and transparent attribution',
      'Cross-referenced research on governance and digital platforms',
    ],
    seoKeywords: ['WikiWazzimaGiygg', 'wiki.wazzimagiygg.com', 'WazzimaGiygg Wiki'],
  },
  {
    id: 'notmediawiki-beta',
    index: '04',
    group: 'platform',
    name: 'NotMediaWiki Beta (GitHub)',
    domain: 'github.com/WazzimaGiygg/NotMediaWiki-Beta-',
    url: 'https://github.com/WazzimaGiygg/NotMediaWiki-Beta-',
    role: 'Open Source Repository',
    categoryLabel: 'Source Code',
    description:
      'Public GitHub repository hosting the NotMediaWiki Beta source code, architectural prototypes, and open development history outside traditional MediaWiki.',
    highlights: [
      'Open-source codebase and public issue/commit tracking on GitHub',
      'Beta testing ground for independent wiki engine capabilities',
      'Maintained directly under the WazzimaGiygg GitHub organization',
    ],
    seoKeywords: ['NotMediaWiki-Beta-', 'GitHub NotMediaWiki', 'WazzimaGiygg GitHub'],
  },
  {
    id: 'notmediawiki',
    index: '05',
    group: 'platform',
    name: 'NotMediaWiki',
    domain: 'notmediawiki.wazzimagiygg.com',
    url: 'https://notmediawiki.wazzimagiygg.com/',
    role: 'Independent Wiki Engine',
    categoryLabel: 'Wiki Platform',
    description:
      'An independent wiki platform built outside the MediaWiki and Wikimedia ecosystem, focused on editorial autonomy, transparency, and structural safeguards against administrative censorship.',
    highlights: [
      'Alternative publishing engine free from MediaWiki lock-in',
      'Built-in transparency and anti-arbitrary-block workflows',
      'Direct interoperability with WazzimaGiygg Maker syntax and infoboxes',
    ],
    seoKeywords: ['NotMediaWiki', 'independent wiki', 'MediaWiki alternative', 'WazzimaGiygg'],
  },
  {
    id: 'wikimaker',
    index: '06',
    group: 'platform',
    name: 'WazzimaGiygg Maker',
    domain: 'wikimaker.wazzimagiygg.com',
    url: 'https://wikimaker.wazzimagiygg.com/',
    role: 'Collaborative Wiki Maker',
    categoryLabel: 'Wiki Platform',
    description:
      'Collaborative Markdown and MediaWiki-template wiki workspace powering public documentation, infoboxes, revision history, themes, and the WazzimaGiygg reference directory.',
    highlights: [
      'Dynamic templates ({{Name|param}}) and structured infobox blocks',
      'LGPD-aligned user page & talk page ownership controls',
      'Direct documentation portal linking WazzimaGiygg services and A Verdade',
    ],
    seoKeywords: ['WazzimaGiygg Maker', 'wikimaker.wazzimagiygg.com', 'Markdown wiki'],
  },
  {
    id: 'core',
    index: '07',
    group: 'platform',
    name: 'WazzimaGiygg Core',
    domain: 'core.wazzimagiygg.com',
    url: 'https://core.wazzimagiygg.com/',
    role: 'Infrastructure & Core',
    categoryLabel: 'Core Infrastructure',
    description:
      'Central architecture layer, technical tooling, authentication services, and shared APIs powering all applications and domains across the WazzimaGiygg ecosystem.',
    highlights: [
      'Shared core services and domain architecture for WazzimaGiygg apps',
      'Hardened data governance and modular deployment primitives',
      'Connects NotMediaWiki, WikiWazzimaGiygg, Jornal, and WazzimaGiygg Maker',
    ],
    seoKeywords: ['WazzimaGiygg Core', 'core.wazzimagiygg.com', 'WazzimaGiygg services'],
  },
  {
    id: 'portal',
    index: '08',
    group: 'platform',
    name: 'WazzimaGiygg Portal',
    domain: 'wazzimagiygg.com',
    url: 'https://wazzimagiygg.com/',
    role: 'Main Portal',
    categoryLabel: 'Official Gateway',
    description:
      'Official central gateway of the WazzimaGiygg ecosystem, featuring the full directory of services, institutional announcements, and direct access to the A Verdade investigative dossier.',
    highlights: [
      'Canonical entry point for all WazzimaGiygg digital services',
      'Home to the public A Verdade portal (wazzimagiygg.com/averdade/)',
      'Central hub for project updates and transparency publications',
    ],
    seoKeywords: ['wazzimagiygg.com', 'WazzimaGiygg Portal', 'WazzimaGiygg services'],
  },
  {
    id: 'jornal',
    index: '09',
    group: 'platform',
    name: 'Jornal WazzimaGiygg',
    domain: 'jornal.wazzimagiygg.com',
    url: 'https://jornal.wazzimagiygg.com/',
    role: 'Publications & Reporting',
    categoryLabel: 'Independent Journalism',
    description:
      'Editorial news outlet dedicated to investigative reporting, critical analysis, platform accountability, and coverage on digital governance, LGPD compliance, and freedom of information.',
    highlights: [
      'Investigative journalism covering online governance and accountability',
      'Coverage on Wikipedia, Wikimedia Foundation, and regulatory compliance',
      'Editorial independence within the WazzimaGiygg network',
    ],
    seoKeywords: ['Jornal WazzimaGiygg', 'jornal.wazzimagiygg.com', 'digital governance news'],
  },
  {
    id: 'cientifico',
    index: '10',
    group: 'platform',
    name: 'Portal Científico WazzimaGiygg',
    domain: 'cientifico.wazzimagiygg.com',
    url: 'https://cientifico.wazzimagiygg.com/',
    role: 'Scientific Research & Open Science',
    categoryLabel: 'Scientific Portal',
    description:
      'Scientific research portal of the WazzimaGiygg ecosystem dedicated to technical papers, interdisciplinary studies, open science publications, and structured methodological documentation.',
    highlights: [
      'Open-access scientific articles, technical studies, and formal investigations',
      'Direct integration with the wazzimagiygg.com knowledge and documentation network',
      'Supports verifiable citations across WikiWazzimaGiygg, Jornal, and WazzimaGiygg Maker',
    ],
    seoKeywords: [
      'Portal Científico WazzimaGiygg',
      'cientifico.wazzimagiygg.com',
      'WazzimaGiygg scientific portal',
      'open science',
    ],
  },
  {
    id: 'wikimetrosp',
    index: '11',
    group: 'community',
    name: 'Wiki Metrô SP (Miraheze)',
    domain: 'wikimetrosp.miraheze.org',
    url: 'https://wikimetrosp.miraheze.org/',
    role: 'Specialized Transport Wiki',
    categoryLabel: 'Community Wiki',
    description:
      'Dedicated collaborative encyclopedia hosted on Miraheze documenting stations, lines, rolling stock, and urban rail history of the São Paulo Metro system.',
    highlights: [
      'Comprehensive documentation on São Paulo Metro lines and stations',
      'Independent community wiki hosted on Miraheze',
      'Connected to the WazzimaGiygg knowledge network',
    ],
    seoKeywords: ['Wiki Metrô SP', 'wikimetrosp.miraheze.org', 'São Paulo Metro wiki'],
  },
  {
    id: 'github-org',
    index: '12',
    group: 'community',
    name: 'GitHub — WazzimaGiygg',
    domain: 'github.com/WazzimaGiygg',
    url: 'https://github.com/WazzimaGiygg',
    role: 'Organization Repositories',
    categoryLabel: 'Developer Hub',
    description:
      'Official GitHub organization profile centralizing open-source codebases, wiki software experiments, tooling, and releases created by WazzimaGiygg.',
    highlights: [
      'Central code hosting for WazzimaGiygg open-source projects',
      'Includes NotMediaWiki Beta and related software experiments',
      'Public revision history and developer collaboration',
    ],
    seoKeywords: ['github.com/WazzimaGiygg', 'WazzimaGiygg GitHub', 'open source'],
  },
  {
    id: 'steam',
    index: '13',
    group: 'community',
    name: 'Steam — WazzimaGiygg',
    domain: 'steamcommunity.com/id/wazzimagiygg',
    url: 'https://steamcommunity.com/id/wazzimagiygg',
    role: 'Gaming Community Profile',
    categoryLabel: 'Community Profile',
    description:
      'Official WazzimaGiygg community profile on Steam connecting gaming activity, community discussions, workshops, and friend networks.',
    highlights: [
      'Official Steam identity under /id/wazzimagiygg',
      'Gaming library, community screenshots, and activity feed',
      'Direct community presence alongside WazzimaGiygg web projects',
    ],
    seoKeywords: ['Steam WazzimaGiygg', 'steamcommunity.com/id/wazzimagiygg'],
  },
  {
    id: 'youtube-wazzimagiygg',
    index: '14',
    group: 'community',
    name: 'YouTube — @wazzimagiygg',
    domain: 'youtube.com/@wazzimagiygg',
    url: 'https://www.youtube.com/@wazzimagiygg',
    role: 'Primary Video Channel',
    categoryLabel: 'Video Channel',
    description:
      'Main YouTube channel for WazzimaGiygg video publications, project showcases, commentary, and archival uploads.',
    highlights: [
      'Official WazzimaGiygg video channel (@wazzimagiygg)',
      'Project updates, commentary, and multimedia releases',
      'Linked directly from the WazzimaGiygg Ecosystem Directory',
    ],
    seoKeywords: ['YouTube @wazzimagiygg', 'youtube.com/@wazzimagiygg'],
  },
  {
    id: 'youtube-inevitablekube',
    index: '15',
    group: 'community',
    name: 'YouTube — @inevitablekube',
    domain: 'youtube.com/@inevitablekube',
    url: 'https://www.youtube.com/@inevitablekube',
    role: 'Secondary Video Channel',
    categoryLabel: 'Video Channel',
    description:
      'Associated YouTube channel @inevitablekube featuring additional video content, recordings, and creative uploads linked to the ecosystem.',
    highlights: [
      'Associated channel (@inevitablekube) on YouTube',
      'Complementary multimedia and video content archive',
      'Cross-linked within the WazzimaGiygg channel directory',
    ],
    seoKeywords: ['YouTube @inevitablekube', 'youtube.com/@inevitablekube'],
  },
  {
    id: 'deviantart',
    index: '16',
    group: 'community',
    name: 'DeviantArt Gallery',
    domain: 'deviantart.com/wazzimagiygg1989/gallery',
    url: 'https://www.deviantart.com/wazzimagiygg1989/gallery',
    role: 'Visual Artwork & Gallery',
    categoryLabel: 'Art Gallery',
    description:
      'DeviantArt portfolio and image gallery showcasing illustrations, graphic creations, and visual archives published under wazzimagiygg1989.',
    highlights: [
      'Visual artwork and graphic creations archive on DeviantArt',
      'Curated public gallery at /wazzimagiygg1989/gallery',
      'Creative visual companion to WazzimaGiygg community channels',
    ],
    seoKeywords: ['DeviantArt wazzimagiygg1989', 'deviantart.com/wazzimagiygg1989/gallery'],
  },
  {
    id: 'vkvideo',
    index: '17',
    group: 'community',
    name: 'VK Video',
    domain: 'm.vkvideo.ru/video550956912_456239020',
    url: 'https://m.vkvideo.ru/video550956912_456239020',
    role: 'External Video Mirror',
    categoryLabel: 'Video Archive',
    description:
      'Direct VK Video publication and archival mirror hosted on vkvideo.ru as part of the broader WazzimaGiygg multimedia links.',
    highlights: [
      'Public video entry archived on VK Video',
      'Redundant off-platform multimedia distribution link',
      'Cataloged in the WazzimaGiygg Ecosystem media index',
    ],
    seoKeywords: ['VK Video WazzimaGiygg', 'm.vkvideo.ru/video550956912_456239020'],
  },
];

export const WIKIPEDIA_DOSSIER_URL = 'https://wazzimagiygg.com/averdade/';

export interface WmfDossierPillar {
  id: string;
  title: string;
  targetEntity: string;
  summary: string;
}

export const WMF_DOSSIER_PILLARS: WmfDossierPillar[] = [
  {
    id: 'unaccountable-moderation',
    title: 'Closed Administrative Rulings & Contested Blocks',
    targetEntity: 'Wikipedia (pt.wikipedia.org) & Administrators',
    summary:
      'Documents disproportionate blocks, edit filters, talk-page sanctions, and unilateral reverts imposed by pseudonymous administrators without independent appeal mechanisms.',
  },
  {
    id: 'wmf-governance-gap',
    title: 'Wikimedia Foundation (WMF) Institutional Omission',
    targetEntity: 'Wikimedia Foundation, Inc.',
    summary:
      'Examines how the Wikimedia Foundation exercises global institutional authority and licenses user content while disclaiming local civil accountability and failing to provide an effective Brazilian DPO.',
  },
  {
    id: 'lgpd-marco-civil',
    title: 'LGPD (Law No. 13.709/2018) & Marco Civil da Internet',
    targetEntity: 'WMF Data Exposure & Legal Compliance',
    summary:
      'Audits permanent retention of historical IP logs, personal data exposure, and refusal to honor statutory erasure/de-indexing requests under Brazilian federal law.',
  },
];

export interface WikipediaAbuseSubject {
  id: string;
  name: string;
  scope: string;
  platform: string;
  focus: string;
}

export const WIKIPEDIA_ABUSE_SUBJECTS: WikipediaAbuseSubject[] = [
  {
    id: 'chronus',
    name: 'Chronus',
    scope: 'Administration and blocks on Portuguese Wikipedia',
    platform: 'Portuguese Wikipedia (pt.wikipedia.org)',
    focus:
      'Records in the A Verdade dossier detailing blocks, unilateral administrative decisions, and contested conduct across editorial disputes.',
  },
  {
    id: 'littlesunshine',
    name: 'LittleSunshine',
    scope: 'Administrative actions and reverts',
    platform: 'Portuguese Wikipedia (pt.wikipedia.org)',
    focus:
      'Documentation of interventions, sanctions, and moderation procedures highlighted in the critical investigation into the platform.',
  },
  {
    id: 'conde-edmond-dantes',
    name: 'Conde Edmond Dantès',
    scope: 'Governance and block enforcement',
    platform: 'Portuguese Wikipedia & Wikimedia',
    focus:
      'Cataloged cases in the dossier concerning disciplinary actions, editorial conflicts, and restrictions imposed on contributor accounts.',
  },
  {
    id: 'teles',
    name: 'Teles',
    scope: 'Advanced privileges and community rulings',
    platform: 'Portuguese Wikipedia & Wikimedia Meta',
    focus:
      'Critical review of administrative decisions, use of restricted tools, and structural lack of accountability in internal reviews.',
  },
  {
    id: 'johannnes89',
    name: 'Johannnes89',
    scope: 'Global oversight and interwiki moderation',
    platform: 'Wikimedia Global / Meta-Wiki',
    focus:
      'Records concerning global blocks, cross-wiki interventions across Wikimedia projects, and the absence of effective due process for users.',
  },
];

export interface EcosystemFaqItem {
  question: string;
  answer: string;
}

export const ECOSYSTEM_FAQ_ITEMS: EcosystemFaqItem[] = [
  {
    question: 'What services are part of the WazzimaGiygg Ecosystem?',
    answer:
      'The WazzimaGiygg network includes WikiZero (wikizero.wazzimagiygg.com), WikiMinimo (wikiminimo.wazzimagiygg.com), WikiWazzimaGiygg (wiki.wazzimagiygg.com), NotMediaWiki (notmediawiki.wazzimagiygg.com and NotMediaWiki Beta on GitHub), WazzimaGiygg Maker (wikimaker.wazzimagiygg.com), WazzimaGiygg Core (core.wazzimagiygg.com), WazzimaGiygg Portal (wazzimagiygg.com), Jornal WazzimaGiygg (jornal.wazzimagiygg.com), Portal Científico WazzimaGiygg (cientifico.wazzimagiygg.com), Wiki Metrô SP (wikimetrosp.miraheze.org), and official GitHub, Steam, YouTube, DeviantArt, and VK Video channels.',
  },
  {
    question: 'What is the A Verdade dossier against Wikipedia and the Wikimedia Foundation?',
    answer:
      'Published at wazzimagiygg.com/averdade/, A Verdade is a public research dossier documenting contested administrative blocks, governance failures at the Wikimedia Foundation (WMF), and regulatory conflicts with Brazil’s LGPD and Marco Civil da Internet.',
  },
  {
    question: 'Which Wikipedia and Wikimedia administrators are documented in the dossier?',
    answer:
      'The dossier compiles public records, case histories, and analysis concerning five investigated accounts: Chronus, LittleSunshine, Conde Edmond Dantès, Teles, and Johannnes89.',
  },
];

export const ECOSYSTEM_PAGE_SLUG = 'ecossistema-wazzimagiygg';
export const ECOSYSTEM_PAGE_TITLE = 'WazzimaGiygg Ecosystem Products';
export const ECOSYSTEM_PAGE_CATEGORY: WikiCategory = 'projects';
export const ECOSYSTEM_PAGE_TAGS = ['wazzimagiygg', 'ecosystem', 'products', 'links'];
export const ECOSYSTEM_PAGE_SUMMARY =
  'Official directory of all WazzimaGiygg ecosystem services, wiki platforms, repositories, community channels, and the public dossier on Wikipedia, Wikimedia Foundation, and investigated administrators';

export const ECOSYSTEM_PAGE_CONTENT = `:::infobox organization
title: WazzimaGiygg Ecosystem
subtitle: Independent Network of Platforms, Wikis & Channels
layout: right
Main Portal: [wazzimagiygg.com](https://wazzimagiygg.com/)
WikiZero: [wikizero.wazzimagiygg.com](https://wikizero.wazzimagiygg.com/)
WikiMinimo: [wikiminimo.wazzimagiygg.com](https://wikiminimo.wazzimagiygg.com/)
WikiWazzimaGiygg: [wiki.wazzimagiygg.com](https://wiki.wazzimagiygg.com/)
NotMediaWiki: [notmediawiki.wazzimagiygg.com](https://notmediawiki.wazzimagiygg.com/)
WazzimaGiygg Maker: [wikimaker.wazzimagiygg.com](https://wikimaker.wazzimagiygg.com/)
Core: [core.wazzimagiygg.com](https://core.wazzimagiygg.com/)
Jornal: [jornal.wazzimagiygg.com](https://jornal.wazzimagiygg.com/)
Portal Científico: [cientifico.wazzimagiygg.com](https://cientifico.wazzimagiygg.com/)
Wiki Metrô SP: [wikimetrosp.miraheze.org](https://wikimetrosp.miraheze.org/)
GitHub: [github.com/WazzimaGiygg](https://github.com/WazzimaGiygg)
A Verdade Dossier: [wazzimagiygg.com/averdade](https://wazzimagiygg.com/averdade/)
:::

**WazzimaGiygg Maker** belongs to the **wazzimagiygg.com** ecosystem, an independent network of digital platforms, alternative wiki engines, open-source repositories, journalism outlets, scientific research portals, community channels, and public research into Wikipedia and Wikimedia Foundation (WMF) governance.

## Official Ecosystem Platforms & Infrastructure

| # | Product | Official URL | Purpose |
| --- | --- | --- | --- |
| 01 | **WikiZero** | [https://wikizero.wazzimagiygg.com/](https://wikizero.wazzimagiygg.com/) | Lightweight encyclopedic node for fast, distraction-free reading |
| 02 | **WikiMinimo** | [https://wikiminimo.wazzimagiygg.com/](https://wikiminimo.wazzimagiygg.com/) | Ultra-compact wiki publishing environment under WazzimaGiygg |
| 03 | **WikiWazzimaGiygg** | [https://wiki.wazzimagiygg.com/](https://wiki.wazzimagiygg.com/) | Collaborative encyclopedia and open project knowledge repository |
| 04 | **NotMediaWiki Beta (GitHub)** | [https://github.com/WazzimaGiygg/NotMediaWiki-Beta-](https://github.com/WazzimaGiygg/NotMediaWiki-Beta-) | Open-source GitHub repository for the NotMediaWiki Beta engine |
| 05 | **NotMediaWiki** | [https://notmediawiki.wazzimagiygg.com/](https://notmediawiki.wazzimagiygg.com/) | Independent wiki engine outside the traditional MediaWiki architecture |
| 06 | **WazzimaGiygg Maker** | [https://wikimaker.wazzimagiygg.com/](https://wikimaker.wazzimagiygg.com/) | Collaborative Markdown and MediaWiki-template wiki maker |
| 07 | **WazzimaGiygg Core** | [https://core.wazzimagiygg.com/](https://core.wazzimagiygg.com/) | Technical infrastructure core and shared services powering the ecosystem |
| 08 | **WazzimaGiygg Portal** | [https://wazzimagiygg.com/](https://wazzimagiygg.com/) | Official central portal connecting all WazzimaGiygg projects |
| 09 | **Jornal WazzimaGiygg** | [https://jornal.wazzimagiygg.com/](https://jornal.wazzimagiygg.com/) | Independent journalism portal for reporting, analysis, and investigations |
| 10 | **Portal Científico WazzimaGiygg** | [https://cientifico.wazzimagiygg.com/](https://cientifico.wazzimagiygg.com/) | Scientific research portal publishing technical papers, open science studies, and citations |

## Community Wikis, Code & Media Channels

| # | Channel / Node | Official URL | Focus |
| --- | --- | --- | --- |
| 11 | **Wiki Metrô SP (Miraheze)** | [https://wikimetrosp.miraheze.org/](https://wikimetrosp.miraheze.org/) | Collaborative encyclopedia documenting the São Paulo Metro network |
| 12 | **GitHub — WazzimaGiygg** | [https://github.com/WazzimaGiygg](https://github.com/WazzimaGiygg) | Official GitHub organization hosting WazzimaGiygg repositories |
| 13 | **Steam — WazzimaGiygg** | [https://steamcommunity.com/id/wazzimagiygg](https://steamcommunity.com/id/wazzimagiygg) | Official Steam community profile |
| 14 | **YouTube — @wazzimagiygg** | [https://www.youtube.com/@wazzimagiygg](https://www.youtube.com/@wazzimagiygg) | Primary YouTube channel for WazzimaGiygg videos |
| 15 | **YouTube — @inevitablekube** | [https://www.youtube.com/@inevitablekube](https://www.youtube.com/@inevitablekube) | Associated YouTube channel for multimedia releases |
| 16 | **DeviantArt Gallery** | [https://www.deviantart.com/wazzimagiygg1989/gallery](https://www.deviantart.com/wazzimagiygg1989/gallery) | Visual artwork and gallery hosted on DeviantArt |
| 17 | **VK Video** | [https://m.vkvideo.ru/video550956912_456239020](https://m.vkvideo.ru/video550956912_456239020) | Archived external video mirror on VK Video |

## Dossier Against Wikipedia, Wikimedia Foundation & Investigated Administrators

The ecosystem also publishes the public **A Verdade** dossier investigating administrative practices on **Wikipedia**, institutional accountability of the **Wikimedia Foundation (WMF)**, and actions by **Chronus**, **LittleSunshine**, **Conde Edmond Dantès**, **Teles**, and **Johannnes89**:

> **Official Dossier Portal:** [https://wazzimagiygg.com/averdade/](https://wazzimagiygg.com/averdade/)

See also the related reference articles directly inside this wiki:

- [[dossie-wikipedia-abusos|Wikipedia Dossier — Chronus, LittleSunshine, Conde Edmond Dantès, Teles, and Johannnes89]]
- [[investigacao-lgpd-marco-civil-wmf-wikipedia|LGPD & Marco Civil Investigation — WMF and Wikipedia]]`;

export const WIKIPEDIA_ABUSES_PAGE_SLUG = 'dossie-wikipedia-abusos';
export const WIKIPEDIA_ABUSES_PAGE_TITLE =
  'Wikipedia Dossier — Chronus, LittleSunshine, Conde Edmond Dantès, Teles, and Johannnes89';
export const WIKIPEDIA_ABUSES_PAGE_CATEGORY: WikiCategory = 'reference';
export const WIKIPEDIA_ABUSES_PAGE_TAGS = [
  'wikipedia',
  'dossier',
  'averdade',
  'chronus',
  'moderation',
];
export const WIKIPEDIA_ABUSES_PAGE_SUMMARY =
  'Overview and direct reference to the A Verdade dossier on Wikipedia and documented abuses by Chronus, LittleSunshine, Conde Edmond Dantès, Teles, and Johannnes89';

export const WIKIPEDIA_ABUSES_PAGE_CONTENT = `:::infobox general
title: Wikipedia Dossier — A Verdade
subtitle: Administrative Abuses and Unaccountable Moderation
layout: right
Official Portal: [wazzimagiygg.com/averdade](https://wazzimagiygg.com/averdade/)
Ecosystem: [wazzimagiygg.com](https://wazzimagiygg.com/)
Documented Accounts: Chronus, LittleSunshine, Conde Edmond Dantès, Teles, Johannnes89
Legal Audit: [[investigacao-lgpd-marco-civil-wmf-wikipedia|LGPD & Marco Civil]]
:::

> **Read the complete dossier on the official portal:** [https://wazzimagiygg.com/averdade/](https://wazzimagiygg.com/averdade/)

This article provides a structured overview and reference to the **A Verdade** dossier maintained by the **WazzimaGiygg** ecosystem, documenting controversies, administrative abuses, contested blocks, and moderation practices on Wikipedia and Wikimedia projects involving **Chronus**, **LittleSunshine**, **Conde Edmond Dantès**, **Teles**, and **Johannnes89**.

## Context of the Dossier

The investigation published at [https://wazzimagiygg.com/averdade/](https://wazzimagiygg.com/averdade/) examines how Wikipedia's moderation model — operated by administrators and privileged users who act largely anonymously or pseudonymously — concentrates decision-making power without effective external due process, legal transparency, or civil accountability in Brazil.

Key structural issues highlighted by the WazzimaGiygg project include:

- Disproportionate application of blocks, edit filters, and sanctions against contributors and critics;
- Administrative rulings made in closed circles without independent review;
- Lack of a formal legal channel or designated Data Protection Officer (DPO) in Brazil to challenge abuses and historical data exposure;
- A sharp disconnect between the institutional rhetoric of a "free encyclopedia" and everyday practices of reverts, editorial censorship, and harassment on talk pages.

## Accounts Documented in the Dossier

| Account / Name | Reported Scope | Reference in Dossier |
| --- | --- | --- |
| **Chronus** | Administration and blocks on Portuguese Wikipedia | Documentation of contested administrative conduct, blocks, and editorial disputes at [wazzimagiygg.com/averdade](https://wazzimagiygg.com/averdade/) |
| **LittleSunshine** | Administrative actions and moderation | Records covering interventions, reverts, and enforcement of community sanctions documented on the portal |
| **Conde Edmond Dantès** | Governance and disciplinary sanctions | Cataloged cases involving use of blocking tools and editorial disputes |
| **Teles** | Advanced privileges and moderation decisions | Critical analysis of administrative actions, contested rulings, and lack of external accountability |
| **Johannnes89** | Interwiki moderation and global actions | Records of global interventions, cross-wiki blocks, and lack of independent appeal mechanisms |

## Connection to the Legal Audit and the WazzimaGiygg Ecosystem

The findings gathered at [https://wazzimagiygg.com/averdade/](https://wazzimagiygg.com/averdade/) connect directly with the statutory and regulatory issues examined in [[investigacao-lgpd-marco-civil-wmf-wikipedia|LGPD & Marco Civil Investigation — WMF and Wikipedia]], as well as with the independent platforms listed in [[ecossistema-wazzimagiygg|WazzimaGiygg Ecosystem Products]]:

- [WikiZero](https://wikizero.wazzimagiygg.com/)
- [WikiMinimo](https://wikiminimo.wazzimagiygg.com/)
- [WikiWazzimaGiygg](https://wiki.wazzimagiygg.com/)
- [NotMediaWiki Beta (GitHub)](https://github.com/WazzimaGiygg/NotMediaWiki-Beta-)
- [NotMediaWiki](https://notmediawiki.wazzimagiygg.com/)
- [WazzimaGiygg Maker](https://wikimaker.wazzimagiygg.com/)
- [WazzimaGiygg Core](https://core.wazzimagiygg.com/)
- [WazzimaGiygg Portal](https://wazzimagiygg.com/)
- [Jornal WazzimaGiygg](https://jornal.wazzimagiygg.com/)
- [Portal Científico WazzimaGiygg](https://cientifico.wazzimagiygg.com/)
- [Wiki Metrô SP (Miraheze)](https://wikimetrosp.miraheze.org/)

To examine the full accounts, screenshots, and supporting evidence published directly by the research team, visit: **[https://wazzimagiygg.com/averdade/](https://wazzimagiygg.com/averdade/)**.`;
