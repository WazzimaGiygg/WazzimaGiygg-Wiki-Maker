import type { BackupCollectionKey, SerializedBackupRecord } from './databaseBackupService';

export const TEXT_FILE_CLASSIFICATION = 'Arquivo de texto' as const;
export const TEXT_FILE_MIME_TYPE = 'text/plain;charset=utf-8' as const;
export const EDITABLE_APP_FILE_CLASSIFICATION = 'Arquivo de aplicação editável' as const;
export const EDITABLE_APP_MIME_TYPE = 'application/x-editable-app+json' as const;
export const FOLDER_COLLECTION_TYPE_LABEL = 'Pasta (Coleção)' as const;
export const FOLDER_SUBCOLLECTION_TYPE_LABEL = 'Pasta (Subcoleção)' as const;
export const FOLDER_DOCUMENT_TYPE_LABEL = 'Pasta (Documento)' as const;
export const FOLDER_ROOT_TYPE_LABEL = 'Pasta Raiz (Banco Firebase)' as const;
export const FOLDER_SYSTEM_TYPE_LABEL = 'Pasta Principal (Sistema)' as const;
export const FOLDER_EXTENSIONS_CONTAINER_TYPE_LABEL = 'Pasta de Extensões' as const;
export const FOLDER_EXTENSIONS_COLLECTION_TYPE_LABEL = 'Pasta das Extensões (Coleção)' as const;

export type OsFolderKind = 'root' | 'collection' | 'subcollection' | 'document-folder';
export type OsCollectionGroup =
  | 'core'
  | 'governance'
  | 'media'
  | 'bots'
  | 'subcollection'
  | 'system';
export type OsFileClassification =
  | typeof TEXT_FILE_CLASSIFICATION
  | typeof EDITABLE_APP_FILE_CLASSIFICATION;

export interface OsFolderNode {
  id: string;
  name: string;
  path: string;
  parentPath: string | null;
  kind: 'folder';
  folderKind: OsFolderKind;
  typeLabel: string;
  group: OsCollectionGroup;
  description: string;
  restricted?: boolean;
  restrictedReason?: string;
  childFolderPaths: string[];
  childFilePaths: string[];
  directItemCount: number;
  recursiveFileCount: number;
  totalSizeBytes: number;
  modifiedAtIso: string | null;
  backupCollectionKey?: BackupCollectionKey;
}

export interface OsTextFileNode {
  id: string;
  name: string;
  path: string;
  parentPath: string;
  kind: 'file';
  fileClassification: OsFileClassification;
  typeLabel: OsFileClassification;
  mimeType: string;
  originalExtension: '.json';
  documentId: string;
  firestorePath: string;
  summaryLabel: string;
  textContent: string;
  lineCount: number;
  sizeBytes: number;
  modifiedAtIso: string | null;
  subcollectionFolderPath?: string;
  isEditableApp?: boolean;
  extensionId?: string;
}

export type OsTreeEntry = OsFolderNode | OsTextFileNode;

export interface OsExplorerTree {
  folders: Record<string, OsFolderNode>;
  files: Record<string, OsTextFileNode>;
  rootCollectionOrder: string[];
  totalFolders: number;
  totalTextFiles: number;
  totalBytes: number;
  generatedAtIso: string;
}

export interface ExtraExplorerCollections {
  live_presence?: SerializedBackupRecord[];
  governance_bots?: SerializedBackupRecord[];
  governance_bot_findings?: SerializedBackupRecord[];
  admin_incidents?: SerializedBackupRecord[];
  admin_policies?: SerializedBackupRecord[];
  admin_audit_logs?: SerializedBackupRecord[];
  admin_watchlists?: SerializedBackupRecord[];
  admin_internal_tasks?: SerializedBackupRecord[];
  admin_system_snapshots?: SerializedBackupRecord[];
}

export interface BuildFirebaseFileSystemInput {
  datasets: Partial<Record<BackupCollectionKey, SerializedBackupRecord[]>>;
  extraCollections?: ExtraExplorerCollections;
  isBureaucrat: boolean;
  siteTitle?: string;
  generatedAtIso?: string;
}

interface CollectionFolderBlueprint {
  name: string;
  group: OsCollectionGroup;
  description: string;
  backupCollectionKey?: BackupCollectionKey;
  bureaucratOnly?: boolean;
}

const TOP_LEVEL_COLLECTION_BLUEPRINTS: CollectionFolderBlueprint[] = [
  {
    name: 'pages',
    group: 'core',
    description: 'Artigos públicos, privados, predefinições, categorias e páginas de discussão.',
    backupCollectionKey: 'pages',
  },
  {
    name: 'collaborators',
    group: 'core',
    description: 'Perfis públicos de colaboradores, páginas pessoais e subpastas de atividade.',
    backupCollectionKey: 'collaborators',
  },
  {
    name: 'users',
    group: 'governance',
    description: 'Contas isoladas de usuários (/users/{uid}/private/info.json).',
    backupCollectionKey: 'user_private',
  },
  {
    name: 'wiki_media',
    group: 'media',
    description: 'Metadados e URLs de imagens enviadas para a Wiki.',
    backupCollectionKey: 'wiki_media',
  },
  {
    name: 'admins',
    group: 'governance',
    description: 'Atribuições de cargos de Administrador e Burocrata.',
    backupCollectionKey: 'admins',
  },
  {
    name: 'blocked_users',
    group: 'governance',
    description: 'Contas bloqueadas e justificativas de moderação.',
    backupCollectionKey: 'blocked_users',
  },
  {
    name: 'account_verifications',
    group: 'governance',
    description: 'Solicitações de verificação, selos de confiança e registros SPI.',
    backupCollectionKey: 'account_verifications',
  },
  {
    name: 'sockpuppet_cases',
    group: 'governance',
    description: 'Dossiês de investigação de contas múltiplas (SPI).',
    backupCollectionKey: 'sockpuppet_cases',
  },
  {
    name: 'lgpd_requests',
    group: 'governance',
    description: 'Fila de solicitações LGPD de titulares de dados.',
    backupCollectionKey: 'lgpd_requests',
  },
  {
    name: 'lgpd_logs',
    group: 'governance',
    description: 'Trilha imutável de auditoria e anonimização LGPD.',
    backupCollectionKey: 'lgpd_logs',
  },
  {
    name: 'admin_discussions',
    group: 'governance',
    description: 'Tópicos internos de discussão da equipe administrativa.',
    backupCollectionKey: 'admin_discussions',
  },
  {
    name: 'admin_notifications',
    group: 'governance',
    description: 'Alertas operacionais destinados a administradores e burocratas.',
    backupCollectionKey: 'admin_notifications',
  },
  {
    name: 'live_presence',
    group: 'governance',
    description: 'Presença editorial sincronizada em tempo real.',
  },
  {
    name: 'governance_bots',
    group: 'bots',
    description: 'Configurações dos bots de verificação e auditoria automática.',
    bureaucratOnly: true,
  },
  {
    name: 'governance_bot_findings',
    group: 'bots',
    description: 'Achados e irregularidades sinalizados pelos bots de auditoria.',
    bureaucratOnly: true,
  },
  {
    name: 'admin_incidents',
    group: 'governance',
    description: 'Incidentes internos da equipe administrativa (com subcoleções /timeline e /evidence).',
  },
  {
    name: 'admin_policies',
    group: 'governance',
    description: 'Políticas e diretrizes internas de governança (com subcoleção /revisions).',
  },
  {
    name: 'admin_audit_logs',
    group: 'governance',
    description: 'Trilha imutável de auditoria operacional exclusiva de administradores e burocratas.',
  },
  {
    name: 'admin_watchlists',
    group: 'governance',
    description: 'Alvos internos em monitoramento de risco (com subcoleção /notes).',
  },
  {
    name: 'admin_internal_tasks',
    group: 'governance',
    description: 'Fila privada de tarefas e pendências operacionais do staff.',
  },
  {
    name: 'admin_system_snapshots',
    group: 'governance',
    description: 'Snapshots históricos de métricas e estado do sistema (exclusivo de burocratas).',
    bureaucratOnly: true,
  },
];

export function normalizeExplorerPath(rawPath: string): string {
  const trimmed = (rawPath || '/').trim().replace(/\\/g, '/');
  if (!trimmed || trimmed === '/') return '/';
  const clean = trimmed.replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '');
  return clean ? `/${clean}` : '/';
}

export function getParentFolderPath(path: string): string | null {
  const norm = normalizeExplorerPath(path);
  if (norm === '/') return null;
  const idx = norm.lastIndexOf('/');
  if (idx <= 0) return '/';
  return norm.slice(0, idx);
}

export function getBreadcrumbSegments(
  path: string
): Array<{ label: string; path: string }> {
  const norm = normalizeExplorerPath(path);
  const crumbs: Array<{ label: string; path: string }> = [
    { label: 'Banco Firebase', path: '/' },
  ];
  if (norm === '/') return crumbs;

  const parts = norm.slice(1).split('/').filter(Boolean);
  let acc = '';
  for (const part of parts) {
    acc += `/${part}`;
    crumbs.push({ label: part, path: acc });
  }
  return crumbs;
}

export function formatFileByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function measureUtf8Bytes(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

export function extractTimestampIso(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.__firestoreTimestamp === 'string') {
      const parsed = Date.parse(obj.__firestoreTimestamp);
      return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      const millis =
        obj.seconds * 1000 +
        (typeof obj.nanoseconds === 'number' ? Math.floor(obj.nanoseconds / 1_000_000) : 0);
      return new Date(millis).toISOString();
    }
  }
  return null;
}

export function extractRecordModifiedIso(record: SerializedBackupRecord): string | null {
  const data = record.data || {};
  const candidates = [
    data.updatedAt,
    data.lastActivityAt,
    data.lastRunAt,
    data.detectedAt,
    data.verifiedAt,
    data.readAt,
    data.createdAt,
    data.requestedAt,
    data.lastSignInAt,
  ];
  for (const candidate of candidates) {
    const iso = extractTimestampIso(candidate);
    if (iso) return iso;
  }
  return null;
}

export function extractRecordSummaryLabel(
  folderScope: string,
  record: SerializedBackupRecord
): string {
  const data = record.data || {};
  const str = (v: unknown): string => (typeof v === 'string' && v.trim() ? v.trim() : '');

  if (folderScope === 'pages') return str(data.title) || record.id;
  if (folderScope === 'collaborators') return str(data.displayName) || record.id;
  if (folderScope === 'users') return str(data.email) || record.id;
  if (folderScope === 'admins') return `${str(data.role) || 'admin'} (${record.id})`;
  if (folderScope === 'blocked_users') return str(data.displayName) || record.id;
  if (folderScope === 'wiki_media') return str(data.fileName) || record.id;
  if (folderScope === 'extensions') return str(data.name) || record.id;
  if (folderScope === 'admin_discussions') return str(data.title) || record.id;
  if (folderScope === 'admin_notifications') return str(data.title) || record.id;
  if (folderScope === 'sockpuppet_cases') return str(data.title) || record.id;
  if (folderScope === 'account_verifications') {
    const name = str(data.displayName) || record.id;
    const status = str(data.status);
    return status ? `${name} · ${status}` : name;
  }
  if (folderScope === 'lgpd_requests') {
    return `${str(data.requesterName) || record.id} (${str(data.requestType) || 'request'})`;
  }
  if (folderScope === 'lgpd_logs') {
    return `${str(data.mode) || 'audit'} · ${str(data.targetUid) || record.id}`;
  }
  if (folderScope === 'live_presence') {
    return `${str(data.displayName) || record.id} · ${str(data.activity) || 'active'}`;
  }
  if (folderScope === 'governance_bots') {
    return str(data.name) || record.id;
  }
  if (folderScope === 'governance_bot_findings') {
    return str(data.title) || record.id;
  }
  if (folderScope === 'admin_incidents') {
    const sev = str(data.severity);
    const title = str(data.title) || record.id;
    return sev ? `[${sev}] ${title}` : title;
  }
  if (folderScope === 'admin_policies') {
    const v = typeof data.version === 'number' ? `v${data.version} · ` : '';
    return `${v}${str(data.title) || record.id}`;
  }
  if (folderScope === 'admin_audit_logs') {
    return `${str(data.action) || 'log'} · ${str(data.actorName) || record.id}`;
  }
  if (folderScope === 'admin_watchlists') {
    return `${str(data.targetKind) || 'target'}: ${str(data.targetValue) || record.id}`;
  }
  if (folderScope === 'admin_internal_tasks') {
    return `${str(data.priority) || 'medium'} · ${str(data.title) || record.id}`;
  }
  if (folderScope === 'admin_system_snapshots') {
    return str(data.label) || record.id;
  }
  if (folderScope === 'revisions') {
    return `v${typeof data.version === 'number' ? data.version : '?'} · ${str(data.editorName) || 'editor'}`;
  }
  if (folderScope === 'comments' || folderScope === 'posts') {
    return str(data.authorName) || record.id;
  }
  if (folderScope === 'ratings') {
    return `${str(data.userName) || record.id} (${typeof data.score === 'number' ? data.score : '?'}★)`;
  }
  if (folderScope === 'edits') {
    return str(data.pageTitle) || str(data.pageSlug) || record.id;
  }
  if (folderScope === 'watchlist') {
    return str(data.pageTitle) || record.id;
  }
  if (folderScope === 'notifications') {
    return str(data.title) || record.id;
  }
  return str(data.title) || str(data.name) || record.id;
}

function serializeRecordAsPlainText(
  record: SerializedBackupRecord,
  classification: OsFileClassification = TEXT_FILE_CLASSIFICATION,
  mimeType: string = TEXT_FILE_MIME_TYPE
): string {
  const payload = {
    classification,
    mimeType,
    id: record.id,
    path: record.path,
    ...(record.parentIds ? { parentIds: record.parentIds } : {}),
    data: record.data,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

function pickLatestIso(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a >= b ? a : b;
}

function groupByParentId(
  records: SerializedBackupRecord[],
  parentKey: 'slug' | 'userId' | 'threadId'
): Map<string, SerializedBackupRecord[]> {
  const grouped = new Map<string, SerializedBackupRecord[]>();
  for (const rec of records) {
    const fallbackSegment = rec.path.split('/')[1] ?? '';
    const parentId = rec.parentIds?.[parentKey] || fallbackSegment;
    if (!parentId) continue;
    const list = grouped.get(parentId);
    if (list) {
      list.push(rec);
    } else {
      grouped.set(parentId, [rec]);
    }
  }
  return grouped;
}

/**
 * Builds an OS-style virtual filesystem representation of the Firestore database:
 * - Every Firestore collection / subcollection is classified as a Folder ("Pasta").
 * - Every JSON document / manifest is classified as a Text File ("Arquivo de texto").
 */
export function buildFirebaseFileSystem(
  input: BuildFirebaseFileSystemInput
): OsExplorerTree {
  const { datasets, extraCollections, isBureaucrat, siteTitle } = input;
  const generatedAtIso = input.generatedAtIso || new Date().toISOString();

  const folders: Record<string, OsFolderNode> = {};
  const files: Record<string, OsTextFileNode> = {};

  const createFolder = (params: {
    path: string;
    name: string;
    folderKind: OsFolderKind;
    typeLabel: string;
    group: OsCollectionGroup;
    description: string;
    backupCollectionKey?: BackupCollectionKey;
    restricted?: boolean;
    restrictedReason?: string;
  }): OsFolderNode => {
    const normPath = normalizeExplorerPath(params.path);
    const existing = folders[normPath];
    if (existing) return existing;

    const parentPath = getParentFolderPath(normPath);
    const node: OsFolderNode = {
      id: normPath,
      name: params.name,
      path: normPath,
      parentPath,
      kind: 'folder',
      folderKind: params.folderKind,
      typeLabel: params.typeLabel,
      group: params.group,
      description: params.description,
      restricted: params.restricted,
      restrictedReason: params.restrictedReason,
      childFolderPaths: [],
      childFilePaths: [],
      directItemCount: 0,
      recursiveFileCount: 0,
      totalSizeBytes: 0,
      modifiedAtIso: null,
      backupCollectionKey: params.backupCollectionKey,
    };
    folders[normPath] = node;

    if (parentPath && folders[parentPath] && !folders[parentPath].childFolderPaths.includes(normPath)) {
      folders[parentPath].childFolderPaths.push(normPath);
    }
    return node;
  };

  const createTextFile = (params: {
    parentPath: string;
    fileName: string;
    documentId: string;
    firestorePath: string;
    summaryLabel: string;
    textContent: string;
    modifiedAtIso: string | null;
    subcollectionFolderPath?: string;
    fileClassification?: OsFileClassification;
    mimeType?: string;
    isEditableApp?: boolean;
    extensionId?: string;
  }): OsTextFileNode => {
    const cleanParent = normalizeExplorerPath(params.parentPath);
    const filePath =
      cleanParent === '/' ? `/${params.fileName}` : `${cleanParent}/${params.fileName}`;
    const sizeBytes = measureUtf8Bytes(params.textContent);
    const lineCount = params.textContent.split('\n').length;
    const classification = params.fileClassification ?? TEXT_FILE_CLASSIFICATION;
    const mimeType = params.mimeType ?? TEXT_FILE_MIME_TYPE;

    const fileNode: OsTextFileNode = {
      id: filePath,
      name: params.fileName,
      path: filePath,
      parentPath: cleanParent,
      kind: 'file',
      fileClassification: classification,
      typeLabel: classification,
      mimeType,
      originalExtension: '.json',
      documentId: params.documentId,
      firestorePath: params.firestorePath,
      summaryLabel: params.summaryLabel,
      textContent: params.textContent,
      lineCount,
      sizeBytes,
      modifiedAtIso: params.modifiedAtIso,
      subcollectionFolderPath: params.subcollectionFolderPath,
      isEditableApp: params.isEditableApp,
      extensionId: params.extensionId,
    };

    files[filePath] = fileNode;
    const parentFolder = folders[cleanParent];
    if (parentFolder && !parentFolder.childFilePaths.includes(filePath)) {
      parentFolder.childFilePaths.push(filePath);
    }
    return fileNode;
  };

  // Root folder "/"
  createFolder({
    path: '/',
    name: 'Banco Firebase',
    folderKind: 'root',
    typeLabel: FOLDER_ROOT_TYPE_LABEL,
    group: 'core',
    description:
      'Diretório raiz do banco de dados Firestore organizado em pastas, arquivos de texto e arquivos de aplicações editáveis.',
  });

  // Top-level collection folders
  const rootCollectionOrder: string[] = [];
  for (const bp of TOP_LEVEL_COLLECTION_BLUEPRINTS) {
    const folderPath = `/${bp.name}`;
    rootCollectionOrder.push(folderPath);
    const restricted = Boolean(bp.bureaucratOnly && !isBureaucrat);
    createFolder({
      path: folderPath,
      name: bp.name,
      folderKind: 'collection',
      typeLabel: FOLDER_COLLECTION_TYPE_LABEL,
      group: bp.group,
      description: bp.description,
      backupCollectionKey: bp.backupCollectionKey,
      restricted,
      restrictedReason: restricted
        ? 'Pasta protegida por regras de segurança do Firestore: acesso exclusivo de contas Burocratas.'
        : undefined,
    });
  }

  // Main system hierarchy: /sistema -> /sistema/extensoes -> /sistema/extensoes/extensions
  rootCollectionOrder.push('/sistema');
  createFolder({
    path: '/sistema',
    name: 'sistema',
    folderKind: 'collection',
    typeLabel: FOLDER_SYSTEM_TYPE_LABEL,
    group: 'system',
    description: 'Pasta principal do sistema contendo a pasta de extensões da Wiki.',
  });
  createFolder({
    path: '/sistema/extensoes',
    name: 'extensoes',
    folderKind: 'subcollection',
    typeLabel: FOLDER_EXTENSIONS_CONTAINER_TYPE_LABEL,
    group: 'system',
    description: 'Pasta de extensões dentro do diretório principal sistema.',
  });
  createFolder({
    path: '/sistema/extensoes/extensions',
    name: 'extensions',
    folderKind: 'collection',
    typeLabel: FOLDER_EXTENSIONS_COLLECTION_TYPE_LABEL,
    group: 'system',
    description:
      'Pasta das extensões do Wiki-site (todos os arquivos classificados como arquivos de aplicações editáveis).',
    backupCollectionKey: 'extensions',
  });

  // Index subcollections by parent document ID
  const pageRevsBySlug = groupByParentId(datasets.page_revisions ?? [], 'slug');
  const pageCommentsBySlug = groupByParentId(datasets.page_comments ?? [], 'slug');
  const pageRatingsBySlug = groupByParentId(datasets.page_ratings ?? [], 'slug');

  const collabEditsByUid = groupByParentId(datasets.collaborator_edits ?? [], 'userId');
  const collabWatchByUid = groupByParentId(datasets.collaborator_watchlist ?? [], 'userId');
  const collabNotifsByUid = groupByParentId(datasets.collaborator_notifications ?? [], 'userId');

  const postsByThreadId = groupByParentId(datasets.admin_discussion_posts ?? [], 'threadId');
  const privateByUid = groupByParentId(datasets.user_private ?? [], 'userId');

  // Helper to populate simple top-level collections
  const populateFlatCollection = (
    collectionName: string,
    records: SerializedBackupRecord[],
    options?: {
      targetPath?: string;
      fileClassification?: OsFileClassification;
      mimeType?: string;
      isEditableApp?: boolean;
    }
  ) => {
    const parentPath = options?.targetPath ?? `/${collectionName}`;
    const classification = options?.fileClassification ?? TEXT_FILE_CLASSIFICATION;
    const mimeType = options?.mimeType ?? TEXT_FILE_MIME_TYPE;
    const sorted = [...records].sort((a, b) => a.id.localeCompare(b.id, 'en-US'));
    for (const rec of sorted) {
      createTextFile({
        parentPath,
        fileName: `${rec.id}.json`,
        documentId: rec.id,
        firestorePath: rec.path,
        summaryLabel: extractRecordSummaryLabel(collectionName, rec),
        textContent: serializeRecordAsPlainText(rec, classification, mimeType),
        modifiedAtIso: extractRecordModifiedIso(rec),
        fileClassification: classification,
        mimeType,
        isEditableApp: options?.isEditableApp,
        extensionId: options?.isEditableApp ? rec.id : undefined,
      });
    }
  };

  // 1. Pages (+ optional <slug>/{revisions, comments, ratings} folders)
  const pageRecords = [...(datasets.pages ?? [])].sort((a, b) =>
    a.id.localeCompare(b.id, 'en-US')
  );
  const handledPageSlugs = new Set<string>();

  const attachPageSubfolders = (slug: string): string | undefined => {
    const revs = pageRevsBySlug.get(slug) ?? [];
    const comments = pageCommentsBySlug.get(slug) ?? [];
    const ratings = pageRatingsBySlug.get(slug) ?? [];
    if (revs.length === 0 && comments.length === 0 && ratings.length === 0) {
      return undefined;
    }

    const docFolderPath = `/pages/${slug}`;
    createFolder({
      path: docFolderPath,
      name: slug,
      folderKind: 'document-folder',
      typeLabel: FOLDER_DOCUMENT_TYPE_LABEL,
      group: 'subcollection',
      description: `Subcoleções da página :${slug}`,
    });

    if (revs.length > 0) {
      const subPath = `${docFolderPath}/revisions`;
      createFolder({
        path: subPath,
        name: 'revisions',
        folderKind: 'subcollection',
        typeLabel: FOLDER_SUBCOLLECTION_TYPE_LABEL,
        group: 'subcollection',
        description: `Histórico de revisões da página :${slug}`,
        backupCollectionKey: 'page_revisions',
      });
      for (const r of [...revs].sort((a, b) => a.id.localeCompare(b.id, 'en-US'))) {
        createTextFile({
          parentPath: subPath,
          fileName: `${r.id}.json`,
          documentId: r.id,
          firestorePath: r.path,
          summaryLabel: extractRecordSummaryLabel('revisions', r),
          textContent: serializeRecordAsPlainText(r),
          modifiedAtIso: extractRecordModifiedIso(r),
        });
      }
    }

    if (comments.length > 0) {
      const subPath = `${docFolderPath}/comments`;
      createFolder({
        path: subPath,
        name: 'comments',
        folderKind: 'subcollection',
        typeLabel: FOLDER_SUBCOLLECTION_TYPE_LABEL,
        group: 'subcollection',
        description: `Comentários na página :${slug}`,
        backupCollectionKey: 'page_comments',
      });
      for (const c of [...comments].sort((a, b) => a.id.localeCompare(b.id, 'en-US'))) {
        createTextFile({
          parentPath: subPath,
          fileName: `${c.id}.json`,
          documentId: c.id,
          firestorePath: c.path,
          summaryLabel: extractRecordSummaryLabel('comments', c),
          textContent: serializeRecordAsPlainText(c),
          modifiedAtIso: extractRecordModifiedIso(c),
        });
      }
    }

    if (ratings.length > 0) {
      const subPath = `${docFolderPath}/ratings`;
      createFolder({
        path: subPath,
        name: 'ratings',
        folderKind: 'subcollection',
        typeLabel: FOLDER_SUBCOLLECTION_TYPE_LABEL,
        group: 'subcollection',
        description: `Avaliações da página :${slug}`,
        backupCollectionKey: 'page_ratings',
      });
      for (const rt of [...ratings].sort((a, b) => a.id.localeCompare(b.id, 'en-US'))) {
        createTextFile({
          parentPath: subPath,
          fileName: `${rt.id}.json`,
          documentId: rt.id,
          firestorePath: rt.path,
          summaryLabel: extractRecordSummaryLabel('ratings', rt),
          textContent: serializeRecordAsPlainText(rt),
          modifiedAtIso: extractRecordModifiedIso(rt),
        });
      }
    }

    return docFolderPath;
  };

  for (const page of pageRecords) {
    handledPageSlugs.add(page.id);
    const subFolder = attachPageSubfolders(page.id);
    createTextFile({
      parentPath: '/pages',
      fileName: `${page.id}.json`,
      documentId: page.id,
      firestorePath: page.path,
      summaryLabel: extractRecordSummaryLabel('pages', page),
      textContent: serializeRecordAsPlainText(page),
      modifiedAtIso: extractRecordModifiedIso(page),
      subcollectionFolderPath: subFolder,
    });
  }

  // Handle orphan page subcollections if any
  const allSubPageSlugs = new Set([
    ...pageRevsBySlug.keys(),
    ...pageCommentsBySlug.keys(),
    ...pageRatingsBySlug.keys(),
  ]);
  for (const orphanSlug of allSubPageSlugs) {
    if (!handledPageSlugs.has(orphanSlug)) {
      attachPageSubfolders(orphanSlug);
    }
  }

  // 2. Collaborators (+ edits, watchlist, notifications)
  const collabRecords = [...(datasets.collaborators ?? [])].sort((a, b) =>
    a.id.localeCompare(b.id, 'en-US')
  );
  const handledCollabUids = new Set<string>();

  const attachCollabSubfolders = (uid: string): string | undefined => {
    const edits = collabEditsByUid.get(uid) ?? [];
    const watch = collabWatchByUid.get(uid) ?? [];
    const notifs = collabNotifsByUid.get(uid) ?? [];
    if (edits.length === 0 && watch.length === 0 && notifs.length === 0) {
      return undefined;
    }

    const docFolderPath = `/collaborators/${uid}`;
    createFolder({
      path: docFolderPath,
      name: uid,
      folderKind: 'document-folder',
      typeLabel: FOLDER_DOCUMENT_TYPE_LABEL,
      group: 'subcollection',
      description: `Subcoleções do colaborador ${uid}`,
    });

    if (edits.length > 0) {
      const subPath = `${docFolderPath}/edits`;
      createFolder({
        path: subPath,
        name: 'edits',
        folderKind: 'subcollection',
        typeLabel: FOLDER_SUBCOLLECTION_TYPE_LABEL,
        group: 'subcollection',
        description: `Histórico de edições de ${uid}`,
        backupCollectionKey: 'collaborator_edits',
      });
      for (const e of [...edits].sort((a, b) => a.id.localeCompare(b.id, 'en-US'))) {
        createTextFile({
          parentPath: subPath,
          fileName: `${e.id}.json`,
          documentId: e.id,
          firestorePath: e.path,
          summaryLabel: extractRecordSummaryLabel('edits', e),
          textContent: serializeRecordAsPlainText(e),
          modifiedAtIso: extractRecordModifiedIso(e),
        });
      }
    }

    if (watch.length > 0) {
      const subPath = `${docFolderPath}/watchlist`;
      createFolder({
        path: subPath,
        name: 'watchlist',
        folderKind: 'subcollection',
        typeLabel: FOLDER_SUBCOLLECTION_TYPE_LABEL,
        group: 'subcollection',
        description: `Páginas monitoradas por ${uid}`,
        backupCollectionKey: 'collaborator_watchlist',
      });
      for (const w of [...watch].sort((a, b) => a.id.localeCompare(b.id, 'en-US'))) {
        createTextFile({
          parentPath: subPath,
          fileName: `${w.id}.json`,
          documentId: w.id,
          firestorePath: w.path,
          summaryLabel: extractRecordSummaryLabel('watchlist', w),
          textContent: serializeRecordAsPlainText(w),
          modifiedAtIso: extractRecordModifiedIso(w),
        });
      }
    }

    if (notifs.length > 0) {
      const subPath = `${docFolderPath}/notifications`;
      createFolder({
        path: subPath,
        name: 'notifications',
        folderKind: 'subcollection',
        typeLabel: FOLDER_SUBCOLLECTION_TYPE_LABEL,
        group: 'subcollection',
        description: `Notificações de ${uid}`,
        backupCollectionKey: 'collaborator_notifications',
      });
      for (const n of [...notifs].sort((a, b) => a.id.localeCompare(b.id, 'en-US'))) {
        createTextFile({
          parentPath: subPath,
          fileName: `${n.id}.json`,
          documentId: n.id,
          firestorePath: n.path,
          summaryLabel: extractRecordSummaryLabel('notifications', n),
          textContent: serializeRecordAsPlainText(n),
          modifiedAtIso: extractRecordModifiedIso(n),
        });
      }
    }

    return docFolderPath;
  };

  for (const collab of collabRecords) {
    handledCollabUids.add(collab.id);
    const subFolder = attachCollabSubfolders(collab.id);
    createTextFile({
      parentPath: '/collaborators',
      fileName: `${collab.id}.json`,
      documentId: collab.id,
      firestorePath: collab.path,
      summaryLabel: extractRecordSummaryLabel('collaborators', collab),
      textContent: serializeRecordAsPlainText(collab),
      modifiedAtIso: extractRecordModifiedIso(collab),
      subcollectionFolderPath: subFolder,
    });
  }

  for (const orphanUid of new Set([
    ...collabEditsByUid.keys(),
    ...collabWatchByUid.keys(),
    ...collabNotifsByUid.keys(),
  ])) {
    if (!handledCollabUids.has(orphanUid)) {
      attachCollabSubfolders(orphanUid);
    }
  }

  // 3. Users (/users/{uid}/private/info.json)
  const sortedPrivateUids = Array.from(privateByUid.keys()).sort((a, b) =>
    a.localeCompare(b, 'en-US')
  );
  for (const uid of sortedPrivateUids) {
    const uidFolderPath = `/users/${uid}`;
    createFolder({
      path: uidFolderPath,
      name: uid,
      folderKind: 'document-folder',
      typeLabel: FOLDER_DOCUMENT_TYPE_LABEL,
      group: 'subcollection',
      description: `Conta do usuário ${uid}`,
    });

    const privFolderPath = `${uidFolderPath}/private`;
    createFolder({
      path: privFolderPath,
      name: 'private',
      folderKind: 'subcollection',
      typeLabel: FOLDER_SUBCOLLECTION_TYPE_LABEL,
      group: 'subcollection',
      description: `Dados privados isolados de ${uid}`,
      backupCollectionKey: 'user_private',
    });

    for (const privRec of privateByUid.get(uid) ?? []) {
      createTextFile({
        parentPath: privFolderPath,
        fileName: `${privRec.id}.json`,
        documentId: privRec.id,
        firestorePath: privRec.path,
        summaryLabel: extractRecordSummaryLabel('users', privRec),
        textContent: serializeRecordAsPlainText(privRec),
        modifiedAtIso: extractRecordModifiedIso(privRec),
      });
    }
  }

  // 4. Admin Discussions (+ posts subcollection)
  const discussionRecords = [...(datasets.admin_discussions ?? [])].sort((a, b) =>
    a.id.localeCompare(b.id, 'en-US')
  );
  const handledThreadIds = new Set<string>();

  const attachThreadPosts = (threadId: string): string | undefined => {
    const posts = postsByThreadId.get(threadId) ?? [];
    if (posts.length === 0) return undefined;

    const docFolderPath = `/admin_discussions/${threadId}`;
    createFolder({
      path: docFolderPath,
      name: threadId,
      folderKind: 'document-folder',
      typeLabel: FOLDER_DOCUMENT_TYPE_LABEL,
      group: 'subcollection',
      description: `Respostas do tópico administrativo ${threadId}`,
    });

    const postsPath = `${docFolderPath}/posts`;
    createFolder({
      path: postsPath,
      name: 'posts',
      folderKind: 'subcollection',
      typeLabel: FOLDER_SUBCOLLECTION_TYPE_LABEL,
      group: 'subcollection',
      description: `Postagens da discussão ${threadId}`,
      backupCollectionKey: 'admin_discussion_posts',
    });

    for (const p of [...posts].sort((a, b) => a.id.localeCompare(b.id, 'en-US'))) {
      createTextFile({
        parentPath: postsPath,
        fileName: `${p.id}.json`,
        documentId: p.id,
        firestorePath: p.path,
        summaryLabel: extractRecordSummaryLabel('posts', p),
        textContent: serializeRecordAsPlainText(p),
        modifiedAtIso: extractRecordModifiedIso(p),
      });
    }
    return docFolderPath;
  };

  for (const thread of discussionRecords) {
    handledThreadIds.add(thread.id);
    const subFolder = attachThreadPosts(thread.id);
    createTextFile({
      parentPath: '/admin_discussions',
      fileName: `${thread.id}.json`,
      documentId: thread.id,
      firestorePath: thread.path,
      summaryLabel: extractRecordSummaryLabel('admin_discussions', thread),
      textContent: serializeRecordAsPlainText(thread),
      modifiedAtIso: extractRecordModifiedIso(thread),
      subcollectionFolderPath: subFolder,
    });
  }

  for (const orphanThreadId of postsByThreadId.keys()) {
    if (!handledThreadIds.has(orphanThreadId)) {
      attachThreadPosts(orphanThreadId);
    }
  }

  // 5. Remaining flat collections
  populateFlatCollection('wiki_media', datasets.wiki_media ?? []);
  populateFlatCollection('admins', datasets.admins ?? []);
  populateFlatCollection('blocked_users', datasets.blocked_users ?? []);
  populateFlatCollection('account_verifications', datasets.account_verifications ?? []);
  populateFlatCollection('sockpuppet_cases', datasets.sockpuppet_cases ?? []);
  populateFlatCollection('lgpd_requests', datasets.lgpd_requests ?? []);
  populateFlatCollection('lgpd_logs', datasets.lgpd_logs ?? []);
  populateFlatCollection('extensions', datasets.extensions ?? [], {
    targetPath: '/sistema/extensoes/extensions',
    fileClassification: EDITABLE_APP_FILE_CLASSIFICATION,
    mimeType: EDITABLE_APP_MIME_TYPE,
    isEditableApp: true,
  });
  populateFlatCollection('admin_notifications', datasets.admin_notifications ?? []);
  populateFlatCollection('live_presence', extraCollections?.live_presence ?? []);
  populateFlatCollection('admin_incidents', extraCollections?.admin_incidents ?? []);
  populateFlatCollection('admin_policies', extraCollections?.admin_policies ?? []);
  populateFlatCollection('admin_audit_logs', extraCollections?.admin_audit_logs ?? []);
  populateFlatCollection('admin_watchlists', extraCollections?.admin_watchlists ?? []);
  populateFlatCollection('admin_internal_tasks', extraCollections?.admin_internal_tasks ?? []);

  if (isBureaucrat) {
    populateFlatCollection('governance_bots', extraCollections?.governance_bots ?? []);
    populateFlatCollection(
      'governance_bot_findings',
      extraCollections?.governance_bot_findings ?? []
    );
    populateFlatCollection(
      'admin_system_snapshots',
      extraCollections?.admin_system_snapshots ?? []
    );
  }

  // 6. Compute bottom-up counts, byte sizes, and modified timestamps BEFORE creating manifest
  const computeFolderStats = (folderPath: string): void => {
    const folder = folders[folderPath];
    if (!folder) return;

    let totalFiles = folder.childFilePaths.length;
    let totalBytes = 0;
    let latestIso: string | null = null;

    for (const filePath of folder.childFilePaths) {
      const f = files[filePath];
      if (!f) continue;
      totalBytes += f.sizeBytes;
      latestIso = pickLatestIso(latestIso, f.modifiedAtIso);
    }

    for (const subPath of folder.childFolderPaths) {
      computeFolderStats(subPath);
      const sub = folders[subPath];
      if (!sub) continue;
      totalFiles += sub.recursiveFileCount;
      totalBytes += sub.totalSizeBytes;
      latestIso = pickLatestIso(latestIso, sub.modifiedAtIso);
    }

    folder.directItemCount = folder.childFolderPaths.length + folder.childFilePaths.length;
    folder.recursiveFileCount = totalFiles;
    folder.totalSizeBytes = totalBytes;
    folder.modifiedAtIso = latestIso;
  };

  computeFolderStats('/');

  // 7. Create database-manifest.json at root classified explicitly as a text file
  const manifestPayload = {
    classification: TEXT_FILE_CLASSIFICATION,
    mimeType: TEXT_FILE_MIME_TYPE,
    siteTitle: siteTitle || 'WikiMaker',
    generatedAt: generatedAtIso,
    structure:
      'Collections as Folders · JSON Documents as Text Files · Extensions as Editable Application Files (/sistema/extensoes/extensions)',
    folders: rootCollectionOrder.map((folderPath) => {
      const f = folders[folderPath];
      return {
        folder: f.name,
        path: f.path,
        type: f.typeLabel,
        group: f.group,
        restricted: Boolean(f.restricted),
        filesCount: f.recursiveFileCount,
        sizeBytes: f.totalSizeBytes,
      };
    }),
  };

  createTextFile({
    parentPath: '/',
    fileName: 'database-manifest.json',
    documentId: 'database-manifest',
    firestorePath: '/',
    summaryLabel: 'Índice estrutural de pastas e arquivos JSON (texto)',
    textContent: `${JSON.stringify(manifestPayload, null, 2)}\n`,
    modifiedAtIso: generatedAtIso,
  });

  // Recompute root stats including manifest
  computeFolderStats('/');

  const allFiles = Object.values(files);
  const totalBytes = allFiles.reduce((sum, f) => sum + f.sizeBytes, 0);

  return {
    folders,
    files,
    rootCollectionOrder,
    totalFolders: Object.keys(folders).length,
    totalTextFiles: allFiles.length,
    totalBytes,
    generatedAtIso,
  };
}

export function listFolderEntries(
  tree: OsExplorerTree,
  rawFolderPath: string
): {
  folder: OsFolderNode;
  folders: OsFolderNode[];
  files: OsTextFileNode[];
} {
  const path = normalizeExplorerPath(rawFolderPath);
  const folder = tree.folders[path] ?? tree.folders['/'];

  const childFolders = folder.childFolderPaths
    .map((p) => tree.folders[p])
    .filter((item): item is OsFolderNode => Boolean(item));

  const childFiles = folder.childFilePaths
    .map((p) => tree.files[p])
    .filter((item): item is OsTextFileNode => Boolean(item));

  return {
    folder,
    folders: childFolders,
    files: childFiles,
  };
}

export function searchExplorerTree(
  tree: OsExplorerTree,
  query: string,
  scopeFolderPath = '/'
): {
  folders: OsFolderNode[];
  files: OsTextFileNode[];
} {
  const q = query.trim().toLowerCase();
  const scope = normalizeExplorerPath(scopeFolderPath);
  const prefix = scope === '/' ? '/' : `${scope}/`;

  if (!q) {
    const listed = listFolderEntries(tree, scope);
    return { folders: listed.folders, files: listed.files };
  }

  const matchedFolders = Object.values(tree.folders).filter((folder) => {
    if (folder.path === '/' || folder.path === scope) return false;
    if (scope !== '/' && !folder.path.startsWith(prefix)) return false;
    return (
      folder.name.toLowerCase().includes(q) ||
      folder.path.toLowerCase().includes(q) ||
      folder.description.toLowerCase().includes(q) ||
      folder.typeLabel.toLowerCase().includes(q)
    );
  });

  const matchedFiles = Object.values(tree.files).filter((file) => {
    if (scope !== '/' && !file.path.startsWith(prefix)) return false;
    return (
      file.name.toLowerCase().includes(q) ||
      file.path.toLowerCase().includes(q) ||
      file.summaryLabel.toLowerCase().includes(q) ||
      file.firestorePath.toLowerCase().includes(q) ||
      file.typeLabel.toLowerCase().includes(q)
    );
  });

  return {
    folders: matchedFolders.sort((a, b) => a.path.localeCompare(b.path, 'en-US')),
    files: matchedFiles.sort((a, b) => a.path.localeCompare(b.path, 'en-US')),
  };
}

export function buildFolderJsonTextBundle(
  tree: OsExplorerTree,
  rawFolderPath: string
): { fileName: string; textContent: string; documentCount: number } {
  const path = normalizeExplorerPath(rawFolderPath);
  const folder = tree.folders[path] ?? tree.folders['/'];
  const prefix = path === '/' ? '/' : `${path}/`;

  const descendantFiles = Object.values(tree.files)
    .filter((f) => (path === '/' ? true : f.path.startsWith(prefix)))
    .sort((a, b) => a.path.localeCompare(b.path, 'en-US'));

  const records = descendantFiles.map((f) => {
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(f.textContent);
    } catch {
      parsed = f.textContent;
    }
    return {
      file: f.name,
      explorerPath: f.path,
      firestorePath: f.firestorePath,
      classification: f.typeLabel,
      mimeType: f.mimeType,
      payload: parsed,
    };
  });

  const safeName =
    folder.path === '/'
      ? 'firebase-root-bundle.json'
      : `${folder.path.slice(1).replace(/\//g, '-')}.json`;

  const payload = {
    classification: TEXT_FILE_CLASSIFICATION,
    mimeType: TEXT_FILE_MIME_TYPE,
    folderName: folder.name,
    folderPath: folder.path,
    folderType: folder.typeLabel,
    exportedAt: new Date().toISOString(),
    documentCount: records.length,
    files: records,
  };

  return {
    fileName: safeName,
    textContent: `${JSON.stringify(payload, null, 2)}\n`,
    documentCount: records.length,
  };
}
