import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  type ResolvedWikiExtension,
  VALIDATION_LIMITS,
  type WikiColorSchemePolicy,
  type WikiExtensionCategory,
  type WikiExtensionId,
  type WikiExtensionRecord,
  type WikiExtensionSettings,
} from '../types/wiki';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_WIKI_THEME_ID,
  getWikiThemeById,
  isRegisteredWikiThemeId,
  WIKI_THEMES,
  type WikiThemeDefinition,
} from './wikiThemes';
import {
  DEFAULT_CANONICAL_ORIGIN,
  DEFAULT_SEARCH_ROBOTS_CONFIG,
  normalizeCanonicalOrigin,
  normalizeVerificationToken,
  type ResolvedSearchRobotsConfig,
  resolveSearchRobotsFromExtension,
} from './seoSearchEngineConfig';
import {
  DEFAULT_WEATHER_CONFIG,
  type ResolvedWeatherExtensionConfig,
  resolveWeatherFromExtension,
} from './weatherService';

export const DEFAULT_SITE_TITLE = 'WazzimaGiygg Maker';
export const DEFAULT_EXTERNAL_LINK_PREFIX = 'https://wazzimagiygg.com/rv/?uid=';

export const EXTENSION_CATEGORY_LABELS: Record<WikiExtensionCategory, string> = {
  appearance: 'Appearance & Themes',
  reading: 'Reading',
  navigation: 'Navigation',
  authoring: 'Markdown Authoring',
  collaboration: 'Collaboration',
};

export interface ExtensionSettingSelectOption {
  value: string;
  label: string;
  hint?: string;
  editionLabel?: string;
  typographyLabel?: string;
  lightSwatches?: [string, string, string];
  darkSwatches?: [string, string, string];
}

export interface ExtensionSettingFieldDescriptor {
  key: keyof WikiExtensionSettings;
  label: string;
  hint: string;
  type: 'boolean' | 'number' | 'text' | 'select';
  min?: number;
  max?: number;
  maxLength?: number;
  options?: ExtensionSettingSelectOption[];
}

export const EXTENSION_SETTING_DESCRIPTORS: Record<
  WikiExtensionId,
  ExtensionSettingFieldDescriptor[]
> = {
  'site-title': [
    {
      key: 'siteTitle',
      label: 'Wiki-site Title',
      hint: 'Replaces "WazzimaGiygg Maker" in the top bar, browser tab titles, and footer.',
      type: 'text',
      maxLength: VALIDATION_LIMITS.EXTENSION_SITE_TITLE_MAX_LENGTH,
    },
  ],
  'site-theme': [
    {
      key: 'themeId',
      label: 'Wiki-site Visual Theme',
      hint: 'Sets the color palette, surfaces, and typography applied across the site and exported PDFs. New themes added in updates appear here automatically.',
      type: 'select',
      options: WIKI_THEMES.map((theme) => ({
        value: theme.id,
        label: theme.name,
        hint: theme.tagline,
        editionLabel: theme.editionLabel,
        typographyLabel: theme.typographyLabel,
        lightSwatches: theme.lightSwatches,
        darkSwatches: theme.darkSwatches,
      })),
    },
    {
      key: 'colorScheme',
      label: 'Light / Dark Mode Policy',
      hint: 'Lets each reader toggle freely or enforces a site-wide color scheme set by bureaucracy.',
      type: 'select',
      options: [
        {
          value: 'user',
          label: 'Reader choice (default)',
          hint: 'Visitors can freely switch between Light mode and Dark mode in the sidebar.',
        },
        {
          value: 'light',
          label: 'Force Light mode',
          hint: 'Keeps the entire Wiki-site in light mode within the selected theme.',
        },
        {
          value: 'dark',
          label: 'Force Dark mode',
          hint: 'Keeps the entire Wiki-site in dark mode within the selected theme.',
        },
      ],
    },
  ],
  toc: [
    {
      key: 'defaultExpanded',
      label: 'Start Table of Contents expanded',
      hint: 'Controls whether the TOC box starts expanded when loading an article.',
      type: 'boolean',
    },
    {
      key: 'minHeadings',
      label: 'Minimum sections (H2–H3)',
      hint: 'Minimum number of H2 and H3 headings required before showing the Table of Contents.',
      type: 'number',
      min: VALIDATION_LIMITS.EXTENSION_MIN_HEADINGS_MIN,
      max: VALIDATION_LIMITS.EXTENSION_MIN_HEADINGS_MAX,
    },
  ],
  references: [
    {
      key: 'footerTitle',
      label: 'References section heading',
      hint: 'Heading displayed in the automatic bibliographic references footer.',
      type: 'text',
      maxLength: VALIDATION_LIMITS.EXTENSION_FOOTER_TITLE_MAX_LENGTH,
    },
    {
      key: 'showOutlineLink',
      label: 'Sidebar outline shortcut',
      hint: 'Adds the References entry to the "On this page" outline.',
      type: 'boolean',
    },
    {
      key: 'allowEditorToolbar',
      label: '<ref> button in editor',
      hint: 'Shows the bibliographic citation shortcut in the Markdown editor toolbar.',
      type: 'boolean',
    },
  ],
  infoboxes: [
    {
      key: 'allowEditorToolbar',
      label: 'Infobox builder in editor',
      hint: 'Shows the :::infobox builder button and modal in the editor.',
      type: 'boolean',
    },
    {
      key: 'allowAutoProfileCard',
      label: 'Automatic profile card',
      hint: 'Generates an automatic sidebar Infobox on personal pages without a manual Infobox.',
      type: 'boolean',
    },
  ],
  'reading-progress': [],
  'print-view': [
    {
      key: 'showInHeader',
      label: 'Print button in header',
      hint: 'Shows the clean print-view toggle in article headers.',
      type: 'boolean',
    },
    {
      key: 'autoExitOnNavigate',
      label: 'Exit print mode on navigate',
      hint: 'Automatically disables print view when opening another page.',
      type: 'boolean',
    },
  ],
  'random-article': [
    {
      key: 'showInNavbar',
      label: 'Show in top bar',
      hint: 'Displays the "Random article" button in the main navigation header.',
      type: 'boolean',
    },
    {
      key: 'showInSidebar',
      label: 'Show in sidebar',
      hint: 'Displays the "Random article" button below the search box in the sidebar.',
      type: 'boolean',
    },
    {
      key: 'excludeDiscussions',
      label: 'Exclude discussion pages',
      hint: 'Skips -discussion talk pages when picking a random article.',
      type: 'boolean',
    },
  ],
  'copy-link': [
    {
      key: 'showInHeader',
      label: 'Copy Link button in header',
      hint: 'Displays the quick direct-URL copy button at the top of each article.',
      type: 'boolean',
    },
    {
      key: 'showToastFeedback',
      label: 'Toast confirmation',
      hint: 'Shows a toast notification confirming the link was copied.',
      type: 'boolean',
    },
  ],
  'realtime-toasts': [
    {
      key: 'notifyWhileEditing',
      label: 'Alert while actively editing',
      hint: 'Displays a warning toast when another collaborator saves while you are editing.',
      type: 'boolean',
    },
  ],
  'page-discussion': [
    {
      key: 'allowAnonymousRead',
      label: 'Public discussion reading',
      hint: 'Allows unauthenticated visitors to view the Discussion tab.',
      type: 'boolean',
    },
  ],
  'external-link-prefix': [
    {
      key: 'externalLinkPrefix',
      label: 'Parameter / prefix before external links',
      hint: 'Prepended immediately before external links (http:// or https://). Default: https://wazzimagiygg.com/rv/?uid=',
      type: 'text',
      maxLength: VALIDATION_LIMITS.EXTENSION_EXTERNAL_LINK_PREFIX_MAX_LENGTH,
    },
    {
      key: 'encodeTargetUrl',
      label: 'Encode target URL (encodeURIComponent)',
      hint: 'When enabled, URL-encodes the target address before appending it to the prefix; disabled by default for direct prepending.',
      type: 'boolean',
    },
  ],
  'article-ratings': [],
  'page-history': [],
  'page-source': [],
  'pdf-export': [],
  'zip-archive': [],
  'wiki-templates': [],
  'editor-toolbar': [],
  'ecosystem-portal': [],
  'quick-create': [],
  'sidebar-filter': [],
  'user-profiles': [],
  'pwa-install': [],
  'keyboard-shortcuts': [],
  'back-to-top': [],
  'footer-badges': [],
  'page-outline': [],
  'page-metadata': [],
  'page-index-views': [],
  'privacy-banner': [],
  'page-header-banner': [],
  watchlist: [],
  'anti-chatbot-shield': [],
  'image-upload': [
    {
      key: 'blazePlanConfirmed',
      label: 'Confirm Firebase Blaze paid plan & Storage active',
      hint: 'Required by Firebase to upload and serve image files via Cloud Storage. Leave unchecked if your Firebase project is still on the free Spark plan.',
      type: 'boolean',
    },
    {
      key: 'maxUploadSizeMb',
      label: 'Maximum upload file size (MB)',
      hint: 'Upper file size limit per uploaded image (1 to 25 MB).',
      type: 'number',
      min: VALIDATION_LIMITS.EXTENSION_MAX_UPLOAD_MB_MIN,
      max: VALIDATION_LIMITS.EXTENSION_MAX_UPLOAD_MB_MAX,
    },
    {
      key: 'storageFolder',
      label: 'Firebase Storage folder prefix',
      hint: 'Bucket folder prefix where Wiki images are stored (e.g., wiki-images).',
      type: 'text',
      maxLength: VALIDATION_LIMITS.EXTENSION_STORAGE_FOLDER_MAX_LENGTH,
    },
  ],
  'sidebar-navigation': [
    {
      key: 'showRecentPages',
      label: 'Show "Recent Pages"',
      hint: 'Displays the Recent Pages list in the sidebar (active search and tag filter results remain visible).',
      type: 'boolean',
    },
    {
      key: 'showRandomArticlesLink',
      label: 'Show "Random Articles" link',
      hint: 'Displays the Random Article shortcut in the sidebar, top navigation bar, and Special Pages Hub.',
      type: 'boolean',
    },
    {
      key: 'showCategoriesLink',
      label: 'Show "Categories" link',
      hint: 'Displays the Categories navigation link in the sidebar and top navigation bar.',
      type: 'boolean',
    },
    {
      key: 'showTagManagementLink',
      label: 'Show "Tag Management" link',
      hint: 'Displays the Tag Management navigation link in the sidebar.',
      type: 'boolean',
    },
    {
      key: 'showSpecialPagesHubLink',
      label: 'Show "Special Pages Hub" link',
      hint: 'Displays the Special Pages Hub navigation link in the sidebar.',
      type: 'boolean',
    },
    {
      key: 'showEcosystemLink',
      label: 'Show "WazzimaGiygg Ecosystem" link',
      hint: 'Displays the WazzimaGiygg Ecosystem link in the sidebar, top navigation bar, footer, and Special Pages Hub.',
      type: 'boolean',
    },
  ],
  'vandalism-alert': [
    {
      key: 'vandalismDeletionThreshold',
      label: 'Limite de remoção massiva (%)',
      hint: 'Percentual mínimo de exclusão de texto em artigos existentes (30% a 95%) para disparar alerta de possível vandalismo.',
      type: 'number',
      min: VALIDATION_LIMITS.EXTENSION_VANDALISM_THRESHOLD_MIN,
      max: VALIDATION_LIMITS.EXTENSION_VANDALISM_THRESHOLD_MAX,
    },
    {
      key: 'vandalismAutoInsertPreset',
      label: 'Inserir predefinição {{Possível vandalismo}} ao ignorar',
      hint: 'Quando o editor ignora o alerta e salva mesmo assim, adiciona automaticamente a predefinição editorial de possível vandalismo no topo do artigo.',
      type: 'boolean',
    },
    {
      key: 'vandalismAutoNotifyAdmins',
      label: 'Notificar Central dos Administradores ao ignorar',
      hint: 'Envia automaticamente um alerta prioritário para a Central dos Administradores sempre que o usuário ignora o aviso e publica a edição.',
      type: 'boolean',
    },
  ],
  'seo-search-robots': [
    {
      key: 'seoIndexingEnabled',
      label: 'Indexação geral em buscadores (index)',
      hint: 'Permite que mecanismos de busca legítimos localizem e indexem páginas públicas da Wiki.',
      type: 'boolean',
    },
    {
      key: 'seoFollowLinks',
      label: 'Seguir links internos e públicos (follow)',
      hint: 'Permite que robôs de busca descubram artigos relacionados através dos links das páginas.',
      type: 'boolean',
    },
    {
      key: 'seoSnippetPolicy',
      label: 'Tamanho máximo de resumo (max-snippet)',
      hint: 'Define o nível de detalhe do trecho exibido nos resultados de pesquisa.',
      type: 'select',
      options: [
        { value: 'full', label: 'Completo / Alta definição (-1)', hint: 'Permite trechos completos sem truncamento artificial.' },
        { value: 'standard', label: 'Padrão (320 caracteres)', hint: 'Resumo equilibrado para páginas longas.' },
        { value: 'minimal', label: 'Curto (160 caracteres)', hint: 'Exibe apenas uma descrição breve.' },
        { value: 'none', label: 'Sem trecho (0)', hint: 'Oculta o resumo nos resultados.' },
      ],
    },
    {
      key: 'seoImagePreview',
      label: 'Pré-visualização de imagem (max-image-preview)',
      hint: 'Permite miniaturas em alta definição no Google Discover, Bing e resultados visuais.',
      type: 'select',
      options: [
        { value: 'large', label: 'Alta definição (large)', hint: 'Recomendado para melhor destaque visual nos buscadores.' },
        { value: 'standard', label: 'Padrão (standard)', hint: 'Miniatura convencional.' },
        { value: 'none', label: 'Desativada (none)', hint: 'Não exibe prévia de imagem.' },
      ],
    },
    {
      key: 'seoVideoPreview',
      label: 'Pré-visualização de vídeo (max-video-preview)',
      hint: 'Controla o limite de prévia para conteúdos multimídia.',
      type: 'select',
      options: [
        { value: 'full', label: 'Completa (-1)', hint: 'Sem limite fixo de segundos.' },
        { value: 'short', label: 'Curta (15s)', hint: 'Limita a prévia em vídeo a 15 segundos.' },
        { value: 'none', label: 'Desativada (0)', hint: 'Sem prévia em vídeo.' },
      ],
    },
    {
      key: 'seoAllowNoArchive',
      label: 'Impedir cópias em cache / snapshot (noarchive)',
      hint: 'Mantém proteção contra arquivamento e espelhos externos sem prejudicar a busca.',
      type: 'boolean',
    },
    {
      key: 'seoBlockAiTrainingMeta',
      label: 'Bloquear treino de IA via meta tags (noai, noimageai)',
      hint: 'Mantém buscadores tradicionais autorizados enquanto sinaliza proibição de treino por IA.',
      type: 'boolean',
    },
    {
      key: 'seoEnableGooglebot',
      label: 'Googlebot (Web, Imagens, Vídeo, Notícias)',
      hint: 'Autoriza Google Search e Search Console (Google-Extended de IA permanece bloqueado).',
      type: 'boolean',
    },
    {
      key: 'seoEnableBingbot',
      label: 'Bingbot (Microsoft Bing, MSN, Preview)',
      hint: 'Autoriza indexação e prévia de links no Microsoft Bing.',
      type: 'boolean',
    },
    {
      key: 'seoEnableDuckDuckBot',
      label: 'DuckDuckBot (DuckDuckGo Search)',
      hint: 'Autoriza busca tradicional (DuckAssistBot de IA permanece bloqueado).',
      type: 'boolean',
    },
    {
      key: 'seoEnableApplebot',
      label: 'Applebot (Safari / Spotlight / Siri)',
      hint: 'Autoriza busca Apple (Applebot-Extended de IA permanece bloqueado).',
      type: 'boolean',
    },
    {
      key: 'seoEnableSlurp',
      label: 'Slurp (Yahoo Search)',
      hint: 'Autoriza rastreamento controlado pelo buscador Yahoo.',
      type: 'boolean',
    },
    {
      key: 'seoEnableYandex',
      label: 'YandexBot & YandexImages',
      hint: 'Autoriza indexação no Yandex com limpeza de parâmetros UTM.',
      type: 'boolean',
    },
    {
      key: 'seoEnableBaidu',
      label: 'Baiduspider (Baidu Search)',
      hint: 'Autoriza indexação no buscador Baidu com atraso controlado.',
      type: 'boolean',
    },
    {
      key: 'seoEnableBraveAndPrivacyBots',
      label: 'Buscadores independentes (Brave, Qwant, Mojeek, Seznam, Naver)',
      hint: 'Autoriza mecanismos de busca alternativos e orientados à privacidade.',
      type: 'boolean',
    },
    {
      key: 'seoPrimaryLocale',
      label: 'Idioma principal (og:locale)',
      hint: 'Define o idioma principal para cards sociais mantendo hreflang pt-BR e en.',
      type: 'select',
      options: [
        { value: 'en_US', label: 'English (en_US)', hint: 'Padrão internacional atual.' },
        { value: 'pt_BR', label: 'Português — Brasil (pt_BR)', hint: 'Prioriza localização para o Brasil.' },
        { value: 'es_ES', label: 'Español (es_ES)', hint: 'Prioriza público hispânico.' },
      ],
    },
    {
      key: 'seoCrawlDelaySeconds',
      label: 'Atraso de rastreamento para buscadores secundários (s)',
      hint: 'Valor de 0 a 30 segundos aplicado a Slurp, Yandex, Baidu, Brave, Qwant, Mojeek, Seznam e Yeti.',
      type: 'number',
      min: 0,
      max: 30,
    },
    {
      key: 'seoCanonicalOrigin',
      label: 'Domínio canônico (HTTPS)',
      hint: 'URL base usada em canonical, sitemap.xml, OpenSearch e robots.txt.',
      type: 'text',
      maxLength: 160,
    },
    {
      key: 'seoMetaDescription',
      label: 'Descrição padrão para buscadores (meta description)',
      hint: 'Resumo exibido na página inicial e fallback (recomendado entre 120 e 160 caracteres).',
      type: 'text',
      maxLength: 180,
    },
    {
      key: 'seoGoogleVerification',
      label: 'Token Google Search Console (google-site-verification)',
      hint: 'Opcional. Apenas o valor do atributo content fornecido pelo Google.',
      type: 'text',
      maxLength: 120,
    },
    {
      key: 'seoBingVerification',
      label: 'Token Bing Webmaster (msvalidate.01)',
      hint: 'Opcional. Apenas o valor do atributo content fornecido pelo Bing.',
      type: 'text',
      maxLength: 120,
    },
    {
      key: 'seoYandexVerification',
      label: 'Token Yandex Webmaster (yandex-verification)',
      hint: 'Opcional. Apenas o valor do atributo content fornecido pelo Yandex.',
      type: 'text',
      maxLength: 120,
    },
  ],
  'weather-forecast': [
    {
      key: 'weatherDefaultCity',
      label: 'Cidade padrão',
      hint: 'Localidade exibida por padrão na previsão do tempo da barra lateral (visitantes podem trocar localmente).',
      type: 'text',
      maxLength: 80,
    },
    {
      key: 'weatherDefaultLat',
      label: 'Latitude padrão (-90 a 90)',
      hint: 'Coordenada de latitude em graus decimais (ex: -23.5505 para São Paulo).',
      type: 'number',
      min: -90,
      max: 90,
    },
    {
      key: 'weatherDefaultLon',
      label: 'Longitude padrão (-180 a 180)',
      hint: 'Coordenada de longitude em graus decimais (ex: -46.6333 para São Paulo).',
      type: 'number',
      min: -180,
      max: 180,
    },
    {
      key: 'weatherUnit',
      label: 'Unidade de temperatura e vento',
      hint: 'Define °C / km/h ou °F / mph.',
      type: 'select',
      options: [
        { value: 'celsius', label: 'Celsius (°C, km/h)', hint: 'Padrão métrico (Brasil / Europa).' },
        { value: 'fahrenheit', label: 'Fahrenheit (°F, mph)', hint: 'Padrão imperial.' },
      ],
    },
    {
      key: 'weatherForecastDays',
      label: 'Dias de previsão (3 a 7)',
      hint: 'Quantidade de dias exibidos no painel detalhado de previsão.',
      type: 'number',
      min: 3,
      max: 7,
    },
    {
      key: 'weatherShowInSidebar',
      label: 'Exibir cartão compacto na barra lateral',
      hint: 'Mostra a temperatura atual na barra lateral com clique para abrir a previsão completa.',
      type: 'boolean',
    },
    {
      key: 'weatherShowWindAndHumidity',
      label: 'Exibir umidade, vento, UV e precipitação',
      hint: 'Mostra métricas adicionais no cartão lateral e no painel completo.',
      type: 'boolean',
    },
    {
      key: 'weatherAutoRefreshMinutes',
      label: 'Atualização automática (minutos, 0 = manual)',
      hint: 'Intervalo entre consultas automáticas à API Open-Meteo (0 a 120 minutos).',
      type: 'number',
      min: 0,
      max: 120,
    },
  ],
};

export const DEFAULT_WIKI_EXTENSIONS: ResolvedWikiExtension[] = [
  {
    id: 'site-title',
    scope: 'site',
    name: 'Wiki-site Title (Site Branding)',
    description:
      'Allows renaming the main Wiki-site title (default: "WazzimaGiygg Maker") displayed in the header, browser tab, and metadata.',
    category: 'navigation',
    enabled: true,
    sortOrder: 0,
    settings: {
      siteTitle: DEFAULT_SITE_TITLE,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'site-theme',
    scope: 'site',
    name: 'Appearance & Visual Theme',
    description:
      'Changes the global Wiki-site appearance across the built-in theme catalog, synchronizing reading view, progress bar, and PDF export.',
    category: 'appearance',
    enabled: true,
    sortOrder: 1,
    settings: {
      themeId: DEFAULT_WIKI_THEME_ID,
      colorScheme: 'user',
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'toc',
    scope: 'site',
    name: 'Automatic Table of Contents (TOC)',
    description:
      'Automatically extracts H2 and H3 headings from the article to build the navigable Table of Contents and sidebar outline.',
    category: 'reading',
    enabled: true,
    sortOrder: 2,
    settings: {
      defaultExpanded: true,
      minHeadings: 2,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'references',
    scope: 'site',
    name: 'Bibliographic References (<ref>)',
    description:
      'Converts <ref> tags into numbered citations [1] with bidirectional jump links and an automatic references footer.',
    category: 'authoring',
    enabled: true,
    sortOrder: 3,
    settings: {
      footerTitle: 'References',
      showOutlineLink: true,
      allowEditorToolbar: true,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'infoboxes',
    scope: 'site',
    name: 'Infobox Cards (:::infobox)',
    description:
      'Supports encyclopedia-style structured cards via :::infobox blocks and automatic user profile cards.',
    category: 'authoring',
    enabled: true,
    sortOrder: 4,
    settings: {
      allowEditorToolbar: true,
      allowAutoProfileCard: true,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'reading-progress',
    scope: 'site',
    name: 'Reading Progress Bar',
    description:
      'Displays a sticky scroll-linked reading progress indicator at the top of the article view showing progression through the current page.',
    category: 'reading',
    enabled: true,
    sortOrder: 5,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'print-view',
    scope: 'site',
    name: 'Print View & PDF Mode',
    description:
      'Adds the Print toggle that renders a clean CSS sheet without sidebars, editing chrome, or toast popups.',
    category: 'reading',
    enabled: true,
    sortOrder: 6,
    settings: {
      showInHeader: true,
      autoExitOnNavigate: true,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'random-article',
    scope: 'site',
    name: 'Random Article',
    description:
      'Provides the "Random article" button for quick discovery across pages in the knowledge base.',
    category: 'navigation',
    enabled: true,
    sortOrder: 7,
    settings: {
      showInNavbar: true,
      showInSidebar: true,
      excludeDiscussions: true,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'copy-link',
    scope: 'site',
    name: 'Copy Page Link',
    description:
      'Enables the Copy Link button in article headers for one-click direct URL copying with toast confirmation.',
    category: 'navigation',
    enabled: true,
    sortOrder: 8,
    settings: {
      showInHeader: true,
      showToastFeedback: true,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'realtime-toasts',
    scope: 'site',
    name: 'Real-Time Notifications',
    description:
      'Notifies readers via toast when another collaborator publishes changes to the currently open Firestore article.',
    category: 'collaboration',
    enabled: true,
    sortOrder: 9,
    settings: {
      notifyWhileEditing: true,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'page-discussion',
    scope: 'site',
    name: 'Discussion & Comments',
    description:
      'Enables the Discussion tab and collaborative comment threads on every wiki article.',
    category: 'collaboration',
    enabled: true,
    sortOrder: 10,
    settings: {
      allowAnonymousRead: true,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'external-link-prefix',
    scope: 'site',
    name: 'External Link Prefix (Outlink Parameter)',
    description:
      'Prepends a configurable redirect or tracking parameter before all external links (default: "https://wazzimagiygg.com/rv/?uid=").',
    category: 'navigation',
    enabled: true,
    sortOrder: 11,
    settings: {
      externalLinkPrefix: DEFAULT_EXTERNAL_LINK_PREFIX,
      encodeTargetUrl: false,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'article-ratings',
    scope: 'site',
    name: 'Star Ratings (1–5)',
    description:
      'Displays the 1-to-5 star rating panel at the bottom of articles and stores votes in the ratings subcollection.',
    category: 'collaboration',
    enabled: true,
    sortOrder: 12,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'page-history',
    scope: 'site',
    name: 'Revision History & Restore',
    description:
      'Enables the History tab with a timeline of saved revisions, version comparison, and rollback restoration.',
    category: 'collaboration',
    enabled: true,
    sortOrder: 13,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'page-source',
    scope: 'site',
    name: 'Markdown Source View',
    description:
      'Enables the Source tab on articles to inspect raw Markdown wikitext, copy it, or download the .md file.',
    category: 'authoring',
    enabled: true,
    sortOrder: 14,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'pdf-export',
    scope: 'site',
    name: 'Article PDF Export',
    description:
      'Provides the Export PDF button in article headers to generate a paginated document styled with the active theme.',
    category: 'reading',
    enabled: true,
    sortOrder: 15,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'zip-archive',
    scope: 'site',
    name: 'Bulk Export (ZIP Archive)',
    description:
      'Enables the Export Public ZIP button in the page directory and admin console to download Markdown archives.',
    category: 'reading',
    enabled: true,
    sortOrder: 16,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'wiki-templates',
    scope: 'site',
    name: 'MediaWiki Templates ({{...}})',
    description:
      'Expands {{Template}} transclusions and blocks on read and enables the Templates picker (Ctrl+Shift+T) in the editor.',
    category: 'authoring',
    enabled: true,
    sortOrder: 17,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'editor-toolbar',
    scope: 'site',
    name: 'Visual Formatting Toolbar',
    description:
      'Displays quick-formatting controls (bold, italic, headings, links, lists, quotes, and tables) in the Markdown editor.',
    category: 'authoring',
    enabled: true,
    sortOrder: 18,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'ecosystem-portal',
    scope: 'site',
    name: 'WazzimaGiygg Ecosystem Portal',
    description:
      'Displays navigation links and the dedicated view for the WazzimaGiygg service ecosystem and public dossier.',
    category: 'navigation',
    enabled: true,
    sortOrder: 19,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'quick-create',
    scope: 'site',
    name: 'Sidebar Quick Create by Slug',
    description:
      'Displays the Quick create by slug form in the sidebar to open or create articles directly by identifier.',
    category: 'navigation',
    enabled: true,
    sortOrder: 20,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'sidebar-filter',
    scope: 'site',
    name: 'Sidebar Search Filter',
    description:
      'Enables the instant Filter pages search input in the sidebar to filter articles by title, slug, or tags.',
    category: 'navigation',
    enabled: true,
    sortOrder: 21,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'user-profiles',
    scope: 'site',
    name: 'Personal Pages & Edit History',
    description:
      'Enables My Page and Discussion shortcuts in the sidebar, collaborator edit logs, and profile links in footers.',
    category: 'collaboration',
    enabled: true,
    sortOrder: 22,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'pwa-install',
    scope: 'site',
    name: 'PWA Install & Offline App',
    description:
      'Shows the Progressive Web App (PWA) install button in the sidebar to use the wiki as an installed app.',
    category: 'appearance',
    enabled: true,
    sortOrder: 23,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'keyboard-shortcuts',
    scope: 'site',
    name: 'Global Keyboard Shortcuts (?)',
    description:
      'Enables global shortcuts (Ctrl+E, Ctrl+K, Alt+N, ?), the Shortcuts button, and the quick reference modal.',
    category: 'navigation',
    enabled: true,
    sortOrder: 24,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'back-to-top',
    scope: 'site',
    name: 'Floating Back to Top Button',
    description:
      'Displays a floating button to jump back to the top when scrolling long pages in the wiki.',
    category: 'reading',
    enabled: true,
    sortOrder: 25,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'footer-badges',
    scope: 'site',
    name: 'Retro 88x31 Footer Badges',
    description:
      'Renders the 88x31 retro badge strip in the global footer with support, licensing, Firebase, and compliance links.',
    category: 'appearance',
    enabled: true,
    sortOrder: 26,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'page-outline',
    scope: 'site',
    name: 'Sticky Page Outline (On this page)',
    description:
      'Displays the fixed "On this page" sidebar column following article scrolling with quick section links.',
    category: 'reading',
    enabled: true,
    sortOrder: 27,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'page-metadata',
    scope: 'site',
    name: 'Authorship & Tag Metadata',
    description:
      'Shows the version, visibility, author, last 3 editors, relative timestamp, and #tags strip in the article header.',
    category: 'reading',
    enabled: true,
    sortOrder: 28,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'page-index-views',
    scope: 'site',
    name: 'Pages & Recent Changes Directory',
    description:
      'Keeps the full Pages directory and Recent Changes feed visible in the top navigation bar.',
    category: 'navigation',
    enabled: true,
    sortOrder: 29,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'privacy-banner',
    scope: 'site',
    name: 'Privacy Banner (LGPD & MCI)',
    description:
      'Displays the floating privacy and essential storage notice in compliance with Brazil LGPD and Marco Civil.',
    category: 'collaboration',
    enabled: true,
    sortOrder: 30,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'page-header-banner',
    scope: 'site',
    name: 'Custom Header Banner',
    description:
      'Allows uploading or linking a custom cover image in page metadata and rendering it as a banner in reading mode.',
    category: 'appearance',
    enabled: true,
    sortOrder: 31,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'watchlist',
    scope: 'site',
    name: 'Watchlist (Watched Pages)',
    description:
      'Allows bookmarking watched articles in the user profile and browsing the Watchlist view from the sidebar.',
    category: 'navigation',
    enabled: true,
    sortOrder: 32,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'anti-chatbot-shield',
    scope: 'site',
    name: 'Anti-Chatbot & AI Blocker Shield',
    description:
      'Blocks AI chatbots, LLM crawlers, and automated link fetchers (ChatGPT, Claude, Perplexity, Gemini, Grok, DeepSeek) from opening Wiki-site URLs via HTTP 403, robots.txt, and runtime guards.',
    category: 'navigation',
    enabled: true,
    sortOrder: 33,
    settings: {},
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'image-upload',
    scope: 'site',
    name: 'Wiki File & Image Upload (Firebase Storage + Blaze)',
    description:
      'Allows verified collaborators to upload image files into articles and banners via Firebase Storage. Disabled by default; requires administrator activation here and the Firebase Blaze paid plan enabled on the account.',
    category: 'authoring',
    enabled: false,
    sortOrder: 34,
    settings: {
      blazePlanConfirmed: false,
      maxUploadSizeMb: 5,
      storageFolder: 'wiki-images',
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'sidebar-navigation',
    scope: 'site',
    name: 'Sidebar Navigation & Recent Pages',
    description:
      'Individually show or hide Recent Pages and the Random Articles, Categories, Tag Management, Special Pages Hub, and WazzimaGiygg Ecosystem links. Disabling restores default visibility.',
    category: 'navigation',
    enabled: true,
    sortOrder: 35,
    settings: {
      showRecentPages: true,
      showRandomArticlesLink: true,
      showCategoriesLink: true,
      showTagManagementLink: true,
      showSpecialPagesHubLink: true,
      showEcosystemLink: true,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'vandalism-alert',
    scope: 'site',
    name: 'Alerta de Possível Vandalismo',
    description:
      'Detecta sinais de possível vandalismo durante a edição (esvaziamento, remoção massiva, spam, repetição ou graffiti). O editor pode ignorar o aviso, mas a predefinição {{Possível vandalismo}} é adicionada e a Central dos Administradores é notificada.',
    category: 'authoring',
    enabled: true,
    sortOrder: 36,
    settings: {
      vandalismDeletionThreshold: 60,
      vandalismAutoInsertPreset: true,
      vandalismAutoNotifyAdmins: true,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'seo-search-robots',
    scope: 'site',
    name: 'Robôs de Busca & Indexação SEO',
    description:
      'Configuração completa de descoberta para mecanismos de busca legítimos (Googlebot, Bingbot, DuckDuckBot, Applebot, Yahoo, Yandex, Baidu, Brave), OpenSearch, Sitemap, hreflang e tokens de verificação — preservando os bloqueios anti-IA e anti-Wayback.',
    category: 'navigation',
    enabled: true,
    sortOrder: 37,
    settings: {
      seoIndexingEnabled: true,
      seoFollowLinks: true,
      seoSnippetPolicy: 'full',
      seoImagePreview: 'large',
      seoVideoPreview: 'full',
      seoAllowNoArchive: true,
      seoBlockAiTrainingMeta: true,
      seoEnableGooglebot: true,
      seoEnableBingbot: true,
      seoEnableDuckDuckBot: true,
      seoEnableApplebot: true,
      seoEnableSlurp: true,
      seoEnableYandex: true,
      seoEnableBaidu: true,
      seoEnableBraveAndPrivacyBots: true,
      seoPrimaryLocale: 'en_US',
      seoCanonicalOrigin: DEFAULT_CANONICAL_ORIGIN,
      seoMetaDescription: DEFAULT_SEARCH_ROBOTS_CONFIG.defaultMetaDescription,
      seoGoogleVerification: '',
      seoBingVerification: '',
      seoYandexVerification: '',
      seoCrawlDelaySeconds: 2,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
  {
    id: 'weather-forecast',
    scope: 'site',
    name: 'Previsão do Tempo (Open-Meteo)',
    description:
      'Exibe previsão do tempo em tempo real na barra lateral e em modal interativo com busca de cidades, previsão horária e até 7 dias, sem exigir chave de API.',
    category: 'reading',
    enabled: true,
    sortOrder: 38,
    settings: {
      weatherDefaultCity: DEFAULT_WEATHER_CONFIG.defaultCity,
      weatherDefaultLat: DEFAULT_WEATHER_CONFIG.defaultLat,
      weatherDefaultLon: DEFAULT_WEATHER_CONFIG.defaultLon,
      weatherUnit: DEFAULT_WEATHER_CONFIG.unit,
      weatherForecastDays: DEFAULT_WEATHER_CONFIG.forecastDays,
      weatherShowInSidebar: DEFAULT_WEATHER_CONFIG.showInSidebar,
      weatherShowWindAndHumidity: DEFAULT_WEATHER_CONFIG.showWindAndHumidity,
      weatherAutoRefreshMinutes: DEFAULT_WEATHER_CONFIG.autoRefreshMinutes,
    },
    updatedBy: 'system-default',
    updatedByName: 'Built-in Default',
    createdAt: null,
    updatedAt: null,
    persisted: false,
  },
];

export type SiteExtensionsMap = Record<WikiExtensionId, ResolvedWikiExtension>;

export interface SiteExtensionsState {
  list: ResolvedWikiExtension[];
  byId: SiteExtensionsMap;
  loadedFromFirestore: boolean;
}

const DEFAULT_BY_ID = new Map<WikiExtensionId, ResolvedWikiExtension>(
  DEFAULT_WIKI_EXTENSIONS.map((ext) => [ext.id, ext])
);

export function sanitizeExtensionSettings(
  id: WikiExtensionId,
  raw?: WikiExtensionSettings | null
): WikiExtensionSettings {
  const base = DEFAULT_BY_ID.get(id)?.settings ?? {};
  const src = raw ?? {};

  switch (id) {
    case 'site-title': {
      const trimmedSiteTitle =
        typeof src.siteTitle === 'string'
          ? src.siteTitle.trim().slice(0, VALIDATION_LIMITS.EXTENSION_SITE_TITLE_MAX_LENGTH)
          : '';
      return {
        siteTitle: trimmedSiteTitle || base.siteTitle || DEFAULT_SITE_TITLE,
      };
    }
    case 'site-theme': {
      const rawThemeId = typeof src.themeId === 'string' ? src.themeId.trim() : '';
      const resolvedThemeId = isRegisteredWikiThemeId(rawThemeId)
        ? rawThemeId
        : base.themeId || DEFAULT_WIKI_THEME_ID;
      const resolvedColorScheme: WikiColorSchemePolicy =
        src.colorScheme === 'light' || src.colorScheme === 'dark' || src.colorScheme === 'user'
          ? src.colorScheme
          : base.colorScheme || 'user';
      return {
        themeId: resolvedThemeId,
        colorScheme: resolvedColorScheme,
      };
    }
    case 'toc': {
      const parsedMin =
        typeof src.minHeadings === 'number' && Number.isFinite(src.minHeadings)
          ? Math.round(src.minHeadings)
          : base.minHeadings ?? 1;
      return {
        defaultExpanded:
          typeof src.defaultExpanded === 'boolean'
            ? src.defaultExpanded
            : base.defaultExpanded ?? true,
        minHeadings: Math.max(
          VALIDATION_LIMITS.EXTENSION_MIN_HEADINGS_MIN,
          Math.min(VALIDATION_LIMITS.EXTENSION_MIN_HEADINGS_MAX, parsedMin)
        ),
      };
    }
    case 'references': {
      const trimmedTitle =
        typeof src.footerTitle === 'string'
          ? src.footerTitle.trim().slice(0, VALIDATION_LIMITS.EXTENSION_FOOTER_TITLE_MAX_LENGTH)
          : '';
      return {
        footerTitle: trimmedTitle || base.footerTitle || 'References',
        showOutlineLink:
          typeof src.showOutlineLink === 'boolean'
            ? src.showOutlineLink
            : base.showOutlineLink ?? true,
        allowEditorToolbar:
          typeof src.allowEditorToolbar === 'boolean'
            ? src.allowEditorToolbar
            : base.allowEditorToolbar ?? true,
      };
    }
    case 'infoboxes':
      return {
        allowEditorToolbar:
          typeof src.allowEditorToolbar === 'boolean'
            ? src.allowEditorToolbar
            : base.allowEditorToolbar ?? true,
        allowAutoProfileCard:
          typeof src.allowAutoProfileCard === 'boolean'
            ? src.allowAutoProfileCard
            : base.allowAutoProfileCard ?? true,
      };
    case 'reading-progress':
      return {};
    case 'print-view':
      return {
        showInHeader:
          typeof src.showInHeader === 'boolean' ? src.showInHeader : base.showInHeader ?? true,
        autoExitOnNavigate:
          typeof src.autoExitOnNavigate === 'boolean'
            ? src.autoExitOnNavigate
            : base.autoExitOnNavigate ?? true,
      };
    case 'random-article':
      return {
        showInNavbar:
          typeof src.showInNavbar === 'boolean' ? src.showInNavbar : base.showInNavbar ?? true,
        showInSidebar:
          typeof src.showInSidebar === 'boolean' ? src.showInSidebar : base.showInSidebar ?? true,
        excludeDiscussions:
          typeof src.excludeDiscussions === 'boolean'
            ? src.excludeDiscussions
            : base.excludeDiscussions ?? true,
      };
    case 'copy-link':
      return {
        showInHeader:
          typeof src.showInHeader === 'boolean' ? src.showInHeader : base.showInHeader ?? true,
        showToastFeedback:
          typeof src.showToastFeedback === 'boolean'
            ? src.showToastFeedback
            : base.showToastFeedback ?? true,
      };
    case 'realtime-toasts':
      return {
        notifyWhileEditing:
          typeof src.notifyWhileEditing === 'boolean'
            ? src.notifyWhileEditing
            : base.notifyWhileEditing ?? true,
      };
    case 'page-discussion':
      return {
        allowAnonymousRead:
          typeof src.allowAnonymousRead === 'boolean'
            ? src.allowAnonymousRead
            : base.allowAnonymousRead ?? true,
      };
    case 'external-link-prefix': {
      const normalizedPrefix = normalizeExternalLinkPrefix(
        src.externalLinkPrefix,
        base.externalLinkPrefix ?? DEFAULT_EXTERNAL_LINK_PREFIX
      );
      return {
        externalLinkPrefix: normalizedPrefix,
        encodeTargetUrl:
          typeof src.encodeTargetUrl === 'boolean'
            ? src.encodeTargetUrl
            : base.encodeTargetUrl ?? false,
      };
    }
    case 'article-ratings':
    case 'page-history':
    case 'page-source':
    case 'pdf-export':
    case 'zip-archive':
    case 'wiki-templates':
    case 'editor-toolbar':
    case 'ecosystem-portal':
    case 'quick-create':
    case 'sidebar-filter':
    case 'user-profiles':
    case 'pwa-install':
    case 'keyboard-shortcuts':
    case 'back-to-top':
    case 'footer-badges':
    case 'page-outline':
    case 'page-metadata':
    case 'page-index-views':
    case 'privacy-banner':
    case 'page-header-banner':
    case 'watchlist':
    case 'anti-chatbot-shield':
      return {};
    case 'image-upload': {
      const rawMaxMb =
        typeof src.maxUploadSizeMb === 'number' && Number.isFinite(src.maxUploadSizeMb)
          ? Math.round(src.maxUploadSizeMb)
          : base.maxUploadSizeMb ?? 5;
      const maxUploadSizeMb = Math.max(
        VALIDATION_LIMITS.EXTENSION_MAX_UPLOAD_MB_MIN,
        Math.min(VALIDATION_LIMITS.EXTENSION_MAX_UPLOAD_MB_MAX, rawMaxMb)
      );
      const storageFolder = normalizeStorageFolder(
        src.storageFolder,
        base.storageFolder ?? 'wiki-images'
      );
      return {
        blazePlanConfirmed:
          typeof src.blazePlanConfirmed === 'boolean'
            ? src.blazePlanConfirmed
            : base.blazePlanConfirmed ?? false,
        maxUploadSizeMb,
        storageFolder,
      };
    }
    case 'sidebar-navigation':
      return {
        showRecentPages:
          typeof src.showRecentPages === 'boolean'
            ? src.showRecentPages
            : base.showRecentPages ?? true,
        showRandomArticlesLink:
          typeof src.showRandomArticlesLink === 'boolean'
            ? src.showRandomArticlesLink
            : base.showRandomArticlesLink ?? true,
        showCategoriesLink:
          typeof src.showCategoriesLink === 'boolean'
            ? src.showCategoriesLink
            : base.showCategoriesLink ?? true,
        showTagManagementLink:
          typeof src.showTagManagementLink === 'boolean'
            ? src.showTagManagementLink
            : base.showTagManagementLink ?? true,
        showSpecialPagesHubLink:
          typeof src.showSpecialPagesHubLink === 'boolean'
            ? src.showSpecialPagesHubLink
            : base.showSpecialPagesHubLink ?? true,
        showEcosystemLink:
          typeof src.showEcosystemLink === 'boolean'
            ? src.showEcosystemLink
            : base.showEcosystemLink ?? true,
      };
    case 'vandalism-alert': {
      const rawThreshold =
        typeof src.vandalismDeletionThreshold === 'number' &&
        Number.isFinite(src.vandalismDeletionThreshold)
          ? Math.round(src.vandalismDeletionThreshold)
          : base.vandalismDeletionThreshold ?? 60;
      const vandalismDeletionThreshold = Math.max(
        VALIDATION_LIMITS.EXTENSION_VANDALISM_THRESHOLD_MIN,
        Math.min(VALIDATION_LIMITS.EXTENSION_VANDALISM_THRESHOLD_MAX, rawThreshold)
      );
      return {
        vandalismDeletionThreshold,
        vandalismAutoInsertPreset:
          typeof src.vandalismAutoInsertPreset === 'boolean'
            ? src.vandalismAutoInsertPreset
            : base.vandalismAutoInsertPreset ?? true,
        vandalismAutoNotifyAdmins:
          typeof src.vandalismAutoNotifyAdmins === 'boolean'
            ? src.vandalismAutoNotifyAdmins
            : base.vandalismAutoNotifyAdmins ?? true,
      };
    }
    case 'seo-search-robots': {
      const snippetPolicy =
        src.seoSnippetPolicy === 'full' ||
        src.seoSnippetPolicy === 'standard' ||
        src.seoSnippetPolicy === 'minimal' ||
        src.seoSnippetPolicy === 'none'
          ? src.seoSnippetPolicy
          : base.seoSnippetPolicy || 'full';
      const imagePreview =
        src.seoImagePreview === 'large' ||
        src.seoImagePreview === 'standard' ||
        src.seoImagePreview === 'none'
          ? src.seoImagePreview
          : base.seoImagePreview || 'large';
      const videoPreview =
        src.seoVideoPreview === 'full' ||
        src.seoVideoPreview === 'short' ||
        src.seoVideoPreview === 'none'
          ? src.seoVideoPreview
          : base.seoVideoPreview || 'full';
      const primaryLocale =
        src.seoPrimaryLocale === 'pt_BR' ||
        src.seoPrimaryLocale === 'en_US' ||
        src.seoPrimaryLocale === 'es_ES'
          ? src.seoPrimaryLocale
          : base.seoPrimaryLocale || 'en_US';
      const rawDelay =
        typeof src.seoCrawlDelaySeconds === 'number' && Number.isFinite(src.seoCrawlDelaySeconds)
          ? Math.round(src.seoCrawlDelaySeconds)
          : base.seoCrawlDelaySeconds ?? 2;
      const metaDesc =
        typeof src.seoMetaDescription === 'string'
          ? src.seoMetaDescription.replace(/\s+/g, ' ').trim().slice(0, 180)
          : '';
      return {
        seoIndexingEnabled:
          typeof src.seoIndexingEnabled === 'boolean'
            ? src.seoIndexingEnabled
            : base.seoIndexingEnabled ?? true,
        seoFollowLinks:
          typeof src.seoFollowLinks === 'boolean'
            ? src.seoFollowLinks
            : base.seoFollowLinks ?? true,
        seoSnippetPolicy: snippetPolicy,
        seoImagePreview: imagePreview,
        seoVideoPreview: videoPreview,
        seoAllowNoArchive:
          typeof src.seoAllowNoArchive === 'boolean'
            ? src.seoAllowNoArchive
            : base.seoAllowNoArchive ?? true,
        seoBlockAiTrainingMeta:
          typeof src.seoBlockAiTrainingMeta === 'boolean'
            ? src.seoBlockAiTrainingMeta
            : base.seoBlockAiTrainingMeta ?? true,
        seoEnableGooglebot:
          typeof src.seoEnableGooglebot === 'boolean'
            ? src.seoEnableGooglebot
            : base.seoEnableGooglebot ?? true,
        seoEnableBingbot:
          typeof src.seoEnableBingbot === 'boolean'
            ? src.seoEnableBingbot
            : base.seoEnableBingbot ?? true,
        seoEnableDuckDuckBot:
          typeof src.seoEnableDuckDuckBot === 'boolean'
            ? src.seoEnableDuckDuckBot
            : base.seoEnableDuckDuckBot ?? true,
        seoEnableApplebot:
          typeof src.seoEnableApplebot === 'boolean'
            ? src.seoEnableApplebot
            : base.seoEnableApplebot ?? true,
        seoEnableSlurp:
          typeof src.seoEnableSlurp === 'boolean'
            ? src.seoEnableSlurp
            : base.seoEnableSlurp ?? true,
        seoEnableYandex:
          typeof src.seoEnableYandex === 'boolean'
            ? src.seoEnableYandex
            : base.seoEnableYandex ?? true,
        seoEnableBaidu:
          typeof src.seoEnableBaidu === 'boolean'
            ? src.seoEnableBaidu
            : base.seoEnableBaidu ?? true,
        seoEnableBraveAndPrivacyBots:
          typeof src.seoEnableBraveAndPrivacyBots === 'boolean'
            ? src.seoEnableBraveAndPrivacyBots
            : base.seoEnableBraveAndPrivacyBots ?? true,
        seoPrimaryLocale: primaryLocale,
        seoCanonicalOrigin: normalizeCanonicalOrigin(
          typeof src.seoCanonicalOrigin === 'string' ? src.seoCanonicalOrigin : base.seoCanonicalOrigin
        ),
        seoMetaDescription:
          metaDesc || base.seoMetaDescription || DEFAULT_SEARCH_ROBOTS_CONFIG.defaultMetaDescription,
        seoGoogleVerification: normalizeVerificationToken(src.seoGoogleVerification),
        seoBingVerification: normalizeVerificationToken(src.seoBingVerification),
        seoYandexVerification: normalizeVerificationToken(src.seoYandexVerification),
        seoCrawlDelaySeconds: Math.max(0, Math.min(30, rawDelay)),
      };
    }
    case 'weather-forecast': {
      const city =
        typeof src.weatherDefaultCity === 'string'
          ? src.weatherDefaultCity.replace(/\s+/g, ' ').trim().slice(0, 80)
          : '';
      const lat =
        typeof src.weatherDefaultLat === 'number' &&
        Number.isFinite(src.weatherDefaultLat) &&
        src.weatherDefaultLat >= -90 &&
        src.weatherDefaultLat <= 90
          ? Number(src.weatherDefaultLat.toFixed(4))
          : base.weatherDefaultLat ?? DEFAULT_WEATHER_CONFIG.defaultLat;
      const lon =
        typeof src.weatherDefaultLon === 'number' &&
        Number.isFinite(src.weatherDefaultLon) &&
        src.weatherDefaultLon >= -180 &&
        src.weatherDefaultLon <= 180
          ? Number(src.weatherDefaultLon.toFixed(4))
          : base.weatherDefaultLon ?? DEFAULT_WEATHER_CONFIG.defaultLon;
      const unit = src.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
      const rawDays =
        typeof src.weatherForecastDays === 'number' && Number.isFinite(src.weatherForecastDays)
          ? Math.round(src.weatherForecastDays)
          : base.weatherForecastDays ?? DEFAULT_WEATHER_CONFIG.forecastDays;
      const rawRefresh =
        typeof src.weatherAutoRefreshMinutes === 'number' &&
        Number.isFinite(src.weatherAutoRefreshMinutes)
          ? Math.round(src.weatherAutoRefreshMinutes)
          : base.weatherAutoRefreshMinutes ?? DEFAULT_WEATHER_CONFIG.autoRefreshMinutes;
      return {
        weatherDefaultCity: city || base.weatherDefaultCity || DEFAULT_WEATHER_CONFIG.defaultCity,
        weatherDefaultLat: lat,
        weatherDefaultLon: lon,
        weatherUnit: unit,
        weatherForecastDays: Math.max(3, Math.min(7, rawDays)),
        weatherShowInSidebar:
          typeof src.weatherShowInSidebar === 'boolean'
            ? src.weatherShowInSidebar
            : base.weatherShowInSidebar ?? true,
        weatherShowWindAndHumidity:
          typeof src.weatherShowWindAndHumidity === 'boolean'
            ? src.weatherShowWindAndHumidity
            : base.weatherShowWindAndHumidity ?? true,
        weatherAutoRefreshMinutes: Math.max(0, Math.min(120, rawRefresh)),
      };
    }
  }
}

export function normalizeExternalLinkPrefix(
  raw: unknown,
  fallback: string = DEFAULT_EXTERNAL_LINK_PREFIX
): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const trimmed = raw
    .trim()
    .slice(0, VALIDATION_LIMITS.EXTENSION_EXTERNAL_LINK_PREFIX_MAX_LENGTH);
  if (!trimmed) {
    return '';
  }
  // Block dangerous schemes and only allow http://, https://, or root-relative / paths
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return fallback;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^https?:\/\//i, (scheme) => scheme.toLowerCase());
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  return fallback;
}

export function mergeExtensionsWithDefaults(
  records: Partial<WikiExtensionRecord>[]
): Omit<SiteExtensionsState, 'loadedFromFirestore'> {
  const incomingById = new Map<string, Partial<WikiExtensionRecord>>();
  for (const rec of records) {
    if (rec.id) {
      incomingById.set(rec.id, rec);
    }
  }

  const list: ResolvedWikiExtension[] = DEFAULT_WIKI_EXTENSIONS.map((def) => {
    const remote = incomingById.get(def.id);
    if (!remote) {
      return { ...def, settings: { ...def.settings }, persisted: false };
    }

    return {
      id: def.id,
      scope: 'site',
      name:
        typeof remote.name === 'string' && remote.name.trim()
          ? remote.name.trim().slice(0, VALIDATION_LIMITS.EXTENSION_NAME_MAX_LENGTH)
          : def.name,
      description:
        typeof remote.description === 'string' && remote.description.trim()
          ? remote.description.trim().slice(0, VALIDATION_LIMITS.EXTENSION_DESCRIPTION_MAX_LENGTH)
          : def.description,
      category:
        remote.category === 'appearance' ||
        remote.category === 'reading' ||
        remote.category === 'navigation' ||
        remote.category === 'authoring' ||
        remote.category === 'collaboration'
          ? remote.category
          : def.category,
      enabled: typeof remote.enabled === 'boolean' ? remote.enabled : def.enabled,
      sortOrder:
        typeof remote.sortOrder === 'number' && Number.isFinite(remote.sortOrder)
          ? Math.max(0, Math.min(100, Math.round(remote.sortOrder)))
          : def.sortOrder,
      settings: sanitizeExtensionSettings(def.id, remote.settings),
      updatedBy:
        typeof remote.updatedBy === 'string' && remote.updatedBy ? remote.updatedBy : def.updatedBy,
      updatedByName:
        typeof remote.updatedByName === 'string' && remote.updatedByName
          ? remote.updatedByName
          : def.updatedByName,
      createdAt: remote.createdAt ?? null,
      updatedAt: remote.updatedAt ?? null,
      persisted: true,
    };
  });

  list.sort((a, b) => a.sortOrder - b.sortOrder);

  const byId = list.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as SiteExtensionsMap);

  return { list, byId };
}

export function getInitialSiteExtensionsState(): SiteExtensionsState {
  const merged = mergeExtensionsWithDefaults([]);
  return {
    ...merged,
    loadedFromFirestore: false,
  };
}

export function resolveSiteTitle(state: SiteExtensionsState): string {
  const ext = state.byId['site-title'];
  if (!ext || !ext.enabled) {
    return DEFAULT_SITE_TITLE;
  }
  const configured = typeof ext.settings.siteTitle === 'string' ? ext.settings.siteTitle.trim() : '';
  return configured || DEFAULT_SITE_TITLE;
}

export function resolveSiteTheme(state: SiteExtensionsState): {
  theme: WikiThemeDefinition;
  colorScheme: WikiColorSchemePolicy;
} {
  const ext = state.byId['site-theme'];
  if (!ext || !ext.enabled) {
    return {
      theme: getWikiThemeById(DEFAULT_WIKI_THEME_ID),
      colorScheme: 'user',
    };
  }
  const theme = getWikiThemeById(
    typeof ext.settings.themeId === 'string' ? ext.settings.themeId : DEFAULT_WIKI_THEME_ID
  );
  const colorScheme: WikiColorSchemePolicy =
    ext.settings.colorScheme === 'light' || ext.settings.colorScheme === 'dark'
      ? ext.settings.colorScheme
      : 'user';
  return { theme, colorScheme };
}

export function resolveExternalLinkConfig(state: SiteExtensionsState): {
  prefix: string;
  encodeTargetUrl: boolean;
} {
  const ext = state.byId['external-link-prefix'];
  if (!ext || !ext.enabled) {
    return {
      prefix: '',
      encodeTargetUrl: false,
    };
  }
  const prefix = normalizeExternalLinkPrefix(
    ext.settings.externalLinkPrefix,
    DEFAULT_EXTERNAL_LINK_PREFIX
  );
  return {
    prefix,
    encodeTargetUrl: ext.settings.encodeTargetUrl === true,
  };
}

export function normalizeStorageFolder(
  raw: unknown,
  fallback = 'wiki-images'
): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/')
    .slice(0, VALIDATION_LIMITS.EXTENSION_STORAGE_FOLDER_MAX_LENGTH);
  if (!cleaned) {
    return fallback;
  }
  return VALIDATION_LIMITS.EXTENSION_STORAGE_FOLDER_PATTERN.test(cleaned)
    ? cleaned
    : fallback;
}

export interface ImageUploadExtensionConfig {
  extensionEnabled: boolean;
  blazePlanConfirmed: boolean;
  canUpload: boolean;
  maxUploadSizeMb: number;
  storageFolder: string;
}

export function resolveImageUploadConfig(
  state: SiteExtensionsState
): ImageUploadExtensionConfig {
  const ext = state.byId['image-upload'];
  const extensionEnabled = Boolean(ext && ext.enabled);
  const blazePlanConfirmed = Boolean(ext && ext.settings.blazePlanConfirmed === true);
  const rawMaxMb =
    typeof ext?.settings.maxUploadSizeMb === 'number' &&
    Number.isFinite(ext.settings.maxUploadSizeMb)
      ? Math.round(ext.settings.maxUploadSizeMb)
      : 5;
  const maxUploadSizeMb = Math.max(
    VALIDATION_LIMITS.EXTENSION_MAX_UPLOAD_MB_MIN,
    Math.min(VALIDATION_LIMITS.EXTENSION_MAX_UPLOAD_MB_MAX, rawMaxMb)
  );
  const storageFolder = normalizeStorageFolder(ext?.settings.storageFolder, 'wiki-images');
  return {
    extensionEnabled,
    blazePlanConfirmed,
    canUpload: extensionEnabled && blazePlanConfirmed,
    maxUploadSizeMb,
    storageFolder,
  };
}

export interface SidebarNavigationVisibility {
  showRecentPages: boolean;
  showRandomArticlesLink: boolean;
  showCategoriesLink: boolean;
  showTagManagementLink: boolean;
  showSpecialPagesHubLink: boolean;
  showEcosystemLink: boolean;
}

export function resolveSidebarNavigationVisibility(
  state: SiteExtensionsState
): SidebarNavigationVisibility {
  const ext = state.byId['sidebar-navigation'];
  if (!ext || !ext.enabled) {
    return {
      showRecentPages: true,
      showRandomArticlesLink: true,
      showCategoriesLink: true,
      showTagManagementLink: true,
      showSpecialPagesHubLink: true,
      showEcosystemLink: true,
    };
  }
  return {
    showRecentPages: ext.settings.showRecentPages !== false,
    showRandomArticlesLink: ext.settings.showRandomArticlesLink !== false,
    showCategoriesLink: ext.settings.showCategoriesLink !== false,
    showTagManagementLink: ext.settings.showTagManagementLink !== false,
    showSpecialPagesHubLink: ext.settings.showSpecialPagesHubLink !== false,
    showEcosystemLink: ext.settings.showEcosystemLink !== false,
  };
}

export interface VandalismAlertExtensionConfig {
  enabled: boolean;
  deletionThresholdPercent: number;
  autoInsertPreset: boolean;
  autoNotifyAdmins: boolean;
}

export function resolveVandalismAlertConfig(
  state: SiteExtensionsState
): VandalismAlertExtensionConfig {
  const ext = state.byId['vandalism-alert'];
  const rawThreshold =
    typeof ext?.settings.vandalismDeletionThreshold === 'number' &&
    Number.isFinite(ext.settings.vandalismDeletionThreshold)
      ? Math.round(ext.settings.vandalismDeletionThreshold)
      : 60;
  const deletionThresholdPercent = Math.max(
    VALIDATION_LIMITS.EXTENSION_VANDALISM_THRESHOLD_MIN,
    Math.min(VALIDATION_LIMITS.EXTENSION_VANDALISM_THRESHOLD_MAX, rawThreshold)
  );
  return {
    enabled: ext ? ext.enabled : true,
    deletionThresholdPercent,
    autoInsertPreset: ext?.settings.vandalismAutoInsertPreset !== false,
    autoNotifyAdmins: ext?.settings.vandalismAutoNotifyAdmins !== false,
  };
}

export function resolveSearchRobotsExtensionConfig(
  state: SiteExtensionsState
): ResolvedSearchRobotsConfig {
  return resolveSearchRobotsFromExtension(state.byId['seo-search-robots']);
}

export function resolveWeatherExtensionConfig(
  state: SiteExtensionsState
): ResolvedWeatherExtensionConfig {
  return resolveWeatherFromExtension(state.byId['weather-forecast']);
}

export function applyExternalLinkPrefix(
  rawHref: string | undefined,
  prefix?: string,
  encodeTargetUrl = false
): string | undefined {
  if (!rawHref) return rawHref;
  const trimmedHref = rawHref.trim();
  if (!trimmedHref) return '#';

  const schemeProbe = trimmedHref.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  const isInternalPseudo =
    schemeProbe.startsWith('https://wiki.internal/') ||
    schemeProbe.startsWith('https://wiki.ref/') ||
    schemeProbe.startsWith('https://wiki.category/');
  const isSafeRelative =
    schemeProbe.startsWith('#') || (schemeProbe.startsWith('/') && !schemeProbe.startsWith('//'));
  const isSafeProtocol =
    schemeProbe.startsWith('https://') ||
    schemeProbe.startsWith('http://') ||
    schemeProbe.startsWith('mailto:') ||
    schemeProbe.startsWith('tel:');

  if (!isInternalPseudo && !isSafeRelative && !isSafeProtocol) {
    return '#';
  }

  const rawPrefix = typeof prefix === 'string' ? prefix.trim() : '';
  const cleanPrefix =
    rawPrefix &&
    (/^https?:\/\//i.test(rawPrefix) || (rawPrefix.startsWith('/') && !rawPrefix.startsWith('//')))
      ? rawPrefix
      : '';
  if (!cleanPrefix) return trimmedHref;

  // Never alter internal wiki pseudo-URLs, anchors, relative paths, mailto, tel, or non-http(s) links
  if (
    isSafeRelative ||
    isInternalPseudo ||
    !/^https?:\/\//i.test(schemeProbe)
  ) {
    return trimmedHref;
  }

  // Avoid double-prefixing URLs that already carry the configured redirect/parameter prefix
  if (trimmedHref.toLowerCase().startsWith(cleanPrefix.toLowerCase())) {
    return trimmedHref;
  }

  const target = encodeTargetUrl ? encodeURIComponent(trimmedHref) : trimmedHref;
  return `${cleanPrefix}${target}`;
}

/**
 * Boot-time loader and live subscriber for site-wide extensions.
 * Explicitly verifies initial load from Firestore server so failures block non-bureaucrat access.
 */
export function bootAndSubscribeSiteExtensions(handlers: {
  onLoaded: (state: SiteExtensionsState) => void;
  onError: (message: string) => void;
}): Unsubscribe {
  const q = query(collection(db, 'extensions'), where('scope', '==', 'site'));
  let cancelled = false;
  let unsubSnapshot: Unsubscribe | null = null;

  const reportBootError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, 'extensions');
    } catch (formatted) {
      if (!cancelled) {
        const rawMessage = error instanceof Error ? error.message : String(error);
        const message =
          rawMessage ||
          (formatted instanceof Error ? formatted.message : 'Failed to load extensions.');
        handlers.onError(message);
      }
    }
  };

  void getDocsFromServer(q)
    .then((initialSnap) => {
      if (cancelled) return;
      const docs = initialSnap.docs.map((d) => ({
        id: d.id as WikiExtensionId,
        ...(d.data() as Omit<WikiExtensionRecord, 'id'>),
      }));
      const merged = mergeExtensionsWithDefaults(docs);
      handlers.onLoaded({
        ...merged,
        loadedFromFirestore: true,
      });

      unsubSnapshot = onSnapshot(
        q,
        (snap) => {
          if (cancelled) return;
          const liveDocs = snap.docs.map((d) => ({
            id: d.id as WikiExtensionId,
            ...(d.data() as Omit<WikiExtensionRecord, 'id'>),
          }));
          const liveMerged = mergeExtensionsWithDefaults(liveDocs);
          handlers.onLoaded({
            ...liveMerged,
            loadedFromFirestore: true,
          });
        },
        (error) => {
          reportBootError(error);
        }
      );
    })
    .catch((error) => {
      reportBootError(error);
    });

  return () => {
    cancelled = true;
    unsubSnapshot?.();
  };
}

/**
 * Subscribe to site-wide extension configurations at Wiki boot.
 * Safe for both anonymous visitors and authenticated collaborators.
 */
export function subscribeSiteExtensions(
  onChange: (state: SiteExtensionsState) => void
): Unsubscribe {
  const q = query(collection(db, 'extensions'), where('scope', '==', 'site'));
  return onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs.map((d) => ({
        id: d.id as WikiExtensionId,
        ...(d.data() as Omit<WikiExtensionRecord, 'id'>),
      }));
      const merged = mergeExtensionsWithDefaults(docs);
      onChange({
        ...merged,
        loadedFromFirestore: true,
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'extensions');
    }
  );
}

/**
 * Create or update a single extension configuration in Firestore.
 * Enforced server-side by firestore.rules (`isBureaucrat()`).
 */
export async function saveExtensionConfigAsBureaucrat(
  input: {
    id: WikiExtensionId;
    enabled: boolean;
    settings: WikiExtensionSettings;
  },
  bureaucrat: User
): Promise<void> {
  const def = DEFAULT_BY_ID.get(input.id);
  if (!def) {
    throw new Error(`Unknown extension: ${input.id}`);
  }

  const ref = doc(db, 'extensions', input.id);
  const path = `extensions/${input.id}`;
  const actorName = (bureaucrat.displayName || bureaucrat.email || 'Bureaucrat')
    .trim()
    .slice(0, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH);
  const sanitizedSettings = sanitizeExtensionSettings(input.id, input.settings);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: def.id,
        scope: 'site',
        name: def.name.slice(0, VALIDATION_LIMITS.EXTENSION_NAME_MAX_LENGTH),
        description: def.description.slice(0, VALIDATION_LIMITS.EXTENSION_DESCRIPTION_MAX_LENGTH),
        category: def.category,
        enabled: input.enabled,
        sortOrder: def.sortOrder,
        settings: sanitizedSettings,
        updatedBy: bureaucrat.uid,
        updatedByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: def.name.slice(0, VALIDATION_LIMITS.EXTENSION_NAME_MAX_LENGTH),
        description: def.description.slice(0, VALIDATION_LIMITS.EXTENSION_DESCRIPTION_MAX_LENGTH),
        category: def.category,
        enabled: input.enabled,
        sortOrder: def.sortOrder,
        settings: sanitizedSettings,
        updatedBy: bureaucrat.uid,
        updatedByName: actorName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Initialize missing extensions or reset all extensions to built-in defaults in Firebase.
 * Enforced server-side by firestore.rules (`isBureaucrat()`).
 */
export async function syncAllExtensionsAsBureaucrat(
  bureaucrat: User,
  mode: 'seed-missing' | 'reset-all'
): Promise<number> {
  const actorName = (bureaucrat.displayName || bureaucrat.email || 'Bureaucrat')
    .trim()
    .slice(0, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH);

  try {
    const existingSnap = await getDocs(
      query(collection(db, 'extensions'), where('scope', '==', 'site'))
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const batch = writeBatch(db);
    let writeCount = 0;

    for (const def of DEFAULT_WIKI_EXTENSIONS) {
      const ref = doc(db, 'extensions', def.id);
      const exists = existingIds.has(def.id);
      const sanitizedSettings = sanitizeExtensionSettings(def.id, def.settings);

      if (!exists) {
        batch.set(ref, {
          id: def.id,
          scope: 'site',
          name: def.name.slice(0, VALIDATION_LIMITS.EXTENSION_NAME_MAX_LENGTH),
          description: def.description.slice(0, VALIDATION_LIMITS.EXTENSION_DESCRIPTION_MAX_LENGTH),
          category: def.category,
          enabled: def.enabled,
          sortOrder: def.sortOrder,
          settings: sanitizedSettings,
          updatedBy: bureaucrat.uid,
          updatedByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        writeCount += 1;
      } else if (mode === 'reset-all') {
        batch.update(ref, {
          name: def.name.slice(0, VALIDATION_LIMITS.EXTENSION_NAME_MAX_LENGTH),
          description: def.description.slice(0, VALIDATION_LIMITS.EXTENSION_DESCRIPTION_MAX_LENGTH),
          category: def.category,
          enabled: def.enabled,
          sortOrder: def.sortOrder,
          settings: sanitizedSettings,
          updatedBy: bureaucrat.uid,
          updatedByName: actorName,
          updatedAt: serverTimestamp(),
        });
        writeCount += 1;
      }
    }

    if (writeCount > 0) {
      await batch.commit();
    }
    return writeCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'extensions');
  }
}
