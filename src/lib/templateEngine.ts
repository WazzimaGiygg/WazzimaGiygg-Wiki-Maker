import type { WikiPage } from '../types/wiki';
import {
  buildEditDiffHash,
  buildPageDiffHash,
  buildPageHistoryHash,
  buildPageInspectHash,
} from './diffLinks';
import { serializeInfoboxBlock, toWikiSlug, type InfoboxField, type InfoboxType } from './markdownUtils';

export type TemplateBlockVariant =
  | 'info'
  | 'warning'
  | 'alert'
  | 'success'
  | 'stub'
  | 'wip'
  | 'disambiguation'
  | 'navigation'
  | 'quote'
  | 'ecosystem';

export interface WikiTemplateParamSpec {
  key: string;
  label: string;
  placeholder: string;
  defaultValue?: string;
  required?: boolean;
}

export interface WikiTemplateCatalogItem {
  id: string;
  name: string;
  aliases: string[];
  category: 'notices' | 'navigation' | 'infobox' | 'ecosystem';
  language?: 'pt' | 'en';
  description: string;
  exampleSnippet: string;
  params: WikiTemplateParamSpec[];
}

export const WIKI_TEMPLATE_CATALOG: WikiTemplateCatalogItem[] = [
  {
    id: 'aviso',
    name: 'Ambox / Editorial Notice',
    aliases: ['aviso', 'ambox', 'notice', 'alerta', 'nota'],
    category: 'notices',
    description:
      'MediaWiki-style editorial notice box (Ambox) for alerts, reviews, notes, or verifications.',
    exampleSnippet:
      '{{Notice|type=warning|title=Under Review|text=The information in this section is undergoing collaborative verification.}}',
    params: [
      {
        key: 'type',
        label: 'Type (note, warning, alert, success)',
        placeholder: 'note',
        defaultValue: 'warning',
      },
      {
        key: 'title',
        label: 'Notice title',
        placeholder: 'Under Review',
        defaultValue: 'Editorial Notice',
      },
      {
        key: 'text',
        label: 'Message',
        placeholder: 'Describe the reason for the notice...',
        defaultValue: 'This section is currently under collaborative review.',
        required: true,
      },
    ],
  },
  {
    id: 'boas-vindas',
    name: 'Welcome',
    aliases: ['boas-vindas', 'boas vindas', 'welcome'],
    category: 'notices',
    language: 'en',
    description:
      'Welcome banner for new contributors and discussion pages with a direct link to the WikiMaker Usage Rules.',
    exampleSnippet:
      '{{Welcome|contributor=New Collaborator|topic=WazzimaGiygg Maker}}',
    params: [
      {
        key: 'contributor',
        label: 'Contributor name',
        placeholder: 'Collaborator',
        defaultValue: 'Collaborator',
      },
      {
        key: 'topic',
        label: 'Project or topic',
        placeholder: 'WazzimaGiygg Maker',
        defaultValue: 'WazzimaGiygg Maker',
      },
    ],
  },
  {
    id: 'esboco',
    name: 'Article Stub',
    aliases: ['esboco', 'stub'],
    category: 'notices',
    description:
      'Marks an article as a stub in MediaWiki style, inviting collaborators to expand the content.',
    exampleSnippet: '{{Stub|Digital Governance}}',
    params: [
      {
        key: '1',
        label: 'Subject or topic area (optional)',
        placeholder: 'Technology',
        defaultValue: 'Wiki Documentation',
      },
    ],
  },
  {
    id: 'em-construcao',
    name: 'Work in Progress',
    aliases: ['em construcao', 'wip', 'construcao', 'manutencao'],
    category: 'notices',
    description:
      'Informs readers that the page is under active editing and may undergo structural changes soon.',
    exampleSnippet: '{{Under construction|Expected completion: this week.}}',
    params: [
      {
        key: '1',
        label: 'Additional note (optional)',
        placeholder: 'Estimated completion or editing context...',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'carece-de-fontes',
    name: 'Sources Needed',
    aliases: ['carece de fontes', 'sem fontes', 'citation needed', 'fonte', 'cn'],
    category: 'notices',
    description:
      'When used alone on a line (or with a date), renders a maintenance banner; inline inside text, inserts ^[citation needed]^.',
    exampleSnippet: '{{Citation needed|date=November 2026}}',
    params: [
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'desambiguacao',
    name: 'Disambiguation Hatnote',
    aliases: ['desambiguacao', 'desambig', 'disambig', 'disambiguation'],
    category: 'notices',
    description:
      'Standard disambiguation page notice listing distinct meanings for the same term.',
    exampleSnippet: '{{Disambiguation|WazzimaGiygg}}',
    params: [
      {
        key: '1',
        label: 'Ambiguous term',
        placeholder: 'Term or acronym',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'eliminacao-rapida',
    name: 'Speedy Delete',
    aliases: ['eliminacao rapida', 'er', 'speedy delete', 'speedy deletion', 'db', 'delete'],
    category: 'notices',
    language: 'en',
    description:
      'Nominates an article for speedy deletion and automatically sends an alert to the author’s discussion page on save.',
    exampleSnippet:
      '{{Speedy delete|reason=Test page or lacking minimal encyclopedic content|rule=G1}}',
    params: [
      {
        key: 'reason',
        label: 'Reason for speedy deletion',
        placeholder: 'Describe the criterion or justification...',
        defaultValue: 'Inappropriate content, test page, or outside wiki editorial scope.',
        required: true,
      },
      {
        key: 'rule',
        label: 'Rule / Criterion (optional)',
        placeholder: 'G1',
        defaultValue: 'G1',
      },
      {
        key: 'by',
        label: 'Nominator (optional)',
        placeholder: 'Your collaborator name',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'bloqueio',
    name: 'Account Block',
    aliases: ['bloqueio', 'bloqueado', 'block', 'blocked', 'user blocked'],
    category: 'notices',
    language: 'en',
    description:
      'Administrative account block notice automatically inserted on the blocked collaborator’s personal page.',
    exampleSnippet:
      '{{Block|reason=Repeated violation of editorial policies|admin=Administration|duration=Indefinite}}',
    params: [
      {
        key: 'reason',
        label: 'Block reason',
        placeholder: 'Describe the administrative reason...',
        defaultValue: 'Violation of editorial or conduct rules.',
        required: true,
      },
      {
        key: 'admin',
        label: 'Responsible administrator',
        placeholder: 'Administration',
        defaultValue: 'Administration',
      },
      {
        key: 'duration',
        label: 'Duration',
        placeholder: 'Indefinite',
        defaultValue: 'Indefinite',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: '2026-11-25',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'sem-referencias',
    name: 'Unreferenced',
    aliases: [
      'sem referencias',
      'mais notas',
      'unreferenced',
      'refimprove',
      'more citations needed',
    ],
    category: 'notices',
    language: 'en',
    description:
      'Classic Wikipedia banner indicating that the article or section does not cite reliable independent sources.',
    exampleSnippet: '{{Unreferenced|date=November 2026}}',
    params: [
      {
        key: 'section',
        label: 'Section or scope (optional)',
        placeholder: 'This article',
        defaultValue: '',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'reciclagem',
    name: 'Copyedit & Cleanup',
    aliases: ['reciclagem', 'wikificacao', 'wikificar', 'contextualizar', 'revisao', 'copyedit'],
    category: 'notices',
    language: 'en',
    description:
      'Wikipedia template for articles requiring cleanup, wikification, context, or stylistic copy editing.',
    exampleSnippet:
      '{{Copyedit|reason=Organize sections, add internal links, and format references.|date=November 2026}}',
    params: [
      {
        key: 'reason',
        label: 'What needs cleanup',
        placeholder: 'Describe style or structural improvements...',
        defaultValue: 'Organize sections, add internal links, and standardize encyclopedic style.',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'parcial',
    name: 'POV / Partiality',
    aliases: ['parcial', 'imparcialidade', 'controverso', 'ponto de vista'],
    category: 'notices',
    language: 'en',
    description:
      'Signals that the neutrality or impartial point of view of the article is disputed on the talk page.',
    exampleSnippet:
      '{{POV|section=Critical reception|reason=Needs balance between primary sources and divergent viewpoints.}}',
    params: [
      {
        key: 'reason',
        label: 'Reason for dispute',
        placeholder: 'Explain the neutrality concern...',
        defaultValue: 'The neutrality of this passage is currently under discussion on the talk page.',
      },
      {
        key: 'section',
        label: 'Section (optional)',
        placeholder: 'History',
        defaultValue: '',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'desatualizado',
    name: 'Update Needed',
    aliases: ['desatualizado', 'desatualizada', 'atualizar'],
    category: 'notices',
    language: 'en',
    description:
      'Informs readers that figures, versions, statistics, or events described in the entry need updating.',
    exampleSnippet:
      '{{Update|reason=Statistical data prior to the 2026 update.|date=November 2026}}',
    params: [
      {
        key: 'reason',
        label: 'Details of outdated content',
        placeholder: 'E.g.: older versions or figures...',
        defaultValue: 'Some information in this article may be outdated.',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'fusao',
    name: 'Merge',
    aliases: ['fusao', 'fundir', 'merge', 'merge to', 'merge from'],
    category: 'notices',
    language: 'en',
    description:
      'Proposes merging two entries with overlapping scope, creating a direct link to the target article.',
    exampleSnippet: '{{Merge|ecossistema-wazzimagiygg|reason=Complementary scopes that can form a single guide.}}',
    params: [
      {
        key: '1',
        label: 'Target article slug',
        placeholder: 'ecossistema-wazzimagiygg',
        defaultValue: 'ecossistema-wazzimagiygg',
        required: true,
      },
      {
        key: 'reason',
        label: 'Justification (optional)',
        placeholder: 'Why the articles should be merged...',
        defaultValue: 'The topics share significant editorial overlap.',
      },
    ],
  },
  {
    id: 'traducao',
    name: 'Translated Page',
    aliases: ['traducao', 'em traducao', 'traduzido', 'translated page', 'expand language'],
    category: 'notices',
    language: 'en',
    description:
      'Marks an article being translated or adapted from another language (equivalent to {{Translated page}} / {{Expand language}}).',
    exampleSnippet: '{{Translated page|language=Portuguese|article=Wikipedia Documentation|status=In progress}}',
    params: [
      {
        key: 'language',
        label: 'Source language',
        placeholder: 'Portuguese',
        defaultValue: 'Portuguese',
      },
      {
        key: 'article',
        label: 'Original article (optional)',
        placeholder: 'Original title',
        defaultValue: '',
      },
      {
        key: 'status',
        label: 'Translation status',
        placeholder: 'In progress',
        defaultValue: 'In progress',
      },
    ],
  },
  {
    id: 'evento-atual',
    name: 'Current Event',
    aliases: ['evento atual', 'atualidade', 'evento recente', 'current', 'recentismo'],
    category: 'notices',
    language: 'en',
    description:
      'Alerts readers about ongoing developments or recent news whose details change rapidly.',
    exampleSnippet: '{{Current|Ongoing regulatory investigation into open platforms.}}',
    params: [
      {
        key: '1',
        label: 'Event description (optional)',
        placeholder: 'Context of the recent event...',
        defaultValue: 'Information may be updated as new facts are confirmed.',
      },
    ],
  },
  {
    id: 'artigo-futuro',
    name: 'Future Event',
    aliases: ['artigo futuro', 'evento futuro', 'futuro', 'future'],
    category: 'notices',
    language: 'en',
    description:
      'Flags entries about planned projects, works, or events whose specifications may change before release.',
    exampleSnippet: '{{Future|Scheduled release for next quarter.}}',
    params: [
      {
        key: '1',
        label: 'Schedule note (optional)',
        placeholder: 'Forecast or preliminary details...',
        defaultValue: 'Announced details are subject to change until official release.',
      },
    ],
  },
  {
    id: 'eliminar',
    name: 'Articles for Deletion (AfD)',
    aliases: ['eliminar', 'eliminacao por consenso', 'pe', 'afd', 'ec'],
    category: 'notices',
    language: 'en',
    description:
      'Articles for Deletion (AfD) notice when keeping the article is under community discussion.',
    exampleSnippet:
      '{{AfD|reason=Evaluate encyclopedic notability and available independent sources.|date=November 2026}}',
    params: [
      {
        key: 'reason',
        label: 'Nomination reason',
        placeholder: 'Explain the criteria under debate...',
        defaultValue: 'Reviewing notability and adherence to editorial policies.',
        required: true,
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'protegida',
    name: 'Protected Page',
    aliases: ['protegida', 'semiprotegida', 'protecao', 'pp protected', 'protected'],
    category: 'notices',
    language: 'en',
    description:
      'Informational badge indicating that the page is protected or semi-protected against unauthorized edits.',
    exampleSnippet:
      '{{Protected|level=Administrative protection|reason=Preserving stable institutional content.}}',
    params: [
      {
        key: 'level',
        label: 'Protection level',
        placeholder: 'Semi-protected',
        defaultValue: 'Semi-protected',
      },
      {
        key: 'reason',
        label: 'Protection reason',
        placeholder: 'Vandalism prevention or stable record...',
        defaultValue: 'Editing temporarily restricted to preserve text integrity.',
      },
    ],
  },
  {
    id: 'multiplos-problemas',
    name: 'Multiple Issues',
    aliases: ['multiplos problemas', 'problemas', 'multiple issues'],
    category: 'notices',
    language: 'en',
    description:
      'Groups multiple editorial issues of an article into a single compact notice at the top of the page.',
    exampleSnippet:
      '{{Multiple issues|1=Needs reliable independent sources|2=Requires style cleanup and internal links|date=November 2026}}',
    params: [
      {
        key: '1',
        label: 'First issue',
        placeholder: 'Needs reliable sources',
        defaultValue: 'Needs reliable independent sources',
        required: true,
      },
      {
        key: '2',
        label: 'Second issue (optional)',
        placeholder: 'Requires style cleanup',
        defaultValue: 'Requires style cleanup and internal links',
      },
      {
        key: '3',
        label: 'Third issue (optional)',
        placeholder: 'May be outdated',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'artigo-destacado',
    name: 'Featured Article',
    aliases: [
      'artigo destacado',
      'artigo bom',
      'destaque',
      'featured article',
      'good article',
    ],
    category: 'notices',
    language: 'en',
    description:
      'Wikipedia editorial badge recognizing comprehensive, well-referenced, and verified articles.',
    exampleSnippet: '{{Featured article|level=Featured Article|date=November 2026}}',
    params: [
      {
        key: 'level',
        label: 'Classification (Featured Article or Good Article)',
        placeholder: 'Featured Article',
        defaultValue: 'Featured Article',
      },
      {
        key: 'date',
        label: 'Recognition date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'carece-de-esclarecimento',
    name: 'Clarify',
    aliases: ['carece de esclarecimento', 'esclarecer', 'clarify', 'quem', 'who', 'quando', 'when', 'onde'],
    category: 'notices',
    language: 'en',
    description:
      'Marks vague statements inline with ^[clarification needed]^ (or ^[who?]^ / ^[when?]^), or displays a banner when given a reason.',
    exampleSnippet: '{{Clarify|reason=Specify exact version or year of the cited report.}}',
    params: [
      {
        key: 'reason',
        label: 'Passage to clarify (optional; empty = inline tag)',
        placeholder: 'Leave empty for inline tag',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'principal',
    name: 'Main Article',
    aliases: ['principal', 'artigo principal', 'main'],
    category: 'navigation',
    description:
      'Points to the main article of a section in classic Wikipedia / MediaWiki format.',
    exampleSnippet: '{{Main|ecossistema-wazzimagiygg|WazzimaGiygg Ecosystem Products}}',
    params: [
      {
        key: '1',
        label: 'Main article slug',
        placeholder: 'ecossistema-wazzimagiygg',
        defaultValue: 'ecossistema-wazzimagiygg',
        required: true,
      },
      {
        key: '2',
        label: 'Display title (optional)',
        placeholder: 'WazzimaGiygg Ecosystem Products',
        defaultValue: 'WazzimaGiygg Ecosystem Products',
      },
    ],
  },
  {
    id: 'ver-tambem',
    name: 'Related Pages (See also)',
    aliases: ['ver tambem', 'see also', 'veja tambem'],
    category: 'navigation',
    description:
      'Inserts a cross-reference strip ("See also") connecting up to 3 related pages.',
    exampleSnippet: '{{See also|dossie-wikipedia-abusos|investigacao-lgpd-marco-civil-wmf-wikipedia}}',
    params: [
      {
        key: '1',
        label: 'First slug',
        placeholder: 'dossie-wikipedia-abusos',
        defaultValue: 'dossie-wikipedia-abusos',
        required: true,
      },
      {
        key: '2',
        label: 'Second slug (optional)',
        placeholder: 'investigacao-lgpd-marco-civil-wmf-wikipedia',
        defaultValue: 'investigacao-lgpd-marco-civil-wmf-wikipedia',
      },
    ],
  },
  {
    id: 'citacao',
    name: 'Block Quote',
    aliases: ['citacao', 'quote', 'cquote'],
    category: 'navigation',
    description:
      'Highlighted quotation block with author and source attribution in MediaWiki style.',
    exampleSnippet:
      '{{Quote|text=Open knowledge thrives on transparent accountability and independent publishing.|author=WazzimaGiygg Editorial|source=Project Charter}}',
    params: [
      {
        key: 'text',
        label: 'Quoted text',
        placeholder: 'Enter the quotation...',
        defaultValue: 'Open knowledge thrives on transparent accountability.',
        required: true,
      },
      {
        key: 'author',
        label: 'Author',
        placeholder: 'Author name',
        defaultValue: 'WazzimaGiygg Editorial',
      },
      {
        key: 'source',
        label: 'Source / Work (optional)',
        placeholder: 'Document or article',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'sobre',
    name: 'About',
    aliases: ['sobre', 'about', 'outros significados', 'for'],
    category: 'navigation',
    language: 'en',
    description:
      'Classic Wikipedia hatnote ("For X, see Y") directing readers to other meanings or related pages.',
    exampleSnippet: '{{About|the full syntax documentation|markdown-guide|Markdown Guide}}',
    params: [
      {
        key: '1',
        label: 'Context for the other meaning',
        placeholder: 'other uses or context',
        defaultValue: 'the full editing documentation',
        required: true,
      },
      {
        key: '2',
        label: 'Target article slug',
        placeholder: 'markdown-guide',
        defaultValue: 'markdown-guide',
        required: true,
      },
      {
        key: '3',
        label: 'Display title (optional)',
        placeholder: 'Markdown Guide',
        defaultValue: 'Markdown Guide',
      },
    ],
  },
  {
    id: 'nao-confundir',
    name: 'Not to be Confused',
    aliases: ['nao confundir', 'nao confundir com'],
    category: 'navigation',
    language: 'en',
    description:
      'Quick disambiguation hatnote ("Not to be confused with...") to distinguish similarly named topics.',
    exampleSnippet: '{{Distinguish|ecossistema-wazzimagiygg|WazzimaGiygg Ecosystem}}',
    params: [
      {
        key: '1',
        label: 'Distinct page slug',
        placeholder: 'ecossistema-wazzimagiygg',
        defaultValue: 'ecossistema-wazzimagiygg',
        required: true,
      },
      {
        key: '2',
        label: 'Display name (optional)',
        placeholder: 'WazzimaGiygg Ecosystem',
        defaultValue: 'WazzimaGiygg Ecosystem',
      },
    ],
  },
  {
    id: 'redirecionamento',
    name: 'Redirect Notice',
    aliases: ['redirecionamento', 'redireciona', 'redireciona aqui'],
    category: 'navigation',
    language: 'en',
    description:
      'Hatnote indicating terms that redirect to the current article and pointing to other uses.',
    exampleSnippet: '{{Redirect|A Verdade|dossie-wikipedia-abusos|Wikipedia Abuses Dossier}}',
    params: [
      {
        key: '1',
        label: 'Redirected term',
        placeholder: 'Term or acronym',
        defaultValue: 'A Verdade',
        required: true,
      },
      {
        key: '2',
        label: 'Other-uses slug',
        placeholder: 'dossie-wikipedia-abusos',
        defaultValue: 'dossie-wikipedia-abusos',
        required: true,
      },
      {
        key: '3',
        label: 'Display title (optional)',
        placeholder: 'Wikipedia Abuses Dossier',
        defaultValue: 'Wikipedia Abuses Dossier',
      },
    ],
  },
  {
    id: 'reflist',
    name: 'Reflist',
    aliases: ['reflist', 'referencias', 'lista de referencias', 'notas', 'notelist'],
    category: 'navigation',
    language: 'en',
    description:
      'Renders the numbered, interactive <ref> reference list (compatible with {{Reflist}}, {{Referências}}, and <references />) at the exact spot in the article.',
    exampleSnippet: '{{Reflist}}',
    params: [
      {
        key: 'columns',
        label: 'Columns (1, 2, or 3 — optional)',
        placeholder: '1',
        defaultValue: '',
      },
      {
        key: 'group',
        label: 'Note group (optional, e.g.: note)',
        placeholder: '',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'citar-web',
    name: 'Web Citation',
    aliases: ['citar web', 'citar site'],
    category: 'navigation',
    language: 'en',
    description:
      'Wikipedia template for citing web pages; automatically generates a numbered <ref> footnote.',
    exampleSnippet:
      '{{Cite web|title=A Verdade Dossier|url=https://wazzimagiygg.com/averdade/|author=WazzimaGiygg Research|publisher=wazzimagiygg.com|date=November 2026}}',
    params: [
      {
        key: 'title',
        label: 'Page or article title',
        placeholder: 'Source title',
        defaultValue: 'A Verdade Dossier',
        required: true,
      },
      {
        key: 'url',
        label: 'URL',
        placeholder: 'https://...',
        defaultValue: 'https://wazzimagiygg.com/averdade/',
      },
      {
        key: 'author',
        label: 'Author (optional)',
        placeholder: 'Author name',
        defaultValue: 'WazzimaGiygg Research',
      },
      {
        key: 'publisher',
        label: 'Website / Publisher (optional)',
        placeholder: 'wazzimagiygg.com',
        defaultValue: 'wazzimagiygg.com',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'citar-livro',
    name: 'Cite book',
    aliases: ['citar livro', 'cite book'],
    category: 'navigation',
    language: 'en',
    description:
      'Standard Wikipedia bibliographic citation for books and technical manuals; expands into a <ref> footnote.',
    exampleSnippet:
      '{{Cite book|title=Collaborative Wiki Architecture|author=Silva, M.|publisher=Open Press|year=2025|isbn=978-0-00-000000-0}}',
    params: [
      {
        key: 'title',
        label: 'Book title',
        placeholder: 'Book title',
        defaultValue: 'Collaborative Wiki Architecture',
        required: true,
      },
      {
        key: 'author',
        label: 'Author',
        placeholder: 'Last, First',
        defaultValue: 'WazzimaGiygg Editorial',
      },
      {
        key: 'publisher',
        label: 'Publisher (optional)',
        placeholder: 'Publisher name',
        defaultValue: 'Open Press',
      },
      {
        key: 'year',
        label: 'Year (optional)',
        placeholder: '2026',
        defaultValue: '2026',
      },
      {
        key: 'isbn',
        label: 'ISBN (optional)',
        placeholder: '978-...',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'citar-noticia',
    name: 'Cite news',
    aliases: ['citar noticia', 'citar jornal', 'cite news', 'cite journal'],
    category: 'navigation',
    language: 'en',
    description:
      'Journalistic or periodical citation in Wikipedia format; automatically generates a numbered footnote.',
    exampleSnippet:
      '{{Cite news|title=Editorial Transparency Report|newspaper=Jornal WazzimaGiygg|date=2026-11-25|url=https://jornal.wazzimagiygg.com/}}',
    params: [
      {
        key: 'title',
        label: 'Report or article title',
        placeholder: 'News headline',
        defaultValue: 'Editorial Transparency Report',
        required: true,
      },
      {
        key: 'newspaper',
        label: 'Newspaper / Magazine',
        placeholder: 'Jornal WazzimaGiygg',
        defaultValue: 'Jornal WazzimaGiygg',
      },
      {
        key: 'author',
        label: 'Author (optional)',
        placeholder: 'Reporter or desk',
        defaultValue: '',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
      {
        key: 'url',
        label: 'URL (optional)',
        placeholder: 'https://...',
        defaultValue: 'https://jornal.wazzimagiygg.com/',
      },
    ],
  },
  {
    id: 'info',
    name: 'Infobox (Generic)',
    aliases: ['info', 'infobox', 'ficha'],
    category: 'infobox',
    description:
      'Key/value syntax matching MediaWiki {{Infobox}} templates; renders a full summary Infobox card.',
    exampleSnippet:
      '{{Infobox|type=project|title=WikiWazzimaGiygg|subtitle=Independent Encyclopedia|Status=Active|Portal=[wazzimagiygg.com](https://wazzimagiygg.com/)}}',
    params: [
      {
        key: 'type',
        label: 'Type (general, project, organization, character, location, item, user)',
        placeholder: 'project',
        defaultValue: 'project',
      },
      {
        key: 'title',
        label: 'Title',
        placeholder: 'Entry name',
        defaultValue: 'Wiki Project',
        required: true,
      },
      {
        key: 'subtitle',
        label: 'Subtitle',
        placeholder: 'Short classification',
        defaultValue: 'Reference entry',
      },
      {
        key: 'Status',
        label: 'Status',
        placeholder: 'Active',
        defaultValue: 'Active',
      },
      {
        key: 'Portal',
        label: 'Portal / Link',
        placeholder: '[wazzimagiygg.com](https://wazzimagiygg.com/)',
        defaultValue: '[wazzimagiygg.com](https://wazzimagiygg.com/)',
      },
    ],
  },
  {
    id: 'info-biografia',
    name: 'Infobox person',
    aliases: ['info/biografia', 'info/pessoa', 'infobox person'],
    category: 'infobox',
    language: 'en',
    description:
      'Classic Wikipedia biographical card ({{Infobox person}}) with birth, occupation, and nationality.',
    exampleSnippet:
      '{{Infobox person|title=Sample Person|subtitle=Researcher & Author|Born=1990|Nationality=Brazilian|Occupation=Developer}}',
    params: [
      {
        key: 'title',
        label: 'Full name',
        placeholder: 'Person name',
        defaultValue: 'Sample Person',
        required: true,
      },
      {
        key: 'subtitle',
        label: 'Short description',
        placeholder: 'Researcher & Author',
        defaultValue: 'Researcher & Author',
      },
      {
        key: 'Born',
        label: 'Born',
        placeholder: 'Date and place',
        defaultValue: '1990',
      },
      {
        key: 'Nationality',
        label: 'Nationality',
        placeholder: 'Brazilian',
        defaultValue: 'Brazilian',
      },
      {
        key: 'Occupation',
        label: 'Occupation',
        placeholder: 'Writer, engineer...',
        defaultValue: 'Researcher',
      },
    ],
  },
  {
    id: 'info-empresa',
    name: 'Infobox company',
    aliases: ['info/empresa', 'info/organizacao', 'infobox company'],
    category: 'infobox',
    language: 'en',
    description:
      'Wikipedia infobox for companies, institutions, and foundations ({{Infobox company}}).',
    exampleSnippet:
      '{{Infobox company|title=Sample Organization|Type=Independent institution|Founded=2024|Headquarters=Brazil|Website=[wazzimagiygg.com](https://wazzimagiygg.com/)}}',
    params: [
      {
        key: 'title',
        label: 'Organization name',
        placeholder: 'Company or entity name',
        defaultValue: 'Sample Organization',
        required: true,
      },
      {
        key: 'Type',
        label: 'Type / Nature',
        placeholder: 'Company, NGO, Foundation...',
        defaultValue: 'Independent organization',
      },
      {
        key: 'Founded',
        label: 'Founded',
        placeholder: '2024',
        defaultValue: '2024',
      },
      {
        key: 'Headquarters',
        label: 'Headquarters',
        placeholder: 'City, Country',
        defaultValue: 'Brazil',
      },
      {
        key: 'Website',
        label: 'Official website',
        placeholder: '[wazzimagiygg.com](https://wazzimagiygg.com/)',
        defaultValue: '[wazzimagiygg.com](https://wazzimagiygg.com/)',
      },
    ],
  },
  {
    id: 'info-jogo',
    name: 'Infobox video game',
    aliases: ['info/jogo', 'info/software', 'infobox video game', 'infobox software'],
    category: 'infobox',
    language: 'en',
    description:
      'Wikipedia technical infobox for video games and software ({{Infobox video game}}).',
    exampleSnippet:
      '{{Infobox video game|title=Sample Game|Developer=Indie Studio|Genre=RPG / Simulation|Platforms=PC, Web|Release=2026}}',
    params: [
      {
        key: 'title',
        label: 'Game or software title',
        placeholder: 'Title name',
        defaultValue: 'Sample Project',
        required: true,
      },
      {
        key: 'Developer',
        label: 'Developer',
        placeholder: 'Studio name',
        defaultValue: 'Indie Studio',
      },
      {
        key: 'Genre',
        label: 'Genre / Category',
        placeholder: 'RPG, Adventure, Utility...',
        defaultValue: 'Simulation / Wiki',
      },
      {
        key: 'Platforms',
        label: 'Platforms',
        placeholder: 'PC, Web, Linux',
        defaultValue: 'PC, Web',
      },
      {
        key: 'Release',
        label: 'Release year',
        placeholder: '2026',
        defaultValue: '2026',
      },
    ],
  },
  {
    id: 'info-pais',
    name: 'Infobox country',
    aliases: ['info/pais', 'info/local', 'infobox country', 'infobox settlement'],
    category: 'infobox',
    language: 'en',
    description:
      'Wikipedia-style geographic infobox ({{Infobox country}}) for countries, states, cities, or regions.',
    exampleSnippet:
      '{{Infobox country|title=Sample Republic|Capital=Central City|Language=English|Population=1,200,000|Currency=Dollar}}',
    params: [
      {
        key: 'title',
        label: 'Country or locality name',
        placeholder: 'Official name',
        defaultValue: 'Sample Location',
        required: true,
      },
      {
        key: 'Capital',
        label: 'Capital / Seat',
        placeholder: 'Main city',
        defaultValue: 'Central City',
      },
      {
        key: 'Language',
        label: 'Official language',
        placeholder: 'English',
        defaultValue: 'English',
      },
      {
        key: 'Population',
        label: 'Estimated population',
        placeholder: '1,000,000',
        defaultValue: '1,000,000',
      },
    ],
  },
  {
    id: 'ecossistema-wazzimagiygg',
    name: 'WazzimaGiygg Ecosystem',
    aliases: ['ecossistema wazzimagiygg', 'wazzimagiygg', 'wikipedia dossie', 'a verdade'],
    category: 'ecosystem',
    description:
      'Standard institutional box connecting the 5 WazzimaGiygg portals and the A Verdade dossier on Wikipedia.',
    exampleSnippet: '{{WazzimaGiygg Ecosystem}}',
    params: [],
  },
  // --- English MediaWiki Templates ---
  {
    id: 'notice-en',
    name: 'Notice',
    aliases: ['notice', 'ambox', 'aviso', 'alert'],
    category: 'notices',
    language: 'en',
    description:
      'English MediaWiki editorial banner (Ambox) for notes, warnings, critical alerts, or verified confirmations.',
    exampleSnippet:
      '{{Notice|type=warning|title=Under Editorial Review|text=Claims in this section are undergoing collaborative source verification.|date=November 2026}}',
    params: [
      {
        key: 'type',
        label: 'Type (note, warning, alert, success)',
        placeholder: 'warning',
        defaultValue: 'warning',
      },
      {
        key: 'title',
        label: 'Banner title',
        placeholder: 'Editorial Notice',
        defaultValue: 'Editorial Notice',
      },
      {
        key: 'text',
        label: 'Message',
        placeholder: 'Describe the editorial notice...',
        defaultValue: 'This section is currently under collaborative review.',
        required: true,
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'stub-en',
    name: 'Stub',
    aliases: ['stub', 'esboco'],
    category: 'notices',
    language: 'en',
    description:
      'Marks an article as a short stub in standard English Wikipedia style, inviting contributors to expand it.',
    exampleSnippet: '{{Stub|Digital Governance}}',
    params: [
      {
        key: '1',
        label: 'Topic or subject area',
        placeholder: 'Digital Governance',
        defaultValue: 'Wiki Documentation',
      },
    ],
  },
  {
    id: 'under-construction-en',
    name: 'Under construction',
    aliases: ['under construction', 'wip', 'em construcao'],
    category: 'notices',
    language: 'en',
    description:
      'Informs readers that an English article is currently undergoing major drafting or structural expansion.',
    exampleSnippet: '{{Under construction|Expected completion: this week.}}',
    params: [
      {
        key: '1',
        label: 'Status note (optional)',
        placeholder: 'Expected completion or scope...',
        defaultValue: 'Sections are actively being drafted and sourced.',
      },
    ],
  },
  {
    id: 'citation-needed-en',
    name: 'Citation needed',
    aliases: ['citation needed', 'cn', 'carece de fontes'],
    category: 'notices',
    language: 'en',
    description:
      'Renders an inline ^[citation needed]^ marker mid-sentence, or a standalone verification banner with optional date.',
    exampleSnippet: '{{Citation needed|date=November 2026}}',
    params: [
      {
        key: 'date',
        label: 'Date tagged (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'cleanup-en',
    name: 'Cleanup',
    aliases: ['cleanup', 'clean up', 'wikify'],
    category: 'notices',
    language: 'en',
    description:
      'Classic Wikipedia cleanup banner flagging formatting, structure, or copy-editing improvements needed.',
    exampleSnippet:
      '{{Cleanup|section=Overview|reason=Convert bullet lists into clear encyclopedic prose and add section links.|date=November 2026}}',
    params: [
      {
        key: 'reason',
        label: 'Reason for cleanup',
        placeholder: 'Explain what needs formatting or copy-editing...',
        defaultValue: 'Improve formatting, headings, and encyclopedic prose clarity.',
      },
      {
        key: 'section',
        label: 'Section (optional)',
        placeholder: 'Overview',
        defaultValue: '',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'outdated-en',
    name: 'Outdated',
    aliases: ['outdated', 'update', 'obsolete'],
    category: 'notices',
    language: 'en',
    description:
      'Flags technical documentation or reference entries whose figures, APIs, or timelines need updating.',
    exampleSnippet:
      '{{Outdated|reason=Reflects platform policies prior to the 2026 revision.|date=November 2026}}',
    params: [
      {
        key: 'reason',
        label: 'Update needed',
        placeholder: 'Describe what changed or became outdated...',
        defaultValue: 'Please update figures and references to reflect current developments.',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'disputed-en',
    name: 'Disputed',
    aliases: ['disputed', 'pov', 'neutrality', 'factual accuracy'],
    category: 'notices',
    language: 'en',
    description:
      'Alerts readers when factual accuracy or neutrality is contested and refers editors to the Discussion tab.',
    exampleSnippet:
      '{{Disputed|section=Timeline|reason=Conflicting primary records cited in talk page discussion.|date=November 2026}}',
    params: [
      {
        key: 'reason',
        label: 'Dispute summary',
        placeholder: 'Describe the contested claims or neutrality concern...',
        defaultValue: 'Factual accuracy or neutrality is under review on the discussion tab.',
      },
      {
        key: 'section',
        label: 'Section (optional)',
        placeholder: 'Timeline',
        defaultValue: '',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'verify-en',
    name: 'Verify',
    aliases: ['verify', 'fact check', 'verification'],
    category: 'notices',
    language: 'en',
    description:
      'Editorial fact-check callout indicating whether citations and claims have been verified or are pending.',
    exampleSnippet:
      '{{Verify|status=verified|reviewer=Editorial Board|date=November 2026|note=All primary statutory links and citations checked.}}',
    params: [
      {
        key: 'status',
        label: 'Status (verified or pending)',
        placeholder: 'verified',
        defaultValue: 'verified',
      },
      {
        key: 'reviewer',
        label: 'Reviewer',
        placeholder: 'Editorial Board',
        defaultValue: 'Editorial Board',
      },
      {
        key: 'date',
        label: 'Date',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
      {
        key: 'note',
        label: 'Verification note',
        placeholder: 'Sources and citations checked...',
        defaultValue: 'Claims and citations have been checked against primary sources.',
      },
    ],
  },
  {
    id: 'spoiler-en',
    name: 'Spoiler',
    aliases: ['spoiler', 'aviso spoiler'],
    category: 'notices',
    language: 'en',
    description:
      'Standard plot spoiler warning banner before narrative details, quests, or story endings.',
    exampleSnippet: '{{Spoiler|Genshin Impact Archon Quest}}',
    params: [
      {
        key: '1',
        label: 'Work or storyline title (optional)',
        placeholder: 'Story title',
        defaultValue: 'this storyline',
      },
    ],
  },
  {
    id: 'disambiguation-en',
    name: 'Disambiguation',
    aliases: ['disambiguation', 'disambig', 'desambiguacao'],
    category: 'notices',
    language: 'en',
    description:
      'English disambiguation page header listing distinct articles that share an ambiguous term or acronym.',
    exampleSnippet: '{{Disambiguation|WazzimaGiygg}}',
    params: [
      {
        key: '1',
        label: 'Ambiguous term',
        placeholder: 'Term or acronym',
        defaultValue: 'WazzimaGiygg',
      },
    ],
  },
  {
    id: 'main-en',
    name: 'Main',
    aliases: ['main', 'principal'],
    category: 'navigation',
    language: 'en',
    description:
      'Classic Wikipedia hatnote pointing readers to the full main article for a summary section.',
    exampleSnippet: '{{Main|ecossistema-wazzimagiygg|WazzimaGiygg Ecosystem Products}}',
    params: [
      {
        key: '1',
        label: 'Target article slug',
        placeholder: 'ecossistema-wazzimagiygg',
        defaultValue: 'ecossistema-wazzimagiygg',
        required: true,
      },
      {
        key: '2',
        label: 'Display title (optional)',
        placeholder: 'WazzimaGiygg Ecosystem Products',
        defaultValue: 'WazzimaGiygg Ecosystem Products',
      },
    ],
  },
  {
    id: 'see-also-en',
    name: 'See also',
    aliases: ['see also', 'ver tambem'],
    category: 'navigation',
    language: 'en',
    description:
      'Cross-reference navigation hatnote connecting closely related wiki articles.',
    exampleSnippet: '{{See also|dossie-wikipedia-abusos|investigacao-lgpd-marco-civil-wmf-wikipedia}}',
    params: [
      {
        key: '1',
        label: 'First slug',
        placeholder: 'dossie-wikipedia-abusos',
        defaultValue: 'dossie-wikipedia-abusos',
        required: true,
      },
      {
        key: '2',
        label: 'Second slug (optional)',
        placeholder: 'investigacao-lgpd-marco-civil-wmf-wikipedia',
        defaultValue: 'investigacao-lgpd-marco-civil-wmf-wikipedia',
      },
    ],
  },
  {
    id: 'distinguish-en',
    name: 'Distinguish',
    aliases: ['distinguish', 'not to be confused'],
    category: 'navigation',
    language: 'en',
    description:
      'Wikipedia hatnote ("Not to be confused with...") helping readers distinguish similarly named topics.',
    exampleSnippet: '{{Distinguish|notmediawiki|NotMediaWiki Platform}}',
    params: [
      {
        key: '1',
        label: 'Target article slug',
        placeholder: 'ecossistema-wazzimagiygg',
        defaultValue: 'ecossistema-wazzimagiygg',
        required: true,
      },
      {
        key: '2',
        label: 'Display label (optional)',
        placeholder: 'Distinct Topic Title',
        defaultValue: 'WazzimaGiygg Ecosystem Products',
      },
    ],
  },
  {
    id: 'further-en',
    name: 'Further',
    aliases: ['further', 'further information', 'more info'],
    category: 'navigation',
    language: 'en',
    description:
      'Wikipedia hatnote ("Further information: ...") pointing to in-depth background reading.',
    exampleSnippet: '{{Further|markdown-guide|best-practices}}',
    params: [
      {
        key: '1',
        label: 'Primary background slug',
        placeholder: 'markdown-guide',
        defaultValue: 'markdown-guide',
        required: true,
      },
      {
        key: '2',
        label: 'Secondary slug (optional)',
        placeholder: 'best-practices',
        defaultValue: 'best-practices',
      },
    ],
  },
  {
    id: 'redirect-en',
    name: 'Redirect',
    aliases: ['redirect', 'redirect here'],
    category: 'navigation',
    language: 'en',
    description:
      'Wikipedia redirect hatnote ("X redirects here. For other uses, see...") linking alternative targets.',
    exampleSnippet: '{{Redirect|A Verdade|dossie-wikipedia-abusos|Wikipedia Abuses Dossier}}',
    params: [
      {
        key: '1',
        label: 'Redirected term',
        placeholder: 'Alias or shortcut term',
        defaultValue: 'A Verdade',
        required: true,
      },
      {
        key: '2',
        label: 'Other-uses slug',
        placeholder: 'dossie-wikipedia-abusos',
        defaultValue: 'dossie-wikipedia-abusos',
        required: true,
      },
      {
        key: '3',
        label: 'Other-uses label (optional)',
        placeholder: 'Wikipedia Abuses Dossier',
        defaultValue: 'Wikipedia Abuses Dossier',
      },
    ],
  },
  {
    id: 'portal-en',
    name: 'Portal',
    aliases: ['portal', 'related portal'],
    category: 'navigation',
    language: 'en',
    description:
      'Highlighted portal link card directing readers to a curated thematic hub.',
    exampleSnippet:
      '{{Portal|Governance & Compliance|investigacao-lgpd-marco-civil-wmf-wikipedia|description=Legal dossiers, privacy audits, and statutory references.}}',
    params: [
      {
        key: '1',
        label: 'Portal name',
        placeholder: 'Governance & Compliance',
        defaultValue: 'Governance & Compliance',
        required: true,
      },
      {
        key: '2',
        label: 'Portal page slug',
        placeholder: 'investigacao-lgpd-marco-civil-wmf-wikipedia',
        defaultValue: 'investigacao-lgpd-marco-civil-wmf-wikipedia',
      },
      {
        key: 'description',
        label: 'Short portal description',
        placeholder: 'Curated articles and references...',
        defaultValue: 'Explore curated dossiers, guides, and primary documentation.',
      },
    ],
  },
  {
    id: 'quote-en',
    name: 'Quote',
    aliases: ['quote', 'cquote', 'citacao'],
    category: 'navigation',
    language: 'en',
    description:
      'English editorial blockquote box with author and source attribution.',
    exampleSnippet:
      '{{Quote|text=Open knowledge thrives when documentation remains verifiable and independent.|author=WazzimaGiygg Editorial|source=Project Charter}}',
    params: [
      {
        key: 'text',
        label: 'Quoted text',
        placeholder: 'Enter the quotation...',
        defaultValue: 'Open knowledge thrives when documentation remains verifiable and independent.',
        required: true,
      },
      {
        key: 'author',
        label: 'Author',
        placeholder: 'Author name',
        defaultValue: 'WazzimaGiygg Editorial',
      },
      {
        key: 'source',
        label: 'Source / Work (optional)',
        placeholder: 'Book, dossier, or report',
        defaultValue: 'Project Charter',
      },
    ],
  },
  {
    id: 'cite-web-en',
    name: 'Cite web',
    aliases: ['cite web', 'cite', 'web ref'],
    category: 'navigation',
    language: 'en',
    description:
      'Classic Wikipedia {{Cite web}} citation template; expands to an automatic numbered <ref> footnote in the References footer.',
    exampleSnippet:
      '{{Cite web|title=A Verdade Dossier|url=https://wazzimagiygg.com/averdade/|author=WazzimaGiygg Research|publisher=wazzimagiygg.com|date=November 2026}}',
    params: [
      {
        key: 'title',
        label: 'Page or document title',
        placeholder: 'Document title',
        defaultValue: 'A Verdade Dossier',
        required: true,
      },
      {
        key: 'url',
        label: 'URL',
        placeholder: 'https://...',
        defaultValue: 'https://wazzimagiygg.com/averdade/',
      },
      {
        key: 'author',
        label: 'Author (optional)',
        placeholder: 'Author or organization',
        defaultValue: 'WazzimaGiygg Research',
      },
      {
        key: 'publisher',
        label: 'Publisher / Website (optional)',
        placeholder: 'Website name',
        defaultValue: 'wazzimagiygg.com',
      },
      {
        key: 'date',
        label: 'Publication date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'infobox-en',
    name: 'Infobox',
    aliases: ['infobox', 'info', 'ficha'],
    category: 'infobox',
    language: 'en',
    description:
      'English MediaWiki {{Infobox}} template accepting key-value fields to render a structured summary sidebar card.',
    exampleSnippet:
      '{{Infobox|type=project|title=WikiWazzimaGiygg|subtitle=Independent Encyclopedia|Status=Active|Portal=[wazzimagiygg.com](https://wazzimagiygg.com/)}}',
    params: [
      {
        key: 'type',
        label: 'Type (general, project, organization, character, location, item, user)',
        placeholder: 'project',
        defaultValue: 'project',
      },
      {
        key: 'title',
        label: 'Title',
        placeholder: 'Entry title',
        defaultValue: 'Wiki Project',
        required: true,
      },
      {
        key: 'subtitle',
        label: 'Subtitle',
        placeholder: 'Brief classification',
        defaultValue: 'Reference entry',
      },
      {
        key: 'Status',
        label: 'Status',
        placeholder: 'Active',
        defaultValue: 'Active',
      },
      {
        key: 'Portal',
        label: 'Portal / Link',
        placeholder: '[wazzimagiygg.com](https://wazzimagiygg.com/)',
        defaultValue: '[wazzimagiygg.com](https://wazzimagiygg.com/)',
      },
    ],
  },
  // --- Extended Wikipedia & MediaWiki Catalog ---
  {
    id: 'bpv',
    name: 'BLP sources',
    aliases: ['biografia de pessoa viva', 'bpv', 'blp', 'blp sources'],
    category: 'notices',
    language: 'en',
    description:
      'Strict Wikipedia policy banner for biographies of living persons (BLP), requiring independent reliable sources for sensitive claims.',
    exampleSnippet: '{{BLP sources|date=November 2026}}',
    params: [
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'fontes-primarias',
    name: 'Primary sources',
    aliases: ['fontes primarias', 'sem fontes fiaveis', 'primary sources', 'self-published'],
    category: 'notices',
    language: 'en',
    description:
      'Alerts readers that the article relies too heavily on primary, institutional, or self-published sources.',
    exampleSnippet:
      '{{Primary sources|reason=Add independent coverage from press outlets or peer-reviewed journals.|date=November 2026}}',
    params: [
      {
        key: 'reason',
        label: 'Note (optional)',
        placeholder: 'Indicate which secondary sources are needed...',
        defaultValue: 'Requires independent, reliable secondary sources.',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'vda',
    name: 'Copyvio',
    aliases: ['conteudo suspeito', 'vda', 'copyvio', 'copyright', 'violacao de direitos'],
    category: 'notices',
    language: 'en',
    description:
      'Flags a section or article suspected of copyright infringement (Copyvio) for license review or rewriting.',
    exampleSnippet: '{{Copyvio|source=https://example.org/original-text|reason=Passage copied without editorial adaptation.}}',
    params: [
      {
        key: 'source',
        label: 'Suspected original source',
        placeholder: 'https://...',
        defaultValue: '',
      },
      {
        key: 'reason',
        label: 'Details',
        placeholder: 'Describe the affected passages...',
        defaultValue: 'Preventive copyright and license compatibility check.',
      },
    ],
  },
  {
    id: 'orfao',
    name: 'Orphan',
    aliases: ['orfao', 'pagina orfa', 'orphan', 'dead end', 'sem ligacoes'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates that the article has few or no incoming internal links from other wiki pages.',
    exampleSnippet: '{{Orphan|date=November 2026}}',
    params: [
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'introducao-longa',
    name: 'Lead too long',
    aliases: ['introducao longa', 'lead too long', 'lead missing', 'sem introducao'],
    category: 'notices',
    language: 'en',
    description:
      'Flags that the lead summary is overly long or missing and should follow encyclopedic structure.',
    exampleSnippet: '{{Lead too long|Suggestion: condense into 2 paragraphs and move details into the body.}}',
    params: [
      {
        key: '1',
        label: 'Note (optional)',
        placeholder: 'How to adjust the lead section...',
        defaultValue: 'Summarize key points concisely before the table of contents.',
      },
    ],
  },
  {
    id: 'expandir-secao',
    name: 'Expand section',
    aliases: ['expandir secao', 'expandir', 'expand section', 'empty section', 'secao vazia'],
    category: 'notices',
    language: 'en',
    description:
      'Invites contributors to expand a specific section that is currently empty or incomplete.',
    exampleSnippet: '{{Expand section|section=History|reason=Detail milestones between 2022 and 2026.}}',
    params: [
      {
        key: 'section',
        label: 'Section name',
        placeholder: 'History',
        defaultValue: 'Development',
      },
      {
        key: 'reason',
        label: 'What to add',
        placeholder: 'Topics or sources needed...',
        defaultValue: 'This section is incomplete and can be expanded with reliable sources.',
      },
    ],
  },
  {
    id: 'prosa',
    name: 'Prose',
    aliases: ['prosa', 'em formato de lista', 'prose', 'list to prose'],
    category: 'notices',
    language: 'en',
    description:
      'Recommends converting long bullet lists into continuous encyclopedic prose.',
    exampleSnippet: '{{Prose|section=Timeline}}',
    params: [
      {
        key: 'section',
        label: 'Section (optional)',
        placeholder: 'Timeline',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'divisao',
    name: 'Split',
    aliases: ['divisao', 'dividir', 'split', 'split section'],
    category: 'notices',
    language: 'en',
    description:
      'Proposes splitting an overly long article or standalone section into separate focused entries.',
    exampleSnippet: '{{Split|suggestion=ecossistema-wazzimagiygg|reason=Section is extensive enough for its own dedicated article.}}',
    params: [
      {
        key: 'suggestion',
        label: 'Suggested slug for the new article',
        placeholder: 'new-article',
        defaultValue: '',
      },
      {
        key: 'reason',
        label: 'Rationale',
        placeholder: 'Why split...',
        defaultValue: 'The amount of content justifies splitting this topic into a dedicated page.',
      },
    ],
  },
  {
    id: 'publicidade',
    name: 'Advert',
    aliases: ['publicidade', 'propaganda', 'promocional', 'advert', 'spam', 'peacock'],
    category: 'notices',
    language: 'en',
    description:
      'Classic Wikipedia promotional-tone warning; requests rewriting in neutral, factual language.',
    exampleSnippet: '{{Advert|reason=Remove promotional adjectives and ground facts in independent sources.}}',
    params: [
      {
        key: 'reason',
        label: 'Passages or recommended edits',
        placeholder: 'Describe what needs a neutral tone...',
        defaultValue: 'Rewrite in a neutral encyclopedic tone without promotional phrasing.',
      },
    ],
  },
  {
    id: 'notoriedade',
    name: 'Notability',
    aliases: ['notoriedade', 'sem relevancia', 'relevancia', 'notability'],
    category: 'notices',
    language: 'en',
    description:
      'Questions whether the subject meets minimum encyclopedic notability guidelines due to limited independent coverage.',
    exampleSnippet: '{{Notability|reason=Requires significant coverage in reliable third-party sources.}}',
    params: [
      {
        key: 'reason',
        label: 'Note (optional)',
        placeholder: 'Pending criteria...',
        defaultValue: 'The topic may not meet notability guidelines without independent sources.',
      },
    ],
  },
  {
    id: 'globalizar',
    name: 'Globalize',
    aliases: ['globalizar', 'lusofonia', 'visao regional', 'globalize'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates that the examples and scope of the article are limited to a single country or region.',
    exampleSnippet: '{{Globalize|region=Brazil|reason=Include perspectives from other countries and international contexts.}}',
    params: [
      {
        key: 'region',
        label: 'Current predominant region',
        placeholder: 'Brazil / US / Europe',
        defaultValue: 'a single country',
      },
      {
        key: 'reason',
        label: 'Suggestion (optional)',
        placeholder: 'How to broaden scope...',
        defaultValue: 'Broaden coverage to represent a global view of the subject.',
      },
    ],
  },
  {
    id: 'ficcao',
    name: 'In-universe',
    aliases: ['ficcao', 'enredo', 'in-universe', 'plot'],
    category: 'notices',
    language: 'en',
    description:
      'Warns that a fictional work is described as if it were real without real-world editorial context.',
    exampleSnippet: '{{In-universe|work=Story Universe}}',
    params: [
      {
        key: 'work',
        label: 'Work or franchise (optional)',
        placeholder: 'Title of the work',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'pesquisa-inedita',
    name: 'Original research',
    aliases: ['pesquisa inedita', 'original research', 'or', 'sintese'],
    category: 'notices',
    language: 'en',
    description:
      'Flags interpretive claims or unpublished conclusions not previously supported by external sources.',
    exampleSnippet: '{{Original research|section=Analysis|date=November 2026}}',
    params: [
      {
        key: 'section',
        label: 'Section (optional)',
        placeholder: 'Analysis',
        defaultValue: '',
      },
      {
        key: 'date',
        label: 'Date (optional)',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
    ],
  },
  {
    id: 'curiosidades',
    name: 'Trivia',
    aliases: ['curiosidades', 'trivia'],
    category: 'notices',
    language: 'en',
    description:
      'Suggests reorganizing standalone trivia sections by integrating relevant facts into thematic sections.',
    exampleSnippet: '{{Trivia|reason=Incorporate relevant items into the History and Reception sections.}}',
    params: [
      {
        key: 'reason',
        label: 'Guidance (optional)',
        placeholder: 'How to reorganize...',
        defaultValue: 'Relevant facts should be integrated into the main body of the article.',
      },
    ],
  },
  {
    id: 'aviso-medico',
    name: 'Medical disclaimer',
    aliases: ['aviso medico', 'medical', 'aviso legal', 'legal disclaimer'],
    category: 'notices',
    language: 'en',
    description:
      'Classic Wikipedia disclaimer banner for informational articles covering health, medicine, or law.',
    exampleSnippet: '{{Medical disclaimer|type=medical}}',
    params: [
      {
        key: 'type',
        label: 'Type (medical or legal)',
        placeholder: 'medical',
        defaultValue: 'medical',
      },
    ],
  },
  {
    id: 'humor',
    name: 'Humour',
    aliases: ['humor', 'piada', 'satira', 'humour'],
    category: 'notices',
    language: 'en',
    description:
      'Identifies humorous essays or community satire that must not be mistaken for official policy.',
    exampleSnippet: '{{Humour|Lighthearted community essay on editing best practices.}}',
    params: [
      {
        key: '1',
        label: 'Context note (optional)',
        placeholder: 'Essay description...',
        defaultValue: 'This page contains community humor and does not represent an official policy.',
      },
    ],
  },
  {
    id: 'arquivo-discussao',
    name: 'Talk archive',
    aliases: ['arquivo', 'talk archive', 'historico preservado', 'archive'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates that the page or subpage preserves closed discussions for historical reference.',
    exampleSnippet: '{{Talk archive|period=2025–2026}}',
    params: [
      {
        key: 'period',
        label: 'Archived period (optional)',
        placeholder: '2025–2026',
        defaultValue: 'Previous cycle',
      },
    ],
  },
  {
    id: 'spoiler-fim',
    name: 'End spoiler',
    aliases: ['fim de spoiler', 'end spoiler', 'spoiler end'],
    category: 'notices',
    language: 'en',
    description:
      'Marks the end of a plot spoiler section opened by {{Spoiler}}.',
    exampleSnippet: '{{End spoiler}}',
    params: [],
  },
  {
    id: 'userbox',
    name: 'Userbox',
    aliases: ['userbox', 'caixa de usuario', 'babel'],
    category: 'notices',
    language: 'en',
    description:
      'Classic personal profile or language proficiency box ({{Userbox}} / {{Babel}}) used on user pages.',
    exampleSnippet:
      '{{Userbox|code=EN-N|title=Language|text=This contributor is a native English speaker.}}',
    params: [
      {
        key: 'code',
        label: 'Code / Badge (e.g., EN-N, PT-3, DEV)',
        placeholder: 'EN-N',
        defaultValue: 'EN-N',
      },
      {
        key: 'title',
        label: 'Category',
        placeholder: 'Language / Interest',
        defaultValue: 'Language',
      },
      {
        key: 'text',
        label: 'Profile description',
        placeholder: 'This contributor...',
        defaultValue: 'This contributor edits in English.',
        required: true,
      },
    ],
  },
  {
    id: 'navbox',
    name: 'Navbox',
    aliases: ['caixa de navegacao', 'navbox', 'navegacao'],
    category: 'navigation',
    language: 'en',
    description:
      'Horizontal Navbox-style navigation bar linking a collection or series of related articles.',
    exampleSnippet:
      '{{Navbox|title=WikiMaker Documentation Series|1=start|2=markdown-guide|3=ecossistema-wazzimagiygg}}',
    params: [
      {
        key: 'title',
        label: 'Navbox title',
        placeholder: 'Article series',
        defaultValue: 'Related articles',
        required: true,
      },
      {
        key: '1',
        label: 'First slug',
        placeholder: 'start',
        defaultValue: 'start',
      },
      {
        key: '2',
        label: 'Second slug',
        placeholder: 'markdown-guide',
        defaultValue: 'markdown-guide',
      },
      {
        key: '3',
        label: 'Third slug (optional)',
        placeholder: 'ecossistema-wazzimagiygg',
        defaultValue: 'ecossistema-wazzimagiygg',
      },
    ],
  },
  {
    id: 'artigo-em-serie',
    name: 'Part of a series',
    aliases: ['artigo em serie', 'serie', 'part of a series'],
    category: 'navigation',
    language: 'en',
    description:
      'Indicates that an entry belongs to a thematic series with links to the series index, previous, and next pages.',
    exampleSnippet:
      '{{Part of a series|series=WikiMaker Documentation|index=markdown-guide|previous=start|next=best-practices}}',
    params: [
      {
        key: 'series',
        label: 'Series name',
        placeholder: 'Thematic series',
        defaultValue: 'Editorial Guides',
        required: true,
      },
      {
        key: 'index',
        label: 'Series index slug (optional)',
        placeholder: 'markdown-guide',
        defaultValue: 'markdown-guide',
      },
      {
        key: 'previous',
        label: 'Previous slug (optional)',
        placeholder: 'start',
        defaultValue: 'start',
      },
      {
        key: 'next',
        label: 'Next slug (optional)',
        placeholder: 'best-practices',
        defaultValue: 'best-practices',
      },
    ],
  },
  {
    id: 'lista-dinamica',
    name: 'Dynamic list',
    aliases: ['lista dinamica', 'dynamic list', 'lista incompleta'],
    category: 'navigation',
    language: 'en',
    description:
      'Notice for open encyclopedic lists that may never be complete and welcome new referenced entries.',
    exampleSnippet: '{{Dynamic list|topic=wiki extensions and templates}}',
    params: [
      {
        key: 'topic',
        label: 'List subject (optional)',
        placeholder: 'documented items',
        defaultValue: 'documented entries',
      },
    ],
  },
  {
    id: 'documentacao',
    name: 'Documentation',
    aliases: ['documentacao', 'documentation', 'doc'],
    category: 'navigation',
    language: 'en',
    description:
      'Standard technical documentation header for Template:* pages and usage guides.',
    exampleSnippet:
      '{{Documentation|text=Review the supported parameters and examples before transcluding into main articles.}}',
    params: [
      {
        key: 'text',
        label: 'Documentation note',
        placeholder: 'Usage instructions...',
        defaultValue: 'This box displays official parameter documentation and transclusion examples.',
      },
    ],
  },
  {
    id: 'indice-toc',
    name: 'Compact TOC',
    aliases: ['indice', 'compact toc', 'tocright', 'toc'],
    category: 'navigation',
    language: 'en',
    description:
      'Indicates structured section navigation or alphabetical catalog navigation on the page.',
    exampleSnippet: '{{Compact TOC|Use the article headings or the sidebar to jump between sections.}}',
    params: [
      {
        key: '1',
        label: 'Navigation note (optional)',
        placeholder: 'Instruction...',
        defaultValue: 'Browse sections using the automatic sidebar table of contents.',
      },
    ],
  },
  {
    id: 'ancora',
    name: 'Anchor',
    aliases: ['ancora', 'anchor'],
    category: 'navigation',
    language: 'en',
    description:
      'Inserts an invisible HTML anchor marker for direct section links (#identifier).',
    exampleSnippet: '{{Anchor|special-section}}',
    params: [
      {
        key: '1',
        label: 'Anchor ID',
        placeholder: 'section-identifier',
        defaultValue: 'reference-section',
        required: true,
      },
    ],
  },
  {
    id: 'citar-periodico',
    name: 'Cite journal',
    aliases: ['citar periodico', 'citar revista', 'citar tese', 'cite thesis', 'cite journal'],
    category: 'navigation',
    language: 'en',
    description:
      'Academic citation for journal articles, periodicals, or theses with volume, DOI, and year (<ref>).',
    exampleSnippet:
      '{{Cite journal|title=Open Governance in Digital Encyclopedias|author=Costa, R.|journal=Open Science Journal|volume=12|year=2025|doi=10.1000/example}}',
    params: [
      {
        key: 'title',
        label: 'Study or article title',
        placeholder: 'Scientific title',
        defaultValue: 'Study on Open Knowledge',
        required: true,
      },
      {
        key: 'author',
        label: 'Author(s)',
        placeholder: 'Last, F.',
        defaultValue: 'Costa, R.',
      },
      {
        key: 'journal',
        label: 'Journal / Institution',
        placeholder: 'Journal or university name',
        defaultValue: 'Open Science Journal',
      },
      {
        key: 'year',
        label: 'Year',
        placeholder: '2026',
        defaultValue: '2026',
      },
      {
        key: 'doi',
        label: 'DOI (optional)',
        placeholder: '10.1000/...',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'citar-video',
    name: 'Cite AV media',
    aliases: ['citar video', 'citar youtube', 'cite av media', 'cite video'],
    category: 'navigation',
    language: 'en',
    description:
      'Bibliographic citation for videos, documentaries, or recorded talks; generates a <ref> footnote.',
    exampleSnippet:
      '{{Cite AV media|title=WazzimaGiygg Documentary|author=Official Channel|year=2026|url=https://wazzimagiygg.com/}}',
    params: [
      {
        key: 'title',
        label: 'Video or documentary title',
        placeholder: 'Media title',
        defaultValue: 'Project Presentation',
        required: true,
      },
      {
        key: 'author',
        label: 'Channel / Director',
        placeholder: 'Author or channel',
        defaultValue: 'WazzimaGiygg',
      },
      {
        key: 'year',
        label: 'Year / Date',
        placeholder: '2026',
        defaultValue: '2026',
      },
      {
        key: 'url',
        label: 'URL (optional)',
        placeholder: 'https://...',
        defaultValue: 'https://wazzimagiygg.com/',
      },
    ],
  },
  {
    id: 'citar-enciclopedia',
    name: 'Cite encyclopedia',
    aliases: ['citar enciclopedia', 'cite encyclopedia'],
    category: 'navigation',
    language: 'en',
    description:
      'Citation for an entry in an encyclopedia, dictionary, or collective reference work (<ref>).',
    exampleSnippet:
      '{{Cite encyclopedia|entry=Wiki|encyclopedia=Open Encyclopedia|publisher=Open Press|year=2025}}',
    params: [
      {
        key: 'entry',
        label: 'Entry title',
        placeholder: 'Cited entry',
        defaultValue: 'Wiki',
        required: true,
      },
      {
        key: 'encyclopedia',
        label: 'Encyclopedia / Dictionary',
        placeholder: 'Work title',
        defaultValue: 'Reference Encyclopedia',
      },
      {
        key: 'publisher',
        label: 'Publisher (optional)',
        placeholder: 'Publisher',
        defaultValue: '',
      },
      {
        key: 'year',
        label: 'Year (optional)',
        placeholder: '2026',
        defaultValue: '2026',
      },
    ],
  },
  {
    id: 'quote-box',
    name: 'Quote box',
    aliases: ['citacoes', 'wikiquote', 'quote box'],
    category: 'navigation',
    language: 'en',
    description:
      'Highlighted quotation box with context title, author, and cited work.',
    exampleSnippet:
      '{{Quote box|title=Historical Statement|text=Editorial transparency is the foundation of public trust.|author=Editorial Board}}',
    params: [
      {
        key: 'title',
        label: 'Box title',
        placeholder: 'Statement',
        defaultValue: 'Featured Quote',
      },
      {
        key: 'text',
        label: 'Quoted text',
        placeholder: 'Excerpt...',
        defaultValue: 'Editorial transparency is the foundation of public trust.',
        required: true,
      },
      {
        key: 'author',
        label: 'Author',
        placeholder: 'Author name',
        defaultValue: 'Editorial Board',
      },
    ],
  },
  {
    id: 'tl-etiqueta',
    name: 'Tl',
    aliases: ['etiqueta', 'tl', 'predef'],
    category: 'navigation',
    language: 'en',
    description:
      'Displays inline template syntax formatted as code (`{{Notice}}`), identical to Wikipedia {{Tl}}.',
    exampleSnippet: '{{Tl|Notice|type=warning}}',
    params: [
      {
        key: '1',
        label: 'Template name',
        placeholder: 'Notice',
        defaultValue: 'Notice',
        required: true,
      },
      {
        key: '2',
        label: 'Parameter example (optional)',
        placeholder: 'type=warning',
        defaultValue: '',
      },
    ],
  },
  {
    id: 'tecla-kbd',
    name: 'Key press',
    aliases: ['tecla', 'kbd', 'key press'],
    category: 'navigation',
    language: 'en',
    description:
      'Formats inline Wikipedia-style key combinations (e.g., `Ctrl` + `S` or `Enter`).',
    exampleSnippet: '{{Key press|Ctrl|S}}',
    params: [
      {
        key: '1',
        label: 'First key',
        placeholder: 'Ctrl',
        defaultValue: 'Ctrl',
        required: true,
      },
      {
        key: '2',
        label: 'Second key (optional)',
        placeholder: 'S',
        defaultValue: 'S',
      },
    ],
  },
  {
    id: 'conversao',
    name: 'Convert',
    aliases: ['conversao', 'converter', 'convert'],
    category: 'navigation',
    language: 'en',
    description:
      'Converts common units inline (km/mi, m/ft, kg/lb, °C/°F) just like Wikipedia {{Convert}}.',
    exampleSnippet: '{{Convert|100|km|mi}}',
    params: [
      {
        key: '1',
        label: 'Numeric value',
        placeholder: '100',
        defaultValue: '100',
        required: true,
      },
      {
        key: '2',
        label: 'Source unit (km, m, kg, C, mi, ft, lb, F)',
        placeholder: 'km',
        defaultValue: 'km',
        required: true,
      },
      {
        key: '3',
        label: 'Target unit (optional)',
        placeholder: 'mi',
        defaultValue: 'mi',
      },
    ],
  },
  {
    id: 'moeda',
    name: 'Currency',
    aliases: ['moeda', 'brl', 'usd', 'eur', 'currency'],
    category: 'navigation',
    language: 'en',
    description:
      'Formats standardized currency values inline (`$1,500`, `R$ 1,500`, `€100`).',
    exampleSnippet: '{{Currency|1500|USD}}',
    params: [
      {
        key: '1',
        label: 'Amount',
        placeholder: '1500',
        defaultValue: '1500',
        required: true,
      },
      {
        key: '2',
        label: 'Currency code (USD, EUR, GBP, BRL)',
        placeholder: 'USD',
        defaultValue: 'USD',
      },
    ],
  },
  {
    id: 'coordenadas',
    name: 'Coord',
    aliases: ['coordenadas', 'coord', 'coordinates'],
    category: 'navigation',
    language: 'en',
    description:
      'Formats inline latitude and longitude in Wikipedia {{Coord}} style with an external map link.',
    exampleSnippet: '{{Coord|-23.5505|-46.6333}}',
    params: [
      {
        key: '1',
        label: 'Latitude',
        placeholder: '-23.5505',
        defaultValue: '-23.5505',
        required: true,
      },
      {
        key: '2',
        label: 'Longitude',
        placeholder: '-46.6333',
        defaultValue: '-46.6333',
        required: true,
      },
    ],
  },
  {
    id: 'idade',
    name: 'Birth date and age',
    aliases: ['idade', 'age', 'data de nascimento', 'birth date and age'],
    category: 'navigation',
    language: 'en',
    description:
      'Formats a birth date and automatically calculates current age (`1990-05-15 (age 36)`).',
    exampleSnippet: '{{Birth date and age|1990|5|15}}',
    params: [
      {
        key: '1',
        label: 'Year',
        placeholder: '1990',
        defaultValue: '1990',
        required: true,
      },
      {
        key: '2',
        label: 'Month (1-12)',
        placeholder: '5',
        defaultValue: '5',
        required: true,
      },
      {
        key: '3',
        label: 'Day (1-31)',
        placeholder: '15',
        defaultValue: '15',
        required: true,
      },
    ],
  },
  {
    id: 'amostra-cor',
    name: 'Color sample',
    aliases: ['cor', 'color sample', 'swatch'],
    category: 'navigation',
    language: 'en',
    description:
      'Displays a color swatch reference and hex code (`🎨 #2563EB`), useful in visual identity tables.',
    exampleSnippet: '{{Color sample|#2563EB|Editorial Blue}}',
    params: [
      {
        key: '1',
        label: 'Hex code',
        placeholder: '#2563EB',
        defaultValue: '#2563EB',
        required: true,
      },
      {
        key: '2',
        label: 'Color name (optional)',
        placeholder: 'Editorial Blue',
        defaultValue: 'Editorial Blue',
      },
    ],
  },
  {
    id: 'identificador-bibliografico',
    name: 'DOI',
    aliases: ['isbn', 'doi', 'issn', 'arxiv'],
    category: 'navigation',
    language: 'en',
    description:
      'Formats bibliographic identifiers (ISBN, DOI, ISSN, arXiv) with a direct lookup link.',
    exampleSnippet: '{{DOI|10.1038/nature12373}}',
    params: [
      {
        key: 'type',
        label: 'Type (DOI, ISBN, ISSN, arXiv)',
        placeholder: 'DOI',
        defaultValue: 'DOI',
      },
      {
        key: '1',
        label: 'Identifier',
        placeholder: '10.1038/nature12373',
        defaultValue: '10.1038/nature12373',
        required: true,
      },
    ],
  },
  {
    id: 'sim-nao-tabela',
    name: 'Yes',
    aliases: ['sim', 'yes', 'nao', 'no', 'parcialmente', 'maybe', 'check', 'cross'],
    category: 'navigation',
    language: 'en',
    description:
      'Inline visual status markers (`✅ Yes`, `❌ No`, `⚠️ Partial`) commonly used in Wikipedia comparison tables (also accepts {{No}} and {{Maybe}}).',
    exampleSnippet: '{{Yes}} · {{No}} · {{Maybe}}',
    params: [
      {
        key: '1',
        label: 'Custom label (optional)',
        placeholder: 'Yes / Supported',
        defaultValue: 'Yes',
      },
    ],
  },
  // --- Additional Wikipedia Infobox Presets ---
  {
    id: 'info-filme',
    name: 'Infobox film',
    aliases: ['info/filme', 'info/serie', 'infobox film', 'infobox television'],
    category: 'infobox',
    language: 'en',
    description:
      'Wikipedia-style film or series infobox ({{Infobox film}} / {{Info/Filme}}) with director, genre, and runtime.',
    exampleSnippet:
      '{{Infobox film|title=Sample Film|Director=Sample Director|Genre=Documentary|Runtime=110 min|Year=2026}}',
    params: [
      {
        key: 'title',
        label: 'Film or series title',
        placeholder: 'Official title',
        defaultValue: 'Sample Documentary',
        required: true,
      },
      {
        key: 'Director',
        label: 'Director',
        placeholder: 'Director name',
        defaultValue: 'Independent Director',
      },
      {
        key: 'Genre',
        label: 'Genre',
        placeholder: 'Documentary, Drama...',
        defaultValue: 'Documentary',
      },
      {
        key: 'Runtime',
        label: 'Runtime',
        placeholder: '95 min',
        defaultValue: '95 min',
      },
      {
        key: 'Year',
        label: 'Release year',
        placeholder: '2026',
        defaultValue: '2026',
      },
    ],
  },
  {
    id: 'info-livro',
    name: 'Infobox book',
    aliases: ['info/livro', 'info/obra', 'infobox book'],
    category: 'infobox',
    language: 'en',
    description:
      'Wikipedia literary infobox ({{Infobox book}} / {{Info/Livro}}) with author, language, publisher, and page count.',
    exampleSnippet:
      '{{Infobox book|title=Sample Book|Author=Sample Author|Language=English|Publisher=Open Press|Pages=280|Year=2026}}',
    params: [
      {
        key: 'title',
        label: 'Book title',
        placeholder: 'Work title',
        defaultValue: 'Open Knowledge Handbook',
        required: true,
      },
      {
        key: 'Author',
        label: 'Author',
        placeholder: 'Author name',
        defaultValue: 'Sample Author',
      },
      {
        key: 'Language',
        label: 'Original language',
        placeholder: 'English',
        defaultValue: 'English',
      },
      {
        key: 'Publisher',
        label: 'Publisher',
        placeholder: 'Publisher name',
        defaultValue: 'Open Press',
      },
      {
        key: 'Pages',
        label: 'Pages',
        placeholder: '240',
        defaultValue: '240',
      },
    ],
  },
  {
    id: 'info-musica',
    name: 'Infobox album',
    aliases: ['info/musica', 'info/album', 'infobox album', 'infobox song'],
    category: 'infobox',
    language: 'en',
    description:
      'Wikipedia music infobox ({{Infobox album}} / {{Info/Álbum}}) for albums, singles, and soundtracks.',
    exampleSnippet:
      '{{Infobox album|title=Sample Album|Artist=Sample Band|Released=2026|Genre=Alternative Rock|Label=Independent}}',
    params: [
      {
        key: 'title',
        label: 'Album or song title',
        placeholder: 'Album title',
        defaultValue: 'Official Soundtrack',
        required: true,
      },
      {
        key: 'Artist',
        label: 'Artist / Band',
        placeholder: 'Artist name',
        defaultValue: 'Independent Artist',
      },
      {
        key: 'Genre',
        label: 'Genre',
        placeholder: 'Rock, Electronic, Folk...',
        defaultValue: 'Instrumental',
      },
      {
        key: 'Released',
        label: 'Release date',
        placeholder: '2026',
        defaultValue: '2026',
      },
      {
        key: 'Label',
        label: 'Record label',
        placeholder: 'Independent label',
        defaultValue: 'Independent',
      },
    ],
  },
  {
    id: 'info-personagem',
    name: 'Infobox character',
    aliases: ['info/personagem', 'infobox character'],
    category: 'infobox',
    language: 'en',
    description:
      'Wikipedia fictional character infobox ({{Infobox character}}) with work, creator, species, and affiliation.',
    exampleSnippet:
      '{{Infobox character|title=Sample Character|Work=Sample Series|Creator=Creative Studio|Species=Human|Affiliation=Central Alliance}}',
    params: [
      {
        key: 'title',
        label: 'Character name',
        placeholder: 'Full name',
        defaultValue: 'Sample Character',
        required: true,
      },
      {
        key: 'Work',
        label: 'Work / Universe',
        placeholder: 'Game, book, or series',
        defaultValue: 'Sample Universe',
      },
      {
        key: 'Creator',
        label: 'Creator(s)',
        placeholder: 'Author or studio',
        defaultValue: 'Creative Studio',
      },
      {
        key: 'Affiliation',
        label: 'Affiliation / Faction',
        placeholder: 'Group or team',
        defaultValue: 'Independent',
      },
    ],
  },
  {
    id: 'info-software',
    name: 'Infobox software',
    aliases: ['info/software', 'infobox software', 'info/aplicativo'],
    category: 'infobox',
    language: 'en',
    description:
      'Wikipedia software technical infobox ({{Infobox software}}) with developer, version, language, and license.',
    exampleSnippet:
      '{{Infobox software|title=WikiMaker Engine|Developer=WazzimaGiygg|Version=2.0|Language=TypeScript|License=Open Source}}',
    params: [
      {
        key: 'title',
        label: 'Software name',
        placeholder: 'Application name',
        defaultValue: 'Sample Software',
        required: true,
      },
      {
        key: 'Developer',
        label: 'Developer',
        placeholder: 'Author or organization',
        defaultValue: 'Open Community',
      },
      {
        key: 'Version',
        label: 'Stable release',
        placeholder: '1.0.0',
        defaultValue: '1.0.0',
      },
      {
        key: 'Language',
        label: 'Written in / Stack',
        placeholder: 'TypeScript, Rust, Python...',
        defaultValue: 'TypeScript',
      },
      {
        key: 'License',
        label: 'License',
        placeholder: 'MIT, GPLv3, Apache 2.0...',
        defaultValue: 'MIT',
      },
    ],
  },
  {
    id: 'info-evento',
    name: 'Infobox event',
    aliases: ['info/evento', 'info/acontecimento', 'infobox event'],
    category: 'infobox',
    language: 'en',
    description:
      'Summary infobox for historical events, conferences, and milestones ({{Infobox event}}).',
    exampleSnippet:
      '{{Infobox event|title=Open Conference 2026|Date=November 2026|Location=Online|Participants=Wiki Community|Outcome=Publication of Open Charter}}',
    params: [
      {
        key: 'title',
        label: 'Event name',
        placeholder: 'Event title',
        defaultValue: 'Sample Historical Event',
        required: true,
      },
      {
        key: 'Date',
        label: 'Date or period',
        placeholder: 'November 2026',
        defaultValue: 'November 2026',
      },
      {
        key: 'Location',
        label: 'Location',
        placeholder: 'City, Country',
        defaultValue: 'Online / Global',
      },
      {
        key: 'Outcome',
        label: 'Outcome / Impact',
        placeholder: 'Key consequences...',
        defaultValue: 'Documented in public sources',
      },
    ],
  },
  {
    id: 'info-universidade',
    name: 'Infobox university',
    aliases: ['info/universidade', 'info/escola', 'infobox university'],
    category: 'infobox',
    language: 'en',
    description:
      'Wikipedia academic infobox for universities, colleges, and research institutes ({{Infobox university}}).',
    exampleSnippet:
      '{{Infobox university|title=Sample University|Type=Public|Established=1934|Location=International|Students=25,000}}',
    params: [
      {
        key: 'title',
        label: 'Institution name',
        placeholder: 'Full name',
        defaultValue: 'Sample University',
        required: true,
      },
      {
        key: 'Type',
        label: 'Type (Public / Private)',
        placeholder: 'Public',
        defaultValue: 'Public',
      },
      {
        key: 'Established',
        label: 'Year established',
        placeholder: '1934',
        defaultValue: '1934',
      },
      {
        key: 'Location',
        label: 'Location',
        placeholder: 'City, Country',
        defaultValue: 'International',
      },
    ],
  },
  {
    id: 'taxobox',
    name: 'Taxobox',
    aliases: ['info/taxonomia', 'info/especie', 'taxocaixa', 'taxobox'],
    category: 'infobox',
    language: 'en',
    description:
      'Classic Wikipedia Taxobox for scientific classification of species (Kingdom, Phylum, Class, Order, Family, Species).',
    exampleSnippet:
      '{{Taxobox|title=Maned wolf|subtitle=Chrysocyon brachyurus|Kingdom=Animalia|Phylum=Chordata|Class=Mammalia|Family=Canidae|Species=C. brachyurus}}',
    params: [
      {
        key: 'title',
        label: 'Common name',
        placeholder: 'Species name',
        defaultValue: 'Maned wolf',
        required: true,
      },
      {
        key: 'subtitle',
        label: 'Binomial name',
        placeholder: 'Scientific species name',
        defaultValue: 'Chrysocyon brachyurus',
      },
      {
        key: 'Kingdom',
        label: 'Kingdom',
        placeholder: 'Animalia',
        defaultValue: 'Animalia',
      },
      {
        key: 'Class',
        label: 'Class',
        placeholder: 'Mammalia',
        defaultValue: 'Mammalia',
      },
      {
        key: 'Family',
        label: 'Family',
        placeholder: 'Canidae',
        defaultValue: 'Canidae',
      },
    ],
  },
  {
    id: 'chembox',
    name: 'Chembox',
    aliases: ['info/quimica', 'chembox', 'infobox element'],
    category: 'infobox',
    language: 'en',
    description:
      'Wikipedia-style Chembox technical card for chemical elements and compounds (Formula, Molar mass, Melting point).',
    exampleSnippet:
      '{{Chembox|title=Water|subtitle=Dihydrogen monoxide|Formula=H₂O|Molar mass=18.015 g/mol|Melting point=0 °C|Boiling point=100 °C}}',
    params: [
      {
        key: 'title',
        label: 'Substance or element name',
        placeholder: 'Water',
        defaultValue: 'Water',
        required: true,
      },
      {
        key: 'Formula',
        label: 'Chemical formula / Symbol',
        placeholder: 'H₂O',
        defaultValue: 'H₂O',
      },
      {
        key: 'Molar mass',
        label: 'Molar / atomic mass',
        placeholder: '18.015 g/mol',
        defaultValue: '18.015 g/mol',
      },
      {
        key: 'Melting point',
        label: 'Melting point',
        placeholder: '0 °C',
        defaultValue: '0 °C',
      },
    ],
  },
  {
    id: 'info-usuario',
    name: 'Infobox user',
    aliases: ['info/usuario', 'info/colaborador', 'infobox user'],
    category: 'infobox',
    language: 'en',
    description:
      'Profile box for contributor user pages ({{Infobox user}} / {{Info/Usuário}}).',
    exampleSnippet:
      '{{Infobox user|title=Wiki Contributor|Languages=English, Portuguese|Interests=History, Open Source|Status=Active}}',
    params: [
      {
        key: 'title',
        label: 'Contributor name',
        placeholder: 'Your wiki handle',
        defaultValue: 'Wiki Contributor',
        required: true,
      },
      {
        key: 'Languages',
        label: 'Languages',
        placeholder: 'English, Portuguese',
        defaultValue: 'English',
      },
      {
        key: 'Interests',
        label: 'Areas of interest',
        placeholder: 'Technology, History...',
        defaultValue: 'Documentation and Science',
      },
      {
        key: 'Status',
        label: 'Editorial status',
        placeholder: 'Active',
        defaultValue: 'Active',
      },
    ],
  },
  // --- Batch 3: Additional Wikipedia Templates (Notices, Talk, Citations, Utilities & Infoboxes) ---
  {
    id: 'wikificacao',
    name: 'Wikify',
    aliases: ['wikificacao', 'wikificar', 'wikify'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates that the entry needs wiki formatting (sections, bold lead title, and internal links).',
    exampleSnippet: '{{Wikify|reason=Add sections and internal links for key terms.|date=November 2026}}',
    params: [
      { key: 'reason', label: 'Reason', placeholder: 'Add sections and links...', defaultValue: 'Format sections and internal links.' },
      { key: 'date', label: 'Date', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'contextualizar',
    name: 'Context',
    aliases: ['contextualizar', 'context', 'falta contexto'],
    category: 'notices',
    language: 'en',
    description:
      'Flags that the lead paragraph does not clearly orient a general reader on the topic and field.',
    exampleSnippet: '{{Context|reason=Clarify the historical period and discipline in the introduction.}}',
    params: [
      { key: 'reason', label: 'What needs context', placeholder: 'Clarify field and period...', defaultValue: 'Clarify the scope and subject area in the introduction.' },
    ],
  },
  {
    id: 'revisao-tecnica',
    name: 'Copy edit',
    aliases: ['revisao', 'revisar', 'copyedit', 'fact check'],
    category: 'notices',
    language: 'en',
    description:
      'Requests spelling, grammar, and factual consistency review across the article.',
    exampleSnippet: '{{Copy edit|reason=Verify dates and standardize technical terminology.|date=November 2026}}',
    params: [
      { key: 'reason', label: 'Items to review', placeholder: 'Check dates and style...', defaultValue: 'Grammar copy edit and factual consistency check.' },
      { key: 'date', label: 'Date', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'mais-fontes',
    name: 'More citations needed',
    aliases: ['mais fontes', 'more citations needed', 'refimprove', 'fontes insuficientes'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates that the article has some references, but still needs additional citations for full verification.',
    exampleSnippet: '{{More citations needed|section=History|date=November 2026}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'History', defaultValue: '' },
      { key: 'date', label: 'Date', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'sem-notas',
    name: 'No footnotes',
    aliases: ['sem notas', 'no footnotes', 'more footnotes', 'sem notas de rodape'],
    category: 'notices',
    language: 'en',
    description:
      'The entry lists general bibliography, but lacks inline footnotes linking specific claims to sources.',
    exampleSnippet: '{{No footnotes|reason=Link body statements to the works listed in the bibliography.}}',
    params: [
      { key: 'reason', label: 'Guidance', placeholder: 'Add inline citations...', defaultValue: 'Insert inline citations (`<ref>`) linking paragraphs to sources.' },
    ],
  },
  {
    id: 'fonte-nao-confiavel',
    name: 'Unreliable source',
    aliases: ['fonte nao confiavel', 'unreliable source', 'fontes duvidosas'],
    category: 'notices',
    language: 'en',
    description:
      'Alerts readers that the article cites personal blogs, forums, or sources lacking editorial review.',
    exampleSnippet: '{{Unreliable source|reason=Replace forum references with journalistic or academic publications.}}',
    params: [
      { key: 'reason', label: 'Details', placeholder: 'Replace unreviewed sources...', defaultValue: 'Replace opinionated sources with independent, reliable references.' },
    ],
  },
  {
    id: 'conflito-de-interesses',
    name: 'COI',
    aliases: ['conflito de interesses', 'coi', 'conflict of interest', 'edicao remunerada'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates a possible personal, institutional, or commercial connection between an editor and the article subject.',
    exampleSnippet: '{{COI|reason=Drafted by an official representative; requires independent review.}}',
    params: [
      { key: 'reason', label: 'Note', placeholder: 'Reason for flagging...', defaultValue: 'Possible conflict of interest; impartial third-party review recommended.' },
    ],
  },
  {
    id: 'contraditorio',
    name: 'Contradict',
    aliases: ['contraditorio', 'contradict', 'inconsistente'],
    category: 'notices',
    language: 'en',
    description:
      'Flags internal contradictions between sections or discrepancies with data in related entries.',
    exampleSnippet: '{{Contradict|reason=The date in the infobox differs from the lead paragraph.}}',
    params: [
      { key: 'reason', label: 'Identified contradiction', placeholder: 'Describe the discrepancy...', defaultValue: 'Conflicting statements exist across sections and need reconciliation.' },
    ],
  },
  {
    id: 'confuso',
    name: 'Confusing',
    aliases: ['confuso', 'confusing', 'incompreensivel'],
    category: 'notices',
    language: 'en',
    description:
      'Warns that the current wording is unclear or fragmented, making it difficult for readers to follow.',
    exampleSnippet: '{{Confusing|section=Methodology|reason=Rewrite paragraphs using clear, well-defined terms.}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'Methodology', defaultValue: '' },
      { key: 'reason', label: 'Suggested improvement', placeholder: 'Clarify jargon...', defaultValue: 'Rewrite with clearer prose and logical structure.' },
    ],
  },
  {
    id: 'tom-ensaistico',
    name: 'Essay-like',
    aliases: ['tom ensaistico', 'ensaio', 'essay like', 'opinativo'],
    category: 'notices',
    language: 'en',
    description:
      'Flags text written like a personal essay or opinion piece rather than an encyclopedic article.',
    exampleSnippet: '{{Essay-like|reason=Remove subjective phrasing and present only verifiable facts.}}',
    params: [
      { key: 'reason', label: 'Required edits', placeholder: 'Adopt neutral tone...', defaultValue: 'Replace opinionated language with objective, sourced description.' },
    ],
  },
  {
    id: 'como-fazer',
    name: 'How-to',
    aliases: ['como fazer', 'howto', 'manual', 'guia passo a passo'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates that the entry is written as a step-by-step tutorial rather than descriptive encyclopedic text.',
    exampleSnippet: '{{How-to|reason=Convert imperative instructions into a conceptual overview of the process.}}',
    params: [
      { key: 'reason', label: 'Guidance', placeholder: 'Avoid step-by-step instructions...', defaultValue: 'Summarize how the subject works encyclopedically without imperative manuals.' },
    ],
  },
  {
    id: 'exemplos-excessivos',
    name: 'Excessive examples',
    aliases: ['exemplos excessivos', 'excessive examples', 'muitos exemplos'],
    category: 'notices',
    language: 'en',
    description:
      'Warns that a section accumulates redundant examples without clear editorial selection criteria.',
    exampleSnippet: '{{Excessive examples|section=Applications|reason=Keep only the most historically notable examples.}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'Applications', defaultValue: '' },
      { key: 'reason', label: 'Selection criteria', placeholder: 'Trim list...', defaultValue: 'Select only representative examples with documented notability.' },
    ],
  },
  {
    id: 'traducao-automatica',
    name: 'Rough translation',
    aliases: ['traducao automatica', 'rough translation', 'traducao de maquina'],
    category: 'notices',
    language: 'en',
    description:
      'Marks an article translated literally or mechanically from another language that needs native copy editing.',
    exampleSnippet: '{{Rough translation|language=Portuguese|reason=Fix idiomatic expressions and phrasing.}}',
    params: [
      { key: 'language', label: 'Source language', placeholder: 'Portuguese', defaultValue: 'Portuguese' },
      { key: 'reason', label: 'Details', placeholder: 'Review fluency...', defaultValue: 'Review syntax, technical terms, and false friends.' },
    ],
  },
  {
    id: 'especialista',
    name: 'Expert needed',
    aliases: ['especialista', 'expert needed', 'perito', 'revisao especializada'],
    category: 'notices',
    language: 'en',
    description:
      'Requests review from a contributor familiar with the technical or scientific discipline of the topic.',
    exampleSnippet: '{{Expert needed|area=Theoretical Physics|reason=Verify mathematical notation and formal definitions.}}',
    params: [
      { key: 'area', label: 'Subject area', placeholder: 'Theoretical Physics', defaultValue: 'subject area' },
      { key: 'reason', label: 'What to verify', placeholder: 'Validate technical terms...', defaultValue: 'Review conceptual accuracy and specialized terminology.' },
    ],
  },
  {
    id: 'sem-saida',
    name: 'Dead end',
    aliases: ['sem saida', 'dead end', 'beco sem saida', 'sem ligacoes'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates that the entry has few or no outgoing internal links connecting it to other wiki articles.',
    exampleSnippet: '{{Dead end|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'sem-categorias',
    name: 'Uncategorized',
    aliases: ['sem categorias', 'uncategorized', 'sem categoria', 'categorizar'],
    category: 'notices',
    language: 'en',
    description:
      'Flags that the article has not yet been assigned appropriate thematic categories or tags.',
    exampleSnippet: '{{Uncategorized|suggestion=Science and Technology}}',
    params: [
      { key: 'suggestion', label: 'Suggested category (optional)', placeholder: 'Science', defaultValue: '' },
    ],
  },
  {
    id: 'sem-imagem',
    name: 'Image requested',
    aliases: ['sem imagem', 'image requested', 'falta imagem', 'foto'],
    category: 'notices',
    language: 'en',
    description:
      'Requests an openly licensed photograph, diagram, map, or illustration to enrich the entry.',
    exampleSnippet: '{{Image requested|topic=Illustrative diagram of the system architecture}}',
    params: [
      { key: 'topic', label: 'Requested image description', placeholder: 'Photo or diagram...', defaultValue: 'Relevant photograph or explanatory diagram for the topic.' },
    ],
  },
  {
    id: 'falta-infobox',
    name: 'New infobox',
    aliases: ['falta infobox', 'new infobox', 'sem info'],
    category: 'notices',
    language: 'en',
    description:
      'Suggests adding a structured infobox (`{{Infobox ...}}`) at the top of the article to summarize key facts.',
    exampleSnippet: '{{New infobox|model=Infobox person}}',
    params: [
      { key: 'model', label: 'Suggested template', placeholder: 'Infobox person', defaultValue: 'Infobox' },
    ],
  },
  {
    id: 'renomear-pagina',
    name: 'Requested move',
    aliases: ['renomear', 'mover', 'requested move', 'mudar titulo'],
    category: 'notices',
    language: 'en',
    description:
      'Proposes renaming the article to a more accurate, common, or standardized title.',
    exampleSnippet: '{{Requested move|suggestion=Standardized New Title|reason=Follow common English naming conventions.}}',
    params: [
      { key: 'suggestion', label: 'Proposed new title', placeholder: 'New title...', defaultValue: 'Standardized title' },
      { key: 'reason', label: 'Rationale', placeholder: 'Common usage...', defaultValue: 'Alignment with naming conventions.' },
    ],
  },
  {
    id: 'introducao-curta',
    name: 'Lead too short',
    aliases: ['introducao curta', 'lead too short', 'resumo curto'],
    category: 'notices',
    language: 'en',
    description:
      'Warns that the lead paragraph is overly brief and does not summarize the main sections of the entry.',
    exampleSnippet: '{{Lead too short|reason=Expand the introduction to summarize context, history, and significance.}}',
    params: [
      { key: 'reason', label: 'Guidance', placeholder: 'Expand summary...', defaultValue: 'Summarize the main topics of the article in the opening lead.' },
    ],
  },
  {
    id: 'artigo-bom',
    name: 'Good article',
    aliases: ['artigo bom', 'good article', 'bom artigo'],
    category: 'notices',
    language: 'en',
    description:
      'Editorial badge certifying that the article meets quality, clarity, and verifiability standards.',
    exampleSnippet: '{{Good article|date=November 2026}}',
    params: [
      { key: 'date', label: 'Recognition date', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'lista-destacada',
    name: 'Featured list',
    aliases: ['lista destacada', 'featured list'],
    category: 'notices',
    language: 'en',
    description:
      'Editorial badge awarded to complete, well-structured, and thoroughly sourced lists.',
    exampleSnippet: '{{Featured list|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'aviso-legal',
    name: 'Legal disclaimer',
    aliases: ['aviso legal', 'legal disclaimer', 'aviso juridico'],
    category: 'notices',
    language: 'en',
    description:
      'Informational notice clarifying that articles on law or legislation do not constitute professional legal advice.',
    exampleSnippet: '{{Legal disclaimer}}',
    params: [],
  },
  {
    id: 'conteudo-sensivel',
    name: 'Content warning',
    aliases: ['conteudo sensivel', 'content warning', 'tema sensivel'],
    category: 'notices',
    language: 'en',
    description:
      'Neutral editorial notice informing readers that the entry documents sensitive historical or social subjects.',
    exampleSnippet: '{{Content warning|topic=Historical accounts of conflict and humanitarian impact}}',
    params: [
      { key: 'topic', label: 'Neutral description', placeholder: 'Subject covered...', defaultValue: 'This page covers sensitive subjects from a strictly documentary perspective.' },
    ],
  },
  {
    id: 'discussao-encerrada',
    name: 'Closed',
    aliases: ['discussao encerrada', 'closed', 'consenso encerrado', 'arquivado'],
    category: 'notices',
    language: 'en',
    description:
      'Records the formal closure and consensus reached in a talk page discussion.',
    exampleSnippet: '{{Closed|outcome=Proposal approved by editorial consensus.|responsible=Admin}}',
    params: [
      { key: 'outcome', label: 'Consensus summary', placeholder: 'Decision reached...', defaultValue: 'Consensus recorded; discussion closed to further edits.' },
      { key: 'responsible', label: 'Closed by', placeholder: 'Moderator', defaultValue: 'Moderation' },
    ],
  },
  // --- Talk, Voting, Hatnotes, Citations & Inline Utilities ---
  {
    id: 'ping-usuario',
    name: 'Ping',
    aliases: ['ping', 'responder', 'mention', 'notificar'],
    category: 'navigation',
    language: 'en',
    description:
      'Visually mentions and notifies a contributor in talk page replies (`@User`).',
    exampleSnippet: '{{Ping|Sample Editor}}',
    params: [
      { key: '1', label: 'Username', placeholder: 'Sample Editor', defaultValue: 'Collaborator', required: true },
    ],
  },
  {
    id: 'nao-assinou',
    name: 'Unsigned',
    aliases: ['nao assinou', 'unsigned', 'sem assinatura'],
    category: 'navigation',
    language: 'en',
    description:
      'Attributes authorship and timestamp to an unsigned comment on a talk page.',
    exampleSnippet: '{{Unsigned|Sample User|November 26, 2026}}',
    params: [
      { key: '1', label: 'Comment author', placeholder: 'User', defaultValue: 'Collaborator', required: true },
      { key: '2', label: 'Date/time (optional)', placeholder: 'November 26, 2026', defaultValue: '' },
    ],
  },
  {
    id: 'voto-apoio',
    name: 'Support',
    aliases: ['apoio', 'support', 'concordo'],
    category: 'navigation',
    language: 'en',
    description: 'Standard support vote marker in discussions and consensus reviews.',
    exampleSnippet: '{{Support}} I agree with the proposed merge.',
    params: [
      { key: '1', label: 'Custom label (optional)', placeholder: 'Support', defaultValue: '' },
    ],
  },
  {
    id: 'voto-discordo',
    name: 'Oppose',
    aliases: ['discordo', 'oppose', 'contra'],
    category: 'navigation',
    language: 'en',
    description: 'Standard oppose vote marker in discussions and consensus reviews.',
    exampleSnippet: '{{Oppose}} Both topics have enough independent sources to stand alone.',
    params: [
      { key: '1', label: 'Custom label (optional)', placeholder: 'Oppose', defaultValue: '' },
    ],
  },
  {
    id: 'voto-neutro',
    name: 'Neutral',
    aliases: ['neutro', 'neutral', 'comentario'],
    category: 'navigation',
    language: 'en',
    description: 'Neutral or analytical comment marker in votes and discussions.',
    exampleSnippet: '{{Neutral}} Waiting for additional sources before deciding.',
    params: [
      { key: '1', label: 'Custom label (optional)', placeholder: 'Neutral', defaultValue: '' },
    ],
  },
  {
    id: 'artigos-principais',
    name: 'Details',
    aliases: ['artigos principais', 'details', 'detalhes'],
    category: 'navigation',
    language: 'en',
    description: 'Section hatnote pointing to multiple related main articles.',
    exampleSnippet: '{{Details|start|markdown-guide}}',
    params: [
      { key: '1', label: 'First article', placeholder: 'start', defaultValue: 'start', required: true },
      { key: '2', label: 'Second article (optional)', placeholder: 'markdown-guide', defaultValue: '' },
    ],
  },
  {
    id: 'citar-imprensa',
    name: 'Cite press release',
    aliases: ['citar imprensa', 'citar comunicado', 'cite press release', 'comunicado'],
    category: 'navigation',
    language: 'en',
    description: 'Formats an official press release citation inside `<ref>`.',
    exampleSnippet: '{{Cite press release|title=Launch of Open Knowledge Platform|institution=Wiki Foundation|date=2026-11-10|url=https://example.org/release}}',
    params: [
      { key: 'title', label: 'Release title', placeholder: 'Official statement', defaultValue: 'Official press release', required: true },
      { key: 'institution', label: 'Institution / Issuer', placeholder: 'Organization', defaultValue: 'Press Office' },
      { key: 'date', label: 'Date', placeholder: '2026-11-10', defaultValue: '2026' },
      { key: 'url', label: 'URL (optional)', placeholder: 'https://...', defaultValue: '' },
    ],
  },
  {
    id: 'citar-mapa',
    name: 'Cite map',
    aliases: ['citar mapa', 'cite map', 'mapa'],
    category: 'navigation',
    language: 'en',
    description: 'Formats bibliographic citations for maps, topographic charts, or atlases inside `<ref>`.',
    exampleSnippet: '{{Cite map|title=Physical Map of the Southeast Region|cartography=National Survey|scale=1:1,000,000|year=2025}}',
    params: [
      { key: 'title', label: 'Map title', placeholder: 'Geographic Atlas', defaultValue: 'Topographic Map', required: true },
      { key: 'cartography', label: 'Agency / Cartographer', placeholder: 'USGS', defaultValue: 'Cartographic Institute' },
      { key: 'scale', label: 'Scale', placeholder: '1:1,000,000', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '2025', defaultValue: '2025' },
    ],
  },
  {
    id: 'citar-episodio',
    name: 'Cite episode',
    aliases: ['citar episodio', 'cite episode', 'episodio'],
    category: 'navigation',
    language: 'en',
    description: 'Formats references for TV series, documentary, or podcast episodes inside `<ref>`.',
    exampleSnippet: '{{Cite episode|title=Awakening the Network|series=History of Computing|season=1|number=3|year=2024}}',
    params: [
      { key: 'title', label: 'Episode title', placeholder: 'Pilot', defaultValue: 'Episode 1', required: true },
      { key: 'series', label: 'Series/program name', placeholder: 'Documentary Series', defaultValue: 'Program' },
      { key: 'season', label: 'Season', placeholder: '1', defaultValue: '1' },
      { key: 'number', label: 'Episode number', placeholder: '1', defaultValue: '1' },
      { key: 'year', label: 'Year', placeholder: '2024', defaultValue: '2024' },
    ],
  },
  {
    id: 'citar-jogo',
    name: 'Cite video game',
    aliases: ['citar jogo', 'cite video game', 'citar videogame'],
    category: 'navigation',
    language: 'en',
    description: 'Formats direct references to dialogue, levels, or in-game text inside `<ref>`.',
    exampleSnippet: '{{Cite video game|title=Stardew Valley|developer=ConcernedApe|platform=PC|year=2016|quote=Welcome to Pelican Town!}}',
    params: [
      { key: 'title', label: 'Game title', placeholder: 'Game name', defaultValue: 'Game Title', required: true },
      { key: 'developer', label: 'Developer', placeholder: 'Studio', defaultValue: '' },
      { key: 'platform', label: 'Platform', placeholder: 'PC', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '2024', defaultValue: '' },
      { key: 'quote', label: 'Quote / Scene (optional)', placeholder: 'Quoted line...', defaultValue: '' },
    ],
  },
  {
    id: 'citar-conferencia',
    name: 'Cite conference',
    aliases: ['citar conferencia', 'cite conference', 'anais'],
    category: 'navigation',
    language: 'en',
    description: 'Formats references for papers published in conference and symposium proceedings inside `<ref>`.',
    exampleSnippet: '{{Cite conference|title=Open Distributed Systems|author=Mendes, A.|conference=International Computing Symposium|year=2025}}',
    params: [
      { key: 'title', label: 'Paper title', placeholder: 'Presented paper', defaultValue: 'Conference Paper', required: true },
      { key: 'author', label: 'Author(s)', placeholder: 'Last, F.', defaultValue: '' },
      { key: 'conference', label: 'Conference name', placeholder: 'Symposium...', defaultValue: 'Conference Proceedings' },
      { key: 'year', label: 'Year', placeholder: '2025', defaultValue: '2025' },
    ],
  },
  {
    id: 'citar-lei',
    name: 'Cite act',
    aliases: ['citar lei', 'lei', 'decreto', 'cite act'],
    category: 'navigation',
    language: 'en',
    description: 'Formats citations of statutes, decrees, constitutions, and regulatory acts inside `<ref>`.',
    exampleSnippet: '{{Cite act|number=Law No. 12.965/2014|title=Internet Civil Rights Framework|jurisdiction=Brazil|article=Art. 3}}',
    params: [
      { key: 'number', label: 'Act / Statute number', placeholder: 'Law No. 12.965/2014', defaultValue: 'Act', required: true },
      { key: 'title', label: 'Short title', placeholder: 'Statute title', defaultValue: '' },
      { key: 'jurisdiction', label: 'Jurisdiction', placeholder: 'Brazil / US / EU', defaultValue: '' },
      { key: 'article', label: 'Article / Section', placeholder: 'Sec. 1', defaultValue: '' },
    ],
  },
  {
    id: 'citar-relatorio',
    name: 'Cite report',
    aliases: ['citar relatorio', 'cite report', 'relatorio', 'citar documento'],
    category: 'navigation',
    language: 'en',
    description: 'Formats references for technical reports, statistical bulletins, and whitepapers inside `<ref>`.',
    exampleSnippet: '{{Cite report|title=Global Connectivity Outlook|institution=UNESCO|year=2025|url=https://example.org/report}}',
    params: [
      { key: 'title', label: 'Report title', placeholder: 'Annual Report', defaultValue: 'Technical Report', required: true },
      { key: 'institution', label: 'Institution', placeholder: 'Organization', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '2025', defaultValue: '2025' },
      { key: 'url', label: 'URL (optional)', placeholder: 'https://...', defaultValue: '' },
    ],
  },
  {
    id: 'carece-de-pagina',
    name: 'Page needed',
    aliases: ['carece de pagina', 'page needed', 'pagina?'],
    category: 'navigation',
    language: 'en',
    description: 'Inline tag requesting the exact page number for a book or document citation.',
    exampleSnippet: 'The author defended this thesis{{Page needed}} in their main work.',
    params: [],
  },
  {
    id: 'ligacao-inativa',
    name: 'Dead link',
    aliases: ['ligacao inativa', 'dead link', 'link quebrado'],
    category: 'navigation',
    language: 'en',
    description: 'Inline tag `[dead link]` indicating that the original external URL is offline.',
    exampleSnippet: 'Archived reference{{Dead link|date=November 2026}}.',
    params: [
      { key: 'date', label: 'Check date (optional)', placeholder: 'November 2026', defaultValue: '' },
    ],
  },
  {
    id: 'exemplo-necessario',
    name: 'Example needed',
    aliases: ['exemplo necessario', 'example needed', 'exemplo?'],
    category: 'navigation',
    language: 'en',
    description: 'Inline tag requesting a concrete example to illustrate an abstract statement.',
    exampleSnippet: 'Several languages adopt this paradigm{{Example needed}}.',
    params: [],
  },
  {
    id: 'por-quem',
    name: 'By whom?',
    aliases: ['por quem', 'por quem?', 'by whom', 'by whom?', 'segundo quem', 'segundo quem?'],
    category: 'navigation',
    language: 'en',
    description: 'Inline tag `[by whom?]` challenging vague attributions such as "experts say".',
    exampleSnippet: 'The measure was praised by critics{{By whom?}} at the time.',
    params: [],
  },
  {
    id: 'como-tag',
    name: 'How?',
    aliases: ['como', 'como?', 'how', 'how?'],
    category: 'navigation',
    language: 'en',
    description: 'Inline tag `[how?]` asking for clarification on the mechanism or method mentioned.',
    exampleSnippet: 'The protocol accelerates synchronization{{How?}} across nodes.',
    params: [],
  },
  {
    id: 'porque-tag',
    name: 'Why?',
    aliases: ['por que', 'por que?', 'porque', 'porque?', 'why', 'why?'],
    category: 'navigation',
    language: 'en',
    description: 'Inline tag `[why?]` asking for a causal explanation behind a claim.',
    exampleSnippet: 'The project was relocated to another city{{Why?}}.',
    params: [],
  },
  {
    id: 'melhor-fonte',
    name: 'Better source needed',
    aliases: ['melhor fonte', 'better source needed', 'fonte melhor'],
    category: 'navigation',
    language: 'en',
    description: 'Inline tag `[better source needed]` when the current reference is weak or overly secondary.',
    exampleSnippet: 'The record was set in 2019{{Better source needed}}.',
    params: [],
  },
  {
    id: 'duvidoso-tag',
    name: 'Dubious',
    aliases: ['duvidoso', 'dubious', 'contestado'],
    category: 'navigation',
    language: 'en',
    description: 'Inline tag `[dubious – discuss]` flagging a disputed factual statement.',
    exampleSnippet: 'The city had two million inhabitants in the 16th century{{Dubious}}.',
    params: [],
  },
  {
    id: 'data-formatada',
    name: 'Date',
    aliases: ['data', 'date'],
    category: 'navigation',
    language: 'en',
    description: 'Formats numeric dates (`day|month|year`) in standard encyclopedic English style.',
    exampleSnippet: '{{Date|26|11|2026}}',
    params: [
      { key: '1', label: 'Day', placeholder: '26', defaultValue: '26', required: true },
      { key: '2', label: 'Month (1-12)', placeholder: '11', defaultValue: '11', required: true },
      { key: '3', label: 'Year', placeholder: '2026', defaultValue: '2026', required: true },
    ],
  },
  {
    id: 'porcentagem',
    name: 'Percentage',
    aliases: ['porcentagem', 'pct', 'percentage'],
    category: 'navigation',
    language: 'en',
    description: 'Automatically computes and displays the percentage between part and total (`{{Percentage|25|100}}`).',
    exampleSnippet: '{{Percentage|3|4|1}}',
    params: [
      { key: '1', label: 'Part (numerator)', placeholder: '3', defaultValue: '1', required: true },
      { key: '2', label: 'Total (denominator)', placeholder: '4', defaultValue: '4', required: true },
      { key: '3', label: 'Decimal places', placeholder: '1', defaultValue: '1' },
    ],
  },
  {
    id: 'ipa-fonetica',
    name: 'IPA',
    aliases: ['ipa', 'afi', 'pronuncia', 'pronunciation'],
    category: 'navigation',
    language: 'en',
    description: 'Formats phonetic transcriptions in the International Phonetic Alphabet (IPA).',
    exampleSnippet: '{{IPA|ˌwɪkɪˈpiːdiə}}',
    params: [
      { key: '1', label: 'IPA transcription', placeholder: 'ˌwɪkɪˈpiːdiə', defaultValue: 'ɪɡˈzɑːmpəl', required: true },
    ],
  },
  {
    id: 'lang-idioma',
    name: 'Lang',
    aliases: ['lang', 'idioma', 'estrangeiro'],
    category: 'navigation',
    language: 'en',
    description: 'Tags a foreign-language term or phrase with its ISO language code.',
    exampleSnippet: '{{Lang|la|Alea iacta est}}',
    params: [
      { key: '1', label: 'Language code (la, fr, pt, ja...)', placeholder: 'la', defaultValue: 'la', required: true },
      { key: '2', label: 'Text in language', placeholder: 'Foreign text', defaultValue: 'Example', required: true },
    ],
  },
  {
    id: 'nihongo',
    name: 'Nihongo',
    aliases: ['nihongo', 'japones'],
    category: 'navigation',
    language: 'en',
    description: 'Classic Wikipedia formatting for Japanese terms (English, Kanji/Kana, and Hepburn Romaji).',
    exampleSnippet: '{{Nihongo|Encyclopedia|百科事典|Hyakka jiten}}',
    params: [
      { key: '1', label: 'English term', placeholder: 'Encyclopedia', defaultValue: 'Term', required: true },
      { key: '2', label: 'Kanji / Kana', placeholder: '百科事典', defaultValue: '' },
      { key: '3', label: 'Romaji', placeholder: 'Hyakka jiten', defaultValue: '' },
    ],
  },
  {
    id: 'codigo-inline',
    name: 'Code',
    aliases: ['codigo', 'code', 'syntax'],
    category: 'navigation',
    language: 'en',
    description: 'Formats a short code snippet or command inline in monospace type.',
    exampleSnippet: '{{Code|npm run build}}',
    params: [
      { key: '1', label: 'Code snippet', placeholder: 'console.log()', defaultValue: 'code()', required: true },
    ],
  },
  {
    id: 'tag-xml',
    name: 'Tag',
    aliases: ['tag', 'htmltag', 'xml'],
    category: 'navigation',
    language: 'en',
    description: 'Displays formatted HTML/XML/Wiki tag names (`<ref>...</ref>`) for documentation.',
    exampleSnippet: '{{Tag|ref|Footnote content}}',
    params: [
      { key: '1', label: 'Tag name', placeholder: 'ref', defaultValue: 'div', required: true },
      { key: '2', label: 'Inner content (optional)', placeholder: '...', defaultValue: '' },
    ],
  },
  {
    id: 'ocultar-caixa',
    name: 'Collapse',
    aliases: ['ocultar', 'collapse', 'esconder', 'caixa expansivel'],
    category: 'navigation',
    language: 'en',
    description: 'Structured box with a prominent header for appendices, long lists, or notes.',
    exampleSnippet: '{{Collapse|title=Full version history|content=v1.0 (2024) · v2.0 (2025) · v3.0 (2026)}}',
    params: [
      { key: 'title', label: 'Box header', placeholder: 'Additional details', defaultValue: 'Supplementary content', required: true },
      { key: 'content', label: 'Content', placeholder: 'Text or items...', defaultValue: 'Listed details.', required: true },
    ],
  },
  {
    id: 'barra-de-progresso',
    name: 'Progress bar',
    aliases: ['barra de progresso', 'progresso', 'progress bar'],
    category: 'navigation',
    language: 'en',
    description: 'Visual percentage progress indicator for collaborative projects and editorial goals.',
    exampleSnippet: '{{Progress bar|65|Translation milestone completed}}',
    params: [
      { key: '1', label: 'Percentage (0 to 100)', placeholder: '65', defaultValue: '50', required: true },
      { key: '2', label: 'Caption (optional)', placeholder: 'Progress...', defaultValue: '' },
    ],
  },
  {
    id: 'efn-nota',
    name: 'Efn',
    aliases: ['efn', 'nota explicativa', 'notelist'],
    category: 'navigation',
    language: 'en',
    description: 'Inserts a supplementary explanatory footnote separate from bibliographic references.',
    exampleSnippet: 'The term emerged in the 1990s{{Efn|Originally coined in European academic symposia.}}.',
    params: [
      { key: '1', label: 'Explanatory note text', placeholder: 'Supplementary note...', defaultValue: 'Explanatory note.', required: true },
    ],
  },
  {
    id: 'circa-data',
    name: 'Circa',
    aliases: ['circa', 'aprox'],
    category: 'navigation',
    language: 'en',
    description: 'Standardizes approximate historical dates using `c.` (around).',
    exampleSnippet: '{{Circa|1450|1455}}',
    params: [
      { key: '1', label: 'Start year', placeholder: '1450', defaultValue: '1500', required: true },
      { key: '2', label: 'End year (optional)', placeholder: '1455', defaultValue: '' },
    ],
  },
  {
    id: 'seculo-romano',
    name: 'Century',
    aliases: ['seculo', 'century'],
    category: 'navigation',
    language: 'en',
    description: 'Converts a cardinal number into standard century notation.',
    exampleSnippet: '{{Century|21}}',
    params: [
      { key: '1', label: 'Century number', placeholder: '21', defaultValue: '21', required: true },
    ],
  },
  // --- Additional Wikipedia Infoboxes ---
  {
    id: 'info-cidade',
    name: 'Infobox settlement',
    aliases: ['info/cidade', 'info/municipio', 'infobox settlement', 'infobox city'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for cities, municipalities, districts, and urban settlements.',
    exampleSnippet:
      '{{Infobox settlement|title=Curitiba|Country=Brazil|State=Paraná|Established=March 29, 1693|Population=1,773,718|Area=435 km²}}',
    params: [
      { key: 'title', label: 'City name', placeholder: 'São Paulo', defaultValue: 'Sample City', required: true },
      { key: 'Country', label: 'Country', placeholder: 'Brazil', defaultValue: 'International' },
      { key: 'State', label: 'State / Province', placeholder: 'State', defaultValue: 'Province' },
      { key: 'Population', label: 'Population', placeholder: '1,000,000', defaultValue: '1,000,000' },
      { key: 'Area', label: 'Total area', placeholder: '435 km²', defaultValue: '435 km²' },
    ],
  },
  {
    id: 'info-artista',
    name: 'Infobox musical artist',
    aliases: ['info/artista', 'info/musico', 'infobox musical artist', 'infobox artist'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for musicians, bands, painters, and visual artists.',
    exampleSnippet:
      '{{Infobox musical artist|name=Horizon Band|Origin=Rio de Janeiro, Brazil|Genre=Indie, Alternative rock|Years active=2015–present|Label=Independent}}',
    params: [
      { key: 'name', label: 'Artist / Band name', placeholder: 'Artist name', defaultValue: 'Sample Artist', required: true },
      { key: 'Origin', label: 'Origin', placeholder: 'City, Country', defaultValue: 'International' },
      { key: 'Genre', label: 'Artistic/musical genre', placeholder: 'Indie Rock', defaultValue: 'Contemporary' },
      { key: 'Years active', label: 'Years active', placeholder: '2015–present', defaultValue: 'Active' },
    ],
  },
  {
    id: 'info-serie',
    name: 'Infobox television',
    aliases: ['info/serie', 'info/tv', 'infobox television', 'info/anime'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for television series, streaming shows, animations, and anime.',
    exampleSnippet:
      '{{Infobox television|title=Horizons|Format=Television series|Genre=Science fiction|Seasons=3|Episodes=24|Network=Open Channel}}',
    params: [
      { key: 'title', label: 'Series title', placeholder: 'Series name', defaultValue: 'Sample Series', required: true },
      { key: 'Genre', label: 'Genre', placeholder: 'Drama, Sci-Fi', defaultValue: 'Drama' },
      { key: 'Seasons', label: 'Seasons', placeholder: '3', defaultValue: '1' },
      { key: 'Episodes', label: 'Episodes', placeholder: '24', defaultValue: '10' },
      { key: 'Network', label: 'Network / Platform', placeholder: 'TV / Streaming', defaultValue: 'Streaming' },
    ],
  },
  {
    id: 'info-album',
    name: 'Infobox album',
    aliases: ['info/album', 'infobox album'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for studio albums, compilations, and live recordings.',
    exampleSnippet:
      '{{Infobox album|title=Southern Winds|Artist=Horizon Band|Released=August 14, 2024|Genre=Indie, Folk|Length=42:18|Label=North Records}}',
    params: [
      { key: 'title', label: 'Album title', placeholder: 'Album name', defaultValue: 'Sample Album', required: true },
      { key: 'Artist', label: 'Artist / Band', placeholder: 'Artist', defaultValue: 'Artist' },
      { key: 'Released', label: 'Release date', placeholder: '2024', defaultValue: '2024' },
      { key: 'Genre', label: 'Genre', placeholder: 'Rock, Folk', defaultValue: 'Musical' },
      { key: 'Length', label: 'Total length', placeholder: '42:18', defaultValue: '40:00' },
    ],
  },
  {
    id: 'info-cancao',
    name: 'Infobox song',
    aliases: ['info/cancao', 'info/single', 'infobox song'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for individual songs, singles, and compositions.',
    exampleSnippet:
      '{{Infobox song|title=Morning Light|Artist=Clara Nunes|Album=Open Song|Released=2023|Writer=Clara Nunes|Length=3:45}}',
    params: [
      { key: 'title', label: 'Song title', placeholder: 'Song name', defaultValue: 'Sample Song', required: true },
      { key: 'Artist', label: 'Performer', placeholder: 'Artist', defaultValue: 'Artist' },
      { key: 'Album', label: 'Album', placeholder: 'Album', defaultValue: 'Single' },
      { key: 'Released', label: 'Released', placeholder: '2024', defaultValue: '2024' },
      { key: 'Length', label: 'Length', placeholder: '3:45', defaultValue: '3:30' },
    ],
  },
  {
    id: 'info-clube',
    name: 'Infobox football club',
    aliases: ['info/clube', 'info/futebol', 'infobox football club'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for football clubs and sports associations.',
    exampleSnippet:
      '{{Infobox football club|name=Athletic Model|Founded=1912|Ground=Central Arena|Capacity=45,000|League=Premier Division|Manager=R. Silva}}',
    params: [
      { key: 'name', label: 'Club name', placeholder: 'Sports Club', defaultValue: 'Sample Club', required: true },
      { key: 'Founded', label: 'Year founded', placeholder: '1912', defaultValue: '1920' },
      { key: 'Ground', label: 'Stadium / Arena', placeholder: 'Central Stadium', defaultValue: 'Municipal Stadium' },
      { key: 'League', label: 'Main competition', placeholder: 'First Division', defaultValue: 'National League' },
    ],
  },
  {
    id: 'info-atleta',
    name: 'Infobox sportsperson',
    aliases: ['info/atleta', 'info/futebolista', 'infobox sportsperson', 'infobox football biography'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for Olympic athletes, footballers, and professional sportspeople.',
    exampleSnippet:
      '{{Infobox sportsperson|name=Lucas Andrade|Sport=Football|Position=Midfielder|Nationality=Brazilian|Current club=Athletic Model}}',
    params: [
      { key: 'name', label: 'Athlete name', placeholder: 'Full name', defaultValue: 'Sample Athlete', required: true },
      { key: 'Sport', label: 'Sport / Discipline', placeholder: 'Football / Athletics', defaultValue: 'Athletics' },
      { key: 'Position', label: 'Position / Event', placeholder: 'Forward', defaultValue: 'Starter' },
      { key: 'Nationality', label: 'Nationality', placeholder: 'International', defaultValue: 'International' },
    ],
  },
  {
    id: 'info-politico',
    name: 'Infobox officeholder',
    aliases: ['info/politico', 'infobox officeholder'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for heads of state, governors, legislators, and public officials.',
    exampleSnippet:
      '{{Infobox officeholder|name=Helena Tavares|Office=Senator|Term=2023–present|Party=Democratic Party|Born=1972}}',
    params: [
      { key: 'name', label: 'Official name', placeholder: 'Full name', defaultValue: 'Sample Official', required: true },
      { key: 'Office', label: 'Public office', placeholder: 'Minister / Governor', defaultValue: 'Public Office' },
      { key: 'Term', label: 'Term in office', placeholder: '2023–2027', defaultValue: '2023–present' },
      { key: 'Party', label: 'Party / Coalition', placeholder: 'Independent', defaultValue: 'Independent' },
    ],
  },
  {
    id: 'info-cientista',
    name: 'Infobox scientist',
    aliases: ['info/cientista', 'infobox scientist'],
    category: 'infobox',
    language: 'en',
    description: 'Biographical infobox dedicated to scientists, researchers, and inventors.',
    exampleSnippet:
      '{{Infobox scientist|name=Dr. Beatriz Costa|Field=Astrophysics|Institutions=National Observatory|Known for=Exoplanet mapping|Awards=Open Science Medal}}',
    params: [
      { key: 'name', label: 'Scientist name', placeholder: 'Full name', defaultValue: 'Sample Scientist', required: true },
      { key: 'Field', label: 'Scientific field', placeholder: 'Physics, Biology...', defaultValue: 'Exact Sciences' },
      { key: 'Institutions', label: 'Institution', placeholder: 'University / Institute', defaultValue: 'Research Institute' },
      { key: 'Known for', label: 'Primary contribution', placeholder: 'Discovery or theory', defaultValue: 'Fundamental research' },
    ],
  },
  {
    id: 'info-edificio',
    name: 'Infobox building',
    aliases: ['info/edificio', 'info/construcao', 'infobox building'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for historic buildings, skyscrapers, museums, and architectural landmarks.',
    exampleSnippet:
      '{{Infobox building|name=Science Museum|Location=Belo Horizonte, Brazil|Architect=O. Mendes|Opened=1998|Height=48 m}}',
    params: [
      { key: 'name', label: 'Building name', placeholder: 'Palace / Tower', defaultValue: 'Sample Building', required: true },
      { key: 'Location', label: 'City / Country', placeholder: 'City, Country', defaultValue: 'International' },
      { key: 'Architect', label: 'Architect', placeholder: 'Name', defaultValue: 'Undisclosed' },
      { key: 'Opened', label: 'Year opened', placeholder: '1998', defaultValue: '2000' },
    ],
  },
  {
    id: 'info-aeroporto',
    name: 'Infobox airport',
    aliases: ['info/aeroporto', 'info/estacao', 'infobox airport', 'infobox station'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for international airports, transit hubs, and railway/metro stations.',
    exampleSnippet:
      '{{Infobox airport|name=Central International Airport|IATA=CWB|ICAO=SBCT|City=Curitiba|Opened=1946|Operator=Airport Authority}}',
    params: [
      { key: 'name', label: 'Airport/station name', placeholder: 'Airport...', defaultValue: 'Sample Airport', required: true },
      { key: 'IATA', label: 'IATA / Station code', placeholder: 'GRU', defaultValue: 'XXX' },
      { key: 'ICAO', label: 'ICAO code', placeholder: 'SBGR', defaultValue: 'XXXX' },
      { key: 'City', label: 'City served', placeholder: 'City', defaultValue: 'City' },
    ],
  },
  {
    id: 'info-linguagem',
    name: 'Infobox programming language',
    aliases: ['info/linguagem', 'info/idioma', 'infobox programming language', 'infobox language'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for programming languages or natural human languages.',
    exampleSnippet:
      '{{Infobox programming language|name=TypeScript|Paradigm=Multi-paradigm, static typing|Designer=Microsoft|First appeared=2012|Filename extensions=.ts, .tsx}}',
    params: [
      { key: 'name', label: 'Language name', placeholder: 'TypeScript', defaultValue: 'Sample Language', required: true },
      { key: 'Paradigm', label: 'Paradigm / Family', placeholder: 'Functional, OOP', defaultValue: 'Multi-paradigm' },
      { key: 'Designer', label: 'Designer / Speakers', placeholder: 'Author / Region', defaultValue: 'Community' },
      { key: 'First appeared', label: 'Year / ISO code', placeholder: '2012', defaultValue: '2020' },
    ],
  },
  {
    id: 'info-astro',
    name: 'Infobox planet',
    aliases: ['info/astro', 'info/planeta', 'infobox planet'],
    category: 'infobox',
    language: 'en',
    description: 'Astronomical infobox for planets, stars, moons, comets, and galaxies.',
    exampleSnippet:
      '{{Infobox planet|name=Mars|Type=Terrestrial planet|Mean radius=3,389.5 km|Orbital period=687 days|Satellites=2 (Phobos and Deimos)}}',
    params: [
      { key: 'name', label: 'Celestial body', placeholder: 'Mars', defaultValue: 'Sample Celestial Body', required: true },
      { key: 'Type', label: 'Classification', placeholder: 'Terrestrial planet', defaultValue: 'Celestial body' },
      { key: 'Mean radius', label: 'Radius / Diameter', placeholder: '3,389 km', defaultValue: '1,000 km' },
      { key: 'Orbital period', label: 'Orbital period', placeholder: '365 days', defaultValue: '365 days' },
    ],
  },
  {
    id: 'info-elemento',
    name: 'Infobox element',
    aliases: ['info/elemento', 'infobox element'],
    category: 'infobox',
    language: 'en',
    description: 'Periodic table infobox for chemical elements.',
    exampleSnippet:
      '{{Infobox element|name=Carbon|Symbol=C|Atomic number=6|Atomic weight=12.011 u|Group=Nonmetal|Phase at STP=Solid}}',
    params: [
      { key: 'name', label: 'Element name', placeholder: 'Carbon', defaultValue: 'Sample Element', required: true },
      { key: 'Symbol', label: 'Chemical symbol', placeholder: 'C', defaultValue: 'X' },
      { key: 'Atomic number', label: 'Atomic number (Z)', placeholder: '6', defaultValue: '1' },
      { key: 'Atomic weight', label: 'Atomic weight', placeholder: '12.011 u', defaultValue: '1.008 u' },
    ],
  },
  {
    id: 'info-doenca',
    name: 'Infobox medical condition',
    aliases: ['info/doenca', 'infobox medical condition'],
    category: 'infobox',
    language: 'en',
    description: 'Clinical and medical infobox for health conditions and pathologies.',
    exampleSnippet:
      '{{Infobox medical condition|name=Migraine|Specialty=Neurology|Symptoms=Throbbing headache, photophobia|ICD-11=8A80}}',
    params: [
      { key: 'name', label: 'Medical condition', placeholder: 'Condition name', defaultValue: 'Sample Condition', required: true },
      { key: 'Specialty', label: 'Specialty', placeholder: 'Neurology', defaultValue: 'Internal Medicine' },
      { key: 'Symptoms', label: 'Common symptoms', placeholder: 'Pain, fever...', defaultValue: 'Variable' },
      { key: 'ICD-11', label: 'ICD code', placeholder: '8A80', defaultValue: '—' },
    ],
  },
  {
    id: 'info-conflito',
    name: 'Infobox military conflict',
    aliases: ['info/conflito', 'info/batalha', 'infobox military conflict'],
    category: 'infobox',
    language: 'en',
    description: 'Historiographical infobox for wars, campaigns, and historical battles.',
    exampleSnippet:
      '{{Infobox military conflict|name=Sample Historical Battle|Date=1815|Location=Central Europe|Result=Peace treaty|Belligerents=Force A vs. Force B}}',
    params: [
      { key: 'name', label: 'Conflict name', placeholder: 'Battle of...', defaultValue: 'Sample Conflict', required: true },
      { key: 'Date', label: 'Date / Period', placeholder: '1815', defaultValue: '19th century' },
      { key: 'Location', label: 'Location', placeholder: 'Region', defaultValue: 'Historical region' },
      { key: 'Result', label: 'Result', placeholder: 'Peace treaty', defaultValue: 'Documented' },
    ],
  },
  {
    id: 'info-premio',
    name: 'Infobox award',
    aliases: ['info/premio', 'infobox award'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for scientific, literary, film, and civic awards and honors.',
    exampleSnippet:
      '{{Infobox award|name=Camões Prize|Country=Portugal and Brazil|Presented by=Governments of Portugal and Brazil|First awarded=1989|Category=Portuguese-language literature}}',
    params: [
      { key: 'name', label: 'Award name', placeholder: 'Nobel Prize', defaultValue: 'Sample Award', required: true },
      { key: 'Country', label: 'Country / Scope', placeholder: 'International', defaultValue: 'International' },
      { key: 'Presented by', label: 'Awarding institution', placeholder: 'Academy', defaultValue: 'Committee' },
      { key: 'First awarded', label: 'Year established', placeholder: '1989', defaultValue: '2000' },
    ],
  },
  {
    id: 'info-jornal',
    name: 'Infobox newspaper',
    aliases: ['info/jornal', 'info/revista', 'infobox newspaper', 'infobox journal'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for newspapers, magazines, news outlets, and scientific journals.',
    exampleSnippet:
      '{{Infobox newspaper|name=Science Today Journal|Type=Monthly periodical|Founded=1982|Language=English|Headquarters=London}}',
    params: [
      { key: 'name', label: 'Publication name', placeholder: 'Newspaper / Journal', defaultValue: 'Sample Publication', required: true },
      { key: 'Type', label: 'Frequency / Type', placeholder: 'Daily / Monthly', defaultValue: 'Periodical' },
      { key: 'Founded', label: 'Year founded', placeholder: '1982', defaultValue: '2000' },
      { key: 'Language', label: 'Language', placeholder: 'English', defaultValue: 'English' },
    ],
  },
  // --- Batch 4: Additional Popular Wikipedia Templates (250+ total) ---
  {
    id: 'vandalismo',
    name: 'Uw-vandalism',
    aliases: ['vandalismo', 'uw-vandalism', 'aviso vandalismo'],
    category: 'notices',
    language: 'en',
    description:
      'User talk page warning about destructive edits or unjustified removal of content.',
    exampleSnippet: '{{Uw-vandalism|page=start|level=1}}',
    params: [
      { key: 'page', label: 'Affected page (optional)', placeholder: 'start', defaultValue: '' },
      { key: 'level', label: 'Warning level (1 to 4)', placeholder: '1', defaultValue: '1' },
    ],
  },
  {
    id: 'teste-edicao',
    name: 'Uw-test',
    aliases: ['teste', 'uw-test', 'edicao de teste'],
    category: 'notices',
    language: 'en',
    description:
      'Friendly educational message for new editors who made accidental test edits in articles.',
    exampleSnippet: '{{Uw-test|page=start}}',
    params: [
      { key: 'page', label: 'Tested page (optional)', placeholder: 'start', defaultValue: '' },
    ],
  },
  {
    id: 'aviso-spam',
    name: 'Uw-spam',
    aliases: ['aviso spam', 'uw-spam', 'links promocionais'],
    category: 'notices',
    language: 'en',
    description:
      'Talk page warning against repeated insertion of promotional copy or spam external links.',
    exampleSnippet: '{{Uw-spam|page=start}}',
    params: [
      { key: 'page', label: 'Affected page (optional)', placeholder: 'start', defaultValue: '' },
    ],
  },
  {
    id: 'remocao-conteudo',
    name: 'Uw-delete',
    aliases: ['remocao de conteudo', 'uw-delete', 'apagamento indevido'],
    category: 'notices',
    language: 'en',
    description:
      'Educational notice when an editor removes sourced paragraphs without providing an edit summary reason.',
    exampleSnippet: '{{Uw-delete|page=start}}',
    params: [
      { key: 'page', label: 'Affected page (optional)', placeholder: 'start', defaultValue: '' },
    ],
  },
  {
    id: 'sem-consenso',
    name: 'No consensus',
    aliases: ['sem consenso', 'discutido', 'debate em curso'],
    category: 'notices',
    language: 'en',
    description:
      'Signals that recent changes to the entry are awaiting editorial consensus on the talk page.',
    exampleSnippet: '{{No consensus|reason=Discuss section structure before making further reverts.}}',
    params: [
      { key: 'reason', label: 'Discussion summary', placeholder: 'Dispute reason...', defaultValue: 'Controversial changes should be aligned on the talk page first.' },
    ],
  },
  {
    id: 'fusao-historico',
    name: 'History merge',
    aliases: ['fusao de historico', 'history merge', 'histmerge'],
    category: 'notices',
    language: 'en',
    description:
      'Requests administrators to technically merge the revision histories of two duplicate pages.',
    exampleSnippet: '{{History merge|target=start|reason=Article recreated via copy-and-paste.}}',
    params: [
      { key: 'target', label: 'Target slug', placeholder: 'start', defaultValue: 'start' },
      { key: 'reason', label: 'Reason', placeholder: 'Split history...', defaultValue: 'Unify edit history to preserve author attribution.' },
    ],
  },
  {
    id: 'transferir-wikcionario',
    name: 'Transwiki Wiktionary',
    aliases: ['wikcionario', 'transwiki', 'dicionario'],
    category: 'notices',
    language: 'en',
    description:
      'Flags purely lexical entries or brief definitions better suited for a dictionary.',
    exampleSnippet: '{{Transwiki Wiktionary|reason=Content limited to etymological definition of the term.}}',
    params: [
      { key: 'reason', label: 'Note', placeholder: 'Lexical definition...', defaultValue: 'Entry has strictly dictionary-like scope.' },
    ],
  },
  {
    id: 'transferir-wikisource',
    name: 'Transwiki Wikisource',
    aliases: ['wikisource', 'texto integral', 'documento fonte'],
    category: 'notices',
    language: 'en',
    description:
      'Alerts that the page reproduces the full text of a historical document or public-domain literary work.',
    exampleSnippet: '{{Transwiki Wikisource|work=Historical Charter of 1888}}',
    params: [
      { key: 'work', label: 'Document title', placeholder: 'Original document', defaultValue: 'Source document' },
    ],
  },
  {
    id: 'transferir-wikinoticias',
    name: 'Transwiki Wikinews',
    aliases: ['wikinoticias', 'estilo jornalistico', 'noticiario'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates that the text is written like a breaking news report rather than an encyclopedic synthesis.',
    exampleSnippet: '{{Transwiki Wikinews|reason=Rewrite from a historical and impersonal perspective.}}',
    params: [
      { key: 'reason', label: 'Required edit', placeholder: 'Adopt encyclopedic style...', defaultValue: 'The text uses ephemeral journalistic tone instead of encyclopedic style.' },
    ],
  },
  {
    id: 'nao-enciclopedico',
    name: 'Unencyclopedic',
    aliases: ['nao enciclopedico', 'unencyclopedic', 'fora do escopo'],
    category: 'notices',
    language: 'en',
    description:
      'Flags material outside encyclopedic scope (pamphlets, personal manifestos, commercial brochures).',
    exampleSnippet: '{{Unencyclopedic|reason=Structured like a promotional manifesto without sources.}}',
    params: [
      { key: 'reason', label: 'Reason', placeholder: 'Out of scope...', defaultValue: 'Content does not match the informative purpose of an encyclopedia.' },
    ],
  },
  {
    id: 'variante-linguistica',
    name: 'Language variety',
    aliases: ['variante linguistica', 'pt br', 'pt pt', 'ortografia'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates the regional spelling variety originally adopted in the article to maintain consistency.',
    exampleSnippet: '{{Language variety|variety=American English}}',
    params: [
      { key: 'variety', label: 'Adopted variety', placeholder: 'American English', defaultValue: 'English' },
    ],
  },
  {
    id: 'linguagem-tecnica',
    name: 'Technical',
    aliases: ['linguagem tecnica', 'technical', 'jargao'],
    category: 'notices',
    language: 'en',
    description:
      'Warns that the article uses overly specialized jargon, asking for an accessible introduction for general readers.',
    exampleSnippet: '{{Technical|area=Pure Mathematics|reason=Add an intuitive explanation in the introduction.}}',
    params: [
      { key: 'area', label: 'Subject area', placeholder: 'Science / Law...', defaultValue: 'specialized field' },
      { key: 'reason', label: 'Suggestion', placeholder: 'Simplify introduction...', defaultValue: 'Add an accessible overview before formal technical definitions.' },
    ],
  },
  {
    id: 'secao-longa',
    name: 'Overly detailed',
    aliases: ['secao longa', 'seccao longa', 'overly detailed', 'detalhamento excessivo'],
    category: 'notices',
    language: 'en',
    description:
      'Indicates that a section has become overly long or granular and can be summarized.',
    exampleSnippet: '{{Overly detailed|section=Timeline|reason=Condense minor events while keeping essential facts.}}',
    params: [
      { key: 'section', label: 'Section name', placeholder: 'History', defaultValue: 'This section' },
      { key: 'reason', label: 'Reason', placeholder: 'Summarize details...', defaultValue: 'Trim excessive minutiae in favor of encyclopedic conciseness.' },
    ],
  },
  {
    id: 'atualizar-apos',
    name: 'Update after',
    aliases: ['atualizar apos', 'update after', 'prazo'],
    category: 'notices',
    language: 'en',
    description:
      'Marks a statement with a scheduled review date after an upcoming milestone or term end.',
    exampleSnippet: '{{Update after|2027|Check outcome after the election or project completion.}}',
    params: [
      { key: '1', label: 'Target year / date', placeholder: '2027', defaultValue: '2027', required: true },
      { key: '2', label: 'What to check', placeholder: 'Confirm completion...', defaultValue: 'Review figures after the indicated milestone date.' },
    ],
  },
  {
    id: 'morte-recente',
    name: 'Recent death',
    aliases: ['morte recente', 'recent death', 'falecimento recente'],
    category: 'notices',
    language: 'en',
    description:
      'Classic Wikipedia editorial notice for biographies of individuals who died recently.',
    exampleSnippet: '{{Recent death|name=Sample Figure}}',
    params: [
      { key: 'name', label: 'Name (optional)', placeholder: 'Person name', defaultValue: '' },
    ],
  },
  {
    id: 'homonimos',
    name: 'Surname',
    aliases: ['homonimos', 'surname', 'given name', 'lista de nomes'],
    category: 'notices',
    language: 'en',
    description:
      'Identifies name index pages listing people or places that share the same surname or given name.',
    exampleSnippet: '{{Surname|Silva}}',
    params: [
      { key: '1', label: 'Shared name or term', placeholder: 'Silva', defaultValue: 'this name' },
    ],
  },
  {
    id: 'esboco-bio',
    name: 'Bio-stub',
    aliases: ['esboco-bio', 'bio-stub', 'esboco biografia'],
    category: 'notices',
    language: 'en',
    description: 'Marks a short biographical entry as a biographical stub.',
    exampleSnippet: '{{Bio-stub|Scientists and researchers}}',
    params: [{ key: '1', label: 'Biographical field', placeholder: 'Biographies', defaultValue: 'Biographies' }],
  },
  {
    id: 'esboco-geo',
    name: 'Geo-stub',
    aliases: ['esboco-geo', 'geo-stub', 'esboco geografia'],
    category: 'notices',
    language: 'en',
    description: 'Marks a short article about cities, rivers, or places as a geographic stub.',
    exampleSnippet: '{{Geo-stub|Cities and Geography}}',
    params: [{ key: '1', label: 'Region or topic', placeholder: 'Geography', defaultValue: 'Geography' }],
  },
  {
    id: 'esboco-ciencia',
    name: 'Science-stub',
    aliases: ['esboco-ciencia', 'science-stub', 'esboco tecnologia'],
    category: 'notices',
    language: 'en',
    description: 'Marks a brief scientific or technical entry as a science stub.',
    exampleSnippet: '{{Science-stub|Physics and Computing}}',
    params: [{ key: '1', label: 'Discipline', placeholder: 'Science and Technology', defaultValue: 'Science and Technology' }],
  },
  {
    id: 'esboco-jogos',
    name: 'Vg-stub',
    aliases: ['esboco-jogos', 'vg-stub', 'esboco videogame'],
    category: 'notices',
    language: 'en',
    description: 'Marks a short article about video games or game mechanics as a topic stub.',
    exampleSnippet: '{{Vg-stub|Video Games}}',
    params: [{ key: '1', label: 'Franchise or genre', placeholder: 'Video Games', defaultValue: 'Video Games' }],
  },
  {
    id: 'wikiprojeto',
    name: 'WikiProject',
    aliases: ['wikiprojeto', 'wikiproject', 'projeto editorial'],
    category: 'notices',
    language: 'en',
    description:
      'Talk page banner linking the entry to a WikiProject with quality and importance ratings.',
    exampleSnippet: '{{WikiProject|project=Technology and Software|quality=4|importance=High}}',
    params: [
      { key: 'project', label: 'WikiProject name', placeholder: 'Technology', defaultValue: 'WikiMaker Editorial', required: true },
      { key: 'quality', label: 'Quality level (1-6)', placeholder: '3', defaultValue: '3' },
      { key: 'importance', label: 'Importance (Low, Mid, High)', placeholder: 'High', defaultValue: 'Mid' },
    ],
  },
  {
    id: 'arquivo-bot',
    name: 'Auto-archive',
    aliases: ['arquivo automatico', 'autoarchive', 'configuracao arquivo'],
    category: 'notices',
    language: 'en',
    description:
      'Informs active talk pages that inactive discussion threads are periodically archived.',
    exampleSnippet: '{{Auto-archive|days=90}}',
    params: [{ key: 'days', label: 'Threshold in days', placeholder: '90', defaultValue: '90' }],
  },
  {
    id: 'em-votacao',
    name: 'RfC',
    aliases: ['em votacao', 'rfc', 'consulta publica'],
    category: 'notices',
    language: 'en',
    description:
      'Invites the community to weigh in on a Request for Comment (RfC) or open consultation.',
    exampleSnippet: '{{RfC|topic=Standardization of topic infoboxes|deadline=November 30, 2026}}',
    params: [
      { key: 'topic', label: 'Topic under consultation', placeholder: 'Editorial proposal...', defaultValue: 'Open editorial proposal for community comment', required: true },
      { key: 'deadline', label: 'Deadline', placeholder: 'November 30, 2026', defaultValue: 'Open' },
    ],
  },
  {
    id: 'pagina-usuario',
    name: 'Userpage',
    aliases: ['pagina de usuario', 'userpage', 'perfil colaborador'],
    category: 'notices',
    language: 'en',
    description:
      'Standard banner declaring that the page belongs to an individual contributor and is not an encyclopedia article.',
    exampleSnippet: '{{Userpage|user=Sample Editor}}',
    params: [{ key: 'user', label: 'Username', placeholder: 'Collaborator', defaultValue: 'Collaborator' }],
  },
  {
    id: 'pagina-testes',
    name: 'User sandbox',
    aliases: ['pagina de testes', 'sandbox', 'rascunho'],
    category: 'notices',
    language: 'en',
    description:
      'Banner identifying a personal draft area for experimenting with wiki syntax (`{{User sandbox}}`).',
    exampleSnippet: '{{User sandbox|author=Sample Editor}}',
    params: [{ key: 'author', label: 'Contributor (optional)', placeholder: 'Editor', defaultValue: '' }],
  },
  // --- Navigation, Hatnotes, Citations, Timelines, Math & Utilities ---
  {
    id: 'hatnote',
    name: 'Hatnote',
    aliases: ['hatnote', 'nota topo'],
    category: 'navigation',
    language: 'en',
    description: 'Freeform top hatnote guiding reader navigation before the main article text.',
    exampleSnippet: '{{Hatnote|This article covers the classic architecture; for the modern style, see [[start]].}}',
    params: [{ key: '1', label: 'Note text', placeholder: 'Guidance...', defaultValue: 'Top navigation hatnote.', required: true }],
  },
  {
    id: 'distinguir',
    name: 'Distinguish2',
    aliases: ['distinguir', 'distinguish2'],
    category: 'navigation',
    language: 'en',
    description: 'Custom top hatnote to distinguish two similar terms with a freeform explanation.',
    exampleSnippet: '{{Distinguish2|Not to be confused with [[markdown-guide|Markdown Guide]], which covers editing syntax.}}',
    params: [{ key: '1', label: 'Distinction message', placeholder: 'Not to be confused with...', defaultValue: 'Not to be confused with [[start|Home Page]].', required: true }],
  },
  {
    id: 'ver-categoria',
    name: 'See category',
    aliases: ['ver categoria', 'see category', 'categoria'],
    category: 'navigation',
    language: 'en',
    description: 'Points directly to a thematic category related to the current section.',
    exampleSnippet: '{{See category|Technology}}',
    params: [{ key: '1', label: 'Category name', placeholder: 'Technology', defaultValue: 'General', required: true }],
  },
  {
    id: 'tracklist',
    name: 'Tracklist',
    aliases: ['tracklist', 'lista de faixas', 'faixas'],
    category: 'navigation',
    language: 'en',
    description: 'Formats a music album or soundtrack tracklist with track names and durations.',
    exampleSnippet: '{{Tracklist|title=Side A|track1=Overture (3:12)|track2=Horizon (4:05)|track3=Epilogue (5:18)}}',
    params: [
      { key: 'title', label: 'Disc/side title', placeholder: 'Tracks', defaultValue: 'Track listing' },
      { key: 'track1', label: 'Track 1', placeholder: 'Title (3:10)', defaultValue: 'Track 1 (3:20)' },
      { key: 'track2', label: 'Track 2', placeholder: 'Title (4:00)', defaultValue: 'Track 2 (4:05)' },
      { key: 'track3', label: 'Track 3', placeholder: 'Title (4:30)', defaultValue: 'Track 3 (3:50)' },
    ],
  },
  {
    id: 'cronologia',
    name: 'Timeline',
    aliases: ['cronologia', 'timeline', 'linha do tempo'],
    category: 'navigation',
    language: 'en',
    description: 'Chronological succession strip displaying previous, current, and next items in a series or edition.',
    exampleSnippet: '{{Timeline|theme=World Cups|prev=2022|current=2026|next=2030}}',
    params: [
      { key: 'theme', label: 'Series or theme', placeholder: 'Editions', defaultValue: 'Timeline' },
      { key: 'prev', label: 'Previous', placeholder: '2022', defaultValue: 'Previous' },
      { key: 'current', label: 'Current', placeholder: '2026', defaultValue: 'Current', required: true },
      { key: 'next', label: 'Next', placeholder: '2030', defaultValue: 'Next' },
    ],
  },
  {
    id: 'caixa-sucessao',
    name: 'Succession box',
    aliases: ['sucessao', 'succession box', 'antecessor'],
    category: 'navigation',
    language: 'en',
    description: 'Classic Wikipedia succession box for offices, mandates, and titles showing predecessor and successor.',
    exampleSnippet: '{{Succession box|role=Editorial Director|period=2022–2026|predecessor=Ana Silva|successor=Carlos Mendes}}',
    params: [
      { key: 'role', label: 'Office or title', placeholder: 'Office held', defaultValue: 'Office', required: true },
      { key: 'period', label: 'Period', placeholder: '2022–2026', defaultValue: '2022–2026' },
      { key: 'predecessor', label: 'Predecessor', placeholder: 'Previous holder', defaultValue: '—' },
      { key: 'successor', label: 'Successor', placeholder: 'Next holder', defaultValue: '—' },
    ],
  },
  {
    id: 'commons',
    name: 'Commons',
    aliases: ['commons', 'wikimedia commons', 'galeria'],
    category: 'navigation',
    language: 'en',
    description: 'Link box pointing to a related media gallery or multimedia archive.',
    exampleSnippet: '{{Commons|Modern Architecture}}',
    params: [{ key: '1', label: 'Archive category', placeholder: 'Topic', defaultValue: 'Media Archive', required: true }],
  },
  {
    id: 'link-wikcionario',
    name: 'Wiktionary',
    aliases: ['link wikcionario', 'wiktionary', 'definicao'],
    category: 'navigation',
    language: 'en',
    description: 'Sidebar link box pointing to lexical and etymological lookup on Wiktionary.',
    exampleSnippet: '{{Wiktionary|encyclopedia}}',
    params: [{ key: '1', label: 'Lexical entry', placeholder: 'word', defaultValue: 'term', required: true }],
  },
  {
    id: 'link-wikiquote',
    name: 'Wikiquote',
    aliases: ['link wikiquote', 'citacoes relacionadas', 'wikiquote'],
    category: 'navigation',
    language: 'en',
    description: 'Sidebar link box pointing to collected quotations attributed to an author or topic.',
    exampleSnippet: '{{Wikiquote|Machado de Assis}}',
    params: [{ key: '1', label: 'Author or topic', placeholder: 'Name', defaultValue: 'Author', required: true }],
  },
  {
    id: 'citar-podcast',
    name: 'Cite podcast',
    aliases: ['citar podcast', 'cite podcast', 'podcast'],
    category: 'navigation',
    language: 'en',
    description: 'Formats bibliographic citations for podcast episodes inside `<ref>`.',
    exampleSnippet: '{{Cite podcast|title=Networked Computing|program=Open Science Podcast|host=Lopes, R.|year=2025}}',
    params: [
      { key: 'title', label: 'Episode title', placeholder: 'Episode...', defaultValue: 'Podcast Episode', required: true },
      { key: 'program', label: 'Podcast name', placeholder: 'Podcast...', defaultValue: 'Podcast' },
      { key: 'host', label: 'Host / Guest', placeholder: 'Name', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '2025', defaultValue: '2025' },
    ],
  },
  {
    id: 'citar-entrevista',
    name: 'Cite interview',
    aliases: ['citar entrevista', 'cite interview', 'entrevista'],
    category: 'navigation',
    language: 'en',
    description: 'Formats citations for interviews given by public figures or specialists inside `<ref>`.',
    exampleSnippet: '{{Cite interview|interviewee=Dr. Helena Souza|interviewer=Research Review|title=The future of open data|year=2025}}',
    params: [
      { key: 'interviewee', label: 'Interviewee', placeholder: 'Name', defaultValue: 'Interviewee', required: true },
      { key: 'interviewer', label: 'Interviewer / Outlet', placeholder: 'Outlet', defaultValue: '' },
      { key: 'title', label: 'Interview title', placeholder: 'Title', defaultValue: 'Interview' },
      { key: 'year', label: 'Year', placeholder: '2025', defaultValue: '2025' },
    ],
  },
  {
    id: 'citar-discurso',
    name: 'Cite speech',
    aliases: ['citar discurso', 'cite speech', 'discurso'],
    category: 'navigation',
    language: 'en',
    description: 'Formats references for public addresses, keynote lectures, and speeches inside `<ref>`.',
    exampleSnippet: '{{Cite speech|author=R. Oliveira|title=Opening of the Digital Forum|event=International Forum|year=2024}}',
    params: [
      { key: 'author', label: 'Speaker', placeholder: 'Name', defaultValue: 'Speaker', required: true },
      { key: 'title', label: 'Speech title', placeholder: 'Address...', defaultValue: 'Speech' },
      { key: 'event', label: 'Event / Venue', placeholder: 'Conference', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '2024', defaultValue: '2024' },
    ],
  },
  {
    id: 'citar-tweet',
    name: 'Cite tweet',
    aliases: ['citar tweet', 'citar post', 'cite tweet', 'rede social'],
    category: 'navigation',
    language: 'en',
    description: 'Formats references for official announcements posted on verified social media accounts inside `<ref>`.',
    exampleSnippet: '{{Cite tweet|user=@official_example|text=We confirm the opening of the public archive.|date=2026-10-12}}',
    params: [
      { key: 'user', label: 'Handle (@user)', placeholder: '@account', defaultValue: '@account', required: true },
      { key: 'text', label: 'Summary or excerpt', placeholder: 'Official post...', defaultValue: 'Official post', required: true },
      { key: 'date', label: 'Date', placeholder: '2026-10-12', defaultValue: '2026' },
    ],
  },
  {
    id: 'citar-arquivo',
    name: 'Cite archive',
    aliases: ['citar arquivo', 'cite archive', 'arquivo historico'],
    category: 'navigation',
    language: 'en',
    description: 'Formats references for historical records, manuscripts, and archival collections inside `<ref>`.',
    exampleSnippet: '{{Cite archive|document=Founding Minutes No. 04|archive=National Archives|collection=Republic Fund|year=1932}}',
    params: [
      { key: 'document', label: 'Document name', placeholder: 'Manuscript / Minutes', defaultValue: 'Archival Document', required: true },
      { key: 'archive', label: 'Institution / Archive', placeholder: 'National Archives', defaultValue: 'Public Archive' },
      { key: 'collection', label: 'Collection / Fond', placeholder: 'Collection', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '1932', defaultValue: '' },
    ],
  },
  {
    id: 'citar-software',
    name: 'Cite software',
    aliases: ['citar software', 'cite software', 'manual software'],
    category: 'navigation',
    language: 'en',
    description: 'Formats references for technical documentation, software releases, and repositories inside `<ref>`.',
    exampleSnippet: '{{Cite software|name=WikiMaker Core|version=2.4|developer=Open Community|year=2026}}',
    params: [
      { key: 'name', label: 'Software name', placeholder: 'Software', defaultValue: 'Software', required: true },
      { key: 'version', label: 'Version / Release', placeholder: '1.0', defaultValue: '' },
      { key: 'developer', label: 'Author / Project', placeholder: 'Team', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '2026', defaultValue: '2026' },
    ],
  },
  {
    id: 'citar-patente',
    name: 'Cite patent',
    aliases: ['citar patente', 'cite patent', 'patente'],
    category: 'navigation',
    language: 'en',
    description: 'Formats citations for industrial patent registrations (INPI/USPTO/EPO) inside `<ref>`.',
    exampleSnippet: '{{Cite patent|number=US102024001234|title=Distributed Indexing System|holder=Open Lab|year=2024}}',
    params: [
      { key: 'number', label: 'Patent number', placeholder: 'US102024...', defaultValue: 'PAT-0001', required: true },
      { key: 'title', label: 'Invention title', placeholder: 'Title', defaultValue: 'Patented invention' },
      { key: 'holder', label: 'Inventor / Assignee', placeholder: 'Name', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '2024', defaultValue: '2024' },
    ],
  },
  {
    id: 'data-falecimento',
    name: 'Death date and age',
    aliases: ['data de falecimento', 'death date and age', 'falecimento'],
    category: 'navigation',
    language: 'en',
    description: 'Displays date of death and automatically calculates age at death (`death_yr|mo|day|birth_yr|mo|day`).',
    exampleSnippet: '{{Death date and age|2015|8|20|1940|5|10}}',
    params: [
      { key: '1', label: 'Death year', placeholder: '2015', defaultValue: '2015', required: true },
      { key: '2', label: 'Death month', placeholder: '8', defaultValue: '8', required: true },
      { key: '3', label: 'Death day', placeholder: '20', defaultValue: '20', required: true },
      { key: '4', label: 'Birth year', placeholder: '1940', defaultValue: '1940', required: true },
      { key: '5', label: 'Birth month', placeholder: '5', defaultValue: '5' },
      { key: '6', label: 'Birth day', placeholder: '10', defaultValue: '10' },
    ],
  },
  {
    id: 'inicio-fim',
    name: 'Start and end dates',
    aliases: ['inicio e fim', 'start and end dates', 'periodo'],
    category: 'navigation',
    language: 'en',
    description: 'Formats standardized chronological ranges (`2010–2026` or `2020–present`).',
    exampleSnippet: '{{Start and end dates|2010|2026}}',
    params: [
      { key: '1', label: 'Start year or date', placeholder: '2010', defaultValue: '2020', required: true },
      { key: '2', label: 'End year or date (empty = present)', placeholder: '2026', defaultValue: 'present' },
    ],
  },
  {
    id: 'duracao-tempo',
    name: 'Duration',
    aliases: ['duracao', 'duration', 'tempo'],
    category: 'navigation',
    language: 'en',
    description: 'Formats durations for films, tracks, or events (`h|m|s` or `m|s`).',
    exampleSnippet: '{{Duration|1|42|15}}',
    params: [
      { key: '1', label: 'Hours (or minutes if 2 args)', placeholder: '1', defaultValue: '0' },
      { key: '2', label: 'Minutes', placeholder: '42', defaultValue: '45' },
      { key: '3', label: 'Seconds (optional)', placeholder: '15', defaultValue: '' },
    ],
  },
  {
    id: 'formatnum',
    name: 'Formatnum',
    aliases: ['formatnum', 'numero', 'val'],
    category: 'navigation',
    language: 'en',
    description: 'Formats large numbers with thousands separators and optional unit (`1,250,000 km²`).',
    exampleSnippet: '{{Formatnum|1250000|km²}}',
    params: [
      { key: '1', label: 'Number', placeholder: '1250000', defaultValue: '1000', required: true },
      { key: '2', label: 'Unit (optional)', placeholder: 'km²', defaultValue: '' },
    ],
  },
  {
    id: 'fracao',
    name: 'Frac',
    aliases: ['fracao', 'frac', 'sfrac'],
    category: 'navigation',
    language: 'en',
    description: 'Formats readable mathematical fractions and mixed numbers (`3 1/4` or `1/2`).',
    exampleSnippet: '{{Frac|3|1|4}}',
    params: [
      { key: '1', label: 'Numerator (or whole number if 3 args)', placeholder: '1', defaultValue: '1', required: true },
      { key: '2', label: 'Denominator (or numerator)', placeholder: '2', defaultValue: '2', required: true },
      { key: '3', label: 'Denominator (if mixed number)', placeholder: '', defaultValue: '' },
    ],
  },
  {
    id: 'raiz-math',
    name: 'Sqrt',
    aliases: ['raiz', 'sqrt', 'radic'],
    category: 'navigation',
    language: 'en',
    description: 'Formats mathematical radicals (`√2`, `∛8`).',
    exampleSnippet: '{{Sqrt|2}}',
    params: [
      { key: '1', label: 'Radicand', placeholder: '2', defaultValue: '2', required: true },
      { key: '2', label: 'Root index (optional, e.g. 3)', placeholder: '', defaultValue: '' },
    ],
  },
  {
    id: 'math-formula',
    name: 'Math',
    aliases: ['math', 'formula', 'equacao'],
    category: 'navigation',
    language: 'en',
    description: 'Highlights inline mathematical equations and formulas in serif typography.',
    exampleSnippet: '{{Math|E = mc²}}',
    params: [{ key: '1', label: 'Mathematical expression', placeholder: 'E = mc²', defaultValue: 'a² + b² = c²', required: true }],
  },
  {
    id: 'subscrito',
    name: 'Sub',
    aliases: ['sub', 'subscrito'],
    category: 'navigation',
    language: 'en',
    description: 'Formats subscript characters for chemical formulas and indices (`H₂O`).',
    exampleSnippet: 'H{{Sub|2}}O',
    params: [{ key: '1', label: 'Subscript text', placeholder: '2', defaultValue: '2', required: true }],
  },
  {
    id: 'sobrescrito',
    name: 'Sup',
    aliases: ['sup', 'sobrescrito'],
    category: 'navigation',
    language: 'en',
    description: 'Formats superscript characters for exponents and notes (`10⁶`).',
    exampleSnippet: '10{{Sup|6}}',
    params: [{ key: '1', label: 'Superscript text', placeholder: '2', defaultValue: '2', required: true }],
  },
  {
    id: 'sigla',
    name: 'Abbr',
    aliases: ['sigla', 'abbr', 'abreviacao'],
    category: 'navigation',
    language: 'en',
    description: 'Displays an abbreviation alongside its expanded full form on first occurrence.',
    exampleSnippet: '{{Abbr|UN|United Nations}}',
    params: [
      { key: '1', label: 'Abbreviation', placeholder: 'UN', defaultValue: 'UN', required: true },
      { key: '2', label: 'Full expansion', placeholder: 'United Nations', defaultValue: 'United Nations' },
    ],
  },
  {
    id: 'nowrap',
    name: 'Nowrap',
    aliases: ['nowrap', 'sem quebra'],
    category: 'navigation',
    language: 'en',
    description: 'Keeps short expressions or numbers with units together without awkward line breaks.',
    exampleSnippet: '{{Nowrap|1,773,718 people}}',
    params: [{ key: '1', label: 'Non-breaking text', placeholder: '100 km/h', defaultValue: '100 km/h', required: true }],
  },
  {
    id: 'espaco-clear',
    name: 'Clear',
    aliases: ['clear', 'espaco', 'separador'],
    category: 'navigation',
    language: 'en',
    description: 'Inserts a clean layout flow separator between sections or floating elements.',
    exampleSnippet: '{{Clear}}',
    params: [],
  },
  {
    id: 'nota-rodape',
    name: 'Refn',
    aliases: ['nota de rodape', 'refn', 'observacao'],
    category: 'navigation',
    language: 'en',
    description: 'Quickly inserts a numbered inline footnote wrapped in `<ref>`.',
    exampleSnippet: 'Verified in official census{{Refn|Estimate revised in 2026.}}.',
    params: [{ key: '1', label: 'Footnote text', placeholder: 'Note...', defaultValue: 'Editorial note.', required: true }],
  },
  {
    id: 'n-a',
    name: 'N/A',
    aliases: ['n/a', 'na', 'desconhecido', 'tbd'],
    category: 'navigation',
    language: 'en',
    description: 'Standard marker for comparison table cells with non-applicable or pending values.',
    exampleSnippet: '{{N/A}}',
    params: [{ key: '1', label: 'Optional text', placeholder: 'N/A', defaultValue: '' }],
  },
  {
    id: 'avaliacao-estrelas',
    name: 'Rating',
    aliases: ['estrelas', 'rating', 'nota estrelas'],
    category: 'navigation',
    language: 'en',
    description: 'Displays a visual 1-to-5 star rating (`★★★★☆ (4/5)`).',
    exampleSnippet: '{{Rating|4|5}}',
    params: [
      { key: '1', label: 'Score', placeholder: '4', defaultValue: '4', required: true },
      { key: '2', label: 'Max score', placeholder: '5', defaultValue: '5' },
    ],
  },
  {
    id: 'bandeira',
    name: 'Flag',
    aliases: ['bandeira', 'flag', 'flagicon', 'pais bandeira'],
    category: 'navigation',
    language: 'en',
    description: 'Displays the national flag icon alongside the country name (`🇺🇸 United States`).',
    exampleSnippet: '{{Flag|United States}} · {{Flag|Brazil}}',
    params: [{ key: '1', label: 'Country or code (US, BR, PT, JP...)', placeholder: 'United States', defaultValue: 'United States', required: true }],
  },
  {
    id: 'site-oficial',
    name: 'Official website',
    aliases: ['site oficial', 'official website', 'links externos'],
    category: 'navigation',
    language: 'en',
    description: 'Formats a prominent link to the official portal or website in the external links section.',
    exampleSnippet: '{{Official website|https://wazzimagiygg.com|Official WazzimaGiygg Portal}}',
    params: [
      { key: '1', label: 'Official URL', placeholder: 'https://...', defaultValue: 'https://example.org', required: true },
      { key: '2', label: 'Label (optional)', placeholder: 'Official website', defaultValue: 'Official website' },
    ],
  },
  {
    id: 'controle-autoridade',
    name: 'Authority control',
    aliases: ['controle de autoridade', 'authority control', 'viaf'],
    category: 'navigation',
    language: 'en',
    description: 'Encyclopedic footer box grouping international bibliographic identifiers (VIAF, ORCID, LCCN, GND).',
    exampleSnippet: '{{Authority control|viaf=12345678|orcid=0000-0002-1825-0097|gnd=118575147}}',
    params: [
      { key: 'viaf', label: 'VIAF', placeholder: '12345678', defaultValue: '' },
      { key: 'orcid', label: 'ORCID', placeholder: '0000-0000-0000-0000', defaultValue: '' },
      { key: 'lccn', label: 'LCCN', placeholder: 'n80000000', defaultValue: '' },
      { key: 'gnd', label: 'GND', placeholder: '118575147', defaultValue: '' },
    ],
  },
  // --- 20 Specialized Infoboxes ---
  {
    id: 'info-estado',
    name: 'Infobox state',
    aliases: ['info/estado', 'info/uf', 'info/provincia', 'infobox state'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for states, provinces, regions, and federated units.',
    exampleSnippet: '{{Infobox state|title=Minas Gerais|Country=Brazil|Capital=Belo Horizonte|Area=586,513 km²|Population=20.5 million}}',
    params: [
      { key: 'title', label: 'State name', placeholder: 'Minas Gerais', defaultValue: 'Sample State', required: true },
      { key: 'Country', label: 'Country', placeholder: 'Brazil', defaultValue: 'International' },
      { key: 'Capital', label: 'Capital', placeholder: 'Capital', defaultValue: 'Capital' },
      { key: 'Population', label: 'Population', placeholder: '10 million', defaultValue: '10 million' },
    ],
  },
  {
    id: 'info-rio',
    name: 'Infobox river',
    aliases: ['info/rio', 'info/lago', 'infobox river'],
    category: 'infobox',
    language: 'en',
    description: 'Hydrographic infobox for rivers, basins, waterfalls, and lakes.',
    exampleSnippet: '{{Infobox river|name=São Francisco River|Country=Brazil|Length=2,830 km|Source=Serra da Canastra|Mouth=Atlantic Ocean}}',
    params: [
      { key: 'name', label: 'River/lake name', placeholder: 'Amazon River', defaultValue: 'Sample River', required: true },
      { key: 'Country', label: 'Country/Countries', placeholder: 'Brazil', defaultValue: 'International' },
      { key: 'Length', label: 'Length', placeholder: '2,830 km', defaultValue: '500 km' },
      { key: 'Mouth', label: 'Mouth / Outflow', placeholder: 'Atlantic Ocean', defaultValue: 'Ocean' },
    ],
  },
  {
    id: 'info-montanha',
    name: 'Infobox mountain',
    aliases: ['info/montanha', 'info/vulcao', 'infobox mountain'],
    category: 'infobox',
    language: 'en',
    description: 'Orographic infobox for peaks, mountains, ranges, and volcanoes.',
    exampleSnippet: '{{Infobox mountain|name=Pico da Neblina|Elevation=2,995 m|Range=Serra do Imeri|Country=Brazil}}',
    params: [
      { key: 'name', label: 'Peak/mountain name', placeholder: 'Mount...', defaultValue: 'Sample Mountain', required: true },
      { key: 'Elevation', label: 'Maximum elevation', placeholder: '2,995 m', defaultValue: '2,000 m' },
      { key: 'Range', label: 'Mountain range', placeholder: 'Andes', defaultValue: 'Range' },
      { key: 'Country', label: 'Location', placeholder: 'Brazil', defaultValue: 'International' },
    ],
  },
  {
    id: 'info-rodovia',
    name: 'Infobox road',
    aliases: ['info/rodovia', 'info/estrada', 'infobox road'],
    category: 'infobox',
    language: 'en',
    description: 'Transport infobox for highways, motorways, and rail corridors.',
    exampleSnippet: '{{Infobox road|name=BR-101|Type=Longitudinal highway|Length=4,650 km|Start=Touros (RN)|End=São José do Norte (RS)}}',
    params: [
      { key: 'name', label: 'Route designation', placeholder: 'I-95', defaultValue: 'Sample Highway', required: true },
      { key: 'Length', label: 'Total length', placeholder: '1,200 km', defaultValue: '500 km' },
      { key: 'Start', label: 'Start terminus', placeholder: 'City A', defaultValue: 'Origin' },
      { key: 'End', label: 'End terminus', placeholder: 'City B', defaultValue: 'Destination' },
    ],
  },
  {
    id: 'info-veiculo',
    name: 'Infobox automobile',
    aliases: ['info/veiculo', 'info/automovel', 'info/aviao', 'infobox automobile'],
    category: 'infobox',
    language: 'en',
    description: 'Technical infobox for automobiles, aircraft, vessels, and locomotives.',
    exampleSnippet: '{{Infobox automobile|name=Model S|Manufacturer=Sample Motors|Production=2020–present|Powertrain=Electric|Length=4.9 m}}',
    params: [
      { key: 'name', label: 'Model name', placeholder: 'Model...', defaultValue: 'Sample Vehicle', required: true },
      { key: 'Manufacturer', label: 'Manufacturer', placeholder: 'Company', defaultValue: 'Manufacturer' },
      { key: 'Production', label: 'Production period', placeholder: '2020–2026', defaultValue: '2020–present' },
      { key: 'Powertrain', label: 'Propulsion / Engine', placeholder: 'Electric', defaultValue: 'Hybrid' },
    ],
  },
  {
    id: 'info-arma',
    name: 'Infobox weapon',
    aliases: ['info/arma', 'info/equipamento', 'infobox weapon'],
    category: 'infobox',
    language: 'en',
    description: 'Historiographical infobox for historical weapons, armor, and defense systems.',
    exampleSnippet: '{{Infobox weapon|name=Medieval Catapult|Type=Siege weapon|Origin=Classical Antiquity|Period=Antiquity–Middle Ages}}',
    params: [
      { key: 'name', label: 'Equipment name', placeholder: 'Historical name', defaultValue: 'Sample Equipment', required: true },
      { key: 'Type', label: 'Classification', placeholder: 'Siege / Naval', defaultValue: 'Historical' },
      { key: 'Origin', label: 'Origin', placeholder: 'Region', defaultValue: 'Europe' },
      { key: 'Period', label: 'Historical period', placeholder: '15th century', defaultValue: 'Historical' },
    ],
  },
  {
    id: 'info-mitologia',
    name: 'Infobox deity',
    aliases: ['info/mitologia', 'info/divindade', 'infobox deity'],
    category: 'infobox',
    language: 'en',
    description: 'Cultural infobox for deities, mythological heroes, and folklore figures.',
    exampleSnippet: '{{Infobox deity|name=Athena|Pantheon=Greek mythology|Domain=Wisdom and strategy|Symbols=Owl, olive tree}}',
    params: [
      { key: 'name', label: 'Figure name', placeholder: 'Athena', defaultValue: 'Mythological Figure', required: true },
      { key: 'Pantheon', label: 'Tradition / Mythology', placeholder: 'Greek / Norse', defaultValue: 'Classical' },
      { key: 'Domain', label: 'Attributes', placeholder: 'Wisdom, seas...', defaultValue: 'Wisdom' },
      { key: 'Symbols', label: 'Associated symbols', placeholder: 'Owl, spear', defaultValue: 'Traditional' },
    ],
  },
  {
    id: 'info-religiao',
    name: 'Infobox religion',
    aliases: ['info/religiao', 'infobox religion'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for religions, denominations, spiritual schools, and traditional philosophies.',
    exampleSnippet: '{{Infobox religion|name=Sample Tradition|Classification=Eastern philosophy|Founded=5th century BCE|Scriptures=Classical canon}}',
    params: [
      { key: 'name', label: 'Tradition name', placeholder: 'Tradition...', defaultValue: 'Sample Tradition', required: true },
      { key: 'Classification', label: 'Classification', placeholder: 'Monotheistic / Non-theistic', defaultValue: 'Traditional' },
      { key: 'Founded', label: 'Historical origin', placeholder: 'Century...', defaultValue: 'Antiquity' },
      { key: 'Scriptures', label: 'Foundational texts', placeholder: 'Scriptures', defaultValue: 'Historical canon' },
    ],
  },
  {
    id: 'info-filosofo',
    name: 'Infobox philosopher',
    aliases: ['info/filosofo', 'infobox philosopher'],
    category: 'infobox',
    language: 'en',
    description: 'Biographical infobox for philosophers, political thinkers, and theorists.',
    exampleSnippet: '{{Infobox philosopher|name=Baruch Spinoza|Era=Modern philosophy|Tradition=Rationalism|Main interests=Ethics, metaphysics}}',
    params: [
      { key: 'name', label: 'Thinker name', placeholder: 'Full name', defaultValue: 'Sample Philosopher', required: true },
      { key: 'Era', label: 'Era / Period', placeholder: 'Modern philosophy', defaultValue: 'Modern' },
      { key: 'Tradition', label: 'Philosophical school', placeholder: 'Rationalism', defaultValue: 'Rationalism' },
      { key: 'Main interests', label: 'Fields of study', placeholder: 'Ethics, epistemology', defaultValue: 'Ethics and logic' },
    ],
  },
  {
    id: 'info-escritor',
    name: 'Infobox writer',
    aliases: ['info/escritor', 'infobox writer'],
    category: 'infobox',
    language: 'en',
    description: 'Biographical infobox for writers, poets, novelists, journalists, and playwrights.',
    exampleSnippet: '{{Infobox writer|name=Clarice Lispector|Occupation=Writer and journalist|Movement=Modernism|Notable works=The Hour of the Star}}',
    params: [
      { key: 'name', label: 'Pen or full name', placeholder: 'Name', defaultValue: 'Sample Writer', required: true },
      { key: 'Occupation', label: 'Occupation', placeholder: 'Novelist, poet', defaultValue: 'Writer' },
      { key: 'Movement', label: 'Literary movement', placeholder: 'Realism / Modernism', defaultValue: 'Contemporary' },
      { key: 'Notable works', label: 'Notable works', placeholder: 'Titles...', defaultValue: 'Major work' },
    ],
  },
  {
    id: 'info-site',
    name: 'Infobox website',
    aliases: ['info/site', 'info/website', 'infobox website'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for web portals, digital encyclopedias, social networks, and online platforms.',
    exampleSnippet: '{{Infobox website|name=WikiMaker|Type=Collaborative wiki platform|Launched=2025|Languages=English, Portuguese|License=Open source}}',
    params: [
      { key: 'name', label: 'Portal/site name', placeholder: 'Portal...', defaultValue: 'Sample Website', required: true },
      { key: 'Type', label: 'Category', placeholder: 'Encyclopedia / Social network', defaultValue: 'Web portal' },
      { key: 'Launched', label: 'Launch year', placeholder: '2025', defaultValue: '2025' },
      { key: 'License', label: 'License / Access', placeholder: 'Free / Open', defaultValue: 'Open' },
    ],
  },
  {
    id: 'info-so',
    name: 'Infobox OS',
    aliases: ['info/so', 'info/sistema', 'infobox os'],
    category: 'infobox',
    language: 'en',
    description: 'Technical infobox for operating systems, Linux distributions, and firmware.',
    exampleSnippet: '{{Infobox OS|name=Debian|Developer=Debian Project|Kernel type=Linux|Initial release=1993|License=Free software (DFSG)}}',
    params: [
      { key: 'name', label: 'Operating system', placeholder: 'Linux / Debian', defaultValue: 'Sample OS', required: true },
      { key: 'Developer', label: 'Developer', placeholder: 'Community / Company', defaultValue: 'Community' },
      { key: 'Kernel type', label: 'Kernel type', placeholder: 'Linux / Hybrid', defaultValue: 'Monolithic' },
      { key: 'License', label: 'License', placeholder: 'GPLv2', defaultValue: 'GPL' },
    ],
  },
  {
    id: 'info-hardware',
    name: 'Infobox CPU',
    aliases: ['info/hardware', 'info/processador', 'info/console', 'infobox cpu'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for video game consoles, processors, microcomputers, and electronics.',
    exampleSnippet: '{{Infobox CPU|name=Super Console|Manufacturer=Hardware Studio|Released=1990|CPU=16-bit RISC|Media=Cartridge}}',
    params: [
      { key: 'name', label: 'Device name', placeholder: 'Console / CPU', defaultValue: 'Sample Hardware', required: true },
      { key: 'Manufacturer', label: 'Manufacturer', placeholder: 'Company', defaultValue: 'Manufacturer' },
      { key: 'Released', label: 'Released', placeholder: '2020', defaultValue: '2020' },
      { key: 'CPU', label: 'Processor / Architecture', placeholder: 'ARM / x86', defaultValue: '64-bit' },
    ],
  },
  {
    id: 'info-moeda',
    name: 'Infobox currency',
    aliases: ['info/moeda', 'infobox currency'],
    category: 'infobox',
    language: 'en',
    description: 'Economic infobox for national fiat currencies, historical currencies, and monetary units.',
    exampleSnippet: '{{Infobox currency|name=US Dollar|ISO code=USD|Symbol=$|Country=United States|Central bank=Federal Reserve}}',
    params: [
      { key: 'name', label: 'Currency name', placeholder: 'Dollar', defaultValue: 'Sample Currency', required: true },
      { key: 'ISO code', label: 'ISO 4217 code', placeholder: 'USD', defaultValue: 'XXX' },
      { key: 'Symbol', label: 'Symbol', placeholder: '$', defaultValue: '$' },
      { key: 'Central bank', label: 'Issuing authority', placeholder: 'Central Bank', defaultValue: 'Central Bank' },
    ],
  },
  {
    id: 'info-ong',
    name: 'Infobox organization',
    aliases: ['info/ong', 'info/organizacao', 'infobox organization'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for NGOs, nonprofits, UN agencies, and research institutes.',
    exampleSnippet: '{{Infobox organization|name=International Red Cross|Type=Humanitarian organization|Founded=1863|Headquarters=Geneva, Switzerland}}',
    params: [
      { key: 'name', label: 'Organization name', placeholder: 'Organization...', defaultValue: 'Sample Organization', required: true },
      { key: 'Type', label: 'Type', placeholder: 'NGO / Intergovernmental', defaultValue: 'Nonprofit' },
      { key: 'Founded', label: 'Founded', placeholder: '1945', defaultValue: '2000' },
      { key: 'Headquarters', label: 'Headquarters', placeholder: 'City, Country', defaultValue: 'International' },
    ],
  },
  {
    id: 'info-museu',
    name: 'Infobox museum',
    aliases: ['info/museu', 'info/biblioteca', 'infobox museum'],
    category: 'infobox',
    language: 'en',
    description: 'Infobox for museums, galleries, national libraries, and cultural centers.',
    exampleSnippet: '{{Infobox museum|name=National Art Museum|Type=Fine arts museum|Established=1937|Location=Rio de Janeiro|Collection=70,000 works}}',
    params: [
      { key: 'name', label: 'Museum/library name', placeholder: 'Museum...', defaultValue: 'Sample Museum', required: true },
      { key: 'Type', label: 'Collection type', placeholder: 'Art / Science / History', defaultValue: 'History and Art' },
      { key: 'Established', label: 'Established', placeholder: '1937', defaultValue: '1950' },
      { key: 'Location', label: 'City / Country', placeholder: 'City, Country', defaultValue: 'International' },
    ],
  },
  {
    id: 'info-parque',
    name: 'Infobox protected area',
    aliases: ['info/parque', 'info/reserva', 'infobox protected area'],
    category: 'infobox',
    language: 'en',
    description: 'Environmental infobox for national parks, ecological reserves, and natural heritage sites.',
    exampleSnippet: '{{Infobox protected area|name=Iguaçu National Park|Country=Brazil|Area=185,262 ha|Established=1939|Category=World Heritage Site}}',
    params: [
      { key: 'name', label: 'Protected area name', placeholder: 'National Park...', defaultValue: 'Sample Park', required: true },
      { key: 'Country', label: 'Country / State', placeholder: 'Brazil', defaultValue: 'International' },
      { key: 'Area', label: 'Protected area', placeholder: '100,000 ha', defaultValue: '50,000 ha' },
      { key: 'Established', label: 'Year established', placeholder: '1939', defaultValue: '1980' },
    ],
  },
  {
    id: 'info-campeonato',
    name: 'Infobox football league',
    aliases: ['info/campeonato', 'info/torneio', 'info/liga', 'infobox football league'],
    category: 'infobox',
    language: 'en',
    description: 'Sports infobox for championships, cups, leagues, and international tournaments.',
    exampleSnippet: '{{Infobox football league|name=Open Cup 2026|Sport=Football|Teams=32 teams|Host=South America|Champions=Athletic Model}}',
    params: [
      { key: 'name', label: 'Competition name', placeholder: 'Championship...', defaultValue: 'Sample Tournament', required: true },
      { key: 'Sport', label: 'Sport', placeholder: 'Football / Basketball', defaultValue: 'Football' },
      { key: 'Teams', label: 'Number of participants', placeholder: '20 teams', defaultValue: '16 teams' },
      { key: 'Host', label: 'Host / Scope', placeholder: 'National', defaultValue: 'National' },
    ],
  },
  {
    id: 'info-alimento',
    name: 'Infobox food',
    aliases: ['info/alimento', 'info/prato', 'info/bebida', 'infobox food'],
    category: 'infobox',
    language: 'en',
    description: 'Culinary infobox for traditional dishes, ingredients, cheeses, breads, and beverages.',
    exampleSnippet: '{{Infobox food|name=Pão de Queijo|Origin=Minas Gerais, Brazil|Type=Baked cheese bread|Main ingredients=Cassava starch, cheese, eggs, milk}}',
    params: [
      { key: 'name', label: 'Dish/food name', placeholder: 'Traditional dish', defaultValue: 'Sample Dish', required: true },
      { key: 'Origin', label: 'Origin / Cuisine', placeholder: 'Brazil', defaultValue: 'Regional' },
      { key: 'Type', label: 'Category', placeholder: 'Main course / Dessert', defaultValue: 'Traditional dish' },
      { key: 'Main ingredients', label: 'Main ingredients', placeholder: 'Flour, cheese...', defaultValue: 'Traditional' },
    ],
  },
  {
    id: 'info-hq',
    name: 'Infobox comic',
    aliases: ['info/hq', 'info/manga', 'info/comics', 'infobox comic'],
    category: 'infobox',
    language: 'en',
    description: 'Editorial infobox for comics, manga, comic strips, and graphic novels.',
    exampleSnippet: '{{Infobox comic|title=Illustrated Chronicles|Writer=M. Costa|Artist=A. Ribeiro|Publisher=South Press|Published=2024|Volumes=4}}',
    params: [
      { key: 'title', label: 'Title', placeholder: 'Comic/Manga name', defaultValue: 'Sample Comic', required: true },
      { key: 'Writer', label: 'Writer(s)', placeholder: 'Author', defaultValue: 'Author' },
      { key: 'Artist', label: 'Illustrator', placeholder: 'Artist', defaultValue: 'Illustrator' },
      { key: 'Publisher', label: 'Publisher', placeholder: 'Publisher', defaultValue: 'Publisher' },
    ],
  },
  // --- Additional Wikipedia Editorial Notices, Policies & Maintenance ---
  {
    id: 'tone',
    name: 'Tone',
    aliases: ['tone', 'tom', 'inappropriate tone', 'estilo'],
    category: 'notices',
    language: 'en',
    description: 'Flags articles whose tone is overly informal, dramatic, or unencyclopedic (WP:TONE).',
    exampleSnippet: '{{Tone|section=Reception|date=November 2026}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'Reception', defaultValue: '' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'synthesis',
    name: 'Synthesis',
    aliases: ['synthesis', 'sintese inedita', 'synth', 'wp synth'],
    category: 'notices',
    language: 'en',
    description: 'Alerts editors that the article appears to combine sources to advance an unpublished conclusion (WP:SYNTH).',
    exampleSnippet: '{{Synthesis|section=Analysis|date=November 2026}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'Analysis', defaultValue: '' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'one-source',
    name: 'One source',
    aliases: ['one source', 'fonte unica', 'single source', 'unica fonte'],
    category: 'notices',
    language: 'en',
    description: 'Indicates that the article relies largely or entirely upon a single reference source.',
    exampleSnippet: '{{One source|date=November 2026}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'This article', defaultValue: '' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'third-party',
    name: 'Third-party',
    aliases: ['third party', 'fontes independentes', 'third-party sources', 'fontes de terceiros'],
    category: 'notices',
    language: 'en',
    description: 'Flags heavy reliance on sources affiliated with the subject rather than independent third-party coverage.',
    exampleSnippet: '{{Third-party|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'autobiography',
    name: 'Autobiography',
    aliases: ['autobiography', 'autobiografia'],
    category: 'notices',
    language: 'en',
    description: 'Warns that an entry reads like an autobiography or was authored by the subject themselves.',
    exampleSnippet: '{{Autobiography|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'very-long',
    name: 'Very long',
    aliases: ['very long', 'too long', 'artigo longo', 'muito longo'],
    category: 'notices',
    language: 'en',
    description: 'Suggests condensing or splitting an overly long article using Wikipedia summary style.',
    exampleSnippet: '{{Very long|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'underlinked',
    name: 'Underlinked',
    aliases: ['underlinked', 'poucas ligacoes', 'poucos links'],
    category: 'notices',
    language: 'en',
    description: 'Requests adding internal wikilinks to integrate the article into the broader wiki graph.',
    exampleSnippet: '{{Underlinked|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'bare-urls',
    name: 'Bare URLs',
    aliases: ['bare urls', 'links nus', 'urls simples', 'cleanup bare urls'],
    category: 'notices',
    language: 'en',
    description: 'Flags citations that consist solely of bare URLs without title, author, publisher, or date metadata.',
    exampleSnippet: '{{Bare URLs|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'external-links',
    name: 'External links',
    aliases: ['external links', 'excesso de ligacoes externas', 'muitos links externos'],
    category: 'notices',
    language: 'en',
    description: 'Indicates that the external links section may contain excessive or inappropriate links.',
    exampleSnippet: '{{External links|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'historical',
    name: 'Historical',
    aliases: ['historical', 'pagina historica', 'obsoleto projeto'],
    category: 'notices',
    language: 'en',
    description: 'Marks a retired project policy, guideline, or proposal retained solely for historical reference.',
    exampleSnippet: '{{Historical|superseded=regras-de-uso}}',
    params: [
      { key: 'superseded', label: 'Superseded by slug (optional)', placeholder: 'regras-de-uso', defaultValue: '' },
    ],
  },
  {
    id: 'policy',
    name: 'Policy',
    aliases: ['policy', 'politica oficial', 'regra oficial'],
    category: 'notices',
    language: 'en',
    description: 'Wikipedia-style official policy banner indicating community-approved rules that editors should follow.',
    exampleSnippet: '{{Policy|shortcut=WP:POLICY|text=Documents core editorial and conduct rules across the wiki.}}',
    params: [
      { key: 'shortcut', label: 'Shortcut (optional)', placeholder: 'WP:POLICY', defaultValue: 'WP:POLICY' },
      { key: 'text', label: 'Policy scope', placeholder: 'Describes standard wiki rules...', defaultValue: 'Documents a widely accepted wiki standard that all editors should follow.' },
    ],
  },
  {
    id: 'guideline',
    name: 'Guideline',
    aliases: ['guideline', 'recomendacao', 'diretriz editorial'],
    category: 'notices',
    language: 'en',
    description: 'Editorial guideline banner representing best practices supported by community consensus.',
    exampleSnippet: '{{Guideline|shortcut=WP:MOS|text=Best-practice style recommendations with room for editorial judgment.}}',
    params: [
      { key: 'shortcut', label: 'Shortcut (optional)', placeholder: 'WP:MOS', defaultValue: 'WP:MOS' },
      { key: 'text', label: 'Guideline note', placeholder: 'Best practices...', defaultValue: 'Best-practice editorial recommendation supported by community consensus.' },
    ],
  },
  // --- Additional Wikipedia Hatnotes, Citations & Inline Utilities ---
  {
    id: 'other-uses',
    name: 'Other uses',
    aliases: ['other uses', 'outros usos', 'other uses of'],
    category: 'navigation',
    language: 'en',
    description: 'Standard Wikipedia hatnote linking to a disambiguation page ("For other uses, see...").',
    exampleSnippet: '{{Other uses|start|Home Page}}',
    params: [
      { key: '1', label: 'Target slug', placeholder: 'start', defaultValue: 'start', required: true },
      { key: '2', label: 'Display title (optional)', placeholder: 'Disambiguation Page', defaultValue: '' },
    ],
  },
  {
    id: 'broader',
    name: 'Broader',
    aliases: ['broader', 'artigo mais amplo', 'tema amplo'],
    category: 'navigation',
    language: 'en',
    description: 'Hatnote pointing readers to a broader parent topic ("For broader coverage of this topic, see...").',
    exampleSnippet: '{{Broader|ecossistema-wazzimagiygg|WazzimaGiygg Ecosystem}}',
    params: [
      { key: '1', label: 'Broader article slug', placeholder: 'ecossistema-wazzimagiygg', defaultValue: 'ecossistema-wazzimagiygg', required: true },
      { key: '2', label: 'Display title (optional)', placeholder: 'WazzimaGiygg Ecosystem', defaultValue: '' },
    ],
  },
  {
    id: 'portal-bar',
    name: 'Portal bar',
    aliases: ['portal bar', 'barra de portais', 'portais'],
    category: 'navigation',
    language: 'en',
    description: 'Compact horizontal strip linking multiple related thematic portals (equivalent to Wikipedia {{Portal bar}}).',
    exampleSnippet: '{{Portal bar|Technology|Governance|Open Knowledge}}',
    params: [
      { key: '1', label: 'First portal', placeholder: 'Technology', defaultValue: 'Technology', required: true },
      { key: '2', label: 'Second portal (optional)', placeholder: 'Governance', defaultValue: 'Governance' },
      { key: '3', label: 'Third portal (optional)', placeholder: 'Open Knowledge', defaultValue: 'Open Knowledge' },
    ],
  },
  {
    id: 'sister-projects',
    name: 'Sister project links',
    aliases: ['sister project links', 'projetos irmaos', 'wikimedia'],
    category: 'navigation',
    language: 'en',
    description: 'Unified Wikipedia sister-projects box connecting Commons, Wikisource, Wikiquote, and Wiktionary.',
    exampleSnippet: '{{Sister project links|topic=Open Knowledge}}',
    params: [
      { key: 'topic', label: 'Topic / Search term', placeholder: 'Open Knowledge', defaultValue: 'Open Knowledge' },
    ],
  },
  {
    id: 'flatlist',
    name: 'Flatlist',
    aliases: ['flatlist', 'hlist', 'lista horizontal'],
    category: 'navigation',
    language: 'en',
    description: 'Formats items into Wikipedia’s classic inline dot-separated horizontal list (`Item 1 · Item 2 · Item 3`).',
    exampleSnippet: '{{Flatlist|Alpha|Beta|Gamma}}',
    params: [
      { key: '1', label: 'Item 1', placeholder: 'Alpha', defaultValue: 'Alpha', required: true },
      { key: '2', label: 'Item 2', placeholder: 'Beta', defaultValue: 'Beta' },
      { key: '3', label: 'Item 3', placeholder: 'Gamma', defaultValue: 'Gamma' },
    ],
  },
  {
    id: 'sfn',
    name: 'Sfn (Shortened footnote)',
    aliases: ['sfn', 'harvnb', 'shortened footnote', 'referencia abreviada'],
    category: 'navigation',
    language: 'en',
    description: 'Classic Wikipedia shortened footnote ({{Sfn|Author|Year|p=42}}) generating an automatic `<ref>` entry.',
    exampleSnippet: '{{Sfn|Silva|2025|p=42}}',
    params: [
      { key: '1', label: 'Author last name', placeholder: 'Silva', defaultValue: 'Silva', required: true },
      { key: '2', label: 'Year', placeholder: '2025', defaultValue: '2025', required: true },
      { key: 'p', label: 'Page(s) (optional)', placeholder: '42', defaultValue: '42' },
    ],
  },
  {
    id: 'rp',
    name: 'Rp (Page number)',
    aliases: ['rp', 'pagina citada'],
    category: 'navigation',
    language: 'en',
    description: 'Inline page-number superscript (`^:42^`) placed directly after a `<ref>` tag for repeated citations.',
    exampleSnippet: '{{Rp|42}}',
    params: [
      { key: '1', label: 'Page or range', placeholder: '42–45', defaultValue: '42', required: true },
    ],
  },
  {
    id: 'cite-court',
    name: 'Cite court',
    aliases: ['cite court', 'citar jurisprudencia', 'acordao'],
    category: 'navigation',
    language: 'en',
    description: 'Legal and judicial decision citation in Wikipedia format; automatically generates a `<ref>` footnote.',
    exampleSnippet: '{{Cite court|litigants=Plaintiff v. Defendant|court=Supreme Court|citation=Case 1234|date=2025}}',
    params: [
      { key: 'litigants', label: 'Case name / Litigants', placeholder: 'Case title', defaultValue: 'Case Title', required: true },
      { key: 'court', label: 'Court', placeholder: 'Supreme Court', defaultValue: 'Federal Court' },
      { key: 'citation', label: 'Docket / Citation', placeholder: 'No. 1234', defaultValue: '' },
      { key: 'date', label: 'Decision date', placeholder: '2025', defaultValue: '2025' },
    ],
  },
  {
    id: 'cite-standard',
    name: 'Cite standard',
    aliases: ['cite standard', 'citar norma', 'norma tecnica'],
    category: 'navigation',
    language: 'en',
    description: 'Cites technical standards (ISO, RFC, ABNT, IEEE, W3C) as a structured `<ref>` footnote.',
    exampleSnippet: '{{Cite standard|number=RFC 9110|title=HTTP Semantics|organization=IETF|year=2022}}',
    params: [
      { key: 'number', label: 'Standard code', placeholder: 'ISO 8601 / RFC 9110', defaultValue: 'ISO/IEC 27001', required: true },
      { key: 'title', label: 'Standard title', placeholder: 'Information Security Management', defaultValue: 'Technical Specification', required: true },
      { key: 'organization', label: 'Standards body', placeholder: 'ISO / IETF / ABNT', defaultValue: 'ISO' },
      { key: 'year', label: 'Year', placeholder: '2022', defaultValue: '2022' },
    ],
  },
  {
    id: 'in-lang',
    name: 'In lang',
    aliases: ['in lang', 'em idioma', 'idioma link'],
    category: 'navigation',
    language: 'en',
    description: 'Marks external references with their source language (`*(in Portuguese)*`).',
    exampleSnippet: '{{In lang|pt}}',
    params: [
      { key: '1', label: 'Language code or name', placeholder: 'pt / fr / es / ja', defaultValue: 'pt', required: true },
    ],
  },
  {
    id: 'subscription-required',
    name: 'Subscription required',
    aliases: ['subscription required', 'registration required', 'paywall', 'acesso pago', 'assinatura'],
    category: 'navigation',
    language: 'en',
    description: 'Inline Wikipedia citation access indicator (`*(subscription required)*` or `*(registration required)*`).',
    exampleSnippet: '{{Subscription required}}',
    params: [],
  },
  {
    id: 'sic',
    name: 'Sic',
    aliases: ['sic'],
    category: 'navigation',
    language: 'en',
    description: 'Editorial `[sic]` marker indicating an original quotation is reproduced verbatim.',
    exampleSnippet: '{{Sic|intended=received}}',
    params: [
      { key: 'intended', label: 'Intended word (optional)', placeholder: 'corrected spelling', defaultValue: '' },
    ],
  },
  {
    id: 'as-of',
    name: 'As of',
    aliases: ['as of', 'desde', 'em data'],
    category: 'navigation',
    language: 'en',
    description: 'Standardized Wikipedia temporal qualifier (`As of November 2026`).',
    exampleSnippet: '{{As of|2026|11}}',
    params: [
      { key: '1', label: 'Year', placeholder: '2026', defaultValue: '2026', required: true },
      { key: '2', label: 'Month number (optional)', placeholder: '11', defaultValue: '11' },
    ],
  },
  {
    id: 'roman',
    name: 'Roman',
    aliases: ['roman', 'numero romano', 'romano'],
    category: 'navigation',
    language: 'en',
    description: 'Converts integers (1–3999) into uppercase Roman numerals (`{{Roman|2026}}` → `MMXXVI`).',
    exampleSnippet: '{{Roman|2026}}',
    params: [
      { key: '1', label: 'Integer (1–3999)', placeholder: '2026', defaultValue: '2026', required: true },
    ],
  },
  {
    id: 'lit',
    name: 'Lit (Literal translation)',
    aliases: ['lit', 'literal translation', 'traducao literal'],
    category: 'navigation',
    language: 'en',
    description: 'Formats inline literal translations (`lit. "literal meaning"`).',
    exampleSnippet: '{{Lit|Open Sky}}',
    params: [
      { key: '1', label: 'Literal phrase', placeholder: 'Literal meaning', defaultValue: 'literal meaning', required: true },
    ],
  },
  {
    id: 'langx',
    name: 'Langx',
    aliases: ['langx', 'lang en', 'lang pt', 'lang es', 'lang fr', 'lang de', 'lang la', 'lang ja', 'lang it', 'lang ru'],
    category: 'navigation',
    language: 'en',
    description: 'Wikipedia {{Langx}} / {{Lang-xx}} template labeling foreign-language terms inline (`Latin: *Carpe diem*`).',
    exampleSnippet: '{{Langx|la|Carpe diem}}',
    params: [
      { key: '1', label: 'Language code (la, pt, fr, es, de, ja...)', placeholder: 'la', defaultValue: 'la', required: true },
      { key: '2', label: 'Foreign phrase', placeholder: 'Carpe diem', defaultValue: 'Carpe diem', required: true },
    ],
  },
  {
    id: 'verification-needed',
    name: 'Verification needed',
    aliases: ['verification needed', 'verify source', 'failed verification', 'verificar fonte', 'falha verificacao'],
    category: 'notices',
    language: 'en',
    description: 'Inline Wikipedia maintenance tag (`^[verification needed]^` or `^[failed verification]^`) for source checks.',
    exampleSnippet: '{{Verification needed}}',
    params: [
      { key: 'reason', label: 'Check note (optional)', placeholder: 'Page number unclear', defaultValue: '' },
    ],
  },
  {
    id: 'poem',
    name: 'Poem',
    aliases: ['poem', 'poema', 'verse'],
    category: 'navigation',
    language: 'en',
    description: 'Preserves stanza spacing and verse formatting for poetry, lyrics, or historical inscriptions.',
    exampleSnippet: '{{Poem|title=Sonnet I|author=Author Name|text=Line one of the stanza / Line two of the stanza}}',
    params: [
      { key: 'title', label: 'Poem or excerpt title (optional)', placeholder: 'Title', defaultValue: '' },
      { key: 'text', label: 'Verse text', placeholder: 'Verse lines...', defaultValue: 'First verse line\nSecond verse line', required: true },
      { key: 'author', label: 'Author (optional)', placeholder: 'Poet', defaultValue: '' },
    ],
  },
  // --- Additional Specialized Wikipedia Infoboxes ---
  {
    id: 'info-artwork',
    name: 'Infobox artwork',
    aliases: ['info/obra de arte', 'info/pintura', 'infobox artwork'],
    category: 'infobox',
    language: 'en',
    description: 'Wikipedia museum and art infobox ({{Infobox artwork}}) with artist, year, medium, dimensions, and location.',
    exampleSnippet: '{{Infobox artwork|title=The Starry Night|Artist=Vincent van Gogh|Year=1889|Medium=Oil on canvas|Dimensions=73.7 cm × 92.1 cm|Location=MoMA, New York}}',
    params: [
      { key: 'title', label: 'Artwork title', placeholder: 'Title of artwork', defaultValue: 'Sample Artwork', required: true },
      { key: 'Artist', label: 'Artist', placeholder: 'Creator name', defaultValue: 'Artist' },
      { key: 'Year', label: 'Year', placeholder: '1889', defaultValue: '1900' },
      { key: 'Medium', label: 'Medium', placeholder: 'Oil on canvas', defaultValue: 'Oil on canvas' },
      { key: 'Location', label: 'Museum / Collection', placeholder: 'Museum, City', defaultValue: 'National Gallery' },
    ],
  },
  {
    id: 'info-spacecraft',
    name: 'Infobox spacecraft',
    aliases: ['info/missao espacial', 'info/espaconave', 'infobox spacecraft'],
    category: 'infobox',
    language: 'en',
    description: 'Aerospace infobox ({{Infobox spacecraft}}) for space missions, satellites, rovers, and orbital stations.',
    exampleSnippet: '{{Infobox spacecraft|title=Voyager 1|Operator=NASA / JPL|Launch date=September 5, 1977|Rocket=Titan IIIE|Status=Operational}}',
    params: [
      { key: 'title', label: 'Mission / Spacecraft name', placeholder: 'Mission name', defaultValue: 'Sample Mission', required: true },
      { key: 'Operator', label: 'Operator / Agency', placeholder: 'NASA / ESA / AEB', defaultValue: 'Space Agency' },
      { key: 'Launch date', label: 'Launch date', placeholder: '2026', defaultValue: '2026' },
      { key: 'Rocket', label: 'Launch vehicle', placeholder: 'Rocket', defaultValue: 'Orbital Launch Vehicle' },
      { key: 'Status', label: 'Mission status', placeholder: 'Operational', defaultValue: 'Active' },
    ],
  },
  {
    id: 'info-aircraft',
    name: 'Infobox aircraft',
    aliases: ['info/aeronave', 'infobox aircraft'],
    category: 'infobox',
    language: 'en',
    description: 'Aviation infobox ({{Infobox aircraft}}) covering role, manufacturer, first flight, and production status.',
    exampleSnippet: '{{Infobox aircraft|title=Embraer E195-E2|Role=Narrow-body airliner|Manufacturer=Embraer|First flight=2017|Status=In service}}',
    params: [
      { key: 'title', label: 'Aircraft model', placeholder: 'Model name', defaultValue: 'Sample Aircraft', required: true },
      { key: 'Role', label: 'Role', placeholder: 'Airliner / Research', defaultValue: 'Commercial airliner' },
      { key: 'Manufacturer', label: 'Manufacturer', placeholder: 'Manufacturer', defaultValue: 'Aerospace Corp' },
      { key: 'First flight', label: 'First flight', placeholder: '2017', defaultValue: '2020' },
      { key: 'Status', label: 'Status', placeholder: 'In service', defaultValue: 'In service' },
    ],
  },
  {
    id: 'info-ship',
    name: 'Infobox ship',
    aliases: ['info/navio', 'info/embarcacao', 'infobox ship'],
    category: 'infobox',
    language: 'en',
    description: 'Maritime infobox ({{Infobox ship}}) for vessels, research ships, and historic fleets.',
    exampleSnippet: '{{Infobox ship|title=RRS Sir David Attenborough|Class=Polar research vessel|Builder=Cammell Laird|Launched=2018|Status=In active service}}',
    params: [
      { key: 'title', label: 'Ship name', placeholder: 'Vessel name', defaultValue: 'Sample Vessel', required: true },
      { key: 'Class', label: 'Class / Type', placeholder: 'Research vessel', defaultValue: 'Research vessel' },
      { key: 'Builder', label: 'Shipyard / Builder', placeholder: 'Builder', defaultValue: 'Maritime Yard' },
      { key: 'Launched', label: 'Launched', placeholder: '2018', defaultValue: '2022' },
      { key: 'Status', label: 'Status', placeholder: 'Active', defaultValue: 'Active' },
    ],
  },
  {
    id: 'info-election',
    name: 'Infobox election',
    aliases: ['info/eleicao', 'infobox election'],
    category: 'infobox',
    language: 'en',
    description: 'Civic and electoral infobox ({{Infobox election}}) documenting date, turnout, candidates, and outcome.',
    exampleSnippet: '{{Infobox election|title=2026 General Election|Country=Brazil|Date=October 2026|Turnout=79.1%|Winner=Coalition A}}',
    params: [
      { key: 'title', label: 'Election name', placeholder: '2026 General Election', defaultValue: 'Sample Election', required: true },
      { key: 'Country', label: 'Country / Jurisdiction', placeholder: 'Jurisdiction', defaultValue: 'National' },
      { key: 'Date', label: 'Election date', placeholder: 'October 2026', defaultValue: '2026' },
      { key: 'Turnout', label: 'Turnout', placeholder: '79%', defaultValue: '75%' },
    ],
  },
  {
    id: 'info-court-case',
    name: 'Infobox court case',
    aliases: ['info/caso judicial', 'infobox court case'],
    category: 'infobox',
    language: 'en',
    description: 'Legal precedent infobox ({{Infobox court case}}) for landmark judicial rulings and constitutional cases.',
    exampleSnippet: '{{Infobox court case|title=Landmark Digital Rights Case|Court=Supreme Court|Decided=2025|Citation=Docket 4410|Holding=Affirmed public transparency rights}}',
    params: [
      { key: 'title', label: 'Case name', placeholder: 'Party A v. Party B', defaultValue: 'Sample Court Case', required: true },
      { key: 'Court', label: 'Court', placeholder: 'Supreme Court', defaultValue: 'Supreme Court' },
      { key: 'Decided', label: 'Decision date', placeholder: '2025', defaultValue: '2025' },
      { key: 'Citation', label: 'Citation / Docket', placeholder: 'No. 4410', defaultValue: 'No. 100' },
    ],
  },
  {
    id: 'info-drug',
    name: 'Infobox drug',
    aliases: ['info/farmaco', 'info/medicamento', 'infobox drug'],
    category: 'infobox',
    language: 'en',
    description: 'Pharmacology infobox ({{Infobox drug}}) listing chemical formula, route of administration, and ATC code.',
    exampleSnippet: '{{Infobox drug|title=Ibuprofen|Formula=C13H18O2|Routes=Oral, topical|ATC code=M01AE01|Legal status=OTC}}',
    params: [
      { key: 'title', label: 'Compound / Drug name', placeholder: 'Drug name', defaultValue: 'Sample Compound', required: true },
      { key: 'Formula', label: 'Chemical formula', placeholder: 'C13H18O2', defaultValue: 'C8H9NO2' },
      { key: 'Routes', label: 'Routes of administration', placeholder: 'Oral', defaultValue: 'Oral' },
      { key: 'ATC code', label: 'ATC code', placeholder: 'M01AE01', defaultValue: 'N02BE01' },
    ],
  },
  {
    id: 'info-bridge',
    name: 'Infobox bridge',
    aliases: ['info/ponte', 'info/ilha', 'infobox bridge', 'infobox island'],
    category: 'infobox',
    language: 'en',
    description: 'Civil infrastructure and geographic infobox ({{Infobox bridge}} / {{Infobox island}}) with span, location, and opening year.',
    exampleSnippet: '{{Infobox bridge|title=Rio–Niterói Bridge|Location=Guanabara Bay, Brazil|Length=13,290 m|Opened=March 4, 1974|Design=Box girder}}',
    params: [
      { key: 'title', label: 'Bridge or island name', placeholder: 'Structure name', defaultValue: 'Sample Bridge', required: true },
      { key: 'Location', label: 'Location', placeholder: 'City / Region', defaultValue: 'Coastal Bay' },
      { key: 'Length', label: 'Length / Area', placeholder: '1,200 m', defaultValue: '1,200 m' },
      { key: 'Opened', label: 'Year opened', placeholder: '1974', defaultValue: '1990' },
    ],
  },
  // --- Batch 5: Additional Wikipedia Notices, Community Review, Inline Helpers, Citations & Infoboxes ---
  {
    id: 'weasel',
    name: 'Weasel',
    aliases: ['weasel', 'palavras evasivas', 'termos vagos', 'weasel words'],
    category: 'notices',
    language: 'en',
    description: 'Flags vague or unattributed claims ("some say", "many critics argue") requiring specific named sources (WP:WEASEL).',
    exampleSnippet: '{{Weasel|section=Reception|date=November 2026}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'Reception', defaultValue: '' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'over-quotation',
    name: 'Over-quotation',
    aliases: ['over quotation', 'excesso de citacoes', 'muitas citacoes', 'quote farm'],
    category: 'notices',
    language: 'en',
    description: 'Advises summarizing lengthy verbatim blockquotes into concise encyclopedic prose.',
    exampleSnippet: '{{Over-quotation|section=Statements|date=November 2026}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'Statements', defaultValue: '' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'long-plot',
    name: 'Long plot',
    aliases: ['long plot', 'enredo longo', 'sinopse longa'],
    category: 'notices',
    language: 'en',
    description: 'Indicates that a plot or synopsis section is excessively detailed relative to real-world coverage.',
    exampleSnippet: '{{Long plot|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'news-release',
    name: 'News release',
    aliases: ['news release', 'press release', 'tom de comunicado'],
    category: 'notices',
    language: 'en',
    description: 'Flags articles written like corporate announcements or press releases rather than neutral encyclopedic prose.',
    exampleSnippet: '{{News release|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'undue-weight',
    name: 'Undue weight',
    aliases: ['undue weight', 'peso indevido', 'desproporcional'],
    category: 'notices',
    language: 'en',
    description: 'Signals that certain viewpoints or incidents receive disproportionate space compared to mainstream reliable sources (WP:UNDUE).',
    exampleSnippet: '{{Undue weight|section=Controversies|date=November 2026}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'Controversies', defaultValue: '' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'off-topic',
    name: 'Off-topic',
    aliases: ['off topic', 'fora do tema', 'desvio de assunto'],
    category: 'notices',
    language: 'en',
    description: 'Warns that a section diverges from the article’s main subject and should be trimmed or moved.',
    exampleSnippet: '{{Off-topic|section=Background|date=November 2026}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'Background', defaultValue: '' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'missing-information',
    name: 'Missing information',
    aliases: ['missing information', 'informacao faltante', 'lacuna'],
    category: 'notices',
    language: 'en',
    description: 'Highlights an important missing aspect or gap in the coverage of an otherwise established article.',
    exampleSnippet: '{{Missing information|topic=international reception and post-2024 updates|date=November 2026}}',
    params: [
      { key: 'topic', label: 'Missing aspect', placeholder: 'e.g. historical background', defaultValue: 'key historical context and independent reception', required: true },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'in-the-news',
    name: 'In the news',
    aliases: ['in the news', 'nas noticias', 'itn'],
    category: 'notices',
    language: 'en',
    description: 'Recognition banner noting that the article was featured in the Wikipedia "In the News" (ITN) main-page box.',
    exampleSnippet: '{{In the news|date=November 2026}}',
    params: [
      { key: 'date', label: 'Featured date', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'did-you-know',
    name: 'Did you know',
    aliases: ['did you know', 'sabia que', 'dyk'],
    category: 'notices',
    language: 'en',
    description: 'Recognition banner noting that a hook from the article appeared in "Did You Know?" (DYK).',
    exampleSnippet: '{{Did you know|fact=the platform expanded across five independent portals|date=November 2026}}',
    params: [
      { key: 'fact', label: 'Featured hook fact (optional)', placeholder: 'interesting verified fact...', defaultValue: '' },
      { key: 'date', label: 'Date', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'third-opinion',
    name: 'Third opinion',
    aliases: ['third opinion', 'terceira opiniao', '3o'],
    category: 'notices',
    language: 'en',
    description: 'Talk-page notice requesting an uninvolved contributor’s third opinion to resolve a two-editor content disagreement.',
    exampleSnippet: '{{Third opinion|topic=Section neutrality and source weighting}}',
    params: [
      { key: 'topic', label: 'Disputed question', placeholder: 'Summary of disagreement...', defaultValue: 'Seeking an uninvolved editor perspective on this talk page thread.' },
    ],
  },
  {
    id: 'peer-review',
    name: 'Peer review',
    aliases: ['peer review', 'revisao por pares', 'avaliacao editorial'],
    category: 'notices',
    language: 'en',
    description: 'Indicates that the entry is undergoing structured community peer review for prose, sourcing, and completeness.',
    exampleSnippet: '{{Peer review|reviewer=Editorial Committee|date=November 2026}}',
    params: [
      { key: 'reviewer', label: 'Review group / editor (optional)', placeholder: 'Editorial Committee', defaultValue: '' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'draft-article',
    name: 'Draft article',
    aliases: ['draft article', 'rascunho de artigo', 'afc', 'articles for creation'],
    category: 'notices',
    language: 'en',
    description: 'Marks a submitted draft awaiting editorial review before moving to the main encyclopedia namespace (AfC).',
    exampleSnippet: '{{Draft article|author=Sample Contributor|status=Pending review}}',
    params: [
      { key: 'author', label: 'Submitter (optional)', placeholder: 'Contributor', defaultValue: '' },
      { key: 'status', label: 'Review status', placeholder: 'Pending review', defaultValue: 'Pending review' },
    ],
  },
  // --- Additional Inline Tags, Citations, Scientific & Navigation Helpers ---
  {
    id: 'citation-needed-span',
    name: 'Citation needed span',
    aliases: ['citation needed span', 'cn span', 'trecho sem fonte'],
    category: 'navigation',
    language: 'en',
    description: 'Highlights an exact inline clause or sentence that requires a supporting reference (`"..." ^[citation needed]^`).',
    exampleSnippet: '{{Citation needed span|The archive reached one million visitors in its first year}}',
    params: [
      { key: '1', label: 'Claim needing citation', placeholder: 'Unsourced statement...', defaultValue: 'Unsourced statement', required: true },
    ],
  },
  {
    id: 'quantify',
    name: 'Quantify',
    aliases: ['quantify', 'quantificar', 'quanto', 'quanto?'],
    category: 'navigation',
    language: 'en',
    description: 'Inline Wikipedia tag (`^[quantify]^`) requesting concrete figures or measurable data instead of vague terms.',
    exampleSnippet: 'Traffic grew significantly{{Quantify}} after the release.',
    params: [],
  },
  {
    id: 'vague',
    name: 'Vague',
    aliases: ['vague', 'vago', 'impreciso'],
    category: 'navigation',
    language: 'en',
    description: 'Inline Wikipedia tag (`^[vague]^`) flagging imprecise wording that needs specific definition.',
    exampleSnippet: 'The interface uses modern protocols{{Vague}}.',
    params: [],
  },
  {
    id: 'update-inline',
    name: 'Update inline',
    aliases: ['update inline', 'atualizar trecho', 'desatualizado?'],
    category: 'navigation',
    language: 'en',
    description: 'Inline tag (`^[needs update]^`) marking a specific figure or statement that may be outdated.',
    exampleSnippet: 'As of the previous release, 12 modules were active{{Update inline|date=November 2026}}.',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: '' },
    ],
  },
  {
    id: 'webarchive',
    name: 'Webarchive',
    aliases: ['webarchive', 'arquivo web', 'wayback'],
    category: 'navigation',
    language: 'en',
    description: 'Adds a Wayback Machine or web-archive snapshot link to prevent link rot in citations.',
    exampleSnippet: '{{Webarchive|url=https://web.archive.org/web/20250101000000/https://example.org|date=January 1, 2025}}',
    params: [
      { key: 'url', label: 'Archive URL', placeholder: 'https://web.archive.org/...', defaultValue: 'https://web.archive.org/', required: true },
      { key: 'date', label: 'Snapshot date (optional)', placeholder: 'January 1, 2025', defaultValue: '2025' },
    ],
  },
  {
    id: 'harvtxt',
    name: 'Harvtxt (Harvard inline)',
    aliases: ['harvtxt', 'harvard', 'cita harv'],
    category: 'navigation',
    language: 'en',
    description: 'Inline Harvard-style parenthetical citation (`Silva (2025), p. 42`) for prose.',
    exampleSnippet: 'According to {{Harvtxt|Silva|2025|p=42}}, open governance reduces disputes.',
    params: [
      { key: '1', label: 'Author surname', placeholder: 'Silva', defaultValue: 'Silva', required: true },
      { key: '2', label: 'Year', placeholder: '2025', defaultValue: '2025', required: true },
      { key: 'p', label: 'Page (optional)', placeholder: '42', defaultValue: '' },
    ],
  },
  {
    id: 'cite-magazine',
    name: 'Cite magazine',
    aliases: ['cite magazine', 'citar magazine'],
    category: 'navigation',
    language: 'en',
    description: 'Bibliographic citation for magazine features with volume, issue, and date (`<ref>`).',
    exampleSnippet: '{{Cite magazine|title=Open Encyclopedias Today|magazine=Tech Quarterly|author=Lima, A.|issue=14|date=2026}}',
    params: [
      { key: 'title', label: 'Article title', placeholder: 'Feature title', defaultValue: 'Feature Article', required: true },
      { key: 'magazine', label: 'Magazine name', placeholder: 'Magazine', defaultValue: 'Quarterly Review' },
      { key: 'author', label: 'Author (optional)', placeholder: 'Last, F.', defaultValue: '' },
      { key: 'issue', label: 'Issue / Volume (optional)', placeholder: '14', defaultValue: '' },
      { key: 'date', label: 'Date', placeholder: '2026', defaultValue: '2026' },
    ],
  },
  {
    id: 'cite-av-notes',
    name: 'Cite AV media notes',
    aliases: ['cite av media notes', 'citar encarte', 'liner notes'],
    category: 'navigation',
    language: 'en',
    description: 'Cites album liner notes, CD booklets, or DVD/Blu-ray commentary notes inside `<ref>`.',
    exampleSnippet: '{{Cite AV media notes|title=Southern Winds|artist=Horizon Band|publisher=North Records|year=2024}}',
    params: [
      { key: 'title', label: 'Release title', placeholder: 'Album or edition', defaultValue: 'Album Booklet', required: true },
      { key: 'artist', label: 'Artist / Director', placeholder: 'Artist', defaultValue: '' },
      { key: 'publisher', label: 'Label / Studio', placeholder: 'Publisher', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '2024', defaultValue: '2024' },
    ],
  },
  {
    id: 'smallcaps',
    name: 'Smallcaps',
    aliases: ['smallcaps', 'versalete', 'sc'],
    category: 'navigation',
    language: 'en',
    description: 'Formats acronyms, eras (BCE/CE), or bibliographic names in clean typographic uppercase.',
    exampleSnippet: '{{Smallcaps|bce}}',
    params: [
      { key: '1', label: 'Text', placeholder: 'bce', defaultValue: 'BCE', required: true },
    ],
  },
  {
    id: 'scientific-e',
    name: '10^ / E (Scientific notation)',
    aliases: ['e', '10^', 'notacao cientifica', 'scientific notation'],
    category: 'navigation',
    language: 'en',
    description: 'Formats powers of ten in scientific notation (`3.2 × 10⁵` or `10⁸`), matching Wikipedia {{e}} / {{10^}}.',
    exampleSnippet: '{{10^|5|3.2}}',
    params: [
      { key: '1', label: 'Exponent', placeholder: '5', defaultValue: '5', required: true },
      { key: '2', label: 'Significand (optional)', placeholder: '3.2', defaultValue: '' },
    ],
  },
  {
    id: 'transl',
    name: 'Transl (Transliteration)',
    aliases: ['transl', 'transliteracao', 'romanizacao'],
    category: 'navigation',
    language: 'en',
    description: 'Formats romanized transliterations of non-Latin scripts (`*Al-Jabr*` [romanized]).',
    exampleSnippet: '{{Transl|ar|Al-Jabr}}',
    params: [
      { key: '1', label: 'Source language code', placeholder: 'ar / ru / el / zh', defaultValue: 'ar', required: true },
      { key: '2', label: 'Transliterated text', placeholder: 'Al-Jabr', defaultValue: 'Transliteration', required: true },
    ],
  },
  {
    id: 'respell',
    name: 'Respell',
    aliases: ['respell', 'pronuncia figurada'],
    category: 'navigation',
    language: 'en',
    description: 'Displays intuitive pronunciation respelling alongside formal IPA transcriptions.',
    exampleSnippet: '{{Respell|WIK-ih-PEE-dee-ə}}',
    params: [
      { key: '1', label: 'Pronunciation respelling', placeholder: 'PRO-nun-see-AY-shən', defaultValue: 'PRO-nun-see-AY-shən', required: true },
    ],
  },
  {
    id: 'legend-color',
    name: 'Legend / Color box',
    aliases: ['legend', 'color box', 'caixa de cor', 'legenda cor'],
    category: 'navigation',
    language: 'en',
    description: 'Formats inline map and chart legend entries (`■ Blue — Primary route`).',
    exampleSnippet: '{{Legend|#2563EB|Primary rail corridor}}',
    params: [
      { key: '1', label: 'Color or hex', placeholder: '#2563EB', defaultValue: '#2563EB', required: true },
      { key: '2', label: 'Legend label', placeholder: 'Primary category', defaultValue: 'Category', required: true },
    ],
  },
  {
    id: 'main-list',
    name: 'Main list',
    aliases: ['main list', 'lista principal'],
    category: 'navigation',
    language: 'en',
    description: 'Hatnote pointing readers to a comprehensive standalone list article ("For a more comprehensive list, see...").',
    exampleSnippet: '{{Main list|ecossistema-wazzimagiygg|Complete Ecosystem Directory}}',
    params: [
      { key: '1', label: 'List article slug', placeholder: 'list-slug', defaultValue: 'start', required: true },
      { key: '2', label: 'Display title (optional)', placeholder: 'Complete List', defaultValue: '' },
    ],
  },
  {
    id: 'selfref',
    name: 'Selfref',
    aliases: ['selfref', 'autorreferencia', 'nota wiki'],
    category: 'navigation',
    language: 'en',
    description: 'Marks self-referential editorial navigation notes about the wiki itself.',
    exampleSnippet: '{{Selfref|For syntax help on editing this wiki, see [[markdown-guide|Markdown Guide]].}}',
    params: [
      { key: '1', label: 'Self-referential note', placeholder: 'See [[markdown-guide]]...', defaultValue: 'For editing help, see [[markdown-guide|Markdown Guide]].', required: true },
    ],
  },
  {
    id: 'glossary-term',
    name: 'Glossary term / Defn',
    aliases: ['term', 'defn', 'glossario termo'],
    category: 'navigation',
    language: 'en',
    description: 'Formats structured glossary entries (`**Term** — Definition`).',
    exampleSnippet: '{{Term|Transclusion|Inclusion of a template or page dynamically inside another article.}}',
    params: [
      { key: '1', label: 'Term', placeholder: 'Term', defaultValue: 'Term', required: true },
      { key: '2', label: 'Definition (optional)', placeholder: 'Concise definition...', defaultValue: '' },
    ],
  },
  // --- Additional Specialized Wikipedia Infoboxes ---
  {
    id: 'info-school',
    name: 'Infobox school',
    aliases: ['info/colegio', 'info/ensino', 'infobox school'],
    category: 'infobox',
    language: 'en',
    description: 'Wikipedia educational infobox ({{Infobox school}}) for primary, secondary, and technical schools.',
    exampleSnippet: '{{Infobox school|title=Central High School|Type=Public secondary|Established=1954|Location=Curitiba, Brazil|Enrollment=1,400}}',
    params: [
      { key: 'title', label: 'School name', placeholder: 'School name', defaultValue: 'Sample School', required: true },
      { key: 'Type', label: 'School type', placeholder: 'Public / Private', defaultValue: 'Public secondary' },
      { key: 'Established', label: 'Established', placeholder: '1954', defaultValue: '1960' },
      { key: 'Location', label: 'Location', placeholder: 'City, Country', defaultValue: 'City' },
    ],
  },
  {
    id: 'info-hospital',
    name: 'Infobox hospital',
    aliases: ['info/hospital', 'infobox hospital'],
    category: 'infobox',
    language: 'en',
    description: 'Healthcare infrastructure infobox ({{Infobox hospital}}) with network, beds, emergency status, and location.',
    exampleSnippet: '{{Infobox hospital|title=General University Hospital|Location=São Paulo, Brazil|Type=Teaching hospital|Beds=850|Opened=1944}}',
    params: [
      { key: 'title', label: 'Hospital name', placeholder: 'Hospital name', defaultValue: 'Sample Hospital', required: true },
      { key: 'Location', label: 'Location', placeholder: 'City, Country', defaultValue: 'City' },
      { key: 'Type', label: 'Type', placeholder: 'Teaching / General', defaultValue: 'General hospital' },
      { key: 'Beds', label: 'Beds', placeholder: '500', defaultValue: '400' },
    ],
  },
  {
    id: 'info-venue',
    name: 'Infobox stadium / venue',
    aliases: ['info/estadio', 'info/arena', 'infobox stadium', 'infobox venue'],
    category: 'infobox',
    language: 'en',
    description: 'Sports and cultural venue infobox ({{Infobox stadium}} / {{Infobox venue}}) with capacity, surface, and tenants.',
    exampleSnippet: '{{Infobox stadium|title=Maracanã Stadium|Location=Rio de Janeiro|Capacity=78,838|Opened=1950|Surface=Grass}}',
    params: [
      { key: 'title', label: 'Venue / Stadium name', placeholder: 'Stadium name', defaultValue: 'Sample Stadium', required: true },
      { key: 'Location', label: 'Location', placeholder: 'City, Country', defaultValue: 'City' },
      { key: 'Capacity', label: 'Seating capacity', placeholder: '50,000', defaultValue: '40,000' },
      { key: 'Opened', label: 'Opened', placeholder: '1950', defaultValue: '1990' },
    ],
  },
  {
    id: 'info-rail-line',
    name: 'Infobox rail line / metro',
    aliases: ['info/ferrovia', 'info/metro', 'infobox rail line', 'infobox metro'],
    category: 'infobox',
    language: 'en',
    description: 'Transit and railway infobox ({{Infobox rail line}} / {{Infobox metro}}) detailing stations, length, and gauge.',
    exampleSnippet: '{{Infobox rail line|title=Blue Line (Metro)|Location=Metropolitan Region|Stations=23|Length=20.2 km|Opened=1974}}',
    params: [
      { key: 'title', label: 'Line or railway name', placeholder: 'Line 1', defaultValue: 'Sample Rail Line', required: true },
      { key: 'Location', label: 'City / Corridor', placeholder: 'City', defaultValue: 'Metropolitan Area' },
      { key: 'Stations', label: 'Stations', placeholder: '20', defaultValue: '15' },
      { key: 'Length', label: 'Track length', placeholder: '20 km', defaultValue: '20 km' },
    ],
  },
  {
    id: 'info-royalty',
    name: 'Infobox royalty',
    aliases: ['info/monarca', 'info/nobreza', 'infobox royalty'],
    category: 'infobox',
    language: 'en',
    description: 'Biographical infobox ({{Infobox royalty}}) for monarchs, emperors, and historical nobility.',
    exampleSnippet: '{{Infobox royalty|title=Pedro II of Brazil|Reign=1831–1889|Predecessor=Pedro I|Dynasty=Braganza|Born=1825}}',
    params: [
      { key: 'title', label: 'Royal name / Title', placeholder: 'Monarch name', defaultValue: 'Sample Monarch', required: true },
      { key: 'Reign', label: 'Reign', placeholder: '1831–1889', defaultValue: '1800–1850' },
      { key: 'Dynasty', label: 'House / Dynasty', placeholder: 'Dynasty', defaultValue: 'Royal House' },
      { key: 'Born', label: 'Born', placeholder: 'Year', defaultValue: '1780' },
    ],
  },
  {
    id: 'info-military-person',
    name: 'Infobox military person',
    aliases: ['info/militar', 'infobox military person'],
    category: 'infobox',
    language: 'en',
    description: 'Biographical infobox ({{Infobox military person}}) for commanders, officers, and decorated veterans.',
    exampleSnippet: '{{Infobox military person|title=Sample Commander|Branch=Army|Rank=General|Years of service=1910–1946|Commands=First Division}}',
    params: [
      { key: 'title', label: 'Name', placeholder: 'Full name', defaultValue: 'Sample Commander', required: true },
      { key: 'Branch', label: 'Service / Branch', placeholder: 'Army / Navy / Air Force', defaultValue: 'Army' },
      { key: 'Rank', label: 'Highest rank', placeholder: 'General', defaultValue: 'Colonel' },
      { key: 'Years of service', label: 'Years of service', placeholder: '1910–1946', defaultValue: '25 years' },
    ],
  },
  {
    id: 'info-saint',
    name: 'Infobox saint / religious biography',
    aliases: ['info/santo', 'info/clerigo', 'infobox saint', 'infobox religious biography'],
    category: 'infobox',
    language: 'en',
    description: 'Biographical infobox ({{Infobox saint}} / {{Infobox religious biography}}) with feast day, veneration, and patronage.',
    exampleSnippet: '{{Infobox saint|title=Francis of Assisi|Venerated in=Catholicism, Anglicanism|Feast=October 4|Patronage=Ecology, animals}}',
    params: [
      { key: 'title', label: 'Name', placeholder: 'Name', defaultValue: 'Sample Figure', required: true },
      { key: 'Venerated in', label: 'Tradition / Denomination', placeholder: 'Tradition', defaultValue: 'Historical tradition' },
      { key: 'Feast', label: 'Feast / Commemoration', placeholder: 'Date', defaultValue: 'Annual' },
      { key: 'Patronage', label: 'Patronage / Legacy', placeholder: 'Legacy', defaultValue: 'Charity' },
    ],
  },
  {
    id: 'info-earthquake',
    name: 'Infobox earthquake',
    aliases: ['info/sismo', 'info/terremoto', 'infobox earthquake'],
    category: 'infobox',
    language: 'en',
    description: 'Seismological event infobox ({{Infobox earthquake}}) with magnitude, depth, epicenter, and date.',
    exampleSnippet: '{{Infobox earthquake|title=1960 Valdivia Earthquake|Date=May 22, 1960|Magnitude=9.5 Mw|Depth=33 km|Epicenter=Lumaco, Chile}}',
    params: [
      { key: 'title', label: 'Earthquake name', placeholder: 'Year Location Earthquake', defaultValue: 'Sample Earthquake', required: true },
      { key: 'Date', label: 'Date', placeholder: 'Date', defaultValue: '2020' },
      { key: 'Magnitude', label: 'Magnitude', placeholder: '7.8 Mw', defaultValue: '7.0 Mw' },
      { key: 'Depth', label: 'Focal depth', placeholder: '20 km', defaultValue: '15 km' },
    ],
  },
  {
    id: 'info-cyclone',
    name: 'Infobox tropical cyclone',
    aliases: ['info/furacao', 'info/ciclone', 'infobox tropical cyclone', 'infobox hurricane'],
    category: 'infobox',
    language: 'en',
    description: 'Meteorological infobox ({{Infobox tropical cyclone}} / {{Infobox hurricane}}) with category, peak winds, and pressure.',
    exampleSnippet: '{{Infobox tropical cyclone|title=Cyclone Catarina|Formed=March 12, 2004|Highest winds=155 km/h|Lowest pressure=972 hPa|Areas affected=Southern Brazil}}',
    params: [
      { key: 'title', label: 'Storm name', placeholder: 'Hurricane / Cyclone...', defaultValue: 'Sample Cyclone', required: true },
      { key: 'Formed', label: 'Formed', placeholder: 'Date', defaultValue: '2024' },
      { key: 'Highest winds', label: 'Peak winds', placeholder: '185 km/h', defaultValue: '150 km/h' },
      { key: 'Lowest pressure', label: 'Minimum pressure', placeholder: '960 hPa', defaultValue: '970 hPa' },
    ],
  },
  {
    id: 'info-treaty',
    name: 'Infobox treaty',
    aliases: ['info/tratado', 'info/acordo', 'infobox treaty'],
    category: 'infobox',
    language: 'en',
    description: 'Diplomatic infobox ({{Infobox treaty}}) for international treaties, peace accords, and multilateral conventions.',
    exampleSnippet: '{{Infobox treaty|title=Antarctic Treaty|Signed=December 1, 1959|Effective=June 23, 1961|Location=Washington, D.C.|Parties=56 countries}}',
    params: [
      { key: 'title', label: 'Treaty or accord name', placeholder: 'Treaty of...', defaultValue: 'Sample Treaty', required: true },
      { key: 'Signed', label: 'Date signed', placeholder: 'Year', defaultValue: '1990' },
      { key: 'Location', label: 'Place signed', placeholder: 'City', defaultValue: 'Geneva' },
      { key: 'Parties', label: 'Signatories / Parties', placeholder: 'Countries', defaultValue: 'Multilateral' },
    ],
  },
  {
    id: 'info-legislation',
    name: 'Infobox legislation',
    aliases: ['info/legislacao', 'info/estatuto', 'infobox legislation'],
    category: 'infobox',
    language: 'en',
    description: 'Statutory infobox ({{Infobox legislation}}) for enacted laws, codes, charters, and constitutional bills.',
    exampleSnippet: '{{Infobox legislation|title=Marco Civil da Internet|Jurisdiction=Brazil|Citation=Law No. 12.965/2014|Enacted=April 23, 2014|Status=In force}}',
    params: [
      { key: 'title', label: 'Act / Statute title', placeholder: 'Statute name', defaultValue: 'Sample Legislation', required: true },
      { key: 'Jurisdiction', label: 'Jurisdiction', placeholder: 'Country / State', defaultValue: 'National' },
      { key: 'Citation', label: 'Citation / Number', placeholder: 'Law No. ...', defaultValue: 'Act No. 1' },
      { key: 'Status', label: 'Status', placeholder: 'In force', defaultValue: 'In force' },
    ],
  },
  {
    id: 'info-observatory',
    name: 'Infobox telescope / observatory',
    aliases: ['info/telescopio', 'info/observatorio', 'infobox telescope', 'infobox observatory'],
    category: 'infobox',
    language: 'en',
    description: 'Astronomical facility infobox ({{Infobox telescope}} / {{Infobox observatory}}) with aperture, location, and first light.',
    exampleSnippet: '{{Infobox telescope|title=James Webb Space Telescope|Operator=NASA / ESA / CSA|Diameter=6.5 m|Wavelength=Infrared|Launch=December 25, 2021}}',
    params: [
      { key: 'title', label: 'Observatory / Telescope', placeholder: 'Observatory name', defaultValue: 'Sample Observatory', required: true },
      { key: 'Operator', label: 'Operator', placeholder: 'Consortium', defaultValue: 'Astronomical Consortium' },
      { key: 'Diameter', label: 'Aperture / Diameter', placeholder: '6.5 m', defaultValue: '4.0 m' },
      { key: 'Wavelength', label: 'Wavelength', placeholder: 'Optical / Infrared', defaultValue: 'Optical' },
    ],
  },
  {
    id: 'info-podcast',
    name: 'Infobox podcast',
    aliases: ['info/podcast', 'infobox podcast'],
    category: 'infobox',
    language: 'en',
    description: 'Digital audio infobox ({{Infobox podcast}}) covering hosts, genre, episodes, and release schedule.',
    exampleSnippet: '{{Infobox podcast|title=Open Science Radio|Host=R. Lopes|Genre=Science & Technology|Language=English|Status=Active}}',
    params: [
      { key: 'title', label: 'Podcast title', placeholder: 'Podcast name', defaultValue: 'Sample Podcast', required: true },
      { key: 'Host', label: 'Host(s)', placeholder: 'Host name', defaultValue: 'Editorial Host' },
      { key: 'Genre', label: 'Genre', placeholder: 'Documentary / Tech', defaultValue: 'Documentary' },
      { key: 'Status', label: 'Status', placeholder: 'Active', defaultValue: 'Active' },
    ],
  },
  {
    id: 'info-mineral',
    name: 'Infobox mineral',
    aliases: ['info/mineral', 'infobox mineral'],
    category: 'infobox',
    language: 'en',
    description: 'Mineralogy infobox ({{Infobox mineral}}) displaying chemical formula, crystal system, and Mohs hardness.',
    exampleSnippet: '{{Infobox mineral|title=Quartz|Formula=SiO₂|Crystal system=Trigonal|Mohs hardness=7|Luster=Vitreous}}',
    params: [
      { key: 'title', label: 'Mineral name', placeholder: 'Quartz', defaultValue: 'Sample Mineral', required: true },
      { key: 'Formula', label: 'Chemical formula', placeholder: 'SiO₂', defaultValue: 'SiO₂' },
      { key: 'Crystal system', label: 'Crystal system', placeholder: 'Trigonal', defaultValue: 'Cubic' },
      { key: 'Mohs hardness', label: 'Mohs scale hardness', placeholder: '7', defaultValue: '6' },
    ],
  },
  // --- Batch 6: Additional Wikipedia Notices, Talk Workflows, Citations, Utilities & Infoboxes ---
  {
    id: 'unbalanced',
    name: 'Unbalanced',
    aliases: ['unbalanced', 'desequilibrado', 'visao unilateral'],
    category: 'notices',
    language: 'en',
    description: 'Indicates that an article or section presents an unbalanced view of a topic and needs additional perspectives.',
    exampleSnippet: '{{Unbalanced|section=Economic impact|date=November 2026}}',
    params: [
      { key: 'section', label: 'Section (optional)', placeholder: 'Economic impact', defaultValue: '' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'fringe-theories',
    name: 'Fringe theories',
    aliases: ['fringe theories', 'teorias marginais', 'pseudociencia'],
    category: 'notices',
    language: 'en',
    description: 'Flags entries presenting fringe or unsupported hypotheses without mainstream academic context (WP:FRINGE).',
    exampleSnippet: '{{Fringe theories|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'cleanup-rewrite',
    name: 'Cleanup rewrite',
    aliases: ['cleanup rewrite', 'reescrever', 'reescrita completa'],
    category: 'notices',
    language: 'en',
    description: 'Suggests rewriting an entire article or section from scratch to meet encyclopedic quality standards.',
    exampleSnippet: '{{Cleanup rewrite|reason=Restructure fragmented paragraphs into neutral encyclopedic prose.|date=November 2026}}',
    params: [
      { key: 'reason', label: 'Reason', placeholder: 'Why a full rewrite is needed...', defaultValue: 'Reorganize and rewrite for clarity, neutrality, and encyclopedic tone.' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'time-context',
    name: 'Time-context',
    aliases: ['time context', 'contexto temporal', 'anacronismo'],
    category: 'notices',
    language: 'en',
    description: 'Flags vague time expressions ("recently", "currently", "soon") that should be replaced with specific dates (WP:ASOF).',
    exampleSnippet: '{{Time-context|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'ai-generated',
    name: 'AI-generated',
    aliases: ['ai generated', 'gerado por ia', 'texto sintetico'],
    category: 'notices',
    language: 'en',
    description: 'Maintenance banner flagging unreviewed synthetic text that requires human fact-checking and source verification.',
    exampleSnippet: '{{AI-generated|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'undisclosed-paid',
    name: 'Undisclosed paid',
    aliases: ['undisclosed paid', 'contribuicao remunerada', 'edicao paga'],
    category: 'notices',
    language: 'en',
    description: 'Alerts editors that the article may contain undisclosed paid or promotional contributions requiring neutral cleanup (WP:PAID).',
    exampleSnippet: '{{Undisclosed paid|date=November 2026}}',
    params: [
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'essay-project',
    name: 'Essay',
    aliases: ['essay', 'ensaio comunitario', 'ensaio wiki'],
    category: 'notices',
    language: 'en',
    description: 'Project-namespace banner marking a community essay that reflects editorial advice rather than formal policy.',
    exampleSnippet: '{{Essay|author=Wiki Contributors|summary=Practical thoughts on writing concise lead sections.}}',
    params: [
      { key: 'author', label: 'Author(s) (optional)', placeholder: 'Contributors', defaultValue: 'Wiki Contributors' },
      { key: 'summary', label: 'Essay focus', placeholder: 'Describes editorial advice...', defaultValue: 'Contains the advice or opinions of contributors and is not an official policy.' },
    ],
  },
  {
    id: 'supplement-policy',
    name: 'Supplement',
    aliases: ['supplement', 'suplemento editorial'],
    category: 'notices',
    language: 'en',
    description: 'Marks a page as an explanatory supplement clarifying an official wiki policy or guideline.',
    exampleSnippet: '{{Supplement|policy=regras-de-uso|text=Provides practical examples supporting the core usage rules.}}',
    params: [
      { key: 'policy', label: 'Parent policy slug (optional)', placeholder: 'regras-de-uso', defaultValue: '' },
      { key: 'text', label: 'Summary', placeholder: 'Explanatory supplement...', defaultValue: 'Explanatory supplement to an existing policy or guideline.' },
    ],
  },
  {
    id: 'high-use',
    name: 'High-use',
    aliases: ['high use', 'alto uso', 'predefinicao critica'],
    category: 'notices',
    language: 'en',
    description: 'Template documentation banner warning editors to test changes carefully before modifying a widely transcluded template.',
    exampleSnippet: '{{High-use|count=500+}}',
    params: [
      { key: 'count', label: 'Usage count (optional)', placeholder: '500+', defaultValue: 'many' },
    ],
  },
  {
    id: 'resolved',
    name: 'Resolved',
    aliases: ['resolved', 'resolvido', 'concluido'],
    category: 'notices',
    language: 'en',
    description: 'Talk-page banner marking an issue, bug report, or discussion thread as resolved.',
    exampleSnippet: '{{Resolved|note=Fixed in the latest template engine update.}}',
    params: [
      { key: 'note', label: 'Resolution note (optional)', placeholder: 'Summary of resolution...', defaultValue: 'This discussion or request has been resolved.' },
    ],
  },
  {
    id: 'non-free-notice',
    name: 'Non-free / Fair use',
    aliases: ['non free', 'fair use', 'uso restrito'],
    category: 'notices',
    language: 'en',
    description: 'Copyright rationale notice reminding editors to keep non-free quotes or media minimal and properly attributed.',
    exampleSnippet: '{{Non-free|reason=Short quotation included strictly for critical commentary.}}',
    params: [
      { key: 'reason', label: 'Fair-use rationale', placeholder: 'Critical commentary...', defaultValue: 'Minimal excerpt included solely for encyclopedic commentary and attribution.' },
    ],
  },
  {
    id: 'split-portions',
    name: 'Split portions',
    aliases: ['split portions', 'desmembrar', 'separar secao'],
    category: 'notices',
    language: 'en',
    description: 'Proposes spinning off specific subsections or embedded lists into their own standalone entries.',
    exampleSnippet: '{{Split portions|section=List of releases|target=releases-index}}',
    params: [
      { key: 'section', label: 'Section to spin off', placeholder: 'List of works', defaultValue: 'Selected section' },
      { key: 'target', label: 'Proposed target slug (optional)', placeholder: 'new-page', defaultValue: '' },
    ],
  },
  // --- Additional Talk Statuses, Citations, Chronology, Math & Navigation ---
  {
    id: 'done-status',
    name: 'Done',
    aliases: ['done', 'feito'],
    category: 'navigation',
    language: 'en',
    description: 'Talk-page workflow tag (`✓ Done`) confirming a requested edit or task was completed.',
    exampleSnippet: '{{Done}} Updated the infobox fields as requested.',
    params: [
      { key: '1', label: 'Custom text (optional)', placeholder: 'Done', defaultValue: '' },
    ],
  },
  {
    id: 'not-done-status',
    name: 'Not done',
    aliases: ['not done', 'nao feito', 'recusado'],
    category: 'navigation',
    language: 'en',
    description: 'Talk-page workflow tag (`✗ Not done`) indicating a requested edit was declined or needs consensus.',
    exampleSnippet: '{{Not done}} Requires reliable secondary sources before adding.',
    params: [
      { key: '1', label: 'Custom text (optional)', placeholder: 'Not done', defaultValue: '' },
    ],
  },
  {
    id: 'doing-status',
    name: 'Doing',
    aliases: ['doing', 'fazendo', 'em andamento'],
    category: 'navigation',
    language: 'en',
    description: 'Talk-page workflow tag (`⏳ Doing...`) indicating an editor is actively working on the request.',
    exampleSnippet: '{{Doing}} Verifying the historical citations now.',
    params: [
      { key: '1', label: 'Custom text (optional)', placeholder: 'Doing...', defaultValue: '' },
    ],
  },
  {
    id: 'edit-protected',
    name: 'Edit protected',
    aliases: ['edit protected', 'pedido de edicao', 'edit request'],
    category: 'navigation',
    language: 'en',
    description: 'Talk-page banner requesting an administrator or bureaucrat to apply a specific change to a protected page.',
    exampleSnippet: '{{Edit protected|change=Update the 2026 statistical table with the latest census citation.}}',
    params: [
      { key: 'change', label: 'Requested change', placeholder: 'Describe exact edit...', defaultValue: 'Please apply the verified update described in this thread.', required: true },
    ],
  },
  {
    id: 'cite-mailing-list',
    name: 'Cite mailing list',
    aliases: ['cite mailing list', 'citar lista de discussao', 'mailing list'],
    category: 'navigation',
    language: 'en',
    description: 'Formats citations to archived technical mailing-list posts (e.g. LKML, W3C, IETF) inside `<ref>`.',
    exampleSnippet: '{{Cite mailing list|title=Protocol Draft Discussion|author=Dev Team|list=ietf-http|date=2025-09-12}}',
    params: [
      { key: 'title', label: 'Message subject', placeholder: 'Subject line', defaultValue: 'Mailing List Message', required: true },
      { key: 'author', label: 'Sender', placeholder: 'Author', defaultValue: '' },
      { key: 'list', label: 'Mailing list name', placeholder: 'list-name', defaultValue: 'dev-list' },
      { key: 'date', label: 'Date', placeholder: '2025-09-12', defaultValue: '2025' },
    ],
  },
  {
    id: 'cite-preprint',
    name: 'Cite preprint',
    aliases: ['cite preprint', 'citar preprint', 'preprint'],
    category: 'navigation',
    language: 'en',
    description: 'Cites scientific preprints on arXiv, bioRxiv, medRxiv, or SSRN inside `<ref>`.',
    exampleSnippet: '{{Cite preprint|title=Scalable Graph Indexing|author=Souza, M.|server=arXiv|id=2501.01234|year=2025}}',
    params: [
      { key: 'title', label: 'Paper title', placeholder: 'Preprint title', defaultValue: 'Research Preprint', required: true },
      { key: 'author', label: 'Author(s)', placeholder: 'Last, F.', defaultValue: '' },
      { key: 'server', label: 'Preprint server', placeholder: 'arXiv / bioRxiv / SSRN', defaultValue: 'arXiv' },
      { key: 'id', label: 'Identifier', placeholder: '2501.01234', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '2025', defaultValue: '2025' },
    ],
  },
  {
    id: 'cite-chapter',
    name: 'Cite chapter',
    aliases: ['cite chapter', 'citar capitulo', 'capitulo livro'],
    category: 'navigation',
    language: 'en',
    description: 'Formats citations for an individual chapter within an edited volume or anthology (`<ref>`).',
    exampleSnippet: '{{Cite chapter|chapter=Open Digital Archives|book=Handbook of Knowledge|author=Mendes, C.|pages=45–68|year=2025}}',
    params: [
      { key: 'chapter', label: 'Chapter title', placeholder: 'Chapter title', defaultValue: 'Chapter Title', required: true },
      { key: 'book', label: 'Edited book title', placeholder: 'Book title', defaultValue: 'Edited Volume' },
      { key: 'author', label: 'Chapter author', placeholder: 'Last, F.', defaultValue: '' },
      { key: 'pages', label: 'Page range', placeholder: '45–68', defaultValue: '' },
      { key: 'year', label: 'Year', placeholder: '2025', defaultValue: '2025' },
    ],
  },
  {
    id: 'cite-constitution',
    name: 'Cite constitution',
    aliases: ['cite constitution', 'citar constituicao', 'constituicao'],
    category: 'navigation',
    language: 'en',
    description: 'Formats references to national or state constitutional articles and amendments (`<ref>`).',
    exampleSnippet: '{{Cite constitution|country=Brazil|article=Art. 5|year=1988}}',
    params: [
      { key: 'country', label: 'Country / State', placeholder: 'Brazil', defaultValue: 'Constitution', required: true },
      { key: 'article', label: 'Article / Amendment', placeholder: 'Art. 5', defaultValue: 'Art. 1' },
      { key: 'year', label: 'Year', placeholder: '1988', defaultValue: '' },
    ],
  },
  {
    id: 'harvp',
    name: 'Harvp (Harvard parenthetical)',
    aliases: ['harvp', 'harvard paren'],
    category: 'navigation',
    language: 'en',
    description: 'Parenthetical inline Harvard citation (`(Silva 2025, p. 42)`) matching Wikipedia {{Harvp}}.',
    exampleSnippet: 'The archive launched in June {{Harvp|Silva|2025|p=42}}.',
    params: [
      { key: '1', label: 'Author surname', placeholder: 'Silva', defaultValue: 'Silva', required: true },
      { key: '2', label: 'Year', placeholder: '2025', defaultValue: '2025', required: true },
      { key: 'p', label: 'Page (optional)', placeholder: '42', defaultValue: '' },
    ],
  },
  {
    id: 'floruit',
    name: 'Floruit (fl.)',
    aliases: ['fl', 'floruit', 'ativo em'],
    category: 'navigation',
    language: 'en',
    description: 'Standard historical notation (`fl. 1340–1372`) for figures whose active dates are known but birth/death are not.',
    exampleSnippet: '{{Fl|1340|1372}}',
    params: [
      { key: '1', label: 'Start year or period', placeholder: '1340', defaultValue: '1340', required: true },
      { key: '2', label: 'End year (optional)', placeholder: '1372', defaultValue: '' },
    ],
  },
  {
    id: 'reign-years',
    name: 'Reign (r.)',
    aliases: ['reign', 'reinado'],
    category: 'navigation',
    language: 'en',
    description: 'Formats regnal years for monarchs, popes, and rulers (`r. 1840–1889`).',
    exampleSnippet: '{{Reign|1840|1889}}',
    params: [
      { key: '1', label: 'Start year', placeholder: '1840', defaultValue: '1840', required: true },
      { key: '2', label: 'End year (optional)', placeholder: '1889', defaultValue: '' },
    ],
  },
  {
    id: 'birth-year',
    name: 'Birth year (b.)',
    aliases: ['birth year', 'ano nascimento'],
    category: 'navigation',
    language: 'en',
    description: 'Compact inline biographical marker for year of birth (`b. 1952`).',
    exampleSnippet: '{{Birth year|1952}}',
    params: [{ key: '1', label: 'Year', placeholder: '1952', defaultValue: '1952', required: true }],
  },
  {
    id: 'death-year',
    name: 'Death year (d.)',
    aliases: ['death year', 'ano falecimento'],
    category: 'navigation',
    language: 'en',
    description: 'Compact inline biographical marker for year of death (`d. 2018`).',
    exampleSnippet: '{{Death year|2018}}',
    params: [{ key: '1', label: 'Year', placeholder: '2018', defaultValue: '2018', required: true }],
  },
  {
    id: 'trend-increase',
    name: 'Increase (▲)',
    aliases: ['increase', 'alta'],
    category: 'navigation',
    language: 'en',
    description: 'Wikipedia upward trend indicator (`▲`) for economic, demographic, and election tables.',
    exampleSnippet: '{{Increase}} +4.2%',
    params: [{ key: '1', label: 'Optional label', placeholder: '', defaultValue: '' }],
  },
  {
    id: 'trend-steady',
    name: 'Steady (▬)',
    aliases: ['steady', 'estavel'],
    category: 'navigation',
    language: 'en',
    description: 'Wikipedia unchanged/steady trend indicator (`▬`) for comparison tables.',
    exampleSnippet: '{{Steady}} 0.0%',
    params: [{ key: '1', label: 'Optional label', placeholder: '', defaultValue: '' }],
  },
  {
    id: 'trend-decrease',
    name: 'Decrease (▼)',
    aliases: ['decrease', 'queda'],
    category: 'navigation',
    language: 'en',
    description: 'Wikipedia downward trend indicator (`▼`) for economic, demographic, and election tables.',
    exampleSnippet: '{{Decrease}} -1.8%',
    params: [{ key: '1', label: 'Optional label', placeholder: '', defaultValue: '' }],
  },
  {
    id: 'plusminus',
    name: 'Plusminus (±)',
    aliases: ['plusminus', 'mais ou menos', 'incerteza'],
    category: 'navigation',
    language: 'en',
    description: 'Formats scientific measurements and confidence intervals with margin of error (`12.4 ± 0.3 kg`).',
    exampleSnippet: '{{Plusminus|12.4|0.3|kg}}',
    params: [
      { key: '1', label: 'Central value', placeholder: '12.4', defaultValue: '10.0', required: true },
      { key: '2', label: 'Uncertainty', placeholder: '0.3', defaultValue: '0.5', required: true },
      { key: '3', label: 'Unit (optional)', placeholder: 'kg', defaultValue: '' },
    ],
  },
  {
    id: 'plainlist',
    name: 'Plainlist / Unbulleted list',
    aliases: ['plainlist', 'lista simples', 'ubl'],
    category: 'navigation',
    language: 'en',
    description: 'Formats compact stacked items inside infoboxes or table cells (`Alpha · Beta · Gamma`).',
    exampleSnippet: '{{Plainlist|Alpha|Beta|Gamma}}',
    params: [
      { key: '1', label: 'Item 1', placeholder: 'Alpha', defaultValue: 'Alpha', required: true },
      { key: '2', label: 'Item 2', placeholder: 'Beta', defaultValue: 'Beta' },
      { key: '3', label: 'Item 3 (optional)', placeholder: 'Gamma', defaultValue: '' },
    ],
  },
  {
    id: 'other-people',
    name: 'Other people',
    aliases: ['other people', 'outras pessoas', 'homonimo pessoa'],
    category: 'navigation',
    language: 'en',
    description: 'Biographical hatnote linking to other notable people with the same name ("For other people named X, see...").',
    exampleSnippet: '{{Other people|Maria Silva|start|Maria Silva (disambiguation)}}',
    params: [
      { key: '1', label: 'Shared name', placeholder: 'Person Name', defaultValue: 'this person', required: true },
      { key: '2', label: 'Disambiguation slug', placeholder: 'disambig-slug', defaultValue: 'start', required: true },
      { key: '3', label: 'Display title (optional)', placeholder: 'Disambiguation Page', defaultValue: '' },
    ],
  },
  // --- Batch 6 Specialized Wikipedia Infoboxes ---
  {
    id: 'info-brand',
    name: 'Infobox brand',
    aliases: ['info/marca', 'infobox brand'],
    category: 'infobox',
    language: 'en',
    description: 'Commercial infobox ({{Infobox brand}}) for product lines, consumer brands, and trademarks.',
    exampleSnippet: '{{Infobox brand|title=Sample Brand|Owner=Global Corp|Introduced=1998|Markets=Worldwide|Website=[example.org](https://example.org)}}',
    params: [
      { key: 'title', label: 'Brand name', placeholder: 'Brand name', defaultValue: 'Sample Brand', required: true },
      { key: 'Owner', label: 'Owner / Parent company', placeholder: 'Parent company', defaultValue: 'Parent Company' },
      { key: 'Introduced', label: 'Year introduced', placeholder: '1998', defaultValue: '2000' },
      { key: 'Markets', label: 'Markets', placeholder: 'Worldwide', defaultValue: 'International' },
    ],
  },
  {
    id: 'info-airline',
    name: 'Infobox airline',
    aliases: ['info/companhia aerea', 'infobox airline'],
    category: 'infobox',
    language: 'en',
    description: 'Aviation carrier infobox ({{Infobox airline}}) with IATA/ICAO codes, hubs, fleet size, and alliance.',
    exampleSnippet: '{{Infobox airline|title=Southern Airways|IATA=SA|ICAO=SAW|Founded=1995|Hubs=São Paulo|Fleet size=85}}',
    params: [
      { key: 'title', label: 'Airline name', placeholder: 'Airline name', defaultValue: 'Sample Airline', required: true },
      { key: 'IATA', label: 'IATA code', placeholder: 'XX', defaultValue: 'XX' },
      { key: 'ICAO', label: 'ICAO code', placeholder: 'XXX', defaultValue: 'XXX' },
      { key: 'Hubs', label: 'Primary hub(s)', placeholder: 'Airport / City', defaultValue: 'International Hub' },
    ],
  },
  {
    id: 'info-festival',
    name: 'Infobox festival',
    aliases: ['info/festival', 'infobox festival'],
    category: 'infobox',
    language: 'en',
    description: 'Cultural event infobox ({{Infobox festival}}) for music, film, literary, and arts festivals.',
    exampleSnippet: '{{Infobox festival|title=International Film Festival|Location=Gramado, Brazil|Founded=1973|Frequency=Annual|Genre=Cinema}}',
    params: [
      { key: 'title', label: 'Festival name', placeholder: 'Festival name', defaultValue: 'Sample Festival', required: true },
      { key: 'Location', label: 'Location', placeholder: 'City, Country', defaultValue: 'City' },
      { key: 'Founded', label: 'Founded', placeholder: '1973', defaultValue: '2000' },
      { key: 'Genre', label: 'Focus / Genre', placeholder: 'Music / Cinema', defaultValue: 'Arts & Culture' },
    ],
  },
  {
    id: 'info-play',
    name: 'Infobox play / musical',
    aliases: ['info/peca teatral', 'infobox play', 'infobox musical'],
    category: 'infobox',
    language: 'en',
    description: 'Performing arts infobox ({{Infobox play}} / {{Infobox musical}}) for stage plays, musicals, and operas.',
    exampleSnippet: '{{Infobox play|title=The Glass Stage|Playwright=A. Martins|Premiere=2018|Original language=Portuguese|Setting=Rio de Janeiro}}',
    params: [
      { key: 'title', label: 'Production title', placeholder: 'Play or musical title', defaultValue: 'Sample Play', required: true },
      { key: 'Playwright', label: 'Playwright / Composer', placeholder: 'Author', defaultValue: 'Author' },
      { key: 'Premiere', label: 'Premiere year', placeholder: '2018', defaultValue: '2020' },
      { key: 'Setting', label: 'Setting', placeholder: 'Location / Era', defaultValue: 'Contemporary' },
    ],
  },
  {
    id: 'info-magazine',
    name: 'Infobox magazine',
    aliases: ['info/revista impressa', 'infobox magazine'],
    category: 'infobox',
    language: 'en',
    description: 'Publishing infobox ({{Infobox magazine}}) with editor, frequency, circulation, and ISSN.',
    exampleSnippet: '{{Infobox magazine|title=Tech Quarterly|Categories=Science & Computing|Frequency=Quarterly|Founded=2012|ISSN=2175-0001}}',
    params: [
      { key: 'title', label: 'Magazine title', placeholder: 'Magazine title', defaultValue: 'Sample Magazine', required: true },
      { key: 'Categories', label: 'Categories', placeholder: 'Science, Culture', defaultValue: 'Culture & Tech' },
      { key: 'Frequency', label: 'Frequency', placeholder: 'Monthly / Quarterly', defaultValue: 'Monthly' },
      { key: 'Founded', label: 'Year founded', placeholder: '2012', defaultValue: '2010' },
    ],
  },
  {
    id: 'info-radio-station',
    name: 'Infobox radio station',
    aliases: ['info/radio', 'infobox radio station'],
    category: 'infobox',
    language: 'en',
    description: 'Broadcasting infobox ({{Infobox radio station}}) with frequency, city of license, format, and owner.',
    exampleSnippet: '{{Infobox radio station|title=Cultura FM|City=São Paulo|Frequency=103.3 MHz|Format=Classical, Jazz|Owner=Public Media}}',
    params: [
      { key: 'title', label: 'Station name', placeholder: 'Station name', defaultValue: 'Sample FM', required: true },
      { key: 'City', label: 'City of license', placeholder: 'City', defaultValue: 'Capital City' },
      { key: 'Frequency', label: 'Frequency', placeholder: '103.3 MHz', defaultValue: '98.5 MHz' },
      { key: 'Format', label: 'Programming format', placeholder: 'News / Music', defaultValue: 'News & Culture' },
    ],
  },
  {
    id: 'info-tv-channel',
    name: 'Infobox television channel',
    aliases: ['info/canal tv', 'infobox television channel'],
    category: 'infobox',
    language: 'en',
    description: 'Broadcast network infobox ({{Infobox television channel}}) with country, launch date, owner, and sister channels.',
    exampleSnippet: '{{Infobox television channel|title=Open Culture TV|Country=Brazil|Launched=1969|Owner=Public Foundation|Picture format=1080i HDTV}}',
    params: [
      { key: 'title', label: 'Channel name', placeholder: 'Channel name', defaultValue: 'Sample TV', required: true },
      { key: 'Country', label: 'Country', placeholder: 'Brazil', defaultValue: 'International' },
      { key: 'Launched', label: 'Launched', placeholder: '1990', defaultValue: '2000' },
      { key: 'Owner', label: 'Owner', placeholder: 'Network / Foundation', defaultValue: 'Public Broadcaster' },
    ],
  },
  {
    id: 'info-gene',
    name: 'Infobox gene / protein',
    aliases: ['info/gene', 'info/proteina', 'infobox gene', 'infobox protein'],
    category: 'infobox',
    language: 'en',
    description: 'Molecular biology infobox ({{Infobox gene}} / {{Infobox protein}}) with gene symbol, chromosome locus, and UniProt ID.',
    exampleSnippet: '{{Infobox gene|title=TP53|Symbol=TP53|Chromosome=17p13.1|Function=Tumor suppressor protein|UniProt=P04637}}',
    params: [
      { key: 'title', label: 'Gene / Protein name', placeholder: 'TP53', defaultValue: 'Sample Gene', required: true },
      { key: 'Symbol', label: 'HGNC Symbol', placeholder: 'TP53', defaultValue: 'GENE1' },
      { key: 'Chromosome', label: 'Chromosome locus', placeholder: '17p13.1', defaultValue: '1q21' },
      { key: 'Function', label: 'Biological function', placeholder: 'Enzyme / Receptor', defaultValue: 'Regulatory protein' },
    ],
  },
  {
    id: 'info-star',
    name: 'Infobox star / galaxy',
    aliases: ['info/galaxia', 'info/estrela', 'infobox galaxy', 'infobox star'],
    category: 'infobox',
    language: 'en',
    description: 'Deep-sky astronomy infobox ({{Infobox star}} / {{Infobox galaxy}}) with constellation, distance, and apparent magnitude.',
    exampleSnippet: '{{Infobox star|title=Sirius|Constellation=Canis Major|Distance=8.60 ly|Spectral type=A0mA1 Va|Apparent magnitude=−1.46}}',
    params: [
      { key: 'title', label: 'Star or galaxy name', placeholder: 'Sirius / Andromeda', defaultValue: 'Sample Star', required: true },
      { key: 'Constellation', label: 'Constellation', placeholder: 'Orion', defaultValue: 'Orion' },
      { key: 'Distance', label: 'Distance', placeholder: '8.6 ly', defaultValue: '100 ly' },
      { key: 'Apparent magnitude', label: 'Apparent magnitude', placeholder: '−1.46', defaultValue: '2.0' },
    ],
  },
  {
    id: 'info-constellation',
    name: 'Infobox constellation',
    aliases: ['info/constelacao', 'infobox constellation'],
    category: 'infobox',
    language: 'en',
    description: 'Celestial map infobox ({{Infobox constellation}}) with genitive name, area in sq deg, brightest star, and quadrant.',
    exampleSnippet: '{{Infobox constellation|title=Crux|Genitive=Crucis|Area=68 sq. deg.|Brightest star=Acrux|Quadrant=SQ3}}',
    params: [
      { key: 'title', label: 'Constellation name', placeholder: 'Crux', defaultValue: 'Sample Constellation', required: true },
      { key: 'Genitive', label: 'Latin genitive', placeholder: 'Crucis', defaultValue: 'Genitive' },
      { key: 'Area', label: 'Sky area', placeholder: '68 sq. deg.', defaultValue: '200 sq. deg.' },
      { key: 'Brightest star', label: 'Brightest star', placeholder: 'Acrux', defaultValue: 'Alpha' },
    ],
  },
  {
    id: 'info-ancient-site',
    name: 'Infobox ancient site',
    aliases: ['info/sitio arqueologico', 'infobox ancient site'],
    category: 'infobox',
    language: 'en',
    description: 'Archaeology and heritage infobox ({{Infobox ancient site}}) with culture, period, location, and excavation history.',
    exampleSnippet: '{{Infobox ancient site|title=Machu Picchu|Location=Cusco Region, Peru|Culture=Inca|Built=c. 1450|Designation=UNESCO World Heritage Site}}',
    params: [
      { key: 'title', label: 'Site name', placeholder: 'Site name', defaultValue: 'Sample Archaeological Site', required: true },
      { key: 'Location', label: 'Location', placeholder: 'Region, Country', defaultValue: 'Region' },
      { key: 'Culture', label: 'Culture / Civilization', placeholder: 'Civilization', defaultValue: 'Ancient' },
      { key: 'Built', label: 'Period / Built', placeholder: 'c. 1450', defaultValue: 'Antiquity' },
    ],
  },
  {
    id: 'info-dam',
    name: 'Infobox dam / power station',
    aliases: ['info/barragem', 'info/usina', 'infobox dam'],
    category: 'infobox',
    language: 'en',
    description: 'Energy and civil engineering infobox ({{Infobox dam}}) with river, installed capacity, height, and operator.',
    exampleSnippet: '{{Infobox dam|title=Itaipu Dam|Location=Paraná River (Brazil / Paraguay)|Opening date=1984|Installed capacity=14,000 MW|Height=196 m}}',
    params: [
      { key: 'title', label: 'Dam or plant name', placeholder: 'Dam name', defaultValue: 'Sample Dam', required: true },
      { key: 'Location', label: 'River / Location', placeholder: 'River, Country', defaultValue: 'River Valley' },
      { key: 'Opening date', label: 'Commissioned', placeholder: '1984', defaultValue: '1990' },
      { key: 'Installed capacity', label: 'Capacity (MW)', placeholder: '1,200 MW', defaultValue: '500 MW' },
    ],
  },
  {
    id: 'info-rocket',
    name: 'Infobox rocket',
    aliases: ['info/foguete', 'infobox rocket'],
    category: 'infobox',
    language: 'en',
    description: 'Launch vehicle infobox ({{Infobox rocket}}) with manufacturer, stages, payload to LEO, and flight status.',
    exampleSnippet: '{{Infobox rocket|title=Ariane 6|Manufacturer=ArianeGroup|Stages=2|Payload to LEO=21,650 kg|First flight=2024|Status=Active}}',
    params: [
      { key: 'title', label: 'Rocket name', placeholder: 'Rocket model', defaultValue: 'Sample Rocket', required: true },
      { key: 'Manufacturer', label: 'Manufacturer', placeholder: 'Aerospace Co.', defaultValue: 'Space Agency' },
      { key: 'Stages', label: 'Stages', placeholder: '2', defaultValue: '2' },
      { key: 'Payload to LEO', label: 'Payload to LEO', placeholder: '15,000 kg', defaultValue: '10,000 kg' },
    ],
  },
  {
    id: 'info-file-format',
    name: 'Infobox file format',
    aliases: ['info/formato arquivo', 'infobox file format'],
    category: 'infobox',
    language: 'en',
    description: 'Computing specification infobox ({{Infobox file format}}) with extension, MIME type, developer, and open standard status.',
    exampleSnippet: '{{Infobox file format|title=Portable Network Graphics|Extension=.png|MIME type=image/png|Developer=PNG Development Group|Standard=ISO/IEC 15948}}',
    params: [
      { key: 'title', label: 'Format name', placeholder: 'PNG / JSON / PDF', defaultValue: 'Sample Format', required: true },
      { key: 'Extension', label: 'File extension(s)', placeholder: '.png', defaultValue: '.dat' },
      { key: 'MIME type', label: 'MIME media type', placeholder: 'image/png', defaultValue: 'application/octet-stream' },
      { key: 'Standard', label: 'Standard / Spec', placeholder: 'ISO / RFC', defaultValue: 'Open specification' },
    ],
  },
  // --- Batch 7: Administrative & Bureaucrat Action Templates ---
  {
    id: 'rfa-request',
    name: 'Request for Adminship (RfA)',
    aliases: ['rfa', 'pedido de administracao', 'candidatura administrador'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat-tallied nomination and community voting banner for granting administrator (sysop) tools.',
    exampleSnippet: '{{RfA|candidate=Sample Editor|nominator=Community|status=Open|deadline=December 5, 2026}}',
    params: [
      { key: 'candidate', label: 'Candidate username', placeholder: 'Editor name', defaultValue: 'Sample Editor', required: true },
      { key: 'nominator', label: 'Nominator (optional)', placeholder: 'Self / Nominator', defaultValue: 'Self-nomination' },
      { key: 'status', label: 'Status (Open, Approved, Declined)', placeholder: 'Open', defaultValue: 'Open' },
      { key: 'deadline', label: 'Closing date', placeholder: 'December 5, 2026', defaultValue: '7 days' },
    ],
  },
  {
    id: 'rfb-request',
    name: 'Request for Bureaucracy (RfB)',
    aliases: ['rfb', 'pedido de burocrata', 'candidatura burocrata'],
    category: 'notices',
    language: 'en',
    description: 'Formal nomination banner for bureaucrat rights (granting user rights, bot flags, and closing RfA/RfB consensus).',
    exampleSnippet: '{{RfB|candidate=Sample Admin|status=Open|deadline=December 5, 2026}}',
    params: [
      { key: 'candidate', label: 'Candidate administrator', placeholder: 'Admin name', defaultValue: 'Sample Admin', required: true },
      { key: 'status', label: 'Status (Open, Approved, Declined)', placeholder: 'Open', defaultValue: 'Open' },
      { key: 'deadline', label: 'Closing date', placeholder: 'December 5, 2026', defaultValue: '7 days' },
    ],
  },
  {
    id: 'user-rights-granted',
    name: 'User Rights Granted',
    aliases: ['user rights', 'direitos atribuidos', 'estatuto atribuido'],
    category: 'notices',
    language: 'en',
    description: 'Official bureaucrat notice recording elevated user group permissions granted to an account (Sysop, Bureaucrat, Rollback, Autopatrolled, Bot).',
    exampleSnippet: '{{User rights|user=Sample Editor|group=Administrator (Sysop)|bureaucrat=Bureaucracy|date=November 2026}}',
    params: [
      { key: 'user', label: 'Recipient account', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'group', label: 'Granted user group / flag', placeholder: 'Sysop / Rollback / Autopatrolled', defaultValue: 'Autopatrolled', required: true },
      { key: 'bureaucrat', label: 'Granting bureaucrat', placeholder: 'Bureaucrat name', defaultValue: 'Bureaucracy' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'desysop-notice',
    name: 'User Rights Revoked (Desysop)',
    aliases: ['desysop', 'remocao de estatuto', 'direitos removidos'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat or steward action notice logging voluntary resignation or administrative removal of elevated privileges.',
    exampleSnippet: '{{Desysop|user=Sample Admin|group=Administrator|reason=Voluntary resignation or inactivity|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'user', label: 'Account', placeholder: 'Username', defaultValue: 'Sample Admin', required: true },
      { key: 'group', label: 'Removed group', placeholder: 'Administrator / Bureaucrat', defaultValue: 'Administrator' },
      { key: 'reason', label: 'Reason', placeholder: 'Voluntary resignation / Policy decision', defaultValue: 'Voluntary resignation or inactivity' },
      { key: 'bureaucrat', label: 'Bureaucrat / Steward', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'renamed-user',
    name: 'Renamed User',
    aliases: ['renamed user', 'usuario renomeado', 'conta renomeada'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat / Global Renamer record documenting that an account has been renamed.',
    exampleSnippet: '{{Renamed user|oldname=OldUsername|newname=NewUsername|bureaucrat=Bureaucracy|date=November 2026}}',
    params: [
      { key: 'oldname', label: 'Previous username', placeholder: 'OldUsername', defaultValue: 'OldUsername', required: true },
      { key: 'newname', label: 'New username', placeholder: 'NewUsername', defaultValue: 'NewUsername', required: true },
      { key: 'bureaucrat', label: 'Renamer / Bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'bot-approval',
    name: 'Bot Flag & Approval',
    aliases: ['bot', 'robo aprovado', 'estatuto de robo'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat bot approval notice identifying an automated bot account, its human operator, and approved tasks.',
    exampleSnippet: '{{Bot|operator=Sample Maintainer|purpose=Archival and broken-link tagging|status=Approved|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'operator', label: 'Bot operator', placeholder: 'Operator username', defaultValue: 'Maintainer', required: true },
      { key: 'purpose', label: 'Approved task', placeholder: 'Archive maintenance & formatting', defaultValue: 'Automated maintenance and link verification' },
      { key: 'status', label: 'Flag status (Approved, Trial, Inactive)', placeholder: 'Approved', defaultValue: 'Approved' },
      { key: 'bureaucrat', label: 'Approving bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'bureaucrat-decision',
    name: 'Bureaucrat Decision',
    aliases: ['bureaucrat decision', 'decisao burocrata', 'desfecho burocrata'],
    category: 'notices',
    language: 'en',
    description: 'Formal closing verdict by a bureaucrat summarizing consensus on RfA, RfB, bot flag, or rename proceedings.',
    exampleSnippet: '{{Bureaucrat decision|outcome=Consensus achieved — rights granted|bureaucrat=Bureaucracy|rationale=Strong community support with no unresolved policy concerns.|date=November 2026}}',
    params: [
      { key: 'outcome', label: 'Outcome', placeholder: 'Approved / No consensus / Declined', defaultValue: 'Approved by community consensus', required: true },
      { key: 'bureaucrat', label: 'Closing bureaucrat', placeholder: 'Bureaucrat name', defaultValue: 'Bureaucracy' },
      { key: 'rationale', label: 'Rationale', placeholder: 'Summary of consensus assessment...', defaultValue: 'Participation and policy alignment meet threshold requirements.' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'bureaucrat-tally',
    name: 'Bureaucrat Tally',
    aliases: ['bureaucrat tally', 'apuracao burocrata'],
    category: 'navigation',
    language: 'en',
    description: 'Compact bureaucrat vote-counting summary showing support, oppose, neutral counts, and percentage.',
    exampleSnippet: '{{Bureaucrat tally|support=24|oppose=3|neutral=2|result=88.9% support (Successful)}}',
    params: [
      { key: 'support', label: 'Support count', placeholder: '24', defaultValue: '10', required: true },
      { key: 'oppose', label: 'Oppose count', placeholder: '3', defaultValue: '0' },
      { key: 'neutral', label: 'Neutral count', placeholder: '2', defaultValue: '0' },
      { key: 'result', label: 'Calculated result', placeholder: 'Successful', defaultValue: 'Consensus met' },
    ],
  },
  {
    id: 'unblock-request',
    name: 'Unblock Request',
    aliases: ['unblock', 'pedido de desbloqueio'],
    category: 'notices',
    language: 'en',
    description: 'Talk-page box used by a blocked contributor to request administrative review and lifting of an account block.',
    exampleSnippet: '{{Unblock|reason=I understand the sourcing policy and will avoid promotional edits.|admin=Administration}}',
    params: [
      { key: 'reason', label: 'Appeal reason', placeholder: 'Explain why the block should be lifted...', defaultValue: 'I request administrative review of this block.', required: true },
      { key: 'admin', label: 'Reviewing admin (optional)', placeholder: 'Any uninvolved administrator', defaultValue: 'Uninvolved administrator' },
    ],
  },
  {
    id: 'unblock-reviewed',
    name: 'Unblock Reviewed',
    aliases: ['unblock reviewed', 'desbloqueio analisado'],
    category: 'notices',
    language: 'en',
    description: 'Administrator closing template for an unblock appeal, stating whether the block was lifted or upheld.',
    exampleSnippet: '{{Unblock reviewed|decision=Declined|admin=Administration|reason=Repeated policy violations without acknowledgment.}}',
    params: [
      { key: 'decision', label: 'Decision (Accepted or Declined)', placeholder: 'Declined', defaultValue: 'Declined', required: true },
      { key: 'admin', label: 'Reviewing administrator', placeholder: 'Admin name', defaultValue: 'Administration' },
      { key: 'reason', label: 'Administrative rationale', placeholder: 'Reason for decision...', defaultValue: 'Reviewed by uninvolved administrator.' },
    ],
  },
  {
    id: 'range-block',
    name: 'IP / Range Block',
    aliases: ['range block', 'bloqueio de faixa', 'anonblock'],
    category: 'notices',
    language: 'en',
    description: 'Administrative notice indicating a temporary CIDR range or shared-IP anonymous block.',
    exampleSnippet: '{{Range block|range=192.0.2.0/24|duration=72 hours|admin=Administration|reason=Persistent anonymous vandalism}}',
    params: [
      { key: 'range', label: 'IP or CIDR range', placeholder: '192.0.2.0/24', defaultValue: 'Shared IP range', required: true },
      { key: 'duration', label: 'Block duration', placeholder: '72 hours', defaultValue: '72 hours' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Reason', placeholder: 'Vandalism / Open proxy', defaultValue: 'Preventing repeated anonymous disruption.' },
    ],
  },
  {
    id: 'topic-ban',
    name: 'Topic / Interaction Ban',
    aliases: ['topic ban', 'restricao de topico', 'proibicao de edicao'],
    category: 'notices',
    language: 'en',
    description: 'Administrative or community sanction restricting an editor from a defined topic, article, or user interaction.',
    exampleSnippet: '{{Topic ban|user=Sample Editor|topic=Biographies of living persons|duration=6 months|authority=Administrators Noticeboard}}',
    params: [
      { key: 'user', label: 'Restricted account', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'topic', label: 'Restricted topic or scope', placeholder: 'Subject area / Page', defaultValue: 'Designated subject area', required: true },
      { key: 'duration', label: 'Duration', placeholder: 'Indefinite / 6 months', defaultValue: '6 months' },
      { key: 'authority', label: 'Enforcing authority', placeholder: 'Administrators / ArbCom', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'sockpuppet-notice',
    name: 'Sockpuppet Notice',
    aliases: ['sockpuppet', 'fantoche', 'spi'],
    category: 'notices',
    language: 'en',
    description: 'Administrative/CheckUser notice tagging an account confirmed or suspected as a sockpuppet of another user.',
    exampleSnippet: '{{Sockpuppet|master=ExampleMaster|status=Confirmed|checkuser=CheckUser Team}}',
    params: [
      { key: 'master', label: 'Sockmaster account', placeholder: 'Master username', defaultValue: 'MasterAccount', required: true },
      { key: 'status', label: 'Status (Confirmed, Suspected, Blocked)', placeholder: 'Confirmed', defaultValue: 'Confirmed' },
      { key: 'checkuser', label: 'Verifying officer (optional)', placeholder: 'CheckUser / Admin', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'checkuser-log',
    name: 'CheckUser Findings',
    aliases: ['checkuser', 'verificacao de contas'],
    category: 'notices',
    language: 'en',
    description: 'Formal CheckUser technical verification outcome box summarizing sockpuppetry investigation results.',
    exampleSnippet: '{{CheckUser|case=SPI Case #104|result=Confirmed technical match|checkuser=CheckUser Team|date=November 2026}}',
    params: [
      { key: 'case', label: 'Case reference', placeholder: 'SPI Case #104', defaultValue: 'Account Verification Case', required: true },
      { key: 'result', label: 'Technical finding', placeholder: 'Confirmed / Unlikely / Inconclusive', defaultValue: 'Confirmed', required: true },
      { key: 'checkuser', label: 'CheckUser officer', placeholder: 'CheckUser', defaultValue: 'CheckUser' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'oversight-notice',
    name: 'Revision Deletion / Oversight',
    aliases: ['oversight', 'supressao de revisao', 'revdel'],
    category: 'notices',
    language: 'en',
    description: 'Logs administrative revision deletion (RevDel) or Oversight suppression for privacy, defamation, or copyright removal.',
    exampleSnippet: '{{Oversight|revisions=2 revisions hidden|reason=Personal private information removed|officer=Oversight / Admin}}',
    params: [
      { key: 'revisions', label: 'Affected revisions', placeholder: 'Revisions #12–#14', defaultValue: 'Selected revisions', required: true },
      { key: 'reason', label: 'Suppression / RevDel basis', placeholder: 'Privacy / Legal / Copyright', defaultValue: 'Removed non-public personal information or severe policy violation.' },
      { key: 'officer', label: 'Admin / Oversighter', placeholder: 'Oversight', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'compromised-account',
    name: 'Compromised Account Lock',
    aliases: ['compromised', 'conta comprometida'],
    category: 'notices',
    language: 'en',
    description: 'Emergency administrative block notice protecting an account believed to be compromised until recovery is verified.',
    exampleSnippet: '{{Compromised|admin=Administration|date=November 2026}}',
    params: [
      { key: 'admin', label: 'Locking administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'pp-semi-protected',
    name: 'Pp-semi (Semi-protection)',
    aliases: ['pp semi', 'semiprotecao'],
    category: 'notices',
    language: 'en',
    description: 'Specific administrative protection badge indicating semi-protection against anonymous or newly registered edits.',
    exampleSnippet: '{{Pp-semi|duration=3 months|admin=Administration|reason=Persistent IP vandalism}}',
    params: [
      { key: 'duration', label: 'Duration', placeholder: '3 months / Indefinite', defaultValue: 'Indefinite' },
      { key: 'admin', label: 'Protecting administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Reason', placeholder: 'Persistent vandalism', defaultValue: 'Persistent disruption by unregistered or new accounts.' },
    ],
  },
  {
    id: 'pp-dispute',
    name: 'Pp-dispute (Full Protection)',
    aliases: ['pp dispute', 'protecao total'],
    category: 'notices',
    language: 'en',
    description: 'Full administrator protection banner applied during active edit wars while consensus is sought on the talk page.',
    exampleSnippet: '{{Pp-dispute|duration=1 week|admin=Administration}}',
    params: [
      { key: 'duration', label: 'Duration', placeholder: '1 week', defaultValue: '1 week' },
      { key: 'admin', label: 'Protecting administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'pp-move',
    name: 'Pp-move (Move Protection)',
    aliases: ['pp move', 'protecao contra movimentacao'],
    category: 'notices',
    language: 'en',
    description: 'Administrator move-protection badge preventing unauthorized title moves or page-move vandalism.',
    exampleSnippet: '{{Pp-move|reason=Preventing page-move vandalism|admin=Administration}}',
    params: [
      { key: 'reason', label: 'Reason', placeholder: 'Page-move vandalism', defaultValue: 'Title stabilized against unauthorized moves.' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'pp-create',
    name: 'Pp-create (Salted Title)',
    aliases: ['pp create', 'protecao contra criacao', 'salted'],
    category: 'notices',
    language: 'en',
    description: 'Administrative creation protection ("salted" page) blocking recreation of repeatedly deleted content.',
    exampleSnippet: '{{Pp-create|title=Sample Title|reason=Repeated recreation of deleted promotional page|admin=Administration}}',
    params: [
      { key: 'title', label: 'Protected title', placeholder: 'Page title', defaultValue: 'This title' },
      { key: 'reason', label: 'Reason', placeholder: 'Repeated recreation after deletion', defaultValue: 'Repeated recreation of previously deleted material.' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'pp-cascade',
    name: 'Pp-cascade (Cascade Protection)',
    aliases: ['pp cascade', 'protecao em cascata'],
    category: 'notices',
    language: 'en',
    description: 'Indicates that the page or template inherits full protection via cascading protection from a main portal.',
    exampleSnippet: '{{Pp-cascade|source=start|admin=Administration}}',
    params: [
      { key: 'source', label: 'Source protected page slug', placeholder: 'start', defaultValue: 'start' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'editnotice',
    name: 'Editnotice',
    aliases: ['editnotice', 'aviso de edicao'],
    category: 'notices',
    language: 'en',
    description: 'Administrative pre-edit guidance notice displayed for sensitive, high-traffic, or BLP-governed pages.',
    exampleSnippet: '{{Editnotice|title=Strict Sourcing Required|instruction=Do not add unverified claims without secondary citations.|admin=Administration}}',
    params: [
      { key: 'title', label: 'Editnotice heading', placeholder: 'Editorial Guidance', defaultValue: 'Administrative Editnotice', required: true },
      { key: 'instruction', label: 'Required editing rule', placeholder: 'Verify citations before saving...', defaultValue: 'Please ensure all edits include reliable independent citations.', required: true },
      { key: 'admin', label: 'Configured by', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'deletion-review',
    name: 'Deletion Review (DRV)',
    aliases: ['drv', 'revisao de eliminacao'],
    category: 'notices',
    language: 'en',
    description: 'Administrative review banner for appealing a contested deletion or requesting restoration (undeletion).',
    exampleSnippet: '{{DRV|page=sample-article|decision=Under administrative review|reason=New independent sources provided.}}',
    params: [
      { key: 'page', label: 'Target page slug', placeholder: 'sample-article', defaultValue: 'sample-article', required: true },
      { key: 'decision', label: 'Review status', placeholder: 'Under review / Endorse / Overturn', defaultValue: 'Under administrative review' },
      { key: 'reason', label: 'Appeal summary', placeholder: 'Grounds for review...', defaultValue: 'Evaluating closing consensus and newly presented sources.' },
    ],
  },
  {
    id: 'prod-deletion',
    name: 'Proposed Deletion (PROD / ESR)',
    aliases: ['prod', 'eliminacao semirrapida', 'esr'],
    category: 'notices',
    language: 'en',
    description: 'Proposed deletion (PROD / ESR) notice giving editors a 7-day window to resolve notability issues before deletion.',
    exampleSnippet: '{{Prod|reason=Lacks independent coverage establishing notability.|deadline=7 days|nominator=Editor}}',
    params: [
      { key: 'reason', label: 'Deletion rationale', placeholder: 'Explain why article should be deleted...', defaultValue: 'Does not demonstrate encyclopedic notability with independent sources.', required: true },
      { key: 'deadline', label: 'Grace period', placeholder: '7 days', defaultValue: '7 days' },
      { key: 'nominator', label: 'Nominator', placeholder: 'Editor', defaultValue: 'Editor' },
    ],
  },
  {
    id: 'afd-top',
    name: 'Deletion Debate Result (AfD Close)',
    aliases: ['afd top', 'resultado pe', 'encerramento administrativo'],
    category: 'notices',
    language: 'en',
    description: 'Formal administrator verdict banner summarizing the outcome of an Articles for Deletion (AfD / PE) consensus.',
    exampleSnippet: '{{AfD top|result=Keep|admin=Administration|rationale=Multiple reliable independent sources added during discussion.}}',
    params: [
      { key: 'result', label: 'Closing verdict (Keep, Delete, Redirect, Merge)', placeholder: 'Keep', defaultValue: 'Keep', required: true },
      { key: 'admin', label: 'Closing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'rationale', label: 'Closing rationale', placeholder: 'Summary of consensus...', defaultValue: 'Decision reflects policy-based arguments in the deletion discussion.' },
    ],
  },
  {
    id: 'speedy-declined',
    name: 'Speedy Deletion Declined',
    aliases: ['speedy declined', 'er recusada'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice recording why a speedy deletion nomination did not meet strict speedy criteria.',
    exampleSnippet: '{{Speedy declined|reason=Topic asserts plausible significance; use AfD if contested.|admin=Administration}}',
    params: [
      { key: 'reason', label: 'Decline reason', placeholder: 'Does not meet speedy criterion...', defaultValue: 'Criterion not met; consider standard discussion instead.', required: true },
      { key: 'admin', label: 'Reviewing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'ani-notice',
    name: 'Administrators Noticeboard Alert (ANI)',
    aliases: ['ani notice', 'notificacao an', 'pedidos a administradores'],
    category: 'notices',
    language: 'en',
    description: 'Formal talk-page notification informing an editor that a report involving them was opened at the Administrators Noticeboard.',
    exampleSnippet: '{{ANI-notice|section=Edit warring on Sample Page|initiator=Reporter|thread=administrators-noticeboard}}',
    params: [
      { key: 'section', label: 'Noticeboard section title', placeholder: 'Incident heading', defaultValue: 'Administrative incident review', required: true },
      { key: 'initiator', label: 'Filing user', placeholder: 'Username', defaultValue: 'Collaborator' },
      { key: 'thread', label: 'Noticeboard page slug', placeholder: 'start', defaultValue: 'start' },
    ],
  },
  {
    id: 'uw-3rr',
    name: 'Uw-3rr (Edit Warring Warning)',
    aliases: ['uw 3rr', 'aviso guerra de edicoes'],
    category: 'notices',
    language: 'en',
    description: 'Administrative warning against edit warring and exceeding the Three-Revert Rule on disputed content.',
    exampleSnippet: '{{Uw-3rr|page=start|admin=Administration}}',
    params: [
      { key: 'page', label: 'Affected page slug', placeholder: 'start', defaultValue: 'start' },
      { key: 'admin', label: 'Issuing administrator (optional)', placeholder: 'Administration', defaultValue: '' },
    ],
  },
  {
    id: 'arbcom-notice',
    name: 'Arbitration Committee Notice',
    aliases: ['arbcom', 'comite de arbitragem', 'sancao arbitral'],
    category: 'notices',
    language: 'en',
    description: 'Formal Arbitration Committee notice documenting binding remedies, discretionary sanctions, or case rulings.',
    exampleSnippet: '{{ArbCom|case=Dispute Case 2026-01|sanction=1RR discretionary restriction active|authority=Arbitration Committee}}',
    params: [
      { key: 'case', label: 'Arbitration case', placeholder: 'Case title', defaultValue: 'Arbitration Case', required: true },
      { key: 'sanction', label: 'Active remedy / sanction', placeholder: '1RR / Topic restriction', defaultValue: 'Discretionary administrative sanctions apply to this topic.', required: true },
      { key: 'authority', label: 'Issuing body', placeholder: 'Arbitration Committee', defaultValue: 'Arbitration Committee' },
    ],
  },
  {
    id: 'user-role-badge',
    name: 'Admin / Bureaucrat Role Badge',
    aliases: ['admin userbox', 'sysop', 'bureaucrat', 'steward', 'burocrata', 'eliminador', 'reversor', 'autorrevisor'],
    category: 'navigation',
    language: 'en',
    description: 'Credential box for userpages identifying formal wiki roles (Administrator, Bureaucrat, Steward, CheckUser, Eliminator, Rollbacker).',
    exampleSnippet: '{{Bureaucrat|user=Sample Admin|since=2025|scope=User rights, bot flags & consensus closing}}',
    params: [
      { key: 'role', label: 'Role title (optional)', placeholder: 'Administrator / Bureaucrat', defaultValue: '' },
      { key: 'user', label: 'Account name (optional)', placeholder: 'Username', defaultValue: '' },
      { key: 'since', label: 'Active since', placeholder: '2026', defaultValue: '2026' },
      { key: 'scope', label: 'Scope / mandate', placeholder: 'Governance & maintenance', defaultValue: 'Administrative & editorial governance' },
    ],
  },
  {
    id: 'interface-admin',
    name: 'Interface Administrator Notice',
    aliases: ['interface admin', 'administrador de interface'],
    category: 'notices',
    language: 'en',
    description: 'System-level notice identifying protected CSS, JavaScript, or UI configuration managed by an Interface Administrator.',
    exampleSnippet: '{{Interface admin|component=Sitewide CSS / Gadget|admin=Interface Admin|note=Verify styling in staging before deploying changes.}}',
    params: [
      { key: 'component', label: 'System component', placeholder: 'Common.css / Gadget', defaultValue: 'Sitewide interface resource', required: true },
      { key: 'admin', label: 'Interface administrator', placeholder: 'Interface Admin', defaultValue: 'Interface Administrator' },
      { key: 'note', label: 'Technical warning', placeholder: 'Impact note...', defaultValue: 'Modifications affect all readers and editors across the wiki.' },
    ],
  },
  {
    id: 'admin-action-log',
    name: 'Administrative Action Log',
    aliases: ['admin action', 'acao administrativa'],
    category: 'navigation',
    language: 'en',
    description: 'Structured summary card documenting a completed administrative or bureaucrat log entry (protect, delete, rename, rights).',
    exampleSnippet: '{{Admin action|action=Page protection & history review|target=start|admin=Administration|reason=Stabilized after edit dispute|date=November 2026}}',
    params: [
      { key: 'action', label: 'Action performed', placeholder: 'Protection / Deletion / User rights', defaultValue: 'Administrative action', required: true },
      { key: 'target', label: 'Target page or user', placeholder: 'start', defaultValue: 'start', required: true },
      { key: 'admin', label: 'Executing officer', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Log summary', placeholder: 'Policy rationale...', defaultValue: 'Executed per wiki governance policy.' },
      { key: 'date', label: 'Timestamp (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  // --- Batch 8: Extended Administrative, Bureaucrat, Steward, Protection & Moderation Templates ---
  {
    id: 'global-lock',
    name: 'Global Lock (Steward Action)',
    aliases: ['global lock', 'bloqueio global', 'steward action'],
    category: 'notices',
    language: 'en',
    description: 'Steward notice indicating a cross-wiki global lock placed on an account due to cross-project abuse or compromise.',
    exampleSnippet: '{{Global lock|user=ExampleUser|reason=Cross-wiki spam and disruption|steward=Steward Team|date=November 2026}}',
    params: [
      { key: 'user', label: 'Locked account', placeholder: 'Username', defaultValue: 'ExampleUser', required: true },
      { key: 'reason', label: 'Reason', placeholder: 'Cross-wiki abuse / Compromised', defaultValue: 'Cross-wiki policy violations or account security lock.', required: true },
      { key: 'steward', label: 'Acting steward', placeholder: 'Steward Team', defaultValue: 'Steward' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'sul-conflict',
    name: 'SUL / Unified Login Notice',
    aliases: ['sul', 'conta global', 'usurp'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat / Steward notice documenting Single User Login (SUL) unification or account rename conflict resolution.',
    exampleSnippet: '{{SUL|user=Sample Editor|homewiki=pt.wiki|status=Unified globally|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'user', label: 'Global account name', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'homewiki', label: 'Home wiki', placeholder: 'Main project', defaultValue: 'Primary Wiki' },
      { key: 'status', label: 'Unification status', placeholder: 'Unified / Migrated', defaultValue: 'Unified globally' },
      { key: 'bureaucrat', label: 'Officer', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'usurp-request',
    name: 'Account Usurpation Request',
    aliases: ['usurp request', 'pedido de usurpacao'],
    category: 'notices',
    language: 'en',
    description: 'Formal bureaucrat request to usurp an inactive zero-edit username on behalf of an active contributor.',
    exampleSnippet: '{{Usurp request|target=DesiredName|requester=CurrentName|status=Pending bureaucrat review}}',
    params: [
      { key: 'target', label: 'Target inactive username', placeholder: 'DesiredName', defaultValue: 'DesiredName', required: true },
      { key: 'requester', label: 'Requesting contributor', placeholder: 'CurrentName', defaultValue: 'CurrentName', required: true },
      { key: 'status', label: 'Review status', placeholder: 'Pending / Approved / Declined', defaultValue: 'Pending bureaucrat review' },
    ],
  },
  {
    id: 'perm-request',
    name: 'Permissions Request (PermReq)',
    aliases: ['permreq', 'pedido de estatuto', 'pedido de permissao'],
    category: 'notices',
    language: 'en',
    description: 'Request banner for non-admin user rights (Autopatrolled, Rollbacker, Reviewer, File Mover, Template Editor, Event Coordinator).',
    exampleSnippet: '{{PermReq|user=Sample Editor|right=Rollback & Autopatrolled|status=Pending|reviewer=Administration}}',
    params: [
      { key: 'user', label: 'Applicant username', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'right', label: 'Requested permission', placeholder: 'Autopatrolled / Rollback / Template Editor', defaultValue: 'Autopatrolled', required: true },
      { key: 'status', label: 'Status (Pending, Done, Declined)', placeholder: 'Pending', defaultValue: 'Pending' },
      { key: 'reviewer', label: 'Reviewing admin / bureaucrat', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'specialized-right-badge',
    name: 'Specialized Permission Badge',
    aliases: ['template editor', 'file mover', 'event coordinator', 'massmessage sender', 'editor de predefinicoes', 'movedor de arquivos'],
    category: 'navigation',
    language: 'en',
    description: 'Userpage credential box for specialized administrative/bureaucrat-assigned permissions (Template Editor, File Mover, MassMessage Sender, Event Coordinator).',
    exampleSnippet: '{{Template editor|user=Sample Editor|since=2026|scope=Protected templates & Lua/CSS styling}}',
    params: [
      { key: 'user', label: 'Account name (optional)', placeholder: 'Username', defaultValue: '' },
      { key: 'right', label: 'Permission title (optional)', placeholder: 'Template Editor', defaultValue: '' },
      { key: 'since', label: 'Granted since', placeholder: '2026', defaultValue: '2026' },
      { key: 'scope', label: 'Authorized scope', placeholder: 'Protected templates & modules', defaultValue: 'Authorized technical maintenance' },
    ],
  },
  {
    id: 'bureaucrat-clerk',
    name: 'Bureaucrat / Clerk Note',
    aliases: ['bureaucrat note', 'nota burocrata', 'clerk note'],
    category: 'navigation',
    language: 'en',
    description: 'Procedural note added by a bureaucrat or clerk in RfA, RfB, BRFA, or ArbCom proceedings (quorum check, voter eligibility, or scope clarification).',
    exampleSnippet: '{{Bureaucrat note|note=Duplicate vote struck; quorum threshold verified.|clerk=Bureaucracy}}',
    params: [
      { key: 'note', label: 'Procedural note', placeholder: 'Clerk or bureaucrat observation...', defaultValue: 'Procedural verification completed.', required: true },
      { key: 'clerk', label: 'Bureaucrat / Clerk', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'snow-close',
    name: 'Snowball Close (WP:SNOW)',
    aliases: ['snow', 'bola de neve', 'encerramento rapido'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat or administrator early closure under the Snowball Clause when consensus is unmistakably unanimous.',
    exampleSnippet: '{{SNOW|outcome=Withdrawn / Closed early as unsuccessful|admin=Bureaucracy|reason=Overwhelming consensus against proposal within 48 hours.}}',
    params: [
      { key: 'outcome', label: 'Early close outcome', placeholder: 'Closed early (Unsuccessful / Keep)', defaultValue: 'Closed early under Snowball Clause', required: true },
      { key: 'admin', label: 'Closing admin / bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
      { key: 'reason', label: 'Rationale', placeholder: 'Unambiguous consensus...', defaultValue: 'Outcome is clear beyond reasonable doubt without prolonging debate.' },
    ],
  },
  {
    id: 'withdrawn-nom',
    name: 'Withdrawn Nomination',
    aliases: ['withdrawn', 'retirado', 'pedido retirado'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat/admin closing tag when a candidate or nominator voluntarily withdraws an RfA, RfB, BRFA, or deletion request.',
    exampleSnippet: '{{Withdrawn|by=Candidate|date=November 2026|note=Nomination withdrawn voluntarily prior to close.}}',
    params: [
      { key: 'by', label: 'Withdrawn by', placeholder: 'Candidate / Nominator', defaultValue: 'Nominator' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
      { key: 'note', label: 'Note (optional)', placeholder: 'Additional context...', defaultValue: 'Discussion closed as voluntarily withdrawn.' },
    ],
  },
  {
    id: 'extended-discussion',
    name: 'Extended Consensus Period',
    aliases: ['extended', 'prorrogacao', 'prorrogado'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat/administrator extension notice prolonging a voting or RfC/RfA/AfD period due to low participation or narrow margin.',
    exampleSnippet: '{{Extended|duration=7 additional days|reason=Marginal support requiring broader community input.|officer=Bureaucracy}}',
    params: [
      { key: 'duration', label: 'Extension length', placeholder: '7 days', defaultValue: '7 days', required: true },
      { key: 'reason', label: 'Reason for extension', placeholder: 'Low turnout or narrow margin...', defaultValue: 'Extended to allow fuller community participation before final close.' },
      { key: 'officer', label: 'Admin / Bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'bot-trial',
    name: 'Bot Trial Authorization (BRFA)',
    aliases: ['bot trial', 'teste de robo', 'brfa'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat / Bot Approvals Group (BAG) authorization for a limited-edit supervised bot trial.',
    exampleSnippet: '{{Bot trial|operator=Maintainer|edits=50 edits|duration=7 days|task=Archival and dead-link tagging|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'operator', label: 'Bot operator', placeholder: 'Username', defaultValue: 'Maintainer', required: true },
      { key: 'edits', label: 'Authorized edit cap', placeholder: '50 edits', defaultValue: '50 edits' },
      { key: 'duration', label: 'Trial window', placeholder: '7 days', defaultValue: '7 days' },
      { key: 'task', label: 'Task scope', placeholder: 'Link maintenance...', defaultValue: 'Supervised automated edits' },
      { key: 'bureaucrat', label: 'Approving officer', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'bot-deflagged',
    name: 'Bot Flag Revoked',
    aliases: ['bot revoked', 'remocao de robo', 'deflagged'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat notice logging the revocation of an automated bot flag due to inactivity, policy breach, or operator request.',
    exampleSnippet: '{{Bot revoked|bot=OldMaintenanceBot|reason=Inactive for over 24 months|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'bot', label: 'Bot account', placeholder: 'BotName', defaultValue: 'SampleBot', required: true },
      { key: 'reason', label: 'Reason for deflagging', placeholder: 'Inactivity / Malfunction / Request', defaultValue: 'Extended inactivity or operator retirement.' },
      { key: 'bureaucrat', label: 'Bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'emergency-desysop',
    name: 'Emergency Desysop',
    aliases: ['emergency desysop', 'desnomeacao emergencial'],
    category: 'notices',
    language: 'en',
    description: 'Urgent Steward/Bureaucrat action notice suspending elevated administrative rights pending security or arbitration review.',
    exampleSnippet: '{{Emergency desysop|user=Sample Admin|reason=Suspected account compromise or severe tool misuse|authority=Steward / Bureaucracy}}',
    params: [
      { key: 'user', label: 'Account', placeholder: 'Admin username', defaultValue: 'Sample Admin', required: true },
      { key: 'reason', label: 'Emergency grounds', placeholder: 'Security or policy emergency...', defaultValue: 'Tools suspended pending urgent verification.' },
      { key: 'authority', label: 'Acting authority', placeholder: 'Steward / ArbCom', defaultValue: 'Steward / Bureaucracy' },
    ],
  },
  {
    id: 'pp-extended',
    name: 'Pp-extended (Extended Confirmed)',
    aliases: ['pp extended', 'protecao estendida', 'ecp'],
    category: 'notices',
    language: 'en',
    description: 'Extended-confirmed protection banner restricting edits to experienced editors (30 days / 500 edits) or administrators.',
    exampleSnippet: '{{Pp-extended|duration=Indefinite|admin=Administration|reason=Arbitration discretionary protection}}',
    params: [
      { key: 'duration', label: 'Duration', placeholder: 'Indefinite / 6 months', defaultValue: 'Indefinite' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Reason', placeholder: 'Discretionary sanction / Disruption', defaultValue: 'Extended-confirmed protection active.' },
    ],
  },
  {
    id: 'pp-template',
    name: 'Pp-template (Template Protection)',
    aliases: ['pp template', 'protecao de predefinicao'],
    category: 'notices',
    language: 'en',
    description: 'High-risk template protection banner restricting changes to Administrators and Template Editors.',
    exampleSnippet: '{{Pp-template|admin=Administration|reason=High-visibility transcluded template}}',
    params: [
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Protection reason', placeholder: 'High transclusion risk', defaultValue: 'Protected to prevent accidental breakage across transcluding pages.' },
    ],
  },
  {
    id: 'pp-pc',
    name: 'Pp-pc (Pending Changes Protection)',
    aliases: ['pp pc', 'alteracoes pendentes', 'revisao pendente'],
    category: 'notices',
    language: 'en',
    description: 'Pending Changes / FlaggedRevs protection notice requiring reviewer or admin approval before unregistered edits appear.',
    exampleSnippet: '{{Pp-pc|level=Level 1|admin=Administration|reason=Frequent anonymous vandalism on BLP}}',
    params: [
      { key: 'level', label: 'Review level', placeholder: 'Level 1 / Level 2', defaultValue: 'Level 1' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Reason', placeholder: 'Vandalism mitigation', defaultValue: 'Pending edits require reviewer verification before publication.' },
    ],
  },
  {
    id: 'wmf-office',
    name: 'Office / Legal Action Notice',
    aliases: ['wmf legal', 'office action', 'acao legal'],
    category: 'notices',
    language: 'en',
    description: 'Formal legal/office action banner indicating content removal or lock executed under legal compliance or platform authority.',
    exampleSnippet: '{{Office action|ticket=LEGAL-2026-09|action=Content removed & page locked|date=November 2026}}',
    params: [
      { key: 'ticket', label: 'Reference / Ticket ID', placeholder: 'LEGAL-2026-09', defaultValue: 'Office Compliance Ticket', required: true },
      { key: 'action', label: 'Action taken', placeholder: 'Content removed / Protected', defaultValue: 'Administrative office protection active.' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'abuse-filter',
    name: 'Edit Filter / AbuseFilter Notice',
    aliases: ['abusefilter', 'filtro de edicoes', 'edit filter'],
    category: 'notices',
    language: 'en',
    description: 'Administrative notice documenting an automated Edit Filter rule, action (tag/warn/disallow), or false-positive report.',
    exampleSnippet: '{{Edit filter|filter=#42 (Mass Blank Filter)|action=Disallow & Tag|maintainer=Edit Filter Manager}}',
    params: [
      { key: 'filter', label: 'Filter ID / Name', placeholder: '#42 (Anti-Spam)', defaultValue: 'Automated Edit Filter', required: true },
      { key: 'action', label: 'Filter action (Log, Tag, Warn, Disallow)', placeholder: 'Warn & Tag', defaultValue: 'Warn & Tag' },
      { key: 'maintainer', label: 'Filter manager', placeholder: 'Edit Filter Manager', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'blacklist-notice',
    name: 'Spam / Title Blacklist Notice',
    aliases: ['blacklist', 'lista negra', 'title blacklist'],
    category: 'notices',
    language: 'en',
    description: 'Administrative notice documenting a domain or title pattern blocked by the local/global SpamBlacklist or TitleBlacklist.',
    exampleSnippet: '{{Blacklist|entry=spam-example.invalid|scope=SpamBlacklist (Global)|admin=Administration}}',
    params: [
      { key: 'entry', label: 'Blocked pattern or domain', placeholder: 'example.invalid', defaultValue: 'Pattern entry', required: true },
      { key: 'scope', label: 'Blacklist scope', placeholder: 'SpamBlacklist / TitleBlacklist', defaultValue: 'SpamBlacklist' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'nuke-action',
    name: 'Mass Deletion Log (Nuke)',
    aliases: ['nuke', 'eliminacao em massa'],
    category: 'notices',
    language: 'en',
    description: 'Administrator log banner recording batch deletion (Special:Nuke) of mass-created spam or vandalism pages.',
    exampleSnippet: '{{Nuke|user=SpamAccount|count=18 pages|admin=Administration|reason=Automated cross-namespace spam creation}}',
    params: [
      { key: 'user', label: 'Target creator account', placeholder: 'SpamAccount', defaultValue: 'TargetAccount', required: true },
      { key: 'count', label: 'Deleted count', placeholder: '18 pages', defaultValue: 'Multiple pages' },
      { key: 'admin', label: 'Executing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Rationale', placeholder: 'Mass spam / vandalism flood', defaultValue: 'Batch removal of mass-created policy-violating pages.' },
    ],
  },
  {
    id: 'import-log',
    name: 'Transwiki Import Attribution',
    aliases: ['imported', 'importado', 'historico importado'],
    category: 'navigation',
    language: 'en',
    description: 'Administrator Special:Import attribution banner confirming revision history was imported from another MediaWiki project.',
    exampleSnippet: '{{Imported|source=en.wikipedia.org/wiki/Example|admin=Administration|date=November 2026}}',
    params: [
      { key: 'source', label: 'Source wiki / page', placeholder: 'Source wiki URL or title', defaultValue: 'External MediaWiki source', required: true },
      { key: 'admin', label: 'Importing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'date', label: 'Import date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'undeleted-page',
    name: 'Page Restored (Undeleted)',
    aliases: ['undeleted', 'restaurado', 'pagina restaurada'],
    category: 'notices',
    language: 'en',
    description: 'Administrator log notice confirming a deleted entry was restored to mainspace or draft space following review.',
    exampleSnippet: '{{Undeleted|reason=Restored per Deletion Review consensus with new sources.|admin=Administration|date=November 2026}}',
    params: [
      { key: 'reason', label: 'Restoration rationale', placeholder: 'DRV consensus / Refund...', defaultValue: 'Restored by administrator following review.', required: true },
      { key: 'admin', label: 'Restoring administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'draftified',
    name: 'Moved to Draft (Draftified)',
    aliases: ['draftified', 'movido para rascunho'],
    category: 'notices',
    language: 'en',
    description: 'Administrative/reviewer notice explaining an immature article was moved out of mainspace into Draft space for improvement.',
    exampleSnippet: '{{Draftified|from=Sample Article|admin=Administration|reason=Needs independent secondary sources before mainspace publication.}}',
    params: [
      { key: 'from', label: 'Original mainspace title', placeholder: 'Article title', defaultValue: 'Mainspace entry', required: true },
      { key: 'admin', label: 'Reviewer / Admin', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Improvement guidance', placeholder: 'Add independent citations...', defaultValue: 'Moved to draft incubation until notability and sourcing standards are met.' },
    ],
  },
  {
    id: 'histmerge-done',
    name: 'History Merge Completed',
    aliases: ['histmerge done', 'fusao de historico concluida'],
    category: 'navigation',
    language: 'en',
    description: 'Administrator confirmation notice stating that cut-and-paste page histories were merged to preserve attribution.',
    exampleSnippet: '{{Histmerge done|source=old-duplicate|target=start|admin=Administration}}',
    params: [
      { key: 'source', label: 'Merged source slug', placeholder: 'old-slug', defaultValue: 'source-page', required: true },
      { key: 'target', label: 'Target article slug', placeholder: 'start', defaultValue: 'start', required: true },
      { key: 'admin', label: 'Executing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'rfd-notice',
    name: 'Redirects for Discussion (RfD)',
    aliases: ['rfd', 'eliminacao de redirecionamento'],
    category: 'notices',
    language: 'en',
    description: 'Nomination banner for Redirects for Discussion (RfD) to delete, retarget, or disambiguate a contested redirect.',
    exampleSnippet: '{{RfD|target=start|reason=Ambiguous acronym redirect causes reader confusion.|nominator=Editor}}',
    params: [
      { key: 'target', label: 'Current redirect target', placeholder: 'start', defaultValue: 'start', required: true },
      { key: 'reason', label: 'Discussion reason', placeholder: 'Implausible typo / Ambiguous...', defaultValue: 'Evaluate whether this redirect should be kept, retargeted, or deleted.' },
      { key: 'nominator', label: 'Nominator', placeholder: 'Editor', defaultValue: 'Editor' },
    ],
  },
  {
    id: 'ffd-notice',
    name: 'Files for Discussion (FfD)',
    aliases: ['ffd', 'eliminacao de arquivo'],
    category: 'notices',
    language: 'en',
    description: 'Nomination banner for Files for Discussion (FfD) evaluating licensing, fair-use compliance, or orphan status of media.',
    exampleSnippet: '{{FfD|file=ExampleDiagram.png|reason=Unused non-free media lacking fair-use rationale.|nominator=Editor}}',
    params: [
      { key: 'file', label: 'File name', placeholder: 'Image.png', defaultValue: 'MediaFile', required: true },
      { key: 'reason', label: 'Nomination reason', placeholder: 'License / Orphan / Redundant...', defaultValue: 'Reviewing licensing compliance and encyclopedic usage.' },
      { key: 'nominator', label: 'Nominator', placeholder: 'Editor', defaultValue: 'Editor' },
    ],
  },
  {
    id: 'cfd-notice',
    name: 'Categories for Discussion (CfD)',
    aliases: ['cfd', 'eliminacao de categoria'],
    category: 'notices',
    language: 'en',
    description: 'Nomination banner for Categories for Discussion (CfD) proposing to rename, merge, split, or delete a category.',
    exampleSnippet: '{{CfD|category=Sample Category|proposal=Rename / Merge|reason=Standardize category naming convention.}}',
    params: [
      { key: 'category', label: 'Category name', placeholder: 'Category name', defaultValue: 'Target Category', required: true },
      { key: 'proposal', label: 'Proposed action', placeholder: 'Rename / Merge / Delete', defaultValue: 'Rename / Merge' },
      { key: 'reason', label: 'Rationale', placeholder: 'Taxonomy alignment...', defaultValue: 'Aligning category taxonomy with wiki conventions.' },
    ],
  },
  {
    id: 'tfd-notice',
    name: 'Templates for Discussion (TfD)',
    aliases: ['tfd', 'eliminacao de predefinicao'],
    category: 'notices',
    language: 'en',
    description: 'Nomination banner for Templates for Discussion (TfD) proposing to merge, orphan, or delete a template.',
    exampleSnippet: '{{TfD|template=Template:OldBox|proposal=Merge with {{Notice}}|reason=Redundant functionality.}}',
    params: [
      { key: 'template', label: 'Template name', placeholder: 'Template:Name', defaultValue: 'Template', required: true },
      { key: 'proposal', label: 'Proposed outcome', placeholder: 'Merge / Delete / Substitute', defaultValue: 'Merge / Delete' },
      { key: 'reason', label: 'Rationale', placeholder: 'Redundant or unused...', defaultValue: 'Evaluating redundancy and maintainability.' },
    ],
  },
  {
    id: 'mfd-notice',
    name: 'Miscellany for Deletion (MfD)',
    aliases: ['mfd', 'eliminacao diversa'],
    category: 'notices',
    language: 'en',
    description: 'Nomination banner for Miscellany for Deletion (MfD) covering project pages, userpages, drafts, or portals.',
    exampleSnippet: '{{MfD|page=Draft:Old Proposal|reason=Stale draft outside active project scope.|nominator=Editor}}',
    params: [
      { key: 'page', label: 'Page title', placeholder: 'Project or user page', defaultValue: 'Project Page', required: true },
      { key: 'reason', label: 'Nomination rationale', placeholder: 'Stale / Out of scope...', defaultValue: 'Reviewing retention of non-article project page.' },
      { key: 'nominator', label: 'Nominator', placeholder: 'Editor', defaultValue: 'Editor' },
    ],
  },
  {
    id: 'community-ban',
    name: 'Community Ban / Indefinite Exclusion',
    aliases: ['community ban', 'banimento comunitario', 'indefblock'],
    category: 'notices',
    language: 'en',
    description: 'Formal administrative/community ban notice recording permanent exclusion of an account by community or ArbCom consensus.',
    exampleSnippet: '{{Community ban|user=ExampleUser|consensus=Administrators Noticeboard consensus|admin=Administration}}',
    params: [
      { key: 'user', label: 'Banned account', placeholder: 'Username', defaultValue: 'ExampleUser', required: true },
      { key: 'consensus', label: 'Banning authority / consensus', placeholder: 'Community / ArbCom', defaultValue: 'Community Consensus' },
      { key: 'admin', label: 'Recording administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'partial-block',
    name: 'Partial Block Notice',
    aliases: ['partial block', 'bloqueio parcial'],
    category: 'notices',
    language: 'en',
    description: 'MediaWiki Partial Block notice restricting an editor only from specific articles, categories, or namespaces.',
    exampleSnippet: '{{Partial block|scope=Article & Talk: Sample Dispute|duration=3 months|admin=Administration|reason=Persistent edit warring in this topic}}',
    params: [
      { key: 'scope', label: 'Blocked pages / namespaces', placeholder: 'Specific pages or namespaces', defaultValue: 'Designated pages', required: true },
      { key: 'duration', label: 'Duration', placeholder: '3 months', defaultValue: '1 month' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Reason', placeholder: 'Localized disruption...', defaultValue: 'Targeted partial block while full site editing remains permitted.' },
    ],
  },
  {
    id: 'tp-revoked',
    name: 'Talk Page / Email Access Revoked',
    aliases: ['talk page access revoked', 'acesso discussao revogado', 'email revoked'],
    category: 'notices',
    language: 'en',
    description: 'Administrative notice indicating that a blocked user’s talk page or Special:EmailUser access was revoked due to abuse.',
    exampleSnippet: '{{Talk page access revoked|admin=Administration|reason=Continued personal attacks during block appeal}}',
    params: [
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Reason for revocation', placeholder: 'Abuse of unblock appeals...', defaultValue: 'Talk page / email access disabled due to continued abuse while blocked.' },
    ],
  },
  {
    id: 'proxy-block',
    name: 'Open Proxy / VPN Block',
    aliases: ['blocked proxy', 'proxy aberto', 'vpn block'],
    category: 'notices',
    language: 'en',
    description: 'Administrative block banner for open proxies, anonymous VPN exit nodes, or colocation web hosts.',
    exampleSnippet: '{{Blocked proxy|ip=203.0.113.45|duration=2 years|admin=Administration}}',
    params: [
      { key: 'ip', label: 'IP or range', placeholder: '203.0.113.45', defaultValue: 'Proxy / Host IP', required: true },
      { key: 'duration', label: 'Duration', placeholder: '2 years', defaultValue: '1 year' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'username-block',
    name: 'Promotional / Policy Username Block',
    aliases: ['username blocked', 'nome improprio', 'softblock'],
    category: 'notices',
    language: 'en',
    description: 'Soft administrative block notice requiring an editor to register or rename away from a promotional or shared username.',
    exampleSnippet: '{{Username blocked|username=ExampleBrandOfficial|admin=Administration}}',
    params: [
      { key: 'username', label: 'Blocked username', placeholder: 'CompanyOfficial', defaultValue: 'This username', required: true },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'one-revert-rule',
    name: '1RR Discretionary Restriction',
    aliases: ['1rr', 'uma reversao', 'ds 1rr'],
    category: 'notices',
    language: 'en',
    description: 'Discretionary administrative sanction restricting all editors on a contentious article to a single revert per 24 hours.',
    exampleSnippet: '{{1RR|page=start|authority=Administration / ArbCom|duration=Indefinite}}',
    params: [
      { key: 'page', label: 'Restricted page slug', placeholder: 'start', defaultValue: 'start' },
      { key: 'authority', label: 'Imposing authority', placeholder: 'Administration / ArbCom', defaultValue: 'Administration' },
      { key: 'duration', label: 'Duration', placeholder: 'Indefinite / 6 months', defaultValue: 'Indefinite' },
    ],
  },
  {
    id: 'copyvio-revdel',
    name: 'Copyvio History Revision Deletion',
    aliases: ['copyvio revdel', 'limpeza vda'],
    category: 'notices',
    language: 'en',
    description: 'Administrator request/log banner for stripping copyrighted text from old page revisions via Revision Deletion.',
    exampleSnippet: '{{Copyvio-revdel|revisions=Revisions #4–#9|source=External published article|admin=Administration}}',
    params: [
      { key: 'revisions', label: 'Affected revisions', placeholder: 'Revisions #4–#9', defaultValue: 'Specified revisions', required: true },
      { key: 'source', label: 'Infringing source URL or work', placeholder: 'Original source', defaultValue: 'External copyrighted work' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'suppress-user',
    name: 'Suppressed / Hidden Username (HideUser)',
    aliases: ['suppressed', 'usuario ocultado', 'hideuser'],
    category: 'notices',
    language: 'en',
    description: 'Oversight / Steward action notice documenting suppression (hideuser) of an abusive, doxxing, or defamatory username.',
    exampleSnippet: '{{Suppressed|reason=Account name contained private personal information|officer=Oversight / Steward}}',
    params: [
      { key: 'reason', label: 'Suppression basis', placeholder: 'Privacy / Severe policy violation', defaultValue: 'Username suppressed from public logs under Oversight policy.' },
      { key: 'officer', label: 'Oversighter / Steward', placeholder: 'Oversight / Steward', defaultValue: 'Oversight' },
    ],
  },
  // --- Batch 9: Specialized Bureaucrat, Steward, CheckUser, Arbitration & Admin Tools ---
  {
    id: 'global-sysop',
    name: 'Global Sysop / Rollbacker Action',
    aliases: ['global sysop', 'administrador global', 'global rollback'],
    category: 'notices',
    language: 'en',
    description: 'Cross-wiki maintenance notice recording an action performed by a Global Sysop or Global Rollbacker.',
    exampleSnippet: '{{Global sysop|user=GlobalMaintainer|action=Cross-wiki spam cleanup & block|wiki=Local Wiki}}',
    params: [
      { key: 'user', label: 'Global Sysop / Rollbacker', placeholder: 'Username', defaultValue: 'Global Sysop', required: true },
      { key: 'action', label: 'Action performed', placeholder: 'Spam deletion / Vandalism rollback', defaultValue: 'Cross-wiki maintenance action' },
      { key: 'wiki', label: 'Scope / project', placeholder: 'Local Wiki', defaultValue: 'Local Wiki' },
    ],
  },
  {
    id: 'global-rename',
    name: 'Global Rename (CentralAuth)',
    aliases: ['global rename', 'renomeacao global', 'centralauth'],
    category: 'notices',
    language: 'en',
    description: 'Steward / Global Renamer notice confirming a CentralAuth global account rename across all connected wikis.',
    exampleSnippet: '{{Global rename|oldname=LegacyName|newname=UnifiedName|steward=Global Renamer|reason=User request}}',
    params: [
      { key: 'oldname', label: 'Old global name', placeholder: 'LegacyName', defaultValue: 'LegacyName', required: true },
      { key: 'newname', label: 'New global name', placeholder: 'UnifiedName', defaultValue: 'UnifiedName', required: true },
      { key: 'steward', label: 'Global Renamer / Steward', placeholder: 'Global Renamer', defaultValue: 'Global Renamer' },
      { key: 'reason', label: 'Reason', placeholder: 'User request / SUL conflict', defaultValue: 'User rename request' },
    ],
  },
  {
    id: 'vanished-user',
    name: 'Right to Vanish (Vanished User)',
    aliases: ['vanished user', 'usuario desaparecido', 'conta encerrada'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat / Steward courtesy vanishing notice replacing the userpage of a retired editor who exercised the right to vanish.',
    exampleSnippet: '{{Vanished user|user=VanishedUser123|officer=Bureaucracy|date=November 2026}}',
    params: [
      { key: 'user', label: 'Anonymized account label', placeholder: 'Vanished user', defaultValue: 'Vanished user', required: true },
      { key: 'officer', label: 'Processing officer', placeholder: 'Bureaucracy / Steward', defaultValue: 'Bureaucracy' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'inactive-admin-warning',
    name: 'Inactive Admin / Bureaucrat Notice',
    aliases: ['inactive admin', 'administrador inativo', 'aviso inatividade'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat procedural warning notifying an inactive administrator or bureaucrat before scheduled privilege removal.',
    exampleSnippet: '{{Inactive admin|user=Sample Admin|months=12 months|deadline=30 days}}',
    params: [
      { key: 'user', label: 'Account', placeholder: 'Admin username', defaultValue: 'Sample Admin', required: true },
      { key: 'months', label: 'Inactivity period', placeholder: '12 months', defaultValue: '12 months' },
      { key: 'deadline', label: 'Response window', placeholder: '30 days', defaultValue: '30 days' },
    ],
  },
  {
    id: 'admin-recall',
    name: 'Administrator Recall / Reconfirmation',
    aliases: ['recall', 'reconfirmacao', 'voto de desconfianca'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat-supervised administrator recall or periodic reconfirmation proceeding banner.',
    exampleSnippet: '{{Recall|admin=Sample Admin|status=Open|petitioners=6 verified editors}}',
    params: [
      { key: 'admin', label: 'Administrator under review', placeholder: 'Admin username', defaultValue: 'Sample Admin', required: true },
      { key: 'status', label: 'Status (Open, Confirmed, Desysopped)', placeholder: 'Open', defaultValue: 'Open' },
      { key: 'petitioners', label: 'Petition / trigger', placeholder: 'Community petition', defaultValue: 'Community reconfirmation review' },
    ],
  },
  {
    id: 'cu-os-appointment',
    name: 'CheckUser / Oversight Appointment',
    aliases: ['cu os', 'nomeacao verificador', 'nomeacao supervisor'],
    category: 'notices',
    language: 'en',
    description: 'Steward / Bureaucrat notice confirming NDA/identity verification and appointment to CheckUser or Oversight.',
    exampleSnippet: '{{CU-OS|user=Sample Admin|role=CheckUser & Oversight|steward=Steward Team|date=November 2026}}',
    params: [
      { key: 'user', label: 'Appointed user', placeholder: 'Username', defaultValue: 'Sample Admin', required: true },
      { key: 'role', label: 'Granted role (CheckUser / Oversight)', placeholder: 'CheckUser', defaultValue: 'CheckUser', required: true },
      { key: 'steward', label: 'Confirming steward', placeholder: 'Steward Team', defaultValue: 'Steward' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'two-factor-required',
    name: 'Mandatory 2FA (OATHAuth) Compliance',
    aliases: ['2fa required', 'autenticacao dois fatores'],
    category: 'notices',
    language: 'en',
    description: 'Security compliance notice requiring Two-Factor Authentication (OATHAuth) for Sysop, Bureaucrat, CheckUser, or Interface Admin tools.',
    exampleSnippet: '{{2FA required|group=Administrator & Bureaucrat|status=Verified 2FA enabled}}',
    params: [
      { key: 'group', label: 'Privileged user group', placeholder: 'Sysop / Bureaucrat / Interface Admin', defaultValue: 'Administrator / Bureaucrat', required: true },
      { key: 'status', label: 'Compliance status', placeholder: '2FA Active / Pending enrollment', defaultValue: '2FA enrollment required' },
    ],
  },
  {
    id: 'rfa-checklist',
    name: 'Bureaucrat Candidacy Checklist',
    aliases: ['rfa checklist', 'verificacao candidatura'],
    category: 'navigation',
    language: 'en',
    description: 'Pre-close bureaucrat audit summary checking tenure, edit count, block log, and voter eligibility.',
    exampleSnippet: '{{RfA checklist|edits=8,400 edits|tenure=24 months|blocks=Clean log|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'edits', label: 'Edit count', placeholder: '5,000+ edits', defaultValue: 'Verified' },
      { key: 'tenure', label: 'Account tenure', placeholder: '12+ months', defaultValue: 'Verified' },
      { key: 'blocks', label: 'Block / sanction log', placeholder: 'Clean log', defaultValue: 'Clean log' },
      { key: 'bureaucrat', label: 'Auditing bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'cu-block',
    name: 'CheckUser Evidence Block',
    aliases: ['cu block', 'bloqueio checkuser'],
    category: 'notices',
    language: 'en',
    description: 'Administrative block banner issued directly on technical CheckUser evidence of sockpuppetry or evasion.',
    exampleSnippet: '{{CU block|case=SPI Case #210|duration=Indefinite|checkuser=CheckUser Team}}',
    params: [
      { key: 'case', label: 'SPI / CheckUser reference', placeholder: 'SPI Case #210', defaultValue: 'CheckUser Verification', required: true },
      { key: 'duration', label: 'Block duration', placeholder: 'Indefinite', defaultValue: 'Indefinite' },
      { key: 'checkuser', label: 'CheckUser / Admin', placeholder: 'CheckUser Team', defaultValue: 'CheckUser' },
    ],
  },
  {
    id: 'bot-suspended',
    name: 'Emergency Bot Suspension',
    aliases: ['bot suspended', 'robo suspenso'],
    category: 'notices',
    language: 'en',
    description: 'Emergency administrator/bureaucrat notice halting a malfunctioning or unapproved automated bot.',
    exampleSnippet: '{{Bot suspended|bot=ExampleBot|reason=Unintended mass edits outside approved task scope|officer=Administration}}',
    params: [
      { key: 'bot', label: 'Bot account', placeholder: 'ExampleBot', defaultValue: 'AutomatedBot', required: true },
      { key: 'reason', label: 'Suspension reason', placeholder: 'Malfunction / Unapproved task...', defaultValue: 'Halted pending operator fix and task review.' },
      { key: 'officer', label: 'Blocking admin / bureaucrat', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'bot-oauth',
    name: 'Bot OAuth / API Grant Notice',
    aliases: ['bot oauth', 'credencial api'],
    category: 'navigation',
    language: 'en',
    description: 'Bureaucrat / Interface-Admin record for an authorized OAuth consumer or API script operating on the wiki.',
    exampleSnippet: '{{Bot OAuth|app=CitationArchiveTool|operator=Maintainer|scope=Read & edit maintenance tags}}',
    params: [
      { key: 'app', label: 'OAuth app / tool name', placeholder: 'ToolName', defaultValue: 'MaintenanceTool', required: true },
      { key: 'operator', label: 'Authorized operator', placeholder: 'Username', defaultValue: 'Maintainer' },
      { key: 'scope', label: 'Granted API scope', placeholder: 'Edit & patrol', defaultValue: 'Maintenance edits' },
    ],
  },
  {
    id: 'legal-threat-block',
    name: 'Legal Threat Block (WP:NLT)',
    aliases: ['legal threat', 'ameaca judicial', 'nlt'],
    category: 'notices',
    language: 'en',
    description: 'Administrative block notice issued when an editor makes external legal threats rather than using wiki dispute resolution.',
    exampleSnippet: '{{Legal threat|admin=Administration|date=November 2026}}',
    params: [
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'not-here-block',
    name: 'Not Here to Build an Encyclopedia (NOTHERE)',
    aliases: ['not here', 'sem proposito enciclopedico'],
    category: 'notices',
    language: 'en',
    description: 'Indefinite administrative block notice for accounts demonstrating no intent to contribute constructively.',
    exampleSnippet: '{{Not here|admin=Administration|reason=Persistent bad-faith disruption and harassment}}',
    params: [
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Summary', placeholder: 'Persistent disruption...', defaultValue: 'Account blocked for conduct incompatible with collaborative editing.' },
    ],
  },
  {
    id: 'voa-block',
    name: 'Vandalism-Only Account Block (VOA)',
    aliases: ['voa', 'conta apenas vandalismo'],
    category: 'notices',
    language: 'en',
    description: 'Indefinite administrative block tag for single-purpose vandalism-only accounts.',
    exampleSnippet: '{{VOA|admin=Administration|date=November 2026}}',
    params: [
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'spam-only-block',
    name: 'Spam-Only Account Block',
    aliases: ['spam only', 'conta apenas spam'],
    category: 'notices',
    language: 'en',
    description: 'Indefinite administrative block tag for accounts created solely for promotional link-building or advertising.',
    exampleSnippet: '{{Spam-only|admin=Administration|domain=promo-example.invalid}}',
    params: [
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'domain', label: 'Promoted target (optional)', placeholder: 'example.invalid', defaultValue: '' },
    ],
  },
  {
    id: 'lta-notice',
    name: 'Long-Term Abuse (LTA) Case Header',
    aliases: ['lta', 'abuso de longo prazo'],
    category: 'notices',
    language: 'en',
    description: 'Administrative and CheckUser tracking header for recurring Long-Term Abuse (LTA) sockmasters.',
    exampleSnippet: '{{LTA|codename=LTA Case Alpha|status=Active monitoring|handler=CheckUser & Administration}}',
    params: [
      { key: 'codename', label: 'Case designation', placeholder: 'LTA Case Name', defaultValue: 'LTA Tracking Case', required: true },
      { key: 'status', label: 'Activity status', placeholder: 'Active / Dormant', defaultValue: 'Active monitoring' },
      { key: 'handler', label: 'Handling team', placeholder: 'Administration / CheckUser', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'blp-enforcement',
    name: 'BLP Strict Enforcement Notice',
    aliases: ['blp enforcement', 'biografias vivos'],
    category: 'notices',
    language: 'en',
    description: 'Administrative enforcement banner warning that unsourced contentious claims about living persons face immediate removal and blocks.',
    exampleSnippet: '{{BLP enforcement|page=start|admin=Administration}}',
    params: [
      { key: 'page', label: 'Article slug', placeholder: 'start', defaultValue: 'this biography' },
      { key: 'admin', label: 'Enforcing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'clean-start',
    name: 'Standard Offer / Clean Start',
    aliases: ['clean start', 'recomeco limpo', 'standard offer'],
    category: 'notices',
    language: 'en',
    description: 'Administrative/ArbCom rehabilitation notice governing a previously banned user’s approved clean start or 6-month appeal.',
    exampleSnippet: '{{Clean start|user=ExampleEditor|terms=Approved return under 1RR and no topic-ban violations|authority=Administration / ArbCom}}',
    params: [
      { key: 'user', label: 'Contributor', placeholder: 'Username', defaultValue: 'Contributor', required: true },
      { key: 'terms', label: 'Conditions', placeholder: 'Standard Offer terms...', defaultValue: 'Subject to strict adherence to wiki conduct and editing policies.' },
      { key: 'authority', label: 'Approving authority', placeholder: 'Administration / ArbCom', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'mentorship-ban',
    name: 'Mandatory Mentorship / Probation',
    aliases: ['mentorship', 'tutoria obrigatoria', 'edicao supervisionada'],
    category: 'notices',
    language: 'en',
    description: 'Administrative sanction placing an editor under supervised editing probation with a designated mentor.',
    exampleSnippet: '{{Mentorship|user=Sample Editor|mentor=Senior Admin|duration=6 months}}',
    params: [
      { key: 'user', label: 'Supervised editor', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'mentor', label: 'Assigned mentor', placeholder: 'Mentor username', defaultValue: 'Designated Mentor', required: true },
      { key: 'duration', label: 'Probation duration', placeholder: '6 months', defaultValue: '6 months' },
    ],
  },
  {
    id: 'iban-notice',
    name: 'Interaction Ban (iBan)',
    aliases: ['interaction ban', 'proibicao de interacao', 'iban'],
    category: 'notices',
    language: 'en',
    description: 'Two-way or one-way administrative sanction barring editors from reverting, pinging, or replying to each other.',
    exampleSnippet: '{{Interaction ban|user1=EditorA|user2=EditorB|authority=Administrators Noticeboard}}',
    params: [
      { key: 'user1', label: 'First user', placeholder: 'EditorA', defaultValue: 'EditorA', required: true },
      { key: 'user2', label: 'Second user', placeholder: 'EditorB', defaultValue: 'EditorB', required: true },
      { key: 'authority', label: 'Enforcing authority', placeholder: 'Administration / ArbCom', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'zero-revert-rule',
    name: '0RR (Zero-Revert Rule)',
    aliases: ['0rr', 'zero reversao'],
    category: 'notices',
    language: 'en',
    description: 'Strict administrative restriction forbidding any reverts without prior talk-page consensus.',
    exampleSnippet: '{{0RR|page=start|authority=Administration / ArbCom}}',
    params: [
      { key: 'page', label: 'Restricted page slug', placeholder: 'start', defaultValue: 'start' },
      { key: 'authority', label: 'Authority', placeholder: 'Administration / ArbCom', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'autoblock-notice',
    name: 'Autoblock / Collateral IP Notice',
    aliases: ['autoblock', 'bloqueio automatico'],
    category: 'notices',
    language: 'en',
    description: 'Explains MediaWiki’s 24-hour IP autoblock triggered collaterally and provides instructions for requesting an unblock.',
    exampleSnippet: '{{Autoblock|id=#4092|admin=Administration}}',
    params: [
      { key: 'id', label: 'Autoblock ID', placeholder: '#4092', defaultValue: '#0000' },
      { key: 'admin', label: 'Original blocking admin', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'school-block',
    name: 'School / Shared Network Soft Block',
    aliases: ['schoolblock', 'bloqueio escolar'],
    category: 'notices',
    language: 'en',
    description: 'Soft administrative IP block affecting an educational or shared network while allowing logged-in account creation.',
    exampleSnippet: '{{Schoolblock|institution=Shared Campus IP|duration=6 months|admin=Administration}}',
    params: [
      { key: 'institution', label: 'Network / Institution', placeholder: 'Shared Campus IP', defaultValue: 'Shared educational IP', required: true },
      { key: 'duration', label: 'Duration', placeholder: '6 months', defaultValue: '6 months' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'csd-criterion',
    name: 'CSD Criterion Reference Tag',
    aliases: ['csd', 'criterio er'],
    category: 'navigation',
    language: 'en',
    description: 'Compact administrative badge referencing a specific Speedy Deletion (CSD) rule code (e.g., G1, G3, G11, A7, U1).',
    exampleSnippet: '{{CSD|code=G11|description=Unambiguous advertising or promotion}}',
    params: [
      { key: 'code', label: 'CSD / ER code', placeholder: 'G11', defaultValue: 'G1', required: true },
      { key: 'description', label: 'Criterion summary', placeholder: 'Patent nonsense / Spam...', defaultValue: 'Speedy deletion criterion' },
    ],
  },
  {
    id: 'rfpp-status',
    name: 'Request for Page Protection (RFPP)',
    aliases: ['rfpp', 'pedido de protecao'],
    category: 'notices',
    language: 'en',
    description: 'Administrative queue/verdict box for Requests for Page Protection (RFPP).',
    exampleSnippet: '{{RFPP|page=start|level=Semi-protection|status=Protected (1 month)|admin=Administration}}',
    params: [
      { key: 'page', label: 'Target page slug', placeholder: 'start', defaultValue: 'start', required: true },
      { key: 'level', label: 'Requested level', placeholder: 'Semi-protection / Full', defaultValue: 'Semi-protection' },
      { key: 'status', label: 'Admin verdict', placeholder: 'Pending / Protected / Declined', defaultValue: 'Pending review' },
      { key: 'admin', label: 'Reviewing admin', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'unprotected-notice',
    name: 'Page Unprotected / Downgraded',
    aliases: ['unprotected', 'desprotegido'],
    category: 'notices',
    language: 'en',
    description: 'Administrator confirmation notice stating that page protection was removed or lowered following cooling-off.',
    exampleSnippet: '{{Unprotected|level=Protection lifted|admin=Administration|reason=Dispute resolved on talk page.}}',
    params: [
      { key: 'level', label: 'New status', placeholder: 'Unprotected / Lowered to semi', defaultValue: 'Protection lifted' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Rationale', placeholder: 'Consensus reached...', defaultValue: 'Normal editing restored.' },
    ],
  },
  {
    id: 'rm-technical',
    name: 'Technical Move Request (RM Technical)',
    aliases: ['rm technical', 'movimentacao tecnica'],
    category: 'notices',
    language: 'en',
    description: 'Uncontroversial technical page-move queue tag requiring administrator deletion over an existing redirect.',
    exampleSnippet: '{{RM technical|from=Old_Title|to=Target_Title|admin=Administration}}',
    params: [
      { key: 'from', label: 'Current page slug', placeholder: 'old-title', defaultValue: 'old-title', required: true },
      { key: 'to', label: 'Destination title', placeholder: 'new-title', defaultValue: 'new-title', required: true },
      { key: 'admin', label: 'Processing admin / mover', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'suppress-redirect',
    name: 'Moved Without Redirect (Noredirect)',
    aliases: ['suppress redirect', 'sem redirecionamento'],
    category: 'navigation',
    language: 'en',
    description: 'Administrator / Page-mover log note confirming a page was moved while suppressing creation of a redirect.',
    exampleSnippet: '{{Suppress redirect|from=Draft:SandboxTitle|to=start|admin=Administration}}',
    params: [
      { key: 'from', label: 'Previous title', placeholder: 'Draft:OldTitle', defaultValue: 'Old Title', required: true },
      { key: 'to', label: 'New title slug', placeholder: 'start', defaultValue: 'start', required: true },
      { key: 'admin', label: 'Executing officer', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'mediawiki-msg',
    name: 'MediaWiki System Message Notice',
    aliases: ['mediawiki message', 'mensagem do sistema'],
    category: 'notices',
    language: 'en',
    description: 'Interface Administrator header documenting customized MediaWiki:* system interface messages.',
    exampleSnippet: '{{MediaWiki message|key=MediaWiki:Sitenotice|admin=Interface Admin|purpose=Sitewide editorial announcement banner}}',
    params: [
      { key: 'key', label: 'System message key', placeholder: 'MediaWiki:Sitenotice', defaultValue: 'MediaWiki:Sitenotice', required: true },
      { key: 'admin', label: 'Interface admin', placeholder: 'Interface Admin', defaultValue: 'Interface Administrator' },
      { key: 'purpose', label: 'System purpose', placeholder: 'UI label / Notice...', defaultValue: 'System interface customization.' },
    ],
  },
  {
    id: 'massmessage-delivery',
    name: 'MassMessage Administrative Bulletin',
    aliases: ['massmessage', 'mensagem em massa'],
    category: 'navigation',
    language: 'en',
    description: 'Header identifying a governance bulletin or newsletter delivered via Special:MassMessage.',
    exampleSnippet: '{{MassMessage|campaign=Monthly Governance Digest|sender=Administration|optout=Update your delivery list preferences}}',
    params: [
      { key: 'campaign', label: 'Bulletin / Campaign name', placeholder: 'Governance Digest', defaultValue: 'Wiki Administrative Bulletin', required: true },
      { key: 'sender', label: 'Dispatching account', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'optout', label: 'Opt-out note', placeholder: 'Remove from mailing list...', defaultValue: 'Delivered via Special:MassMessage.' },
    ],
  },
  {
    id: 'admin-reset',
    name: 'Administrative Sandbox Reset',
    aliases: ['admin reset', 'limpeza administrativa'],
    category: 'navigation',
    language: 'en',
    description: 'Periodic administrative cleanup marker placed on shared sandboxes or test templates after reset.',
    exampleSnippet: '{{Admin reset|target=Public Sandbox|admin=Administration|date=November 2026}}',
    params: [
      { key: 'target', label: 'Reset resource', placeholder: 'Public Sandbox', defaultValue: 'Shared Sandbox' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'u1-u5-deleted',
    name: 'Userpage Deleted (U1 / U5)',
    aliases: ['userpage deleted', 'pagina usuario eliminada'],
    category: 'notices',
    language: 'en',
    description: 'Notice explaining why a userpage was deleted by an administrator (U1 user request or U5 misuse as webhost).',
    exampleSnippet: '{{Userpage deleted|criterion=U5 (Misuse of wiki as webhost)|admin=Administration}}',
    params: [
      { key: 'criterion', label: 'Deletion criterion', placeholder: 'U1 / U5', defaultValue: 'U5 (Not an encyclopedia webhost)', required: true },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'cnr-deleted',
    name: 'Cross-Namespace Redirect Removed (CNR)',
    aliases: ['cnr', 'redirecionamento entre dominios'],
    category: 'notices',
    language: 'en',
    description: 'Administrator log notice for deleting improper cross-namespace redirects (e.g., Mainspace → Draft/User).',
    exampleSnippet: '{{CNR|source=Sample Article|admin=Administration}}',
    params: [
      { key: 'source', label: 'Removed redirect title', placeholder: 'Redirect title', defaultValue: 'Improper cross-namespace redirect', required: true },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'clerk-archive',
    name: 'Noticeboard Clerk Archive Seal',
    aliases: ['clerk archive', 'arquivo administrativo'],
    category: 'navigation',
    language: 'en',
    description: 'Official archival seal applied by a clerk, bureaucrat, or administrator to closed noticeboard logs.',
    exampleSnippet: '{{Clerk archive|board=Administrators Noticeboard|clerk=Bureaucracy|date=November 2026|summary=All threads resolved and archived.}}',
    params: [
      { key: 'board', label: 'Noticeboard name', placeholder: 'Administrators Noticeboard', defaultValue: 'Administrative Noticeboard', required: true },
      { key: 'clerk', label: 'Archiving officer', placeholder: 'Clerk / Bureaucrat', defaultValue: 'Bureaucracy' },
      { key: 'date', label: 'Archive date', placeholder: 'November 2026', defaultValue: 'November 2026' },
      { key: 'summary', label: 'Summary', placeholder: 'Archive note...', defaultValue: 'Closed threads preserved for historical reference; do not modify.' },
    ],
  },
  // --- Batch 10: Additional Bureaucrat, Steward, CheckUser, Sanction & Maintenance Templates ---
  {
    id: 'bn-notice',
    name: 'Bureaucrats Noticeboard Alert (BN)',
    aliases: ['bn notice', 'notificacao burocratas', 'pedidos a burocratas'],
    category: 'notices',
    language: 'en',
    description: 'Mandatory talk-page notification informing an editor or candidate that a thread was opened at the Bureaucrats Noticeboard.',
    exampleSnippet: '{{BN-notice|section=RfA / User Rights Review|initiator=Collaborator|thread=start}}',
    params: [
      { key: 'section', label: 'Noticeboard thread title', placeholder: 'Rights or rename request', defaultValue: 'Bureaucrat Review Request', required: true },
      { key: 'initiator', label: 'Filing contributor', placeholder: 'Username', defaultValue: 'Collaborator' },
      { key: 'thread', label: 'Noticeboard slug', placeholder: 'start', defaultValue: 'start' },
    ],
  },
  {
    id: 'bureaucrat-recusal',
    name: 'Officer Recusal (Conflict of Interest)',
    aliases: ['recusal', 'impedimento', 'recusa por conflito'],
    category: 'navigation',
    language: 'en',
    description: 'Formal statement by an administrator or bureaucrat recusing themselves from acting due to prior editorial involvement.',
    exampleSnippet: '{{Recusal|officer=Sample Admin|reason=Previously involved in content edits on this page}}',
    params: [
      { key: 'officer', label: 'Recusing admin / bureaucrat', placeholder: 'Username', defaultValue: 'Involved Officer', required: true },
      { key: 'reason', label: 'Recusal reason', placeholder: 'Prior editorial involvement...', defaultValue: 'Recused to preserve administrative neutrality and uninvolved review.' },
    ],
  },
  {
    id: 'strike-vote',
    name: 'Struck / Invalidated Vote',
    aliases: ['struck vote', 'voto anulado', 'voto riscado'],
    category: 'navigation',
    language: 'en',
    description: 'Bureaucrat or clerk procedural notice striking a duplicate, sockpuppet, or ineligible vote in RfA, RfB, or AfD.',
    exampleSnippet: '{{Struck vote|user=ExampleAccount|reason=Account does not meet minimum voter eligibility threshold|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'user', label: 'Account', placeholder: 'Username', defaultValue: 'Voter', required: true },
      { key: 'reason', label: 'Invalidation reason', placeholder: 'Duplicate / Sockpuppet / Ineligible...', defaultValue: 'Struck per voting eligibility criteria.' },
      { key: 'bureaucrat', label: 'Struck by', placeholder: 'Bureaucracy / Clerk', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'no-consensus-close',
    name: 'Closed — No Consensus',
    aliases: ['no consensus close', 'sem consenso encerrado'],
    category: 'notices',
    language: 'en',
    description: 'Formal bureaucrat or administrator closing box recording that a deletion, move, or RfA/RfB debate ended with no consensus.',
    exampleSnippet: '{{No consensus close|action=Status quo maintained (Kept / Not promoted)|officer=Bureaucracy|rationale=Arguments remained evenly divided at close.}}',
    params: [
      { key: 'action', label: 'Default outcome', placeholder: 'Status quo retained', defaultValue: 'No consensus — status quo maintained', required: true },
      { key: 'officer', label: 'Closing officer', placeholder: 'Bureaucracy / Administration', defaultValue: 'Bureaucracy' },
      { key: 'rationale', label: 'Closing summary', placeholder: 'Summary of balanced viewpoints...', defaultValue: 'Neither side established clear policy-based consensus.' },
    ],
  },
  {
    id: 'bureaucrat-chat',
    name: 'Bureaucrat Discretionary Chat',
    aliases: ['bureaucrat chat', 'deliberacao burocratas'],
    category: 'notices',
    language: 'en',
    description: 'Panel notice opened when an RfA or RfB falls within the bureaucrat discretionary range requiring joint deliberation.',
    exampleSnippet: '{{Bureaucrat chat|candidate=Sample Admin|panel=Bureaucrat Panel|status=Deliberation in progress}}',
    params: [
      { key: 'candidate', label: 'Candidate', placeholder: 'Username', defaultValue: 'Candidate', required: true },
      { key: 'panel', label: 'Deliberating group', placeholder: 'Bureaucrat Panel', defaultValue: 'Bureaucrat Panel' },
      { key: 'status', label: 'Status', placeholder: 'In progress / Consensus reached', defaultValue: 'Joint bureaucrat deliberation active' },
    ],
  },
  {
    id: 'flood-flag',
    name: 'Temporary Flood Flag',
    aliases: ['flood', 'bandeira flood', 'edicoes em massa'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat-assigned temporary flood flag hiding high-speed repetitive administrative cleanups from Recent Changes.',
    exampleSnippet: '{{Flood|user=Sample Admin|task=Category migration & tag cleanup|duration=24 hours|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'user', label: 'Flagged editor / admin', placeholder: 'Username', defaultValue: 'Sample Admin', required: true },
      { key: 'task', label: 'Authorized batch task', placeholder: 'Category migration...', defaultValue: 'Uncontroversial repetitive maintenance' },
      { key: 'duration', label: 'Duration', placeholder: '24 hours', defaultValue: '24 hours' },
      { key: 'bureaucrat', label: 'Granting bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'confirmed-flag',
    name: 'Confirmed Account Status',
    aliases: ['confirmed user', 'usuario confirmado'],
    category: 'navigation',
    language: 'en',
    description: 'Bureaucrat or admin grant of the "confirmed" flag to bypass autoconfirmation waiting periods for verified contributors.',
    exampleSnippet: '{{Confirmed user|user=NewContributor|reason=Verified workshop participant|officer=Administration}}',
    params: [
      { key: 'user', label: 'Confirmed account', placeholder: 'Username', defaultValue: 'NewContributor', required: true },
      { key: 'reason', label: 'Grant rationale', placeholder: 'Verified event participant...', defaultValue: 'Confirmed status granted early by request.' },
      { key: 'officer', label: 'Granting officer', placeholder: 'Administration / Bureaucracy', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'ipbe-granted',
    name: 'IP Block Exempt (IPBE)',
    aliases: ['ipbe', 'isencao de bloqueio ip'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat, Steward, or Admin grant of IP Block Exemption allowing editing from a collateral-blocked VPN, Tor, or range.',
    exampleSnippet: '{{IPBE|user=Sample Editor|scope=Local IP Block Exemption|officer=Administration}}',
    params: [
      { key: 'user', label: 'Exempted account', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'scope', label: 'Exemption scope', placeholder: 'Local IPBE / Global IPBE', defaultValue: 'Local IP Block Exemption' },
      { key: 'officer', label: 'Granting officer', placeholder: 'Administration / Steward', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'account-creator',
    name: 'Account Creator Right (ACC)',
    aliases: ['account creator', 'criador de contas'],
    category: 'navigation',
    language: 'en',
    description: 'Credential notice for editors granted the accountcreator right to bypass daily IP creation limits at workshops or ACC.',
    exampleSnippet: '{{Account creator|user=WorkshopLead|officer=Bureaucracy|since=2026}}',
    params: [
      { key: 'user', label: 'Account name', placeholder: 'Username', defaultValue: 'WorkshopLead', required: true },
      { key: 'officer', label: 'Granting officer', placeholder: 'Bureaucracy / Admin', defaultValue: 'Bureaucracy' },
      { key: 'since', label: 'Active since', placeholder: '2026', defaultValue: '2026' },
    ],
  },
  {
    id: 'efm-granted',
    name: 'Edit Filter Manager / Helper Badge',
    aliases: ['edit filter manager', 'gestor de filtros'],
    category: 'navigation',
    language: 'en',
    description: 'Credential box for administrators or trusted editors appointed as Edit Filter Managers or Helpers.',
    exampleSnippet: '{{Edit filter manager|user=Sample Admin|role=Edit Filter Manager|officer=Bureaucracy}}',
    params: [
      { key: 'user', label: 'Account name', placeholder: 'Username', defaultValue: 'Sample Admin', required: true },
      { key: 'role', label: 'Role', placeholder: 'Edit Filter Manager / Helper', defaultValue: 'Edit Filter Manager' },
      { key: 'officer', label: 'Appointing authority', placeholder: 'Bureaucracy / Community', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'api-revoked',
    name: 'OAuth / Bot Password Revoked',
    aliases: ['api revoked', 'credencial revogada'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat / Interface Admin security notice logging revocation of a non-compliant or compromised OAuth/API bot token.',
    exampleSnippet: '{{API revoked|app=LegacySyncBot|reason=Token exposure or unapproved edits|officer=Interface Admin}}',
    params: [
      { key: 'app', label: 'OAuth app / token label', placeholder: 'AppName', defaultValue: 'API Consumer', required: true },
      { key: 'reason', label: 'Revocation reason', placeholder: 'Security exposure / Policy breach', defaultValue: 'Disabled due to security or policy compliance issue.' },
      { key: 'officer', label: 'Revoking officer', placeholder: 'Interface Admin / Bureaucracy', defaultValue: 'Interface Administrator' },
    ],
  },
  {
    id: 'admin-close',
    name: 'Administrator Discussion Close',
    aliases: ['admin close', 'fecho administrativo'],
    category: 'notices',
    language: 'en',
    description: 'General administrator closure banner for noticeboard threads, policy disputes, or community conduct reviews.',
    exampleSnippet: '{{Admin close|outcome=Topic ban enacted for 3 months|admin=Administration|rationale=Clear consensus following repeated warnings.}}',
    params: [
      { key: 'outcome', label: 'Closing outcome', placeholder: 'Resolved / Sanction applied', defaultValue: 'Discussion closed by Administration', required: true },
      { key: 'admin', label: 'Closing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'rationale', label: 'Summary rationale', placeholder: 'Consensus overview...', defaultValue: 'Closed per administrative review of community input.' },
    ],
  },
  {
    id: 'on-hold',
    name: 'Request On Hold',
    aliases: ['on hold', 'em espera', 'aguardando esclarecimento'],
    category: 'notices',
    language: 'en',
    description: 'Administrator or bureaucrat notice placing a request on hold pending additional evidence, answers, or cooling-off.',
    exampleSnippet: '{{On hold|reason=Awaiting verification of source citations from applicant|officer=Administration|deadline=48 hours}}',
    params: [
      { key: 'reason', label: 'Hold reason', placeholder: 'Pending clarification...', defaultValue: 'Request placed on hold awaiting additional information.', required: true },
      { key: 'officer', label: 'Reviewing officer', placeholder: 'Administration / Bureaucracy', defaultValue: 'Administration' },
      { key: 'deadline', label: 'Response window', placeholder: '48 hours', defaultValue: '48 hours' },
    ],
  },
  {
    id: 'relisted',
    name: 'Relisted Consensus Discussion',
    aliases: ['relisted', 'prorrogado debate'],
    category: 'navigation',
    language: 'en',
    description: 'Administrator notice relisting an AfD, RfD, or Requested Move for an additional cycle due to low turnout.',
    exampleSnippet: '{{Relisted|round=1st relist|admin=Administration}}',
    params: [
      { key: 'round', label: 'Relist cycle', placeholder: '1st relist / 2nd relist', defaultValue: '1st relist' },
      { key: 'admin', label: 'Relisting admin / closer', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'speedy-keep',
    name: 'Speedy Keep',
    aliases: ['speedy keep', 'manutencao rapida'],
    category: 'notices',
    language: 'en',
    description: 'Early administrative closure keeping an article whose deletion nomination was clearly out-of-process or non-viable.',
    exampleSnippet: '{{Speedy keep|reason=Subject meets clear notability criteria with abundant sources|admin=Administration}}',
    params: [
      { key: 'reason', label: 'Speedy keep rationale', placeholder: 'Nomination withdrawn / Clear notability...', defaultValue: 'Closed early as Keep under Speedy Keep criteria.', required: true },
      { key: 'admin', label: 'Closing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'pp-vandalism',
    name: 'Pp-vandalism (Vandalism Protection)',
    aliases: ['pp vandalism', 'protecao vandalismo'],
    category: 'notices',
    language: 'en',
    description: 'Administrative protection badge applied specifically due to high-volume persistent vandalism.',
    exampleSnippet: '{{Pp-vandalism|level=Semi-protected|duration=6 months|admin=Administration}}',
    params: [
      { key: 'level', label: 'Protection tier', placeholder: 'Semi-protected / Extended', defaultValue: 'Semi-protected' },
      { key: 'duration', label: 'Duration', placeholder: '6 months', defaultValue: '6 months' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'pp-blp',
    name: 'Pp-blp (Living Person Protection)',
    aliases: ['pp blp', 'protecao blp'],
    category: 'notices',
    language: 'en',
    description: 'Administrative protection banner applied to biographies of living persons facing defamation or unsourced edits.',
    exampleSnippet: '{{Pp-blp|duration=1 year|admin=Administration}}',
    params: [
      { key: 'duration', label: 'Duration', placeholder: '1 year / Indefinite', defaultValue: 'Indefinite' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'ep-done',
    name: 'Protected Edit Request Done',
    aliases: ['ep done', 'pedido edicao atendido'],
    category: 'notices',
    language: 'en',
    description: 'Administrator confirmation that a requested edit on a fully or template-protected page was implemented.',
    exampleSnippet: '{{EP done|admin=Administration|revision=Updated citation formatting as requested}}',
    params: [
      { key: 'admin', label: 'Implementing admin', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'revision', label: 'Summary of applied edit', placeholder: 'Applied requested change...', defaultValue: 'Requested change applied to protected page.' },
    ],
  },
  {
    id: 'ep-declined',
    name: 'Protected Edit Request Declined',
    aliases: ['ep declined', 'pedido edicao recusado'],
    category: 'notices',
    language: 'en',
    description: 'Administrator verdict declining an edit request on a protected page due to missing consensus or policy issues.',
    exampleSnippet: '{{EP declined|admin=Administration|reason=Controversial wording requires talk-page consensus first}}',
    params: [
      { key: 'admin', label: 'Reviewing admin', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Decline rationale', placeholder: 'Establish consensus first...', defaultValue: 'Please obtain talk-page consensus or supply reliable sources before re-requesting.', required: true },
    ],
  },
  {
    id: 'cu-sleepers',
    name: 'CheckUser Sleeper Accounts Found',
    aliases: ['cu sleepers', 'contas dormentes'],
    category: 'notices',
    language: 'en',
    description: 'CheckUser log update reporting additional dormant ("sleeper") sockpuppet accounts discovered and blocked.',
    exampleSnippet: '{{CU sleepers|count=4 sleeper accounts|master=ExampleMaster|checkuser=CheckUser Team}}',
    params: [
      { key: 'count', label: 'Accounts identified', placeholder: '4 sleeper accounts', defaultValue: 'Additional sleeper accounts', required: true },
      { key: 'master', label: 'Related sockmaster', placeholder: 'MasterAccount', defaultValue: 'MasterAccount' },
      { key: 'checkuser', label: 'CheckUser officer', placeholder: 'CheckUser Team', defaultValue: 'CheckUser' },
    ],
  },
  {
    id: 'cu-declined',
    name: 'CheckUser Request Declined',
    aliases: ['cu declined', 'verificacao recusada'],
    category: 'notices',
    language: 'en',
    description: 'CheckUser procedural response declining an investigation lacking behavioral evidence ("no fishing").',
    exampleSnippet: '{{CU declined|reason=Insufficient behavioral evidence; resolve via standard admin channels|checkuser=CheckUser Team}}',
    params: [
      { key: 'reason', label: 'Decline basis', placeholder: 'No fishing / Stale data...', defaultValue: 'Check declined per CheckUser privacy and evidence guidelines.', required: true },
      { key: 'checkuser', label: 'CheckUser officer', placeholder: 'CheckUser Team', defaultValue: 'CheckUser' },
    ],
  },
  {
    id: 'cu-unlikely',
    name: 'CheckUser Finding: Unlikely / Unrelated',
    aliases: ['cu unlikely', 'sem relacao tecnica'],
    category: 'notices',
    language: 'en',
    description: 'CheckUser technical verdict concluding that investigated accounts show no technical link.',
    exampleSnippet: '{{CU unlikely|case=SPI Case #215|checkuser=CheckUser Team}}',
    params: [
      { key: 'case', label: 'Case reference', placeholder: 'SPI Case #215', defaultValue: 'SPI Case', required: true },
      { key: 'checkuser', label: 'CheckUser officer', placeholder: 'CheckUser Team', defaultValue: 'CheckUser' },
    ],
  },
  {
    id: 'os-processed',
    name: 'Oversight Suppression Completed',
    aliases: ['os processed', 'oversight concluido'],
    category: 'notices',
    language: 'en',
    description: 'Oversighter confirmation notice indicating private or sensitive material was permanently suppressed from public logs.',
    exampleSnippet: '{{OS processed|ticket=OS-2026-14|officer=Oversight Team}}',
    params: [
      { key: 'ticket', label: 'Oversight reference', placeholder: 'OS-2026-14', defaultValue: 'Oversight Queue Item' },
      { key: 'officer', label: 'Oversighter', placeholder: 'Oversight Team', defaultValue: 'Oversight' },
    ],
  },
  {
    id: 'gsr-report',
    name: 'Global Sysop / Steward Referral (GSR)',
    aliases: ['gsr', 'relato abuso global'],
    category: 'notices',
    language: 'en',
    description: 'Referral marker flagging cross-wiki spam or vandalism for Steward or Global Sysop intervention.',
    exampleSnippet: '{{GSR|target=CrossWikiSpammer|type=Cross-wiki spam & open proxy|reporter=Local Admin}}',
    params: [
      { key: 'target', label: 'Target account or IP', placeholder: 'Username / IP', defaultValue: 'TargetAccount', required: true },
      { key: 'type', label: 'Abuse category', placeholder: 'Cross-wiki spam / Lock request', defaultValue: 'Cross-wiki abuse' },
      { key: 'reporter', label: 'Reporting user', placeholder: 'Local Admin', defaultValue: 'Local Admin' },
    ],
  },
  {
    id: 'unblock-condition',
    name: 'Conditional Unblock (Last Chance)',
    aliases: ['unblock condition', 'desbloqueio condicional'],
    category: 'notices',
    language: 'en',
    description: 'Administrator acceptance of an unblock appeal subject to explicit one-strike behavioral conditions.',
    exampleSnippet: '{{Unblock condition|user=Sample Editor|condition=Zero edit warring and strict citation sourcing for 6 months|admin=Administration}}',
    params: [
      { key: 'user', label: 'Unblocked account', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'condition', label: 'Binding condition', placeholder: 'Describe conditions...', defaultValue: 'Strict compliance with editorial and conduct policies.', required: true },
      { key: 'admin', label: 'Unblocking administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'block-extended',
    name: 'Block Extended / Escalated',
    aliases: ['block extended', 'bloqueio agravado'],
    category: 'notices',
    language: 'en',
    description: 'Administrative notice logging escalation of an active block due to sockpuppet evasion or continued abuse.',
    exampleSnippet: '{{Block extended|duration=Indefinite|admin=Administration|reason=Block evasion via alternate account}}',
    params: [
      { key: 'duration', label: 'New block duration', placeholder: 'Indefinite / 3 months', defaultValue: 'Indefinite', required: true },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Escalation reason', placeholder: 'Block evasion...', defaultValue: 'Extended due to ongoing policy violations during active block.' },
    ],
  },
  {
    id: 'block-modified',
    name: 'Block Modified / Reduced',
    aliases: ['block modified', 'bloqueio alterado'],
    category: 'notices',
    language: 'en',
    description: 'Administrative log notice documenting reduction or scope narrowing (e.g., sitewide to partial) of an existing block.',
    exampleSnippet: '{{Block modified|newduration=7 days (Partial)|admin=Administration|reason=Reduced following constructive appeal}}',
    params: [
      { key: 'newduration', label: 'Updated duration / scope', placeholder: '7 days / Partial', defaultValue: 'Modified scope', required: true },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Modification reason', placeholder: 'Constructive appeal...', defaultValue: 'Block parameters adjusted after administrative review.' },
    ],
  },
  {
    id: 'unblocked-notice',
    name: 'Account Unblocked Confirmation',
    aliases: ['unblocked', 'desbloqueado'],
    category: 'notices',
    language: 'en',
    description: 'Formal administrator talk-page notification confirming an account block has been lifted.',
    exampleSnippet: '{{Unblocked|admin=Administration|reason=Appeal accepted after policy acknowledgment}}',
    params: [
      { key: 'admin', label: 'Unblocking administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Note', placeholder: 'Block lifted...', defaultValue: 'Editing privileges have been restored.' },
    ],
  },
  {
    id: 'coi-block',
    name: 'Undisclosed Paid / COI Block',
    aliases: ['coi block', 'bloqueio edicao paga'],
    category: 'notices',
    language: 'en',
    description: 'Soft administrative block requiring mandatory Conflict of Interest / Paid Editing disclosure before resuming edits.',
    exampleSnippet: '{{COI block|admin=Administration|entity=Promoted Organization}}',
    params: [
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'entity', label: 'Affiliated organization (optional)', placeholder: 'Company or client', defaultValue: 'Affiliated entity' },
    ],
  },
  {
    id: 'disruptive-block',
    name: 'Disruptive Editing Block',
    aliases: ['disruptive block', 'bloqueio disrupcao'],
    category: 'notices',
    language: 'en',
    description: 'Administrative block notice for tendentious editing, consensus stonewalling, or failure to heed warnings.',
    exampleSnippet: '{{Disruptive block|duration=1 week|admin=Administration|reason=Persistent refusal to engage in talk-page consensus}}',
    params: [
      { key: 'duration', label: 'Duration', placeholder: '1 week / 1 month', defaultValue: '1 week' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Details', placeholder: 'Tendentious editing...', defaultValue: 'Blocked for persistent disruptive editing contrary to consensus.' },
    ],
  },
  {
    id: 'npa-block',
    name: 'Harassment / Personal Attacks Block (NPA)',
    aliases: ['npa block', 'bloqueio ataques pessoais'],
    category: 'notices',
    language: 'en',
    description: 'Administrative block notice issued for severe personal attacks, harassment, or incivility.',
    exampleSnippet: '{{NPA block|duration=72 hours|admin=Administration}}',
    params: [
      { key: 'duration', label: 'Duration', placeholder: '72 hours / 1 week', defaultValue: '72 hours' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'file-deleted',
    name: 'Media File Deleted (F5 / F9)',
    aliases: ['file deleted', 'arquivo eliminado'],
    category: 'notices',
    language: 'en',
    description: 'Administrator log notice documenting deletion of an unused non-free or copyright-infringing media file.',
    exampleSnippet: '{{File deleted|file=ExamplePhoto.jpg|criterion=F9 (Copyright violation)|admin=Administration}}',
    params: [
      { key: 'file', label: 'File name', placeholder: 'Image.jpg', defaultValue: 'MediaFile', required: true },
      { key: 'criterion', label: 'Criterion (F5, F7, F9)', placeholder: 'F9 (Copyright)', defaultValue: 'F9 (Copyright / Licensing)' },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'gadget-update',
    name: 'Interface Gadget / Script Update',
    aliases: ['gadget update', 'atualizacao gadget'],
    category: 'navigation',
    language: 'en',
    description: 'Interface Administrator changelog card documenting an update to a sitewide Gadget, Common.js, or Common.css.',
    exampleSnippet: '{{Gadget update|gadget=DiffEnhancer|admin=Interface Admin|summary=Fixed dark-mode diff contrast}}',
    params: [
      { key: 'gadget', label: 'Gadget or script name', placeholder: 'Common.js / GadgetName', defaultValue: 'Sitewide Gadget', required: true },
      { key: 'admin', label: 'Interface Administrator', placeholder: 'Interface Admin', defaultValue: 'Interface Administrator' },
      { key: 'summary', label: 'Change summary', placeholder: 'Describe update...', defaultValue: 'Deployed tested UI script update.' },
    ],
  },
  {
    id: 'global-block',
    name: 'Global IP Block (Meta-Wiki)',
    aliases: ['global block', 'bloqueio ip global'],
    category: 'notices',
    language: 'en',
    description: 'Steward global IP or CIDR block notice enforced across all wikis in the network.',
    exampleSnippet: '{{Global block|ip=198.51.100.0/24|duration=2 years|steward=Steward Team}}',
    params: [
      { key: 'ip', label: 'IP or CIDR range', placeholder: '198.51.100.0/24', defaultValue: 'Global IP Range', required: true },
      { key: 'duration', label: 'Duration', placeholder: '2 years', defaultValue: '1 year' },
      { key: 'steward', label: 'Acting steward', placeholder: 'Steward Team', defaultValue: 'Steward' },
    ],
  },
  // --- Batch 11: Additional Administrative, Bureaucrat, Arbitration & Technical Action Templates ---
  {
    id: 'rfa-promoted',
    name: 'RfA / RfB Passed & Promoted',
    aliases: ['rfa passed', 'promoted', 'candidatura aprovada'],
    category: 'notices',
    language: 'en',
    description: 'Official bureaucrat closing banner confirming successful RfA or RfB promotion and user-rights assignment.',
    exampleSnippet: '{{RfA passed|candidate=Sample Editor|role=Administrator (Sysop)|tally=42–3–2|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'candidate', label: 'Promoted candidate', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'role', label: 'Granted role', placeholder: 'Administrator / Bureaucrat', defaultValue: 'Administrator (Sysop)' },
      { key: 'tally', label: 'Final tally', placeholder: '42–3–2', defaultValue: 'Unanimous / Strong consensus' },
      { key: 'bureaucrat', label: 'Closing bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'rfa-failed',
    name: 'RfA / RfB Closed Unsuccessful',
    aliases: ['rfa failed', 'not promoted', 'candidatura nao aprovada'],
    category: 'notices',
    language: 'en',
    description: 'Official bureaucrat closing banner archiving an unsuccessful RfA or RfB without rights promotion.',
    exampleSnippet: '{{RfA failed|candidate=Sample Editor|reason=Insufficient community consensus at close|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'candidate', label: 'Candidate', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'reason', label: 'Closing summary', placeholder: 'No consensus / Withdrawn', defaultValue: 'Insufficient consensus to promote at close.' },
      { key: 'bureaucrat', label: 'Closing bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'bureaucrat-extension',
    name: 'RfA / RfB Extended Hold (Bureaucrat)',
    aliases: ['rfa hold', 'prorrogacao burocratica', 'bureaucrat extension'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat notice extending an RfA/RfB discussion past its scheduled close for further review or bureaucrat chat.',
    exampleSnippet: '{{RfA hold|candidate=Sample Editor|duration=48 hours|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'candidate', label: 'Candidate', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'duration', label: 'Extension window', placeholder: '48 hours', defaultValue: '48 hours' },
      { key: 'bureaucrat', label: 'Bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'autopatrolled-granted',
    name: 'Autopatrolled Right Granted',
    aliases: ['autopatrolled granted', 'autorrevisor atribuido'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice granting the Autopatrolled flag so newly created articles are automatically marked patrolled.',
    exampleSnippet: '{{Autopatrolled granted|user=Sample Editor|admin=Administration}}',
    params: [
      { key: 'user', label: 'Editor', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'admin', label: 'Granting administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'npr-granted',
    name: 'New Page Reviewer Right Granted',
    aliases: ['npr granted', 'patrulhador atribuido', 'new page reviewer'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice granting New Page Reviewer / Patroller rights to review and patrol newly created pages.',
    exampleSnippet: '{{NPR granted|user=Sample Editor|admin=Administration}}',
    params: [
      { key: 'user', label: 'Reviewer', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'admin', label: 'Granting administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'reviewer-granted',
    name: 'Pending Changes Reviewer Granted',
    aliases: ['reviewer granted', 'revisor atribuido', 'pending changes reviewer'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice granting Pending Changes Reviewer permissions to accept or reject flagged page revisions.',
    exampleSnippet: '{{Reviewer granted|user=Sample Editor|admin=Administration}}',
    params: [
      { key: 'user', label: 'Reviewer', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'admin', label: 'Granting administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'page-mover-granted',
    name: 'Page Mover Right Granted',
    aliases: ['page mover granted', 'movedor de paginas atribuido', 'page mover'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice granting Page Mover permissions for redirect-suppressed moves, subpage moves, and round-robin swaps.',
    exampleSnippet: '{{Page mover granted|user=Sample Editor|admin=Administration}}',
    params: [
      { key: 'user', label: 'Page mover', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'admin', label: 'Granting administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'importer-granted',
    name: 'Importer / Transwiki Right Granted',
    aliases: ['importer', 'importador atribuido', 'transwiki importer'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat or steward notice granting XML / Transwiki Importer privileges for Special:Import operations.',
    exampleSnippet: '{{Importer|user=Sample Admin|scope=Transwiki & XML Import|officer=Bureaucracy}}',
    params: [
      { key: 'user', label: 'Account', placeholder: 'Username', defaultValue: 'Sample Admin', required: true },
      { key: 'scope', label: 'Import scope', placeholder: 'Transwiki / XML Import', defaultValue: 'Transwiki Import' },
      { key: 'officer', label: 'Granting officer', placeholder: 'Bureaucracy / Steward', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'cu-confirmed',
    name: 'CheckUser Confirmed',
    aliases: ['cu confirmed', 'verificacao confirmada'],
    category: 'notices',
    language: 'en',
    description: 'CheckUser finding confirming strong technical correlation between investigated accounts.',
    exampleSnippet: '{{CU confirmed|accounts=SockA & SockB|checkuser=CheckUser|note=Accounts blocked and master tagged.}}',
    params: [
      { key: 'accounts', label: 'Confirmed accounts', placeholder: 'AccountA, AccountB', defaultValue: 'Investigated accounts', required: true },
      { key: 'checkuser', label: 'CheckUser', placeholder: 'CheckUser', defaultValue: 'CheckUser' },
      { key: 'note', label: 'Technical summary', placeholder: 'Follow-up action...', defaultValue: 'Confirmed technical relationship; enforcement applied.' },
    ],
  },
  {
    id: 'cu-stale',
    name: 'CheckUser Stale Data',
    aliases: ['cu stale', 'dados expirados'],
    category: 'notices',
    language: 'en',
    description: 'CheckUser closing note stating that technical IP/user-agent logs have expired past the retention window.',
    exampleSnippet: '{{CU stale|checkuser=CheckUser|note=No edits within the active technical log retention window.}}',
    params: [
      { key: 'checkuser', label: 'CheckUser', placeholder: 'CheckUser', defaultValue: 'CheckUser' },
      { key: 'note', label: 'Detail', placeholder: 'Log retention detail...', defaultValue: 'Relevant accounts have no recent technical log data available (>90 days).' },
    ],
  },
  {
    id: 'cu-endorsed',
    name: 'CheckUser Request Endorsed',
    aliases: ['cu endorsed', 'verificacao endossada'],
    category: 'notices',
    language: 'en',
    description: 'SPI clerk or administrator endorsing a sockpuppet investigation for CheckUser technical examination.',
    exampleSnippet: '{{CU endorsed|clerk=SPI Clerk|reason=Behavioral overlap and suspected block evasion warrant technical check.}}',
    params: [
      { key: 'clerk', label: 'Endorsing clerk / admin', placeholder: 'SPI Clerk', defaultValue: 'SPI Clerk' },
      { key: 'reason', label: 'Endorsement rationale', placeholder: 'Policy rationale...', defaultValue: 'Sufficient behavioral evidence presented for CheckUser inspection.' },
    ],
  },
  {
    id: 'spi-close',
    name: 'SPI Case Closed & Archived',
    aliases: ['spi close', 'spi arquivado'],
    category: 'navigation',
    language: 'en',
    description: 'SPI clerk or administrator closure banner archiving a completed Sockpuppet Investigation case.',
    exampleSnippet: '{{SPI close|outcome=Confirmed socks blocked; archive ready|clerk=SPI Clerk}}',
    params: [
      { key: 'outcome', label: 'Closure outcome', placeholder: 'Blocked / Unlikely / Closed', defaultValue: 'Investigation concluded and archived', required: true },
      { key: 'clerk', label: 'Closing clerk / admin', placeholder: 'SPI Clerk', defaultValue: 'SPI Clerk' },
    ],
  },
  {
    id: 'ae-alert',
    name: 'Arbitration Enforcement Alert (Ds/alert)',
    aliases: ['ds/alert', 'ae alert', 'alerta de sancao arbitral'],
    category: 'notices',
    language: 'en',
    description: 'Mandatory ArbCom contentious-topic awareness notice issued before discretionary sanctions can be enforced.',
    exampleSnippet: '{{Ds/alert|topic=Contentious Topic Area|admin=Administration|date=November 2026}}',
    params: [
      { key: 'topic', label: 'Designated contentious topic', placeholder: 'Topic area', defaultValue: 'Designated Contentious Topic', required: true },
      { key: 'admin', label: 'Notifying editor / admin', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'date', label: 'Date (optional)', placeholder: 'November 2026', defaultValue: 'November 2026' },
    ],
  },
  {
    id: 'ae-sanction',
    name: 'Arbitration Enforcement Sanction Logged',
    aliases: ['ae sanction', 'sancao arbitral aplicada'],
    category: 'notices',
    language: 'en',
    description: 'Administrator log banner recording a discretionary sanction imposed under Arbitration Committee authorization.',
    exampleSnippet: '{{AE sanction|user=Sample Editor|topic=Contentious Topic|sanction=Topic ban (6 months) & 1RR|admin=Administration}}',
    params: [
      { key: 'user', label: 'Sanctioned editor', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'topic', label: 'Topic area', placeholder: 'Topic area', defaultValue: 'Contentious Topic' },
      { key: 'sanction', label: 'Sanction details', placeholder: '1RR / Topic ban / Block', defaultValue: 'Discretionary restriction active' },
      { key: 'admin', label: 'Enforcing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'histsplit-done',
    name: 'History Split Completed',
    aliases: ['histsplit', 'divisao de historico'],
    category: 'notices',
    language: 'en',
    description: 'Administrator confirmation that an intertwined page history has been cleanly split into separate pages.',
    exampleSnippet: '{{HistSplit|source=Combined Article|target=Split Article|admin=Administration}}',
    params: [
      { key: 'source', label: 'Source page', placeholder: 'Original page', defaultValue: 'Source Article', required: true },
      { key: 'target', label: 'New split page', placeholder: 'Split page', defaultValue: 'Split Article', required: true },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'round-robin-move',
    name: 'Round-Robin Page Swap',
    aliases: ['round robin', 'troca circular de titulos'],
    category: 'navigation',
    language: 'en',
    description: 'Administrator or Page Mover record documenting a round-robin swap between two occupied titles.',
    exampleSnippet: '{{Round-robin|pageA=Title A|pageB=Title B|mover=Page Mover}}',
    params: [
      { key: 'pageA', label: 'First title', placeholder: 'Title A', defaultValue: 'Title A', required: true },
      { key: 'pageB', label: 'Second title', placeholder: 'Title B', defaultValue: 'Title B', required: true },
      { key: 'mover', label: 'Admin / Page mover', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'unsalted-notice',
    name: 'Creation Protection Lifted (Unsalted)',
    aliases: ['unsalted', 'dessalgado', 'protecao criacao removida'],
    category: 'notices',
    language: 'en',
    description: 'Administrator log confirming creation protection (salt) was lifted following consensus or Deletion Review.',
    exampleSnippet: '{{Unsalted|title=Target Title|admin=Administration|reason=Draft approved for mainspace creation}}',
    params: [
      { key: 'title', label: 'Unsalted title', placeholder: 'Article title', defaultValue: 'Target Title', required: true },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Reason', placeholder: 'DRV / Approved draft', defaultValue: 'Creation protection lifted per administrative review.' },
    ],
  },
  {
    id: 'move-reverted',
    name: 'Page Move Reverted',
    aliases: ['move reverted', 'movimentacao revertida'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice logging the reversal of an undiscussed or disruptive page move and redirect cleanup.',
    exampleSnippet: '{{Move reverted|target=Original Title|admin=Administration|note=Orphaned pagemove redirects deleted.}}',
    params: [
      { key: 'target', label: 'Restored title', placeholder: 'Original Title', defaultValue: 'Original Title', required: true },
      { key: 'admin', label: 'Administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'note', label: 'Cleanup note', placeholder: 'Redirect deleted...', defaultValue: 'Unauthorized move reverted and leftover redirects removed.' },
    ],
  },
  {
    id: 'wp-refund',
    name: 'WP:REFUND (Restored to Draft)',
    aliases: ['wp:refund', 'refunded', 'restaurado para rascunho'],
    category: 'notices',
    language: 'en',
    description: 'Administrator response fulfilling a WP:REFUND request to restore a G13-expired or uncontroversially deleted page into Draftspace.',
    exampleSnippet: '{{WP:REFUND|draft=Draft:Sample Article|admin=Administration}}',
    params: [
      { key: 'draft', label: 'Restored draft location', placeholder: 'Draft:Article Title', defaultValue: 'Draft:Restored Article', required: true },
      { key: 'admin', label: 'Restoring administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'revdel-declined',
    name: 'Revision Deletion Declined',
    aliases: ['revdel declined', 'ocultacao recusada'],
    category: 'notices',
    language: 'en',
    description: 'Administrator or Oversighter ruling declining a revision-deletion request that does not meet strict RD1–RD4 criteria.',
    exampleSnippet: '{{RevDel declined|admin=Administration|reason=Content is standard editorial disagreement and does not meet RD1–RD4 thresholds.}}',
    params: [
      { key: 'admin', label: 'Reviewing officer', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Reason', placeholder: 'Does not meet RD criteria...', defaultValue: 'Requested revisions do not qualify for suppression under RD1–RD4 policy.' },
    ],
  },
  {
    id: 'effp-done',
    name: 'Edit Filter False Positive Resolved',
    aliases: ['effp done', 'falso positivo corrigido'],
    category: 'notices',
    language: 'en',
    description: 'Edit Filter Manager / Administrator resolution confirming a false-positive filter rule has been refined or bypassed.',
    exampleSnippet: '{{EFFP done|filter=Filter #42|manager=Edit Filter Manager|note=Regex updated to allow legitimate citations.}}',
    params: [
      { key: 'filter', label: 'Filter ID', placeholder: 'Filter #42', defaultValue: 'Edit Filter', required: true },
      { key: 'manager', label: 'Edit Filter Manager / Admin', placeholder: 'Edit Filter Manager', defaultValue: 'Edit Filter Manager' },
      { key: 'note', label: 'Resolution note', placeholder: 'Rule tuned...', defaultValue: 'Filter condition adjusted to eliminate false positives.' },
    ],
  },
  {
    id: 'ep-clarify',
    name: 'Edit Request — Clarification Needed',
    aliases: ['ep clarify', 'pedido edicao esclarecer'],
    category: 'notices',
    language: 'en',
    description: 'Administrator response asking for exact replacement wording, reliable sources, or talk-page consensus on a protected edit request.',
    exampleSnippet: '{{EP clarify|admin=Administration|note=Please provide exact before/after wikitext and cite consensus.}}',
    params: [
      { key: 'admin', label: 'Reviewing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'note', label: 'Clarification needed', placeholder: 'Exact edit details...', defaultValue: 'Please specify the exact change requested and link supporting consensus.' },
    ],
  },
  {
    id: 'ep-already-done',
    name: 'Edit Request — Already Done',
    aliases: ['ep already done', 'pedido edicao ja feito'],
    category: 'notices',
    language: 'en',
    description: 'Administrator response closing a protected edit request whose requested modification is already live.',
    exampleSnippet: '{{EP already done|admin=Administration}}',
    params: [
      { key: 'admin', label: 'Reviewing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'batch-rollback',
    name: 'Mass / Batch Rollback Log',
    aliases: ['batch rollback', 'reversao em lote'],
    category: 'notices',
    language: 'en',
    description: 'Administrator or Rollbacker record documenting bulk reversion of rapid vandalism or compromised-account edits.',
    exampleSnippet: '{{Batch rollback|target=VandalAccount|count=34 revisions|admin=Administration}}',
    params: [
      { key: 'target', label: 'Reverted account / range', placeholder: 'Username or IP', defaultValue: 'Target account', required: true },
      { key: 'count', label: 'Scope / count', placeholder: '34 revisions', defaultValue: 'Multiple edits' },
      { key: 'admin', label: 'Acting officer', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'tor-block',
    name: 'Tor Exit Node Block Notice',
    aliases: ['tor', 'tor block', 'bloqueio tor'],
    category: 'notices',
    language: 'en',
    description: 'Automated or administrative block notice restricting anonymous editing from Tor exit nodes.',
    exampleSnippet: '{{Tor|admin=TorBlock / Administration}}',
    params: [
      { key: 'admin', label: 'System / Admin', placeholder: 'TorBlock / Administration', defaultValue: 'TorBlock System' },
    ],
  },
  {
    id: 'wmf-global-ban',
    name: 'WMF Global Community Ban',
    aliases: ['wmf global ban', 'banimento global wmf'],
    category: 'notices',
    language: 'en',
    description: 'Wikimedia Foundation Trust & Safety or global community ban barring an individual from all wiki projects.',
    exampleSnippet: '{{WMF Global Ban|user=BannedUser|authority=Trust & Safety / Global Community}}',
    params: [
      { key: 'user', label: 'Banned account', placeholder: 'Username', defaultValue: 'BannedUser', required: true },
      { key: 'authority', label: 'Issuing authority', placeholder: 'Trust & Safety / Stewards', defaultValue: 'Trust & Safety / Global Community' },
    ],
  },
  {
    id: 'sul-merge',
    name: 'SUL Unified Account Merge',
    aliases: ['sul merge', 'fusao sul'],
    category: 'notices',
    language: 'en',
    description: 'Steward or Bureaucrat confirmation that legacy local accounts were merged into a unified Single User Login (CentralAuth).',
    exampleSnippet: '{{SUL merge|user=Sample Editor|officer=Steward Team}}',
    params: [
      { key: 'user', label: 'Unified account', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'officer', label: 'Processing steward / bureaucrat', placeholder: 'Steward / Bureaucracy', defaultValue: 'Steward' },
    ],
  },
  {
    id: 'bureaucrat-audit',
    name: 'Bureaucrat Rights & Inactivity Audit',
    aliases: ['admin audit', 'auditoria de estatutos', 'bureaucrat audit'],
    category: 'navigation',
    language: 'en',
    description: 'Periodic bureaucrat/steward audit summarizing active vs. inactive administrator and interface-admin flags.',
    exampleSnippet: '{{Admin audit|period=Annual Review 2026|status=42 active · 3 notified for inactivity|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'period', label: 'Audit cycle', placeholder: 'Annual Review 2026', defaultValue: 'Periodic Rights Audit', required: true },
      { key: 'status', label: 'Audit summary', placeholder: 'Active / Notified counts', defaultValue: 'All flagged accounts reviewed under inactivity policy.' },
      { key: 'bureaucrat', label: 'Auditing bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  // --- Batch 12: Remaining Administrative, Bureaucrat, CheckUser, Deletion & Rights Actions ---
  {
    id: 'rollback-granted',
    name: 'Rollback Right Granted',
    aliases: ['rollback granted', 'reversor atribuido'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice granting Rollback permissions to revert obvious vandalism efficiently.',
    exampleSnippet: '{{Rollback granted|user=Sample Editor|admin=Administration}}',
    params: [
      { key: 'user', label: 'Editor', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'admin', label: 'Granting administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'file-mover-granted',
    name: 'File Mover Right Granted',
    aliases: ['file mover granted', 'movedor de arquivos atribuido'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice granting File Mover permissions to rename uploaded media files per naming conventions.',
    exampleSnippet: '{{File mover granted|user=Sample Editor|admin=Administration}}',
    params: [
      { key: 'user', label: 'File mover', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'admin', label: 'Granting administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'template-editor-granted',
    name: 'Template Editor Right Granted',
    aliases: ['template editor granted', 'editor de predefinicoes atribuido'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice granting Template Editor rights to edit template-protected pages and Lua modules.',
    exampleSnippet: '{{Template editor granted|user=Sample Editor|admin=Administration}}',
    params: [
      { key: 'user', label: 'Template editor', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'admin', label: 'Granting administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'eliminator-granted',
    name: 'Eliminator Right Granted',
    aliases: ['eliminator granted', 'eliminador atribuido'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat notice granting Eliminator rights to delete pages under speedy deletion and closed consensus discussions.',
    exampleSnippet: '{{Eliminator granted|user=Sample Editor|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'user', label: 'Eliminator', placeholder: 'Username', defaultValue: 'Sample Editor', required: true },
      { key: 'bureaucrat', label: 'Granting bureaucrat', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'inactivity-desysop',
    name: 'Rights Removed Due to Inactivity',
    aliases: ['inactivity desysop', 'remocao por inatividade'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat or Steward action logging removal of sysop or advanced flags after exceeding the inactivity window.',
    exampleSnippet: '{{Inactivity desysop|user=Sample Admin|group=Administrator|period=12 months inactive|officer=Bureaucracy}}',
    params: [
      { key: 'user', label: 'Account', placeholder: 'Username', defaultValue: 'Sample Admin', required: true },
      { key: 'group', label: 'Removed flag', placeholder: 'Administrator / Bureaucrat', defaultValue: 'Administrator' },
      { key: 'period', label: 'Inactivity window', placeholder: '12 months inactive', defaultValue: 'Exceeds policy inactivity window' },
      { key: 'officer', label: 'Bureaucrat / Steward', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'voluntary-desysop',
    name: 'Voluntary Resignation / Retired Admin',
    aliases: ['retired admin', 'resigned', 'renuncia de estatuto'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat log documenting a clean voluntary resignation of administrator or bureaucrat tools in good standing.',
    exampleSnippet: '{{Resigned|user=Sample Admin|group=Administrator|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'user', label: 'Resigning officer', placeholder: 'Username', defaultValue: 'Sample Admin', required: true },
      { key: 'group', label: 'Relinquished role', placeholder: 'Administrator / Bureaucrat', defaultValue: 'Administrator' },
      { key: 'bureaucrat', label: 'Processed by', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'rename-declined',
    name: 'Account Rename Request Declined',
    aliases: ['rename declined', 'renomeacao recusada'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat or Global Renamer notice declining a username change request due to conflict or policy rules.',
    exampleSnippet: '{{Rename declined|target=RequestedName|reason=Requested target username is already active on SUL.|renamer=Bureaucracy}}',
    params: [
      { key: 'target', label: 'Requested name', placeholder: 'NewUsername', defaultValue: 'RequestedUsername', required: true },
      { key: 'reason', label: 'Decline reason', placeholder: 'Policy / SUL conflict...', defaultValue: 'Requested username is unavailable or violates username policy.' },
      { key: 'renamer', label: 'Bureaucrat / Global Renamer', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'bot-denied',
    name: 'Bot Approval Denied / Expired (BRFA)',
    aliases: ['bot denied', 'brfa denied', 'robo recusado'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat or Bot Approvals Group verdict closing a bot flag request without approval.',
    exampleSnippet: '{{Bot denied|bot=SampleBot|reason=Unaddressed trial errors or lack of operator follow-up.|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'bot', label: 'Bot account', placeholder: 'BotName', defaultValue: 'SampleBot', required: true },
      { key: 'reason', label: 'Reason', placeholder: 'Expired / Unapproved task...', defaultValue: 'Request expired or declined due to unresolved technical concerns.' },
      { key: 'bureaucrat', label: 'Closing officer', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'bot-owner-notice',
    name: 'Verified Bot Operator Notice',
    aliases: ['bot op', 'operador de robo'],
    category: 'navigation',
    language: 'en',
    description: 'Bureaucrat-verified badge on a human editor userpage listing authorized automated bot accounts operated by them.',
    exampleSnippet: '{{Bot op|operator=Sample Maintainer|bots=MaintenanceBot, ArchiveBot|bureaucrat=Bureaucracy}}',
    params: [
      { key: 'operator', label: 'Operator username', placeholder: 'Maintainer', defaultValue: 'Sample Maintainer', required: true },
      { key: 'bots', label: 'Operated bot account(s)', placeholder: 'BotA, BotB', defaultValue: 'AuthorizedBot' },
      { key: 'bureaucrat', label: 'Verified by', placeholder: 'Bureaucracy', defaultValue: 'Bureaucracy' },
    ],
  },
  {
    id: 'arbcom-desysop',
    name: 'Arbitration Committee Desysop',
    aliases: ['arbcom desysop', 'desnomeacao arbitral'],
    category: 'notices',
    language: 'en',
    description: 'Bureaucrat or Steward action executing a binding Arbitration Committee remedy removing sysop or advanced tools.',
    exampleSnippet: '{{ArbCom desysop|user=Sample Admin|case=Arbitration Case 2026|officer=Steward / Bureaucracy}}',
    params: [
      { key: 'user', label: 'Affected officer', placeholder: 'Username', defaultValue: 'Sample Admin', required: true },
      { key: 'case', label: 'Arbitration case', placeholder: 'Case reference', defaultValue: 'Arbitration Committee Remedy' },
      { key: 'officer', label: 'Executing officer', placeholder: 'Steward / Bureaucracy', defaultValue: 'Steward / Bureaucracy' },
    ],
  },
  {
    id: 'cu-inconclusive',
    name: 'CheckUser Inconclusive',
    aliases: ['cu inconclusive', 'verificacao inconclusiva'],
    category: 'notices',
    language: 'en',
    description: 'CheckUser finding stating technical logs neither confirm nor rule out sockpuppetry (e.g., shared ISP or carrier-grade NAT).',
    exampleSnippet: '{{CU inconclusive|checkuser=CheckUser|note=Shared mobile/institutional network prevents definitive technical conclusion.}}',
    params: [
      { key: 'checkuser', label: 'CheckUser', placeholder: 'CheckUser', defaultValue: 'CheckUser' },
      { key: 'note', label: 'Technical note', placeholder: 'Shared network / CGNAT...', defaultValue: 'Technical data neither confirms nor disproves account connection.' },
    ],
  },
  {
    id: 'cu-fishing',
    name: 'CheckUser Declined (No Fishing)',
    aliases: ['cu fishing', 'sem evidencia comportamental'],
    category: 'notices',
    language: 'en',
    description: 'CheckUser ruling declining a verification request that lacks sufficient behavioral evidence under privacy policy.',
    exampleSnippet: '{{CU fishing|checkuser=CheckUser|note=Provide diffs showing shared editing patterns before requesting a technical check.}}',
    params: [
      { key: 'checkuser', label: 'CheckUser', placeholder: 'CheckUser', defaultValue: 'CheckUser' },
      { key: 'note', label: 'Policy note', placeholder: 'Insufficient behavioral evidence...', defaultValue: 'Declined under CheckUser privacy policy: behavioral evidence required first.' },
    ],
  },
  {
    id: 'cu-possible',
    name: 'CheckUser Possible Overlap',
    aliases: ['cu possible', 'verificacao possivel'],
    category: 'notices',
    language: 'en',
    description: 'CheckUser finding indicating plausible technical overlap without conclusive proof of single-operator control.',
    exampleSnippet: '{{CU possible|accounts=AccountA & AccountB|checkuser=CheckUser|note=Same metropolitan ISP block; evaluate alongside behavioral diffs.}}',
    params: [
      { key: 'accounts', label: 'Checked accounts', placeholder: 'AccountA, AccountB', defaultValue: 'Checked accounts', required: true },
      { key: 'checkuser', label: 'CheckUser', placeholder: 'CheckUser', defaultValue: 'CheckUser' },
      { key: 'note', label: 'Technical summary', placeholder: 'ISP / timing note...', defaultValue: 'Plausible technical overlap detected; defer to behavioral evaluation.' },
    ],
  },
  {
    id: 'os-requested',
    name: 'Oversight Suppression Requested',
    aliases: ['os requested', 'supressao solicitada'],
    category: 'notices',
    language: 'en',
    description: 'Emergency administrative marker flagging hidden or sensitive revisions pending Oversighter suppression review.',
    exampleSnippet: '{{OS requested|revisions=Rev #412–414|admin=Administration}}',
    params: [
      { key: 'revisions', label: 'Affected revisions', placeholder: 'Revision IDs / Page', defaultValue: 'Flagged revisions', required: true },
      { key: 'admin', label: 'Escalating administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'spi-behavioral',
    name: 'SPI Closed on Behavioral Evidence',
    aliases: ['spi behavioral', 'analise comportamental'],
    category: 'notices',
    language: 'en',
    description: 'Administrator or SPI clerk resolution deciding a sockpuppet investigation solely on clear behavioral overlap (WP:DUCK).',
    exampleSnippet: '{{SPI behavioral|master=MasterAccount|admin=Administration|note=Clear editing-pattern match; blocked without CheckUser needed.}}',
    params: [
      { key: 'master', label: 'Master account', placeholder: 'MasterAccount', defaultValue: 'MasterAccount', required: true },
      { key: 'admin', label: 'Closing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'note', label: 'Summary', placeholder: 'Behavioral basis...', defaultValue: 'Behavioral evidence sufficient; administrative action taken.' },
    ],
  },
  {
    id: 'unblock-declined',
    name: 'Unblock Request Declined',
    aliases: ['unblock declined', 'desbloqueio recusado'],
    category: 'notices',
    language: 'en',
    description: 'Administrator closing banner declining an unblock appeal with guidance on future appeal eligibility.',
    exampleSnippet: '{{Unblock declined|admin=Administration|reason=Appeal does not address the underlying policy violation; you may re-appeal under the Standard Offer.}}',
    params: [
      { key: 'admin', label: 'Reviewing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'reason', label: 'Rationale & appeal window', placeholder: 'Reason for decline...', defaultValue: 'Block remains warranted; review policy requirements before submitting a new appeal.' },
    ],
  },
  {
    id: 'unblock-accepted',
    name: 'Unblock Request Accepted',
    aliases: ['unblock accepted', 'desbloqueio aceito'],
    category: 'notices',
    language: 'en',
    description: 'Administrator verdict accepting an unblock request and lifting the account or IP block.',
    exampleSnippet: '{{Unblock accepted|admin=Administration|note=Account unblocked subject to standard behavioral policies.}}',
    params: [
      { key: 'admin', label: 'Unblocking administrator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'note', label: 'Conditions / summary', placeholder: 'Unblock details...', defaultValue: 'Appeal accepted and block lifted by an uninvolved administrator.' },
    ],
  },
  {
    id: 'webhost-block',
    name: 'Webhost / Datacenter IP Block',
    aliases: ['webhost block', 'bloqueio datacenter'],
    category: 'notices',
    language: 'en',
    description: 'Administrator block notice restricting editing from cloud hosting, VPS, or colocation server IP ranges.',
    exampleSnippet: '{{Webhost block|range=203.0.113.0/24|provider=Cloud ASN|admin=Administration}}',
    params: [
      { key: 'range', label: 'IP / CIDR range', placeholder: '203.0.113.0/24', defaultValue: 'Hosting IP Range', required: true },
      { key: 'provider', label: 'Hosting provider / ASN', placeholder: 'Cloud Provider', defaultValue: 'Colocation / Cloud Host' },
      { key: 'admin', label: 'Blocking administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'hardblock-notice',
    name: 'Hard-Block Active (IP & Account)',
    aliases: ['hardblock', 'bloqueio rigido'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice marking an IP or range hard-block that prevents both logged-out and logged-in editing.',
    exampleSnippet: '{{Hardblock|range=198.51.100.0/24|duration=1 week|admin=Administration}}',
    params: [
      { key: 'range', label: 'IP or range', placeholder: '198.51.100.0/24', defaultValue: 'Affected IP Range', required: true },
      { key: 'duration', label: 'Duration', placeholder: '1 week', defaultValue: '1 week' },
      { key: 'admin', label: 'Blocking administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'softblock-notice',
    name: 'IP Soft-Block (Anon Only)',
    aliases: ['ip softblock', 'anon softblock', 'bloqueio brando'],
    category: 'notices',
    language: 'en',
    description: 'Administrator notice marking an anon-only soft-block where registered accounts remain able to log in and edit.',
    exampleSnippet: '{{IP softblock|range=192.0.2.0/24|duration=72 hours|admin=Administration}}',
    params: [
      { key: 'range', label: 'IP or range', placeholder: '192.0.2.0/24', defaultValue: 'Shared IP Range', required: true },
      { key: 'duration', label: 'Duration', placeholder: '72 hours', defaultValue: '72 hours' },
      { key: 'admin', label: 'Blocking administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'ecp-restriction',
    name: 'Arbitration 30/500 Extended-Confirmed Rule',
    aliases: ['ecp restriction', 'restricao estendida'],
    category: 'notices',
    language: 'en',
    description: 'Arbitration Committee or administrative enforcement notice restricting edits in a topic to Extended-Confirmed accounts (30 days, 500 edits).',
    exampleSnippet: '{{ECP restriction|topic=Contentious Topic|authority=Arbitration Committee}}',
    params: [
      { key: 'topic', label: 'Restricted topic', placeholder: 'Topic area', defaultValue: 'Designated Topic', required: true },
      { key: 'authority', label: 'Authority', placeholder: 'Arbitration Committee', defaultValue: 'Arbitration Committee' },
    ],
  },
  {
    id: '2rr-notice',
    name: 'Two-Revert Rule (2RR) Enforcement',
    aliases: ['2rr', 'duas reversoes'],
    category: 'notices',
    language: 'en',
    description: 'Administrative restriction limiting editors to at most two reverts within 24 hours on a disputed article.',
    exampleSnippet: '{{2RR|page=Disputed Article|duration=3 months|admin=Administration}}',
    params: [
      { key: 'page', label: 'Restricted page', placeholder: 'Article title', defaultValue: 'This page', required: true },
      { key: 'duration', label: 'Duration', placeholder: '3 months', defaultValue: 'Indefinite / Until consensus' },
      { key: 'admin', label: 'Enforcing administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'afd-delete',
    name: 'AfD Closed — Delete Consensus',
    aliases: ['afd delete', 'pe eliminada'],
    category: 'notices',
    language: 'en',
    description: 'Administrator or Eliminator closing banner recording consensus to delete the nominated page.',
    exampleSnippet: '{{AfD delete|closer=Administration|rationale=Notability guidelines not met; no reliable independent coverage provided.}}',
    params: [
      { key: 'closer', label: 'Closing admin / eliminator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'rationale', label: 'Closing rationale', placeholder: 'Policy rationale...', defaultValue: 'Consensus to delete under wiki notability and content policies.' },
    ],
  },
  {
    id: 'afd-keep',
    name: 'AfD Closed — Keep Consensus',
    aliases: ['afd keep', 'pe mantida'],
    category: 'notices',
    language: 'en',
    description: 'Administrator or Eliminator closing banner recording consensus to keep the nominated page.',
    exampleSnippet: '{{AfD keep|closer=Administration|rationale=Independent secondary sources added during discussion establish notability.}}',
    params: [
      { key: 'closer', label: 'Closing admin / eliminator', placeholder: 'Administration', defaultValue: 'Administration' },
      { key: 'rationale', label: 'Closing rationale', placeholder: 'Policy rationale...', defaultValue: 'Consensus to keep; independent reliable sourcing verified.' },
    ],
  },
  {
    id: 'afd-merge',
    name: 'AfD Closed — Merge or Redirect',
    aliases: ['afd merge', 'pe fundir'],
    category: 'navigation',
    language: 'en',
    description: 'Administrator or Eliminator closing banner recording consensus to merge or redirect content to a parent topic.',
    exampleSnippet: '{{AfD merge|target=Parent Article|closer=Administration}}',
    params: [
      { key: 'target', label: 'Target article', placeholder: 'Parent Article', defaultValue: 'Target Article', required: true },
      { key: 'closer', label: 'Closing admin / eliminator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'g13-deleted',
    name: 'G13 Abandoned Draft Deleted',
    aliases: ['g13 deleted', 'rascunho expirado eliminado'],
    category: 'notices',
    language: 'en',
    description: 'Administrator speedy deletion notice for an unedited stale draft (CSD G13), explaining restoration via WP:REFUND.',
    exampleSnippet: '{{G13 deleted|draft=Draft:Sample Article|admin=Administration}}',
    params: [
      { key: 'draft', label: 'Deleted draft title', placeholder: 'Draft:Sample Article', defaultValue: 'Draft:Article', required: true },
      { key: 'admin', label: 'Deleting administrator', placeholder: 'Administration', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'pp-expired',
    name: 'Page Protection Expired',
    aliases: ['pp expired', 'protecao expirada'],
    category: 'navigation',
    language: 'en',
    description: 'Administrative or bot log banner confirming temporary page protection has expired and normal editing resumed.',
    exampleSnippet: '{{PP expired|page=Sample Article|officer=Administration}}',
    params: [
      { key: 'page', label: 'Page title', placeholder: 'Article title', defaultValue: 'This page', required: true },
      { key: 'officer', label: 'Logged by', placeholder: 'Administration / Bot', defaultValue: 'Administration' },
    ],
  },
  {
    id: 'sitenotice-admin',
    name: 'SiteNotice / Banner Broadcast Log',
    aliases: ['sitenotice', 'aviso global wiki'],
    category: 'notices',
    language: 'en',
    description: 'Administrator or Interface Administrator log documenting activation of a sitewide MediaWiki:Sitenotice announcement.',
    exampleSnippet: '{{SiteNotice|campaign=RfC & Community Election|admin=Interface Administrator|window=14 days}}',
    params: [
      { key: 'campaign', label: 'Announcement campaign', placeholder: 'Community RfC / Maintenance', defaultValue: 'Community Notice', required: true },
      { key: 'admin', label: 'Acting Interface Admin', placeholder: 'Interface Administrator', defaultValue: 'Interface Administrator' },
      { key: 'window', label: 'Display window', placeholder: '14 days', defaultValue: 'Active until closed' },
    ],
  },
  {
    id: 'diff',
    name: 'Diff Link (Article Edit Comparison)',
    aliases: ['diff', 'diferenca', 'comparacao'],
    category: 'navigation',
    language: 'en',
    description: 'Creates an inline direct link comparing two revisions (or an edit against its previous version) on any wiki article.',
    exampleSnippet: '{{Diff|page=start|old=1|new=2|label=See revision diff (v1 → v2)}}',
    params: [
      { key: 'page', label: 'Article slug', placeholder: 'start', defaultValue: '' },
      { key: 'old', label: 'Older version (or prev)', placeholder: '1', defaultValue: 'prev' },
      { key: 'new', label: 'Newer version (or cur)', placeholder: '2', defaultValue: '2', required: true },
      { key: 'label', label: 'Link label', placeholder: 'See diff', defaultValue: '' },
    ],
  },
  {
    id: 'permalink',
    name: 'Permalink (Revision Snapshot Link)',
    aliases: ['permalink', 'oldid', 'ligacao permanente'],
    category: 'navigation',
    language: 'en',
    description: 'Creates an inline permanent link to a specific revision snapshot of a wiki article.',
    exampleSnippet: '{{Permalink|page=start|version=1|label=Initial revision (v1)}}',
    params: [
      { key: 'page', label: 'Article slug', placeholder: 'start', defaultValue: '' },
      { key: 'version', label: 'Revision version', placeholder: '1', defaultValue: '1', required: true },
      { key: 'label', label: 'Link label', placeholder: 'v1 snapshot', defaultValue: '' },
    ],
  },
];

function normalizeTemplateKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function stripTemplateNamespace(rawName: string): {
  explicitNamespace: 'predefinicao' | 'template' | null;
  cleanName: string;
} {
  const trimmed = rawName.trim();
  const match = /^(predefini[cç][aã]o|predefinicao|template)\s*:\s*(.+)$/i.exec(trimmed);
  if (!match) {
    return { explicitNamespace: null, cleanName: trimmed };
  }
  const nsRaw = normalizeTemplateKey(match[1]);
  const explicitNamespace = nsRaw.startsWith('template') ? 'template' : 'predefinicao';
  return { explicitNamespace, cleanName: match[2].trim() };
}

interface ParsedTemplateCall {
  rawName: string;
  params: Record<string, string>;
  positional: string[];
  orderedEntries: { key: string; value: string; isNamed: boolean }[];
}

/**
 * Splits a MediaWiki template body `Name|arg1|key=val` respecting nested
 * `[[...]]`, `{{...}}`, and Markdown `[text](url)` delimiters.
 */
function parseTemplateCallBody(inner: string): ParsedTemplateCall | null {
  const parts: string[] = [];
  let current = '';
  let braceDepth = 0;
  let bracketDepth = 0;
  let parenDepth = 0;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    const next = inner[i + 1];

    if (ch === '{' && next === '{') {
      braceDepth += 1;
      current += '{{';
      i += 1;
      continue;
    }
    if (ch === '}' && next === '}' && braceDepth > 0) {
      braceDepth -= 1;
      current += '}}';
      i += 1;
      continue;
    }
    if (ch === '[' && next === '[') {
      bracketDepth += 1;
      current += '[[';
      i += 1;
      continue;
    }
    if (ch === ']' && next === ']' && bracketDepth > 0) {
      bracketDepth -= 1;
      current += ']]';
      i += 1;
      continue;
    }
    if (ch === '(') {
      parenDepth += 1;
    } else if (ch === ')' && parenDepth > 0) {
      parenDepth -= 1;
    }

    if (ch === '|' && braceDepth === 0 && bracketDepth === 0 && parenDepth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);

  const rawName = (parts[0] ?? '').trim();
  if (!rawName || rawName.includes('\n')) {
    return null;
  }

  const params: Record<string, string> = {};
  const positional: string[] = [];
  const orderedEntries: { key: string; value: string; isNamed: boolean }[] = [];
  let posIndex = 1;

  for (let i = 1; i < parts.length; i++) {
    const segment = parts[i];
    const eqIndex = findTopLevelEquals(segment);
    if (eqIndex > 0) {
      const key = segment.slice(0, eqIndex).trim();
      const value = segment.slice(eqIndex + 1).trim();
      if (key) {
        params[key] = value;
        params[normalizeTemplateKey(key)] = value;
        orderedEntries.push({ key, value, isNamed: true });
        continue;
      }
    }
    const posVal = segment.trim();
    params[String(posIndex)] = posVal;
    positional.push(posVal);
    orderedEntries.push({ key: String(posIndex), value: posVal, isNamed: false });
    posIndex += 1;
  }

  return { rawName, params, positional, orderedEntries };
}

function findTopLevelEquals(segment: string): number {
  let braceDepth = 0;
  let bracketDepth = 0;
  let parenDepth = 0;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    const next = segment[i + 1];
    if (ch === '{' && next === '{') {
      braceDepth += 1;
      i += 1;
      continue;
    }
    if (ch === '}' && next === '}' && braceDepth > 0) {
      braceDepth -= 1;
      i += 1;
      continue;
    }
    if (ch === '[' && next === '[') {
      bracketDepth += 1;
      i += 1;
      continue;
    }
    if (ch === ']' && next === ']' && bracketDepth > 0) {
      bracketDepth -= 1;
      i += 1;
      continue;
    }
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === '=' && braceDepth === 0 && bracketDepth === 0 && parenDepth === 0) {
      return i;
    }
  }
  return -1;
}

function pickParam(call: ParsedTemplateCall, keys: string[], fallback = ''): string {
  for (const rawKey of keys) {
    if (rawKey in call.params && call.params[rawKey] !== '') {
      return call.params[rawKey];
    }
    const norm = normalizeTemplateKey(rawKey);
    if (norm in call.params && call.params[norm] !== '') {
      return call.params[norm];
    }
  }
  return fallback;
}

function sanitizePredefLine(value: string): string {
  return value.replace(/\r?\n+/g, ' ').trim();
}

export function serializePredefinicaoBlock(opts: {
  variant: TemplateBlockVariant;
  kicker: string;
  title?: string;
  body: string;
  author?: string;
  source?: string;
  meta?: string;
}): string {
  const lines: string[] = [`:::predefinicao ${opts.variant}`];
  lines.push(`kicker: ${sanitizePredefLine(opts.kicker) || 'Template'}`);
  if (opts.title?.trim()) {
    lines.push(`title: ${sanitizePredefLine(opts.title)}`);
  }
  if (opts.author?.trim()) {
    lines.push(`author: ${sanitizePredefLine(opts.author)}`);
  }
  if (opts.source?.trim()) {
    lines.push(`source: ${sanitizePredefLine(opts.source)}`);
  }
  if (opts.meta?.trim()) {
    lines.push(`meta: ${sanitizePredefLine(opts.meta)}`);
  }
  lines.push(`body: ${sanitizePredefLine(opts.body)}`);
  lines.push(':::');
  return lines.join('\n');
}

export interface TemplateExpansionOptions {
  currentSlug?: string;
  currentTitle?: string;
  dynamicParams?: Record<string, string>;
  depth?: number;
  visitedSlugs?: Set<string>;
}

function isSpeedyDeletionKey(key: string): boolean {
  return (
    key === 'eliminacao rapida' ||
    key === 'er' ||
    key === 'speedy delete' ||
    key === 'speedy deletion' ||
    key === 'db' ||
    key === 'delete'
  );
}

function resolveBuiltinTemplate(
  cleanName: string,
  call: ParsedTemplateCall,
  isStandaloneLine: boolean,
  options?: TemplateExpansionOptions
): string | null {
  const key = normalizeTemplateKey(cleanName);

  // Magic words (MediaWiki dynamic tokens)
  const now = new Date();
  if (key === 'currentyear') return String(now.getFullYear());
  if (key === 'currentmonth') return String(now.getMonth() + 1).padStart(2, '0');
  if (key === 'currentmonthname') {
    return now.toLocaleDateString('en-US', { month: 'long' });
  }
  if (key === 'currentday') return String(now.getDate());
  if (key === 'sitename') return 'WazzimaGiygg Maker';
  if (key === 'pagename' || key === 'fullpagename') {
    return options?.currentTitle || options?.currentSlug || 'Wiki Page';
  }
  if (key === 'currentslug' || key === 'slug') {
    return options?.currentSlug || 'start';
  }

  // Dynamic article-level context variable (only when called without args and not a built-in template)
  if (options?.dynamicParams && call.orderedEntries.length === 0) {
    const directVal = options.dynamicParams[call.rawName.trim()] ?? options.dynamicParams[key];
    if (directVal !== undefined) {
      return directVal;
    }
  }

  // 1. {{Aviso}} / {{Ambox}} / {{Notice}} / {{Alerta}} / {{Nota}}
  if (key === 'aviso' || key === 'ambox' || key === 'notice' || key === 'alerta' || key === 'nota') {
    const rawType = normalizeTemplateKey(pickParam(call, ['tipo', 'type'], 'nota'));
    let variant: TemplateBlockVariant = 'info';
    let defaultTitle = 'Editorial Notice';
    let kicker = 'Template · Notice';

    if (rawType === 'cuidado' || rawType === 'aviso' || rawType === 'warning' || rawType === 'atencao') {
      variant = 'warning';
      defaultTitle = 'Attention';
      kicker = 'Template · Warning';
    } else if (rawType === 'critico' || rawType === 'erro' || rawType === 'alert' || rawType === 'danger') {
      variant = 'alert';
      defaultTitle = 'Important Alert';
      kicker = 'Template · Alert';
    } else if (rawType === 'sucesso' || rawType === 'ok' || rawType === 'verificado' || rawType === 'success') {
      variant = 'success';
      defaultTitle = 'Verified';
      kicker = 'Template · Verified';
    }

    const title = pickParam(call, ['título', 'titulo', 'title'], defaultTitle);
    const body = pickParam(
      call,
      ['texto', 'text', 'mensagem', 'message', '1', '2'],
      'Please review the details documented in this section.'
    );
    const meta = pickParam(call, ['data', 'date', 'nota', 'meta']);

    return serializePredefinicaoBlock({ variant, kicker, title, body, meta });
  }

  // 1b. {{Boas-vindas}} / {{Welcome}}
  if (key === 'boas vindas' || key === 'boas-vindas' || key === 'welcome') {
    const collaborator = pickParam(
      call,
      ['contributor', 'colaborador', 'nome', 'name', 'user', '1'],
      'Collaborator'
    );
    const topic = pickParam(call, ['topic', 'tema', '2'], 'WazzimaGiygg Maker');
    const dateVal = pickParam(call, ['date', 'data', 'meta']);

    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Template · Welcome',
      title: `Welcome, ${collaborator}!`,
      body: `Thank you for contributing to ${topic}. Before creating or editing pages, please review the [WikiMaker Usage Rules & Terms](#/terms), check the [[markdown-guide|Markdown & Templates Guide]], or explore [[ecossistema-wazzimagiygg|WazzimaGiygg Ecosystem Products]].`,
      meta: dateVal || undefined,
    });
  }

  // 2. {{Esboço}} / {{Stub}}
  if (key === 'esboco' || key === 'stub') {
    const topic = pickParam(call, ['tema', 'topic', '1']);
    const title = topic ? `This article about ${topic} is a stub` : 'This article is a stub';
    return serializePredefinicaoBlock({
      variant: 'stub',
      kicker: 'Template · Stub',
      title,
      body: 'You can help expand this wiki entry by clicking **Edit** and adding verified content and references.',
      meta: topic || undefined,
    });
  }

  // 3. {{Em construção}} / {{WIP}} / {{Under construction}}
  if (
    key === 'em construcao' ||
    key === 'wip' ||
    key === 'under construction' ||
    key === 'construcao' ||
    key === 'manutencao'
  ) {
    const note = pickParam(call, ['texto', 'text', 'nota', 'note', '1']);
    const body = note
      ? `This page is actively being drafted and updated. ${note}`
      : 'This page is currently under active construction and may undergo structural edits soon.';
    return serializePredefinicaoBlock({
      variant: 'wip',
      kicker: 'Template · Under Construction',
      title: 'Work in Progress',
      body,
    });
  }

  // 4. {{Carece de fontes}} / {{Sem fontes}} / {{Citation needed}}
  if (
    key === 'carece de fontes' ||
    key === 'sem fontes' ||
    key === 'citation needed' ||
    key === 'fonte' ||
    key === 'cn'
  ) {
    const dateVal = pickParam(call, ['data', 'date', '1']);
    if (!isStandaloneLine && !dateVal && key !== 'sem fontes') {
      return `[[markdown-guide|^[citation needed]^]]`;
    }
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Citations Needed',
      title: 'This article or section needs verifiable references',
      body: 'Please add `<ref>...</ref>` citations or reliable independent sources so readers can verify every factual statement.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 5. {{Desambiguação}} / {{Disambiguation}}
  if (key === 'desambiguacao' || key === 'desambig' || key === 'disambig' || key === 'disambiguation') {
    const term = pickParam(call, ['termo', 'term', '1']);
    return serializePredefinicaoBlock({
      variant: 'disambiguation',
      kicker: 'Template · Disambiguation',
      title: term ? `Disambiguation: ${term}` : 'Disambiguation Page',
      body: 'This disambiguation page lists wiki articles associated with the same title or identifier. Follow the direct links below to reach the intended topic.',
    });
  }

  // 6. {{Spoiler}} / {{Aviso spoiler}}
  if (key === 'spoiler' || key === 'aviso spoiler') {
    const work = pickParam(call, ['work', 'obra', '1']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Content Notice',
      title: work ? `Contains spoilers for ${work}` : 'Contains plot spoilers',
      body: 'The following section discloses key narrative developments or endings.',
    });
  }

  // 6b. {{Eliminação rápida}} / {{ER}} / {{Speedy delete}} / {{DB}}
  if (isSpeedyDeletionKey(key)) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'justificativa', 'text', 'texto', '1'],
      'This article has been nominated for speedy deletion for failing to meet minimum wiki criteria.'
    );
    const rule = pickParam(call, ['rule', 'regra', 'criterion', 'criterio', 'critério', '2']);
    const proponent = pickParam(call, ['proponent', 'proponente', 'editor', 'user', 'usuario', 'usuário', 'by']);
    const dateVal = pickParam(call, ['date', 'data']);
    const metaParts = [
      proponent ? `Proponent: ${proponent}` : '',
      dateVal ? `Date: ${dateVal}` : '',
    ].filter(Boolean);

    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Speedy Deletion',
      title: rule
        ? `Page nominated for speedy deletion (${rule})`
        : 'Page nominated for speedy deletion',
      body: `Reason: ${reason} — An automatic alert is posted to the author's talk page when this tag is added. Review the [WikiMaker Usage Rules](#/terms) before removing this notice.`,
      meta: metaParts.length > 0 ? metaParts.join(' · ') : undefined,
    });
  }

  // 6c. {{Bloqueio}} / {{Bloqueado}} / {{Block}} / {{Blocked}} / {{User blocked}}
  if (
    key === 'bloqueio' ||
    key === 'bloqueado' ||
    key === 'block' ||
    key === 'blocked' ||
    key === 'user blocked'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'text', 'texto', '1'],
      'Violation of wiki editorial or conduct policies.'
    );
    const admin = pickParam(call, ['admin', 'administrador', 'by', 'moderator', 'moderador', '2']);
    const duration = pickParam(call, ['duration', 'duracao', 'prazo', '3'], 'Indefinite');
    const dateVal = pickParam(call, ['date', 'data', '4']);
    const metaParts = [
      admin ? `Issued by: ${admin}` : '',
      dateVal ? `Applied on: ${dateVal}` : '',
    ].filter(Boolean);

    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Account Block',
      title: 'This account is currently blocked from editing',
      body: `Block reason: ${reason}. Duration: ${duration}.${
        admin ? ` Applied by: ${admin}.` : ''
      } Check the talk page for details and review the [WikiMaker Usage Rules](#/terms).`,
      meta: metaParts.length > 0 ? metaParts.join(' · ') : undefined,
    });
  }

  // 7. {{Principal}} / {{Artigo principal}} / {{Main}}
  if (key === 'principal' || key === 'artigo principal' || key === 'main') {
    const targets: string[] = [];
    const firstSlugRaw = pickParam(call, ['1', 'artigo', 'slug', 'pagina']);
    if (firstSlugRaw) {
      const slug = toWikiSlug(firstSlugRaw);
      const customLabel = pickParam(call, ['2', 'título', 'titulo', 'label']);
      targets.push(customLabel ? `[[${slug}|${customLabel}]]` : `[[${slug}]]`);
    }
    if (targets.length === 0) {
      targets.push('[[start|Home]]');
    }
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Main Article',
      body: `Main article: ${targets.join(', ')}`,
    });
  }

  // 8. {{Ver também}} / {{See also}}
  if (key === 'ver tambem' || key === 'see also' || key === 'veja tambem') {
    const slugs = call.positional.filter(Boolean).map((item) => `[[${toWikiSlug(item)}|${item.trim()}]]`);
    const body = slugs.length > 0 ? `See also: ${slugs.join(' · ')}` : 'See also: [[start|Home]]';
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'See Also',
      body,
    });
  }

  // 9. {{Citação}} / {{Quote}} / {{Cquote}}
  if (key === 'citacao' || key === 'quote' || key === 'cquote') {
    const quoteText = pickParam(
      call,
      ['texto', 'text', 'citacao', '1'],
      'Knowledge belongs to everyone when documentation remains open.'
    );
    const author = pickParam(call, ['autor', 'author', '2']);
    const source = pickParam(call, ['fonte', 'source', 'obra', '3']);
    return serializePredefinicaoBlock({
      variant: 'quote',
      kicker: 'Template · Quote',
      body: quoteText,
      author: author || undefined,
      source: source || undefined,
    });
  }

  // 9b. {{Cleanup}} / {{Clean up}} / {{Wikify}}
  if (key === 'cleanup' || key === 'clean up' || key === 'wikify') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'text', 'texto', '1'],
      'This article may require cleanup to meet editorial formatting and clarity standards.'
    );
    const section = pickParam(call, ['section', 'secao']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Cleanup',
      title: section
        ? `The "${section}" section may require cleanup`
        : 'This article may require cleanup',
      body: reason,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9c. {{Outdated}} / {{Update}} / {{Obsolete}}
  if (key === 'outdated' || key === 'update' || key === 'obsolete') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'text', 'texto', '1'],
      'Parts of this article may no longer reflect current information or recent updates.'
    );
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Outdated',
      title: 'This article may contain outdated information',
      body: reason,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9d. {{Disputed}} / {{POV}} / {{Neutrality}} / {{Factual accuracy}}
  if (key === 'disputed' || key === 'pov' || key === 'neutrality' || key === 'factual accuracy') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'text', 'texto', '1'],
      'The factual accuracy or neutrality of this content is under discussion on the talk page.'
    );
    const section = pickParam(call, ['section', 'secao']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Disputed',
      title: section
        ? `Disputed content in "${section}"`
        : 'Factual accuracy or neutrality is disputed',
      body: reason,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9e. {{Verify}} / {{Fact check}} / {{Verification}}
  if (key === 'verify' || key === 'fact check' || key === 'verification') {
    const statusRaw = normalizeTemplateKey(pickParam(call, ['status', '1'], 'verified'));
    const isVerified =
      statusRaw === 'verified' ||
      statusRaw === 'passed' ||
      statusRaw === 'ok' ||
      statusRaw === 'checked';
    const reviewer = pickParam(call, ['reviewer', 'by', 'editor']);
    const dateVal = pickParam(call, ['date', 'data']);
    const note = pickParam(
      call,
      ['note', 'text', 'texto', '2'],
      isVerified
        ? 'Claims and citations in this entry have been verified against cited primary sources.'
        : 'This entry is queued for independent fact-checking and source verification.'
    );
    const metaParts = [
      reviewer ? `Reviewer: ${reviewer}` : '',
      dateVal ? `Date: ${dateVal}` : '',
    ].filter(Boolean);
    return serializePredefinicaoBlock({
      variant: isVerified ? 'success' : 'info',
      kicker: 'Template · Verification',
      title: isVerified ? 'Fact-checked & Verified' : 'Pending Verification',
      body: note,
      meta: metaParts.length > 0 ? metaParts.join(' · ') : undefined,
    });
  }

  // 9f. {{Distinguish}} / {{Not to be confused}}
  if (key === 'distinguish' || key === 'not to be confused') {
    const slugRaw = pickParam(call, ['1', 'page', 'slug']);
    const label = pickParam(call, ['2', 'label', 'title']);
    const targetLink = slugRaw
      ? label
        ? `[[${toWikiSlug(slugRaw)}|${label}]]`
        : `[[${toWikiSlug(slugRaw)}]]`
      : '[[start|Home]]';
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Distinguish',
      body: `Not to be confused with ${targetLink}.`,
    });
  }

  // 9g. {{Further}} / {{Further information}} / {{More info}}
  if (key === 'further' || key === 'further information' || key === 'more info') {
    const slugs = call.positional
      .filter(Boolean)
      .map((item) => `[[${toWikiSlug(item)}|${item.trim()}]]`);
    const body =
      slugs.length > 0
        ? `Further information: ${slugs.join(' · ')}`
        : 'Further information: [[start|Home]]';
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Further Information',
      body,
    });
  }

  // 9h. {{Redirect}} / {{Redirect here}}
  if (key === 'redirect' || key === 'redirect here') {
    const term = pickParam(call, ['1', 'term'], options?.currentTitle || 'This title');
    const targetRaw = pickParam(call, ['2', 'target', 'page']);
    const targetLabel = pickParam(call, ['3', 'label']);
    const targetLink = targetRaw
      ? targetLabel
        ? `[[${toWikiSlug(targetRaw)}|${targetLabel}]]`
        : `[[${toWikiSlug(targetRaw)}]]`
      : '[[start|the main article index]]';
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Redirect Notice',
      body: `"${term}" redirects here. For other uses, see ${targetLink}.`,
    });
  }

  // 9i. {{Portal}} / {{Related portal}}
  if (key === 'portal' || key === 'related portal') {
    const portalName = pickParam(call, ['1', 'name', 'topic'], 'Documentation');
    const targetRaw = pickParam(call, ['2', 'slug', 'page']);
    const desc = pickParam(
      call,
      ['description', 'text', '3'],
      `Explore curated guides, dossiers, and references in the ${portalName} portal.`
    );
    const portalLink = targetRaw
      ? `[[${toWikiSlug(targetRaw)}|Open ${portalName} Portal]]`
      : '[[start|Browse Wiki Home]]';
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Template · Portal',
      title: `${portalName} Portal`,
      body: `${desc} — ${portalLink}`,
    });
  }

  // 9j. {{Cite web}} / {{Cite}} / {{Web ref}} / {{Citar web}} / {{Citar site}}
  if (
    key === 'cite web' ||
    key === 'cite' ||
    key === 'web ref' ||
    key === 'citar web' ||
    key === 'citar site'
  ) {
    const title = pickParam(call, ['title', 'título', 'titulo', '1'], 'Referenced Web Source');
    const url = pickParam(call, ['url', '2', 'link']);
    const author = pickParam(call, ['author', 'autor', 'last', 'sobrenome']);
    const publisher = pickParam(call, ['publisher', 'publicado', 'editora', 'work', 'obra', 'website']);
    const dateVal = pickParam(call, ['date', 'data', 'year', 'ano', 'acessodata']);
    const refName = pickParam(call, ['name', 'nome']).replace(/["<>]/g, '').trim();

    const formattedTitle =
      url && (url.startsWith('https://') || url.startsWith('http://'))
        ? `[${title}](${url})`
        : `"${title}"`;
    const segments: string[] = [];
    if (author) segments.push(`${author}.`);
    segments.push(formattedTitle);
    if (publisher) segments.push(`— ${publisher}`);
    if (dateVal) segments.push(`(${dateVal})`);

    const body = segments.join(' ').trim();
    return refName ? `<ref name="${refName}">${body}</ref>` : `<ref>${body}</ref>`;
  }

  // 9k. {{Citar livro}} / {{Cite book}}
  if (key === 'citar livro' || key === 'cite book') {
    const title = pickParam(call, ['título', 'titulo', 'title', '1'], 'Referenced Book');
    const author = pickParam(call, ['autor', 'author', 'sobrenome', 'last']);
    const publisher = pickParam(call, ['editora', 'publisher']);
    const year = pickParam(call, ['ano', 'year', 'data', 'date']);
    const isbn = pickParam(call, ['isbn']);
    const pages = pickParam(call, ['paginas', 'páginas', 'pages', 'p', 'pp']);
    const refName = pickParam(call, ['name', 'nome']).replace(/["<>]/g, '').trim();

    const segments: string[] = [];
    if (author) segments.push(`${author}.`);
    segments.push(`*${title}*`);
    if (publisher) segments.push(`— ${publisher}`);
    if (year) segments.push(`(${year})`);
    if (pages) segments.push(`p. ${pages}`);
    if (isbn) segments.push(`ISBN ${isbn}`);

    const body = segments.join(' ').trim();
    return refName ? `<ref name="${refName}">${body}</ref>` : `<ref>${body}</ref>`;
  }

  // 9l. {{Citar notícia}} / {{Citar jornal}} / {{Cite news}} / {{Cite journal}}
  if (
    key === 'citar noticia' ||
    key === 'citar jornal' ||
    key === 'cite news' ||
    key === 'cite journal'
  ) {
    const title = pickParam(call, ['título', 'titulo', 'title', '1'], 'News Report');
    const url = pickParam(call, ['url', 'link']);
    const author = pickParam(call, ['autor', 'author', 'last']);
    const outlet = pickParam(
      call,
      ['jornal', 'publicacao', 'publicação', 'newspaper', 'journal', 'work', 'publisher']
    );
    const dateVal = pickParam(call, ['data', 'date', 'year', 'ano']);
    const refName = pickParam(call, ['name', 'nome']).replace(/["<>]/g, '').trim();

    const formattedTitle =
      url && (url.startsWith('https://') || url.startsWith('http://'))
        ? `[${title}](${url})`
        : `"${title}"`;
    const segments: string[] = [];
    if (author) segments.push(`${author}.`);
    segments.push(formattedTitle);
    if (outlet) segments.push(`— *${outlet}*`);
    if (dateVal) segments.push(`(${dateVal})`);

    const body = segments.join(' ').trim();
    return refName ? `<ref name="${refName}">${body}</ref>` : `<ref>${body}</ref>`;
  }

  // 9m. {{Reflist}} / {{Referências}} / {{Lista de referências}} / {{Notas}} / {{Notelist}}
  if (
    key === 'reflist' ||
    key === 'referencias' ||
    key === 'lista de referencias' ||
    key === 'notas' ||
    key === 'notelist' ||
    key === 'lista de notas'
  ) {
    const defaultGroup =
      key === 'notas' || key === 'notelist' || key === 'lista de notas' ? 'nota' : '';
    const group = pickParam(call, ['group', 'grupo'], defaultGroup).replace(/[\r\n]+/g, ' ').trim();
    const colsRaw = pickParam(call, ['colunas', 'columns', 'cols', '1']);
    const colsNum = Number.parseInt(colsRaw, 10);
    const title = pickParam(call, ['titulo', 'título', 'title']).replace(/[\r\n]+/g, ' ').trim();
    const lines = [':::reflist'];
    if (group) lines.push(`group: ${group}`);
    if (colsNum === 2 || colsNum === 3) lines.push(`columns: ${colsNum}`);
    if (title) lines.push(`title: ${title}`);
    lines.push(':::');
    return `\n\n${lines.join('\n')}\n\n`;
  }

  // 9n. {{Sem referências}} / {{Mais notas}} / {{Unreferenced}} / {{Refimprove}} / {{More citations needed}}
  if (
    key === 'sem referencias' ||
    key === 'mais notas' ||
    key === 'unreferenced' ||
    key === 'refimprove' ||
    key === 'more citations needed'
  ) {
    const scope = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    const title = scope
      ? `Section "${scope}" needs additional citations for verification`
      : 'This article needs additional citations for verification';
    const body =
      'Please help improve this article by adding citations to reliable sources (`{{Cite web}}` or `<ref>...</ref>`). Unsourced material may be challenged and removed.';
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Unreferenced',
      title,
      body,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9o. {{Reciclagem}} / {{Wikificação}} / {{Wikificar}} / {{Contextualizar}} / {{Revisão}} / {{Copyedit}}
  if (
    key === 'reciclagem' ||
    key === 'wikificacao' ||
    key === 'wikificar' ||
    key === 'contextualizar' ||
    key === 'revisao' ||
    key === 'copyedit'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'text', 'texto', '1'],
      'This page needs cleanup and formatting to meet the wiki editorial style guide.'
    );
    const dateVal = pickParam(call, ['date', 'data']);
    const titleMap: Record<string, string> = {
      contextualizar: 'This article needs additional context',
      wikificacao: 'This article needs wikification and formatting',
      wikificar: 'This article needs wikification and formatting',
      revisao: 'This article requires grammar and structural proofreading',
      copyedit: 'This article may require copy editing for grammar and style',
    };
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Cleanup & Style',
      title: titleMap[key] ?? 'This page needs cleanup',
      body: reason,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9p. {{Parcial}} / {{Imparcialidade}} / {{Controverso}} / {{Ponto de vista}}
  if (
    key === 'parcial' ||
    key === 'imparcialidade' ||
    key === 'controverso' ||
    key === 'ponto de vista'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'text', 'texto', '1'],
      'The neutrality of this article or section is disputed. Relevant discussion may be found on the talk page.'
    );
    const section = pickParam(call, ['section', 'secao', 'seção']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Disputed Neutrality',
      title: section
        ? `The neutrality of "${section}" is disputed`
        : 'The neutrality of this article is disputed',
      body: reason,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9q. {{Desatualizado}} / {{Desatualizada}} / {{Atualizar}}
  if (key === 'desatualizado' || key === 'desatualizada' || key === 'atualizar') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'text', 'texto', '1'],
      'Parts of this article may contain outdated information requiring recent updates.'
    );
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Outdated',
      title: 'This article contains outdated information',
      body: reason,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9r. {{Fusão}} / {{Fundir}} / {{Merge}} / {{Merge to}} / {{Merge from}}
  if (
    key === 'fusao' ||
    key === 'fundir' ||
    key === 'merge' ||
    key === 'merge to' ||
    key === 'merge from'
  ) {
    const targetRaw = pickParam(call, ['1', 'target', 'alvo', 'article', 'artigo', 'page']);
    const targetLabel = pickParam(call, ['2', 'title', 'titulo', 'título', 'label']);
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'text', 'texto'],
      'These topics share significant editorial overlap and could be consolidated into a single article.'
    );
    const targetLink = targetRaw
      ? targetLabel
        ? `[[${toWikiSlug(targetRaw)}|${targetLabel}]]`
        : `[[${toWikiSlug(targetRaw)}]]`
      : '[[start|another related article]]';
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Merge Proposal',
      title: 'Proposed article merge',
      body: `It has been suggested that this page be merged with ${targetLink}. ${reason}`,
    });
  }

  // 9s. {{Tradução}} / {{Em tradução}} / {{Traduzido}} / {{Translated page}} / {{Expand language}}
  if (
    key === 'traducao' ||
    key === 'em traducao' ||
    key === 'traduzido' ||
    key === 'translated page' ||
    key === 'expand language'
  ) {
    const lang = pickParam(call, ['language', 'lang', 'idioma', 'lingua', '1'], 'another language');
    const sourceArticle = pickParam(call, ['article', 'artigo', 'source', '2']);
    const progress = pickParam(call, ['status', 'progresso'], 'In progress');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Translation',
      title: `Article under translation (${lang})`,
      body: sourceArticle
        ? `This content is being translated or adapted from the article "${sourceArticle}" in ${lang}.`
        : `This content is being translated or adapted from an edition published in ${lang}.`,
      meta: `Status: ${progress}`,
    });
  }

  // 9t. {{Evento atual}} / {{Atualidade}} / {{Evento recente}} / {{Current}} / {{Recentismo}}
  if (
    key === 'evento atual' ||
    key === 'atualidade' ||
    key === 'evento recente' ||
    key === 'current' ||
    key === 'recentismo'
  ) {
    const note = pickParam(
      call,
      ['1', 'text', 'texto', 'reason', 'motivo'],
      'Information may change rapidly as the event progresses and new reliable sources are published.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Current Event',
      title: 'This article documents a current event',
      body: note,
    });
  }

  // 9u. {{Artigo futuro}} / {{Evento futuro}} / {{Futuro}} / {{Future}}
  if (
    key === 'artigo futuro' ||
    key === 'evento futuro' ||
    key === 'futuro' ||
    key === 'future'
  ) {
    const note = pickParam(
      call,
      ['1', 'text', 'texto', 'reason', 'motivo'],
      'This article concerns a planned project, product, or event; disclosed details are subject to change.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Future Event',
      title: 'Future event or upcoming release',
      body: note,
    });
  }

  // 9v. {{Eliminar}} / {{Eliminação por consenso}} / {{PE}} / {{AfD}} / {{EC}}
  if (
    key === 'eliminar' ||
    key === 'eliminacao por consenso' ||
    key === 'pe' ||
    key === 'afd' ||
    key === 'ec'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1', 'text', 'texto'],
      'The encyclopedic notability and sources of this article are under community review for deletion by consensus.'
    );
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Deletion Discussion',
      title: 'Page nominated for deletion by consensus',
      body: `${reason} Participate in the discussion before removing this notice and review the [WikiMaker Usage Rules](#/terms).`,
      meta: dateVal ? `Nominated on: ${dateVal}` : undefined,
    });
  }

  // 9w. {{Protegida}} / {{Semiprotegida}} / {{Proteção}} / {{Pp-protected}} / {{Protected}}
  if (
    key === 'protegida' ||
    key === 'semiprotegida' ||
    key === 'protecao' ||
    key === 'pp protected' ||
    key === 'protected'
  ) {
    const level = pickParam(
      call,
      ['level', 'nivel', 'type', 'tipo', '1'],
      key === 'semiprotegida' ? 'Semi-protected' : 'Protected'
    );
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'text', 'texto', '2'],
      'Editing on this page is temporarily restricted to preserve editorial content integrity.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Page Protection',
      title: `${level} page`,
      body: reason,
    });
  }

  // 9x. {{Múltiplos problemas}} / {{Problemas}} / {{Multiple issues}}
  if (key === 'multiplos problemas' || key === 'problemas' || key === 'multiple issues') {
    const issues = call.positional.filter(Boolean);
    const body =
      issues.length > 0
        ? `Recorded issues: ${issues.map((item) => `• ${item}`).join(' · ')}`
        : 'This article has multiple sourcing, formatting, or currency issues. Help improve it by editing.';
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Multiple Issues',
      title: 'This article has multiple editorial issues',
      body,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9y. {{Artigo destacado}} / {{Artigo bom}} / {{Destaque}} / {{Featured article}} / {{Good article}}
  if (
    key === 'artigo destacado' ||
    key === 'artigo bom' ||
    key === 'destaque' ||
    key === 'featured article' ||
    key === 'good article'
  ) {
    const defaultLevel =
      key === 'artigo bom' || key === 'good article' ? 'Good Article' : 'Featured Article';
    const level = pickParam(call, ['level', 'nivel', '1'], defaultLevel);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Template · Editorial Quality',
      title: `Recognized as ${level}`,
      body: 'This entry meets the wiki standards for clarity, encyclopedic structure, neutrality, and source verifiability.',
      meta: dateVal ? `Recognized on: ${dateVal}` : undefined,
    });
  }

  // 9z. {{Carece de esclarecimento}} / {{Esclarecer}} / {{Clarify}} / {{Quem?}} / {{Who?}} / {{Quando?}} / {{When?}} / {{Onde?}}
  if (
    key === 'carece de esclarecimento' ||
    key === 'esclarecer' ||
    key === 'clarify' ||
    key === 'quem' ||
    key === 'quem?' ||
    key === 'who' ||
    key === 'who?' ||
    key === 'quando' ||
    key === 'quando?' ||
    key === 'when' ||
    key === 'when?' ||
    key === 'onde' ||
    key === 'onde?'
  ) {
    const reason = pickParam(call, ['reason', 'motivo', 'text', 'texto', '1']);
    const cleanKey = key.replace(/\?$/, '');
    const inlineLabelMap: Record<string, string> = {
      quem: 'who?',
      who: 'who?',
      quando: 'when?',
      when: 'when?',
      onde: 'where?',
      clarify: 'clarification needed',
    };
    if (!isStandaloneLine || !reason) {
      const label = inlineLabelMap[cleanKey] ?? 'clarification needed';
      return `[[markdown-guide|^[${label}]^]]`;
    }
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Clarification Needed',
      title: 'This passage needs clarification',
      body: reason,
    });
  }

  // 9aa. {{Sobre}} / {{About}} / {{Outros significados}} / {{For}}
  if (key === 'sobre' || key === 'about' || key === 'outros significados' || key === 'for') {
    const topic = pickParam(call, ['1', 'context', 'contexto', 'about', 'sobre'], 'other uses');
    const targetRaw = pickParam(call, ['2', 'page', 'pagina', 'slug']);
    const targetLabel = pickParam(call, ['3', 'title', 'titulo', 'título', 'label']);
    const targetLink = targetRaw
      ? targetLabel
        ? `[[${toWikiSlug(targetRaw)}|${targetLabel}]]`
        : `[[${toWikiSlug(targetRaw)}]]`
      : '[[start|Home]]';
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Hatnote · About',
      body: `For ${topic}, see ${targetLink}.`,
    });
  }

  // 9ab. {{Não confundir}} / {{Não confundir com}}
  if (key === 'nao confundir' || key === 'nao confundir com') {
    const slugRaw = pickParam(call, ['1', 'page', 'pagina', 'slug']);
    const label = pickParam(call, ['2', 'title', 'titulo', 'título', 'label']);
    const targetLink = slugRaw
      ? label
        ? `[[${toWikiSlug(slugRaw)}|${label}]]`
        : `[[${toWikiSlug(slugRaw)}]]`
      : '[[start|Home]]';
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Hatnote · Distinguish',
      body: `Not to be confused with ${targetLink}.`,
    });
  }

  // 9ac. {{Redirecionamento}} / {{Redireciona}} / {{Redireciona aqui}}
  if (key === 'redirecionamento' || key === 'redireciona' || key === 'redireciona aqui') {
    const term = pickParam(call, ['1', 'term', 'termo'], options?.currentTitle || 'This term');
    const targetRaw = pickParam(call, ['2', 'target', 'alvo', 'page', 'pagina', 'slug']);
    const targetLabel = pickParam(call, ['3', 'title', 'titulo', 'título', 'label']);
    const targetLink = targetRaw
      ? targetLabel
        ? `[[${toWikiSlug(targetRaw)}|${targetLabel}]]`
        : `[[${toWikiSlug(targetRaw)}]]`
      : '[[start|the main article index]]';
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Hatnote · Redirect',
      body: `"${term}" redirects here. For other uses, see ${targetLink}.`,
    });
  }

  // 9ad. {{Biografia de pessoa viva}} / {{BPV}} / {{BLP}}
  if (
    key === 'biografia de pessoa viva' ||
    key === 'bpv' ||
    key === 'blp' ||
    key === 'blp sources'
  ) {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · BLP Policy',
      title: 'Biography of a living person — strict sourcing required',
      body: 'Contentious material about living persons that is unsourced or poorly sourced must be removed immediately.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9ae. {{Fontes primárias}} / {{Sem fontes fiáveis}} / {{Primary sources}} / {{Self-published}}
  if (
    key === 'fontes primarias' ||
    key === 'sem fontes fiaveis' ||
    key === 'primary sources' ||
    key === 'self published'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'This article relies too heavily on primary or self-published sources; please add independent secondary sources.'
    );
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Primary Sources',
      title: 'Needs independent secondary sources',
      body: reason,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9af. {{Conteúdo suspeito}} / {{VDA}} / {{Copyvio}} / {{Copyright}}
  if (
    key === 'conteudo suspeito' ||
    key === 'vda' ||
    key === 'copyvio' ||
    key === 'copyright' ||
    key === 'violacao de direitos'
  ) {
    const source = pickParam(call, ['source', 'fonte', 'url', '1']);
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Sections of this page are under review for potential unauthorized reproduction of copyrighted material.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Copyright Review',
      title: 'Suspected copyright violation',
      body: `${reason}${source ? ` Reported source: ${source}` : ''}`,
    });
  }

  // 9ag. {{Órfão}} / {{Página órfã}} / {{Orphan}} / {{Sem saída}} / {{Dead end}}
  if (
    key === 'orfao' ||
    key === 'pagina orfa' ||
    key === 'orphan' ||
    key === 'dead end' ||
    key === 'sem ligacoes' ||
    key === 'sem saida' ||
    key === 'beco sem saida'
  ) {
    const dateVal = pickParam(call, ['date', 'data']);
    const isDeadEnd =
      key === 'dead end' ||
      key === 'sem ligacoes' ||
      key === 'sem saida' ||
      key === 'beco sem saida';
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: isDeadEnd ? 'Template · Dead End' : 'Template · Orphan Article',
      title: isDeadEnd ? 'This article has few internal links' : 'This article is an orphan',
      body: isDeadEnd
        ? 'Add internal links (`[[slug|Title]]`) connecting this entry to related topics across the wiki.'
        : 'Few or no other articles link to this page. Help by adding links from related entries.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9ah. {{Introdução longa}} / {{Lead too long}} / {{Lead missing}} / {{Sem introdução}}
  if (
    key === 'introducao longa' ||
    key === 'lead too long' ||
    key === 'lead missing' ||
    key === 'sem introducao'
  ) {
    const note = pickParam(
      call,
      ['1', 'reason', 'motivo', 'text', 'texto'],
      'The lead section should clearly and proportionally summarize the main points of the article before the first heading.'
    );
    const isMissing = key === 'lead missing' || key === 'sem introducao';
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Lead Structure',
      title: isMissing ? 'This article needs an introductory lead section' : 'The lead section may be too long',
      body: note,
    });
  }

  // 9ai. {{Expandir secção}} / {{Expandir}} / {{Expand section}} / {{Empty section}}
  if (
    key === 'expandir secao' ||
    key === 'expandir seccao' ||
    key === 'expandir' ||
    key === 'expand section' ||
    key === 'empty section' ||
    key === 'secao vazia' ||
    key === 'seccao vazia'
  ) {
    const section = pickParam(call, ['section', 'secao', 'seção', '1']);
    const reason = pickParam(
      call,
      ['reason', 'motivo', 'text', 'texto', '2'],
      'This section is empty or very short. You can help by expanding it with verifiable information.'
    );
    return serializePredefinicaoBlock({
      variant: 'stub',
      kicker: 'Template · Expand Section',
      title: section ? `The "${section}" section needs expansion` : 'This section needs expansion',
      body: reason,
    });
  }

  // 9aj. {{Prosa}} / {{Em formato de lista}} / {{Prose}} / {{List to prose}}
  if (
    key === 'prosa' ||
    key === 'em formato de lista' ||
    key === 'prose' ||
    key === 'list to prose'
  ) {
    const section = pickParam(call, ['section', 'secao', 'seção', '1']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Encyclopedic Format',
      title: section ? `Convert "${section}" into continuous prose` : 'Section written in list format',
      body: 'This passage is written primarily as bullet points; consider converting it into flowing encyclopedic paragraphs.',
    });
  }

  // 9ak. {{Divisão}} / {{Dividir}} / {{Split}} / {{Split section}}
  if (key === 'divisao' || key === 'dividir' || key === 'split' || key === 'split section') {
    const suggestion = pickParam(call, ['suggestion', 'sugestao', 'sugestão', 'target', 'alvo', '1']);
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'It has been proposed to split part of this content into a separate standalone article.'
    );
    const linkPart = suggestion ? ` Suggested target: [[${toWikiSlug(suggestion)}]].` : '';
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Split Proposal',
      title: 'Proposed article split',
      body: `${reason}${linkPart}`,
    });
  }

  // 9al. {{Publicidade}} / {{Propaganda}} / {{Promocional}} / {{Advert}} / {{Spam}} / {{Peacock}}
  if (
    key === 'publicidade' ||
    key === 'propaganda' ||
    key === 'promocional' ||
    key === 'advert' ||
    key === 'spam' ||
    key === 'peacock'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'This text appears to be written in a promotional or advertising tone; rewrite with encyclopedic neutrality and third-party sources.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Promotional Tone',
      title: 'Content appears to have promotional phrasing',
      body: reason,
    });
  }

  // 9am. {{Notoriedade}} / {{Sem relevância}} / {{Relevância}} / {{Notability}}
  if (
    key === 'notoriedade' ||
    key === 'sem relevancia' ||
    key === 'relevancia' ||
    key === 'notability'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'The subject of this article may not meet encyclopedic notability guidelines without independent secondary sources.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Notability',
      title: 'The notability of this topic is questioned',
      body: reason,
    });
  }

  // 9an. {{Globalizar}} / {{Lusofonia}} / {{Visão regional}} / {{Globalize}}
  if (
    key === 'globalizar' ||
    key === 'lusofonia' ||
    key === 'visao regional' ||
    key === 'globalize'
  ) {
    const region = pickParam(call, ['region', 'regiao', 'região', '1'], 'a single region');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      `The examples and perspective primarily reflect ${region} and do not represent a worldwide view.`
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Geographic Scope',
      title: 'Needs a global perspective',
      body: reason,
    });
  }

  // 9ao. {{Ficção}} / {{Enredo}} / {{In-universe}} / {{Plot}}
  if (key === 'ficcao' || key === 'enredo' || key === 'in universe' || key === 'plot') {
    const work = pickParam(call, ['work', 'obra', '1']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Fictional Perspective',
      title: work ? `Real-world context needed (${work})` : 'Written from an in-universe perspective',
      body: 'Describe fictional works and characters from a real-world perspective (creation, authors, reception) rather than solely as in-universe facts.',
    });
  }

  // 9ap. {{Pesquisa inédita}} / {{Original research}} / {{OR}} / {{Síntese}}
  if (
    key === 'pesquisa inedita' ||
    key === 'original research' ||
    key === 'or' ||
    key === 'sintese'
  ) {
    const section = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Original Research',
      title: section
        ? `Possible original research in "${section}"`
        : 'May contain original research or unpublished synthesis',
      body: 'Claims and conclusions in an encyclopedia entry must be backed by already-published independent sources.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9aq. {{Curiosidades}} / {{Trivia}}
  if (key === 'curiosidades' || key === 'trivia') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Avoid isolated trivia sections; integrate relevant facts into the main body sections of the article.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Organization',
      title: 'Trivia section is discouraged',
      body: reason,
    });
  }

  // 9ar. {{Aviso médico}} / {{Medical}} / {{Aviso legal}} / {{Legal disclaimer}}
  if (
    key === 'aviso medico' ||
    key === 'medical' ||
    key === 'aviso legal' ||
    key === 'legal disclaimer'
  ) {
    const rawKind = normalizeTemplateKey(pickParam(call, ['type', 'tipo', '1'], key));
    const isLegal = rawKind.includes('legal');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: isLegal ? 'Template · Legal Disclaimer' : 'Template · Medical Disclaimer',
      title: isLegal ? 'Informational content only (not legal advice)' : 'Medical disclaimer — informational content only',
      body: isLegal
        ? 'The information on this page is for educational/documentary purposes and does not substitute for professional legal counsel.'
        : 'This page is for encyclopedic informational purposes only and never replaces diagnosis or advice from qualified healthcare professionals.',
    });
  }

  // 9as. {{Humor}} / {{Piada}} / {{Sátira}} / {{Humour}}
  if (key === 'humor' || key === 'piada' || key === 'satira' || key === 'humour') {
    const note = pickParam(
      call,
      ['1', 'text', 'texto'],
      'This page is intended as humor or satire and does not represent an official wiki policy or guideline.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Community Humor',
      title: 'Humorous essay',
      body: note,
    });
  }

  // 9at. {{Arquivo}} / {{Talk archive}} / {{Histórico preservado}} / {{Archive}}
  if (
    key === 'arquivo' ||
    key === 'talk archive' ||
    key === 'historico preservado' ||
    key === 'archive'
  ) {
    const period = pickParam(call, ['period', 'periodo', 'período', '1'], 'Previous cycle');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Archive',
      title: `Historical archive (${period})`,
      body: 'This page preserves closed discussions or historical logs. Avoid editing this archive; start new topics on the current page.',
    });
  }

  // 9au. {{Fim de spoiler}} / {{End spoiler}} / {{Spoiler end}}
  if (key === 'fim de spoiler' || key === 'end spoiler' || key === 'spoiler end') {
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'End of Spoilers',
      body: 'End of the section containing plot spoilers.',
    });
  }

  // 9av. {{Userbox}} / {{Caixa de usuário}} / {{Babel}}
  if (key === 'userbox' || key === 'caixa de usuario' || key === 'babel') {
    const code = pickParam(call, ['code', 'sigla', 'codigo', 'código', '1'], 'WIKI');
    const label = pickParam(call, ['title', 'titulo', 'título', 'category', 'categoria'], 'Contributor Profile');
    const text = pickParam(
      call,
      ['text', 'texto', '2'],
      'This contributor actively participates in building the encyclopedia.'
    );
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: `Userbox · ${code}`,
      title: label,
      body: text,
    });
  }

  // 9aw. {{Navbox}} / {{Caixa de navegação}} / {{Navegação}}
  if (key === 'navbox' || key === 'caixa de navegacao' || key === 'navegacao') {
    const title = pickParam(call, ['title', 'titulo', 'título', 'name', 'nome'], 'Related Articles');
    const explicitList = pickParam(call, ['list', 'lista', 'items', 'itens', 'links', 'content', 'conteudo', 'conteúdo']);
    const rawItems =
      call.positional.filter(Boolean).length > 0
        ? call.positional.filter(Boolean)
        : explicitList
          ? explicitList.split(/[•·,|;]+/).map((s) => s.trim()).filter(Boolean)
          : [];
    const items = rawItems.map((item) => `[[${toWikiSlug(item)}|${item.trim()}]]`);
    const body =
      items.length > 0 ? items.join(' · ') : '[[start|Home]] · [[markdown-guide|Markdown Guide]]';
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Navbox · Topic Navigation',
      title,
      body,
    });
  }

  // 9ax. {{Artigo em série}} / {{Série}} / {{Part of a series}}
  if (key === 'artigo em serie' || key === 'serie' || key === 'part of a series') {
    const serie = pickParam(call, ['series', 'serie', 'série', 'title', 'titulo', 'título', '1'], 'Editorial Series');
    const idx = pickParam(call, ['index', 'indice', 'índice']);
    const prev = pickParam(call, ['previous', 'prev', 'anterior']);
    const next = pickParam(call, ['next', 'proximo', 'próximo']);
    const links: string[] = [];
    if (prev) links.push(`← Previous: [[${toWikiSlug(prev)}]]`);
    if (idx) links.push(`Index: [[${toWikiSlug(idx)}|${serie}]]`);
    if (next) links.push(`Next: [[${toWikiSlug(next)}]] →`);
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Article Series',
      title: `Part of a series on: ${serie}`,
      body: links.length > 0 ? links.join(' · ') : '[[start|Browse wiki index]]',
    });
  }

  // 9ay. {{Lista dinâmica}} / {{Dynamic list}} / {{Lista incompleta}}
  if (key === 'lista dinamica' || key === 'dynamic list' || key === 'lista incompleta') {
    const tema = pickParam(call, ['topic', 'tema', '1'], 'documented entries');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Dynamic List',
      title: 'This is a dynamic list',
      body: `This list of ${tema} may never be able to satisfy particular standards for completeness; help by adding verifiable, sourced items.`,
    });
  }

  // 9az. {{Documentação}} / {{Documentation}} / {{Doc}}
  if (key === 'documentacao' || key === 'documentation' || key === 'doc') {
    const text = pickParam(
      call,
      ['text', 'texto', '1'],
      'Technical documentation of parameters, aliases, and usage examples for this template.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Documentation',
      title: 'Template documentation',
      body: text,
    });
  }

  // 9ba. {{Índice}} / {{Compact TOC}} / {{TOCRight}} / {{TOC}}
  if (key === 'indice' || key === 'compact toc' || key === 'tocright' || key === 'toc') {
    const note = pickParam(
      call,
      ['1', 'text', 'texto'],
      'Use the automatic sidebar table of contents on this page to jump between sections.'
    );
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Navigation · Table of Contents',
      body: note,
    });
  }

  // 9bb. {{Âncora}} / {{Anchor}}
  if (key === 'ancora' || key === 'anchor') {
    const anchorId = toWikiSlug(pickParam(call, ['1', 'id', 'name', 'nome'], 'anchor'));
    return `<span id="${anchorId}"></span>`;
  }

  // 9bc. {{Citar periódico}} / {{Citar revista}} / {{Citar tese}} / {{Cite thesis}}
  if (
    key === 'citar periodico' ||
    key === 'citar revista' ||
    key === 'citar tese' ||
    key === 'cite thesis'
  ) {
    const title = pickParam(call, ['title', 'título', 'titulo', '1'], 'Academic Article');
    const author = pickParam(call, ['author', 'autor', 'last']);
    const journal = pickParam(call, ['journal', 'revista', 'periodico', 'periódico', 'institution', 'instituicao', 'university']);
    const volume = pickParam(call, ['volume', 'vol']);
    const year = pickParam(call, ['year', 'ano', 'date', 'data']);
    const doi = pickParam(call, ['doi']);
    const refName = pickParam(call, ['name', 'nome']).replace(/["<>]/g, '').trim();

    const segments: string[] = [];
    if (author) segments.push(`${author}.`);
    segments.push(`"${title}"`);
    if (journal) segments.push(`— *${journal}*`);
    if (volume) segments.push(`vol. ${volume}`);
    if (year) segments.push(`(${year})`);
    if (doi) segments.push(`[doi:${doi}](https://doi.org/${encodeURIComponent(doi)})`);

    const body = segments.join(' ').trim();
    return refName ? `<ref name="${refName}">${body}</ref>` : `<ref>${body}</ref>`;
  }

  // 9bd. {{Citar vídeo}} / {{Citar YouTube}} / {{Cite AV media}} / {{Cite video}}
  if (
    key === 'citar video' ||
    key === 'citar youtube' ||
    key === 'cite av media' ||
    key === 'cite video'
  ) {
    const title = pickParam(call, ['title', 'título', 'titulo', '1'], 'Video Reference');
    const author = pickParam(call, ['author', 'autor', 'channel', 'canal', 'people']);
    const year = pickParam(call, ['year', 'ano', 'date', 'data']);
    const url = pickParam(call, ['url', 'link']);
    const refName = pickParam(call, ['name', 'nome']).replace(/["<>]/g, '').trim();

    const formattedTitle =
      url && (url.startsWith('https://') || url.startsWith('http://'))
        ? `[${title}](${url})`
        : `"${title}"`;
    const segments: string[] = [];
    if (author) segments.push(`${author}.`);
    segments.push(`${formattedTitle} (Video)`);
    if (year) segments.push(`— (${year})`);

    const body = segments.join(' ').trim();
    return refName ? `<ref name="${refName}">${body}</ref>` : `<ref>${body}</ref>`;
  }

  // 9be. {{Citar enciclopédia}} / {{Cite encyclopedia}}
  if (key === 'citar enciclopedia' || key === 'cite encyclopedia') {
    const entry = pickParam(call, ['entry', 'verbete', 'title', 'título', 'titulo', '1'], 'Entry');
    const work = pickParam(call, ['encyclopedia', 'obra', 'enciclopedia'], 'Encyclopedia');
    const publisher = pickParam(call, ['publisher', 'editora']);
    const year = pickParam(call, ['year', 'ano']);
    const refName = pickParam(call, ['name', 'nome']).replace(/["<>]/g, '').trim();

    const segments: string[] = [`"${entry}". In: *${work}*`];
    if (publisher) segments.push(`— ${publisher}`);
    if (year) segments.push(`(${year})`);

    const body = segments.join(' ').trim();
    return refName ? `<ref name="${refName}">${body}</ref>` : `<ref>${body}</ref>`;
  }

  // 9bf. {{Citações}} / {{Wikiquote}} / {{Quote box}}
  if (key === 'citacoes' || key === 'wikiquote' || key === 'quote box') {
    const title = pickParam(call, ['title', 'titulo', 'título']);
    const text = pickParam(call, ['text', 'texto', 'quote', 'citacao', 'citação', '1'], 'Open and documented knowledge.');
    const author = pickParam(call, ['author', 'autor', 'source', '2']);
    return serializePredefinicaoBlock({
      variant: 'quote',
      kicker: title || 'Featured Quote',
      body: text,
      author: author || undefined,
    });
  }

  // 9bg. {{Tl}} / {{Etiqueta}} / {{Predef}}
  if (key === 'tl' || key === 'etiqueta' || key === 'predef') {
    const name = pickParam(call, ['1', 'name', 'nome'], 'Notice');
    const extra = call.orderedEntries
      .slice(1)
      .map((entry) => (entry.isNamed ? `${entry.key}=${entry.value}` : entry.value))
      .filter(Boolean)
      .join('|');
    return extra ? `\`{{${name}|${extra}}}\`` : `\`{{${name}}}\``;
  }

  // 9bh. {{Tecla}} / {{Kbd}} / {{Key press}}
  if (key === 'tecla' || key === 'kbd' || key === 'key press') {
    const keys = call.positional.filter(Boolean);
    if (keys.length === 0) return '`Enter`';
    return keys.map((k) => `\`${k.trim()}\``).join(' + ');
  }

  // 9bi. {{Conversão}} / {{Converter}} / {{Convert}}
  if (key === 'conversao' || key === 'converter' || key === 'convert') {
    const rawNum = Number.parseFloat(pickParam(call, ['1'], '0').replace(',', '.'));
    const fromUnit = pickParam(call, ['2'], 'km').trim();
    const toUnit = pickParam(call, ['3']).trim();
    if (!Number.isFinite(rawNum)) {
      return `${pickParam(call, ['1'], '0')} ${fromUnit}`;
    }
    const lower = fromUnit.toLowerCase();
    const fmt = (n: number) =>
      Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
    if (lower === 'km') return `${fmt(rawNum)} km (${fmt(rawNum * 0.621371)} ${toUnit || 'mi'})`;
    if (lower === 'mi') return `${fmt(rawNum)} mi (${fmt(rawNum * 1.60934)} ${toUnit || 'km'})`;
    if (lower === 'm') return `${fmt(rawNum)} m (${fmt(rawNum * 3.28084)} ${toUnit || 'ft'})`;
    if (lower === 'ft') return `${fmt(rawNum)} ft (${fmt(rawNum * 0.3048)} ${toUnit || 'm'})`;
    if (lower === 'kg') return `${fmt(rawNum)} kg (${fmt(rawNum * 2.20462)} ${toUnit || 'lb'})`;
    if (lower === 'lb') return `${fmt(rawNum)} lb (${fmt(rawNum * 0.453592)} ${toUnit || 'kg'})`;
    if (lower === 'c' || lower === '°c') {
      return `${fmt(rawNum)} °C (${fmt((rawNum * 9) / 5 + 32)} ${toUnit || '°F'})`;
    }
    if (lower === 'f' || lower === '°f') {
      return `${fmt(rawNum)} °F (${fmt(((rawNum - 32) * 5) / 9)} ${toUnit || '°C'})`;
    }
    return toUnit ? `${fmt(rawNum)} ${fromUnit} (${toUnit})` : `${fmt(rawNum)} ${fromUnit}`;
  }

  // 9bj. {{Moeda}} / {{BRL}} / {{USD}} / {{EUR}} / {{Currency}}
  if (
    key === 'moeda' ||
    key === 'brl' ||
    key === 'usd' ||
    key === 'eur' ||
    key === 'currency'
  ) {
    const val = pickParam(call, ['1', 'amount', 'valor'], '0');
    const code = (
      pickParam(call, ['2', 'currency', 'codigo', 'código']) ||
      (key === 'brl' || key === 'usd' || key === 'eur' ? key : 'USD')
    ).toUpperCase();
    const symbolMap: Record<string, string> = {
      BRL: 'R$',
      USD: 'US$',
      EUR: '€',
      GBP: '£',
    };
    const prefix = symbolMap[code] ?? code;
    return `**${prefix} ${val}**`;
  }

  // 9bk. {{Coordenadas}} / {{Coord}} / {{Coordinates}}
  if (key === 'coordenadas' || key === 'coord' || key === 'coordinates') {
    const lat = pickParam(call, ['1', 'lat'], '0');
    const lon = pickParam(call, ['2', 'lon', 'lng'], '0');
    const mapUrl = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lon)}#map=12/${encodeURIComponent(lat)}/${encodeURIComponent(lon)}`;
    return `[📍 ${lat}, ${lon}](${mapUrl})`;
  }

  // 9bl. {{Idade}} / {{Age}} / {{Data de nascimento}} / {{Birth date and age}}
  if (
    key === 'idade' ||
    key === 'age' ||
    key === 'data de nascimento' ||
    key === 'birth date and age'
  ) {
    const y = Number.parseInt(pickParam(call, ['1', 'year', 'ano'], '2000'), 10);
    const m = Number.parseInt(pickParam(call, ['2', 'month', 'mes', 'mês'], '1'), 10);
    const d = Number.parseInt(pickParam(call, ['3', 'day', 'dia'], '1'), 10);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
      return 'Invalid date';
    }
    const today = new Date();
    let age = today.getFullYear() - y;
    const mDiff = today.getMonth() + 1 - m;
    if (mDiff < 0 || (mDiff === 0 && today.getDate() < d)) {
      age -= 1;
    }
    const dd = String(d).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    return `${y}-${mm}-${dd} (${Math.max(0, age)} years old)`;
  }

  // 9bm. {{Cor}} / {{Color sample}} / {{Swatch}}
  if (key === 'cor' || key === 'color sample' || key === 'swatch') {
    const hex = pickParam(call, ['1', 'hex', 'code', 'codigo'], '#2563EB');
    const label = pickParam(call, ['2', 'label', 'name', 'nome']);
    return label ? `\`${hex}\` (${label})` : `\`${hex}\``;
  }

  // 9bn. {{ISBN}} / {{DOI}} / {{ISSN}} / {{arXiv}} / {{PMID}} / {{PMC}} / {{OCLC}}
  if (
    key === 'isbn' ||
    key === 'doi' ||
    key === 'issn' ||
    key === 'arxiv' ||
    key === 'pmid' ||
    key === 'pmc' ||
    key === 'oclc'
  ) {
    const rawKind = pickParam(call, ['type', 'tipo'], key).toUpperCase();
    const id = pickParam(call, ['1', 'id', 'code', 'codigo', 'código'], '');
    if (!id) return `\`${rawKind}\``;
    if (rawKind === 'DOI') {
      return `[doi:${id}](https://doi.org/${encodeURIComponent(id)})`;
    }
    if (rawKind === 'ARXIV') {
      return `[arXiv:${id}](https://arxiv.org/abs/${encodeURIComponent(id)})`;
    }
    if (rawKind === 'PMID') {
      return `[PMID ${id}](https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(id)}/)`;
    }
    if (rawKind === 'PMC') {
      return `[PMC ${id}](https://pmc.ncbi.nlm.nih.gov/articles/${encodeURIComponent(id)}/)`;
    }
    if (rawKind === 'OCLC') {
      return `[OCLC ${id}](https://search.worldcat.org/title/${encodeURIComponent(id)})`;
    }
    return `**${rawKind}** \`${id}\``;
  }

  // 9bo. {{Sim}} / {{Yes}} / {{Não}} / {{No}} / {{Parcialmente}} / {{Maybe}} / {{Check}} / {{Cross}}
  if (
    key === 'sim' ||
    key === 'yes' ||
    key === 'nao' ||
    key === 'no' ||
    key === 'parcialmente' ||
    key === 'maybe' ||
    key === 'check' ||
    key === 'cross'
  ) {
    const customLabel = pickParam(call, ['1', 'text', 'texto', 'label']);
    if (key === 'sim' || key === 'yes' || key === 'check') {
      return `✅ ${customLabel || 'Yes'}`;
    }
    if (key === 'nao' || key === 'no' || key === 'cross') {
      return `❌ ${customLabel || 'No'}`;
    }
    return `⚠️ ${customLabel || 'Partial'}`;
  }

  // 9bp. {{Mais fontes}} / {{More citations needed}} / {{Refimprove}}
  if (
    key === 'mais fontes' ||
    key === 'more citations needed' ||
    key === 'refimprove' ||
    key === 'fontes insuficientes'
  ) {
    const section = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · More Citations Needed',
      title: section
        ? `The "${section}" section needs additional citations`
        : 'This article needs additional citations',
      body: 'Although this entry already contains some references, certain claims still require verifiable independent sources.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  // 9bq. {{Sem notas}} / {{No footnotes}} / {{More footnotes}} / {{Sem notas de rodapé}}
  if (
    key === 'sem notas' ||
    key === 'no footnotes' ||
    key === 'more footnotes' ||
    key === 'sem notas de rodape'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'This article lists a general bibliography at the end, but lacks inline citations (`<ref>`) linking specific statements to sources.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Inline Footnotes',
      title: 'Lacks inline citations',
      body: reason,
    });
  }

  // 9br. {{Fonte não confiável}} / {{Unreliable source}} / {{Fontes duvidosas}}
  if (
    key === 'fonte nao confiavel' ||
    key === 'unreliable source' ||
    key === 'fontes duvidosas'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Some cited references are blogs, forums, or sources lacking editorial oversight; replace them with reliable sources.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Source Reliability',
      title: 'Possible use of unreliable sources',
      body: reason,
    });
  }

  // 9bs. {{Conflito de interesses}} / {{COI}} / {{Conflict of interest}}
  if (
    key === 'conflito de interesses' ||
    key === 'coi' ||
    key === 'conflict of interest' ||
    key === 'edicao remunerada'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'A contributor with a personal or institutional connection to the subject may have edited this page. Please review neutrality.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Conflict of Interest',
      title: 'Possible editorial conflict of interest',
      body: reason,
    });
  }

  // 9bt. {{Contraditório}} / {{Contradict}} / {{Inconsistente}}
  if (key === 'contraditorio' || key === 'contradict' || key === 'inconsistente') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'This article contains conflicting data or claims across sections that need to be reconciled.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Factual Consistency',
      title: 'Potentially contradictory information',
      body: reason,
    });
  }

  // 9bu. {{Confuso}} / {{Confusing}} / {{Incompreensível}}
  if (key === 'confuso' || key === 'confusing' || key === 'incompreensivel') {
    const section = pickParam(call, ['section', 'secao', 'seção']);
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'The current wording may be unclear to general readers; please rewrite for clarity and cohesion.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Editorial Clarity',
      title: section ? `Unclear phrasing in "${section}"` : 'This article may be confusing or unclear',
      body: reason,
    });
  }

  // 9bv. {{Tom ensaístico}} / {{Ensaio}} / {{Essay-like}} / {{Opinativo}}
  if (
    key === 'tom ensaistico' ||
    key === 'ensaio' ||
    key === 'essay like' ||
    key === 'opinativo'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'The text reads like a personal essay or opinion piece. Rewrite in a neutral, encyclopedic tone backed by sources.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Encyclopedic Style',
      title: 'Written in an essay-like or opinionated tone',
      body: reason,
    });
  }

  // 9bw. {{Como fazer}} / {{Howto}} / {{Manual}} / {{Guia passo a passo}}
  if (
    key === 'como fazer' ||
    key === 'howto' ||
    key === 'manual' ||
    key === 'guia passo a passo'
  ) {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'This content is written like a how-to guide or step-by-step manual; present the subject descriptively and encyclopedically.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Manual Style',
      title: 'Contains "how-to" style instructions',
      body: reason,
    });
  }

  // 9bx. {{Exemplos excessivos}} / {{Excessive examples}} / {{Muitos exemplos}}
  if (
    key === 'exemplos excessivos' ||
    key === 'excessive examples' ||
    key === 'muitos exemplos'
  ) {
    const section = pickParam(call, ['section', 'secao', 'seção']);
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'This section contains redundant or trivial examples; keep only the most representative and sourced ones.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Editorial Curation',
      title: section ? `Excessive examples in "${section}"` : 'Excessive examples in this article',
      body: reason,
    });
  }

  // 9by. {{Tradução automática}} / {{Rough translation}} / {{Tradução de máquina}}
  if (
    key === 'traducao automatica' ||
    key === 'rough translation' ||
    key === 'traducao de maquina'
  ) {
    const lang = pickParam(call, ['language', 'lang', 'idioma', '1'], 'another language');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      `Passages of this text appear to be machine-translated from ${lang}; please review fluency, grammar, and terminology.`
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Translation Review',
      title: `Possible machine translation (${lang})`,
      body: reason,
    });
  }

  // 9bz. {{Especialista}} / {{Expert needed}} / {{Perito}} / {{Revisão especializada}}
  if (
    key === 'especialista' ||
    key === 'expert needed' ||
    key === 'perito' ||
    key === 'revisao especializada'
  ) {
    const area = pickParam(call, ['area', 'área', 'topic', 'tema', '1'], 'specialized field');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      `This article needs attention from an expert in ${area} to verify technical concepts and terminology.`
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Expert Attention',
      title: `Expert review requested (${area})`,
      body: reason,
    });
  }

  // 9ca. {{Sem categorias}} / {{Uncategorized}} / {{Sem categoria}} / {{Categorizar}}
  if (
    key === 'sem categorias' ||
    key === 'uncategorized' ||
    key === 'sem categoria' ||
    key === 'categorizar'
  ) {
    const suggestion = pickParam(call, ['suggestion', 'sugestao', 'sugestão', '1']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Taxonomy',
      title: 'Page lacks categories or topic tags',
      body: suggestion
        ? `Add an appropriate category and topic tags to this entry (initial suggestion: ${suggestion}).`
        : 'Assign this entry to a category and add topic tags to improve discoverability.',
    });
  }

  // 9cb. {{Sem imagem}} / {{Image requested}} / {{Falta imagem}} / {{Foto}}
  if (
    key === 'sem imagem' ||
    key === 'image requested' ||
    key === 'falta imagem' ||
    key === 'foto'
  ) {
    const subject = pickParam(
      call,
      ['description', 'descricao', 'descrição', 'topic', 'tema', '1'],
      'An open-licensed photograph, map, or explanatory diagram would help illustrate this article.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Image Requested',
      title: 'This article would benefit from an illustration',
      body: subject,
    });
  }

  // 9cc. {{Falta infobox}} / {{New infobox}} / {{Sem info}}
  if (key === 'falta infobox' || key === 'new infobox' || key === 'sem info') {
    const model = pickParam(call, ['model', 'modelo', 'type', 'tipo', '1'], 'Infobox');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Infobox Suggested',
      title: 'This article does not yet have an Infobox',
      body: `Consider adding \`{{${model}|...}}\` at the top of the page to summarize the subject's key attributes.`,
    });
  }

  // 9cd. {{Renomear}} / {{Mover}} / {{Requested move}} / {{Mudar título}}
  if (
    key === 'renomear' ||
    key === 'mover' ||
    key === 'requested move' ||
    key === 'mudar titulo'
  ) {
    const target = pickParam(call, ['suggestion', 'sugestao', 'sugestão', 'title', 'titulo', 'título', '1'], 'Proposed new title');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'It has been proposed to rename this page to reflect its most accurate and commonly used title.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Requested Move',
      title: `Proposed move to "${target}"`,
      body: reason,
    });
  }

  // 9ce. {{Introdução curta}} / {{Lead too short}} / {{Resumo curto}}
  if (key === 'introducao curta' || key === 'lead too short' || key === 'resumo curto') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'The lead section is too short; expand it to summarize the definition, context, and key highlights of the article.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Short Lead',
      title: 'The introductory section should be expanded',
      body: reason,
    });
  }

  // 9cf. {{Lista destacada}} / {{Featured list}}
  if (key === 'lista destacada' || key === 'featured list') {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Template · Featured List',
      title: 'Recognized as Featured List',
      body: 'This list meets the wiki editorial criteria for comprehensiveness, tabular organization, and verifiability.',
      meta: dateVal ? `Recognized on: ${dateVal}` : undefined,
    });
  }

  // 9cg. {{Conteúdo sensível}} / {{Content warning}} / {{Tema sensível}}
  if (key === 'conteudo sensivel' || key === 'content warning' || key === 'tema sensivel') {
    const topic = pickParam(
      call,
      ['topic', 'tema', '1'],
      'This page documents sensitive or delicate historical topics from a strictly informational perspective.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Content Warning',
      title: 'Sensitive topic notice',
      body: topic,
    });
  }

  // 9ch. {{Discussão encerrada}} / {{Closed}} / {{Consenso encerrado}} / {{Arquivado}}
  if (
    key === 'discussao encerrada' ||
    key === 'closed' ||
    key === 'consenso encerrado' ||
    key === 'arquivado'
  ) {
    const outcome = pickParam(
      call,
      ['outcome', 'resultado', 'consensus', 'consenso', '1'],
      'Community consensus recorded; discussion closed.'
    );
    const closedBy = pickParam(call, ['responsible', 'responsavel', 'responsável', '2']);
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Discussion Closed',
      title: 'Consensus outcome',
      body: outcome,
      meta: closedBy ? `Closed by: ${closedBy}` : undefined,
    });
  }

  // 9ci. {{Ping}} / {{Responder}} / {{Mention}} / {{Notificar}}
  if (key === 'ping' || key === 'responder' || key === 'mention' || key === 'notificar') {
    const users = call.positional.filter(Boolean);
    if (users.length === 0) return '**@Collaborator**';
    return users.map((u) => `[[usuario-${toWikiSlug(u.trim())}|@${u.trim()}]]`).join(', ');
  }

  // 9cj. {{Não assinou}} / {{Unsigned}} / {{Sem assinatura}}
  if (key === 'nao assinou' || key === 'unsigned' || key === 'sem assinatura') {
    const author = pickParam(call, ['1', 'user', 'usuario', 'usuário'], 'Collaborator');
    const timestamp = pickParam(call, ['2', 'date', 'data']);
    return timestamp
      ? `— *Unsigned comment added by [[usuario-${toWikiSlug(author)}|${author}]] (${timestamp})*`
      : `— *Unsigned comment added by [[usuario-${toWikiSlug(author)}|${author}]]*`;
  }

  // 9ck. {{Apoio}} / {{Support}} / {{Concordo}} / {{Discordo}} / {{Oppose}} / {{Contra}} / {{Neutro}} / {{Neutral}} / {{Comentário}}
  if (
    key === 'apoio' ||
    key === 'support' ||
    key === 'concordo' ||
    key === 'discordo' ||
    key === 'oppose' ||
    key === 'contra' ||
    key === 'neutro' ||
    key === 'neutral' ||
    key === 'comentario'
  ) {
    const custom = pickParam(call, ['1', 'text', 'texto']);
    if (key === 'apoio' || key === 'support' || key === 'concordo') {
      return `👍 **${custom || 'Support'}**`;
    }
    if (key === 'discordo' || key === 'oppose' || key === 'contra') {
      return `👎 **${custom || 'Oppose'}**`;
    }
    if (key === 'comentario') {
      return `💬 **${custom || 'Comment'}**`;
    }
    return `⚪ **${custom || 'Neutral'}**`;
  }

  // 9cl. {{Artigos principais}} / {{Details}} / {{Detalhes}}
  if (key === 'artigos principais' || key === 'details' || key === 'detalhes') {
    const links = call.positional
      .filter(Boolean)
      .map((item) => `[[${toWikiSlug(item.trim())}|${item.trim()}]]`);
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Main Articles',
      body:
        links.length > 0
          ? `For more details, see: ${links.join(' · ')}`
          : 'For more details, see [[start|Home]].',
    });
  }

  // 9cm. {{Citar imprensa}} / {{Citar comunicado}} / {{Cite press release}} / {{Comunicado}}
  if (
    key === 'citar imprensa' ||
    key === 'citar comunicado' ||
    key === 'cite press release' ||
    key === 'comunicado'
  ) {
    const title = pickParam(call, ['title', 'título', 'titulo', '1'], 'Official press release');
    const org = pickParam(call, ['institution', 'instituicao', 'instituição', 'publisher', 'emissor']);
    const dateVal = pickParam(call, ['date', 'data', 'year', 'ano']);
    const url = pickParam(call, ['url', 'link']);
    const formatted =
      url && (url.startsWith('https://') || url.startsWith('http://'))
        ? `[${title}](${url})`
        : `"${title}"`;
    const parts = [`${formatted} (Press release)`];
    if (org) parts.push(`— ${org}`);
    if (dateVal) parts.push(`(${dateVal})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  // 9cn. {{Citar mapa}} / {{Cite map}} / {{Mapa}}
  if (key === 'citar mapa' || key === 'cite map' || key === 'mapa') {
    const title = pickParam(call, ['title', 'título', 'titulo', '1'], 'Geographic Map');
    const carto = pickParam(call, ['cartography', 'cartografia', 'author', 'autor', 'publisher']);
    const scale = pickParam(call, ['scale', 'escala']);
    const year = pickParam(call, ['year', 'ano']);
    const parts = [`*${title}* [Map]`];
    if (carto) parts.push(`— ${carto}`);
    if (scale) parts.push(`Scale ${scale}`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  // 9co. {{Citar episódio}} / {{Cite episode}} / {{Episódio}}
  if (key === 'citar episodio' || key === 'cite episode' || key === 'episodio') {
    const title = pickParam(call, ['title', 'título', 'titulo', '1'], 'Episode');
    const series = pickParam(call, ['series', 'serie', 'série']);
    const season = pickParam(call, ['season', 'temporada']);
    const number = pickParam(call, ['number', 'numero', 'número']);
    const year = pickParam(call, ['year', 'ano', 'date', 'data']);
    const parts = [`"${title}"`];
    if (series) parts.push(`In: *${series}*`);
    if (season || number) parts.push(`(S${season || '?'} · Ep. ${number || '?'})`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  // 9cp. {{Citar jogo}} / {{Cite video game}} / {{Citar videogame}}
  if (key === 'citar jogo' || key === 'cite video game' || key === 'citar videogame') {
    const title = pickParam(call, ['title', 'título', 'titulo', '1'], 'Video Game');
    const dev = pickParam(call, ['developer', 'desenvolvedora', 'publisher']);
    const platform = pickParam(call, ['platform', 'plataforma']);
    const year = pickParam(call, ['year', 'ano']);
    const quote = pickParam(call, ['quote', 'citacao', 'citação']);
    const parts = [`*${title}*`];
    if (platform) parts.push(`[${platform}]`);
    if (dev) parts.push(`— ${dev}`);
    if (year) parts.push(`(${year})`);
    if (quote) parts.push(`"${quote}"`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  // 9cq. {{Citar conferência}} / {{Cite conference}} / {{Anais}}
  if (key === 'citar conferencia' || key === 'cite conference' || key === 'anais') {
    const title = pickParam(call, ['title', 'título', 'titulo', '1'], 'Conference Paper');
    const author = pickParam(call, ['author', 'autor']);
    const conf = pickParam(call, ['conference', 'conferencia', 'conferência', 'booktitle']);
    const year = pickParam(call, ['year', 'ano']);
    const parts: string[] = [];
    if (author) parts.push(`${author}.`);
    parts.push(`"${title}"`);
    if (conf) parts.push(`In: *${conf}*`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  // 9cr. {{Citar lei}} / {{Lei}} / {{Decreto}} / {{Cite act}}
  if (key === 'citar lei' || key === 'lei' || key === 'decreto' || key === 'cite act') {
    const num = pickParam(call, ['number', 'numero', 'número', '1'], 'Act');
    const title = pickParam(call, ['title', 'titulo', 'título', '2']);
    const juris = pickParam(call, ['jurisdiction', 'jurisdicao', 'jurisdição', 'country', 'pais', 'país']);
    const art = pickParam(call, ['article', 'artigo']);
    const parts = [`**${num}**`];
    if (title) parts.push(`(${title})`);
    if (art) parts.push(`— ${art}`);
    if (juris) parts.push(`· ${juris}`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  // 9cs. {{Citar relatório}} / {{Cite report}} / {{Relatório}} / {{Citar documento}}
  if (
    key === 'citar relatorio' ||
    key === 'cite report' ||
    key === 'relatorio' ||
    key === 'citar documento'
  ) {
    const title = pickParam(call, ['title', 'título', 'titulo', '1'], 'Technical Report');
    const inst = pickParam(call, ['institution', 'instituicao', 'instituição', 'publisher']);
    const year = pickParam(call, ['year', 'ano']);
    const url = pickParam(call, ['url', 'link']);
    const formatted =
      url && (url.startsWith('https://') || url.startsWith('http://'))
        ? `[${title}](${url})`
        : `"${title}"`;
    const parts = [`${formatted} (Report)`];
    if (inst) parts.push(`— ${inst}`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  // 9ct. Etiquetas inline de revisão: {{Carece de página}}, {{Ligação inativa}}, {{Exemplo necessário}}, {{Por quem?}}, {{Como?}}, {{Por quê?}}, {{Melhor fonte}}, {{Duvidoso}}
  if (
    key === 'carece de pagina' ||
    key === 'page needed' ||
    key === 'pagina?' ||
    key === 'ligacao inativa' ||
    key === 'dead link' ||
    key === 'link quebrado' ||
    key === 'exemplo necessario' ||
    key === 'example needed' ||
    key === 'exemplo?' ||
    key === 'por quem' ||
    key === 'por quem?' ||
    key === 'by whom' ||
    key === 'by whom?' ||
    key === 'segundo quem' ||
    key === 'segundo quem?' ||
    key === 'como' ||
    key === 'como?' ||
    key === 'how' ||
    key === 'how?' ||
    key === 'por que' ||
    key === 'por que?' ||
    key === 'porque' ||
    key === 'porque?' ||
    key === 'why' ||
    key === 'why?' ||
    key === 'melhor fonte' ||
    key === 'better source needed' ||
    key === 'fonte melhor' ||
    key === 'duvidoso' ||
    key === 'dubious' ||
    key === 'contestado'
  ) {
    const clean = key.replace(/\?$/, '');
    const dateVal = pickParam(call, ['date', 'data']);
    const labelMap: Record<string, string> = {
      'carece de pagina': 'page needed',
      'page needed': 'page needed',
      pagina: 'page needed',
      'ligacao inativa': dateVal ? `dead link (${dateVal})` : 'dead link',
      'dead link': dateVal ? `dead link (${dateVal})` : 'dead link',
      'link quebrado': 'dead link',
      'exemplo necessario': 'example needed',
      'example needed': 'example needed',
      exemplo: 'example needed',
      'por quem': 'by whom?',
      'by whom': 'by whom?',
      'segundo quem': 'by whom?',
      como: 'how?',
      how: 'how?',
      'por que': 'why?',
      porque: 'why?',
      why: 'why?',
      'melhor fonte': 'better source needed',
      'better source needed': 'better source needed',
      'fonte melhor': 'better source needed',
      duvidoso: 'dubious – discuss',
      dubious: 'dubious – discuss',
      contestado: 'disputed',
    };
    return `^[${labelMap[clean] ?? 'editorial note'}]^`;
  }

  // 9cu. {{Data}} / {{Date}}
  if (key === 'data' || key === 'date') {
    const day = Number.parseInt(pickParam(call, ['1', 'day', 'dia'], '1'), 10);
    const month = Number.parseInt(pickParam(call, ['2', 'month', 'mes', 'mês'], '1'), 10);
    const year = pickParam(call, ['3', 'year', 'ano'], '2026');
    const monthsEn = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    if (Number.isFinite(day) && Number.isFinite(month) && month >= 1 && month <= 12) {
      return `${monthsEn[month - 1]} ${day}, ${year}`;
    }
    return `${pickParam(call, ['1'], '01')}/${pickParam(call, ['2'], '01')}/${year}`;
  }

  // 9cv. {{Porcentagem}} / {{Pct}} / {{Percentage}}
  if (key === 'porcentagem' || key === 'pct' || key === 'percentage') {
    const part = Number.parseFloat(pickParam(call, ['1'], '0').replace(',', '.'));
    const total = Number.parseFloat(pickParam(call, ['2'], '100').replace(',', '.'));
    const decimals = Math.max(0, Math.min(4, Number.parseInt(pickParam(call, ['3'], '1'), 10) || 0));
    if (!Number.isFinite(part) || !Number.isFinite(total) || total === 0) {
      return '0%';
    }
    const pct = ((part / total) * 100).toFixed(decimals).replace(/\.?0+$/, '');
    return `${pct}%`;
  }

  // 9cw. {{IPA}} / {{AFI}} / {{Pronúncia}} / {{Pronunciation}}
  if (key === 'ipa' || key === 'afi' || key === 'pronuncia' || key === 'pronunciation') {
    const ipaText = pickParam(call, ['1', 'text', 'texto'], '...');
    return `IPA: \`/${ipaText}/\``;
  }

  // 9cx. {{Lang}} / {{Idioma}} / {{Estrangeiro}}
  if (key === 'lang' || key === 'idioma' || key === 'estrangeiro') {
    const code = pickParam(call, ['1', 'code', 'codigo', 'código'], 'en');
    const text = pickParam(call, ['2', 'text', 'texto'], '');
    return text ? `*${text}* (\`${code}\`)` : `\`${code}\``;
  }

  // 9cy. {{Nihongo}} / {{Japonês}}
  if (key === 'nihongo' || key === 'japones') {
    const term = pickParam(call, ['1'], 'Term');
    const kanji = pickParam(call, ['2']);
    const romaji = pickParam(call, ['3']);
    const inner = [kanji, romaji ? `*${romaji}*` : ''].filter(Boolean).join(', ');
    return inner ? `${term} (${inner})` : term;
  }

  // 9cz. {{Código}} / {{Code}} / {{Syntax}}
  if (key === 'codigo' || key === 'code' || key === 'syntax') {
    const snippet = pickParam(call, ['1', 'text', 'texto'], 'code()');
    return `\`${snippet}\``;
  }

  // 9da. {{Tag}} / {{HTMLtag}} / {{XML}}
  if (key === 'tag' || key === 'htmltag' || key === 'xml') {
    const tagName = pickParam(call, ['1', 'tag'], 'div').replace(/[<>]/g, '');
    const inner = pickParam(call, ['2', 'content', 'conteudo', 'conteúdo']);
    return inner ? `\`<${tagName}>${inner}</${tagName}>\`` : `\`<${tagName}>\``;
  }

  // 9db. {{Ocultar}} / {{Collapse}} / {{Esconder}} / {{Caixa expansível}}
  if (key === 'ocultar' || key === 'collapse' || key === 'esconder' || key === 'caixa expansivel') {
    const title = pickParam(call, ['title', 'titulo', 'título', '1'], 'Additional content');
    const body = pickParam(call, ['content', 'conteudo', 'conteúdo', 'text', 'texto', '2'], 'Additional details.');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Collapsible Box',
      title,
      body,
    });
  }

  // 9dc. {{Barra de progresso}} / {{Progresso}} / {{Progress bar}}
  if (key === 'barra de progresso' || key === 'progresso' || key === 'progress bar') {
    const rawPct = Number.parseFloat(pickParam(call, ['1', 'pct', 'value', 'valor'], '50').replace(',', '.'));
    const pct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, Math.round(rawPct))) : 50;
    const filled = Math.round(pct / 10);
    const bar = `${'█'.repeat(filled)}${'░'.repeat(10 - filled)}`;
    const caption = pickParam(call, ['2', 'text', 'texto', 'caption', 'legenda']);
    return caption ? `\`[${bar}]\` **${pct}%** — ${caption}` : `\`[${bar}]\` **${pct}%**`;
  }

  // 9dd. {{Efn}} / {{Nota explicativa}} / {{Notelist}}
  if (key === 'efn' || key === 'nota explicativa' || key === 'notelist') {
    const note = pickParam(call, ['1', 'text', 'texto'], 'Explanatory note.');
    return `<ref>[Note] ${note}</ref>`;
  }

  // 9de. {{Circa}} / {{Aprox}}
  if (key === 'circa' || key === 'aprox') {
    const start = pickParam(call, ['1'], '1500');
    const end = pickParam(call, ['2']);
    return end ? `c. ${start}–${end}` : `c. ${start}`;
  }

  // 9df. {{Século}} / {{Century}}
  if (key === 'seculo' || key === 'century') {
    const num = Number.parseInt(pickParam(call, ['1'], '21'), 10);
    const ordinal = (n: number): string => {
      if (!Number.isFinite(n) || n <= 0) return '21st';
      const mod100 = n % 100;
      if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
      switch (n % 10) {
        case 1: return `${n}st`;
        case 2: return `${n}nd`;
        case 3: return `${n}rd`;
        default: return `${n}th`;
      }
    };
    return `${ordinal(num)} century`;
  }

  // 9dg. {{Vandalismo}} / {{uw-vandalism}} / {{Teste}} / {{uw-test}} / {{Aviso spam}} / {{Remoção de conteúdo}}
  if (
    key === 'vandalismo' ||
    key === 'uw vandalism' ||
    key === 'aviso vandalismo' ||
    key === 'teste' ||
    key === 'uw test' ||
    key === 'edicao de teste' ||
    key === 'aviso spam' ||
    key === 'uw spam' ||
    key === 'links promocionais' ||
    key === 'remocao de conteudo' ||
    key === 'uw delete' ||
    key === 'apagamento indevido'
  ) {
    const page = pickParam(call, ['page', 'pagina', 'página', '1']);
    const pageSuffix = page ? ` on [[${toWikiSlug(page)}|${page}]]` : '';
    if (key === 'teste' || key === 'uw test' || key === 'edicao de teste') {
      return serializePredefinicaoBlock({
        variant: 'info',
        kicker: 'Talk · Test Edit',
        title: 'Welcome! A test edit was detected',
        body: `Your recent edit${pageSuffix} appears to have been a formatting test. To experiment freely without altering articles, please use a [[template-welcome|sandbox or test page]].`,
      });
    }
    if (key === 'aviso spam' || key === 'uw spam' || key === 'links promocionais') {
      return serializePredefinicaoBlock({
        variant: 'warning',
        kicker: 'Talk · Spam Warning',
        title: 'Please avoid adding promotional external links',
        body: `The links added${pageSuffix} appear commercial or promotional in nature. Review the [WikiMaker Usage Rules](#/terms) before adding external references.`,
      });
    }
    if (key === 'remocao de conteudo' || key === 'uw delete' || key === 'apagamento indevido') {
      return serializePredefinicaoBlock({
        variant: 'warning',
        kicker: 'Talk · Content Removal',
        title: 'Please explain removal of sourced content',
        body: `Portions of content${pageSuffix} were removed without explanation in the edit summary. Always explain substantial removals on the talk page.`,
      });
    }
    const level = pickParam(call, ['level', 'nivel', 'nível', '2'], '1');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: `Talk · Vandalism Warning (Level ${level})`,
      title: 'Unconstructive or disruptive editing detected',
      body: `Your recent edit${pageSuffix} reverted or damaged informational content and has been undone. Repeated disruptive edits may result in an account block under the [Usage Rules](#/terms).`,
    });
  }

  // 9dh. {{Sem consenso}} / {{Discutido}} / {{Debate em curso}}
  if (key === 'sem consenso' || key === 'discutido' || key === 'debate em curso') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Recent changes on this page have not yet reached consensus; please discuss on the talk page before editing again.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · No Consensus',
      title: 'Content awaiting editorial consensus',
      body: reason,
    });
  }

  // 9di. {{Fusão de histórico}} / {{History merge}} / {{Histmerge}}
  if (key === 'fusao de historico' || key === 'history merge' || key === 'histmerge') {
    const target = pickParam(call, ['target', 'alvo', '1'], 'start');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'A technical history merge has been requested between parallel page versions to preserve attribution.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Technical Maintenance',
      title: `History merge requested with [[${toWikiSlug(target)}|${target}]]`,
      body: reason,
    });
  }

  // 9dj. {{Wikcionário}} / {{Wikisource}} / {{Wikinotícias}} / {{Não enciclopédico}}
  if (
    key === 'wikcionario' ||
    key === 'transwiki' ||
    key === 'dicionario' ||
    key === 'wikisource' ||
    key === 'texto integral' ||
    key === 'documento fonte' ||
    key === 'wikinoticias' ||
    key === 'estilo jornalistico' ||
    key === 'noticiario' ||
    key === 'nao enciclopedico' ||
    key === 'unencyclopedic' ||
    key === 'fora do escopo'
  ) {
    if (key === 'wikisource' || key === 'texto integral' || key === 'documento fonte') {
      const work = pickParam(call, ['work', 'obra', '1'], 'this document');
      return serializePredefinicaoBlock({
        variant: 'info',
        kicker: 'Template · Wikisource',
        title: 'Primary source text or full document',
        body: `In an encyclopedia, "${work}" should be analyzed and historically contextualized rather than transcribed verbatim in full.`,
      });
    }
    if (key === 'wikinoticias' || key === 'estilo jornalistico' || key === 'noticiario') {
      const reason = pickParam(
        call,
        ['reason', 'motivo', '1'],
        'The text adopts a breaking-news reporting style; rewrite with encyclopedic perspective and retrospective context.'
      );
      return serializePredefinicaoBlock({
        variant: 'warning',
        kicker: 'Template · Wikinews Style',
        title: 'Written like a news report',
        body: reason,
      });
    }
    if (key === 'nao enciclopedico' || key === 'unencyclopedic' || key === 'fora do escopo') {
      const reason = pickParam(
        call,
        ['reason', 'motivo', '1'],
        'The current content appears to be outside encyclopedic scope (pamphlet, announcement, or personal essay).'
      );
      return serializePredefinicaoBlock({
        variant: 'alert',
        kicker: 'Template · Encyclopedic Scope',
        title: 'Potentially unencyclopedic content',
        body: reason,
      });
    }
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'This entry is limited to a dictionary definition; expand it with encyclopedic context or move it to a glossary.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Wiktionary',
      title: 'Reads like a dictionary definition',
      body: reason,
    });
  }

  // 9dk. {{Variante linguística}} / {{pt-BR}} / {{pt-PT}} / {{Ortografia}}
  if (key === 'variante linguistica' || key === 'pt br' || key === 'pt pt' || key === 'ortografia') {
    const variant = pickParam(
      call,
      ['variant', 'variante', '1'],
      key === 'pt pt' ? 'European Portuguese' : key === 'pt br' ? 'Brazilian Portuguese' : 'US English'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Language Variant',
      title: `Article written in ${variant}`,
      body: `To maintain stylistic consistency, please preserve this spelling and regional variant (${variant}) when editing this article.`,
    });
  }

  // 9dl. {{Linguagem técnica}} / {{Technical}} / {{Jargão}}
  if (key === 'linguagem tecnica' || key === 'technical' || key === 'jargao') {
    const area = pickParam(call, ['area', 'área', '1'], 'a specialized field');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      `This article may be too technical for general readers unfamiliar with ${area}; please make the lead more accessible.`
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Editorial Accessibility',
      title: 'Overly technical language',
      body: reason,
    });
  }

  // 9dm. {{Secção longa}} / {{Overly detailed}} / {{Detalhamento excessivo}}
  if (
    key === 'secao longa' ||
    key === 'seccao longa' ||
    key === 'overly detailed' ||
    key === 'detalhamento excessivo'
  ) {
    const sec = pickParam(call, ['section', 'secao', 'seção', '1'], 'This section');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Contains excessive detail for an encyclopedic summary; please condense to the main points.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Editorial Conciseness',
      title: `Excessive detail in "${sec}"`,
      body: reason,
    });
  }

  // 9dn. {{Atualizar após}} / {{Update after}} / {{Prazo}}
  if (key === 'atualizar apos' || key === 'update after' || key === 'prazo') {
    const year = pickParam(call, ['1', 'year', 'ano', 'date', 'data'], '2027');
    const note = pickParam(
      call,
      ['2', 'reason', 'motivo'],
      `This section contains a forecast or term scheduled for review after ${year}.`
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: `Template · Scheduled Review (${year})`,
      title: `Update after ${year}`,
      body: note,
    });
  }

  // 9do. {{Morte recente}} / {{Recent death}} / {{Falecimento recente}}
  if (key === 'morte recente' || key === 'recent death' || key === 'falecimento recente') {
    const name = pickParam(call, ['name', 'nome', '1'], options?.currentTitle || 'this person');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Recent Death',
      title: `This article documents the recent death of ${name}`,
      body: 'Biographical information may evolve rapidly; add only facts confirmed by reliable, independent sources.',
    });
  }

  // 9dp. {{Homônimos}} / {{Surname}} / {{Given name}} / {{Lista de nomes}}
  if (key === 'homonimos' || key === 'surname' || key === 'given name' || key === 'lista de nomes') {
    const term = pickParam(call, ['1', 'name', 'nome'], options?.currentTitle || 'this name');
    return serializePredefinicaoBlock({
      variant: 'disambiguation',
      kicker: 'Template · Name Index',
      title: `List of articles sharing the name "${term}"`,
      body: 'This page lists people, works, or places sharing this given name or surname.',
    });
  }

  // 9dq. Esboços Temáticos ({{Esboço-bio}}, {{Esboço-geo}}, {{Esboço-ciência}}, {{Esboço-jogos}})
  if (
    key === 'esboco bio' ||
    key === 'bio stub' ||
    key === 'esboco biografia' ||
    key === 'esboco geo' ||
    key === 'geo stub' ||
    key === 'esboco geografia' ||
    key === 'esboco ciencia' ||
    key === 'science stub' ||
    key === 'esboco tecnologia' ||
    key === 'esboco jogos' ||
    key === 'vg stub' ||
    key === 'esboco videogame'
  ) {
    const defaultArea = key.includes('bio')
      ? 'Biographies'
      : key.includes('geo')
        ? 'Geography & Locations'
        : key.includes('jogos') || key.includes('vg') || key.includes('videogame')
          ? 'Video Games'
          : 'Science & Technology';
    const topic = pickParam(call, ['1', 'topic', 'tema', 'area'], defaultArea);
    return serializePredefinicaoBlock({
      variant: 'stub',
      kicker: `Template · Stub (${defaultArea})`,
      title: `This article about ${topic} is a stub`,
      body: 'You can help expand this article by adding sections, verifiable facts, and reliable references.',
    });
  }

  // 9dr. {{WikiProjeto}} / {{WikiProject}} / {{Projeto editorial}}
  if (key === 'wikiprojeto' || key === 'wikiproject' || key === 'projeto editorial') {
    const project = pickParam(call, ['project', 'projeto', '1'], 'WikiMaker Editorial');
    const quality = pickParam(call, ['quality', 'qualidade', '2'], '3');
    const importance = pickParam(call, ['importance', 'importancia', 'importância', '3'], 'Medium');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: `WikiProject · ${project}`,
      title: `Within the scope of WikiProject ${project}`,
      body: `Editorial assessment — Quality: Level ${quality} · Importance: ${importance}.`,
    });
  }

  // 9ds. {{Arquivo automático}} / {{Autoarchive}} / {{Configuração arquivo}}
  if (key === 'arquivo automatico' || key === 'autoarchive' || key === 'configuracao arquivo') {
    const days = pickParam(call, ['days', 'dias', '1'], '90');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Talk · Auto-archiving',
      title: `Inactive threads archived after ${days} days`,
      body: 'Discussions without new replies during the configured period are moved to the historical archive to keep this page organized.',
    });
  }

  // 9dt. {{Em votação}} / {{RfC}} / {{Consulta pública}}
  if (key === 'em votacao' || key === 'rfc' || key === 'consulta publica') {
    const topic = pickParam(call, ['topic', 'tema', '1'], 'Open community editorial proposal');
    const deadline = pickParam(call, ['deadline', 'prazo', '2'], 'Open');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Request for Comment · Open Vote',
      title: topic,
      body: 'Contributors are invited to share policy-based arguments before the discussion closes.',
      meta: `Deadline: ${deadline}`,
    });
  }

  // 9du. {{Página de usuário}} / {{Userpage}} / {{Perfil colaborador}}
  if (key === 'pagina de usuario' || key === 'userpage' || key === 'perfil colaborador') {
    const user = pickParam(call, ['user', 'usuario', 'usuário', '1'], 'Collaborator');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Namespace · User',
      title: `This is the user page for ${user}`,
      body: 'This page belongs to the WikiMaker user namespace for contributor profiles and editorial notes — it is not an encyclopedia article.',
    });
  }

  // 9dv. {{Página de testes}} / {{Sandbox}} / {{Rascunho}}
  if (key === 'pagina de testes' || key === 'sandbox' || key === 'rascunho') {
    const author = pickParam(call, ['author', 'autor', 'user', 'usuario', '1']);
    return serializePredefinicaoBlock({
      variant: 'wip',
      kicker: 'Template · Draft / Sandbox',
      title: author ? `${author}'s sandbox page` : 'Personal sandbox and draft page',
      body: 'Experimental workspace intended for testing Markdown formatting, tables, citations, and templates before publishing.',
    });
  }

  // 9dw. {{Hatnote}} / {{Nota topo}} / {{Distinguir}} / {{Distinguish2}} / {{Ver categoria}}
  if (key === 'hatnote' || key === 'nota topo') {
    const text = pickParam(call, ['1', 'text', 'texto'], 'Editorial orientation note.');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Hatnote',
      body: text,
    });
  }
  if (key === 'distinguir' || key === 'distinguish2') {
    const text = pickParam(call, ['1', 'text', 'texto'], 'Not to be confused with [[start|Home]].');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Hatnote · Distinguish',
      body: text,
    });
  }
  if (key === 'ver categoria' || key === 'see category' || key === 'categoria') {
    const cat = pickParam(call, ['1', 'category', 'categoria'], 'General');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Related Category',
      body: `Explore more articles grouped under category **${cat}**.`,
    });
  }

  // 9dx. {{Tracklist}} / {{Lista de faixas}} / {{Faixas}}
  if (key === 'tracklist' || key === 'lista de faixas' || key === 'faixas') {
    const title = pickParam(call, ['title', 'titulo', 'título'], 'Track listing');
    const tracks = call.orderedEntries
      .filter((e) => !['titulo', 'título', 'title'].includes(normalizeTemplateKey(e.key)) && e.value)
      .map((e, idx) => `${idx + 1}. ${e.value}`);
    const body = tracks.length > 0 ? tracks.join(' · ') : '1. Main Track (3:30)';
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Audio · Tracklist',
      title,
      body,
    });
  }

  // 9dy. {{Cronologia}} / {{Timeline}} / {{Linha do tempo}}
  if (key === 'cronologia' || key === 'timeline' || key === 'linha do tempo') {
    const theme = pickParam(call, ['theme', 'tema', 'title', 'titulo', 'título'], 'Timeline');
    const prev = pickParam(call, ['prev', 'anterior'], 'Previous');
    const curr = pickParam(call, ['current', 'atual', '1'], 'Current');
    const next = pickParam(call, ['next', 'proximo', 'próximo'], 'Next');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: `Timeline · ${theme}`,
      body: `← ${prev}  ·  **${curr}**  ·  ${next} →`,
    });
  }

  // 9dz. {{Sucessão}} / {{Succession box}} / {{Antecessor}}
  if (key === 'sucessao' || key === 'succession box' || key === 'antecessor') {
    const role = pickParam(call, ['role', 'cargo', 'title', 'titulo', 'título', '1'], 'Role');
    const period = pickParam(call, ['period', 'periodo', 'período'], '');
    const prev = pickParam(call, ['predecessor', 'antecessor', 'before'], '—');
    const next = pickParam(call, ['successor', 'sucessor', 'after'], '—');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Succession Box',
      title: period ? `${role} (${period})` : role,
      body: `Preceded by: **${prev}**  |  Succeeded by: **${next}**`,
    });
  }

  // 9ea. {{Commons}} / {{Link Wikcionário}} / {{Link Wikiquote}}
  if (
    key === 'commons' ||
    key === 'wikimedia commons' ||
    key === 'galeria' ||
    key === 'link wikcionario' ||
    key === 'wiktionary' ||
    key === 'definicao' ||
    key === 'link wikiquote' ||
    key === 'citacoes relacionadas'
  ) {
    const term = pickParam(call, ['1', 'topic', 'tema', 'term', 'termo'], options?.currentTitle || 'Topic');
    if (key.includes('wikcionar') || key === 'wiktionary' || key === 'definicao') {
      return serializePredefinicaoBlock({
        variant: 'navigation',
        kicker: 'Sister Project · Wiktionary',
        body: `Look up the lexical definition and etymology of **${term}** in the collaborative dictionary.`,
      });
    }
    if (key.includes('wikiquote') || key === 'citacoes relacionadas') {
      return serializePredefinicaoBlock({
        variant: 'navigation',
        kicker: 'Sister Project · Wikiquote',
        body: `Browse collected quotations and notable phrases related to **${term}**.`,
      });
    }
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Media Repository · Commons',
      body: `Explore open-licensed images, audio, and diagrams in the gallery for **${term}**.`,
    });
  }

  // 9eb. Citações adicionais (<ref>) — Podcast, Entrevista, Discurso, Tweet, Arquivo, Software, Patente, Nota de rodapé
  if (key === 'citar podcast' || key === 'cite podcast' || key === 'podcast') {
    const title = pickParam(call, ['title', 'título', 'titulo', '1'], 'Podcast Episode');
    const show = pickParam(call, ['program', 'programa', 'podcast', 'series']);
    const host = pickParam(call, ['host', 'apresentador', 'author', 'autor']);
    const year = pickParam(call, ['year', 'ano', 'date', 'data']);
    const parts = [`"${title}" (Podcast)`];
    if (show) parts.push(`In: *${show}*`);
    if (host) parts.push(`— ${host}`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }
  if (key === 'citar entrevista' || key === 'cite interview' || key === 'entrevista') {
    const subject = pickParam(call, ['interviewee', 'entrevistado', 'subject', '1'], 'Interviewee');
    const title = pickParam(call, ['title', 'titulo', 'título'], 'Interview');
    const inter = pickParam(call, ['interviewer', 'entrevistador', 'outlet', 'veiculo']);
    const year = pickParam(call, ['year', 'ano', 'date', 'data']);
    const parts = [`${subject}. "${title}" (Interview)`];
    if (inter) parts.push(`— ${inter}`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }
  if (key === 'citar discurso' || key === 'cite speech' || key === 'discurso') {
    const speaker = pickParam(call, ['author', 'autor', 'speaker', 'orador', '1'], 'Speaker');
    const title = pickParam(call, ['title', 'titulo', 'título'], 'Speech');
    const event = pickParam(call, ['event', 'evento']);
    const year = pickParam(call, ['year', 'ano', 'date', 'data']);
    const parts = [`${speaker}. "${title}"`];
    if (event) parts.push(`(${event})`);
    if (year) parts.push(`— ${year}`);
    return `<ref>${parts.join(' ')}</ref>`;
  }
  if (key === 'citar tweet' || key === 'citar post' || key === 'cite tweet' || key === 'rede social') {
    const user = pickParam(call, ['user', 'usuario', 'usuário', '1'], '@account');
    const text = pickParam(call, ['text', 'texto', '2'], 'Official post');
    const dateVal = pickParam(call, ['date', 'data']);
    const parts = [`${user}: "${text}"`];
    if (dateVal) parts.push(`(${dateVal})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }
  if (key === 'citar arquivo' || key === 'cite archive' || key === 'arquivo historico') {
    const doc = pickParam(call, ['document', 'documento', 'title', 'titulo', 'título', '1'], 'Archival Document');
    const archive = pickParam(call, ['archive', 'acervo', 'arquivo', 'repository']);
    const fund = pickParam(call, ['collection', 'fundo', 'colecao', 'coleção']);
    const year = pickParam(call, ['year', 'ano']);
    const parts = [`"${doc}"`];
    if (fund) parts.push(`— ${fund}`);
    if (archive) parts.push(`[${archive}]`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }
  if (key === 'citar software' || key === 'cite software' || key === 'manual software') {
    const name = pickParam(call, ['name', 'nome', 'title', 'titulo', 'título', '1'], 'Software');
    const ver = pickParam(call, ['version', 'versao', 'versão']);
    const dev = pickParam(call, ['developer', 'desenvolvedor', 'author', 'autor']);
    const year = pickParam(call, ['year', 'ano']);
    const parts = [`*${name}*`];
    if (ver) parts.push(`v${ver}`);
    if (dev) parts.push(`— ${dev}`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }
  if (key === 'citar patente' || key === 'cite patent' || key === 'patente') {
    const num = pickParam(call, ['number', 'numero', 'número', '1'], 'PAT-0001');
    const title = pickParam(call, ['title', 'titulo', 'título']);
    const holder = pickParam(call, ['holder', 'titular', 'inventor', 'assignee']);
    const year = pickParam(call, ['year', 'ano']);
    const parts = [`Patent **${num}**`];
    if (title) parts.push(`— "${title}"`);
    if (holder) parts.push(`(${holder})`);
    if (year) parts.push(`[${year}]`);
    return `<ref>${parts.join(' ')}</ref>`;
  }
  if (key === 'nota de rodape' || key === 'refn' || key === 'observacao') {
    const note = pickParam(call, ['1', 'text', 'texto'], 'Editorial note.');
    return `<ref>${note}</ref>`;
  }

  // 9ec. Utilitários de data, matemática, tipografia, tabelas e ícones
  if (key === 'data de falecimento' || key === 'death date and age' || key === 'falecimento') {
    const dy = Number.parseInt(pickParam(call, ['1'], '2015'), 10);
    const dm = Number.parseInt(pickParam(call, ['2'], '1'), 10);
    const dd = Number.parseInt(pickParam(call, ['3'], '1'), 10);
    const by = Number.parseInt(pickParam(call, ['4'], '1940'), 10);
    const bm = Number.parseInt(pickParam(call, ['5'], '1'), 10);
    const bd = Number.parseInt(pickParam(call, ['6'], '1'), 10);
    if (!Number.isFinite(dy) || !Number.isFinite(by)) return 'Invalid date';
    let age = dy - by;
    if (dm < bm || (dm === bm && dd < bd)) age -= 1;
    const pad = (n: number) => String(Math.max(1, n)).padStart(2, '0');
    return `${dy}-${pad(dm)}-${pad(dd)} (${Math.max(0, age)} years old)`;
  }
  if (key === 'inicio e fim' || key === 'start and end dates' || key === 'periodo') {
    const start = pickParam(call, ['1', 'start', 'inicio', 'início'], '2020');
    const end = pickParam(call, ['2', 'end', 'fim'], 'present');
    return `${start}–${end}`;
  }
  if (key === 'duracao' || key === 'duration' || key === 'tempo') {
    const a = pickParam(call, ['1'], '0');
    const b = pickParam(call, ['2']);
    const c = pickParam(call, ['3']);
    if (c) return `${a} h ${b || '0'} min ${c} s`;
    if (b) return `${a} min ${b} s`;
    return `${a} min`;
  }
  if (key === 'formatnum' || key === 'numero' || key === 'val') {
    const raw = pickParam(call, ['1'], '0');
    const unit = pickParam(call, ['2', 'unit', 'unidade']);
    const num = Number.parseFloat(raw.replace(/\s+/g, '').replace(',', '.'));
    const formatted = Number.isFinite(num) ? num.toLocaleString('en-US') : raw;
    return unit ? `${formatted} ${unit}` : formatted;
  }
  if (key === 'fracao' || key === 'frac' || key === 'sfrac') {
    const a = pickParam(call, ['1'], '1');
    const b = pickParam(call, ['2'], '2');
    const c = pickParam(call, ['3']);
    return c ? `${a} ${b}/${c}` : `${a}/${b}`;
  }
  if (key === 'raiz' || key === 'sqrt' || key === 'radic') {
    const val = pickParam(call, ['1'], '2');
    const idx = pickParam(call, ['2']);
    if (idx === '3') return `∛${val}`;
    if (idx) return `^${idx}^√${val}`;
    return `√${val}`;
  }
  if (key === 'math' || key === 'formula' || key === 'equacao') {
    const fallbackNamed =
      call.orderedEntries[0]?.isNamed
        ? `${call.orderedEntries[0].key}=${call.orderedEntries[0].value}`
        : '';
    const expr = pickParam(call, ['1'], fallbackNamed || 'E = mc²');
    return `*${expr}*`;
  }
  if (key === 'sub' || key === 'subscrito') {
    const val = pickParam(call, ['1'], '2');
    const subMap: Record<string, string> = {
      '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
      '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
      '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
      a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ', i: 'ᵢ', n: 'ₙ',
    };
    const converted = [...val].map((ch) => subMap[ch] ?? ch).join('');
    return converted !== val ? converted : `~${val}~`;
  }
  if (key === 'sup' || key === 'sobrescrito') {
    const val = pickParam(call, ['1'], '2');
    const supMap: Record<string, string> = {
      '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
      '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
      '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
      n: 'ⁿ', i: 'ⁱ',
    };
    const converted = [...val].map((ch) => supMap[ch] ?? ch).join('');
    return converted !== val ? converted : `^${val}^`;
  }
  if (key === 'sigla' || key === 'abbr' || key === 'abreviacao') {
    const abbr = pickParam(call, ['1'], 'UN');
    const meaning = pickParam(call, ['2']);
    return meaning ? `**${abbr}** (${meaning})` : `**${abbr}**`;
  }
  if (key === 'nowrap' || key === 'sem quebra') {
    return pickParam(call, ['1'], '');
  }
  if (key === 'clear' || key === 'espaco' || key === 'separador') {
    return '\n\n---\n\n';
  }
  if (key === 'n/a' || key === 'na' || key === 'desconhecido' || key === 'tbd') {
    const custom = pickParam(call, ['1']);
    if (custom) return `— *${custom}*`;
    return key === 'tbd' ? '⏳ *TBD*' : '— *N/A*';
  }
  if (key === 'estrelas' || key === 'rating' || key === 'nota estrelas') {
    const scoreRaw = Number.parseFloat(pickParam(call, ['1'], '4').replace(',', '.'));
    const maxRaw = Number.parseInt(pickParam(call, ['2'], '5'), 10);
    const max = Number.isFinite(maxRaw) && maxRaw > 0 && maxRaw <= 10 ? maxRaw : 5;
    const score = Number.isFinite(scoreRaw) ? Math.max(0, Math.min(max, Math.round(scoreRaw))) : 4;
    return `${'★'.repeat(score)}${'☆'.repeat(max - score)} (${scoreRaw}/${max})`;
  }
  if (key === 'bandeira' || key === 'flag' || key === 'flagicon' || key === 'pais bandeira') {
    const rawCountry = pickParam(call, ['1', 'country', 'pais', 'país'], 'Brazil');
    const normCountry = normalizeTemplateKey(rawCountry);
    const flagMap: Record<string, [string, string]> = {
      brasil: ['🇧🇷', 'Brazil'],
      brazil: ['🇧🇷', 'Brazil'],
      br: ['🇧🇷', 'Brazil'],
      portugal: ['🇵🇹', 'Portugal'],
      pt: ['🇵🇹', 'Portugal'],
      angola: ['🇦🇴', 'Angola'],
      mocambique: ['🇲🇿', 'Mozambique'],
      mozambique: ['🇲🇿', 'Mozambique'],
      'cabo verde': ['🇨🇻', 'Cape Verde'],
      'cape verde': ['🇨🇻', 'Cape Verde'],
      'estados unidos': ['🇺🇸', 'United States'],
      'united states': ['🇺🇸', 'United States'],
      eua: ['🇺🇸', 'United States'],
      usa: ['🇺🇸', 'United States'],
      us: ['🇺🇸', 'United States'],
      'reino unido': ['🇬🇧', 'United Kingdom'],
      'united kingdom': ['🇬🇧', 'United Kingdom'],
      uk: ['🇬🇧', 'United Kingdom'],
      gb: ['🇬🇧', 'United Kingdom'],
      japao: ['🇯🇵', 'Japan'],
      japan: ['🇯🇵', 'Japan'],
      jp: ['🇯🇵', 'Japan'],
      franca: ['🇫🇷', 'France'],
      france: ['🇫🇷', 'France'],
      fr: ['🇫🇷', 'France'],
      alemanha: ['🇩🇪', 'Germany'],
      germany: ['🇩🇪', 'Germany'],
      de: ['🇩🇪', 'Germany'],
      espanha: ['🇪🇸', 'Spain'],
      spain: ['🇪🇸', 'Spain'],
      es: ['🇪🇸', 'Spain'],
      italia: ['🇮🇹', 'Italy'],
      italy: ['🇮🇹', 'Italy'],
      it: ['🇮🇹', 'Italy'],
      argentina: ['🇦🇷', 'Argentina'],
      ar: ['🇦🇷', 'Argentina'],
      canada: ['🇨🇦', 'Canada'],
      ca: ['🇨🇦', 'Canada'],
      mexico: ['🇲🇽', 'Mexico'],
      china: ['🇨🇳', 'China'],
      coreia: ['🇰🇷', 'South Korea'],
      'coreia do sul': ['🇰🇷', 'South Korea'],
      'south korea': ['🇰🇷', 'South Korea'],
      india: ['🇮🇳', 'India'],
      suecia: ['🇸🇪', 'Sweden'],
      sweden: ['🇸🇪', 'Sweden'],
      suica: ['🇨🇭', 'Switzerland'],
      switzerland: ['🇨🇭', 'Switzerland'],
      holanda: ['🇳🇱', 'Netherlands'],
      'paises baixos': ['🇳🇱', 'Netherlands'],
      netherlands: ['🇳🇱', 'Netherlands'],
      uniao: ['🇪🇺', 'European Union'],
      'european union': ['🇪🇺', 'European Union'],
      ue: ['🇪🇺', 'European Union'],
    };
    const hit = flagMap[normCountry];
    return hit ? `${hit[0]} ${hit[1]}` : `🏳️ ${rawCountry}`;
  }
  if (key === 'site oficial' || key === 'official website' || key === 'links externos') {
    const rawUrl = pickParam(call, ['1', 'url'], 'https://example.org');
    const label = pickParam(call, ['2', 'title', 'titulo', 'título', 'name', 'nome'], 'Official website');
    const safeUrl = rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `https://${rawUrl}`;
    return `🌐 [${label}](${safeUrl})`;
  }
  if (key === 'controle de autoridade' || key === 'authority control' || key === 'viaf') {
    const entries: string[] = [];
    const viaf = pickParam(call, ['viaf']);
    const orcid = pickParam(call, ['orcid']);
    const lccn = pickParam(call, ['lccn']);
    const gnd = pickParam(call, ['gnd']);
    const isni = pickParam(call, ['isni']);
    const lattes = pickParam(call, ['lattes']);
    if (viaf) entries.push(`[VIAF: ${viaf}](https://viaf.org/viaf/${encodeURIComponent(viaf)})`);
    if (orcid) entries.push(`[ORCID: ${orcid}](https://orcid.org/${encodeURIComponent(orcid)})`);
    if (lccn) entries.push(`LCCN: \`${lccn}\``);
    if (gnd) entries.push(`GND: \`${gnd}\``);
    if (isni) entries.push(`ISNI: \`${isni}\``);
    if (lattes) entries.push(`Lattes: \`${lattes}\``);
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Authority Control',
      body:
        entries.length > 0
          ? entries.join(' · ')
          : 'International bibliographic authority identifiers (VIAF, ORCID, LCCN, GND).',
    });
  }

  // 10. {{Ecossistema WazzimaGiygg}} / {{WazzimaGiygg}} / {{A Verdade}}
  if (
    key === 'ecossistema wazzimagiygg' ||
    key === 'wazzimagiygg' ||
    key === 'wikipedia dossie' ||
    key === 'a verdade'
  ) {
    return serializePredefinicaoBlock({
      variant: 'ecosystem',
      kicker: 'Template · WazzimaGiygg Ecosystem',
      title: 'Part of the wazzimagiygg.com Project Network',
      body: 'Explore [NotMediaWiki](https://notmediawiki.wazzimagiygg.com/), [WikiWazzimaGiygg](https://wikiwazzimagiygg.wazzimagiygg.com/), [Jornal](https://jornal.wazzimagiygg.com/), [Core](https://core.wazzimagiygg.com/), and the Wikipedia dossier at [wazzimagiygg.com/averdade/](https://wazzimagiygg.com/averdade/).',
      meta: 'Internal dossiers: [[ecossistema-wazzimagiygg|Ecosystem Products]] · [[dossie-wikipedia-abusos|Wikipedia Abuses Dossier]]',
    });
  }

  // 10b. Additional Wikipedia Notices & Policies ({{Tone}}, {{Synthesis}}, {{One source}}, {{Third-party}}, {{Autobiography}}, {{Very long}}, {{Underlinked}}, {{Bare URLs}}, {{External links}}, {{Historical}}, {{Policy}}, {{Guideline}})
  if (key === 'tone' || key === 'tom' || key === 'inappropriate tone' || key === 'estilo') {
    const sec = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Tone & Style',
      title: sec
        ? `The tone of "${sec}" may not reflect encyclopedic style`
        : 'This article’s tone or style may not reflect encyclopedic writing',
      body: 'Please rewrite informal, dramatic, or subjective phrasing into clear, neutral, third-person prose.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'synthesis' || key === 'sintese inedita' || key === 'synth' || key === 'wp synth') {
    const sec = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Original Synthesis',
      title: sec
        ? `Possible original synthesis in "${sec}"`
        : 'This article may contain improper synthesis of published material',
      body: 'Do not combine material from multiple sources to reach or imply a conclusion not explicitly stated by any of the cited works.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'one source' || key === 'fonte unica' || key === 'single source' || key === 'unica fonte') {
    const sec = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · One Source',
      title: sec
        ? `"${sec}" relies largely on a single source`
        : 'This article relies largely or entirely on a single source',
      body: 'Relevant discussion may be found on the talk page. Please help improve this entry by introducing citations to additional independent sources.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (
    key === 'third party' ||
    key === 'fontes independentes' ||
    key === 'third party sources' ||
    key === 'fontes de terceiros'
  ) {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Independent Sources',
      title: 'May rely excessively on sources too closely associated with the subject',
      body: 'Potentially unreliable or affiliated citations should be replaced or supplemented with independent, secondary third-party coverage.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'autobiography' || key === 'autobiografia') {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Autobiography',
      title: 'This article resembles an autobiography or self-published profile',
      body: 'Wikipedia entries should be written neutrally by uninvolved contributors and grounded in independent published sources.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'very long' || key === 'too long' || key === 'artigo longo' || key === 'muito longo') {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Length & Readability',
      title: 'This article may be too long to read and navigate comfortably',
      body: 'Consider splitting long sections into dedicated sub-articles and leaving concise summaries here in summary style.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'underlinked' || key === 'poucas ligacoes' || key === 'poucos links') {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Internal Links',
      title: 'This article needs more links to other wiki articles',
      body: 'Please add `[[slug|Label]]` internal wikilinks on relevant terms to help readers navigate related concepts.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (
    key === 'bare urls' ||
    key === 'links nus' ||
    key === 'urls simples' ||
    key === 'cleanup bare urls'
  ) {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Citation Format',
      title: 'This article uses bare URLs for citations',
      body: 'Convert bare links into structured bibliographic citations (`{{Cite web|title=...|url=...|publisher=...|date=...}}`) to prevent link rot.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (
    key === 'external links' ||
    key === 'excesso de ligacoes externas' ||
    key === 'muitos links externos'
  ) {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · External Links',
      title: 'External links section may not follow editorial guidelines',
      body: 'Remove redundant, promotional, or uninformative external links, retaining only primary official resources.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'historical' || key === 'pagina historica' || key === 'obsoleto projeto') {
    const superseded = pickParam(call, ['superseded', 'substituido', 'substituído', '1']);
    return serializePredefinicaoBlock({
      variant: 'stub',
      kicker: 'Archive · Historical Reference',
      title: 'This page is retained solely for historical reference',
      body: superseded
        ? `This document no longer reflects active wiki consensus or procedure. See [[${toWikiSlug(superseded)}|${superseded}]] for the current reference.`
        : 'This document is preserved for archival context and does not represent current active policy or consensus.',
    });
  }

  if (key === 'policy' || key === 'politica oficial' || key === 'regra oficial') {
    const shortcut = pickParam(call, ['shortcut', 'atalho', '1']);
    const text = pickParam(
      call,
      ['text', 'texto', '2'],
      'This page documents an official wiki policy that has broad community consensus and applies across all articles.'
    );
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Official Wiki Policy',
      title: shortcut ? `Policy (${shortcut})` : 'Official Wiki Policy',
      body: text,
      meta: shortcut ? `Shortcut: ${shortcut}` : undefined,
    });
  }

  if (key === 'guideline' || key === 'recomendacao' || key === 'diretriz editorial') {
    const shortcut = pickParam(call, ['shortcut', 'atalho', '1']);
    const text = pickParam(
      call,
      ['text', 'texto', '2'],
      'This page documents an editorial guideline supported by community consensus; apply best judgment with reasonable exceptions.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Editorial Guideline',
      title: shortcut ? `Guideline (${shortcut})` : 'Editorial Guideline',
      body: text,
      meta: shortcut ? `Shortcut: ${shortcut}` : undefined,
    });
  }

  // 10c. Additional Hatnotes, Navigation, Citations & Inline Helpers
  if (key === 'other uses' || key === 'outros usos' || key === 'other uses of') {
    const targetSlug = pickParam(call, ['1', 'target', 'alvo'], 'start');
    const label = pickParam(call, ['2', 'label', 'titulo', 'title'], `${targetSlug} (disambiguation)`);
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Hatnote · Other Uses',
      body: `For other uses, see [[${toWikiSlug(targetSlug)}|${label}]].`,
    });
  }

  if (key === 'broader' || key === 'artigo mais amplo' || key === 'tema amplo') {
    const targetSlug = pickParam(call, ['1', 'target', 'alvo'], 'start');
    const label = pickParam(call, ['2', 'label', 'titulo', 'title'], targetSlug);
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Hatnote · Broader Coverage',
      body: `For broader coverage of this topic, see [[${toWikiSlug(targetSlug)}|${label}]].`,
    });
  }

  if (key === 'portal bar' || key === 'barra de portais' || key === 'portais') {
    const portals = call.orderedEntries
      .map((e) => e.value.trim())
      .filter(Boolean)
      .map((p) => `**${p}**`);
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Related Portals',
      body: portals.length > 0 ? portals.join(' · ') : '**General Reference**',
    });
  }

  if (key === 'sister project links' || key === 'projetos irmaos' || key === 'wikimedia') {
    const topic = pickParam(call, ['topic', 'tema', '1'], options?.currentTitle || 'this topic');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Sister Projects',
      title: `Resources related to ${topic}`,
      body: `**Commons** (media gallery) · **Wikisource** (original texts) · **Wikiquote** (quotations) · **Wiktionary** (definitions) · **Wikidata** (structured items)`,
    });
  }

  if (key === 'flatlist' || key === 'hlist' || key === 'lista horizontal') {
    const items = call.orderedEntries.map((e) => e.value.trim()).filter(Boolean);
    return items.join(' · ');
  }

  if (key === 'sfn' || key === 'harvnb' || key === 'shortened footnote' || key === 'referencia abreviada') {
    const author = pickParam(call, ['1', 'author', 'autor'], 'Author');
    const year = pickParam(call, ['2', 'year', 'ano'], '2026');
    const page = pickParam(call, ['p', 'page', 'pagina', 'página', '3']);
    const pages = pickParam(call, ['pp', 'pages', 'paginas', 'páginas']);
    const loc = pickParam(call, ['loc']);
    const locPart = page ? `, p. ${page}` : pages ? `, pp. ${pages}` : loc ? `, ${loc}` : '';
    return `<ref>${author} ${year}${locPart}.</ref>`;
  }

  if (key === 'rp' || key === 'pagina citada') {
    const page = pickParam(call, ['1', 'page', 'p'], '1');
    return `^:${page}^`;
  }

  if (key === 'cite court' || key === 'citar jurisprudencia' || key === 'acordao') {
    const litigants = pickParam(call, ['litigants', 'partes', 'title', 'titulo', '1'], 'Court Decision');
    const court = pickParam(call, ['court', 'tribunal', '2']);
    const citation = pickParam(call, ['citation', 'numero', 'docket']);
    const dateVal = pickParam(call, ['date', 'data', 'year', 'ano']);
    const parts = [`*${litigants}*`];
    if (citation) parts.push(`(${citation})`);
    if (court) parts.push(`— ${court}`);
    if (dateVal) parts.push(`[${dateVal}]`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  if (key === 'cite standard' || key === 'citar norma' || key === 'norma tecnica') {
    const number = pickParam(call, ['number', 'codigo', 'code', '1'], 'ISO 8601');
    const title = pickParam(call, ['title', 'titulo', 'título', '2'], 'Technical Standard');
    const org = pickParam(call, ['organization', 'org', 'orgao', '3']);
    const year = pickParam(call, ['year', 'ano', 'date', 'data']);
    const parts = [`**${number}** — "${title}"`];
    if (org) parts.push(`(${org}`);
    if (year && org) parts[parts.length - 1] += `, ${year})`;
    else if (year) parts.push(`(${year})`);
    else if (org) parts[parts.length - 1] += ')';
    return `<ref>${parts.join(' ')}</ref>`;
  }

  if (key === 'in lang' || key === 'em idioma' || key === 'idioma link') {
    const rawCode = normalizeTemplateKey(pickParam(call, ['1', 'lang', 'idioma'], 'en'));
    const langLabels: Record<string, string> = {
      en: 'English', pt: 'Portuguese', es: 'Spanish', fr: 'French', de: 'German',
      it: 'Italian', la: 'Latin', ja: 'Japanese', zh: 'Chinese', ru: 'Russian',
      ar: 'Arabic', el: 'Greek', nl: 'Dutch', ko: 'Korean',
    };
    const label = langLabels[rawCode] || rawCode;
    return `*(in ${label})*`;
  }

  if (
    key === 'subscription required' ||
    key === 'registration required' ||
    key === 'paywall' ||
    key === 'acesso pago' ||
    key === 'assinatura'
  ) {
    return key === 'registration required'
      ? '*(registration required)*'
      : '*(subscription required)*';
  }

  if (key === 'sic') {
    const intended = pickParam(call, ['intended', '1', 'corr']);
    return intended ? `[sic — intended: *${intended}*]` : '[sic]';
  }

  if (key === 'as of' || key === 'desde' || key === 'em data') {
    const year = pickParam(call, ['1', 'year', 'ano'], String(now.getFullYear()));
    const monthNum = Number.parseInt(pickParam(call, ['2', 'month', 'mes']), 10);
    const monthsEn = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const prefix = key === 'desde' ? 'Since' : 'As of';
    if (Number.isFinite(monthNum) && monthNum >= 1 && monthNum <= 12) {
      return `${prefix} ${monthsEn[monthNum - 1]} ${year}`;
    }
    return `${prefix} ${year}`;
  }

  if (key === 'roman' || key === 'numero romano' || key === 'romano') {
    const num = Number.parseInt(pickParam(call, ['1'], '1'), 10);
    if (!Number.isFinite(num) || num < 1 || num > 3999) {
      return pickParam(call, ['1'], 'I');
    }
    const numerals: [number, string][] = [
      [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
      [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
      [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
    ];
    let remaining = num;
    let out = '';
    for (const [val, sym] of numerals) {
      while (remaining >= val) {
        out += sym;
        remaining -= val;
      }
    }
    return out;
  }

  if (key === 'lit' || key === 'literal translation' || key === 'traducao literal') {
    const phrase = pickParam(call, ['1', 'text', 'texto'], 'literal meaning');
    return `lit. "${phrase}"`;
  }

  if (key === 'langx' || /^lang [a-z]{2,3}$/.test(key)) {
    const langLabels: Record<string, string> = {
      en: 'English', pt: 'Portuguese', es: 'Spanish', fr: 'French', de: 'German',
      it: 'Italian', la: 'Latin', ja: 'Japanese', zh: 'Chinese', ru: 'Russian',
      ar: 'Arabic', el: 'Greek', nl: 'Dutch', ko: 'Korean',
    };
    const isPrefixed = key.startsWith('lang ');
    const code = isPrefixed
      ? key.slice('lang '.length).trim()
      : normalizeTemplateKey(pickParam(call, ['1', 'code'], 'la'));
    const text = isPrefixed
      ? pickParam(call, ['1', 'text', 'texto'], '')
      : pickParam(call, ['2', 'text', 'texto'], '');
    const langName = langLabels[code] || code.toUpperCase();
    return text ? `${langName}: *${text}*` : langName;
  }

  if (
    key === 'verification needed' ||
    key === 'verify source' ||
    key === 'failed verification' ||
    key === 'verificar fonte' ||
    key === 'falha verificacao'
  ) {
    const isFailed = key === 'failed verification' || key === 'falha verificacao';
    const label = isFailed ? 'failed verification' : 'verification needed';
    return `[[markdown-guide|^[${label}]^]]`;
  }

  if (key === 'poem' || key === 'poema' || key === 'verse') {
    const title = pickParam(call, ['title', 'titulo', 'título']);
    const text = pickParam(call, ['text', 'texto', '1'], 'Verse lines');
    const author = pickParam(call, ['author', 'autor', '2']);
    return serializePredefinicaoBlock({
      variant: 'quote',
      kicker: title ? `Poem · ${title}` : 'Verse / Poem',
      body: text,
      author: author || undefined,
    });
  }

  // 10d. Batch 5 Wikipedia Editorial Notices & Community Review Templates
  if (key === 'weasel' || key === 'palavras evasivas' || key === 'termos vagos' || key === 'weasel words') {
    const sec = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Weasel Words',
      title: sec
        ? `"${sec}" may contain vague or unattributed claims`
        : 'This article may contain vague phrasing or weasel words',
      body: 'Replace unattributed phrases such as "some say" or "many critics argue" with specific named sources and verifiable citations.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (
    key === 'over quotation' ||
    key === 'excesso de citacoes' ||
    key === 'muitas citacoes' ||
    key === 'quote farm'
  ) {
    const sec = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Over-quotation',
      title: sec ? `"${sec}" contains too many direct quotations` : 'This article contains too many quotations',
      body: 'Consider summarizing lengthy verbatim excerpts into concise, neutral encyclopedic prose while keeping citations intact.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'long plot' || key === 'enredo longo' || key === 'sinopse longa') {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Plot Summary',
      title: 'The plot summary may be excessively long or detailed',
      body: 'Condense minor scenes and dialogue so the synopsis remains proportional to real-world production, analysis, and reception.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'news release' || key === 'press release' || key === 'tom de comunicado') {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Promotional Style',
      title: 'This article reads like a press release or news announcement',
      body: 'Rewrite promotional announcements into a neutral encyclopedic tone supported by independent third-party coverage.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'undue weight' || key === 'peso indevido' || key === 'desproporcional') {
    const sec = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Undue Weight',
      title: sec
        ? `"${sec}" may lend undue weight to certain viewpoints`
        : 'Certain viewpoints may receive disproportionate weight',
      body: 'Ensure coverage reflects the proportional prominence of each viewpoint in reliable, independent secondary sources.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'off topic' || key === 'fora do tema' || key === 'desvio de assunto') {
    const sec = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Scope & Relevance',
      title: sec ? `"${sec}" may stray off-topic` : 'This passage may be off-topic',
      body: 'Trim tangential details or relocate material to a dedicated article that directly covers the subtopic.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'missing information' || key === 'informacao faltante' || key === 'lacuna') {
    const topic = pickParam(call, ['topic', 'tema', '1'], 'important historical context and recent developments');
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Missing Information',
      title: 'This article is missing key information',
      body: `Coverage would be improved by adding sourced details regarding: ${topic}.`,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'in the news' || key === 'nas noticias' || key === 'itn') {
    const dateVal = pickParam(call, ['date', 'data', '1']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Recognition · In the News (ITN)',
      title: 'Featured in Wikipedia "In the News"',
      body: 'A summary linking to this article was highlighted on the main page during notable recent coverage.',
      meta: dateVal ? `Featured: ${dateVal}` : undefined,
    });
  }

  if (key === 'did you know' || key === 'sabia que' || key === 'dyk') {
    const fact = pickParam(call, ['fact', 'fato', '1']);
    const dateVal = pickParam(call, ['date', 'data', '2']);
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Recognition · Did You Know (DYK)',
      title: 'Featured in "Did You Know?"',
      body: fact
        ? `A verified hook from this entry appeared on the main page: "...that ${fact}?"`
        : 'A sourced highlight from this article was featured in the "Did You Know?" section.',
      meta: dateVal ? `Featured: ${dateVal}` : undefined,
    });
  }

  if (key === 'third opinion' || key === 'terceira opiniao' || key === '3o') {
    const topic = pickParam(call, ['topic', 'tema', '1'], 'Requesting an uninvolved editor perspective on this discussion.');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Dispute Resolution · Third Opinion',
      title: 'Third opinion requested',
      body: topic,
    });
  }

  if (key === 'peer review' || key === 'revisao por pares' || key === 'avaliacao editorial') {
    const reviewer = pickParam(call, ['reviewer', 'revisor', '1']);
    const dateVal = pickParam(call, ['date', 'data', '2']);
    const metaParts = [
      reviewer ? `Reviewer: ${reviewer}` : '',
      dateVal ? `Date: ${dateVal}` : '',
    ].filter(Boolean);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Editorial · Peer Review',
      title: 'This article is undergoing community peer review',
      body: 'Editors are reviewing structure, prose clarity, neutrality, and citation quality to prepare this article for higher quality tiers.',
      meta: metaParts.length > 0 ? metaParts.join(' · ') : undefined,
    });
  }

  if (
    key === 'draft article' ||
    key === 'rascunho de artigo' ||
    key === 'afc' ||
    key === 'articles for creation'
  ) {
    const author = pickParam(call, ['author', 'autor', '1']);
    const status = pickParam(call, ['status', 'estado', '2'], 'Pending review');
    return serializePredefinicaoBlock({
      variant: 'wip',
      kicker: 'Articles for Creation · Draft',
      title: `Draft article submission (${status})`,
      body: author
        ? `Submitted by ${author} for editorial review of notability, neutrality, and reliable citations before main-namespace publication.`
        : 'This draft is awaiting editorial review for notability, neutrality, and reliable citations before publication.',
    });
  }

  // 10e. Batch 5 Inline Tags, Citations, Math, Typography & Navigation
  if (key === 'citation needed span' || key === 'cn span' || key === 'trecho sem fonte') {
    const claim = pickParam(call, ['1', 'text', 'texto'], 'Unsourced statement');
    return `*${claim}*[[markdown-guide|^[citation needed]^]]`;
  }

  if (key === 'quantify' || key === 'quantificar' || key === 'quanto' || key === 'quanto?') {
    return `[[markdown-guide|^[quantify]^]]`;
  }

  if (key === 'vague' || key === 'vago' || key === 'impreciso') {
    return `[[markdown-guide|^[vague]^]]`;
  }

  if (key === 'update inline' || key === 'atualizar trecho' || key === 'desatualizado?') {
    const dateVal = pickParam(call, ['date', 'data', '1']);
    return dateVal
      ? `[[markdown-guide|^[needs update (${dateVal})]^]]`
      : `[[markdown-guide|^[needs update]^]]`;
  }

  if (key === 'webarchive' || key === 'arquivo web' || key === 'wayback') {
    const rawUrl = pickParam(call, ['url', '1'], 'https://web.archive.org/');
    const dateVal = pickParam(call, ['date', 'data', '2']);
    const safeUrl = rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `https://${rawUrl}`;
    return dateVal
      ? `[Archived](${safeUrl}) (${dateVal})`
      : `[Archived](${safeUrl})`;
  }

  if (key === 'harvtxt' || key === 'harvard' || key === 'cita harv') {
    const author = pickParam(call, ['1', 'author', 'autor'], 'Author');
    const year = pickParam(call, ['2', 'year', 'ano'], '2025');
    const p = pickParam(call, ['p', 'page', 'pagina', 'página', '3']);
    const pp = pickParam(call, ['pp', 'pages', 'paginas', 'páginas']);
    const pagePart = p ? `, p. ${p}` : pp ? `, pp. ${pp}` : '';
    return `${author} (${year})${pagePart}`;
  }

  if (key === 'cite magazine' || key === 'citar magazine') {
    const title = pickParam(call, ['title', 'titulo', 'título', '1'], 'Magazine Feature');
    const mag = pickParam(call, ['magazine', 'revista', 'work', '2'], 'Magazine');
    const author = pickParam(call, ['author', 'autor']);
    const issue = pickParam(call, ['issue', 'numero', 'número', 'volume']);
    const dateVal = pickParam(call, ['date', 'data', 'year', 'ano']);
    const parts: string[] = [];
    if (author) parts.push(`${author}.`);
    parts.push(`"${title}"`);
    parts.push(`— *${mag}*`);
    if (issue) parts.push(`no. ${issue}`);
    if (dateVal) parts.push(`(${dateVal})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  if (key === 'cite av media notes' || key === 'citar encarte' || key === 'liner notes') {
    const title = pickParam(call, ['title', 'titulo', 'título', '1'], 'Liner Notes');
    const artist = pickParam(call, ['artist', 'artista', 'author', 'autor']);
    const publisher = pickParam(call, ['publisher', 'gravadora', 'label']);
    const year = pickParam(call, ['year', 'ano', 'date', 'data']);
    const parts: string[] = [];
    if (artist) parts.push(`${artist}.`);
    parts.push(`*${title}* [Media liner notes]`);
    if (publisher) parts.push(`— ${publisher}`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  if (key === 'smallcaps' || key === 'versalete' || key === 'sc') {
    return pickParam(call, ['1', 'text', 'texto'], 'BCE').toUpperCase();
  }

  if (key === 'e' || key === '10^' || key === 'notacao cientifica' || key === 'scientific notation') {
    const exp = pickParam(call, ['1', 'exp'], '5').trim();
    const coef = pickParam(call, ['2', 'coef', 'm']).trim();
    const supMap: Record<string, string> = {
      '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
      '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
      '-': '⁻', '+': '⁺',
    };
    const supExp = [...exp].map((ch) => supMap[ch] ?? `^${ch}^`).join('');
    return coef ? `${coef} × 10${supExp}` : `10${supExp}`;
  }

  if (key === 'transl' || key === 'transliteracao' || key === 'romanizacao') {
    const code = pickParam(call, ['1', 'lang'], 'ar');
    const text = pickParam(call, ['2', 'text', 'texto'], 'Transliteration');
    return `*${text}* (\`${code}-Latn\`)`;
  }

  if (key === 'respell' || key === 'pronuncia figurada') {
    const respelled = pickParam(call, ['1', 'text', 'texto'], 'PRO-nun-see-AY-shən');
    return `*${respelled}*`;
  }

  if (key === 'legend' || key === 'color box' || key === 'caixa de cor' || key === 'legenda cor') {
    const color = pickParam(call, ['1', 'color', 'cor'], '#2563EB');
    const label = pickParam(call, ['2', 'label', 'text', 'texto'], 'Category');
    return `■ \`${color}\` **${label}**`;
  }

  if (key === 'main list' || key === 'lista principal') {
    const targetSlug = pickParam(call, ['1', 'target', 'slug'], 'start');
    const label = pickParam(call, ['2', 'label', 'title', 'titulo'], targetSlug);
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Hatnote · Main List',
      body: `For a more comprehensive list, see [[${toWikiSlug(targetSlug)}|${label}]].`,
    });
  }

  if (key === 'selfref' || key === 'autorreferencia' || key === 'nota wiki') {
    const text = pickParam(call, ['1', 'text', 'texto'], 'For editing help, see [[markdown-guide|Markdown Guide]].');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Editorial Note',
      body: text,
    });
  }

  if (key === 'term' || key === 'defn' || key === 'glossario termo') {
    const term = pickParam(call, ['1', 'term', 'termo'], 'Term');
    const defn = pickParam(call, ['2', 'defn', 'definition', 'definicao', 'definição']);
    return defn ? `**${term}** — ${defn}` : `**${term}**`;
  }

  // 10f. Batch 6 Wikipedia Notices, Talk Workflows, Citations & Helpers
  if (key === 'unbalanced' || key === 'desequilibrado' || key === 'visao unilateral') {
    const sec = pickParam(call, ['section', 'secao', 'seção', '1']);
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Balance & Neutrality',
      title: sec
        ? `"${sec}" may present an unbalanced view`
        : 'This article may present an unbalanced view of the subject',
      body: 'Please improve the balance of this entry by adding well-sourced viewpoints and context from reliable independent publications.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'fringe theories' || key === 'teorias marginais' || key === 'pseudociencia') {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Fringe Theories',
      title: 'May present fringe theories without mainstream scholarly context',
      body: 'Fringe hypotheses should be clearly attributed and contextualized alongside prevailing scientific or academic consensus.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'cleanup rewrite' || key === 'reescrever' || key === 'reescrita completa') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'This entry needs a thorough rewrite to ensure encyclopedic clarity, structure, and verifiable citations.'
    );
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Rewrite Needed',
      title: 'This article or section may need to be rewritten',
      body: reason,
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'time context' || key === 'contexto temporal' || key === 'anacronismo') {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Temporal Context',
      title: 'Contains relative time expressions ("currently", "recently")',
      body: 'Replace relative phrasing with specific dates or years (`{{As of|2026|11}}`) so statements remain accurate over time.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'ai generated' || key === 'gerado por ia' || key === 'texto sintetico') {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · Fact-Check Required',
      title: 'This article may contain unverified synthetic text',
      body: 'All claims, quotations, and cited URLs must be independently checked against reliable primary and secondary sources.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'undisclosed paid' || key === 'contribuicao remunerada' || key === 'edicao paga') {
    const dateVal = pickParam(call, ['date', 'data']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Template · Editorial Transparency',
      title: 'Possible undisclosed paid or promotional editing',
      body: 'Review carefully for neutrality, promotional phrasing, and independent notability.',
      meta: dateVal ? `Tagged: ${dateVal}` : undefined,
    });
  }

  if (key === 'essay' || key === 'ensaio comunitario' || key === 'ensaio wiki') {
    const author = pickParam(call, ['author', 'autor', '1'], 'Wiki Contributors');
    const summary = pickParam(
      call,
      ['summary', 'resumo', '2'],
      'This page is a community essay reflecting editorial advice rather than a formal policy.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: `Project Space · Community Essay`,
      title: `Essay (${author})`,
      body: summary,
    });
  }

  if (key === 'supplement' || key === 'suplemento editorial') {
    const policy = pickParam(call, ['policy', 'politica', '1']);
    const text = pickParam(
      call,
      ['text', 'texto', '2'],
      'Explanatory supplement providing practical guidance for an established wiki policy.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Editorial Supplement',
      title: policy ? `Supplement to [[${toWikiSlug(policy)}|${policy}]]` : 'Policy & Guideline Supplement',
      body: text,
    });
  }

  if (key === 'high use' || key === 'alto uso' || key === 'predefinicao critica') {
    const count = pickParam(call, ['count', '1'], 'many');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Template · High-Use Notice',
      title: `High-use template (transcluded across ${count} pages)`,
      body: 'Test edits carefully in a sandbox before modifying parameters or syntax here, as changes affect numerous articles.',
    });
  }

  if (key === 'resolved' || key === 'resolvido' || key === 'concluido') {
    const note = pickParam(call, ['note', 'nota', '1'], 'This discussion or editorial request has been resolved.');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Talk · Resolved',
      title: '✓ Resolved',
      body: note,
    });
  }

  if (key === 'non free' || key === 'fair use' || key === 'uso restrito') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Short excerpt or media referenced under fair-use / restricted editorial commentary rationale.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Licensing · Fair Use Rationale',
      title: 'Restricted / non-free material notice',
      body: reason,
    });
  }

  if (key === 'split portions' || key === 'desmembrar' || key === 'separar secao') {
    const sec = pickParam(call, ['section', 'secao', 'seção', '1'], 'Selected section');
    const target = pickParam(call, ['target', 'alvo', '2']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Template · Split Proposal',
      title: `Proposed split of "${sec}"`,
      body: target
        ? `Consider moving "${sec}" into its own standalone article at [[${toWikiSlug(target)}|${target}]].`
        : `Consider splitting "${sec}" into a dedicated standalone article to improve readability.`,
    });
  }

  if (key === 'done' || key === 'feito') {
    const custom = pickParam(call, ['1', 'text', 'texto']);
    return `✓ **${custom || 'Done'}**`;
  }

  if (key === 'not done' || key === 'nao feito' || key === 'recusado') {
    const custom = pickParam(call, ['1', 'text', 'texto']);
    return `✗ **${custom || 'Not done'}**`;
  }

  if (key === 'doing' || key === 'fazendo' || key === 'em andamento') {
    const custom = pickParam(call, ['1', 'text', 'texto']);
    return `⏳ **${custom || 'Doing...'}**`;
  }

  if (key === 'edit protected' || key === 'pedido de edicao' || key === 'edit request') {
    const change = pickParam(
      call,
      ['change', 'alteracao', '1'],
      'Please apply the verified update described in this discussion.'
    );
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Talk · Protected Edit Request',
      title: 'Edit request on protected page',
      body: change,
    });
  }

  if (key === 'cite mailing list' || key === 'citar lista de discussao' || key === 'mailing list') {
    const title = pickParam(call, ['title', 'titulo', 'título', '1'], 'Mailing List Post');
    const author = pickParam(call, ['author', 'autor']);
    const list = pickParam(call, ['list', 'lista', '2'], 'mailing-list');
    const dateVal = pickParam(call, ['date', 'data', 'year', 'ano']);
    const parts: string[] = [];
    if (author) parts.push(`${author}.`);
    parts.push(`"${title}"`);
    parts.push(`[Mailing list: *${list}*]`);
    if (dateVal) parts.push(`(${dateVal})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  if (key === 'cite preprint' || key === 'citar preprint' || key === 'preprint') {
    const title = pickParam(call, ['title', 'titulo', 'título', '1'], 'Research Preprint');
    const author = pickParam(call, ['author', 'autor']);
    const server = pickParam(call, ['server', 'servidor'], 'arXiv');
    const id = pickParam(call, ['id', 'codigo']);
    const year = pickParam(call, ['year', 'ano', 'date', 'data']);
    const parts: string[] = [];
    if (author) parts.push(`${author}.`);
    parts.push(`"${title}"`);
    parts.push(`— *${server} Preprint*`);
    if (id) parts.push(`\`${id}\``);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  if (key === 'cite chapter' || key === 'citar capitulo' || key === 'capitulo livro') {
    const chapter = pickParam(call, ['chapter', 'capitulo', 'capítulo', 'title', '1'], 'Chapter');
    const book = pickParam(call, ['book', 'livro', 'work', '2'], 'Edited Volume');
    const author = pickParam(call, ['author', 'autor']);
    const pages = pickParam(call, ['pages', 'paginas', 'páginas', 'pp']);
    const year = pickParam(call, ['year', 'ano']);
    const parts: string[] = [];
    if (author) parts.push(`${author}.`);
    parts.push(`"${chapter}". In: *${book}*`);
    if (pages) parts.push(`pp. ${pages}`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  if (key === 'cite constitution' || key === 'citar constituicao' || key === 'constituicao') {
    const country = pickParam(call, ['country', 'pais', 'país', '1'], 'Constitution');
    const article = pickParam(call, ['article', 'artigo', '2']);
    const year = pickParam(call, ['year', 'ano', '3']);
    const parts = [`*Constitution of ${country}*`];
    if (article) parts.push(`— ${article}`);
    if (year) parts.push(`(${year})`);
    return `<ref>${parts.join(' ')}</ref>`;
  }

  if (key === 'harvp' || key === 'harvard paren') {
    const author = pickParam(call, ['1', 'author', 'autor'], 'Author');
    const year = pickParam(call, ['2', 'year', 'ano'], '2025');
    const p = pickParam(call, ['p', 'page', 'pagina', 'página', '3']);
    const pp = pickParam(call, ['pp', 'pages', 'paginas', 'páginas']);
    const pagePart = p ? `, p. ${p}` : pp ? `, pp. ${pp}` : '';
    return `(${author} ${year}${pagePart})`;
  }

  if (key === 'fl' || key === 'floruit' || key === 'ativo em') {
    const start = pickParam(call, ['1'], '1300');
    const end = pickParam(call, ['2']);
    return end ? `*fl.* ${start}–${end}` : `*fl.* ${start}`;
  }

  if (key === 'reign' || key === 'reinado') {
    const start = pickParam(call, ['1'], '1800');
    const end = pickParam(call, ['2']);
    return end ? `*r.* ${start}–${end}` : `*r.* ${start}`;
  }

  if (key === 'birth year' || key === 'ano nascimento') {
    return `b. ${pickParam(call, ['1'], '1950')}`;
  }

  if (key === 'death year' || key === 'ano falecimento') {
    return `d. ${pickParam(call, ['1'], '2020')}`;
  }

  if (key === 'increase' || key === 'alta') {
    const extra = pickParam(call, ['1']);
    return extra ? `▲ ${extra}` : '▲';
  }

  if (key === 'steady' || key === 'estavel') {
    const extra = pickParam(call, ['1']);
    return extra ? `▬ ${extra}` : '▬';
  }

  if (key === 'decrease' || key === 'queda') {
    const extra = pickParam(call, ['1']);
    return extra ? `▼ ${extra}` : '▼';
  }

  if (key === 'plusminus' || key === 'mais ou menos' || key === 'incerteza') {
    const val = pickParam(call, ['1'], '10.0');
    const err = pickParam(call, ['2'], '0.5');
    const unit = pickParam(call, ['3', 'unit', 'unidade']);
    return unit ? `${val} ± ${err} ${unit}` : `${val} ± ${err}`;
  }

  if (key === 'plainlist' || key === 'lista simples' || key === 'ubl') {
    const items = call.orderedEntries.map((e) => e.value.trim()).filter(Boolean);
    return items.join(' · ');
  }

  if (key === 'other people' || key === 'outras pessoas' || key === 'homonimo pessoa') {
    const name = pickParam(call, ['1', 'name', 'nome'], 'this person');
    const targetSlug = pickParam(call, ['2', 'target', 'slug'], 'start');
    const label = pickParam(call, ['3', 'label', 'title', 'titulo'], `${name} (disambiguation)`);
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Hatnote · Other People',
      body: `For other people named ${name}, see [[${toWikiSlug(targetSlug)}|${label}]].`,
    });
  }

  // 10g. Batch 7 Administrative & Bureaucrat Action Templates
  if (key === 'rfa' || key === 'pedido de administracao' || key === 'candidatura administrador') {
    const candidate = pickParam(call, ['candidate', 'candidato', 'user', 'usuario', '1'], 'Sample Editor');
    const nominator = pickParam(call, ['nominator', 'proponente', '2'], 'Self-nomination');
    const status = pickParam(call, ['status', 'estado', '3'], 'Open');
    const deadline = pickParam(call, ['deadline', 'prazo', '4'], '7 days');
    const normStatus = normalizeTemplateKey(status);
    const variant: TemplateBlockVariant = normStatus.includes('approv') || normStatus.includes('aprov')
      ? 'success'
      : normStatus.includes('declin') || normStatus.includes('recus') || normStatus.includes('fail')
      ? 'alert'
      : 'navigation';
    return serializePredefinicaoBlock({
      variant,
      kicker: 'Bureaucrat Review · Request for Adminship (RfA)',
      title: `RfA: ${candidate} (${status})`,
      body: `Community review to grant Administrator (Sysop) permissions. Nominator: ${nominator}.`,
      meta: `Status: ${status} · Closing: ${deadline}`,
    });
  }

  if (key === 'rfb' || key === 'pedido de burocrata' || key === 'candidatura burocrata') {
    const candidate = pickParam(call, ['candidate', 'candidato', 'user', 'usuario', '1'], 'Sample Admin');
    const status = pickParam(call, ['status', 'estado', '2'], 'Open');
    const deadline = pickParam(call, ['deadline', 'prazo', '3'], '7 days');
    const normStatus = normalizeTemplateKey(status);
    const variant: TemplateBlockVariant = normStatus.includes('approv') || normStatus.includes('aprov')
      ? 'success'
      : normStatus.includes('declin') || normStatus.includes('recus')
      ? 'alert'
      : 'navigation';
    return serializePredefinicaoBlock({
      variant,
      kicker: 'Bureaucrat Review · Request for Bureaucracy (RfB)',
      title: `RfB: ${candidate} (${status})`,
      body: 'Community review for Bureaucrat permissions (user rights management, bot flags, and consensus closing).',
      meta: `Status: ${status} · Closing: ${deadline}`,
    });
  }

  if (key === 'user rights' || key === 'direitos atribuidos' || key === 'estatuto atribuido') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const group = pickParam(call, ['group', 'grupo', 'flag', '2'], 'Autopatrolled');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', 'admin', '3'], 'Bureaucracy');
    const dateVal = pickParam(call, ['date', 'data', '4']);
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Bureaucrat Action · User Rights Granted',
      title: `Rights granted to ${user}: ${group}`,
      body: `The user group "${group}" has been assigned to ${user} following review by ${bureaucrat}.`,
      meta: dateVal ? `Granted by ${bureaucrat} · ${dateVal}` : `Granted by ${bureaucrat}`,
    });
  }

  if (key === 'desysop' || key === 'remocao de estatuto' || key === 'direitos removidos') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Admin');
    const group = pickParam(call, ['group', 'grupo', '2'], 'Administrator');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Voluntary resignation or administrative privilege removal.'
    );
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', 'steward', '4'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Bureaucrat / Steward Action · Rights Removed',
      title: `Removed "${group}" rights from ${user}`,
      body: reason,
      meta: `Executed by ${bureaucrat}`,
    });
  }

  if (key === 'renamed user' || key === 'usuario renomeado' || key === 'conta renomeada') {
    const oldname = pickParam(call, ['oldname', 'antigo', '1'], 'OldUsername');
    const newname = pickParam(call, ['newname', 'novo', '2'], 'NewUsername');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', 'renamer', '3'], 'Bureaucracy');
    const dateVal = pickParam(call, ['date', 'data', '4']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Bureaucrat Action · Account Rename',
      title: `Account renamed: ${oldname} → ${newname}`,
      body: `Attribution and edit history previously under "${oldname}" now belong to "${newname}".`,
      meta: dateVal ? `Processed by ${bureaucrat} · ${dateVal}` : `Processed by ${bureaucrat}`,
    });
  }

  if (key === 'bot' || key === 'robo aprovado' || key === 'estatuto de robo') {
    const operator = pickParam(call, ['operator', 'operador', '1'], 'Maintainer');
    const purpose = pickParam(
      call,
      ['purpose', 'funcao', 'task', '2'],
      'Automated maintenance, formatting, and link verification.'
    );
    const status = pickParam(call, ['status', 'estado', '3'], 'Approved');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '4'], 'Bureaucracy');
    const variant: TemplateBlockVariant = normalizeTemplateKey(status).includes('approv') ? 'success' : 'info';
    return serializePredefinicaoBlock({
      variant,
      kicker: `Bureaucrat Action · Bot Flag (${status})`,
      title: `Automated Bot Account (Operator: ${operator})`,
      body: purpose,
      meta: `Flag status: ${status} · Approved by: ${bureaucrat}`,
    });
  }

  if (key === 'bureaucrat decision' || key === 'decisao burocrata' || key === 'desfecho burocrata') {
    const outcome = pickParam(call, ['outcome', 'resultado', '1'], 'Approved by community consensus');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '2'], 'Bureaucracy');
    const rationale = pickParam(
      call,
      ['rationale', 'justificativa', 'reason', '3'],
      'Community participation and policy alignment were evaluated by an uninvolved bureaucrat.'
    );
    const dateVal = pickParam(call, ['date', 'data', '4']);
    const normOutcome = normalizeTemplateKey(outcome);
    const variant: TemplateBlockVariant =
      normOutcome.includes('declin') || normOutcome.includes('recus') || normOutcome.includes('no consensus')
        ? 'warning'
        : 'success';
    return serializePredefinicaoBlock({
      variant,
      kicker: 'Bureaucrat Closing Decision',
      title: outcome,
      body: rationale,
      meta: dateVal ? `Closed by ${bureaucrat} · ${dateVal}` : `Closed by ${bureaucrat}`,
    });
  }

  if (key === 'bureaucrat tally' || key === 'apuracao burocrata') {
    const support = pickParam(call, ['support', 'apoio', '1'], '10');
    const oppose = pickParam(call, ['oppose', 'discordo', '2'], '0');
    const neutral = pickParam(call, ['neutral', 'neutro', '3'], '0');
    const result = pickParam(call, ['result', 'resultado', '4'], 'Consensus met');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Bureaucrat Tally',
      title: result,
      body: `✓ Support: **${support}** · ✗ Oppose: **${oppose}** · • Neutral: **${neutral}**`,
    });
  }

  if (key === 'unblock' || key === 'pedido de desbloqueio') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'I request administrative review of this block.'
    );
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Uninvolved administrator');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Administration · Unblock Appeal',
      title: 'Pending Unblock Request',
      body: reason,
      meta: `Awaiting review by: ${admin}`,
    });
  }

  if (key === 'unblock reviewed' || key === 'desbloqueio analisado') {
    const decision = pickParam(call, ['decision', 'decisao', '1'], 'Declined');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Reviewed by an uninvolved administrator.'
    );
    const isAccepted =
      normalizeTemplateKey(decision).includes('accept') ||
      normalizeTemplateKey(decision).includes('aceit') ||
      normalizeTemplateKey(decision).includes('approv');
    return serializePredefinicaoBlock({
      variant: isAccepted ? 'success' : 'alert',
      kicker: 'Administrative Verdict · Unblock Request',
      title: `Unblock Appeal: ${decision}`,
      body: reason,
      meta: `Reviewed by: ${admin}`,
    });
  }

  if (key === 'range block' || key === 'bloqueio de faixa' || key === 'anonblock') {
    const range = pickParam(call, ['range', 'faixa', 'ip', '1'], 'Shared IP range');
    const duration = pickParam(call, ['duration', 'duracao', '2'], '72 hours');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '4'],
      'Temporary range block preventing persistent anonymous disruption.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administration · IP Range Block',
      title: `Range Blocked: ${range} (${duration})`,
      body: reason,
      meta: `Issued by: ${admin}`,
    });
  }

  if (key === 'topic ban' || key === 'restricao de topico' || key === 'proibicao de edicao') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const topic = pickParam(call, ['topic', 'topico', 'scope', '2'], 'Designated subject area');
    const duration = pickParam(call, ['duration', 'duracao', '3'], '6 months');
    const authority = pickParam(call, ['authority', 'autoridade', 'admin', '4'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administrative Sanction · Topic Restriction',
      title: `Topic Ban: ${user} — ${topic}`,
      body: `This account is restricted from editing pages or discussions related to "${topic}".`,
      meta: `Duration: ${duration} · Enforced by: ${authority}`,
    });
  }

  if (key === 'sockpuppet' || key === 'fantoche' || key === 'spi') {
    const master = pickParam(call, ['master', 'mestre', '1'], 'MasterAccount');
    const status = pickParam(call, ['status', 'estado', '2'], 'Confirmed');
    const checkuser = pickParam(call, ['checkuser', 'admin', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: `Sockpuppet Investigation · ${status}`,
      title: `${status} sockpuppet of [[user-${toWikiSlug(master)}|${master}]]`,
      body: 'Abusive multiple accounts used to evade blocks or manipulate consensus are prohibited.',
      meta: `Verified by: ${checkuser}`,
    });
  }

  if (key === 'checkuser' || key === 'verificacao de contas') {
    const caseName = pickParam(call, ['case', 'caso', '1'], 'Account Verification Case');
    const result = pickParam(call, ['result', 'resultado', '2'], 'Confirmed');
    const checkuser = pickParam(call, ['checkuser', 'verificador', '3'], 'CheckUser');
    const dateVal = pickParam(call, ['date', 'data', '4']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'CheckUser Technical Investigation',
      title: `${caseName}: ${result}`,
      body: `Technical account-correlation review concluded with finding: **${result}**.`,
      meta: dateVal ? `CheckUser: ${checkuser} · ${dateVal}` : `CheckUser: ${checkuser}`,
    });
  }

  if (key === 'oversight' || key === 'supressao de revisao' || key === 'revdel') {
    const revisions = pickParam(call, ['revisions', 'revisoes', '1'], 'Selected revisions');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Removed non-public personal data, legal risk, or severe policy violation.'
    );
    const officer = pickParam(call, ['officer', 'admin', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Oversight / Revision Deletion',
      title: `Hidden from public log: ${revisions}`,
      body: reason,
      meta: `Action by: ${officer}`,
    });
  }

  if (key === 'compromised' || key === 'conta comprometida') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const dateVal = pickParam(call, ['date', 'data', '2']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Emergency Security Lock',
      title: 'Account Locked — Suspected Compromise',
      body: 'This account has been temporarily locked by administrators to prevent unauthorized edits until ownership is verified.',
      meta: dateVal ? `Locked by ${admin} · ${dateVal}` : `Locked by ${admin}`,
    });
  }

  if (key === 'pp semi' || key === 'semiprotecao') {
    const duration = pickParam(call, ['duration', 'duracao', '1'], 'Indefinite');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Semi-protected against unregistered or newly created accounts due to persistent vandalism.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Protection · Semi-Protected',
      title: `Semi-protected (${duration})`,
      body: reason,
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'pp dispute' || key === 'protecao total') {
    const duration = pickParam(call, ['duration', 'duracao', '1'], '1 week');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Protection · Full Protection (Dispute)',
      title: `Fully protected during content dispute (${duration})`,
      body: 'Editing is restricted to administrators until editors reach consensus on the talk page.',
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'pp move' || key === 'protecao contra movimentacao') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'This page is move-protected to prevent unauthorized title changes or page-move vandalism.'
    );
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Protection · Move Protected',
      title: 'Title move-protected by Administration',
      body: reason,
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'pp create' || key === 'protecao contra criacao' || key === 'salted') {
    const title = pickParam(call, ['title', 'titulo', '1'], 'This title');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Creation of this page is restricted because previously deleted material was repeatedly recreated.'
    );
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Protection · Creation Protected (Salted)',
      title: `Creation restricted: ${title}`,
      body: reason,
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'pp cascade' || key === 'protecao em cascata') {
    const source = pickParam(call, ['source', 'origem', '1'], 'start');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Protection · Cascade Protected',
      title: 'Protected via cascading protection',
      body: `This resource is automatically protected because it is transcluded in [[${toWikiSlug(source)}|${source}]].`,
      meta: `Managed by: ${admin}`,
    });
  }

  if (key === 'editnotice' || key === 'aviso de edicao') {
    const title = pickParam(call, ['title', 'titulo', '1'], 'Administrative Editnotice');
    const instruction = pickParam(
      call,
      ['instruction', 'instrucao', 'text', '2'],
      'Please verify all claims with reliable independent sources before saving edits.'
    );
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'System · Editnotice',
      title,
      body: instruction,
      meta: `Configured by: ${admin}`,
    });
  }

  if (key === 'drv' || key === 'revisao de eliminacao') {
    const page = pickParam(call, ['page', 'pagina', '1'], 'sample-article');
    const decision = pickParam(call, ['decision', 'decisao', '2'], 'Under administrative review');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Evaluating prior deletion closure and newly submitted sources.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Administration · Deletion Review (DRV)',
      title: `Deletion Review for [[${toWikiSlug(page)}|${page}]]: ${decision}`,
      body: reason,
    });
  }

  if (key === 'prod' || key === 'eliminacao semirrapida' || key === 'esr') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Article lacks independent reliable sources establishing encyclopedic notability.'
    );
    const deadline = pickParam(call, ['deadline', 'prazo', '2'], '7 days');
    const nominator = pickParam(call, ['nominator', 'proponente', '3'], 'Editor');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Deletion · Proposed Deletion (PROD / ESR)',
      title: `Proposed for deletion (Window: ${deadline})`,
      body: reason,
      meta: `Nominated by: ${nominator} · Remove only if objection is explained`,
    });
  }

  if (key === 'afd top' || key === 'resultado pe' || key === 'encerramento administrativo') {
    const result = pickParam(call, ['result', 'resultado', '1'], 'Keep');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const rationale = pickParam(
      call,
      ['rationale', 'justificativa', 'reason', '3'],
      'Closed according to policy-based consensus in the deletion debate.'
    );
    const normRes = normalizeTemplateKey(result);
    const variant: TemplateBlockVariant = normRes.includes('delet') || normRes.includes('elimin')
      ? 'alert'
      : normRes.includes('keep') || normRes.includes('mant')
      ? 'success'
      : 'info';
    return serializePredefinicaoBlock({
      variant,
      kicker: 'Administrative Verdict · Deletion Debate',
      title: `Result: ${result}`,
      body: rationale,
      meta: `Closed by: ${admin}`,
    });
  }

  if (key === 'speedy declined' || key === 'er recusada') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Speedy deletion criterion not met; use standard consensus discussion if deletion is still sought.'
    );
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Administration · Speedy Deletion Declined',
      title: 'Speedy deletion nomination declined',
      body: reason,
      meta: `Reviewed by: ${admin}`,
    });
  }

  if (key === 'ani notice' || key === 'notificacao an' || key === 'pedidos a administradores') {
    const section = pickParam(call, ['section', 'secao', '1'], 'Administrative incident review');
    const initiator = pickParam(call, ['initiator', 'autor', '2'], 'Collaborator');
    const thread = pickParam(call, ['thread', 'pagina', '3'], 'start');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Noticeboard Notification · ANI',
      title: `Noticeboard thread opened: "${section}"`,
      body: `${initiator} opened an administrative noticeboard discussion referencing your edits at [[${toWikiSlug(thread)}|Administrators Noticeboard]].`,
    });
  }

  if (key === 'uw 3rr' || key === 'aviso guerra de edicoes') {
    const page = pickParam(call, ['page', 'pagina', '1'], 'start');
    const admin = pickParam(call, ['admin', 'administrador', '2']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administrative Warning · Edit Warring (3RR)',
      title: `Stop edit warring on [[${toWikiSlug(page)}|${page}]]`,
      body: 'Repeatedly reverting edits violates the Three-Revert Rule and consensus policy. Discuss changes on the talk page or risk an administrative block.',
      meta: admin ? `Issued by: ${admin}` : undefined,
    });
  }

  if (key === 'arbcom' || key === 'comite de arbitragem' || key === 'sancao arbitral') {
    const caseTitle = pickParam(call, ['case', 'caso', '1'], 'Arbitration Case');
    const sanction = pickParam(
      call,
      ['sanction', 'sancao', '2'],
      'Discretionary administrative sanctions are active for this topic.'
    );
    const authority = pickParam(call, ['authority', 'autoridade', '3'], 'Arbitration Committee');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Arbitration Committee Ruling',
      title: caseTitle,
      body: sanction,
      meta: `Enforced by: ${authority}`,
    });
  }

  if (
    key === 'admin userbox' ||
    key === 'sysop' ||
    key === 'bureaucrat' ||
    key === 'steward' ||
    key === 'burocrata' ||
    key === 'eliminador' ||
    key === 'reversor' ||
    key === 'autorrevisor'
  ) {
    const defaultRole =
      key === 'bureaucrat' || key === 'burocrata'
        ? 'Bureaucrat'
        : key === 'steward'
        ? 'Steward'
        : key === 'eliminador'
        ? 'Eliminator'
        : key === 'reversor'
        ? 'Rollbacker'
        : key === 'autorrevisor'
        ? 'Autopatrolled'
        : 'Administrator (Sysop)';
    const role = pickParam(call, ['role', 'cargo', '1'], defaultRole);
    const user = pickParam(call, ['user', 'usuario', '2']);
    const since = pickParam(call, ['since', 'desde', '3'], '2026');
    const scope = pickParam(call, ['scope', 'escopo', '4'], 'Administrative & editorial governance');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Wiki Credential · User Role',
      title: user ? `${user} — ${role}` : role,
      body: scope,
      meta: `Active since: ${since}`,
    });
  }

  if (key === 'interface admin' || key === 'administrador de interface') {
    const component = pickParam(call, ['component', 'componente', '1'], 'Sitewide interface resource');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Interface Administrator');
    const note = pickParam(
      call,
      ['note', 'nota', '3'],
      'Changes to sitewide CSS, scripts, or UI templates affect all wiki pages.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Interface Administrator Resource',
      title: component,
      body: note,
      meta: `Maintained by: ${admin}`,
    });
  }

  if (key === 'admin action' || key === 'acao administrativa') {
    const action = pickParam(call, ['action', 'acao', '1'], 'Administrative action');
    const target = pickParam(call, ['target', 'alvo', '2'], 'start');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '4'],
      'Executed in accordance with wiki governance policies.'
    );
    const dateVal = pickParam(call, ['date', 'data', '5']);
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Governance Log · Official Action',
      title: `${action} → [[${toWikiSlug(target)}|${target}]]`,
      body: reason,
      meta: dateVal ? `Officer: ${admin} · ${dateVal}` : `Officer: ${admin}`,
    });
  }

  // 10h. Batch 8 Extended Administrative, Bureaucrat, Steward, Protection & Moderation Templates
  if (key === 'global lock' || key === 'bloqueio global' || key === 'steward action') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'ExampleUser');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Cross-wiki policy violations or emergency security lock.'
    );
    const steward = pickParam(call, ['steward', 'admin', '3'], 'Steward');
    const dateVal = pickParam(call, ['date', 'data', '4']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Steward Action · Global Account Lock',
      title: `Globally Locked: ${user}`,
      body: reason,
      meta: dateVal ? `Steward: ${steward} · ${dateVal}` : `Steward: ${steward}`,
    });
  }

  if (key === 'sul' || key === 'conta global' || key === 'usurp') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const homewiki = pickParam(call, ['homewiki', 'origem', '2'], 'Primary Wiki');
    const status = pickParam(call, ['status', 'estado', '3'], 'Unified globally');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '4'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Bureaucrat / Steward · Unified Login (SUL)',
      title: `Global Account: ${user} (${status})`,
      body: `Single User Login status verified across wikis (Home wiki: ${homewiki}).`,
      meta: `Processed by: ${bureaucrat}`,
    });
  }

  if (key === 'usurp request' || key === 'pedido de usurpacao') {
    const target = pickParam(call, ['target', 'alvo', '1'], 'DesiredName');
    const requester = pickParam(call, ['requester', 'solicitante', '2'], 'CurrentName');
    const status = pickParam(call, ['status', 'estado', '3'], 'Pending bureaucrat review');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Bureaucrat Queue · Account Usurpation',
      title: `Usurpation Request: "${target}" ← ${requester}`,
      body: `Requested transfer of dormant account name "${target}" to active contributor ${requester}.`,
      meta: `Status: ${status}`,
    });
  }

  if (key === 'permreq' || key === 'pedido de estatuto' || key === 'pedido de permissao') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const right = pickParam(call, ['right', 'estatuto', 'group', '2'], 'Autopatrolled');
    const status = pickParam(call, ['status', 'estado', '3'], 'Pending');
    const reviewer = pickParam(call, ['reviewer', 'admin', 'burocrata', '4'], 'Administration');
    const normStatus = normalizeTemplateKey(status);
    const variant: TemplateBlockVariant =
      normStatus.includes('done') || normStatus.includes('approv') || normStatus.includes('conced')
        ? 'success'
        : normStatus.includes('declin') || normStatus.includes('negad')
        ? 'alert'
        : 'navigation';
    return serializePredefinicaoBlock({
      variant,
      kicker: 'Permissions Request · PermReq',
      title: `${user} — Requested: ${right} (${status})`,
      body: `Evaluation of account history and policy familiarity for "${right}" user right.`,
      meta: `Reviewer: ${reviewer}`,
    });
  }

  if (
    key === 'template editor' ||
    key === 'file mover' ||
    key === 'event coordinator' ||
    key === 'massmessage sender' ||
    key === 'editor de predefinicoes' ||
    key === 'movedor de arquivos'
  ) {
    const defaultRight =
      key === 'file mover' || key === 'movedor de arquivos'
        ? 'File Mover'
        : key === 'event coordinator'
        ? 'Event Coordinator'
        : key === 'massmessage sender'
        ? 'MassMessage Sender'
        : 'Template Editor';
    const user = pickParam(call, ['user', 'usuario', '1']);
    const right = pickParam(call, ['right', 'cargo', '2'], defaultRight);
    const since = pickParam(call, ['since', 'desde', '3'], '2026');
    const scope = pickParam(call, ['scope', 'escopo', '4'], 'Authorized technical maintenance');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Wiki Credential · Specialized Right',
      title: user ? `${user} — ${right}` : right,
      body: scope,
      meta: `Active since: ${since}`,
    });
  }

  if (key === 'bureaucrat note' || key === 'nota burocrata' || key === 'clerk note') {
    const note = pickParam(call, ['note', 'nota', '1'], 'Procedural verification completed.');
    const clerk = pickParam(call, ['clerk', 'bureaucrat', 'burocrata', '2'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Bureaucrat / Clerk Procedural Note',
      body: note,
      meta: `Noted by: ${clerk}`,
    });
  }

  if (key === 'snow' || key === 'bola de neve' || key === 'encerramento rapido') {
    const outcome = pickParam(call, ['outcome', 'resultado', '1'], 'Closed early under Snowball Clause');
    const admin = pickParam(call, ['admin', 'bureaucrat', 'burocrata', '2'], 'Bureaucracy');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Outcome is clear beyond reasonable doubt without prolonging debate.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Early Closure · Snowball Clause (WP:SNOW)',
      title: outcome,
      body: reason,
      meta: `Closed by: ${admin}`,
    });
  }

  if (key === 'withdrawn' || key === 'retirado' || key === 'pedido retirado') {
    const by = pickParam(call, ['by', 'por', '1'], 'Nominator');
    const dateVal = pickParam(call, ['date', 'data', '2']);
    const note = pickParam(call, ['note', 'nota', '3'], 'Discussion closed as voluntarily withdrawn.');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Procedural Close · Withdrawn',
      title: `Withdrawn by ${by}`,
      body: note,
      meta: dateVal ? `Closed: ${dateVal}` : undefined,
    });
  }

  if (key === 'extended' || key === 'prorrogacao' || key === 'prorrogado') {
    const duration = pickParam(call, ['duration', 'duracao', '1'], '7 days');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Extended to allow fuller community participation before final close.'
    );
    const officer = pickParam(call, ['officer', 'admin', 'bureaucrat', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Consensus Extension',
      title: `Discussion extended by ${duration}`,
      body: reason,
      meta: `Extended by: ${officer}`,
    });
  }

  if (key === 'bot trial' || key === 'teste de robo' || key === 'brfa') {
    const operator = pickParam(call, ['operator', 'operador', '1'], 'Maintainer');
    const edits = pickParam(call, ['edits', 'edicoes', '2'], '50 edits');
    const duration = pickParam(call, ['duration', 'duracao', '3'], '7 days');
    const task = pickParam(call, ['task', 'funcao', '4'], 'Supervised automated edits');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '5'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Bureaucrat / BAG · Bot Trial Approved',
      title: `Bot Trial: ${edits} / ${duration} (Operator: ${operator})`,
      body: task,
      meta: `Authorized by: ${bureaucrat}`,
    });
  }

  if (key === 'bot revoked' || key === 'remocao de robo' || key === 'deflagged') {
    const bot = pickParam(call, ['bot', 'robo', '1'], 'SampleBot');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Extended inactivity or operator retirement.'
    );
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Bureaucrat Action · Bot Flag Revoked',
      title: `Bot Flag Removed: ${bot}`,
      body: reason,
      meta: `Processed by: ${bureaucrat}`,
    });
  }

  if (key === 'emergency desysop' || key === 'desnomeacao emergencial') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Admin');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Elevated tools suspended pending urgent security or arbitration review.'
    );
    const authority = pickParam(call, ['authority', 'autoridade', '3'], 'Steward / Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Urgent Action · Emergency Desysop',
      title: `Emergency privilege suspension: ${user}`,
      body: reason,
      meta: `Authority: ${authority}`,
    });
  }

  if (key === 'pp extended' || key === 'protecao estendida' || key === 'ecp') {
    const duration = pickParam(call, ['duration', 'duracao', '1'], 'Indefinite');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Extended-confirmed protection active.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Protection · Extended Confirmed (30/500)',
      title: `Extended-confirmed protected (${duration})`,
      body: reason,
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'pp template' || key === 'protecao de predefinicao') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Protected to prevent accidental breakage across transcluding pages.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Protection · Template Protected',
      title: 'High-risk template protection active',
      body: reason,
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'pp pc' || key === 'alteracoes pendentes' || key === 'revisao pendente') {
    const level = pickParam(call, ['level', 'nivel', '1'], 'Level 1');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Pending edits require reviewer verification before publication.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: `Protection · Pending Changes (${level})`,
      title: 'Pending changes review enabled',
      body: reason,
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'wmf legal' || key === 'office action' || key === 'acao legal') {
    const ticket = pickParam(call, ['ticket', 'referencia', '1'], 'Office Compliance Ticket');
    const action = pickParam(call, ['action', 'acao', '2'], 'Administrative office protection active.');
    const dateVal = pickParam(call, ['date', 'data', '3']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Official / Legal Compliance Action',
      title: `${ticket}: ${action}`,
      body: 'Do not revert or recreate suppressed material covered by this official action without authorization.',
      meta: dateVal ? `Recorded: ${dateVal}` : undefined,
    });
  }

  if (key === 'abusefilter' || key === 'filtro de edicoes' || key === 'edit filter') {
    const filter = pickParam(call, ['filter', 'filtro', '1'], 'Automated Edit Filter');
    const action = pickParam(call, ['action', 'acao', '2'], 'Warn & Tag');
    const maintainer = pickParam(call, ['maintainer', 'admin', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: `System · Edit Filter (${action})`,
      title: filter,
      body: `Automated filter rule configured with action **${action}**. Report false positives to an Edit Filter Manager.`,
      meta: `Maintainer: ${maintainer}`,
    });
  }

  if (key === 'blacklist' || key === 'lista negra' || key === 'title blacklist') {
    const entry = pickParam(call, ['entry', 'padrao', '1'], 'Pattern entry');
    const scope = pickParam(call, ['scope', 'escopo', '2'], 'SpamBlacklist');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: `System · ${scope}`,
      title: `Blocked entry: \`${entry}\``,
      body: `Additions matching \`${entry}\` are blocked by ${scope}.`,
      meta: `Managed by: ${admin}`,
    });
  }

  if (key === 'nuke' || key === 'eliminacao em massa') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'TargetAccount');
    const count = pickParam(call, ['count', 'quantidade', '2'], 'Multiple pages');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '4'],
      'Batch removal of mass-created policy-violating pages.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administration · Mass Deletion (Special:Nuke)',
      title: `Nuked ${count} created by ${user}`,
      body: reason,
      meta: `Executed by: ${admin}`,
    });
  }

  if (key === 'imported' || key === 'importado' || key === 'historico importado') {
    const source = pickParam(call, ['source', 'origem', '1'], 'External MediaWiki source');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const dateVal = pickParam(call, ['date', 'data', '3']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Attribution · Transwiki Import',
      title: `Revision history imported from ${source}`,
      body: 'Original contributor attribution and edit timestamps were preserved via Special:Import.',
      meta: dateVal ? `Imported by ${admin} · ${dateVal}` : `Imported by ${admin}`,
    });
  }

  if (key === 'undeleted' || key === 'restaurado' || key === 'pagina restaurada') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Restored by administrator following review.'
    );
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const dateVal = pickParam(call, ['date', 'data', '3']);
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · Page Undeleted',
      title: 'Previously deleted revisions restored',
      body: reason,
      meta: dateVal ? `Restored by ${admin} · ${dateVal}` : `Restored by ${admin}`,
    });
  }

  if (key === 'draftified' || key === 'movido para rascunho') {
    const from = pickParam(call, ['from', 'origem', '1'], 'Mainspace entry');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Moved to draft incubation until notability and sourcing standards are met.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Administration · Draftified',
      title: `Moved from "${from}" to Draft space`,
      body: reason,
      meta: `Action by: ${admin}`,
    });
  }

  if (key === 'histmerge done' || key === 'fusao de historico concluida') {
    const source = pickParam(call, ['source', 'origem', '1'], 'source-page');
    const target = pickParam(call, ['target', 'alvo', '2'], 'start');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · History Merge Completed',
      title: `Merged history: [[${toWikiSlug(source)}|${source}]] → [[${toWikiSlug(target)}|${target}]]`,
      body: 'Cut-and-paste edit histories have been unified to preserve chronological attribution.',
      meta: `Merged by: ${admin}`,
    });
  }

  if (key === 'rfd' || key === 'eliminacao de redirecionamento') {
    const target = pickParam(call, ['target', 'alvo', '1'], 'start');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Evaluate whether this redirect should be kept, retargeted, or deleted.'
    );
    const nominator = pickParam(call, ['nominator', 'proponente', '3'], 'Editor');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Deletion Discussion · Redirects (RfD)',
      title: `Redirect to [[${toWikiSlug(target)}|${target}]] under discussion`,
      body: reason,
      meta: `Nominated by: ${nominator}`,
    });
  }

  if (key === 'ffd' || key === 'eliminacao de arquivo') {
    const file = pickParam(call, ['file', 'arquivo', '1'], 'MediaFile');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Reviewing licensing compliance and encyclopedic usage.'
    );
    const nominator = pickParam(call, ['nominator', 'proponente', '3'], 'Editor');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Deletion Discussion · Files (FfD)',
      title: `File nominated: ${file}`,
      body: reason,
      meta: `Nominated by: ${nominator}`,
    });
  }

  if (key === 'cfd' || key === 'eliminacao de categoria') {
    const category = pickParam(call, ['category', 'categoria', '1'], 'Target Category');
    const proposal = pickParam(call, ['proposal', 'proposta', '2'], 'Rename / Merge');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Aligning category taxonomy with wiki conventions.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: `Discussion · Categories (CfD — ${proposal})`,
      title: `Category:${category}`,
      body: reason,
    });
  }

  if (key === 'tfd' || key === 'eliminacao de predefinicao') {
    const template = pickParam(call, ['template', 'predefinicao', '1'], 'Template');
    const proposal = pickParam(call, ['proposal', 'proposta', '2'], 'Merge / Delete');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Evaluating redundancy and maintainability.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: `Discussion · Templates (TfD — ${proposal})`,
      title: template,
      body: reason,
    });
  }

  if (key === 'mfd' || key === 'eliminacao diversa') {
    const page = pickParam(call, ['page', 'pagina', '1'], 'Project Page');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Reviewing retention of non-article project page.'
    );
    const nominator = pickParam(call, ['nominator', 'proponente', '3'], 'Editor');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Deletion Discussion · Miscellany (MfD)',
      title: `Nominated page: ${page}`,
      body: reason,
      meta: `Nominated by: ${nominator}`,
    });
  }

  if (key === 'community ban' || key === 'banimento comunitario' || key === 'indefblock') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'ExampleUser');
    const consensus = pickParam(call, ['consensus', 'consenso', '2'], 'Community Consensus');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Governance · Community Ban',
      title: `${user} is banned from editing`,
      body: `This account is subject to an indefinite sitewide ban enacted by ${consensus}.`,
      meta: `Recorded by: ${admin}`,
    });
  }

  if (key === 'partial block' || key === 'bloqueio parcial') {
    const scope = pickParam(call, ['scope', 'escopo', '1'], 'Designated pages');
    const duration = pickParam(call, ['duration', 'duracao', '2'], '1 month');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '4'],
      'Targeted partial block while full site editing remains permitted.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: `Administration · Partial Block (${duration})`,
      title: `Restricted scope: ${scope}`,
      body: reason,
      meta: `Issued by: ${admin}`,
    });
  }

  if (key === 'talk page access revoked' || key === 'acesso discussao revogado' || key === 'email revoked') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Talk page / email access disabled due to continued abuse while blocked.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administration · Appeal Access Revoked',
      title: 'Talk page & email access revoked',
      body: reason,
      meta: `Executed by: ${admin}`,
    });
  }

  if (key === 'blocked proxy' || key === 'proxy aberto' || key === 'vpn block') {
    const ip = pickParam(call, ['ip', '1'], 'Proxy / Host IP');
    const duration = pickParam(call, ['duration', 'duracao', '2'], '1 year');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Network Policy · Open Proxy / VPN Block',
      title: `Proxy / Exit Node Blocked: ${ip} (${duration})`,
      body: 'Editing from open proxies, anonymous VPNs, or web-hosting relays is disabled to prevent abuse.',
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'username blocked' || key === 'nome improprio' || key === 'softblock') {
    const username = pickParam(call, ['username', 'usuario', '1'], 'This username');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Username Policy · Soft Block',
      title: `Username requires change: ${username}`,
      body: 'Shared, organizational, promotional, or misleading usernames are not permitted. Request a rename or create a personal account.',
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === '1rr' || key === 'uma reversao' || key === 'ds 1rr') {
    const page = pickParam(call, ['page', 'pagina', '1'], 'start');
    const authority = pickParam(call, ['authority', 'autoridade', '2'], 'Administration');
    const duration = pickParam(call, ['duration', 'duracao', '3'], 'Indefinite');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Discretionary Sanction · 1RR Active',
      title: `One-Revert Rule (1RR) enforced on [[${toWikiSlug(page)}|${page}]]`,
      body: 'Editors may not perform more than one revert within 24 hours on this page; discuss disputes on the talk page.',
      meta: `Authority: ${authority} · Duration: ${duration}`,
    });
  }

  if (key === 'copyvio revdel' || key === 'limpeza vda') {
    const revisions = pickParam(call, ['revisions', 'revisoes', '1'], 'Specified revisions');
    const source = pickParam(call, ['source', 'fonte', '2'], 'External copyrighted work');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Copyright & RevDel Action',
      title: `Copyrighted revisions queued/hidden: ${revisions}`,
      body: `Infringing material matching "${source}" must be scrubbed from public revision history.`,
      meta: `Officer: ${admin}`,
    });
  }

  if (key === 'suppressed' || key === 'usuario ocultado' || key === 'hideuser') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Username suppressed from public logs under Oversight policy.'
    );
    const officer = pickParam(call, ['officer', 'steward', '2'], 'Oversight');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Oversight / Steward · HideUser',
      title: 'Username Suppressed from Public Logs',
      body: reason,
      meta: `Executed by: ${officer}`,
    });
  }

  // 10i. Batch 9 Specialized Bureaucrat, Steward, CheckUser, Arbitration & Admin Tools
  if (key === 'global sysop' || key === 'administrador global' || key === 'global rollback') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Global Sysop');
    const action = pickParam(call, ['action', 'acao', '2'], 'Cross-wiki maintenance action');
    const wiki = pickParam(call, ['wiki', 'projeto', '3'], 'Local Wiki');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Steward / Global Role Action',
      title: `${user} — ${action}`,
      body: `Cross-wiki administrative or rollback intervention executed on ${wiki}.`,
    });
  }

  if (key === 'global rename' || key === 'renomeacao global' || key === 'centralauth') {
    const oldname = pickParam(call, ['oldname', 'antigo', '1'], 'LegacyName');
    const newname = pickParam(call, ['newname', 'novo', '2'], 'UnifiedName');
    const steward = pickParam(call, ['steward', 'renamer', '3'], 'Global Renamer');
    const reason = pickParam(call, ['reason', 'motivo', '4'], 'User rename request');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'CentralAuth · Global Account Rename',
      title: `${oldname} → ${newname}`,
      body: `Global account renamed across connected projects (${reason}).`,
      meta: `Processed by: ${steward}`,
    });
  }

  if (key === 'vanished user' || key === 'usuario desaparecido' || key === 'conta encerrada') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Vanished user');
    const officer = pickParam(call, ['officer', 'bureaucrat', 'steward', '2'], 'Bureaucracy');
    const dateVal = pickParam(call, ['date', 'data', '3']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Bureaucrat / Steward · Right to Vanish',
      title: `Account Retired (${user})`,
      body: 'This contributor has exercised the courtesy right to vanish. Former personal pages have been retired.',
      meta: dateVal ? `Processed by ${officer} · ${dateVal}` : `Processed by ${officer}`,
    });
  }

  if (key === 'inactive admin' || key === 'administrador inativo' || key === 'aviso inatividade') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Admin');
    const months = pickParam(call, ['months', 'meses', '2'], '12 months');
    const deadline = pickParam(call, ['deadline', 'prazo', '3'], '30 days');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Bureaucrat Review · Inactivity Desysop Notice',
      title: `Inactivity notice for ${user} (${months})`,
      body: `Account shows no logged administrative or editorial activity for ${months}. Confirm active status within ${deadline} to retain tools.`,
    });
  }

  if (key === 'recall' || key === 'reconfirmacao' || key === 'voto de desconfianca') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Sample Admin');
    const status = pickParam(call, ['status', 'estado', '2'], 'Open');
    const petitioners = pickParam(call, ['petitioners', 'peticao', '3'], 'Community reconfirmation review');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: `Bureaucrat Supervised · Admin Recall (${status})`,
      title: `Reconfirmation review: ${admin}`,
      body: `Initiated via: ${petitioners}. Community consensus will determine retention of administrative tools.`,
    });
  }

  if (key === 'cu os' || key === 'nomeacao verificador' || key === 'nomeacao supervisor') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Admin');
    const role = pickParam(call, ['role', 'cargo', '2'], 'CheckUser');
    const steward = pickParam(call, ['steward', '3'], 'Steward');
    const dateVal = pickParam(call, ['date', 'data', '4']);
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Steward / Bureaucrat · Trust Role Appointment',
      title: `Appointed to ${role}: ${user}`,
      body: `Identity and confidentiality compliance verified prior to granting ${role} access.`,
      meta: dateVal ? `Confirmed by ${steward} · ${dateVal}` : `Confirmed by ${steward}`,
    });
  }

  if (key === '2fa required' || key === 'autenticacao dois fatores') {
    const group = pickParam(call, ['group', 'grupo', '1'], 'Administrator / Bureaucrat');
    const status = pickParam(call, ['status', 'estado', '2'], '2FA enrollment required');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Security Policy · OATHAuth (2FA)',
      title: `${group} — ${status}`,
      body: 'Two-factor authentication is mandatory for accounts holding privileged administrative, bureaucrat, or interface tools.',
    });
  }

  if (key === 'rfa checklist' || key === 'verificacao candidatura') {
    const edits = pickParam(call, ['edits', 'edicoes', '1'], 'Verified');
    const tenure = pickParam(call, ['tenure', 'tempo', '2'], 'Verified');
    const blocks = pickParam(call, ['blocks', 'bloqueios', '3'], 'Clean log');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '4'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Bureaucrat Candidacy Audit',
      title: 'Pre-Close Eligibility Checklist',
      body: `Edits: **${edits}** · Tenure: **${tenure}** · Block Log: **${blocks}**`,
      meta: `Audited by: ${bureaucrat}`,
    });
  }

  if (key === 'cu block' || key === 'bloqueio checkuser') {
    const caseName = pickParam(call, ['case', 'caso', '1'], 'CheckUser Verification');
    const duration = pickParam(call, ['duration', 'duracao', '2'], 'Indefinite');
    const checkuser = pickParam(call, ['checkuser', 'verificador', '3'], 'CheckUser');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'CheckUser Evidence Block',
      title: `Blocked (${duration}) — ${caseName}`,
      body: 'Account blocked based on verified CheckUser technical evidence of sockpuppetry or block evasion.',
      meta: `Issued by: ${checkuser}`,
    });
  }

  if (key === 'bot suspended' || key === 'robo suspenso') {
    const bot = pickParam(call, ['bot', 'robo', '1'], 'AutomatedBot');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Halted pending operator fix and task review.'
    );
    const officer = pickParam(call, ['officer', 'admin', 'bureaucrat', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Emergency Bot Suspension',
      title: `Suspended Bot: ${bot}`,
      body: reason,
      meta: `Halted by: ${officer}`,
    });
  }

  if (key === 'bot oauth' || key === 'credencial api') {
    const app = pickParam(call, ['app', 'ferramenta', '1'], 'MaintenanceTool');
    const operator = pickParam(call, ['operator', 'operador', '2'], 'Maintainer');
    const scope = pickParam(call, ['scope', 'escopo', '3'], 'Maintenance edits');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'OAuth / API Consumer Grant',
      title: `${app} (Operator: ${operator})`,
      body: `Authorized API permission scope: ${scope}.`,
    });
  }

  if (key === 'legal threat' || key === 'ameaca judicial' || key === 'nlt') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const dateVal = pickParam(call, ['date', 'data', '2']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administration · Legal Threat Block (WP:NLT)',
      title: 'Account blocked due to legal threats',
      body: 'Editors who initiate external legal threats are blocked until threats are withdrawn or resolved outside editorial talk pages.',
      meta: dateVal ? `Blocked by ${admin} · ${dateVal}` : `Blocked by ${admin}`,
    });
  }

  if (key === 'not here' || key === 'sem proposito enciclopedico') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Account blocked for conduct incompatible with collaborative editing.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administration · Indefinite Block (WP:NOTHERE)',
      title: 'Blocked — Not here to build an encyclopedia',
      body: reason,
      meta: `Blocked by: ${admin}`,
    });
  }

  if (key === 'voa' || key === 'conta apenas vandalismo') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const dateVal = pickParam(call, ['date', 'data', '2']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administration · Vandalism-Only Account',
      title: 'Indefinitely blocked (Vandalism-Only Account)',
      body: 'This account was created solely to perform destructive vandalism and has been blocked indefinitely.',
      meta: dateVal ? `Blocked by ${admin} · ${dateVal}` : `Blocked by ${admin}`,
    });
  }

  if (key === 'spam only' || key === 'conta apenas spam') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const domain = pickParam(call, ['domain', 'dominio', '2']);
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administration · Spam-Only Account',
      title: 'Indefinitely blocked (Spam-Only Account)',
      body: domain
        ? `Account used exclusively for promotional spam targeting \`${domain}\`.`
        : 'Account used exclusively for promotional advertising or external link spam.',
      meta: `Blocked by: ${admin}`,
    });
  }

  if (key === 'lta' || key === 'abuso de longo prazo') {
    const codename = pickParam(call, ['codename', 'caso', '1'], 'LTA Tracking Case');
    const status = pickParam(call, ['status', 'estado', '2'], 'Active monitoring');
    const handler = pickParam(call, ['handler', 'responsavel', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: `Administration / CheckUser · ${status}`,
      title: `Long-Term Abuse: ${codename}`,
      body: 'Tracking dossier for recurring sockpuppetry and cross-article disruption patterns.',
      meta: `Handled by: ${handler}`,
    });
  }

  if (key === 'blp enforcement' || key === 'biografias vivos') {
    const page = pickParam(call, ['page', 'pagina', '1'], 'this biography');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Policy Enforcement · Living Persons (BLP)',
      title: `Strict BLP sourcing enforced on ${page}`,
      body: 'Unsourced or poorly sourced contentious claims about living people will be removed immediately and may result in blocks.',
      meta: `Notice placed by: ${admin}`,
    });
  }

  if (key === 'clean start' || key === 'recomeco limpo' || key === 'standard offer') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Contributor');
    const terms = pickParam(
      call,
      ['terms', 'termos', '2'],
      'Subject to strict adherence to wiki conduct and editing policies.'
    );
    const authority = pickParam(call, ['authority', 'autoridade', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Governance · Clean Start / Standard Offer',
      title: `Rehabilitation Conditions: ${user}`,
      body: terms,
      meta: `Approved by: ${authority}`,
    });
  }

  if (key === 'mentorship' || key === 'tutoria obrigatoria' || key === 'edicao supervisionada') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const mentor = pickParam(call, ['mentor', 'tutor', '2'], 'Designated Mentor');
    const duration = pickParam(call, ['duration', 'duracao', '3'], '6 months');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Administrative Probation · Mentorship',
      title: `${user} — Supervised by ${mentor}`,
      body: 'Substantive edits and policy compliance are reviewed under mandatory mentorship probation.',
      meta: `Duration: ${duration}`,
    });
  }

  if (key === 'interaction ban' || key === 'proibicao de interacao' || key === 'iban') {
    const user1 = pickParam(call, ['user1', 'usuario1', '1'], 'EditorA');
    const user2 = pickParam(call, ['user2', 'usuario2', '2'], 'EditorB');
    const authority = pickParam(call, ['authority', 'autoridade', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administrative Sanction · Interaction Ban',
      title: `Interaction Ban: ${user1} ↔ ${user2}`,
      body: `${user1} and ${user2} are prohibited from interacting with, commenting on, pinging, or reverting each other.`,
      meta: `Enforced by: ${authority}`,
    });
  }

  if (key === '0rr' || key === 'zero reversao') {
    const page = pickParam(call, ['page', 'pagina', '1'], 'start');
    const authority = pickParam(call, ['authority', 'autoridade', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Discretionary Sanction · 0RR Active',
      title: `Zero-Revert Rule (0RR) on [[${toWikiSlug(page)}|${page}]]`,
      body: 'No editor may revert existing content on this page without explicit prior consensus on the talk page.',
      meta: `Enforced by: ${authority}`,
    });
  }

  if (key === 'autoblock' || key === 'bloqueio automatico') {
    const id = pickParam(call, ['id', 'codigo', '1'], '#0000');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'MediaWiki System · Collateral Autoblock',
      title: `Autoblock ${id} active (24 hours)`,
      body: 'Your IP address was automatically blocked because it was recently shared with a blocked account. Request review on your talk page.',
      meta: `Original block admin: ${admin}`,
    });
  }

  if (key === 'schoolblock' || key === 'bloqueio escolar') {
    const institution = pickParam(call, ['institution', 'instituicao', '1'], 'Shared educational IP');
    const duration = pickParam(call, ['duration', 'duracao', '2'], '6 months');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Network Policy · School / Shared IP Soft Block',
      title: `${institution} (${duration})`,
      body: 'Anonymous editing from this shared network is temporarily disabled; registered contributors may still log in.',
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'csd' || key === 'criterio er') {
    const code = pickParam(call, ['code', 'codigo', '1'], 'G1');
    const description = pickParam(call, ['description', 'descricao', '2'], 'Speedy deletion criterion');
    return `**[CSD ${code}]** — ${description}`;
  }

  if (key === 'rfpp' || key === 'pedido de protecao') {
    const page = pickParam(call, ['page', 'pagina', '1'], 'start');
    const level = pickParam(call, ['level', 'nivel', '2'], 'Semi-protection');
    const status = pickParam(call, ['status', 'estado', '3'], 'Pending review');
    const admin = pickParam(call, ['admin', 'administrador', '4'], 'Administration');
    const normStat = normalizeTemplateKey(status);
    const variant: TemplateBlockVariant = normStat.includes('protect') || normStat.includes('proteg')
      ? 'success'
      : normStat.includes('declin') || normStat.includes('negad')
      ? 'alert'
      : 'navigation';
    return serializePredefinicaoBlock({
      variant,
      kicker: `Requests for Page Protection · ${level}`,
      title: `[[${toWikiSlug(page)}|${page}]] — ${status}`,
      body: `Protection evaluation for requested level: **${level}**.`,
      meta: `Officer: ${admin}`,
    });
  }

  if (key === 'unprotected' || key === 'desprotegido') {
    const level = pickParam(call, ['level', 'nivel', '1'], 'Protection lifted');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const reason = pickParam(call, ['reason', 'motivo', '3'], 'Normal editing restored.');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · Protection Removed',
      title: level,
      body: reason,
      meta: `Processed by: ${admin}`,
    });
  }

  if (key === 'rm technical' || key === 'movimentacao tecnica') {
    const from = pickParam(call, ['from', 'origem', '1'], 'old-title');
    const to = pickParam(call, ['to', 'destino', '2'], 'new-title');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Technical Move Queue (RM Technical)',
      title: `Move [[${toWikiSlug(from)}|${from}]] → [[${toWikiSlug(to)}|${to}]]`,
      body: 'Uncontroversial technical page move requiring administrator deletion over an obstructing redirect.',
      meta: `Processor: ${admin}`,
    });
  }

  if (key === 'suppress redirect' || key === 'sem redirecionamento') {
    const from = pickParam(call, ['from', 'origem', '1'], 'Old Title');
    const to = pickParam(call, ['to', 'destino', '2'], 'start');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Page Mover / Admin · Noredirect',
      title: `Moved "${from}" → [[${toWikiSlug(to)}|${to}]] (redirect suppressed)`,
      body: 'Source redirect was suppressed to avoid leaving an unusable or cross-namespace redirect behind.',
      meta: `Executed by: ${admin}`,
    });
  }

  if (key === 'mediawiki message' || key === 'mensagem do sistema') {
    const msgKey = pickParam(call, ['key', 'chave', '1'], 'MediaWiki:Sitenotice');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Interface Administrator');
    const purpose = pickParam(call, ['purpose', 'funcao', '3'], 'System interface customization.');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Interface Admin · MediaWiki Message',
      title: msgKey,
      body: purpose,
      meta: `Maintained by: ${admin}`,
    });
  }

  if (key === 'massmessage' || key === 'mensagem em massa') {
    const campaign = pickParam(call, ['campaign', 'campanha', '1'], 'Wiki Administrative Bulletin');
    const sender = pickParam(call, ['sender', 'remetente', '2'], 'Administration');
    const optout = pickParam(call, ['optout', 'descadastro', '3'], 'Delivered via Special:MassMessage.');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'MassMessage Delivery',
      title: campaign,
      body: optout,
      meta: `Dispatched by: ${sender}`,
    });
  }

  if (key === 'admin reset' || key === 'limpeza administrativa') {
    const target = pickParam(call, ['target', 'alvo', '1'], 'Shared Sandbox');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const dateVal = pickParam(call, ['date', 'data', '3']);
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Administrative Maintenance',
      title: `Reset completed: ${target}`,
      body: 'Test contents cleared during scheduled administrative maintenance.',
      meta: dateVal ? `Cleared by ${admin} · ${dateVal}` : `Cleared by ${admin}`,
    });
  }

  if (key === 'userpage deleted' || key === 'pagina usuario eliminada') {
    const criterion = pickParam(call, ['criterion', 'criterio', '1'], 'U5 (Not an encyclopedia webhost)');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Administration · Userpage Removed',
      title: `Userpage deleted (${criterion})`,
      body: 'Userpages may not be used as personal websites, resumes, or promotional hosting.',
      meta: `Action by: ${admin}`,
    });
  }

  if (key === 'cnr' || key === 'redirecionamento entre dominios') {
    const source = pickParam(call, ['source', 'origem', '1'], 'Improper cross-namespace redirect');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Administration · Cross-Namespace Redirect (CNR)',
      title: `Removed redirect: ${source}`,
      body: 'Cross-namespace redirects from article mainspace to Draft or User space are disallowed.',
      meta: `Removed by: ${admin}`,
    });
  }

  if (key === 'clerk archive' || key === 'arquivo administrativo') {
    const board = pickParam(call, ['board', 'quadro', '1'], 'Administrative Noticeboard');
    const clerk = pickParam(call, ['clerk', 'burocrata', '2'], 'Bureaucracy');
    const dateVal = pickParam(call, ['date', 'data', '3'], 'November 2026');
    const summary = pickParam(
      call,
      ['summary', 'resumo', '4'],
      'Closed threads preserved for historical reference; do not modify.'
    );
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: `Clerk Archive · ${board}`,
      title: `Archived Log (${dateVal})`,
      body: summary,
      meta: `Archived by: ${clerk}`,
    });
  }

  // 10j. Batch 10 Additional Bureaucrat, Steward, CheckUser, Sanction & Maintenance Templates
  if (key === 'bn notice' || key === 'notificacao burocratas' || key === 'pedidos a burocratas') {
    const section = pickParam(call, ['section', 'secao', '1'], 'Bureaucrat Review Request');
    const initiator = pickParam(call, ['initiator', 'autor', '2'], 'Collaborator');
    const thread = pickParam(call, ['thread', 'pagina', '3'], 'start');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Noticeboard Notification · Bureaucrats',
      title: `Bureaucrats Noticeboard thread: "${section}"`,
      body: `${initiator} opened a bureaucrat review item referencing your account or request at [[${toWikiSlug(thread)}|Bureaucrats Noticeboard]].`,
    });
  }

  if (key === 'recusal' || key === 'impedimento' || key === 'recusa por conflito') {
    const officer = pickParam(call, ['officer', 'admin', 'bureaucrat', '1'], 'Involved Officer');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Recused to preserve administrative neutrality and uninvolved review.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Governance · Officer Recusal',
      title: `${officer} recused from action`,
      body: reason,
    });
  }

  if (key === 'struck vote' || key === 'voto anulado' || key === 'voto riscado') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Voter');
    const reason = pickParam(call, ['reason', 'motivo', '2'], 'Struck per voting eligibility criteria.');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', 'clerk', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Bureaucrat / Clerk · Vote Struck',
      title: `Vote invalidated: ${user}`,
      body: reason,
      meta: `Struck by: ${bureaucrat}`,
    });
  }

  if (key === 'no consensus close' || key === 'sem consenso encerrado') {
    const action = pickParam(call, ['action', 'acao', '1'], 'No consensus — status quo maintained');
    const officer = pickParam(call, ['officer', 'admin', 'bureaucrat', '2'], 'Bureaucracy');
    const rationale = pickParam(
      call,
      ['rationale', 'justificativa', '3'],
      'Neither side established clear policy-based consensus.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Formal Closure · No Consensus',
      title: action,
      body: rationale,
      meta: `Closed by: ${officer}`,
    });
  }

  if (key === 'bureaucrat chat' || key === 'deliberacao burocratas') {
    const candidate = pickParam(call, ['candidate', 'candidato', '1'], 'Candidate');
    const panel = pickParam(call, ['panel', 'painel', '2'], 'Bureaucrat Panel');
    const status = pickParam(call, ['status', 'estado', '3'], 'Joint bureaucrat deliberation active');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: `Bureaucrat Discretionary Chat · ${panel}`,
      title: `Deliberation on ${candidate}`,
      body: `Because participation fell within the discretionary threshold range, the ${panel} is conducting a joint review.`,
      meta: `Status: ${status}`,
    });
  }

  if (key === 'flood' || key === 'bandeira flood' || key === 'edicoes em massa') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Admin');
    const task = pickParam(call, ['task', 'tarefa', '2'], 'Uncontroversial repetitive maintenance');
    const duration = pickParam(call, ['duration', 'duracao', '3'], '24 hours');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '4'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: `Bureaucrat Action · Temporary Flood Flag (${duration})`,
      title: `Flood Flag Active: ${user}`,
      body: task,
      meta: `Assigned by: ${bureaucrat}`,
    });
  }

  if (key === 'confirmed user' || key === 'usuario confirmado') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'NewContributor');
    const reason = pickParam(call, ['reason', 'motivo', '2'], 'Confirmed status granted early by request.');
    const officer = pickParam(call, ['officer', 'admin', 'bureaucrat', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'User Rights · Confirmed Status',
      title: `${user} granted Confirmed status`,
      body: reason,
      meta: `Granted by: ${officer}`,
    });
  }

  if (key === 'ipbe' || key === 'isencao de bloqueio ip') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const scope = pickParam(call, ['scope', 'escopo', '2'], 'Local IP Block Exemption');
    const officer = pickParam(call, ['officer', 'admin', 'steward', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'User Rights · IP Block Exempt (IPBE)',
      title: `${user} — ${scope}`,
      body: 'Account is exempted from collateral IP/range/proxy blocks to permit constructive editing.',
      meta: `Granted by: ${officer}`,
    });
  }

  if (key === 'account creator' || key === 'criador de contas') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'WorkshopLead');
    const officer = pickParam(call, ['officer', 'bureaucrat', '2'], 'Bureaucracy');
    const since = pickParam(call, ['since', 'desde', '3'], '2026');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Wiki Credential · Account Creator',
      title: `${user} — Account Creator (ACC)`,
      body: 'Authorized to create new contributor accounts above standard per-IP daily limits for workshops and onboarding.',
      meta: `Granted by ${officer} · Since ${since}`,
    });
  }

  if (key === 'edit filter manager' || key === 'gestor de filtros') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Admin');
    const role = pickParam(call, ['role', 'cargo', '2'], 'Edit Filter Manager');
    const officer = pickParam(call, ['officer', 'bureaucrat', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Wiki Credential · Automated Filters',
      title: `${user} — ${role}`,
      body: 'Authorized to inspect, create, and tune AbuseFilter rules and private filter logs.',
      meta: `Appointed by: ${officer}`,
    });
  }

  if (key === 'api revoked' || key === 'credencial revogada') {
    const app = pickParam(call, ['app', 'ferramenta', '1'], 'API Consumer');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Disabled due to security or policy compliance issue.'
    );
    const officer = pickParam(call, ['officer', 'admin', '3'], 'Interface Administrator');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Security Action · OAuth / Bot Token Revoked',
      title: `Revoked API Grant: ${app}`,
      body: reason,
      meta: `Revoked by: ${officer}`,
    });
  }

  if (key === 'admin close' || key === 'fecho administrativo') {
    const outcome = pickParam(call, ['outcome', 'resultado', '1'], 'Discussion closed by Administration');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const rationale = pickParam(
      call,
      ['rationale', 'justificativa', '3'],
      'Closed per administrative review of community input.'
    );
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Administrative Closure',
      title: outcome,
      body: rationale,
      meta: `Closed by: ${admin}`,
    });
  }

  if (key === 'on hold' || key === 'em espera' || key === 'aguardando esclarecimento') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Request placed on hold awaiting additional information.'
    );
    const officer = pickParam(call, ['officer', 'admin', '2'], 'Administration');
    const deadline = pickParam(call, ['deadline', 'prazo', '3'], '48 hours');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Queue Status · On Hold',
      title: `Action On Hold (${deadline})`,
      body: reason,
      meta: `Placed by: ${officer}`,
    });
  }

  if (key === 'relisted' || key === 'prorrogado debate') {
    const round = pickParam(call, ['round', 'ciclo', '1'], '1st relist');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Discussion Relisted',
      title: `Consensus debate relisted (${round})`,
      body: 'Relisted to gather broader community participation before administrative closure.',
      meta: `Relisted by: ${admin}`,
    });
  }

  if (key === 'speedy keep' || key === 'manutencao rapida') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Closed early as Keep under Speedy Keep criteria.'
    );
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · Speedy Keep',
      title: 'Deletion Nomination Closed Early (Keep)',
      body: reason,
      meta: `Closed by: ${admin}`,
    });
  }

  if (key === 'pp vandalism' || key === 'protecao vandalismo') {
    const level = pickParam(call, ['level', 'nivel', '1'], 'Semi-protected');
    const duration = pickParam(call, ['duration', 'duracao', '2'], '6 months');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Protection · Vandalism Prevention',
      title: `${level} (${duration})`,
      body: 'Editing temporarily restricted due to high-volume persistent vandalism.',
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'pp blp' || key === 'protecao blp') {
    const duration = pickParam(call, ['duration', 'duracao', '1'], 'Indefinite');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Protection · Living Person Biography (BLP)',
      title: `BLP Protection Active (${duration})`,
      body: 'Protected to prevent unsourced contentious claims or defamation regarding a living individual.',
      meta: `Applied by: ${admin}`,
    });
  }

  if (key === 'ep done' || key === 'pedido edicao atendido') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const revision = pickParam(call, ['revision', 'resumo', '2'], 'Requested change applied to protected page.');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Protected Edit Request · Done',
      title: 'Edit Request Implemented',
      body: revision,
      meta: `Implemented by: ${admin}`,
    });
  }

  if (key === 'ep declined' || key === 'pedido edicao recusado') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Please obtain talk-page consensus or supply reliable sources before re-requesting.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Protected Edit Request · Declined',
      title: 'Edit Request Not Implemented',
      body: reason,
      meta: `Reviewed by: ${admin}`,
    });
  }

  if (key === 'cu sleepers' || key === 'contas dormentes') {
    const count = pickParam(call, ['count', 'quantidade', '1'], 'Additional sleeper accounts');
    const master = pickParam(call, ['master', 'mestre', '2'], 'MasterAccount');
    const checkuser = pickParam(call, ['checkuser', 'verificador', '3'], 'CheckUser');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'CheckUser · Sleeper Sockpuppets Blocked',
      title: `${count} linked to ${master}`,
      body: 'Dormant sockpuppet accounts uncovered during technical CheckUser sweep have been blocked.',
      meta: `CheckUser: ${checkuser}`,
    });
  }

  if (key === 'cu declined' || key === 'verificacao recusada') {
    const reason = pickParam(
      call,
      ['reason', 'motivo', '1'],
      'Check declined per CheckUser privacy and evidence guidelines.'
    );
    const checkuser = pickParam(call, ['checkuser', 'verificador', '2'], 'CheckUser');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'CheckUser Procedural Decision',
      title: 'CheckUser Request Declined',
      body: reason,
      meta: `CheckUser: ${checkuser}`,
    });
  }

  if (key === 'cu unlikely' || key === 'sem relacao tecnica') {
    const caseName = pickParam(call, ['case', 'caso', '1'], 'SPI Case');
    const checkuser = pickParam(call, ['checkuser', 'verificador', '2'], 'CheckUser');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'CheckUser Finding · Unlikely',
      title: `${caseName}: No technical correlation found`,
      body: 'Available technical data does not link the investigated accounts.',
      meta: `CheckUser: ${checkuser}`,
    });
  }

  if (key === 'os processed' || key === 'oversight concluido') {
    const ticket = pickParam(call, ['ticket', 'referencia', '1'], 'Oversight Queue Item');
    const officer = pickParam(call, ['officer', 'oversight', '2'], 'Oversight');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Oversight · Request Processed',
      title: `Suppression completed (${ticket})`,
      body: 'Requested private or sensitive entries have been permanently hidden from public revision and log views.',
      meta: `Processed by: ${officer}`,
    });
  }

  if (key === 'gsr' || key === 'relato abuso global') {
    const target = pickParam(call, ['target', 'alvo', '1'], 'TargetAccount');
    const abuseType = pickParam(call, ['type', 'tipo', '2'], 'Cross-wiki abuse');
    const reporter = pickParam(call, ['reporter', 'autor', '3'], 'Local Admin');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Steward / Global Sysop Referral',
      title: `Global Intervention Requested: ${target}`,
      body: `Reported issue: ${abuseType}.`,
      meta: `Filed by: ${reporter}`,
    });
  }

  if (key === 'unblock condition' || key === 'desbloqueio condicional') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const condition = pickParam(
      call,
      ['condition', 'condicao', '2'],
      'Strict compliance with editorial and conduct policies.'
    );
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Administration · Conditional Unblock',
      title: `Conditional Unblock Granted: ${user}`,
      body: `Binding restriction: ${condition}`,
      meta: `Approved by: ${admin}`,
    });
  }

  if (key === 'block extended' || key === 'bloqueio agravado') {
    const duration = pickParam(call, ['duration', 'duracao', '1'], 'Indefinite');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Extended due to ongoing policy violations during active block.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administration · Block Escalated',
      title: `Block Extended to ${duration}`,
      body: reason,
      meta: `Executed by: ${admin}`,
    });
  }

  if (key === 'block modified' || key === 'bloqueio alterado') {
    const newduration = pickParam(call, ['newduration', 'duracao', '1'], 'Modified scope');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Block parameters adjusted after administrative review.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Administration · Block Modified',
      title: `Updated Block: ${newduration}`,
      body: reason,
      meta: `Modified by: ${admin}`,
    });
  }

  if (key === 'unblocked' || key === 'desbloqueado') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const reason = pickParam(call, ['reason', 'motivo', '2'], 'Editing privileges have been restored.');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · Block Lifted',
      title: 'Account Unblocked',
      body: reason,
      meta: `Unblocked by: ${admin}`,
    });
  }

  if (key === 'coi block' || key === 'bloqueio edicao paga') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const entity = pickParam(call, ['entity', 'entidade', '2'], 'Affiliated entity');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Policy Enforcement · Paid / COI Block',
      title: 'Account blocked pending COI / Paid Disclosure',
      body: `Disclose any compensated relationship with "${entity}" per Terms of Use before requesting unblock.`,
      meta: `Blocked by: ${admin}`,
    });
  }

  if (key === 'disruptive block' || key === 'bloqueio disrupcao') {
    const duration = pickParam(call, ['duration', 'duracao', '1'], '1 week');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '3'],
      'Blocked for persistent disruptive editing contrary to consensus.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: `Administration · Disruptive Editing Block (${duration})`,
      title: 'Blocked for Disruptive Editing',
      body: reason,
      meta: `Blocked by: ${admin}`,
    });
  }

  if (key === 'npa block' || key === 'bloqueio ataques pessoais') {
    const duration = pickParam(call, ['duration', 'duracao', '1'], '72 hours');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: `Administration · Conduct Block (${duration})`,
      title: 'Blocked for Personal Attacks / Harassment (WP:NPA)',
      body: 'Comment on content, not on contributors. Repeated personal attacks or harassment result in escalating blocks.',
      meta: `Blocked by: ${admin}`,
    });
  }

  if (key === 'file deleted' || key === 'arquivo eliminado') {
    const file = pickParam(call, ['file', 'arquivo', '1'], 'MediaFile');
    const criterion = pickParam(call, ['criterion', 'criterio', '2'], 'F9 (Copyright / Licensing)');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Administration · Media File Deleted',
      title: `Deleted File: ${file}`,
      body: `Removed under media deletion criterion **${criterion}**.`,
      meta: `Deleted by: ${admin}`,
    });
  }

  if (key === 'gadget update' || key === 'atualizacao gadget') {
    const gadget = pickParam(call, ['gadget', 'recurso', '1'], 'Sitewide Gadget');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Interface Administrator');
    const summary = pickParam(call, ['summary', 'resumo', '3'], 'Deployed tested UI script update.');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Interface Admin · Gadget / Script Update',
      title: gadget,
      body: summary,
      meta: `Updated by: ${admin}`,
    });
  }

  if (key === 'global block' || key === 'bloqueio ip global') {
    const ip = pickParam(call, ['ip', '1'], 'Global IP Range');
    const duration = pickParam(call, ['duration', 'duracao', '2'], '1 year');
    const steward = pickParam(call, ['steward', 'admin', '3'], 'Steward');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Meta-Wiki / Steward · Global IP Block',
      title: `Globally Blocked IP: ${ip} (${duration})`,
      body: 'This IP or range is globally blocked across all connected wiki projects due to cross-wiki abuse or open proxy usage.',
      meta: `Steward: ${steward}`,
    });
  }

  // 10k. Batch 11 Additional Administrative, Bureaucrat, Arbitration & Technical Templates
  if (key === 'rfa passed' || key === 'promoted' || key === 'candidatura aprovada') {
    const candidate = pickParam(call, ['candidate', 'candidato', 'user', '1'], 'Sample Editor');
    const role = pickParam(call, ['role', 'cargo', 'group', '2'], 'Administrator (Sysop)');
    const tally = pickParam(call, ['tally', 'votos', '3'], 'Strong consensus');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '4'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Bureaucrat Closing · Promoted',
      title: `${candidate} promoted to ${role}`,
      body: `Community review closed with consensus to promote. Final tally: **${tally}**.`,
      meta: `Closed & rights granted by: ${bureaucrat}`,
    });
  }

  if (key === 'rfa failed' || key === 'not promoted' || key === 'candidatura nao aprovada') {
    const candidate = pickParam(call, ['candidate', 'candidato', 'user', '1'], 'Sample Editor');
    const reason = pickParam(call, ['reason', 'motivo', '2'], 'Insufficient consensus to promote at close.');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Bureaucrat Closing · Not Promoted',
      title: `Nomination closed without promotion: ${candidate}`,
      body: reason,
      meta: `Archived by: ${bureaucrat}`,
    });
  }

  if (key === 'rfa hold' || key === 'prorrogacao burocratica' || key === 'bureaucrat extension') {
    const candidate = pickParam(call, ['candidate', 'candidato', 'user', '1'], 'Sample Editor');
    const duration = pickParam(call, ['duration', 'duracao', '2'], '48 hours');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Bureaucrat Hold · Extended Review',
      title: `Nomination extended (${duration}): ${candidate}`,
      body: 'Bureaucrats have placed this nomination on hold to allow additional community discussion and consensus assessment.',
      meta: `Extended by: ${bureaucrat}`,
    });
  }

  if (key === 'autopatrolled granted' || key === 'autorrevisor atribuido') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · User Right Granted',
      title: `Autopatrolled flag granted to ${user}`,
      body: 'New pages created by this editor are automatically marked as patrolled based on demonstrated familiarity with content policies.',
      meta: `Granted by: ${admin}`,
    });
  }

  if (key === 'npr granted' || key === 'patrulhador atribuido' || key === 'new page reviewer') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · User Right Granted',
      title: `New Page Reviewer flag granted to ${user}`,
      body: 'This account is authorized to patrol new articles, mark pages reviewed, and triage drafts.',
      meta: `Granted by: ${admin}`,
    });
  }

  if (key === 'reviewer granted' || key === 'revisor atribuido' || key === 'pending changes reviewer') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · User Right Granted',
      title: `Pending Changes Reviewer granted to ${user}`,
      body: 'This editor may review, accept, or reject pending edits on Pending Changes-protected articles.',
      meta: `Granted by: ${admin}`,
    });
  }

  if (key === 'page mover granted' || key === 'movedor de paginas atribuido' || key === 'page mover') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · User Right Granted',
      title: `Page Mover flag granted to ${user}`,
      body: 'This editor is authorized to move subpages, suppress redirects after moves, and carry out round-robin title swaps.',
      meta: `Granted by: ${admin}`,
    });
  }

  if (key === 'importer' || key === 'importador atribuido' || key === 'transwiki importer') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Admin');
    const scope = pickParam(call, ['scope', 'escopo', '2'], 'Transwiki Import');
    const officer = pickParam(call, ['officer', 'bureaucrat', 'burocrata', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Bureaucrat / Steward · Importer Right',
      title: `Importer permission granted to ${user}`,
      body: `Authorized for **${scope}** operations with attribution preservation via Special:Import.`,
      meta: `Granted by: ${officer}`,
    });
  }

  if (key === 'cu confirmed' || key === 'verificacao confirmada') {
    const accounts = pickParam(call, ['accounts', 'contas', '1'], 'Investigated accounts');
    const checkuser = pickParam(call, ['checkuser', 'verificador', '2'], 'CheckUser');
    const note = pickParam(call, ['note', 'nota', '3'], 'Confirmed technical relationship; enforcement applied.');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'CheckUser Finding · Confirmed',
      title: `Technical link confirmed: ${accounts}`,
      body: note,
      meta: `CheckUser: ${checkuser}`,
    });
  }

  if (key === 'cu stale' || key === 'dados expirados') {
    const checkuser = pickParam(call, ['checkuser', 'verificador', '1'], 'CheckUser');
    const note = pickParam(
      call,
      ['note', 'nota', '2'],
      'Relevant accounts have no recent technical log data available (>90 days).'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'CheckUser Finding · Stale Data',
      title: 'CheckUser Unable to Verify — Logs Expired',
      body: note,
      meta: `CheckUser: ${checkuser}`,
    });
  }

  if (key === 'cu endorsed' || key === 'verificacao endossada') {
    const clerk = pickParam(call, ['clerk', 'admin', '1'], 'SPI Clerk');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Sufficient behavioral evidence presented for CheckUser inspection.'
    );
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'SPI Clerk · CheckUser Endorsed',
      title: 'Referred to CheckUser Queue',
      body: reason,
      meta: `Endorsed by: ${clerk}`,
    });
  }

  if (key === 'spi close' || key === 'spi arquivado') {
    const outcome = pickParam(call, ['outcome', 'resultado', '1'], 'Investigation concluded and archived');
    const clerk = pickParam(call, ['clerk', 'admin', '2'], 'SPI Clerk');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Sockpuppet Investigations · Closed',
      title: `SPI Case Archived — ${outcome}`,
      body: 'All open administrative actions for this investigation are complete and the case log is ready for archival.',
      meta: `Closed by: ${clerk}`,
    });
  }

  if (key === 'ds/alert' || key === 'ae alert' || key === 'alerta de sancao arbitral') {
    const topic = pickParam(call, ['topic', 'topico', '1'], 'Designated Contentious Topic');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const dateVal = pickParam(call, ['date', 'data', '3']);
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Arbitration Committee · Contentious Topic Alert',
      title: `Formal Awareness Notice: ${topic}`,
      body: `This notice formally informs you that "${topic}" is subject to Arbitration discretionary sanctions, including 1RR limits or topic restrictions.`,
      meta: dateVal ? `Issued by ${admin} · ${dateVal}` : `Issued by ${admin}`,
    });
  }

  if (key === 'ae sanction' || key === 'sancao arbitral aplicada') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const topic = pickParam(call, ['topic', 'topico', '2'], 'Contentious Topic');
    const sanction = pickParam(call, ['sanction', 'sancao', '3'], 'Discretionary restriction active');
    const admin = pickParam(call, ['admin', 'administrador', '4'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Arbitration Enforcement · Sanction Logged',
      title: `${user}: ${sanction}`,
      body: `Discretionary sanction imposed under Arbitration Committee authority for the topic "${topic}".`,
      meta: `Enforced by: ${admin}`,
    });
  }

  if (key === 'histsplit' || key === 'divisao de historico') {
    const source = pickParam(call, ['source', 'origem', '1'], 'Source Article');
    const target = pickParam(call, ['target', 'destino', '2'], 'Split Article');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · History Split Completed',
      title: `Separated histories: ${source} → ${target}`,
      body: 'Selected revisions have been cleanly separated to preserve accurate page attribution and licensing history.',
      meta: `Executed by: ${admin}`,
    });
  }

  if (key === 'round robin' || key === 'troca circular de titulos') {
    const pageA = pickParam(call, ['pageA', 'paginaA', '1'], 'Title A');
    const pageB = pickParam(call, ['pageB', 'paginaB', '2'], 'Title B');
    const mover = pickParam(call, ['mover', 'admin', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Administration / Page Mover · Round-Robin Swap',
      title: `Swapped titles: ${pageA} ⇄ ${pageB}`,
      body: 'Both page histories and talk pages were exchanged cleanly via a temporary holding title.',
      meta: `Executed by: ${mover}`,
    });
  }

  if (key === 'unsalted' || key === 'dessalgado' || key === 'protecao criacao removida') {
    const title = pickParam(call, ['title', 'titulo', '1'], 'Target Title');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const reason = pickParam(call, ['reason', 'motivo', '3'], 'Creation protection lifted per administrative review.');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Protection · Unsalted',
      title: `Creation protection lifted: ${title}`,
      body: reason,
      meta: `Lifted by: ${admin}`,
    });
  }

  if (key === 'move reverted' || key === 'movimentacao revertida') {
    const target = pickParam(call, ['target', 'alvo', '1'], 'Original Title');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const note = pickParam(
      call,
      ['note', 'nota', '3'],
      'Unauthorized move reverted and leftover redirects removed.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Administration · Page Move Reverted',
      title: `Restored title: ${target}`,
      body: note,
      meta: `Action by: ${admin}`,
    });
  }

  if (key === 'wp:refund' || key === 'refunded' || key === 'restaurado para rascunho') {
    const draft = pickParam(call, ['draft', 'rascunho', '1'], 'Draft:Restored Article');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · WP:REFUND Completed',
      title: `Restored to draftspace: ${draft}`,
      body: 'Previously deleted content has been restored to draftspace upon request so it can be improved before review.',
      meta: `Restored by: ${admin}`,
    });
  }

  if (key === 'revdel declined' || key === 'ocultacao recusada') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Requested revisions do not qualify for suppression under RD1–RD4 policy.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Administration / Oversight · RevDel Declined',
      title: 'Revision Deletion Request Declined',
      body: reason,
      meta: `Reviewed by: ${admin}`,
    });
  }

  if (key === 'effp done' || key === 'falso positivo corrigido') {
    const filter = pickParam(call, ['filter', 'filtro', '1'], 'Edit Filter');
    const manager = pickParam(call, ['manager', 'gestor', 'admin', '2'], 'Edit Filter Manager');
    const note = pickParam(
      call,
      ['note', 'nota', '3'],
      'Filter condition adjusted to eliminate false positives.'
    );
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Edit Filter Manager · False Positive Resolved',
      title: `${filter} — Updated`,
      body: note,
      meta: `Resolved by: ${manager}`,
    });
  }

  if (key === 'ep clarify' || key === 'pedido edicao esclarecer') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const note = pickParam(
      call,
      ['note', 'nota', '2'],
      'Please specify the exact change requested and link supporting consensus.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Protected Edit Request · Clarification Needed',
      title: 'On Hold Pending Details',
      body: note,
      meta: `Reviewed by: ${admin}`,
    });
  }

  if (key === 'ep already done' || key === 'pedido edicao ja feito') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Protected Edit Request · Closed',
      title: 'Requested Edit Already Implemented',
      body: 'The requested modification was already applied in a prior revision or template sync.',
      meta: `Closed by: ${admin}`,
    });
  }

  if (key === 'batch rollback' || key === 'reversao em lote') {
    const target = pickParam(call, ['target', 'alvo', 'user', '1'], 'Target account');
    const count = pickParam(call, ['count', 'quantidade', '2'], 'Multiple edits');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Administration / Rollbacker · Batch Rollback',
      title: `Mass-reverted ${count} by ${target}`,
      body: 'Disruptive edits across affected articles have been reverted cleanly in batch.',
      meta: `Executed by: ${admin}`,
    });
  }

  if (key === 'tor' || key === 'tor block' || key === 'bloqueio tor') {
    const admin = pickParam(call, ['admin', 'sistema', '1'], 'TorBlock System');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Automated Security · Tor Exit Node',
      title: 'IP Blocked — Tor Anonymizing Node',
      body: 'Unregistered editing from Tor exit nodes is disabled sitewide. Registered editors with IP Block Exemption may still contribute.',
      meta: `Enforced by: ${admin}`,
    });
  }

  if (key === 'wmf global ban' || key === 'banimento global wmf') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'BannedUser');
    const authority = pickParam(call, ['authority', 'autoridade', '2'], 'Trust & Safety / Global Community');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Trust & Safety · Global Ban',
      title: `Globally Banned Account: ${user}`,
      body: 'This user is banned from all Wikimedia projects and associated community spaces. All edits made in evasion may be reverted on sight.',
      meta: `Authority: ${authority}`,
    });
  }

  if (key === 'sul merge' || key === 'fusao sul') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const officer = pickParam(call, ['officer', 'steward', 'burocrata', '2'], 'Steward');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Steward / CentralAuth · SUL Unified',
      title: `Unified Account Merge Completed: ${user}`,
      body: 'Local accounts across connected wikis have been consolidated under Single User Login (SUL).',
      meta: `Processed by: ${officer}`,
    });
  }

  if (key === 'admin audit' || key === 'auditoria de estatutos' || key === 'bureaucrat audit') {
    const period = pickParam(call, ['period', 'periodo', '1'], 'Periodic Rights Audit');
    const status = pickParam(call, ['status', 'resumo', '2'], 'All flagged accounts reviewed under inactivity policy.');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Bureaucrat Governance · Rights Audit',
      title: period,
      body: status,
      meta: `Audited by: ${bureaucrat}`,
    });
  }

  // 10l. Batch 12 Remaining Administrative, Bureaucrat, CheckUser, Deletion & Rights Templates
  if (key === 'rollback granted' || key === 'reversor atribuido') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · User Right Granted',
      title: `Rollback right granted to ${user}`,
      body: 'This editor is authorized to use the one-click rollback tool to revert obvious vandalism and disruptive edits.',
      meta: `Granted by: ${admin}`,
    });
  }

  if (key === 'file mover granted' || key === 'movedor de arquivos atribuido') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · User Right Granted',
      title: `File Mover right granted to ${user}`,
      body: 'This account may rename uploaded media files cleanly when resolving file naming guidelines or duplicates.',
      meta: `Granted by: ${admin}`,
    });
  }

  if (key === 'template editor granted' || key === 'editor de predefinicoes atribuido') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administration · User Right Granted',
      title: `Template Editor right granted to ${user}`,
      body: 'Authorized to modify template-protected templates, stylesheets, and high-transclusion Lua modules.',
      meta: `Granted by: ${admin}`,
    });
  }

  if (key === 'eliminator granted' || key === 'eliminador atribuido') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Editor');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '2'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Bureaucrat Action · Eliminator Granted',
      title: `Eliminator flag granted to ${user}`,
      body: 'Authorized to execute speedy deletions and close consensus deletion discussions per community approval.',
      meta: `Granted by: ${bureaucrat}`,
    });
  }

  if (key === 'inactivity desysop' || key === 'remocao por inatividade') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Admin');
    const group = pickParam(call, ['group', 'grupo', '2'], 'Administrator');
    const period = pickParam(call, ['period', 'periodo', '3'], 'Exceeds policy inactivity window');
    const officer = pickParam(call, ['officer', 'bureaucrat', 'burocrata', '4'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Bureaucrat / Steward · Inactivity Removal',
      title: `Removed "${group}" from ${user}`,
      body: `Administrative flag removed under inactivity policy (${period}). Tools may be restored upon re-application.`,
      meta: `Processed by: ${officer}`,
    });
  }

  if (key === 'retired admin' || key === 'resigned' || key === 'renuncia de estatuto') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Admin');
    const group = pickParam(call, ['group', 'grupo', '2'], 'Administrator');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Bureaucrat Log · Voluntary Resignation',
      title: `${user} voluntarily resigned ${group} tools`,
      body: 'Privileges were returned voluntarily in good standing without pending disputes or administrative concerns.',
      meta: `Logged by: ${bureaucrat}`,
    });
  }

  if (key === 'rename declined' || key === 'renomeacao recusada') {
    const target = pickParam(call, ['target', 'alvo', '1'], 'RequestedUsername');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Requested username is unavailable or violates username policy.'
    );
    const renamer = pickParam(call, ['renamer', 'bureaucrat', 'burocrata', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Bureaucrat / Global Renamer · Rename Declined',
      title: `Rename declined for "${target}"`,
      body: reason,
      meta: `Reviewed by: ${renamer}`,
    });
  }

  if (key === 'bot denied' || key === 'brfa denied' || key === 'robo recusado') {
    const bot = pickParam(call, ['bot', 'robo', '1'], 'SampleBot');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Request expired or declined due to unresolved technical concerns.'
    );
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Bureaucrat / BAG · Bot Request Declined',
      title: `Bot flag not granted: ${bot}`,
      body: reason,
      meta: `Closed by: ${bureaucrat}`,
    });
  }

  if (key === 'bot op' || key === 'operador de robo') {
    const operator = pickParam(call, ['operator', 'operador', '1'], 'Sample Maintainer');
    const bots = pickParam(call, ['bots', 'robos', '2'], 'AuthorizedBot');
    const bureaucrat = pickParam(call, ['bureaucrat', 'burocrata', '3'], 'Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Bureaucrat Verified · Bot Operator',
      title: `Operator: ${operator}`,
      body: `Authorized bot account(s): **${bots}**. Operator is responsible for automated edits and emergency shutoff.`,
      meta: `Verified by: ${bureaucrat}`,
    });
  }

  if (key === 'arbcom desysop' || key === 'desnomeacao arbitral') {
    const user = pickParam(call, ['user', 'usuario', '1'], 'Sample Admin');
    const caseName = pickParam(call, ['case', 'caso', '2'], 'Arbitration Committee Remedy');
    const officer = pickParam(call, ['officer', 'steward', 'burocrata', '3'], 'Steward / Bureaucracy');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Arbitration Remedy · Privileges Stripped',
      title: `Arbitration Desysop: ${user}`,
      body: `Administrator or advanced rights removed pursuant to binding decision in **${caseName}**.`,
      meta: `Executed by: ${officer}`,
    });
  }

  if (key === 'cu inconclusive' || key === 'verificacao inconclusiva') {
    const checkuser = pickParam(call, ['checkuser', 'verificador', '1'], 'CheckUser');
    const note = pickParam(
      call,
      ['note', 'nota', '2'],
      'Technical data neither confirms nor disproves account connection.'
    );
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'CheckUser Finding · Inconclusive',
      title: 'Technical Check Inconclusive',
      body: note,
      meta: `CheckUser: ${checkuser}`,
    });
  }

  if (key === 'cu fishing' || key === 'sem evidencia comportamental') {
    const checkuser = pickParam(call, ['checkuser', 'verificador', '1'], 'CheckUser');
    const note = pickParam(
      call,
      ['note', 'nota', '2'],
      'Declined under CheckUser privacy policy: behavioral evidence required first.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'CheckUser Policy · Request Declined',
      title: 'Insufficient Behavioral Basis (No Fishing)',
      body: note,
      meta: `CheckUser: ${checkuser}`,
    });
  }

  if (key === 'cu possible' || key === 'verificacao possivel') {
    const accounts = pickParam(call, ['accounts', 'contas', '1'], 'Checked accounts');
    const checkuser = pickParam(call, ['checkuser', 'verificador', '2'], 'CheckUser');
    const note = pickParam(
      call,
      ['note', 'nota', '3'],
      'Plausible technical overlap detected; defer to behavioral evaluation.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'CheckUser Finding · Possible',
      title: `Possible technical overlap: ${accounts}`,
      body: note,
      meta: `CheckUser: ${checkuser}`,
    });
  }

  if (key === 'os requested' || key === 'supressao solicitada') {
    const revisions = pickParam(call, ['revisions', 'revisoes', '1'], 'Flagged revisions');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Oversight Queue · Urgent Review',
      title: `Suppression requested: ${revisions}`,
      body: 'Revisions provisionally hidden via RevDel and escalated to Oversighters for permanent suppression review.',
      meta: `Escalated by: ${admin}`,
    });
  }

  if (key === 'spi behavioral' || key === 'analise comportamental') {
    const master = pickParam(call, ['master', 'mestre', '1'], 'MasterAccount');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    const note = pickParam(
      call,
      ['note', 'nota', '3'],
      'Behavioral evidence sufficient; administrative action taken.'
    );
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'SPI Resolution · Behavioral Match (Duck)',
      title: `Resolved via behavioral match: ${master}`,
      body: note,
      meta: `Closed by: ${admin}`,
    });
  }

  if (key === 'unblock declined' || key === 'desbloqueio recusado') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const reason = pickParam(
      call,
      ['reason', 'motivo', '2'],
      'Block remains warranted; review policy requirements before submitting a new appeal.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administrative Verdict · Unblock Declined',
      title: 'Unblock Request Declined',
      body: reason,
      meta: `Reviewed by: ${admin}`,
    });
  }

  if (key === 'unblock accepted' || key === 'desbloqueio aceito') {
    const admin = pickParam(call, ['admin', 'administrador', '1'], 'Administration');
    const note = pickParam(
      call,
      ['note', 'nota', '2'],
      'Appeal accepted and block lifted by an uninvolved administrator.'
    );
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Administrative Verdict · Unblock Accepted',
      title: 'Unblock Granted',
      body: note,
      meta: `Unblocked by: ${admin}`,
    });
  }

  if (key === 'webhost block' || key === 'bloqueio datacenter') {
    const range = pickParam(call, ['range', 'faixa', 'ip', '1'], 'Hosting IP Range');
    const provider = pickParam(call, ['provider', 'provedor', '2'], 'Colocation / Cloud Host');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administration · Datacenter / Webhost Block',
      title: `Webhost Range Blocked: ${range}`,
      body: `Editing from cloud infrastructure or VPS IP range (**${provider}**) is blocked to prevent automated spam and proxy evasion.`,
      meta: `Issued by: ${admin}`,
    });
  }

  if (key === 'hardblock' || key === 'bloqueio rigido') {
    const range = pickParam(call, ['range', 'faixa', 'ip', '1'], 'Affected IP Range');
    const duration = pickParam(call, ['duration', 'duracao', '2'], '1 week');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administration · Hard-Block Active',
      title: `Hard-Blocked: ${range} (${duration})`,
      body: 'Both anonymous and logged-in account edits from this IP or range are blocked. Registered editors may request IP Block Exemption.',
      meta: `Enforced by: ${admin}`,
    });
  }

  if (key === 'ip softblock' || key === 'anon softblock' || key === 'bloqueio brando') {
    const range = pickParam(call, ['range', 'faixa', 'ip', '1'], 'Shared IP Range');
    const duration = pickParam(call, ['duration', 'duracao', '2'], '72 hours');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Administration · Anon-Only Soft-Block',
      title: `Soft-Blocked (Anon-Only): ${range} (${duration})`,
      body: 'Anonymous editing from this shared IP is temporarily disabled, while registered users in good standing may log in and edit.',
      meta: `Issued by: ${admin}`,
    });
  }

  if (key === 'ecp restriction' || key === 'restricao estendida') {
    const topic = pickParam(call, ['topic', 'topico', '1'], 'Designated Topic');
    const authority = pickParam(call, ['authority', 'autoridade', '2'], 'Arbitration Committee');
    return serializePredefinicaoBlock({
      variant: 'warning',
      kicker: 'Arbitration Restriction · 30/500 Extended Confirmed',
      title: `Extended-Confirmed Requirement Active: ${topic}`,
      body: 'Only accounts with at least 30 days of tenure and 500 edits may edit pages or discussions within this topic area.',
      meta: `Authority: ${authority}`,
    });
  }

  if (key === '2rr' || key === 'duas reversoes') {
    const page = pickParam(call, ['page', 'pagina', '1'], 'This page');
    const duration = pickParam(call, ['duration', 'duracao', '2'], 'Indefinite / Until consensus');
    const admin = pickParam(call, ['admin', 'administrador', '3'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Administrative Restriction · 2RR Active',
      title: `Two-Revert Rule (2RR) on ${page}`,
      body: 'Editors are limited to a maximum of two reverts per 24 hours on this page while content disputes are resolved.',
      meta: `Duration: ${duration} · Enforced by: ${admin}`,
    });
  }

  if (key === 'afd delete' || key === 'pe eliminada') {
    const closer = pickParam(call, ['closer', 'admin', 'administrador', '1'], 'Administration');
    const rationale = pickParam(
      call,
      ['rationale', 'motivo', '2'],
      'Consensus to delete under wiki notability and content policies.'
    );
    return serializePredefinicaoBlock({
      variant: 'alert',
      kicker: 'Deletion Discussion · Closed as Delete',
      title: 'Result: Delete',
      body: rationale,
      meta: `Closed by: ${closer}`,
    });
  }

  if (key === 'afd keep' || key === 'pe mantida') {
    const closer = pickParam(call, ['closer', 'admin', 'administrador', '1'], 'Administration');
    const rationale = pickParam(
      call,
      ['rationale', 'motivo', '2'],
      'Consensus to keep; independent reliable sourcing verified.'
    );
    return serializePredefinicaoBlock({
      variant: 'success',
      kicker: 'Deletion Discussion · Closed as Keep',
      title: 'Result: Keep',
      body: rationale,
      meta: `Closed by: ${closer}`,
    });
  }

  if (key === 'afd merge' || key === 'pe fundir') {
    const target = pickParam(call, ['target', 'destino', '1'], 'Target Article');
    const closer = pickParam(call, ['closer', 'admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Deletion Discussion · Closed as Merge / Redirect',
      title: `Result: Merge & Redirect to ${target}`,
      body: `Community consensus determined that valid material should be merged into [[${toWikiSlug(target)}|${target}]].`,
      meta: `Closed by: ${closer}`,
    });
  }

  if (key === 'g13 deleted' || key === 'rascunho expirado eliminado') {
    const draft = pickParam(call, ['draft', 'rascunho', '1'], 'Draft:Article');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Speedy Deletion · CSD G13',
      title: `Abandoned Draft Deleted: ${draft}`,
      body: 'Deleted after 6+ months of inactivity under CSD G13. This draft can be restored uncontroversially via WP:REFUND.',
      meta: `Deleted by: ${admin}`,
    });
  }

  if (key === 'pp expired' || key === 'protecao expirada') {
    const page = pickParam(call, ['page', 'pagina', '1'], 'This page');
    const officer = pickParam(call, ['officer', 'admin', '2'], 'Administration');
    return serializePredefinicaoBlock({
      variant: 'navigation',
      kicker: 'Protection Log · Expired',
      title: `Temporary protection expired on ${page}`,
      body: 'The scheduled protection period has ended and normal editing permissions have been restored.',
      meta: `Logged by: ${officer}`,
    });
  }

  if (key === 'sitenotice' || key === 'aviso global wiki') {
    const campaign = pickParam(call, ['campaign', 'campanha', '1'], 'Community Notice');
    const admin = pickParam(call, ['admin', 'administrador', '2'], 'Interface Administrator');
    const windowVal = pickParam(call, ['window', 'janela', '3'], 'Active until closed');
    return serializePredefinicaoBlock({
      variant: 'info',
      kicker: 'Interface Admin · SiteNotice Broadcast',
      title: campaign,
      body: 'Sitewide MediaWiki:Sitenotice announcement activated for wiki readers and contributors.',
      meta: `Activated by: ${admin} · Window: ${windowVal}`,
    });
  }

  if (key === 'diff' || key === 'diferenca' || key === 'comparacao') {
    const rawPage = pickParam(call, ['page', 'pagina', 'artigo', 'slug', '1'], options?.currentSlug || 'start');
    const rawNew = pickParam(call, ['new', 'diff', 'nova', '2'], '');
    const rawOld = pickParam(call, ['old', 'oldid', 'anterior', '3'], 'prev');
    const rawLabel = pickParam(call, ['label', 'texto', 'text', 'rotulo', '4'], '');
    const parseVer = (val: string): number | null => {
      const cleaned = val.trim().replace(/^v/i, '');
      if (!/^\d+$/.test(cleaned)) return null;
      const n = Number(cleaned);
      return Number.isFinite(n) && n >= 1 ? Math.floor(n) : null;
    };

    const slug = toWikiSlug(rawPage) || options?.currentSlug || 'start';
    const newVer = parseVer(rawNew);
    const oldVer = parseVer(rawOld);
    const newNorm = rawNew.trim().toLowerCase();

    let href: string;
    let defaultLabel: string;
    if (newVer !== null && oldVer !== null) {
      const minV = Math.min(oldVer, newVer);
      const maxV = Math.max(oldVer, newVer);
      href = minV === maxV ? buildEditDiffHash(slug, maxV) : buildPageDiffHash(slug, minV, maxV);
      defaultLabel = minV === maxV ? `diff v${maxV}` : `v${minV} → v${maxV}`;
    } else if (newVer !== null) {
      href = buildEditDiffHash(slug, newVer);
      defaultLabel = `diff v${newVer}`;
    } else if (oldVer !== null && (newNorm === 'cur' || newNorm === 'prev')) {
      href = buildPageDiffHash(slug, oldVer, newNorm);
      defaultLabel = `diff v${oldVer} (${newNorm})`;
    } else {
      href = buildPageHistoryHash(slug);
      defaultLabel = `:${slug} history`;
    }

    const label = rawLabel || defaultLabel;
    return `[${label}](${href})`;
  }

  if (key === 'permalink' || key === 'oldid' || key === 'ligacao permanente') {
    const rawPage = pickParam(call, ['page', 'pagina', 'artigo', 'slug', '1'], options?.currentSlug || 'start');
    const rawVer = pickParam(call, ['version', 'versao', 'oldid', 'rev', '2'], '1');
    const rawLabel = pickParam(call, ['label', 'texto', 'text', 'rotulo', '3'], '');
    const slug = toWikiSlug(rawPage) || options?.currentSlug || 'start';
    const cleaned = rawVer.trim().replace(/^v/i, '');
    const ver = /^\d+$/.test(cleaned) ? Math.max(1, Math.floor(Number(cleaned))) : 1;
    const label = rawLabel || `v${ver}`;
    return `[${label}](${buildPageInspectHash(slug, ver)})`;
  }

  // 11. {{Info}} / {{Info/...}} / {{Infobox}} / {{Infobox ...}} / {{Ficha}} / {{Taxobox}} / {{Chembox}}
  if (
    key === 'info' ||
    key === 'infobox' ||
    key === 'ficha' ||
    key === 'taxobox' ||
    key === 'taxocaixa' ||
    key === 'chembox' ||
    key.startsWith('info/') ||
    key.startsWith('infobox ') ||
    key.startsWith('infobox/') ||
    key.startsWith('ficha/')
  ) {
    const subType = key.startsWith('info/')
      ? key.slice('info/'.length)
      : key.startsWith('infobox/')
      ? key.slice('infobox/'.length)
      : key.startsWith('infobox ')
      ? key.slice('infobox '.length)
      : key.startsWith('ficha/')
      ? key.slice('ficha/'.length)
      : key === 'taxobox' || key === 'taxocaixa'
      ? 'taxonomia'
      : key === 'chembox'
      ? 'quimica'
      : '';
    const resolveInfoboxTypeToken = (rawToken: string): InfoboxType | null => {
      const rawType = normalizeTemplateKey(rawToken);
      if (!rawType) return null;
      const validTypes = new Set<InfoboxType>([
        'general',
        'user',
        'character',
        'location',
        'item',
        'organization',
        'project',
      ]);
      if (validTypes.has(rawType as InfoboxType)) return rawType as InfoboxType;
      if (
        rawType === 'projeto' ||
        rawType === 'software' ||
        rawType === 'aplicativo' ||
        rawType === 'jogo' ||
        rawType === 'game' ||
        rawType === 'video game' ||
        rawType === 'site' ||
        rawType === 'website' ||
        rawType === 'sistema' ||
        rawType === 'so' ||
        rawType === 'os' ||
        rawType === 'linguagem' ||
        rawType === 'programming language' ||
        rawType === 'podcast' ||
        rawType === 'formato arquivo' ||
        rawType === 'file format'
      ) {
        return 'project';
      }
      if (
        rawType === 'organizacao' ||
        rawType === 'ong' ||
        rawType === 'organization' ||
        rawType === 'empresa' ||
        rawType === 'company' ||
        rawType === 'instituicao' ||
        rawType === 'fundacao' ||
        rawType === 'universidade' ||
        rawType === 'escola' ||
        rawType === 'university' ||
        rawType === 'colegio' ||
        rawType === 'ensino' ||
        rawType === 'school' ||
        rawType === 'hospital' ||
        rawType === 'clube' ||
        rawType === 'futebol' ||
        rawType === 'football club' ||
        rawType === 'jornal' ||
        rawType === 'revista' ||
        rawType === 'newspaper' ||
        rawType === 'journal' ||
        rawType === 'revista impressa' ||
        rawType === 'magazine' ||
        rawType === 'marca' ||
        rawType === 'brand' ||
        rawType === 'companhia aerea' ||
        rawType === 'airline' ||
        rawType === 'radio' ||
        rawType === 'radio station' ||
        rawType === 'canal tv' ||
        rawType === 'television channel' ||
        rawType === 'religiao' ||
        rawType === 'religion' ||
        rawType === 'eleicao' ||
        rawType === 'election' ||
        rawType === 'caso judicial' ||
        rawType === 'court case' ||
        rawType === 'tratado' ||
        rawType === 'acordo' ||
        rawType === 'treaty' ||
        rawType === 'legislacao' ||
        rawType === 'estatuto' ||
        rawType === 'legislation'
      ) {
        return 'organization';
      }
      if (
        rawType === 'personagem' ||
        rawType === 'biografia' ||
        rawType === 'pessoa' ||
        rawType === 'person' ||
        rawType === 'artista' ||
        rawType === 'musico' ||
        rawType === 'musical artist' ||
        rawType === 'artist' ||
        rawType === 'autor' ||
        rawType === 'escritor' ||
        rawType === 'writer' ||
        rawType === 'filosofo' ||
        rawType === 'philosopher' ||
        rawType === 'mitologia' ||
        rawType === 'divindade' ||
        rawType === 'deity' ||
        rawType === 'atleta' ||
        rawType === 'futebolista' ||
        rawType === 'sportsperson' ||
        rawType === 'football biography' ||
        rawType === 'politico' ||
        rawType === 'officeholder' ||
        rawType === 'cientista' ||
        rawType === 'scientist' ||
        rawType === 'monarca' ||
        rawType === 'nobreza' ||
        rawType === 'royalty' ||
        rawType === 'militar' ||
        rawType === 'military person' ||
        rawType === 'santo' ||
        rawType === 'clerigo' ||
        rawType === 'saint' ||
        rawType === 'religious biography'
      ) {
        return 'character';
      }
      if (
        rawType === 'lugar' ||
        rawType === 'local' ||
        rawType === 'pais' ||
        rawType === 'country' ||
        rawType === 'cidade' ||
        rawType === 'settlement' ||
        rawType === 'city' ||
        rawType === 'municipio' ||
        rawType === 'estado' ||
        rawType === 'uf' ||
        rawType === 'provincia' ||
        rawType === 'state' ||
        rawType === 'rio' ||
        rawType === 'lago' ||
        rawType === 'river' ||
        rawType === 'montanha' ||
        rawType === 'vulcao' ||
        rawType === 'mountain' ||
        rawType === 'rodovia' ||
        rawType === 'estrada' ||
        rawType === 'road' ||
        rawType === 'museu' ||
        rawType === 'biblioteca' ||
        rawType === 'museum' ||
        rawType === 'parque' ||
        rawType === 'reserva' ||
        rawType === 'protected area' ||
        rawType === 'evento' ||
        rawType === 'acontecimento' ||
        rawType === 'event' ||
        rawType === 'campeonato' ||
        rawType === 'torneio' ||
        rawType === 'liga' ||
        rawType === 'football league' ||
        rawType === 'edificio' ||
        rawType === 'construcao' ||
        rawType === 'building' ||
        rawType === 'aeroporto' ||
        rawType === 'estacao' ||
        rawType === 'airport' ||
        rawType === 'station' ||
        rawType === 'conflito' ||
        rawType === 'batalha' ||
        rawType === 'military conflict' ||
        rawType === 'ponte' ||
        rawType === 'ilha' ||
        rawType === 'bridge' ||
        rawType === 'island' ||
        rawType === 'estadio' ||
        rawType === 'arena' ||
        rawType === 'stadium' ||
        rawType === 'venue' ||
        rawType === 'ferrovia' ||
        rawType === 'metro' ||
        rawType === 'rail line' ||
        rawType === 'sismo' ||
        rawType === 'terremoto' ||
        rawType === 'earthquake' ||
        rawType === 'furacao' ||
        rawType === 'ciclone' ||
        rawType === 'tropical cyclone' ||
        rawType === 'hurricane' ||
        rawType === 'telescopio' ||
        rawType === 'observatorio' ||
        rawType === 'telescope' ||
        rawType === 'observatory' ||
        rawType === 'festival' ||
        rawType === 'constelacao' ||
        rawType === 'constellation' ||
        rawType === 'sitio arqueologico' ||
        rawType === 'ancient site' ||
        rawType === 'barragem' ||
        rawType === 'usina' ||
        rawType === 'dam'
      ) {
        return 'location';
      }
      if (
        rawType === 'livro' ||
        rawType === 'obra' ||
        rawType === 'book' ||
        rawType === 'hq' ||
        rawType === 'manga' ||
        rawType === 'comics' ||
        rawType === 'comic' ||
        rawType === 'filme' ||
        rawType === 'serie' ||
        rawType === 'tv' ||
        rawType === 'anime' ||
        rawType === 'film' ||
        rawType === 'television' ||
        rawType === 'musica' ||
        rawType === 'album' ||
        rawType === 'cancao' ||
        rawType === 'single' ||
        rawType === 'song' ||
        rawType === 'objeto' ||
        rawType === 'veiculo' ||
        rawType === 'automovel' ||
        rawType === 'aviao' ||
        rawType === 'automobile' ||
        rawType === 'arma' ||
        rawType === 'equipamento' ||
        rawType === 'weapon' ||
        rawType === 'hardware' ||
        rawType === 'processador' ||
        rawType === 'console' ||
        rawType === 'cpu' ||
        rawType === 'moeda' ||
        rawType === 'currency' ||
        rawType === 'alimento' ||
        rawType === 'prato' ||
        rawType === 'bebida' ||
        rawType === 'food' ||
        rawType === 'taxonomia' ||
        rawType === 'especie' ||
        rawType === 'quimica' ||
        rawType === 'element' ||
        rawType === 'elemento' ||
        rawType === 'astro' ||
        rawType === 'planeta' ||
        rawType === 'planet' ||
        rawType === 'doenca' ||
        rawType === 'medical condition' ||
        rawType === 'premio' ||
        rawType === 'award' ||
        rawType === 'idioma' ||
        rawType === 'language' ||
        rawType === 'obra de arte' ||
        rawType === 'pintura' ||
        rawType === 'artwork' ||
        rawType === 'missao espacial' ||
        rawType === 'espaconave' ||
        rawType === 'spacecraft' ||
        rawType === 'aeronave' ||
        rawType === 'aircraft' ||
        rawType === 'navio' ||
        rawType === 'embarcacao' ||
        rawType === 'ship' ||
        rawType === 'farmaco' ||
        rawType === 'medicamento' ||
        rawType === 'drug' ||
        rawType === 'mineral' ||
        rawType === 'peca teatral' ||
        rawType === 'play' ||
        rawType === 'musical' ||
        rawType === 'gene' ||
        rawType === 'proteina' ||
        rawType === 'protein' ||
        rawType === 'galaxia' ||
        rawType === 'estrela' ||
        rawType === 'galaxy' ||
        rawType === 'star' ||
        rawType === 'foguete' ||
        rawType === 'rocket'
      ) {
        return 'item';
      }
      if (rawType === 'usuario' || rawType === 'colaborador') {
        return 'user';
      }
      return null;
    };

    const explicitTypeParam = pickParam(call, ['tipo', 'type'], '');
    const resolvedFromSubType = subType ? resolveInfoboxTypeToken(subType) : null;
    const resolvedFromParam = explicitTypeParam ? resolveInfoboxTypeToken(explicitTypeParam) : null;
    const infoboxType: InfoboxType = resolvedFromSubType ?? resolvedFromParam ?? 'general';
    const consumedTypeParamAsMeta = Boolean(!subType && resolvedFromParam);

    const title = pickParam(
      call,
      ['título', 'titulo', 'title', 'nome', 'name'],
      options?.currentTitle || 'Untitled'
    );
    const subtitle = pickParam(call, ['subtítulo', 'subtitulo', 'subtitle']) || undefined;
    const image = pickParam(call, ['imagem', 'image', 'foto']) || undefined;
    const imageCaption = pickParam(call, ['legenda', 'caption', 'imageCaption']) || undefined;
    const rawAlign = normalizeTemplateKey(pickParam(call, ['layout', 'align', 'alinhamento'], 'right'));
    const layout = rawAlign === 'left' || rawAlign === 'full' ? rawAlign : 'right';

    const reserved = new Set([
      ...(consumedTypeParamAsMeta ? ['tipo', 'type'] : []),
      'título',
      'titulo',
      'title',
      'nome',
      'name',
      'subtítulo',
      'subtitulo',
      'subtitle',
      'imagem',
      'image',
      'foto',
      'legenda',
      'caption',
      'imagecaption',
      'layout',
      'align',
      'alinhamento',
    ]);

    const fields: InfoboxField[] = [];
    for (const entry of call.orderedEntries) {
      if (!entry.isNamed) continue;
      if (reserved.has(normalizeTemplateKey(entry.key))) continue;
      if (entry.value) {
        fields.push({ key: entry.key, value: entry.value });
      }
    }

    return serializeInfoboxBlock({
      type: infoboxType,
      title,
      subtitle,
      image,
      imageCaption,
      layout,
      fields,
    });
  }

  return null;
}

/**
 * Finds the matching `}}}` closing index starting at a `{{{` opening index,
 * handling nested `{{...}}` and `{{{...}}}` expressions cleanly.
 */
function findMatchingTripleBraceEnd(text: string, openIdx: number): number {
  let depth = 0;
  let i = openIdx;
  while (i < text.length) {
    if (text[i] === '{' && text[i + 1] === '{' && text[i + 2] === '{') {
      depth += 3;
      i += 3;
      continue;
    }
    if (text[i] === '{' && text[i + 1] === '{') {
      depth += 2;
      i += 2;
      continue;
    }
    if (text[i] === '}' && text[i + 1] === '}' && text[i + 2] === '}' && depth >= 3) {
      depth -= 3;
      i += 3;
      if (depth === 0) return i;
      continue;
    }
    if (text[i] === '}' && text[i + 1] === '}' && depth >= 2) {
      depth -= 2;
      i += 2;
      if (depth === 0) return i;
      continue;
    }
    i += 1;
  }
  return -1;
}

function findTopLevelPipe(segment: string): number {
  let braceDepth = 0;
  let bracketDepth = 0;
  let parenDepth = 0;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    const next = segment[i + 1];
    if (ch === '{' && next === '{') {
      braceDepth += 1;
      i += 1;
      continue;
    }
    if (ch === '}' && next === '}' && braceDepth > 0) {
      braceDepth -= 1;
      i += 1;
      continue;
    }
    if (ch === '[' && next === '[') {
      bracketDepth += 1;
      i += 1;
      continue;
    }
    if (ch === ']' && next === ']' && bracketDepth > 0) {
      bracketDepth -= 1;
      i += 1;
      continue;
    }
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === '|' && braceDepth === 0 && bracketDepth === 0 && parenDepth === 0) {
      return i;
    }
  }
  return -1;
}

function substituteTemplatePlaceholders(
  source: string,
  call: ParsedTemplateCall,
  dynamicParams?: Record<string, string>,
  pass = 0
): string {
  if (pass > 4 || !source.includes('{{{')) return source;

  let out = '';
  let cursor = 0;

  while (cursor < source.length) {
    const openIdx = source.indexOf('{{{', cursor);
    if (openIdx === -1) {
      out += source.slice(cursor);
      break;
    }

    const closeIdx = findMatchingTripleBraceEnd(source, openIdx);
    if (closeIdx === -1) {
      out += source.slice(cursor);
      break;
    }

    out += source.slice(cursor, openIdx);
    const inner = source.slice(openIdx + 3, closeIdx - 3);
    const pipeIdx = findTopLevelPipe(inner);
    const rawKey = (pipeIdx === -1 ? inner : inner.slice(0, pipeIdx)).trim();
    const defaultExpr = pipeIdx === -1 ? '' : inner.slice(pipeIdx + 1);
    const norm = normalizeTemplateKey(rawKey);

    let resolved: string | undefined;
    if (rawKey in call.params && call.params[rawKey] !== '') {
      resolved = call.params[rawKey];
    } else if (norm in call.params && call.params[norm] !== '') {
      resolved = call.params[norm];
    } else if (dynamicParams) {
      if (rawKey in dynamicParams && dynamicParams[rawKey] !== '') {
        resolved = dynamicParams[rawKey];
      } else if (norm in dynamicParams && dynamicParams[norm] !== '') {
        resolved = dynamicParams[norm];
      }
    }

    if (resolved !== undefined) {
      out += resolved;
    } else if (defaultExpr) {
      out += substituteTemplatePlaceholders(defaultExpr, call, dynamicParams, pass + 1);
    }

    cursor = closeIdx;
  }

  return out;
}

/**
 * Prepares custom community template page markdown for transclusion:
 * - removes <noinclude>...</noinclude> documentation blocks
 * - unwraps <includeonly>...</includeonly> tags
 * - substitutes MediaWiki parameters {{{param|default}}} and {{{1|default}}}
 */
function instantiateCustomTemplateBody(
  templateContent: string,
  call: ParsedTemplateCall,
  dynamicParams?: Record<string, string>
): string {
  const withoutNoinclude = templateContent
    .replace(/<noinclude>[\s\S]*?<\/noinclude>/gi, '')
    .replace(/<\/?includeonly>/gi, '')
    .trim();

  return substituteTemplatePlaceholders(withoutNoinclude, call, dynamicParams);
}

/**
 * Extracts custom wiki templates stored in Firestore / pages list
 * (pages whose slug starts with `predefinicao-` or `template-`, or whose category/tags declare a template).
 */
export function listCustomWikiTemplates(pages: WikiPage[] = []): WikiPage[] {
  return pages
    .filter(
      (p) =>
        p.slug.startsWith('predefinicao-') ||
        p.slug.startsWith('template-') ||
        p.tags.some((t) => {
          const norm = normalizeTemplateKey(t);
          return norm === 'predefinicao' || norm === 'template';
        })
    )
    .sort((a, b) => a.title.localeCompare(b.title, 'en-US'));
}

function findCustomTemplatePage(
  rawName: string,
  cleanName: string,
  pagesBySlug: Map<string, WikiPage>
): WikiPage | null {
  const cleanSlug = toWikiSlug(cleanName);
  const rawSlug = toWikiSlug(rawName);
  const candidates = [
    `predefinicao-${cleanSlug}`,
    `template-${cleanSlug}`,
    cleanSlug,
    rawSlug,
  ].filter(Boolean);

  for (const candidate of candidates) {
    const page = pagesBySlug.get(candidate);
    if (
      page &&
      (page.slug.startsWith('predefinicao-') ||
        page.slug.startsWith('template-') ||
        page.tags.some((t) => {
          const n = normalizeTemplateKey(t);
          return n === 'predefinicao' || n === 'template';
        }))
    ) {
      return page;
    }
  }
  return null;
}

const MAX_TEMPLATE_DEPTH = 4;

/**
 * Strips `<noinclude>` and `<includeonly>` XML wrappers cleanly when viewing a
 * template page directly so template docs stay readable without raw HTML tags.
 */
export function prepareTemplateSourceForDirectView(markdown: string, slug?: string): string {
  if (!slug || (!slug.startsWith('predefinicao-') && !slug.startsWith('template-'))) {
    return markdown;
  }
  return markdown
    .replace(/<\/?noinclude>/gi, '')
    .replace(/<includeonly>[\s\S]*?<\/includeonly>/gi, '');
}

const FENCE_AND_INFOBOX_SPLIT_REGEX =
  /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`|^:::infobox(?:[ \t]+[a-zA-Z0-9_-]+)?[ \t]*\r?\n[\s\S]*?^:::[ \t]*$|^:::predefinicao(?:[ \t]+[a-zA-Z0-9_-]+)?[ \t]*\r?\n[\s\S]*?^:::[ \t]*$)/gm;

/**
 * Expands MediaWiki-style templates (`{{Aviso|...}}`, `{{Esboço}}`, `{{Info|...}}`,
 * `{{Predefinição:MinhaPredef}}`, etc.) across Markdown text while leaving fenced code
 * blocks and existing block directives intact.
 */
export function resolveWikiTemplates(
  markdown: string,
  pages: WikiPage[] = [],
  options?: TemplateExpansionOptions
): string {
  if (!markdown) return markdown;

  const depth = options?.depth ?? 0;
  const currentSlug = options?.currentSlug;
  const directCleaned =
    depth === 0 ? prepareTemplateSourceForDirectView(markdown, currentSlug) : markdown;

  if (depth >= MAX_TEMPLATE_DEPTH || !directCleaned.includes('{{')) {
    return directCleaned;
  }

  const visitedSlugs = options?.visitedSlugs ?? new Set<string>(currentSlug ? [currentSlug] : []);
  const pagesBySlug = new Map<string, WikiPage>();
  for (const p of pages) {
    pagesBySlug.set(p.slug, p);
  }

  const segments = directCleaned.split(FENCE_AND_INFOBOX_SPLIT_REGEX);

  return segments
    .map((segment, segIdx) => {
      if (!segment || segIdx % 2 === 1) {
        return segment;
      }

      let out = '';
      let cursor = 0;

      while (cursor < segment.length) {
        const openIdx = segment.indexOf('{{', cursor);
        if (openIdx === -1) {
          out += segment.slice(cursor);
          break;
        }

        // Skip parameter placeholders {{{...}}} when evaluating outer text
        if (segment[openIdx + 2] === '{') {
          const closeTriple = findMatchingTripleBraceEnd(segment, openIdx);
          if (closeTriple !== -1) {
            out += segment.slice(cursor, closeTriple);
            cursor = closeTriple;
            continue;
          }
        }

        const closeIdx = findMatchingDoubleBraceEnd(segment, openIdx);
        if (closeIdx === -1) {
          out += segment.slice(cursor);
          break;
        }

        out += segment.slice(cursor, openIdx);
        const fullMatch = segment.slice(openIdx, closeIdx);
        const inner = segment.slice(openIdx + 2, closeIdx - 2);
        const call = parseTemplateCallBody(inner);

        if (!call) {
          out += fullMatch;
          cursor = closeIdx;
          continue;
        }

        // Check whether this template call sits alone on its own line
        const lineStart = segment.lastIndexOf('\n', openIdx - 1) + 1;
        const lineEndRaw = segment.indexOf('\n', closeIdx);
        const lineEnd = lineEndRaw === -1 ? segment.length : lineEndRaw;
        const beforeOnLine = segment.slice(lineStart, openIdx).trim();
        const afterOnLine = segment.slice(closeIdx, lineEnd).trim();
        const isStandaloneLine = beforeOnLine === '' && afterOnLine === '';

        const { explicitNamespace, cleanName } = stripTemplateNamespace(call.rawName);

        // Resolve any nested {{...}} inside parameter values before instantiating
        if (inner.includes('{{')) {
          const resolveArg = (val: string) =>
            val.includes('{{')
              ? resolveWikiTemplates(val, pages, {
                  ...options,
                  depth: depth + 1,
                  visitedSlugs,
                })
              : val;

          for (const key of Object.keys(call.params)) {
            call.params[key] = resolveArg(call.params[key]);
          }
          for (let pi = 0; pi < call.positional.length; pi++) {
            call.positional[pi] = resolveArg(call.positional[pi]);
          }
          for (const entry of call.orderedEntries) {
            entry.value = resolveArg(entry.value);
          }
        }

        // Priority 1: Community-created template page in Firestore (e.g., predefinicao-*)
        const customPage = findCustomTemplatePage(call.rawName, cleanName, pagesBySlug);
        if (customPage && !visitedSlugs.has(customPage.slug)) {
          const nextVisited = new Set(visitedSlugs);
          nextVisited.add(customPage.slug);
          const rawExpanded = instantiateCustomTemplateBody(
            customPage.content,
            call,
            options?.dynamicParams
          );
          out += resolveWikiTemplates(rawExpanded, pages, {
            currentSlug: customPage.slug,
            currentTitle: options?.currentTitle ?? customPage.title,
            dynamicParams: options?.dynamicParams,
            depth: depth + 1,
            visitedSlugs: nextVisited,
          });
          cursor = closeIdx;
          continue;
        }

        // Priority 2: Built-in MediaWiki-compatible Predefinição
        const builtinExpanded = resolveBuiltinTemplate(
          cleanName,
          call,
          isStandaloneLine,
          options
        );
        if (builtinExpanded !== null) {
          out += builtinExpanded;
          cursor = closeIdx;
          continue;
        }

        // Priority 3: Explicit {{Predefinição:Foo}} / {{Template:Foo}} pointing to a missing template page
        if (explicitNamespace) {
          const prefix = explicitNamespace === 'template' ? 'template-' : 'predefinicao-';
          const targetSlug = toWikiSlug(`${prefix}${cleanName}`) || 'template-new';
          const displayLabel = `Template:${cleanName}`;
          out += `[[${targetSlug}|${displayLabel}]]`;
          cursor = closeIdx;
          continue;
        }

        // Otherwise leave unrecognized double-braces intact
        out += fullMatch;
        cursor = closeIdx;
      }

      return out;
    })
    .join('');
}

export interface SpeedyDeletionTemplateMatch {
  reason: string;
  rule: string;
  proponent: string;
}

/**
 * Scans article markdown (ignoring fenced code blocks, `<noinclude>` blocks, and
 * existing serialized `:::infobox` / `:::predefinicao` blocks) for a
 * `{{Eliminação rápida|...}}` (or alias `{{ER}}`, `{{Speedy delete}}`, `{{DB}}`) call.
 */
export function extractSpeedyDeletionTemplate(markdown: string): SpeedyDeletionTemplateMatch | null {
  if (!markdown || !markdown.includes('{{')) return null;

  const cleaned = markdown.replace(/<noinclude>[\s\S]*?<\/noinclude>/gi, '');
  const segments = cleaned.split(FENCE_AND_INFOBOX_SPLIT_REGEX);

  for (let segIdx = 0; segIdx < segments.length; segIdx++) {
    const segment = segments[segIdx];
    if (!segment || segIdx % 2 === 1) continue;

    let cursor = 0;
    while (cursor < segment.length) {
      const openIdx = segment.indexOf('{{', cursor);
      if (openIdx === -1) break;

      if (segment[openIdx + 2] === '{') {
        const closeTriple = findMatchingTripleBraceEnd(segment, openIdx);
        if (closeTriple !== -1) {
          cursor = closeTriple;
          continue;
        }
      }

      const closeIdx = findMatchingDoubleBraceEnd(segment, openIdx);
      if (closeIdx === -1) break;

      const inner = segment.slice(openIdx + 2, closeIdx - 2);
      const call = parseTemplateCallBody(inner);
      if (call) {
        const { cleanName } = stripTemplateNamespace(call.rawName);
        const key = normalizeTemplateKey(cleanName);
        if (isSpeedyDeletionKey(key)) {
          return {
            reason: pickParam(call, ['motivo', 'reason', 'justificativa', 'texto', 'text', '1']),
            rule: pickParam(call, ['regra', 'rule', 'criterio', 'critério', '2']),
            proponent: pickParam(call, ['proponente', 'editor', 'usuario', 'usuário', 'by']),
          };
        }
      }

      cursor = closeIdx;
    }
  }

  return null;
}

function findMatchingDoubleBraceEnd(text: string, openIdx: number): number {
  const stack: number[] = [];
  let i = openIdx;
  while (i < text.length) {
    if (text[i] === '{' && text[i + 1] === '{' && text[i + 2] === '{') {
      stack.push(3);
      i += 3;
      continue;
    }
    if (text[i] === '{' && text[i + 1] === '{') {
      stack.push(2);
      i += 2;
      continue;
    }
    const top = stack[stack.length - 1];
    if (top === 3 && text[i] === '}' && text[i + 1] === '}' && text[i + 2] === '}') {
      stack.pop();
      i += 3;
      if (stack.length === 0) return i;
      continue;
    }
    if (top === 2 && text[i] === '}' && text[i + 1] === '}') {
      stack.pop();
      i += 2;
      if (stack.length === 0) return i;
      continue;
    }
    i += 1;
  }
  return -1;
}

export interface StarterTemplateSeed {
  slug: string;
  title: string;
  category: string;
  tags: string[];
  summary: string;
  content: string;
}

export const STARTER_TEMPLATE_SLUG = 'predefinicao-boas-vindas';
export const STARTER_TEMPLATE_TITLE = 'Template:Welcome';
export const STARTER_TEMPLATE_CATEGORY = 'reference';
export const STARTER_TEMPLATE_TAGS = ['predefinicao', 'template', 'mediawiki', 'onboarding'];
export const STARTER_TEMPLATE_SUMMARY =
  'Reusable MediaWiki-style community welcome template with usage rules link and parameter substitution';
export const STARTER_TEMPLATE_CONTENT = `<noinclude>
This page defines the **Welcome Template** (\`{{Template:Welcome|contributor=...|topic=...}}\` or legacy \`{{Boas-vindas|colaborador=...|tema=...}}\`) with a direct link to the [WikiMaker Usage Rules & Terms](#/terms). Content inside \`<noinclude>\` appears only here as documentation, while the block outside \`<noinclude>\` is transcluded into articles and talk pages.

## Usage

\`\`\`markdown
{{Template:Welcome|contributor=WazzimaGiygg|topic=WazzimaGiygg Maker}}
\`\`\`

## Live Preview

</noinclude>{{Notice|type=success|title=Welcome, {{{contributor|{{{colaborador|Collaborator}}}}}}!|text=Thank you for contributing to {{{topic|{{{tema|WazzimaGiygg Maker}}}}}}. Before getting started, please review the [WikiMaker Usage Rules & Terms](#/terms), read the [[markdown-guide|Markdown & Templates Guide]], or explore [[ecossistema-wazzimagiygg|WazzimaGiygg Ecosystem Products]].|date={{{date|{{{data|}}}}}}}}`;

export const ENGLISH_COMMUNITY_TEMPLATES: StarterTemplateSeed[] = [
  {
    slug: 'template-welcome',
    title: 'Template:Welcome',
    category: 'reference',
    tags: ['template', 'predefinicao', 'mediawiki', 'onboarding'],
    summary:
      'Reusable English MediaWiki welcome notice template with WikiMaker usage rules link and contributor parameters',
    content: `<noinclude>
Reusable English **MediaWiki-style template** (\`{{Template:Welcome|contributor=...|topic=...}}\`) linking to the [WikiMaker Usage Rules & Terms](#/terms). Content inside \`<noinclude>\` is displayed only as documentation on this template page.

## Usage

\`\`\`markdown
{{Template:Welcome|contributor=Jane Doe|topic=Open Documentation}}
\`\`\`

## Live preview

</noinclude>{{Notice|type=success|title=Welcome, {{{contributor|Collaborator}}}!|text=Thank you for contributing to {{{topic|WazzimaGiygg Maker}}}. Please review the [WikiMaker Usage Rules & Terms](#/terms), check the [[markdown-guide|Markdown & Templates Guide]], or explore [[ecossistema-wazzimagiygg|WazzimaGiygg Ecosystem Products]].}}`,
  },
  {
    slug: 'template-editorial-review',
    title: 'Template:Editorial Review',
    category: 'reference',
    tags: ['template', 'predefinicao', 'editorial', 'verification'],
    summary: 'Reusable English peer-review and source verification banner template',
    content: `<noinclude>
Reusable **English editorial verification template** (\`{{Template:Editorial Review|status=...|reviewer=...|date=...|notes=...}}\`) for dossiers, technical references, and audited articles.

## Usage

\`\`\`markdown
{{Template:Editorial Review|status=verified|reviewer=Editorial Board|date=November 2026|notes=Primary sources and citations checked.}}
\`\`\`

## Live preview

</noinclude>{{Verify|status={{{status|verified}}}|reviewer={{{reviewer|Editorial Board}}}|date={{{date|November 2026}}}|note={{{notes|Primary sources, internal links, and bibliographic references have been verified.}}}}}`,
  },
  {
    slug: 'template-release-notes',
    title: 'Template:Release Notes',
    category: 'reference',
    tags: ['template', 'predefinicao', 'release', 'changelog'],
    summary: 'Reusable English project release summary infobox template',
    content: `<noinclude>
Reusable **English release summary template** (\`{{Template:Release Notes|project=...|version=...|date=...|status=...|highlights=...}}\`) rendering a standardized project release card.

## Usage

\`\`\`markdown
{{Template:Release Notes|project=WazzimaGiygg Core|version=v2.4.0|date=November 2026|status=Stable|highlights=MediaWiki template engine with dynamic parameters.}}
\`\`\`

## Live preview

</noinclude>{{Infobox|type=project|title={{{project|Project Release}}}|subtitle={{{version|v1.0.0}}} · {{{date|November 2026}}}|Status={{{status|Stable}}}|Highlights={{{highlights|See the changelog section for detailed release notes.}}}}}`,
  },
];
