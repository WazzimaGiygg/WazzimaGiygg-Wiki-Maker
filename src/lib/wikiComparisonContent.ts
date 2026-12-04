import type { WikiCategory } from '../types/wiki';

export type ComparisonStatus = 'compliant' | 'non-compliant' | 'partial';

export interface WikiComparisonRow {
  id: string;
  dimension: string;
  legalBasis: string;
  thisWikiStatus: ComparisonStatus;
  thisWikiSummary: string;
  wmfStatus: ComparisonStatus;
  wmfSummary: string;
  competitorsStatus: ComparisonStatus;
  competitorsSummary: string;
}

export interface WikiComparisonSummaryCard {
  id: 'this-wiki' | 'wmf' | 'competitors';
  label: string;
  title: string;
  verdict: string;
  points: string[];
}

export const WIKI_COMPARISON_PAGE_SLUG = 'comparativo-wikis-conformidade-legal';
export const WIKI_COMPARISON_PAGE_TITLE =
  'WazzimaGiygg Maker vs. Competing Wikis — Statutory Compliance & Wikimedia Foundation Audit';
export const WIKI_COMPARISON_PAGE_CATEGORY: WikiCategory = 'reference';
export const WIKI_COMPARISON_PAGE_TAGS = [
  'lgpd',
  'marco-civil',
  'gdpr',
  'wikimedia-foundation',
  'comparativo',
];
export const WIKI_COMPARISON_PAGE_SUMMARY =
  'Detailed comparison showing how WazzimaGiygg Maker respects LGPD, Marco Civil da Internet, and European GDPR/ePrivacy rules while the Wikimedia Foundation and competing wikis fail to comply.';

export const WIKI_COMPARISON_SUMMARY_CARDS: WikiComparisonSummaryCard[] = [
  {
    id: 'this-wiki',
    label: 'This Wiki · Statutory Compliance',
    title: 'WazzimaGiygg Maker',
    verdict: 'Respects Brazilian (LGPD & Marco Civil) and European (GDPR & ePrivacy) law by design',
    points: [
      'Formally designated Controller & DPO with direct Portuguese and English response channels.',
      'Zero public IP exposure in edit histories and real erasure/anonymization via self-service portal.',
      'Zero advertising cookies, third-party trackers, or dark patterns; pre-extension Wayback & AI crawler protection.',
    ],
  },
  {
    id: 'wmf',
    label: 'Non-Compliant · Regulatory Deficit',
    title: 'Wikipedia & Wikimedia Foundation (WMF)',
    verdict: 'Accumulates documented non-compliance under LGPD, Marco Civil, and governance duties',
    points: [
      'No DPO designated for Brazil (violates Art. 41 LGPD & ANPD Res. 18/2024), despite appointing Bird & Bird for EU/UK.',
      'Purges internal IP logs at 90 days instead of the mandatory 180 days (violates Art. 15 Marco Civil da Internet).',
      'Keeps decades of public historical IP addresses exposed and replaces Art. 18 LGPD / Art. 17 GDPR erasure with account renaming ("Vanishing").',
    ],
  },
  {
    id: 'competitors',
    label: 'Commercial Farms & Legacy Engines',
    title: 'Competing Wikis (Fandom, Miraheze & MediaWiki Farms)',
    verdict: 'Exposed to tracker bloat, legacy IP leaks, or opaque cross-border enforcement',
    points: [
      'Commercial wiki hosts inject third-party ad-tech scripts and multi-vendor cookie walls that strain GDPR/ePrivacy consent rules.',
      'Legacy MediaWiki configurations frequently retain historical unmasked IPs and restrict full contribution erasure.',
      'Unilateral shutdowns, opaque monetization lock-in, and slow or non-existent Brazilian legal/DPO channels.',
    ],
  },
];

export const WIKI_COMPARISON_DIMENSIONS: WikiComparisonRow[] = [
  {
    id: 'dpo-jurisdiction',
    dimension: 'Data Protection Officer (DPO) & Local Accountability',
    legalBasis: 'LGPD Art. 41 · ANPD Res. 18/2024 · GDPR Art. 37 · Marco Civil Art. 11',
    thisWikiStatus: 'compliant',
    thisWikiSummary:
      'Publicly designates Controller & DPO in Brazil with direct email, formal in-app request queue, and local accountability without Letters Rogatory evasion.',
    wmfStatus: 'non-compliant',
    wmfSummary:
      'Appoints no Brazilian DPO (only generic privacy@wikimedia.org in California) and lacks CNPJ/legal representation in Brazil, forcing judicial Letters Rogatory—despite appointing Bird & Bird in the EU/UK.',
    competitorsStatus: 'partial',
    competitorsSummary:
      'Foreign wiki farms rarely maintain a formal Brazilian DPO or local legal representative under Art. 41 LGPD and Art. 11 Marco Civil.',
  },
  {
    id: 'ip-privacy',
    dimension: 'Public IP Address Exposure & Historical Backlog',
    legalBasis: 'LGPD Arts. 6 (III, VII) & 46 · GDPR Arts. 5(1)(c)/(f) & 25 (Privacy by Design)',
    thisWikiStatus: 'compliant',
    thisWikiSummary:
      'Authenticated-only editing with zero public IP recording in revision histories, comments, or logs; private account emails remain strictly isolated.',
    wmfStatus: 'non-compliant',
    wmfSummary:
      'Exposed editor IPv4/IPv6 addresses publicly for over two decades; prospective IP Masking leaves the indexed legacy archive scraped and searchable.',
    competitorsStatus: 'non-compliant',
    competitorsSummary:
      'Standard MediaWiki installs and legacy wikis historically publish raw editor IPs unless heavily customized and retroactively scrubbed.',
  },
  {
    id: 'erasure-right',
    dimension: 'Right to Erasure & Genuine Anonymization',
    legalBasis: 'LGPD Art. 18 (III, IV, VI) · GDPR Art. 17 (Right to be Forgotten)',
    thisWikiStatus: 'compliant',
    thisWikiSummary:
      'Provides self-service JSON portability plus an in-app Art. 18 LGPD / Art. 17 GDPR erasure & anonymization queue executed with an immutable audit log.',
    wmfStatus: 'non-compliant',
    wmfSummary:
      'Offers only "Vanishing" (renaming username while keeping all edits, talk-page signatures, and metadata public) and subordinates Oversight to volunteer filters under CC-BY-SA.',
    competitorsStatus: 'partial',
    competitorsSummary:
      'Most competing wikis lock contribution histories behind open-license immutability clauses, refusing full erasure of talk-page traces.',
  },
  {
    id: 'access-logs',
    dimension: 'Mandatory Access Log Retention Window',
    legalBasis: 'Marco Civil da Internet Art. 15 (180 days) · GDPR Art. 5(1)(e)',
    thisWikiStatus: 'compliant',
    thisWikiSummary:
      'Follows the 6-month (180-day) statutory confidential retention framework under Brazilian law with clear audit boundaries.',
    wmfStatus: 'non-compliant',
    wmfSummary:
      'Enforces a global 90-day purge policy for internal IP and technical logs, falling short of the mandatory 180-day duty under Art. 15 of the Marco Civil.',
    competitorsStatus: 'partial',
    competitorsSummary:
      'Retention policies vary arbitrarily by foreign hosting jurisdiction (30–90 days or indefinite), ignoring Art. 15 Marco Civil duties.',
  },
  {
    id: 'minors',
    dimension: 'Protection of Children & Adolescents',
    legalBasis: 'LGPD Art. 14 · ECA (Law 8.069/1990) · GDPR Art. 8',
    thisWikiStatus: 'compliant',
    thisWikiSummary:
      'Requires verified authentication, prevents anonymous IP leaks of minors, and enforces strict PII isolation with fast DPO takedown.',
    wmfStatus: 'non-compliant',
    wmfSummary:
      'No age controls during open editing or signup; decades of unauthenticated minor contributors remain exposed via public historical IP logs.',
    competitorsStatus: 'partial',
    competitorsSummary:
      'Open-edit wikis without authenticated-only attribution risk collecting and surfacing identifiers of under-age contributors.',
  },
  {
    id: 'cookies-tracking',
    dimension: 'Cookies, Trackers & Advertising Surveillance',
    legalBasis: 'ePrivacy Directive Art. 5(3) · GDPR Art. 6(1) & Art. 7 · LGPD Art. 7',
    thisWikiStatus: 'compliant',
    thisWikiSummary:
      'Uses zero advertising cookies, zero behavioral trackers, and zero third-party ad brokers—strictly essential auth and local theme storage only.',
    wmfStatus: 'partial',
    wmfSummary:
      'Avoids commercial ads, yet exposes public contribution telemetry and relies on third-party/external scraping surfaces without pre-boot archive blocking.',
    competitorsStatus: 'non-compliant',
    competitorsSummary:
      'Commercial platforms such as Fandom load heavy programmatic advertising stacks, dozens of third-party tracking vendors, and intrusive consent banners.',
  },
  {
    id: 'international-transfers',
    dimension: 'International Transfer Transparency & Safeguards',
    legalBasis: 'LGPD Art. 33 · ANPD Res. 19/2024 · GDPR Chapter V (Arts. 44–49)',
    thisWikiStatus: 'compliant',
    thisWikiSummary:
      'Publishes explicit cloud infrastructure context, SCC/contractual safeguard posture, and Portuguese/English DPO contact channels.',
    wmfStatus: 'non-compliant',
    wmfSummary:
      'Continuously transfers Brazilian user data to US servers without publishing ANPD Res. 19/2024 disclosures or specific local contractual safeguards.',
    competitorsStatus: 'partial',
    competitorsSummary:
      'Frequently rely on generic English-only privacy policies lacking ANPD Resolution 19/2024 Brazilian Portuguese specifics.',
  },
  {
    id: 'governance-appeals',
    dimension: 'Moderation Transparency & Legal Due Process',
    legalBasis: 'Marco Civil Arts. 2, 19 & 21 · GDPR Art. 22 · EU DSA Transparency',
    thisWikiStatus: 'compliant',
    thisWikiSummary:
      'Maintains transparent revision diffs, named administrative actions, sockpuppet verification safeguards, and direct notice-and-takedown appeal channels.',
    wmfStatus: 'non-compliant',
    wmfSummary:
      'Delegates CheckUser surveillance and punitive blocks to pseudonymous volunteers in closed circles without binding due process or civil liability.',
    competitorsStatus: 'partial',
    competitorsSummary:
      'Mixed moderation models where cross-wiki stewards or corporate staff can lock wikis unilaterally with limited statutory appeal transparency.',
  },
  {
    id: 'archive-ai-shield',
    dimension: 'Pre-Extension Anti-Wayback & Anti-AI Scraper Shield',
    legalBasis: 'LGPD Art. 46 · GDPR Art. 32 (Integrity & Prevention)',
    thisWikiStatus: 'compliant',
    thisWikiSummary:
      'Enforces HTTP 403, noarchive/noai headers, robots.txt, and synchronous pre-extension client shields against Wayback Machine and AI crawlers.',
    wmfStatus: 'non-compliant',
    wmfSummary:
      'Openly crawled and mirrored by AI datasets, Common Crawl, and Wayback snapshots, amplifying permanent personal data proliferation.',
    competitorsStatus: 'non-compliant',
    competitorsSummary:
      'Most competing wiki hosts serve public dumps directly to AI training scrapers and archive crawlers without opt-out barriers.',
  },
];

export const WIKI_COMPARISON_PAGE_CONTENT = `:::infobox organization
title: WazzimaGiygg Maker vs. Competing Wikis
subtitle: Legal, Privacy & Governance Comparison
layout: right
Frameworks Respected: LGPD (13.709/2018), Marco Civil (12.965/2014), GDPR (EU 2016/679), ePrivacy
This Wiki: Full Statutory Compliance by Design
Wikimedia Foundation: Documented Non-Compliance (DPO, IPs, Retention, Erasure)
Competing Farms: Ad Trackers, Legacy IP Exposure, Vendor Lock-In
Audit Source: [[investigacao-lgpd-marco-civil-wmf-wikipedia|LGPD & Marco Civil Audit]]
:::

**WazzimaGiygg Maker** was engineered from the ground up to prove that an open, collaborative Markdown wiki can empower communities **while strictly obeying Brazilian and European digital laws** — specifically the **LGPD (Law No. 13.709/2018)**, the **Marco Civil da Internet (Law No. 12.965/2014)**, the **Child and Adolescent Statute (ECA — Law No. 8.069/1990)**, and the **European Union GDPR (Regulation (EU) 2016/679) & ePrivacy Directive (2002/58/EC)**.

By contrast, institutional audits documented in [[investigacao-lgpd-marco-civil-wmf-wikipedia|LGPD & Marco Civil Investigation — WMF and Wikipedia]] and [[dossie-wikipedia-abusos|A Verdade]] demonstrate that the **Wikimedia Foundation (WMF)** fails to comply with multiple mandatory statutory duties, while commercial competing wiki hosts introduce advertising surveillance and legal opacity.

## Side-by-Side Compliance Matrix

| Legal / Technical Dimension | Statutory Basis | WazzimaGiygg Maker (This Wiki) | Wikipedia / Wikimedia Foundation (WMF) | Other Competing Wikis (Fandom, Miraheze, MediaWiki) |
| --- | --- | --- | --- | --- |
| **DPO & Local Representation** | LGPD Art. 41, ANPD Res. 18/2024, GDPR Art. 37, MCI Art. 11 | **Compliant**: Public Controller & DPO with direct contact and in-app queue | **Non-compliant**: No Brazilian DPO (only generic US email) and no CNPJ/local agent | **Partial / Non-compliant**: Rarely designate a Brazilian DPO |
| **Public IP Exposure** | LGPD Arts. 6 & 46, GDPR Arts. 5 & 25 | **Compliant**: Authenticated edits only; zero public IPs recorded | **Non-compliant**: Decades of indexed public IP history remain exposed | **Non-compliant**: Legacy MediaWiki hosts often leak historical IPs |
| **Right to Erasure & Anonymization** | LGPD Art. 18, GDPR Art. 17 | **Compliant**: Real PII anonymization/purge with immutable audit trail | **Non-compliant**: "Vanishing" only renames accounts; talks & diffs stay public | **Partial**: Often block deletion citing CC-BY-SA immutability |
| **Access Log Retention** | Marco Civil Art. 15 (180 days), GDPR Art. 5(1)(e) | **Compliant**: Aligned with the 6-month (180-day) legal retention standard | **Non-compliant**: Destroys internal logs after 90 days | **Partial**: Arbitrary foreign retention windows |
| **Minor Protection** | LGPD Art. 14, ECA, GDPR Art. 8 | **Compliant**: Account verification & zero anonymous minor IP exposure | **Non-compliant**: No age checks; minor IPs exposed in legacy histories | **Partial**: Open editing exposes under-age contributors |
| **Cookies & Trackers** | ePrivacy Art. 5(3), GDPR Arts. 6–7, LGPD Art. 7 | **Compliant**: Zero ad trackers; strictly necessary auth & theme storage | **Partial**: Ad-free, but permits third-party scraping and archive leaks | **Non-compliant**: Heavy programmatic ad-tech stacks & dark patterns |
| **International Transfers** | LGPD Art. 33, ANPD Res. 19/2024, GDPR Ch. V | **Compliant**: Transparent disclosures & contractual safeguard notice | **Non-compliant**: US transfers without published ANPD Res. 19/2024 guarantees | **Partial**: English-only generic policies |
| **Anti-Archive & AI Crawler Guard** | LGPD Art. 46, GDPR Art. 32 | **Compliant**: Pre-extension HTTP 403 shield against Wayback & AI bots | **Non-compliant**: Openly archived & scraped across external AI datasets | **Non-compliant**: No pre-boot anti-Wayback or anti-AI defenses |

## Why the Wikimedia Foundation Fails Current Laws

1. **Asymmetric Compliance Between Europe and Brazil (LGPD Art. 41)**: While WMF appointed the law firm Bird & Bird as its GDPR representative in the European Economic Area and United Kingdom, it refused to appoint a Data Protection Officer (DPO) or local legal representative in Brazil, obstructing Brazilian citizens and the **ANPD**.
2. **Violation of the Marco Civil Retention Mandate (Art. 15)**: WMF's global 90-day log purge destroys technical access records in half the 6-month (180-day) timeframe required by Brazilian federal law, hindering judicial inquiries.
3. **Permanent Historical IP Exposure (LGPD Arts. 6 & 46; GDPR Art. 25)**: Prospective Temporary Accounts ("IP Masking") do not retroactively scrub decades of public IPv4/IPv6 addresses belonging to regular citizens and minors, leaving them vulnerable to automated scraping and re-identification.
4. **Refusal of Genuine Erasure (LGPD Art. 18; GDPR Art. 17)**: Subordinating statutory deletion rights to volunteer Oversight filters and "Vanishing" account renames reverses the legal hierarchy by placing private licensing terms above mandatory public-order statutes.

## How This Wiki Protects Users Under LGPD, Marco Civil & GDPR

- **Privacy & Data Protection by Design (GDPR Art. 25 / LGPD Art. 46)**: Private emails and user records are stored strictly inside owner-and-admin isolated database paths and are never exposed in article infoboxes, diffs, or public revision feeds.
- **Self-Service Portability & Real Erasure (GDPR Arts. 17 & 20 / LGPD Art. 18)**: Any signed-in collaborator can download a full JSON portability archive or submit a formal anonymization, purge, access, or rectification request directly to the DPO queue, with statutory **15-day (LGPD) / 1-month (GDPR)** timelines.
- **No Surveillance Cookies (ePrivacy Art. 5(3))**: Only strictly necessary authentication tokens and user-chosen theme preferences are stored locally — zero third-party advertising networks or cross-site trackers.
- **Transparent Governance & Appeal Channels (Marco Civil Arts. 19 & 21 / GDPR Art. 22)**: Every administrative block, speedy deletion, or sockpuppet review provides explicit attribution, discussion-page notice, and human review via the DPO and Bureaucracy console.

## Related Documentation

- [[investigacao-lgpd-marco-civil-wmf-wikipedia|LGPD & Marco Civil Investigation — WMF and Wikipedia]]
- [[dossie-wikipedia-abusos|Wikipedia Dossier — Chronus, LittleSunshine, Conde Edmond Dantès, Teles, and Johannnes89]]
- [[ecossistema-wazzimagiygg|WazzimaGiygg Ecosystem Products]]
- Official external dossier: [https://wazzimagiygg.com/averdade/](https://wazzimagiygg.com/averdade/)`;
