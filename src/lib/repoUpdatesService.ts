export const WIKI_GITHUB_OWNER = 'WazzimaGiygg';
export const WIKI_GITHUB_REPO = 'WazzimaGiygg-Wiki-Maker';
export const WIKI_GITHUB_URL = `https://github.com/${WIKI_GITHUB_OWNER}/${WIKI_GITHUB_REPO}`;

const GITHUB_API_BASE = `https://api.github.com/repos/${WIKI_GITHUB_OWNER}/${WIKI_GITHUB_REPO}`;

export interface RepoMetadata {
  fullName: string;
  description: string | null;
  htmlUrl: string;
  defaultBranch: string;
  pushedAt: string;
  updatedAt: string;
  stargazersCount: number;
  forksCount: number;
  openIssuesCount: number;
}

export interface RepoBranch {
  name: string;
  commitSha: string;
  protected: boolean;
}

export interface RepoCommitSummary {
  sha: string;
  shortSha: string;
  title: string;
  body: string;
  authorName: string;
  authorLogin: string | null;
  authorAvatarUrl: string | null;
  authorHtmlUrl: string | null;
  dateIso: string;
  htmlUrl: string;
}

export interface RepoCommitFileChange {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
}

export interface RepoCommitDetail {
  sha: string;
  stats: {
    total: number;
    additions: number;
    deletions: number;
  };
  files: RepoCommitFileChange[];
}

export interface RepoRelease {
  id: number;
  tagName: string;
  name: string;
  body: string;
  prerelease: boolean;
  draft: boolean;
  publishedAt: string | null;
  createdAt: string;
  authorLogin: string | null;
  htmlUrl: string;
}

export interface RepoUpdatesSnapshot {
  repo: RepoMetadata;
  branches: RepoBranch[];
  selectedBranch: string;
  commits: RepoCommitSummary[];
  releases: RepoRelease[];
  fetchedAtIso: string;
  rateLimitRemaining: number | null;
}

export type SystemUpdateCategory = 'Sistema' | 'Estrutura';
export type SystemUpdateStatus = 'Publicado' | 'Rascunho';
export type SystemUpdateReportPeriod = '16/12/2026' | '14/12/2026' | '12/12/2026';

export const WIKI_UPDATE_ID_REGEX = /^WMK\.(E|C|\d{1,4})\.C\.(\d{4,6})\.7EA$/;

export interface ParsedWikiUpdateId {
  raw: string;
  project: 'WMK';
  scope: 'E' | 'C' | string;
  scopeLabel: string;
  channel: 'C';
  sequence: string;
  suffix: '7EA';
}

export function isValidWikiUpdateId(id: string): boolean {
  return WIKI_UPDATE_ID_REGEX.test(id.trim().toUpperCase());
}

export function parseWikiUpdateId(id: string): ParsedWikiUpdateId | null {
  const normalized = id.trim().toUpperCase();
  const match = WIKI_UPDATE_ID_REGEX.exec(normalized);
  if (!match) return null;
  const scope = match[1];
  const scopeLabel =
    scope === 'E'
      ? 'Estrutura'
      : scope === 'C'
      ? 'Sistema / Conteúdo'
      : `Sistema / Módulo ${scope}`;
  return {
    raw: normalized,
    project: 'WMK',
    scope,
    scopeLabel,
    channel: 'C',
    sequence: match[2],
    suffix: '7EA',
  };
}

export function formatWikiUpdateId(
  scope: 'E' | 'C' | number | string,
  sequence: number | string
): string {
  const scopeToken = String(scope).trim().toUpperCase() || 'C';
  const seqStr = String(sequence).trim().replace(/\D+/g, '') || '1000';
  return `WMK.${scopeToken}.C.${seqStr}.7EA`;
}

export interface SystemUpdateSupplementalPreset {
  updateId: string;
  presetType: '{{INFORMAÇÃO}}' | '{{FICHA}}';
  title: string;
  body: string;
}

export interface SystemUpdateReportMeta {
  periodId: SystemUpdateReportPeriod;
  title: string;
  period: string;
  projectLabel: string;
  generatedAtLabel: string;
  totalRecords: number;
  totalProjects: number;
  categoryDistribution: string;
}

export interface SystemUpdateRecord {
  order: number;
  id: string;
  periodId: SystemUpdateReportPeriod;
  projectTab: string;
  projectCode: string;
  description: string;
  category: SystemUpdateCategory;
  status: SystemUpdateStatus;
  registeredAtLabel: string;
  registeredAtIso: string;
  highlights: string[];
  supplementalPreset?: SystemUpdateSupplementalPreset;
}

export const SYSTEM_UPDATES_REPORTS: Record<
  SystemUpdateReportPeriod,
  SystemUpdateReportMeta
> = {
  '16/12/2026': {
    periodId: '16/12/2026',
    title: 'Central de Updates — Relatório de Atualizações',
    period: 'Dia 16/12/2026',
    projectLabel: 'WikiMaker (WMK)',
    generatedAtLabel: '16/12/2026, 14:08',
    totalRecords: 1,
    totalProjects: 1,
    categoryDistribution: 'Sistema: 1',
  },
  '14/12/2026': {
    periodId: '14/12/2026',
    title: 'Central de Updates — Relatório de Atualizações',
    period: 'Dia 14/12/2026',
    projectLabel: 'WikiMaker (WMK)',
    generatedAtLabel: '14/12/2026',
    totalRecords: 7,
    totalProjects: 1,
    categoryDistribution: 'Estrutura: 5 · Sistema: 2',
  },
  '12/12/2026': {
    periodId: '12/12/2026',
    title: 'Central de Updates — Relatório de Atualizações',
    period: 'Dia 12/12/2026',
    projectLabel: 'WikiMaker (WMK)',
    generatedAtLabel: '13/12/2026, 11:29',
    totalRecords: 2,
    totalProjects: 1,
    categoryDistribution: 'Sistema: 2',
  },
};

export const SYSTEM_UPDATES_REPORT_META = SYSTEM_UPDATES_REPORTS['16/12/2026'];

export const SYSTEM_UPDATES_SUPPLEMENTAL_PRESETS: SystemUpdateSupplementalPreset[] = [
  {
    updateId: 'WMK.E.C.1051.7EA',
    presetType: '{{INFORMAÇÃO}}',
    title: 'Informação: Implementação de novos IDS de update',
    body: 'Padronização oficial dos novos identificadores de atualização do projeto WikiMaker no formato WMK.<E|C>.C.<SEQ>.7EA, permitindo rastreabilidade direta entre alterações estruturais e de sistema.',
  },
  {
    updateId: 'WMK.E.C.1047.7EA',
    presetType: '{{FICHA}}',
    title: 'Ficha Técnica: Padrão de IDs de Update (WMK.<E|C>.C.<SEQ>.7EA)',
    body: 'Prefixo WMK (WikiMaker) · E = Estrutura / C = Sistema e Conteúdo · Canal C · Sequencial numérico (4 a 6 dígitos) · Sufixo 7EA. Aplicado na Central de Updates com parser, validador e formatação automática.',
  },
  {
    updateId: 'WMK.E.C.1045.7EA',
    presetType: '{{INFORMAÇÃO}}',
    title: 'Informação: Sincronização em tempo real no WikiMaker',
    body: 'Presença editorial ao vivo, indicadores de edição ativa na barra lateral e nos artigos, e alertas automáticos contra edição simultânea sincronizados em tempo real entre colaboradores.',
  },
];

export const WIKI_SYSTEM_UPDATES: SystemUpdateRecord[] = [
  {
    order: 1,
    id: 'WMK.10.C.1407.7EA',
    periodId: '16/12/2026',
    projectTab: 'WikiMaker',
    projectCode: 'WMK',
    description:
      'Classificar todos os arquivos JSON como arquivo texto, e as coleções como pastas, e adicionar um navegador de arquivos iguais ao que acontece em sistemas operacionais, no setor da administração, onde se faz o gerenciamento do banco de dados do Firebase',
    category: 'Sistema',
    status: 'Publicado',
    registeredAtLabel: '16/12/2026, 14:07',
    registeredAtIso: '2026-12-16T14:07:00-03:00',
    highlights: [
      'Classificação explícita de todas as coleções e subcoleções do Firestore como pastas (Pasta de Coleção / Subcoleção) e de todos os documentos e backups JSON como arquivos de texto (Arquivo de texto · text/plain).',
      'Novo Explorador de Arquivos estilo sistema operacional no painel administrativo de Gerenciamento do Banco de Dados Firebase, com árvore de pastas, barra de caminho interativa, histórico Voltar/Avançar/Acima, modos Detalhes e Ícones, ordenação, filtragem e barra de status.',
      'Visualizador integrado de arquivo texto para inspecionar documentos JSON com numeração de linhas, busca interna, cópia e download como .json ou .txt.',
    ],
  },
  {
    order: 2,
    id: 'WMK.E.C.1051.7EA',
    periodId: '14/12/2026',
    projectTab: 'WikiMaker',
    projectCode: 'WMK',
    description: 'Informação: Implementação de novos IDS de update',
    category: 'Sistema',
    status: 'Publicado',
    registeredAtLabel: '14/12/2026',
    registeredAtIso: '2026-12-14T10:51:00-03:00',
    highlights: [
      'Adoção do novo esquema de identificação estruturada WMK.<E|C>.C.<SEQ>.7EA na Central de Updates.',
      'Integração de pré-definição {{INFORMAÇÃO}} vinculada ao registro oficial de implementação dos novos IDs.',
    ],
    supplementalPreset: SYSTEM_UPDATES_SUPPLEMENTAL_PRESETS[0],
  },
  {
    order: 3,
    id: 'WMK.E.C.1050.7EA',
    periodId: '14/12/2026',
    projectTab: 'WikiMaker',
    projectCode: 'WMK',
    description:
      'Citação de usuários via caractere especial @ com autocomplete e alerta contra citação de usuários bloqueados',
    category: 'Estrutura',
    status: 'Publicado',
    registeredAtLabel: '14/12/2026',
    registeredAtIso: '2026-12-14T10:50:00-03:00',
    highlights: [
      'Suporte ao caractere especial @ no editor principal, edição rápida e comentários de discussão com menu de autocompletar.',
      'Conversão automática de @mencoes em links clicáveis para a página pessoal do colaborador.',
      'Aviso automático ao mencionar um usuário bloqueado para evitar iniciar discussões contra quem não pode responder.',
    ],
  },
  {
    order: 4,
    id: 'WMK.E.C.1049.7EA',
    periodId: '14/12/2026',
    projectTab: 'WikiMaker',
    projectCode: 'WMK',
    description:
      'Aviso ao alterar página pessoal ou de discussão de usuário bloqueado proibindo citar usuários bloqueados',
    category: 'Estrutura',
    status: 'Publicado',
    registeredAtLabel: '14/12/2026',
    registeredAtIso: '2026-12-14T10:49:00-03:00',
    highlights: [
      'Detecção automática de páginas pessoais e páginas de discussão pertencentes a colaboradores bloqueados.',
      'Exibição de aviso explícito proibindo citar usuários bloqueados para prevenir assédio contra contas sem direito de resposta.',
    ],
  },
  {
    order: 5,
    id: 'WMK.E.C.104853.7EA',
    periodId: '14/12/2026',
    projectTab: 'WikiMaker',
    projectCode: 'WMK',
    description: 'Aviso de edição em página protegida antes e durante alterações editoriais',
    category: 'Estrutura',
    status: 'Publicado',
    registeredAtLabel: '14/12/2026',
    registeredAtIso: '2026-12-14T10:48:53-03:00',
    highlights: [
      'Exibição de alerta de proteção editorial ao visualizar ou iniciar a edição de páginas bloqueadas ou certificadas.',
      'Orientação para revisão rigorosa e registro claro de resumo antes da publicação.',
    ],
  },
  {
    order: 6,
    id: 'WMK.E.C.1048.7EA',
    periodId: '14/12/2026',
    projectTab: 'WikiMaker',
    projectCode: 'WMK',
    description:
      'Aviso padrão na criação de nova página permitindo retornar e descartar alterações em caso de clique por engano',
    category: 'Estrutura',
    status: 'Publicado',
    registeredAtLabel: '14/12/2026',
    registeredAtIso: '2026-12-14T10:48:00-03:00',
    highlights: [
      'Inserção do aviso padrão na tela e no editor de criação: "Se você clicou nesta página por engano, pode retornar para que as alterações sejam descartadas."',
      'Botão direto "Retornar e descartar alterações" que limpa o rascunho em criação e restaura a página anterior.',
    ],
  },
  {
    order: 7,
    id: 'WMK.E.C.1047.7EA',
    periodId: '14/12/2026',
    projectTab: 'WikiMaker',
    projectCode: 'WMK',
    description: 'Formalização do esquema padrão e helpers para IDs WMK.<E|C>.C.<SEQ>.7EA',
    category: 'Estrutura',
    status: 'Publicado',
    registeredAtLabel: '14/12/2026',
    registeredAtIso: '2026-12-14T10:47:00-03:00',
    highlights: [
      'Validador (isValidWikiUpdateId), parser estrutural (parseWikiUpdateId) e formatador (formatWikiUpdateId) para o padrão oficial.',
      'Filtros por período e categoria na Central de Updates com detalhamento por identificador e pré-definição {{FICHA}}.',
    ],
    supplementalPreset: SYSTEM_UPDATES_SUPPLEMENTAL_PRESETS[1],
  },
  {
    order: 8,
    id: 'WMK.E.C.1045.7EA',
    periodId: '14/12/2026',
    projectTab: 'WikiMaker',
    projectCode: 'WMK',
    description:
      'Recurso sincronizado em tempo real no WikiMaker com presença editorial ao vivo e alerta de edição simultânea',
    category: 'Sistema',
    status: 'Publicado',
    registeredAtLabel: '14/12/2026',
    registeredAtIso: '2026-12-14T10:45:00-03:00',
    highlights: [
      'Presença editorial sincronizada em tempo real via Firestore (onSnapshot) combinada com canal instantâneo entre abas (BroadcastChannel).',
      'Exibição de colaboradores ativos na barra lateral, no cabeçalho do artigo e aviso de edição simultânea dentro dos editores.',
    ],
    supplementalPreset: SYSTEM_UPDATES_SUPPLEMENTAL_PRESETS[2],
  },
  {
    order: 9,
    id: 'WMK.C.C.2148.7EA',
    periodId: '12/12/2026',
    projectTab: 'WikiMaker',
    projectCode: 'WMK',
    description: 'Implementação de mais infobox ainda não cadastrados',
    category: 'Sistema',
    status: 'Publicado',
    registeredAtLabel: '12/12/2026, 21:53',
    registeredAtIso: '2026-12-12T21:53:00-03:00',
    highlights: [
      'Novos tipos visuais e presets no Construtor de Infobox: event, media, species, science, vehicle e software (com suporte em renderização, modal e exportação PDF).',
      'Cadastro de 34 novos infoboxes enciclopédicos na engine de predefinições (Batch 21), incluindo bancos de dados, navegadores, modelos de IA, redes sociais, apps móveis, serviços de streaming, dinossauros, fósseis, mamíferos, aves, plantas, satélites naturais, compostos químicos, teoremas, grandezas físicas, pandemias, Jogos Olímpicos, autódromos, florestas, vulcões, lagos, bibliotecas, agências governamentais, sindicatos, editoras, constituições, juízes, diplomatas, personagens de HQ, episódios de TV, séries de jogos, gêneros musicais, motocicletas e veículos militares.',
      'Mapeamento semântico completo de aliases em português e inglês na resolução automática de tokens de infobox.',
    ],
  },
  {
    order: 10,
    id: 'WMK.C.C.2144.7EA',
    periodId: '12/12/2026',
    projectTab: 'WikiMaker',
    projectCode: 'WMK',
    description: 'Amadurecimento na segurança da Wiki',
    category: 'Sistema',
    status: 'Publicado',
    registeredAtLabel: '12/12/2026, 21:50',
    registeredAtIso: '2026-12-12T21:50:00-03:00',
    highlights: [
      'Sanitização estrita de URLs e imagens em Markdown, infoboxes, blocos de predefinição e referências bibliográficas via allowlist de protocolos seguros e bloqueio de payloads SVG/script.',
      'Fortalecimento dos cabeçalhos HTTP no servidor (CSP com base-uri/object-src, Permissions-Policy, Cross-Origin-Opener-Policy, Origin-Agent-Cluster, X-Permitted-Cross-Domain-Policies e HSTS).',
      'Limitação de taxa por IP (HTTP 429) e validação de corpo JSON nas rotas administrativas /api/popular-english-articles e /api/import-article, além de pré-validação estrutural de JWT antes da consulta ao Identity Toolkit.',
    ],
  },
];

interface GitHubRepoApiResponse {
  full_name: string;
  description: string | null;
  html_url: string;
  default_branch: string;
  pushed_at: string;
  updated_at: string;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
}

interface GitHubBranchApiResponse {
  name: string;
  commit: { sha: string };
  protected: boolean;
}

interface GitHubCommitApiResponse {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: {
      name?: string;
      date?: string;
    } | null;
    committer: {
      name?: string;
      date?: string;
    } | null;
  };
  author: {
    login?: string;
    avatar_url?: string;
    html_url?: string;
  } | null;
}

interface GitHubCommitDetailApiResponse extends GitHubCommitApiResponse {
  stats?: {
    total?: number;
    additions?: number;
    deletions?: number;
  };
  files?: Array<{
    filename: string;
    status: string;
    additions: number;
    deletions: number;
    changes: number;
  }>;
}

interface GitHubReleaseApiResponse {
  id: number;
  tag_name: string;
  name: string | null;
  body: string | null;
  prerelease: boolean;
  draft: boolean;
  published_at: string | null;
  created_at: string;
  html_url: string;
  author: {
    login?: string;
  } | null;
}

export class GitHubUpdatesError extends Error {
  readonly status: number;
  readonly isRateLimited: boolean;
  readonly resetAtIso: string | null;

  constructor(
    message: string,
    status: number,
    isRateLimited = false,
    resetAtIso: string | null = null
  ) {
    super(message);
    this.name = 'GitHubUpdatesError';
    this.status = status;
    this.isRateLimited = isRateLimited;
    this.resetAtIso = resetAtIso;
  }
}

async function fetchGitHubJson<T>(
  url: string
): Promise<{ data: T; rateLimitRemaining: number | null }> {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 12_000);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new GitHubUpdatesError('GitHub API request timed out after 12 seconds.', 504);
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }

  const remainingHeader = response.headers.get('X-RateLimit-Remaining');
  const rateLimitRemaining =
    remainingHeader !== null && remainingHeader !== ''
      ? Number.parseInt(remainingHeader, 10)
      : null;

  if (!response.ok) {
    const resetHeader = response.headers.get('X-RateLimit-Reset');
    const resetEpoch =
      resetHeader && /^\d+$/.test(resetHeader)
        ? Number.parseInt(resetHeader, 10) * 1000
        : null;
    const resetAtIso = resetEpoch ? new Date(resetEpoch).toISOString() : null;
    const isRateLimited =
      response.status === 429 ||
      (response.status === 403 && rateLimitRemaining === 0);

    let apiMessage = '';
    try {
      const payload = (await response.json()) as { message?: string };
      apiMessage = payload?.message ?? '';
    } catch {
      apiMessage = '';
    }

    if (isRateLimited) {
      throw new GitHubUpdatesError(
        'Anonymous GitHub API rate limit temporarily reached.',
        response.status,
        true,
        resetAtIso
      );
    }

    throw new GitHubUpdatesError(
      apiMessage
        ? `Failed to query GitHub (${response.status}): ${apiMessage}`
        : `Failed to query GitHub repository (HTTP ${response.status}).`,
      response.status,
      false,
      resetAtIso
    );
  }

  const data = (await response.json()) as T;
  return {
    data,
    rateLimitRemaining:
      rateLimitRemaining !== null && !Number.isNaN(rateLimitRemaining)
        ? rateLimitRemaining
        : null,
  };
}

function splitCommitMessage(rawMessage: string): { title: string; body: string } {
  const normalized = (rawMessage || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { title: '(No commit message)', body: '' };
  }
  const firstBreak = normalized.indexOf('\n');
  if (firstBreak === -1) {
    return { title: normalized, body: '' };
  }
  return {
    title: normalized.slice(0, firstBreak).trim(),
    body: normalized.slice(firstBreak + 1).trim(),
  };
}

function mapCommitSummary(item: GitHubCommitApiResponse): RepoCommitSummary {
  const { title, body } = splitCommitMessage(item.commit?.message ?? '');
  const dateIso =
    item.commit?.author?.date ||
    item.commit?.committer?.date ||
    new Date().toISOString();

  return {
    sha: item.sha,
    shortSha: item.sha.slice(0, 7),
    title,
    body,
    authorName: item.commit?.author?.name || item.author?.login || 'Contributor',
    authorLogin: item.author?.login ?? null,
    authorAvatarUrl: item.author?.avatar_url ?? null,
    authorHtmlUrl: item.author?.html_url ?? null,
    dateIso,
    htmlUrl: item.html_url,
  };
}

/**
 * Fetches repository metadata, branches, latest commits for the chosen branch,
 * and published releases directly from GitHub's public REST API.
 */
export async function fetchRepoUpdatesSnapshot(
  preferredBranch?: string
): Promise<RepoUpdatesSnapshot> {
  const repoResult = await fetchGitHubJson<GitHubRepoApiResponse>(GITHUB_API_BASE);
  const repoData = repoResult.data;
  const targetBranch = (preferredBranch || repoData.default_branch || 'main').trim();

  const [branchesResult, commitsResult, releasesResult] = await Promise.all([
    fetchGitHubJson<GitHubBranchApiResponse[]>(`${GITHUB_API_BASE}/branches?per_page=20`).catch(
      () => ({
        data: [{ name: targetBranch, commit: { sha: '' }, protected: false }],
        rateLimitRemaining: repoResult.rateLimitRemaining,
      })
    ),
    fetchGitHubJson<GitHubCommitApiResponse[]>(
      `${GITHUB_API_BASE}/commits?sha=${encodeURIComponent(targetBranch)}&per_page=25`
    ),
    fetchGitHubJson<GitHubReleaseApiResponse[]>(
      `${GITHUB_API_BASE}/releases?per_page=10`
    ).catch(() => ({
      data: [] as GitHubReleaseApiResponse[],
      rateLimitRemaining: null,
    })),
  ]);

  const repo: RepoMetadata = {
    fullName: repoData.full_name,
    description: repoData.description,
    htmlUrl: repoData.html_url || WIKI_GITHUB_URL,
    defaultBranch: repoData.default_branch || 'main',
    pushedAt: repoData.pushed_at,
    updatedAt: repoData.updated_at,
    stargazersCount: repoData.stargazers_count ?? 0,
    forksCount: repoData.forks_count ?? 0,
    openIssuesCount: repoData.open_issues_count ?? 0,
  };

  const branches: RepoBranch[] = (branchesResult.data ?? []).map((b) => ({
    name: b.name,
    commitSha: b.commit?.sha ?? '',
    protected: Boolean(b.protected),
  }));

  const commits = (commitsResult.data ?? []).map(mapCommitSummary);

  const releases: RepoRelease[] = (releasesResult.data ?? [])
    .filter((r) => !r.draft)
    .map((r) => ({
      id: r.id,
      tagName: r.tag_name,
      name: r.name?.trim() || r.tag_name,
      body: (r.body ?? '').trim(),
      prerelease: Boolean(r.prerelease),
      draft: Boolean(r.draft),
      publishedAt: r.published_at ?? null,
      createdAt: r.created_at,
      authorLogin: r.author?.login ?? null,
      htmlUrl: r.html_url,
    }));

  return {
    repo,
    branches,
    selectedBranch: targetBranch,
    commits,
    releases,
    fetchedAtIso: new Date().toISOString(),
    rateLimitRemaining: commitsResult.rateLimitRemaining ?? repoResult.rateLimitRemaining,
  };
}

/**
 * Loads per-file diff statistics for a specific commit SHA.
 */
export async function fetchRepoCommitDetail(sha: string): Promise<RepoCommitDetail> {
  const { data } = await fetchGitHubJson<GitHubCommitDetailApiResponse>(
    `${GITHUB_API_BASE}/commits/${encodeURIComponent(sha)}`
  );

  return {
    sha: data.sha,
    stats: {
      total: data.stats?.total ?? 0,
      additions: data.stats?.additions ?? 0,
      deletions: data.stats?.deletions ?? 0,
    },
    files: (data.files ?? []).map((f) => ({
      filename: f.filename,
      status: f.status,
      additions: f.additions ?? 0,
      deletions: f.deletions ?? 0,
      changes: f.changes ?? 0,
    })),
  };
}

export function formatIsoRelativePt(isoDate: string | null | undefined): string {
  if (!isoDate) return 'now';
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return '—';

  const diffSec = Math.max(0, Math.floor((Date.now() - parsed) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;

  return new Date(parsed).toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatIsoAbsolutePt(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return '—';

  return new Date(parsed).toLocaleString('en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
