import type { PageTab } from '../types/wiki';

export type DiffTargetVersion = number | 'prev' | 'cur';
export type DiffOldIdTarget = number | 'prev';

export interface PageHistoryRouteState {
  view: 'list' | 'diff' | 'inspect';
  diff?: DiffTargetVersion | null;
  oldid?: DiffOldIdTarget | null;
}

export interface PageHashOptions {
  tab?: PageTab;
  diff?: DiffTargetVersion | null;
  oldid?: DiffOldIdTarget | null;
}

/**
 * Normalizes a page slug for URL hashes without importing markdownUtils (avoids circular deps).
 */
function sanitizeHashSlug(slug: string): string {
  const cleaned = (slug || 'start')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  return cleaned || 'start';
}

export function buildPageHash(slug: string, options?: PageHashOptions): string {
  const safeSlug = sanitizeHashSlug(slug);
  const hasHistoryParams =
    (options?.diff !== undefined && options?.diff !== null) ||
    (options?.oldid !== undefined && options?.oldid !== null);
  const tab: PageTab = options?.tab ?? (hasHistoryParams ? 'history' : 'read');

  const params = new URLSearchParams();
  if (tab && tab !== 'read') {
    params.set('tab', tab);
  }
  if (tab === 'history') {
    if (options?.diff !== undefined && options?.diff !== null) {
      params.set('diff', String(options.diff));
    }
    if (options?.oldid !== undefined && options?.oldid !== null) {
      params.set('oldid', String(options.oldid));
    }
  }

  const query = params.toString();
  return query ? `#/page/${safeSlug}?${query}` : `#/page/${safeSlug}`;
}

export function buildPageHistoryHash(slug: string): string {
  return buildPageHash(slug, { tab: 'history' });
}

export function buildPageInspectHash(slug: string, version: number): string {
  return buildPageHash(slug, { tab: 'history', oldid: Math.max(1, version) });
}

export function buildPageDiffHash(
  slug: string,
  oldVersion: DiffOldIdTarget,
  newVersion: DiffTargetVersion
): string {
  return buildPageHash(slug, {
    tab: 'history',
    diff: newVersion,
    oldid: oldVersion,
  });
}

/**
 * Builds a diff link comparing a specific edit version against its immediately preceding revision.
 * Uses `oldid=prev` so deleted intermediate revisions still resolve to the nearest older revision.
 */
export function buildEditDiffHash(slug: string, version: number): string {
  if (version <= 1) {
    return buildPageInspectHash(slug, Math.max(1, version));
  }
  return buildPageHash(slug, {
    tab: 'history',
    diff: version,
    oldid: 'prev',
  });
}

export function parseHistoryRouteParams(
  rawTab: string | null,
  rawDiff: string | null,
  rawOldId: string | null
): { tab: PageTab; historyState: PageHistoryRouteState } {
  const normTab = (rawTab ?? '').trim().toLowerCase();
  const normDiff = (rawDiff ?? '').trim().toLowerCase();
  const normOldId = (rawOldId ?? '').trim().toLowerCase();

  let parsedDiff: DiffTargetVersion | null = null;
  if (normDiff === 'prev' || normDiff === 'cur') {
    parsedDiff = normDiff;
  } else if (/^\d+$/.test(normDiff)) {
    const n = Number(normDiff);
    if (Number.isFinite(n) && n >= 1) parsedDiff = Math.floor(n);
  }

  let parsedOldId: DiffOldIdTarget | null = null;
  if (normOldId === 'prev') {
    parsedOldId = 'prev';
  } else if (/^\d+$/.test(normOldId)) {
    const n = Number(normOldId);
    if (Number.isFinite(n) && n >= 1) parsedOldId = Math.floor(n);
  }

  const hasHistoryParams = parsedDiff !== null || parsedOldId !== null;
  let tab: PageTab = 'read';
  if (
    normTab === 'history' ||
    normTab === 'edit' ||
    normTab === 'comments' ||
    normTab === 'source' ||
    normTab === 'read'
  ) {
    tab = normTab;
  } else if (hasHistoryParams) {
    tab = 'history';
  }

  if (tab !== 'history') {
    return { tab, historyState: { view: 'list' } };
  }

  if (parsedDiff !== null) {
    return {
      tab: 'history',
      historyState: {
        view: 'diff',
        diff: parsedDiff,
        oldid: parsedOldId ?? 'prev',
      },
    };
  }

  if (typeof parsedOldId === 'number') {
    return {
      tab: 'history',
      historyState: {
        view: 'inspect',
        oldid: parsedOldId,
      },
    };
  }

  return {
    tab: 'history',
    historyState: { view: 'list' },
  };
}

export function buildFullShareUrl(hash: string): string {
  if (typeof window === 'undefined') return hash;
  const normalizedHash = hash.startsWith('#') ? hash : `#${hash}`;
  return `${window.location.origin}${window.location.pathname}${normalizedHash}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const tempInput = document.createElement('textarea');
      tempInput.value = text;
      tempInput.setAttribute('readonly', '');
      tempInput.style.position = 'fixed';
      tempInput.style.opacity = '0';
      document.body.appendChild(tempInput);
      tempInput.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(tempInput);
      return ok;
    } catch {
      return false;
    }
  }

  return false;
}
