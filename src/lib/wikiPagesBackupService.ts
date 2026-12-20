import JSZip from 'jszip';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { type PageVisibility, VALIDATION_LIMITS } from '../types/wiki';
import { isBlockedWikipediaUrl } from './articleImporter';
import {
  getCategorySlugFromPage,
  hasCategoryCodeTagInMarkdown,
  stripAllCategoryCodeTagsFromMarkdown,
} from './categoryUtils';
import {
  isValidFirestoreId,
  reviveFirestoreValue,
  sanitizeBaseFileName,
  serializeFirestoreValue,
  triggerBlobDownload,
} from './databaseBackupService';
import { db, handleFirestoreError, OperationType } from './firebase';
import { toWikiSlug } from './markdownUtils';

export const WIKI_PAGE_JSON_FORMAT = 'wazzimagiygg-wiki-page-v1' as const;
export const WIKI_PAGES_ZIP_MANIFEST_FORMAT = 'wazzimagiygg-pages-json-backup-v1' as const;

export interface SerializedWikiPageFile {
  format: typeof WIKI_PAGE_JSON_FORMAT;
  id: string;
  path: string;
  exportedAt: string;
  data: Record<string, unknown>;
}

export interface WikiPagesZipExportResult {
  fileName: string;
  pageCount: number;
  publicCount: number;
  privateCount: number;
  byteSize: number;
}

export interface RecentEditorSnapshot {
  uid: string;
  name: string;
}

export interface ParsedWikiPageImportItem {
  slug: string;
  sourceFile: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  visibility: PageVisibility;
  isLocked: boolean;
  headerImageUrl?: string;
  isCertified?: boolean;
  certificationLevel?: 'imported-certified' | 'bureaucrat-certified';
  certifiedBy?: string;
  certifiedByName?: string;
  certifiedSourceUrl?: string;
  certifiedAt?: Timestamp;
  authorId: string;
  authorName: string;
  lastEditorId: string;
  lastEditorName: string;
  recentEditors?: RecentEditorSnapshot[];
  version: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  warnings: string[];
}

export interface ParsedWikiPagesImportError {
  sourceFile: string;
  slug?: string;
  reason: string;
}

export interface ParsedWikiPagesImportBundle {
  loadedFileNames: string[];
  exportedAt: string | null;
  sourceSiteTitle: string | null;
  pages: ParsedWikiPageImportItem[];
  errors: ParsedWikiPagesImportError[];
  warnings: string[];
  publicCount: number;
  privateCount: number;
}

export type WikiPagesRestoreMode = 'merge-skip' | 'overwrite';

export interface WikiPagesRestoreProgress {
  processed: number;
  total: number;
  currentSlug: string;
}

export interface WikiPageRestoreItemResult {
  slug: string;
  title: string;
  action: 'created' | 'updated' | 'skipped' | 'error';
  version?: number;
  message?: string;
}

export interface WikiPagesRestoreReport {
  mode: WikiPagesRestoreMode;
  usedBureaucratPreserve: boolean;
  startedAt: string;
  finishedAt: string;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  results: WikiPageRestoreItemResult[];
}

function isValidHeaderImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length > VALIDATION_LIMITS.HEADER_IMAGE_URL_MAX_LENGTH) return false;
  if (value === '') return true;
  if (
    value.length <= VALIDATION_LIMITS.HEADER_IMAGE_EXTERNAL_URL_MAX_LENGTH &&
    /^https?:\/\/[^\s"'<>]+$/.test(value)
  ) {
    return true;
  }
  return /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function clampString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function reviveTimestamp(value: unknown): Timestamp {
  const revived = reviveFirestoreValue(value, 'updatedAt');
  if (revived instanceof Timestamp) {
    return revived;
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return Timestamp.fromDate(parsed);
    }
  }
  return Timestamp.now();
}

function normalizePageRecord(
  rawItem: unknown,
  sourceFile: string,
  actorFallback?: { uid: string; displayName: string }
): { item: ParsedWikiPageImportItem | null; error?: string } {
  if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
    return { item: null, error: 'Entry is not a JSON object.' };
  }

  const obj = rawItem as Record<string, unknown>;
  const data: Record<string, unknown> =
    obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : obj;

  const fileBaseStem = (sourceFile.split(':').pop() || sourceFile)
    .split('/')
    .pop()
    ?.replace(/\.(json|txt)$/i, '')
    .trim();

  const pathSlug =
    typeof obj.path === 'string' && obj.path.startsWith('pages/')
      ? obj.path.slice('pages/'.length).split('/')[0]?.trim()
      : '';

  const rawSlug =
    (typeof data.slug === 'string' && data.slug.trim()) ||
    (typeof obj.id === 'string' && obj.id.trim()) ||
    pathSlug ||
    (fileBaseStem ? toWikiSlug(fileBaseStem) : '');

  if (!isValidFirestoreId(rawSlug)) {
    return {
      item: null,
      error: `Invalid or missing page slug "${rawSlug || '(empty)'}".`,
    };
  }

  const rawTitle = typeof data.title === 'string' ? data.title.trim() : '';
  if (!rawTitle) {
    return {
      item: null,
      error: `Page ":${rawSlug}" is missing a non-empty "title" field.`,
    };
  }

  const warnings: string[] = [];
  let title = rawTitle;
  if (title.length > VALIDATION_LIMITS.TITLE_MAX_LENGTH) {
    title = title.slice(0, VALIDATION_LIMITS.TITLE_MAX_LENGTH);
    warnings.push(`Title truncated to ${VALIDATION_LIMITS.TITLE_MAX_LENGTH} characters.`);
  }

  if (typeof data.content !== 'string') {
    return {
      item: null,
      error: `Page ":${rawSlug}" is missing a string "content" field.`,
    };
  }

  let content = data.content;
  if (content.length > VALIDATION_LIMITS.CONTENT_MAX_LENGTH) {
    return {
      item: null,
      error: `Page ":${rawSlug}" exceeds maximum content length (${VALIDATION_LIMITS.CONTENT_MAX_LENGTH} characters).`,
    };
  }

  const isCategoryPage =
    getCategorySlugFromPage({ slug: rawSlug, title }) !== null ||
    /^(category|categoria)-.+$/i.test(rawSlug) ||
    /^\s*(category|categoria)\s*:/i.test(title);

  if (isCategoryPage && hasCategoryCodeTagInMarkdown(content)) {
    content = stripAllCategoryCodeTagsFromMarkdown(content);
    warnings.push('Removed disallowed [[Category:...]] code tag inside category page.');
  }

  const rawCategory =
    typeof data.category === 'string' ? toWikiSlug(data.category) : '';
  const category =
    rawCategory &&
    rawCategory.length <= VALIDATION_LIMITS.CATEGORY_MAX_LENGTH &&
    VALIDATION_LIMITS.CATEGORY_PATTERN.test(rawCategory)
      ? rawCategory
      : 'general';

  const rawTags = Array.isArray(data.tags) ? data.tags : [];
  const tags: string[] = [];
  const seenTags = new Set<string>();
  for (const t of rawTags) {
    if (typeof t !== 'string') continue;
    const clean = t.trim().slice(0, VALIDATION_LIMITS.TAG_MAX_LENGTH);
    if (!clean || seenTags.has(clean)) continue;
    seenTags.add(clean);
    tags.push(clean);
    if (tags.length >= VALIDATION_LIMITS.TAGS_MAX_COUNT) break;
  }

  const visibility: PageVisibility =
    data.visibility === 'private' ? 'private' : 'public';
  const isLocked = Boolean(data.isLocked);

  let headerImageUrl: string | undefined;
  if (data.headerImageUrl !== undefined) {
    if (isValidHeaderImageUrl(data.headerImageUrl)) {
      if (data.headerImageUrl !== '') {
        headerImageUrl = data.headerImageUrl;
      }
    } else {
      warnings.push('Ignored invalid headerImageUrl value.');
    }
  }

  const fallbackUid = actorFallback?.uid && isValidFirestoreId(actorFallback.uid)
    ? actorFallback.uid
    : 'restored-backup';
  const fallbackName =
    clampString(actorFallback?.displayName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) ||
    'Restored Backup';

  const authorId = isValidFirestoreId(data.authorId) ? data.authorId : fallbackUid;
  const authorName =
    clampString(data.authorName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || fallbackName;
  const lastEditorId = isValidFirestoreId(data.lastEditorId) ? data.lastEditorId : authorId;
  const lastEditorName =
    clampString(data.lastEditorName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || authorName;

  let recentEditors: RecentEditorSnapshot[] | undefined;
  if (Array.isArray(data.recentEditors)) {
    const validEditors: RecentEditorSnapshot[] = [];
    const seenUids = new Set<string>();
    for (const item of data.recentEditors) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (!isValidFirestoreId(rec.uid) || seenUids.has(rec.uid)) continue;
      const name = clampString(rec.name, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH);
      if (!name) continue;
      seenUids.add(rec.uid);
      validEditors.push({ uid: rec.uid, name });
      if (validEditors.length >= VALIDATION_LIMITS.RECENT_EDITORS_MAX_COUNT) break;
    }
    if (validEditors.length > 0) {
      recentEditors = validEditors;
    }
  }

  const rawVersion = typeof data.version === 'number' ? Math.floor(data.version) : 1;
  const version = Math.min(1_000_000, Math.max(1, Number.isFinite(rawVersion) ? rawVersion : 1));

  const createdAt = reviveTimestamp(data.createdAt);
  const updatedAt = data.updatedAt ? reviveTimestamp(data.updatedAt) : createdAt;

  let certFields: Partial<
    Pick<
      ParsedWikiPageImportItem,
      | 'isCertified'
      | 'certificationLevel'
      | 'certifiedBy'
      | 'certifiedByName'
      | 'certifiedSourceUrl'
      | 'certifiedAt'
    >
  > = {};
  if (data.isCertified === true) {
    const level =
      data.certificationLevel === 'imported-certified' ||
      data.certificationLevel === 'bureaucrat-certified'
        ? data.certificationLevel
        : 'bureaucrat-certified';
    const rawSourceUrl =
      typeof data.certifiedSourceUrl === 'string' ? data.certifiedSourceUrl.trim() : '';
    const validSourceUrl =
      rawSourceUrl &&
      rawSourceUrl.length >= 8 &&
      rawSourceUrl.length <= VALIDATION_LIMITS.CERTIFICATION_SOURCE_URL_MAX_LENGTH &&
      /^https?:\/\/[^\s"'<>]+$/i.test(rawSourceUrl) &&
      !isBlockedWikipediaUrl(rawSourceUrl)
        ? rawSourceUrl
        : '';

    if (level === 'imported-certified' && !validSourceUrl) {
      warnings.push('Ignored incomplete imported-certified metadata (missing valid non-Wikipedia source URL).');
    } else {
      const certifiedBy = isValidFirestoreId(data.certifiedBy) ? data.certifiedBy : authorId;
      const certifiedByName =
        clampString(data.certifiedByName, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH) || authorName;
      const certifiedAt = data.certifiedAt ? reviveTimestamp(data.certifiedAt) : updatedAt;
      certFields = {
        isCertified: true,
        certificationLevel: level,
        certifiedBy,
        certifiedByName,
        ...(validSourceUrl ? { certifiedSourceUrl: validSourceUrl } : {}),
        certifiedAt,
      };
    }
  }

  return {
    item: {
      slug: rawSlug,
      sourceFile,
      title,
      content,
      category,
      tags,
      visibility,
      isLocked,
      ...(headerImageUrl !== undefined ? { headerImageUrl } : {}),
      ...certFields,
      authorId,
      authorName,
      lastEditorId,
      lastEditorName,
      ...(recentEditors ? { recentEditors } : {}),
      version,
      createdAt,
      updatedAt,
      warnings,
    },
  };
}

function formatWriteErrorMessage(error: unknown, path: string): string {
  try {
    handleFirestoreError(error, OperationType.WRITE, path);
  } catch (wrapped) {
    if (wrapped instanceof Error) {
      try {
        const parsed = JSON.parse(wrapped.message) as { error?: string };
        return parsed.error || wrapped.message;
      } catch {
        return wrapped.message;
      }
    }
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * Exports EVERY wiki page (public, private, templates, categories, personal & discussion pages)
 * into a downloadable ZIP archive containing one individual `<slug>.json` file per page
 * plus a `manifest.json` index.
 */
export async function exportAllWikiPagesJsonZip(
  actor: User,
  siteTitle?: string,
  onProgress?: (message: string) => void
): Promise<WikiPagesZipExportResult> {
  onProgress?.('Fetching all wiki pages from Firestore...');

  let docs;
  try {
    const snap = await getDocs(collection(db, 'pages'));
    docs = snap.docs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'pages');
  }

  if (docs.length === 0) {
    throw new Error('There are no wiki pages in Firestore to export.');
  }

  const sortedDocs = [...docs].sort((a, b) => a.id.localeCompare(b.id, 'en-US'));
  const exportedAt = new Date().toISOString();
  const dateStamp = exportedAt.slice(0, 10);
  const baseName = sanitizeBaseFileName(siteTitle);
  const fileName = `${baseName}-wiki-pages-json-${dateStamp}.zip`;

  onProgress?.(`Packaging ${sortedDocs.length} individual page JSON files...`);
  const zip = new JSZip();

  let publicCount = 0;
  let privateCount = 0;
  const manifestPages: Array<{
    slug: string;
    title: string;
    visibility: PageVisibility;
    version: number;
    file: string;
  }> = [];

  for (const docSnap of sortedDocs) {
    const slug = docSnap.id;
    const rawData = docSnap.data();
    const serializedData = serializeFirestoreValue(rawData) as Record<string, unknown>;
    const visibility: PageVisibility =
      rawData.visibility === 'private' ? 'private' : 'public';

    if (visibility === 'private') {
      privateCount += 1;
    } else {
      publicCount += 1;
    }

    const entryPath = `pages/${slug}.json`;
    const filePayload: SerializedWikiPageFile = {
      format: WIKI_PAGE_JSON_FORMAT,
      id: slug,
      path: `pages/${slug}`,
      exportedAt,
      data: serializedData,
    };

    zip.file(entryPath, `${JSON.stringify(filePayload, null, 2)}\n`);

    manifestPages.push({
      slug,
      title: typeof rawData.title === 'string' && rawData.title ? rawData.title : slug,
      visibility,
      version: typeof rawData.version === 'number' ? rawData.version : 1,
      file: entryPath,
    });
  }

  const manifest = {
    format: WIKI_PAGES_ZIP_MANIFEST_FORMAT,
    siteTitle: siteTitle || 'WazzimaGiygg Maker',
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
    exportedAt,
    exportedBy: {
      uid: actor.uid,
      email: actor.email ?? null,
      displayName: actor.displayName || actor.email?.split('@')[0] || 'Administrator',
    },
    pageCount: sortedDocs.length,
    publicCount,
    privateCount,
    pages: manifestPages,
  };

  zip.file('manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  triggerBlobDownload(blob, fileName);

  return {
    fileName,
    pageCount: sortedDocs.length,
    publicCount,
    privateCount,
    byteSize: blob.size,
  };
}

/**
 * Parses an uploaded ZIP archive containing individual `<slug>.json` files and/or
 * one or more individual `.json` wiki page files (as well as `pages.json` collection files)
 * into a validated list ready for preview & bulk restoration.
 */
export async function parseWikiPagesBackupFiles(
  files: File[],
  actorFallback?: { uid: string; displayName: string }
): Promise<ParsedWikiPagesImportBundle> {
  if (!files || files.length === 0) {
    throw new Error('Select a .zip backup archive or one or more .json page files.');
  }

  const jsonEntries: Array<{ name: string; text: string }> = [];
  const loadedFileNames: string[] = [];
  const warnings: string[] = [];
  const errors: ParsedWikiPagesImportError[] = [];

  for (const file of files) {
    loadedFileNames.push(file.name);
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.zip')) {
      try {
        const MAX_ZIP_ENTRIES = 2000;
        const MAX_ZIP_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
        const zip = await JSZip.loadAsync(file);
        const allNames = Object.keys(zip.files);
        if (allNames.length > MAX_ZIP_ENTRIES) {
          errors.push({
            sourceFile: file.name,
            reason: `ZIP archive exceeds maximum entry count (${MAX_ZIP_ENTRIES}).`,
          });
          continue;
        }
        const entryNames = allNames
          .filter((name) => {
            if (zip.files[name].dir) return false;
            if (
              name.includes('\0') ||
              name.includes('\\') ||
              name.startsWith('/') ||
              name.split('/').includes('..')
            ) {
              warnings.push(`Skipped unsafe ZIP path "${name}" in "${file.name}".`);
              return false;
            }
            return name.toLowerCase().endsWith('.json') || name.toLowerCase().endsWith('.txt');
          })
          .sort((a, b) => a.localeCompare(b, 'en-US'));

        if (entryNames.length === 0) {
          warnings.push(`ZIP archive "${file.name}" does not contain any .json or .txt files.`);
          continue;
        }

        let totalUncompressed = 0;
        for (const entryName of entryNames) {
          const text = await zip.files[entryName].async('string');
          totalUncompressed += text.length;
          if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
            errors.push({
              sourceFile: file.name,
              reason: 'ZIP archive exceeded maximum extracted size (64 MB).',
            });
            break;
          }
          jsonEntries.push({ name: `${file.name}:${entryName}`, text });
        }
      } catch (err) {
        errors.push({
          sourceFile: file.name,
          reason: `Could not open ZIP archive: ${
            err instanceof Error ? err.message : 'Invalid ZIP file'
          }.`,
        });
      }
    } else if (lower.endsWith('.json') || lower.endsWith('.txt')) {
      const text = await file.text();
      jsonEntries.push({ name: file.name, text });
    } else {
      warnings.push(`Skipped unsupported file "${file.name}" (expected .zip, .json, or .txt).`);
    }
  }

  if (jsonEntries.length === 0) {
    throw new Error(
      errors[0]?.reason || warnings[0] || 'No .json wiki page files were found in the upload.'
    );
  }

  let exportedAt: string | null = null;
  let sourceSiteTitle: string | null = null;
  const pagesBySlug = new Map<string, ParsedWikiPageImportItem>();

  const ingestPageCandidate = (rawItem: unknown, sourceName: string) => {
    const { item, error } = normalizePageRecord(rawItem, sourceName, actorFallback);
    if (!item) {
      errors.push({
        sourceFile: sourceName,
        reason: error || 'Invalid wiki page JSON payload.',
      });
      return;
    }

    if (pagesBySlug.has(item.slug)) {
      warnings.push(
        `Duplicate slug ":${item.slug}" found in "${sourceName}"; using the latest uploaded copy.`
      );
    }
    pagesBySlug.set(item.slug, item);
  };

  for (const entry of jsonEntries) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(entry.text);
    } catch {
      errors.push({
        sourceFile: entry.name,
        reason: 'Invalid JSON syntax.',
      });
      continue;
    }

    if (!parsed || typeof parsed !== 'object') {
      errors.push({
        sourceFile: entry.name,
        reason: 'JSON file does not contain a page object or record array.',
      });
      continue;
    }

    // Raw array of page records
    if (Array.isArray(parsed)) {
      for (const row of parsed) {
        ingestPageCandidate(row, entry.name);
      }
      continue;
    }

    const obj = parsed as Record<string, unknown>;
    const baseLower = (entry.name.split(':').pop() || entry.name)
      .split('/')
      .pop()
      ?.toLowerCase();

    // Manifest file
    if (
      obj.format === WIKI_PAGES_ZIP_MANIFEST_FORMAT ||
      obj.format === 'wazzimagiygg-firestore-backup-manifest-v1' ||
      baseLower === 'manifest.json' ||
      baseLower === 'archive-manifest.json'
    ) {
      if (typeof obj.exportedAt === 'string' && !exportedAt) exportedAt = obj.exportedAt;
      if (typeof obj.siteTitle === 'string' && !sourceSiteTitle) sourceSiteTitle = obj.siteTitle;
      continue;
    }

    // Unified DB backup containing collections.pages
    if (
      obj.format === 'wazzimagiygg-firestore-backup-v1' ||
      (obj.collections && typeof obj.collections === 'object' && !Array.isArray(obj.collections))
    ) {
      if (typeof obj.exportedAt === 'string' && !exportedAt) exportedAt = obj.exportedAt;
      if (typeof obj.siteTitle === 'string' && !sourceSiteTitle) sourceSiteTitle = obj.siteTitle;

      const collectionsObj = obj.collections as Record<string, unknown>;
      if (Array.isArray(collectionsObj.pages)) {
        for (const row of collectionsObj.pages) {
          ingestPageCandidate(row, entry.name);
        }
      } else {
        warnings.push(`Unified backup "${entry.name}" did not contain a "pages" collection.`);
      }
      continue;
    }

    // Collection-level pages.json
    if (obj.collection === 'pages' && Array.isArray(obj.records)) {
      if (typeof obj.exportedAt === 'string' && !exportedAt) exportedAt = obj.exportedAt;
      for (const row of obj.records) {
        ingestPageCandidate(row, entry.name);
      }
      continue;
    }

    // Ignore other collection backup files if a full-DB ZIP was accidentally dropped here
    if (
      obj.format === 'wazzimagiygg-firestore-collection-v1' &&
      typeof obj.collection === 'string' &&
      obj.collection !== 'pages'
    ) {
      warnings.push(`Skipped non-page collection file "${entry.name}" (${obj.collection}).`);
      continue;
    }

    // Individual page JSON (wrapped or plain)
    if (typeof obj.exportedAt === 'string' && !exportedAt) {
      exportedAt = obj.exportedAt;
    }
    ingestPageCandidate(obj, entry.name);
  }

  const pages = Array.from(pagesBySlug.values()).sort((a, b) =>
    a.slug.localeCompare(b.slug, 'en-US')
  );

  if (pages.length === 0) {
    throw new Error(
      errors[0]?.reason ||
        warnings[0] ||
        'No valid wiki page JSON records were found in the uploaded files.'
    );
  }

  const publicCount = pages.filter((p) => p.visibility === 'public').length;
  const privateCount = pages.length - publicCount;

  return {
    loadedFileNames,
    exportedAt,
    sourceSiteTitle,
    pages,
    errors,
    warnings,
    publicCount,
    privateCount,
  };
}

/**
 * Bulk-restores parsed wiki pages into Firestore `/pages/{slug}` (and matching revision snapshots).
 * - Bureaucrats preserve exact original authors, timestamps, and version numbers.
 * - Regular Administrators perform compliant editorial restores (v1 for new pages, version + 1 for overwrites).
 */
export async function bulkRestoreWikiPages(input: {
  pages: ParsedWikiPageImportItem[];
  mode: WikiPagesRestoreMode;
  actor: User;
  isBureaucrat: boolean;
  selectedSlugs?: Set<string>;
  onProgress?: (progress: WikiPagesRestoreProgress) => void;
}): Promise<WikiPagesRestoreReport> {
  const { pages, mode, actor, isBureaucrat, selectedSlugs, onProgress } = input;
  const startedAt = new Date().toISOString();

  const targetPages = selectedSlugs
    ? pages.filter((p) => selectedSlugs.has(p.slug))
    : pages;

  const actorName =
    clampString(
      actor.displayName || actor.email?.split('@')[0] || 'Administrator',
      VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH
    ) || 'Administrator';

  const results: WikiPageRestoreItemResult[] = [];
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let errors = 0;
  let processed = 0;

  interface PreparedWrite {
    page: ParsedWikiPageImportItem;
    action: 'created' | 'updated';
    targetVersion: number;
    pageData: Record<string, unknown>;
    revId?: string;
    revData?: Record<string, unknown>;
  }

  const CHUNK_SIZE = 15;
  for (let i = 0; i < targetPages.length; i += CHUNK_SIZE) {
    const chunk = targetPages.slice(i, i + CHUNK_SIZE);

    onProgress?.({
      processed,
      total: targetPages.length,
      currentSlug: chunk[0]?.slug ?? '',
    });

    const preparedWrites: PreparedWrite[] = [];

    const checks = await Promise.all(
      chunk.map(async (page) => {
        const pageRef = doc(db, 'pages', page.slug);
        try {
          const existingSnap = await getDoc(pageRef);
          return { page, existingSnap, readError: null as string | null };
        } catch (err) {
          return {
            page,
            existingSnap: null,
            readError: formatWriteErrorMessage(err, `pages/${page.slug}`),
          };
        }
      })
    );

    for (const check of checks) {
      const { page, existingSnap, readError } = check;
      if (readError || !existingSnap) {
        errors += 1;
        results.push({
          slug: page.slug,
          title: page.title,
          action: 'error',
          message: readError || 'Failed to read existing page state.',
        });
        continue;
      }

      const existsInDb = existingSnap.exists();
      if (existsInDb && mode === 'merge-skip') {
        skipped += 1;
        results.push({
          slug: page.slug,
          title: page.title,
          action: 'skipped',
          version:
            typeof existingSnap.data().version === 'number'
              ? existingSnap.data().version
              : undefined,
          message: 'Already exists in wiki (skipped by merge policy).',
        });
        continue;
      }

      if (isBureaucrat) {
        const hasCert = Boolean(page.isCertified);
        const safeTags = hasCert
          ? page.tags
          : page.tags.filter(
              (t) =>
                !['certified', 'english-import', 'imported-english'].includes(t.toLowerCase())
            );
        const pageData: Record<string, unknown> = {
          slug: page.slug,
          title: page.title,
          content: page.content,
          category: page.category,
          tags: safeTags,
          visibility: page.visibility,
          isLocked: page.isLocked,
          ...(page.headerImageUrl !== undefined
            ? { headerImageUrl: page.headerImageUrl }
            : existsInDb && existingSnap.data().headerImageUrl !== undefined
            ? { headerImageUrl: '' }
            : {}),
          ...(hasCert && page.certificationLevel && page.certifiedBy && page.certifiedByName
            ? {
                isCertified: true,
                certificationLevel: page.certificationLevel,
                certifiedBy: page.certifiedBy,
                certifiedByName: page.certifiedByName,
                ...(page.certifiedSourceUrl ? { certifiedSourceUrl: page.certifiedSourceUrl } : {}),
                certifiedAt: page.certifiedAt ?? page.updatedAt,
              }
            : {}),
          authorId: page.authorId,
          authorName: page.authorName,
          lastEditorId: page.lastEditorId,
          lastEditorName: page.lastEditorName,
          ...(page.recentEditors ? { recentEditors: page.recentEditors } : {}),
          version: page.version,
          createdAt: page.createdAt,
          updatedAt: page.updatedAt,
        };

        const revId = `v_${page.version}`;
        let shouldWriteRevision = !existsInDb;
        if (existsInDb) {
          try {
            const revSnap = await getDoc(doc(db, 'pages', page.slug, 'revisions', revId));
            shouldWriteRevision = !revSnap.exists();
          } catch {
            shouldWriteRevision = false;
          }
        }

        const revData = shouldWriteRevision
          ? {
              pageSlug: page.slug,
              pageVisibility: page.visibility,
              pageAuthorId: page.authorId,
              title: page.title,
              content: page.content,
              editorId: page.lastEditorId,
              editorName: page.lastEditorName,
              summary: 'Restored from page JSON backup',
              version: page.version,
              createdAt: page.updatedAt,
            }
          : undefined;

        preparedWrites.push({
          page,
          action: existsInDb ? 'updated' : 'created',
          targetVersion: page.version,
          pageData,
          ...(revData ? { revId, revData } : {}),
        });
      } else {
        // Non-bureaucrat Administrator: follow standard editorial create/update Firestore rules
        const safeTagsForNonBureaucrat = page.tags.filter(
          (t) =>
            !['certified', 'english-import', 'imported-english'].includes(t.toLowerCase())
        );
        if (!existsInDb) {
          const pageData: Record<string, unknown> = {
            slug: page.slug,
            title: page.title,
            content: page.content,
            category: page.category,
            tags: safeTagsForNonBureaucrat,
            visibility: page.visibility,
            isLocked: page.isLocked,
            ...(page.headerImageUrl !== undefined
              ? { headerImageUrl: page.headerImageUrl }
              : {}),
            authorId: actor.uid,
            authorName: actorName,
            lastEditorId: actor.uid,
            lastEditorName: actorName,
            recentEditors: [{ uid: actor.uid, name: actorName }],
            version: 1,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

          const revData = {
            pageSlug: page.slug,
            pageVisibility: page.visibility,
            pageAuthorId: actor.uid,
            title: page.title,
            content: page.content,
            editorId: actor.uid,
            editorName: actorName,
            summary: 'Restored from page JSON backup',
            version: 1,
            createdAt: serverTimestamp(),
          };

          preparedWrites.push({
            page,
            action: 'created',
            targetVersion: 1,
            pageData,
            revId: 'v_1',
            revData,
          });
        } else {
          const existingData = existingSnap.data();
          if (existingData.isCertified === true) {
            skipped += 1;
            results.push({
              slug: page.slug,
              title: page.title,
              action: 'skipped',
              version:
                typeof existingData.version === 'number' ? existingData.version : undefined,
              message: 'Certified page can only be overwritten by a Bureaucrat.',
            });
            continue;
          }
          const currentVersion =
            typeof existingData.version === 'number' && existingData.version >= 1
              ? existingData.version
              : 1;
          const nextVersion = currentVersion + 1;
          const existingAuthorId =
            typeof existingData.authorId === 'string' && isValidFirestoreId(existingData.authorId)
              ? existingData.authorId
              : actor.uid;
          const existingAuthorName =
            typeof existingData.authorName === 'string' && existingData.authorName.trim()
              ? existingData.authorName
              : actorName;

          const prevEditorsRaw = Array.isArray(existingData.recentEditors)
            ? existingData.recentEditors
            : [];
          const mergedEditors: RecentEditorSnapshot[] = [{ uid: actor.uid, name: actorName }];
          for (const prev of prevEditorsRaw) {
            if (!prev || typeof prev !== 'object') continue;
            const rec = prev as Record<string, unknown>;
            if (
              typeof rec.uid === 'string' &&
              isValidFirestoreId(rec.uid) &&
              rec.uid !== actor.uid &&
              typeof rec.name === 'string' &&
              rec.name.trim()
            ) {
              mergedEditors.push({
                uid: rec.uid,
                name: clampString(rec.name, VALIDATION_LIMITS.AUTHOR_NAME_MAX_LENGTH),
              });
            }
            if (mergedEditors.length >= VALIDATION_LIMITS.RECENT_EDITORS_MAX_COUNT) break;
          }

          const pageData: Record<string, unknown> = {
            slug: page.slug,
            title: page.title,
            content: page.content,
            category: page.category,
            tags: existingData.isCertified === true ? page.tags : safeTagsForNonBureaucrat,
            visibility: page.visibility,
            isLocked: page.isLocked,
            ...(page.headerImageUrl !== undefined
              ? { headerImageUrl: page.headerImageUrl }
              : existingData.headerImageUrl !== undefined
              ? { headerImageUrl: '' }
              : {}),
            authorId: existingAuthorId,
            authorName: existingAuthorName,
            lastEditorId: actor.uid,
            lastEditorName: actorName,
            recentEditors: mergedEditors,
            version: nextVersion,
            createdAt: existingData.createdAt ?? page.createdAt,
            updatedAt: serverTimestamp(),
          };

          const revId = `v_${nextVersion}`;
          const revData = {
            pageSlug: page.slug,
            pageVisibility: page.visibility,
            pageAuthorId: existingAuthorId,
            title: page.title,
            content: page.content,
            editorId: actor.uid,
            editorName: actorName,
            summary: 'Restored from page JSON backup',
            version: nextVersion,
            createdAt: serverTimestamp(),
          };

          preparedWrites.push({
            page,
            action: 'updated',
            targetVersion: nextVersion,
            pageData,
            revId,
            revData,
          });
        }
      }
    }

    if (preparedWrites.length > 0) {
      const batch = writeBatch(db);
      for (const w of preparedWrites) {
        batch.set(doc(db, 'pages', w.page.slug), w.pageData);
        if (w.revId && w.revData) {
          batch.set(doc(db, 'pages', w.page.slug, 'revisions', w.revId), w.revData);
        }
      }

      try {
        await batch.commit();
        for (const w of preparedWrites) {
          if (w.action === 'created') {
            created += 1;
          } else {
            updated += 1;
          }
          results.push({
            slug: w.page.slug,
            title: w.page.title,
            action: w.action,
            version: w.targetVersion,
            ...(w.page.warnings.length > 0 ? { message: w.page.warnings.join(' ') } : {}),
          });
        }
      } catch {
        // Fall back to committing each page + its revision individually so valid pages succeed
        // and any single failing slug reports its exact error message.
        for (const w of preparedWrites) {
          const singleBatch = writeBatch(db);
          singleBatch.set(doc(db, 'pages', w.page.slug), w.pageData);
          if (w.revId && w.revData) {
            singleBatch.set(doc(db, 'pages', w.page.slug, 'revisions', w.revId), w.revData);
          }
          try {
            await singleBatch.commit();
            if (w.action === 'created') {
              created += 1;
            } else {
              updated += 1;
            }
            results.push({
              slug: w.page.slug,
              title: w.page.title,
              action: w.action,
              version: w.targetVersion,
              ...(w.page.warnings.length > 0 ? { message: w.page.warnings.join(' ') } : {}),
            });
          } catch (docError) {
            errors += 1;
            results.push({
              slug: w.page.slug,
              title: w.page.title,
              action: 'error',
              message: formatWriteErrorMessage(docError, `pages/${w.page.slug}`),
            });
          }
        }
      }
    }

    processed += chunk.length;
    onProgress?.({
      processed,
      total: targetPages.length,
      currentSlug: chunk[chunk.length - 1]?.slug ?? '',
    });
  }

  return {
    mode,
    usedBureaucratPreserve: isBureaucrat,
    startedAt,
    finishedAt: new Date().toISOString(),
    created,
    updated,
    skipped,
    errors,
    results,
  };
}
