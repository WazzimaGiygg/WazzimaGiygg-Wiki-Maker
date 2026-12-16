import type { Timestamp } from 'firebase/firestore';
import { VALIDATION_LIMITS } from '../types/wiki';
import {
  buildEditDiffHash,
  buildPageDiffHash,
  buildPageHistoryHash,
  buildPageInspectHash,
  type DiffOldIdTarget,
  type DiffTargetVersion,
} from './diffLinks';
import type { TemplateBlockVariant } from './templateEngine';
import { preprocessUserMentionsInMarkdown } from './userMentionUtils';

/**
 * Neutralizes dangerous link schemes (javascript:, vbscript:, data:, file:, etc.)
 * while permitting standard web, anchor, relative, and internal wiki URLs.
 */
export function sanitizeSafeLinkHref(rawHref?: string | null): string {
  if (!rawHref) return '#';
  const trimmed = rawHref.trim();
  if (!trimmed) return '#';
  // Strip ASCII control characters and whitespace before inspecting scheme
  const schemeProbe = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (
    schemeProbe.startsWith('#') ||
    (schemeProbe.startsWith('/') && !schemeProbe.startsWith('//'))
  ) {
    return trimmed;
  }
  if (
    schemeProbe.startsWith('https://') ||
    schemeProbe.startsWith('http://') ||
    schemeProbe.startsWith('mailto:') ||
    schemeProbe.startsWith('tel:')
  ) {
    return trimmed;
  }
  return '#';
}

/**
 * Permits only HTTP(S), local /assets/ images, or raster base64 data URIs
 * (blocking SVG/HTML data URIs and javascript: schemes).
 */
export function sanitizeSafeImageSrc(rawSrc?: string | null): string | null {
  if (!rawSrc) return null;
  const trimmed = rawSrc.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '');
  if (
    /^https?:\/\//i.test(normalized) ||
    (normalized.startsWith('/assets/') && !normalized.includes('..')) ||
    /^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(normalized)
  ) {
    return trimmed;
  }
  return null;
}

export interface TocItem {
  id: string;
  text: string;
  level: 1 | 2 | 3;
}

export interface WikiReferenceItem {
  index: number;
  id: string;
  name?: string;
  group?: string;
  content: string;
  backlinks: string[];
}

export interface ExtractedReferencesResult {
  processedMarkdown: string;
  references: WikiReferenceItem[];
  hasInlineReflist: boolean;
  inlineReflistGroups: string[];
}

export interface WikiCategoryTag {
  name: string;
  slug: string;
  sortKey?: string;
}

export interface ExtractedCategoriesResult {
  processedMarkdown: string;
  categories: WikiCategoryTag[];
}

/**
 * Normalizes arbitrary user text into a Firestore-safe wiki slug matching ^[a-zA-Z0-9_-]+$.
 */
export function toWikiSlug(input: string): string {
  const cleaned = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  return cleaned.slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH);
}

/**
 * Normalizes a Wikipedia-style category display name (stripping optional namespace prefix).
 */
export function normalizeCategoryName(raw: string): string {
  return raw
    .trim()
    .replace(/^(?:Category|Categoria)\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a category name or slug into a canonical URL/slug identifier.
 */
export function normalizeCategorySlug(raw: string): string {
  return toWikiSlug(normalizeCategoryName(raw)) || 'uncategorized';
}

const CODE_AND_COMMENT_SPLIT_REGEX =
  /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`|<!--[\s\S]*?-->)/g;

/**
 * Extracts MediaWiki-style category declarations (`[[Category:Name]]`, `[[Category:Name|SortKey]]`,
 * `[[Categoria:Nome]]`) outside fenced/inline code blocks and HTML comments, stripping standalone
 * declarations from prose while preserving escaped `[[:Category:Name]]` links and converting any
 * declarations inside `:::infobox` / `:::predefinicao` fields into clickable category links.
 */
export function extractArticleCategories(markdown: string): ExtractedCategoriesResult {
  if (!markdown || !/\[\[\s*(?:Category|Categoria)\s*:/i.test(markdown)) {
    return {
      processedMarkdown: markdown,
      categories: [],
    };
  }

  const codeParts = markdown.split(CODE_AND_COMMENT_SPLIT_REGEX);
  const bySlug = new Map<string, WikiCategoryTag>();

  const registerCategory = (rawName: string, rawSortKey?: string): WikiCategoryTag | null => {
    const name = normalizeCategoryName(rawName);
    if (!name) return null;
    const slug = normalizeCategorySlug(name);
    const sortKey = rawSortKey ? rawSortKey.trim() : undefined;
    const existing = bySlug.get(slug);
    if (!existing) {
      const created: WikiCategoryTag = {
        name,
        slug,
        ...(sortKey ? { sortKey } : {}),
      };
      bySlug.set(slug, created);
      return created;
    }
    const merged: WikiCategoryTag = {
      slug: existing.slug,
      name: /[A-Z\u00C0-\u024F]/.test(name) && !/[A-Z\u00C0-\u024F]/.test(existing.name)
        ? name
        : existing.name || name,
      ...(existing.sortKey || sortKey ? { sortKey: existing.sortKey ?? sortKey } : {}),
    };
    bySlug.set(slug, merged);
    return merged;
  };

  const processedParts = codeParts.map((segment, i) => {
    if (i % 2 === 1) return segment;
    const subParts = segment.split(INFOBOX_SKIP_REGEX);
    return subParts
      .map((sub, j) => {
        if (j % 2 === 1) {
          if (/^:::(?:infobox|predefinicao)\b/i.test(sub)) {
            return sub.replace(
              /\[\[\s*(?:Category|Categoria)\s*:\s*([^\]|]+?)(?:\|([^\]]*))?\]\]/gi,
              (_full, rawName: string, rawSortKey?: string) => {
                const tag = registerCategory(rawName, rawSortKey);
                if (!tag) return '';
                return `[Category:${tag.name}](https://wiki.category/${tag.slug})`;
              }
            );
          }
          return sub;
        }
        const stripped = sub.replace(
          /\[\[\s*(?:Category|Categoria)\s*:\s*([^\]|]+?)(?:\|([^\]]*))?\]\]/gi,
          (_full, rawName: string, rawSortKey?: string) => {
            registerCategory(rawName, rawSortKey);
            return '';
          }
        );

        return stripped
          .replace(/[ \t]+\n/g, '\n')
          .replace(/\n{3,}/g, '\n\n');
      })
      .join('');
  });

  const processedMarkdown = processedParts.join('').replace(/\n{3,}/g, '\n\n').trimEnd();

  return {
    processedMarkdown,
    categories: Array.from(bySlug.values()),
  };
}

/**
 * Extracts explicit category links inserted inside article prose/templates outside fenced
 * or inline code blocks:
 * - `[[:Category:Name]]` / `[[:Category:Name|Label]]` / `[[:Categoria:Nome]]`
 * - `[[category-<slug>]]` / `[[categoria-<slug>]]` (or `[[:category-<slug>]]`)
 * - Markdown links targeting `#/category/<slug>`, `#/categoria/<slug>`,
 *   `#/page/category-<slug>`, `#/page/categoria-<slug>`, `https://wiki.category/<slug>`,
 *   or `https://wiki.internal/category-<slug>`.
 */
export function extractCategoryLinks(markdown: string): WikiCategoryTag[] {
  if (!markdown) return [];

  const codeParts = markdown.split(CODE_AND_COMMENT_SPLIT_REGEX);
  const bySlug = new Map<string, WikiCategoryTag>();

  const register = (rawNameOrSlug: string) => {
    const cleanName = normalizeCategoryName(rawNameOrSlug).replace(/^(?:category|categoria)-/i, '');
    if (!cleanName) return;
    const slug = normalizeCategorySlug(cleanName);
    if (!slug || slug === 'uncategorized') return;
    if (!bySlug.has(slug)) {
      bySlug.set(slug, { name: cleanName, slug });
    }
  };

  for (let i = 0; i < codeParts.length; i += 1) {
    if (i % 2 === 1) continue;
    const segment = codeParts[i];

    // 1. Wikilinks: [[:Category:Name]], [[:Categoria:Nome]], [[category-slug]], [[categoria-slug]]
    const wikiLinkRegex = /\[\[([^\]|]+?)(?:\|[^\]]*)?\]\]/g;
    let m: RegExpExecArray | null;
    while ((m = wikiLinkRegex.exec(segment)) !== null) {
      const target = m[1].trim();
      const inlineCat = /^:\s*(?:Category|Categoria)\s*:\s*(.+)$/i.exec(target);
      if (inlineCat) {
        register(inlineCat[1]);
        continue;
      }

      const bareTarget = target.replace(/^:\s*/, '');
      const catSlugMatch = /^(?:category|categoria)-([a-z0-9_-]+)$/i.exec(bareTarget);
      if (catSlugMatch) {
        register(catSlugMatch[1].replace(/-/g, ' '));
      }
    }

    // 2. Markdown URL links pointing to category views or category pages
    const mdLinkRegex = /\[[^\]]*\]\(([^)\s]+)\)/g;
    while ((m = mdLinkRegex.exec(segment)) !== null) {
      const url = m[1].trim();
      const hashCat = /^#\/(?:category|categoria)\/([^/?#]+)/i.exec(url);
      if (hashCat) {
        try {
          register(decodeURIComponent(hashCat[1]));
        } catch {
          register(hashCat[1]);
        }
        continue;
      }

      const hashPageCat = /^#\/page\/(?:category|categoria)-([a-z0-9_-]+)/i.exec(url);
      if (hashPageCat) {
        register(hashPageCat[1].replace(/-/g, ' '));
        continue;
      }

      const internalCat = /^https:\/\/wiki\.category\/([^/?#]+)/i.exec(url);
      if (internalCat) {
        register(internalCat[1].replace(/-/g, ' '));
        continue;
      }

      const internalPageCat = /^https:\/\/wiki\.internal\/(?:category|categoria)-([a-z0-9_-]+)/i.exec(url);
      if (internalPageCat) {
        register(internalPageCat[1].replace(/-/g, ' '));
      }
    }
  }

  return Array.from(bySlug.values());
}

/**
 * Converts a slug into a readable fallback title (e.g., "guia-markdown" -> "Guia Markdown").
 */
export function slugToTitle(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function isValidWikiSlug(slug: string): boolean {
  return (
    slug.length >= 1 &&
    slug.length <= VALIDATION_LIMITS.SLUG_MAX_LENGTH &&
    VALIDATION_LIMITS.SLUG_PATTERN.test(slug)
  );
}

/**
 * Transforms Wikidot-style internal links [[slug]] or [[slug|Label]],
 * MediaWiki inline category links [[:Category:Name]] / [[:Category:Name|Label]],
 * and MediaWiki diff/permalink links [[Special:Diff/...]] / [[Special:Permalink/...]]
 * into markdown links outside fenced/inline code blocks.
 */
export function preprocessWikiLinks(markdown: string, currentSlug?: string): string {
  const parts = markdown.split(
    /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`|<!--[\s\S]*?-->|\$\$[\s\S]*?\$\$)/g
  );
  const fallbackSlug = currentSlug ? toWikiSlug(currentSlug) || 'start' : 'start';

  const parseSpecialDiffTarget = (rawRest: string): { href: string; defaultLabel: string } => {
    const segs = rawRest
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    const parseVer = (token: string): number | null => {
      const cleaned = token.replace(/^v/i, '');
      if (!/^\d+$/.test(cleaned)) return null;
      const n = Number(cleaned);
      return Number.isFinite(n) && n >= 1 ? Math.floor(n) : null;
    };

    if (segs.length === 1) {
      const v = parseVer(segs[0]);
      if (v !== null) {
        return {
          href: buildEditDiffHash(fallbackSlug, v),
          defaultLabel: `diff v${v}`,
        };
      }
      const slug = toWikiSlug(segs[0]) || fallbackSlug;
      return {
        href: buildPageHistoryHash(slug),
        defaultLabel: `Special:Diff/${slug}`,
      };
    }

    if (segs.length === 2) {
      const firstVer = parseVer(segs[0]);
      const secondVer = parseVer(segs[1]);
      const secondNorm = segs[1].toLowerCase();

      if (firstVer !== null && secondVer !== null) {
        const oldV = Math.min(firstVer, secondVer);
        const newV = Math.max(firstVer, secondVer);
        return {
          href:
            oldV === newV
              ? buildEditDiffHash(fallbackSlug, newV)
              : buildPageDiffHash(fallbackSlug, oldV, newV),
          defaultLabel: oldV === newV ? `diff v${newV}` : `v${oldV} → v${newV}`,
        };
      }

      if (firstVer !== null && (secondNorm === 'prev' || secondNorm === 'cur')) {
        return {
          href: buildPageDiffHash(fallbackSlug, firstVer, secondNorm as 'prev' | 'cur'),
          defaultLabel: `diff v${firstVer} (${secondNorm})`,
        };
      }

      const slug = toWikiSlug(segs[0]) || fallbackSlug;
      if (secondVer !== null) {
        return {
          href: buildEditDiffHash(slug, secondVer),
          defaultLabel: `:${slug} (diff v${secondVer})`,
        };
      }
      return {
        href: buildPageHistoryHash(slug),
        defaultLabel: `:${slug} history`,
      };
    }

    const slug = toWikiSlug(segs[0]) || fallbackSlug;
    const rawOld = segs[1].toLowerCase();
    const rawNew = segs[2].toLowerCase();
    const oldNum = parseVer(segs[1]);
    const newNum = parseVer(segs[2]);

    if (oldNum !== null && newNum !== null) {
      const oldV = Math.min(oldNum, newNum);
      const newV = Math.max(oldNum, newNum);
      return {
        href:
          oldV === newV
            ? buildEditDiffHash(slug, newV)
            : buildPageDiffHash(slug, oldV, newV),
        defaultLabel: oldV === newV ? `:${slug} (diff v${newV})` : `:${slug} (v${oldV} → v${newV})`,
      };
    }

    const oldTarget: DiffOldIdTarget = oldNum ?? (rawOld === 'prev' ? 'prev' : 'prev');
    const newTarget: DiffTargetVersion =
      newNum ?? (rawNew === 'cur' ? 'cur' : rawNew === 'prev' ? 'prev' : 'cur');

    return {
      href: buildPageDiffHash(slug, oldTarget, newTarget),
      defaultLabel: `Special:Diff/${slug}/${segs[1]}/${segs[2]}`,
    };
  };

  const parseSpecialPermalinkTarget = (
    rawRest: string
  ): { href: string; defaultLabel: string } => {
    const segs = rawRest
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    const parseVer = (token: string): number | null => {
      const cleaned = token.replace(/^v/i, '');
      if (!/^\d+$/.test(cleaned)) return null;
      const n = Number(cleaned);
      return Number.isFinite(n) && n >= 1 ? Math.floor(n) : null;
    };

    if (segs.length === 1) {
      const v = parseVer(segs[0]);
      if (v !== null) {
        return {
          href: buildPageInspectHash(fallbackSlug, v),
          defaultLabel: `v${v}`,
        };
      }
      const slug = toWikiSlug(segs[0]) || fallbackSlug;
      return {
        href: buildPageHistoryHash(slug),
        defaultLabel: `:${slug}`,
      };
    }

    const slug = toWikiSlug(segs[0]) || fallbackSlug;
    const v = parseVer(segs[1]);
    if (v !== null) {
      return {
        href: buildPageInspectHash(slug, v),
        defaultLabel: `:${slug} (v${v})`,
      };
    }
    return {
      href: buildPageHistoryHash(slug),
      defaultLabel: `:${slug}`,
    };
  };

  return parts
    .map((segment, index) => {
      // Odd segments are code blocks, inline code, or HTML comments — leave untouched
      if (index % 2 === 1) {
        return segment;
      }
      const withWikiLinks = segment.replace(/\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g, (_match, rawTarget: string, rawLabel?: string) => {
        const trimmedTarget = rawTarget.trim();
        const catInlineMatch = /^:?\s*(?:Category|Categoria)\s*:\s*(.+)$/i.exec(trimmedTarget);
        if (catInlineMatch) {
          const catName = normalizeCategoryName(catInlineMatch[1]);
          const catSlug = normalizeCategorySlug(catName);
          const label = (rawLabel ?? `Category:${catName}`).trim();
          return `[${label}](https://wiki.category/${catSlug})`;
        }

        const diffMatch = /^:?\s*(?:Special|Especial)\s*:\s*Diff\s*\/(.+)$/i.exec(trimmedTarget);
        if (diffMatch) {
          const resolved = parseSpecialDiffTarget(diffMatch[1]);
          const label = (rawLabel ?? resolved.defaultLabel).trim();
          return `[${label}](${resolved.href})`;
        }

        const permalinkMatch =
          /^:?\s*(?:Special|Especial)\s*:\s*(?:Permalink|Ligac[aã]o\s+permanente)\s*\/(.+)$/i.exec(
            trimmedTarget
          );
        if (permalinkMatch) {
          const resolved = parseSpecialPermalinkTarget(permalinkMatch[1]);
          const label = (rawLabel ?? resolved.defaultLabel).trim();
          return `[${label}](${resolved.href})`;
        }

        const slug = toWikiSlug(trimmedTarget.replace(/^:/, '')) || 'start';
        const label = (rawLabel ?? trimmedTarget).trim();
        return `[${label}](https://wiki.internal/${slug})`;
      });

      return preprocessUserMentionsInMarkdown(withWikiLinks);
    })
    .join('');
}

const REF_TAG_REGEX =
  /<ref((?:\s+[a-zA-Z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s/>]+))*)\s*(?:\/>|>([\s\S]*?)<\/ref>)/gi;

const REFERENCES_BLOCK_REGEX =
  /<references((?:\s+[a-zA-Z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s/>]+))*)\s*(?:\/>|>([\s\S]*?)<\/references>)/gi;

const NESTED_REF_REGEX =
  /<ref((?:\s+[a-zA-Z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s/>]+))*)\s*>\s*<ref((?:\s+[a-zA-Z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s/>]+))*)\s*>([\s\S]*?)<\/ref>\s*<\/ref>/gi;

const INFOBOX_SKIP_REGEX =
  /(^:::(?:infobox|predefinicao|reflist)(?:[ \t]+[a-zA-Z0-9_-]+)?[ \t]*\r?\n[\s\S]*?^:::[ \t]*$)/gm;

function normalizeRefBody(raw: string): string {
  return raw
    .replace(/\r?\n+/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function parseTagAttributes(rawAttrs: string): { name: string; group: string } {
  let name = '';
  let group = '';
  const attrRegex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s/>]+))/g;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(rawAttrs)) !== null) {
    const key = m[1].toLowerCase();
    const val = (m[2] ?? m[3] ?? m[4] ?? '').trim();
    if (key === 'name' && val) {
      name = val;
    } else if (key === 'group' && val) {
      group = val;
    }
  }
  return { name, group };
}

function formatRefAttributes(attrs: { name?: string; group?: string }): string {
  const parts: string[] = [];
  if (attrs.name) parts.push(`name="${attrs.name.replace(/"/g, '')}"`);
  if (attrs.group) parts.push(`group="${attrs.group.replace(/"/g, '')}"`);
  return parts.length > 0 ? ` ${parts.join(' ')}` : '';
}

function serializeReflistDirective(group?: string): string {
  const lines = [':::reflist'];
  if (group) {
    lines.push(`group: ${group}`);
  }
  lines.push(':::');
  return lines.join('\n');
}

function detectInlineReflistGroups(markdown: string): string[] {
  const groups = new Set<string>();
  const regex = /^:::reflist(?:[ \t]+[a-zA-Z0-9_-]+)?[ \t]*\r?\n([\s\S]*?)^:::[ \t]*$/gm;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(markdown)) !== null) {
    let group = '';
    for (const rawLine of m[1].split(/\r?\n/)) {
      const line = rawLine.trim();
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0 && line.slice(0, colonIdx).trim().toLowerCase() === 'group') {
        group = line.slice(colonIdx + 1).trim();
      }
    }
    groups.add(group);
  }
  return Array.from(groups);
}

/**
 * Extracts `<ref>` / `<ref name="...">` / `<ref group="...">` citations and `<references />`
 * blocks from Markdown outside fenced/inline code blocks and `:::infobox`/`:::predefinicao` blocks,
 * replacing each citation with a numbered inline marker link (`https://wiki.ref/<label>/<backlinkId>`).
 */
export function extractArticleReferences(markdown: string): ExtractedReferencesResult {
  const inlineGroupsFromDirectives = detectInlineReflistGroups(markdown);
  const hasTags = /<(?:ref|references)[\s>/]/i.test(markdown);

  if (!markdown || !hasTags) {
    return {
      processedMarkdown: markdown,
      references: [],
      hasInlineReflist: inlineGroupsFromDirectives.length > 0,
      inlineReflistGroups: inlineGroupsFromDirectives,
    };
  }

  const codeParts = markdown.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)/g);
  const namedDefinitions = new Map<string, string>();
  const inlineGroupsSet = new Set<string>(inlineGroupsFromDirectives);

  // Pass 0: unwrap nested <ref><ref>...</ref></ref> produced when {{Citar ...}} sits inside <ref>...</ref>
  const normalizedCodeParts = codeParts.map((segment, i) => {
    if (i % 2 === 1) return segment;
    const subParts = segment.split(INFOBOX_SKIP_REGEX);
    return subParts
      .map((sub, j) => {
        if (j % 2 === 1) return sub;
        return sub.replace(
          NESTED_REF_REGEX,
          (_full, outerAttrs: string, innerAttrs: string, innerBody: string) => {
            const outer = parseTagAttributes(outerAttrs);
            const inner = parseTagAttributes(innerAttrs);
            const merged = formatRefAttributes({
              name: outer.name || inner.name || undefined,
              group: outer.group || inner.group || undefined,
            });
            return `<ref${merged}>${innerBody}</ref>`;
          }
        );
      })
      .join('');
  });

  // Pass 1: collect named reference definitions anywhere in prose and inside <references>...</references>
  for (let i = 0; i < normalizedCodeParts.length; i++) {
    if (i % 2 === 1) continue;
    const subParts = normalizedCodeParts[i].split(INFOBOX_SKIP_REGEX);
    for (let j = 0; j < subParts.length; j++) {
      if (j % 2 === 1) continue;
      REF_TAG_REGEX.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = REF_TAG_REGEX.exec(subParts[j])) !== null) {
        const { name, group } = parseTagAttributes(match[1] ?? '');
        const body = normalizeRefBody(match[2] ?? '');
        const defKey = `${group}::${name}`;
        if (name && body && !namedDefinitions.has(defKey)) {
          namedDefinitions.set(defKey, body);
        }
      }
    }
  }

  const references: WikiReferenceItem[] = [];
  const namedItems = new Map<string, WikiReferenceItem>();
  const groupCounters = new Map<string, number>();

  // Pass 2: convert <references ... /> blocks to :::reflist and rewrite <ref> citations in document order
  const processedMarkdown = normalizedCodeParts
    .map((segment, i) => {
      if (i % 2 === 1) return segment;
      const subParts = segment.split(INFOBOX_SKIP_REGEX);
      return subParts
        .map((sub, j) => {
          if (j % 2 === 1) return sub;

          // Replace <references /> or <references>...</references> (list-defined refs already harvested in Pass 1)
          const withoutReferencesTag = sub.replace(
            REFERENCES_BLOCK_REGEX,
            (_fullMatch, rawAttrs: string) => {
              const { group } = parseTagAttributes(rawAttrs ?? '');
              inlineGroupsSet.add(group);
              return `\n\n${serializeReflistDirective(group || undefined)}\n\n`;
            }
          );

          REF_TAG_REGEX.lastIndex = 0;
          return withoutReferencesTag.replace(
            REF_TAG_REGEX,
            (fullMatch, rawAttrs: string, rawBody?: string) => {
              const { name: refName, group: refGroup } = parseTagAttributes(rawAttrs ?? '');
              const inlineBody = normalizeRefBody(rawBody ?? '');
              const defKey = `${refGroup}::${refName}`;
              const resolvedBody =
                inlineBody ||
                (refName ? namedDefinitions.get(defKey) ?? '' : '');

              if (!resolvedBody && !refName) {
                return fullMatch;
              }

              let item = refName ? namedItems.get(defKey) : undefined;
              if (!item) {
                const nextIndex = (groupCounters.get(refGroup) ?? 0) + 1;
                groupCounters.set(refGroup, nextIndex);
                const groupSlug = refGroup ? `${toWikiSlug(refGroup) || 'group'}-` : '';
                const id = `ref-${groupSlug}${nextIndex}`;
                item = {
                  index: nextIndex,
                  id,
                  ...(refName ? { name: refName } : {}),
                  ...(refGroup ? { group: refGroup } : {}),
                  content: resolvedBody || `Reference "${refName}"`,
                  backlinks: [],
                };
                references.push(item);
                if (refName) {
                  namedItems.set(defKey, item);
                }
              }

              const backlinkId = `cite-${item.id}-${item.backlinks.length + 1}`;
              item.backlinks.push(backlinkId);
              const markerLabel = item.group ? `${item.group} ${item.index}` : `${item.index}`;
              return `[${markerLabel}](https://wiki.ref/${encodeURIComponent(markerLabel)}/${backlinkId})`;
            }
          );
        })
        .join('');
    })
    .join('');

  const inlineReflistGroups = Array.from(inlineGroupsSet);

  return {
    processedMarkdown,
    references,
    hasInlineReflist: inlineReflistGroups.length > 0,
    inlineReflistGroups,
  };
}

export type InfoboxType =
  | 'general'
  | 'user'
  | 'biography'
  | 'character'
  | 'country'
  | 'location'
  | 'architecture'
  | 'book'
  | 'music'
  | 'game'
  | 'media'
  | 'sport'
  | 'food'
  | 'law'
  | 'organization'
  | 'project'
  | 'event'
  | 'species'
  | 'medicine'
  | 'astronomy'
  | 'science'
  | 'vehicle'
  | 'software'
  | 'item'
  | 'award';

export type InfoboxLayout = 'right' | 'left' | 'full';

export interface InfoboxField {
  key: string;
  value: string;
}

export interface InfoboxBlock {
  type: InfoboxType;
  title: string;
  subtitle?: string;
  image?: string;
  imageCaption?: string;
  layout: InfoboxLayout;
  fields: InfoboxField[];
}

export interface InfoboxPreset {
  type: InfoboxType;
  label: string;
  description: string;
  defaultTitle: string;
  defaultSubtitle: string;
  suggestedFields: InfoboxField[];
}

export const INFOBOX_TYPE_PRESETS: InfoboxPreset[] = [
  {
    type: 'general',
    label: 'General',
    description: 'Clean summary card for general wiki topics and concepts.',
    defaultTitle: 'Topic Overview',
    defaultSubtitle: 'Reference summary',
    suggestedFields: [
      { key: 'Category', value: 'Core Documentation' },
      { key: 'Status', value: 'Active' },
      { key: 'Related', value: '[[start|Home]]' },
    ],
  },
  {
    type: 'user',
    label: 'User / Collaborator',
    description: 'Identification card for wiki collaborators and personal user pages.',
    defaultTitle: 'Collaborator Name',
    defaultSubtitle: 'Wiki Collaborator',
    suggestedFields: [
      { key: 'Handle', value: ':member-slug' },
      { key: 'Member ID', value: '`uid-prefix`' },
      { key: 'Discussion', value: '[[start|Talk Page]]' },
      { key: 'Role', value: 'Collaborator' },
      { key: 'Status', value: 'Active' },
    ],
  },
  {
    type: 'character',
    label: 'Character',
    description: 'Biographical dossier for people, heroes, or historical figures.',
    defaultTitle: 'Character Name',
    defaultSubtitle: 'Title or role',
    suggestedFields: [
      { key: 'Alias', value: 'Known nickname' },
      { key: 'Affiliation', value: 'Guild or faction' },
      { key: 'Origin', value: 'Homeland or birthplace' },
      { key: 'Status', value: 'Active' },
      { key: 'First Appearance', value: 'Chapter 1' },
    ],
  },
  {
    type: 'location',
    label: 'Location',
    description: 'Geographic specs for cities, regions, landmarks, or realms.',
    defaultTitle: 'Location Name',
    defaultSubtitle: 'Region or realm',
    suggestedFields: [
      { key: 'Type', value: 'Citadel / Settlement' },
      { key: 'Region', value: 'Northern Marches' },
      { key: 'Climate', value: 'Temperate' },
      { key: 'Population', value: '~42,000' },
      { key: 'Governance', value: 'Council Charter' },
    ],
  },
  {
    type: 'item',
    label: 'Item / Artifact',
    description: 'Specifications for tools, relics, equipment, or collectibles.',
    defaultTitle: 'Artifact Name',
    defaultSubtitle: 'Item classification',
    suggestedFields: [
      { key: 'Category', value: 'Relic' },
      { key: 'Rarity', value: 'Unique' },
      { key: 'Creator', value: 'Unknown artisan' },
      { key: 'Origin', value: 'First Era' },
      { key: 'Properties', value: 'Lightweight, resonant' },
    ],
  },
  {
    type: 'organization',
    label: 'Organization',
    description: 'Profiles for factions, teams, guilds, or institutions.',
    defaultTitle: 'Organization Name',
    defaultSubtitle: 'Motto or mandate',
    suggestedFields: [
      { key: 'Type', value: 'Collaborative Guild' },
      { key: 'Leader', value: 'Archivist Council' },
      { key: 'Headquarters', value: 'Central Archive' },
      { key: 'Founded', value: '2024' },
      { key: 'Alignment', value: 'Open Knowledge' },
    ],
  },
  {
    type: 'project',
    label: 'Project / System',
    description: 'Technical card for software modules, systems, or initiatives.',
    defaultTitle: 'System Module',
    defaultSubtitle: 'Technical specification',
    suggestedFields: [
      { key: 'Status', value: 'Production' },
      { key: 'Version', value: 'v1.0.0' },
      { key: 'Maintainer', value: 'Core Team' },
      { key: 'Stack', value: 'TypeScript, Firebase' },
      { key: 'License', value: 'Apache-2.0' },
    ],
  },
  {
    type: 'event',
    label: 'Event / History',
    description: 'Chronological card for historical events, elections, treaties, conflicts, or festivals.',
    defaultTitle: 'Historical Event',
    defaultSubtitle: 'Date & significance',
    suggestedFields: [
      { key: 'Date', value: '2026' },
      { key: 'Location', value: 'São Paulo, Brazil' },
      { key: 'Participants', value: 'Key figures or entities' },
      { key: 'Outcome', value: 'Summary of resolution' },
      { key: 'Significance', value: 'Primary historical impact' },
    ],
  },
  {
    type: 'media',
    label: 'Media / Work',
    description: 'Bibliographic & creative dossier for films, books, music albums, series, games, or comics.',
    defaultTitle: 'Work Title',
    defaultSubtitle: 'Film / Book / Album / Game',
    suggestedFields: [
      { key: 'Creator', value: 'Author or director' },
      { key: 'Genre', value: 'Reference / Drama' },
      { key: 'Release date', value: '2026' },
      { key: 'Publisher / Studio', value: 'Independent Press' },
      { key: 'Language', value: 'Portuguese / English' },
    ],
  },
  {
    type: 'species',
    label: 'Species / Biology',
    description: 'Taxonomic card for flora, fauna, fungi, microorganisms, and prehistoric life.',
    defaultTitle: 'Binomial Name',
    defaultSubtitle: 'Taxonomic classification',
    suggestedFields: [
      { key: 'Kingdom', value: 'Animalia / Plantae' },
      { key: 'Phylum', value: 'Chordata' },
      { key: 'Class', value: 'Mammalia' },
      { key: 'Conservation status', value: 'Least Concern' },
      { key: 'Habitat', value: 'Atlantic Forest' },
    ],
  },
  {
    type: 'science',
    label: 'Science / Medicine',
    description: 'Structured reference card for elements, compounds, astronomy, theorems, and health.',
    defaultTitle: 'Scientific Subject',
    defaultSubtitle: 'Physical / Chemical / Medical data',
    suggestedFields: [
      { key: 'Classification', value: 'Natural / Formal Science' },
      { key: 'Formula / Symbol', value: 'E = mc²' },
      { key: 'Discovery', value: 'Researcher & year' },
      { key: 'Key Properties', value: 'Primary measurable traits' },
    ],
  },
  {
    type: 'vehicle',
    label: 'Vehicle / Craft',
    description: 'Engineering specs for aircraft, ships, spacecraft, trains, and automobiles.',
    defaultTitle: 'Vehicle Model',
    defaultSubtitle: 'Engineering class',
    suggestedFields: [
      { key: 'Type', value: 'Transport / Spacecraft' },
      { key: 'Manufacturer', value: 'Builder name' },
      { key: 'First flight / launch', value: 'Year' },
      { key: 'Primary user', value: 'Operator or agency' },
      { key: 'Status', value: 'In service' },
    ],
  },
  {
    type: 'software',
    label: 'Software / Digital',
    description: 'Specs for apps, operating systems, AI models, databases, browsers, and web platforms.',
    defaultTitle: 'Software Name',
    defaultSubtitle: 'Application / Platform',
    suggestedFields: [
      { key: 'Developer', value: 'Author or organization' },
      { key: 'Written in', value: 'TypeScript, Rust' },
      { key: 'Operating system', value: 'Cross-platform / Web' },
      { key: 'Latest release', value: 'v1.0.0' },
      { key: 'License', value: 'MIT / Apache-2.0' },
    ],
  },
  {
    type: 'biography',
    label: 'Biography / Person',
    description: 'Encyclopedic dossier for historical figures, scientists, artists, leaders, and public personalities.',
    defaultTitle: 'Full Name',
    defaultSubtitle: 'Profession or historical role',
    suggestedFields: [
      { key: 'Born', value: 'Date and birthplace' },
      { key: 'Nationality', value: 'Country' },
      { key: 'Occupation', value: 'Primary field or role' },
      { key: 'Notable works', value: 'Major achievements' },
      { key: 'Known for', value: 'Primary contribution' },
    ],
  },
  {
    type: 'country',
    label: 'Country / Territory',
    description: 'Geopolitical card for nations, sovereign states, federative units, and major cities.',
    defaultTitle: 'Territory Name',
    defaultSubtitle: 'Official full name',
    suggestedFields: [
      { key: 'Capital', value: 'Capital city' },
      { key: 'Official language', value: 'Language(s)' },
      { key: 'Government', value: 'Constitutional system' },
      { key: 'Population', value: 'Latest estimate' },
      { key: 'Currency', value: 'Official currency' },
    ],
  },
  {
    type: 'architecture',
    label: 'Architecture / Landmark',
    description: 'Structural card for buildings, bridges, monuments, museums, and heritage sites.',
    defaultTitle: 'Structure Name',
    defaultSubtitle: 'Architectural landmark',
    suggestedFields: [
      { key: 'Location', value: 'City, Country' },
      { key: 'Architect', value: 'Lead designer or firm' },
      { key: 'Architectural style', value: 'Modernist / Classical' },
      { key: 'Completed', value: 'Year opened' },
      { key: 'Height / Area', value: 'Key dimensions' },
    ],
  },
  {
    type: 'book',
    label: 'Book / Publication',
    description: 'Bibliographic card for books, novels, monographs, journals, and reference works.',
    defaultTitle: 'Book Title',
    defaultSubtitle: 'Original edition',
    suggestedFields: [
      { key: 'Author', value: 'Author name' },
      { key: 'Genre', value: 'Non-fiction / Essay / Novel' },
      { key: 'Publisher', value: 'Publishing house' },
      { key: 'Published', value: 'Year' },
      { key: 'Pages / ISBN', value: '320 pp. · ISBN 978-...' },
    ],
  },
  {
    type: 'music',
    label: 'Music / Album / Track',
    description: 'Discographic dossier for albums, singles, symphonies, bands, and musical genres.',
    defaultTitle: 'Album or Track Title',
    defaultSubtitle: 'Studio album / Single',
    suggestedFields: [
      { key: 'Artist', value: 'Performer or composer' },
      { key: 'Released', value: 'Release date' },
      { key: 'Genre', value: 'Musical style' },
      { key: 'Length', value: 'Duration' },
      { key: 'Label', value: 'Record label' },
    ],
  },
  {
    type: 'game',
    label: 'Game / Interactive',
    description: 'Technical and release dossier for video games, tabletop RPGs, and board games.',
    defaultTitle: 'Game Title',
    defaultSubtitle: 'Interactive title',
    suggestedFields: [
      { key: 'Developer', value: 'Studio or designer' },
      { key: 'Publisher', value: 'Publishing label' },
      { key: 'Genre', value: 'Strategy / RPG / Simulation' },
      { key: 'Platforms', value: 'PC, Web, Console' },
      { key: 'Release', value: 'Year' },
    ],
  },
  {
    type: 'sport',
    label: 'Sport / Club / League',
    description: 'Athletic profile for sports clubs, national teams, championships, and Olympic competitions.',
    defaultTitle: 'Club or Competition',
    defaultSubtitle: 'Sports entity',
    suggestedFields: [
      { key: 'Sport', value: 'Football / Athletics' },
      { key: 'Founded', value: 'Year' },
      { key: 'Venue / Stadium', value: 'Home arena' },
      { key: 'League', value: 'Division or federation' },
      { key: 'Titles', value: 'Major championships' },
    ],
  },
  {
    type: 'food',
    label: 'Food / Culinary',
    description: 'Gastronomic card for traditional dishes, beverages, ingredients, and recipes.',
    defaultTitle: 'Dish Name',
    defaultSubtitle: 'Culinary specialty',
    suggestedFields: [
      { key: 'Origin', value: 'Region or country' },
      { key: 'Course', value: 'Main course / Dessert / Beverage' },
      { key: 'Main ingredients', value: 'Key components' },
      { key: 'Serving temperature', value: 'Hot / Chilled' },
    ],
  },
  {
    type: 'law',
    label: 'Law / Treaty / Policy',
    description: 'Juridical summary for statutes, constitutions, international treaties, and landmark rulings.',
    defaultTitle: 'Legal Instrument',
    defaultSubtitle: 'Statute / Treaty / Ruling',
    suggestedFields: [
      { key: 'Jurisdiction', value: 'National / International' },
      { key: 'Enacted / Signed', value: 'Date' },
      { key: 'Status', value: 'In force' },
      { key: 'Citation', value: 'Official registry code' },
    ],
  },
  {
    type: 'astronomy',
    label: 'Astronomy / Space',
    description: 'Astrophysical card for planets, moons, stars, exoplanets, galaxies, and space missions.',
    defaultTitle: 'Celestial Body / Mission',
    defaultSubtitle: 'Astronomical classification',
    suggestedFields: [
      { key: 'Discovery / Launch', value: 'Date & discoverer' },
      { key: 'Orbital period', value: 'Period or epoch' },
      { key: 'Distance', value: 'AU / Light-years' },
      { key: 'Radius / Mass', value: 'Physical measurements' },
    ],
  },
  {
    type: 'medicine',
    label: 'Medicine / Health',
    description: 'Clinical reference card for medical conditions, pharmacology, vaccines, and human anatomy.',
    defaultTitle: 'Medical Subject',
    defaultSubtitle: 'Clinical classification',
    suggestedFields: [
      { key: 'Specialty', value: 'Clinical field' },
      { key: 'Classification', value: 'ICD / ATC code' },
      { key: 'Symptoms / Mechanism', value: 'Primary presentation' },
      { key: 'Treatment / Management', value: 'Standard care' },
    ],
  },
  {
    type: 'award',
    label: 'Award / Honor',
    description: 'Distinction card for scientific prizes, cultural awards, medals, and honors.',
    defaultTitle: 'Award Name',
    defaultSubtitle: 'Distinction / Prize',
    suggestedFields: [
      { key: 'Awarded for', value: 'Criterion or achievement' },
      { key: 'Presenter', value: 'Awarding institution' },
      { key: 'Country', value: 'Origin' },
      { key: 'First awarded', value: 'Year' },
    ],
  },
];

const VALID_INFOBOX_TYPES = new Set<InfoboxType>([
  'general',
  'user',
  'biography',
  'character',
  'country',
  'location',
  'architecture',
  'book',
  'music',
  'game',
  'media',
  'sport',
  'food',
  'law',
  'organization',
  'project',
  'event',
  'species',
  'medicine',
  'astronomy',
  'science',
  'vehicle',
  'software',
  'item',
  'award',
]);

export interface PredefinicaoBlock {
  variant: TemplateBlockVariant;
  kicker: string;
  title?: string;
  body: string;
  author?: string;
  source?: string;
  meta?: string;
}

const VALID_TEMPLATE_VARIANTS = new Set<TemplateBlockVariant>([
  'info',
  'warning',
  'alert',
  'success',
  'stub',
  'wip',
  'disambiguation',
  'navigation',
  'quote',
  'ecosystem',
  'featured',
  'archive',
  'legal',
  'spoiler',
  'definition',
]);

export interface ReflistBlock {
  group?: string;
  columns?: 1 | 2 | 3;
  title?: string;
}

export type MarkdownSegment =
  | { kind: 'markdown'; content: string }
  | { kind: 'infobox'; infobox: InfoboxBlock }
  | { kind: 'predefinicao'; template: PredefinicaoBlock }
  | { kind: 'reflist'; reflist: ReflistBlock };

function normalizeInfoboxType(raw?: string): InfoboxType {
  const candidate = (raw ?? 'general').trim().toLowerCase() as InfoboxType;
  return VALID_INFOBOX_TYPES.has(candidate) ? candidate : 'general';
}

function normalizeTemplateVariant(raw?: string): TemplateBlockVariant {
  const candidate = (raw ?? 'info').trim().toLowerCase() as TemplateBlockVariant;
  return VALID_TEMPLATE_VARIANTS.has(candidate) ? candidate : 'info';
}

function parsePredefinicaoBody(rawVariant: string | undefined, bodyText: string): PredefinicaoBlock {
  const variant = normalizeTemplateVariant(rawVariant);
  let kicker = 'Template';
  let title: string | undefined;
  let body = '';
  let author: string | undefined;
  let source: string | undefined;
  let meta: string | undefined;

  for (const rawLine of bodyText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'kicker') {
      kicker = val || kicker;
    } else if (key === 'title') {
      title = val || undefined;
    } else if (key === 'body') {
      body = val;
    } else if (key === 'author') {
      author = val || undefined;
    } else if (key === 'source') {
      source = val || undefined;
    } else if (key === 'meta') {
      meta = val || undefined;
    }
  }

  return {
    variant,
    kicker,
    title,
    body,
    author,
    source,
    meta,
  };
}

function parseReflistBody(rawArg: string | undefined, bodyText: string): ReflistBlock {
  let group = rawArg?.trim() || undefined;
  let columns: 1 | 2 | 3 | undefined;
  let title: string | undefined;

  for (const rawLine of bodyText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'group' && val) {
      group = val;
    } else if (key === 'columns') {
      const parsed = Number.parseInt(val, 10);
      if (parsed === 1 || parsed === 2 || parsed === 3) {
        columns = parsed;
      }
    } else if (key === 'title' && val) {
      title = val;
    }
  }

  return { group, columns, title };
}

function parseInfoboxBody(rawType: string | undefined, body: string): InfoboxBlock {
  const type = normalizeInfoboxType(rawType);
  let title = '';
  let subtitle: string | undefined;
  let image: string | undefined;
  let imageCaption: string | undefined;
  let layout: InfoboxLayout = 'right';
  const fields: InfoboxField[] = [];

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;

    const rawKey = line.slice(0, colonIdx).trim();
    const value = line.slice(colonIdx + 1).trim();
    const lowerKey = rawKey.toLowerCase();

    if (lowerKey === 'title') {
      title = value;
    } else if (lowerKey === 'subtitle') {
      subtitle = value || undefined;
    } else if (lowerKey === 'image') {
      image = value || undefined;
    } else if (lowerKey === 'imagecaption' || lowerKey === 'caption' || lowerKey === 'image_caption') {
      imageCaption = value || undefined;
    } else if (lowerKey === 'layout' || lowerKey === 'align') {
      const normalizedLayout = value.toLowerCase();
      if (normalizedLayout === 'left' || normalizedLayout === 'full' || normalizedLayout === 'right') {
        layout = normalizedLayout;
      }
    } else if (rawKey && value) {
      fields.push({ key: rawKey, value });
    }
  }

  if (!title) {
    const preset = INFOBOX_TYPE_PRESETS.find((p) => p.type === type);
    title = preset?.label ?? 'Infobox';
  }

  return {
    type,
    title,
    subtitle,
    image,
    imageCaption,
    layout,
    fields,
  };
}

/**
 * Splits Markdown into plain Markdown segments, structured :::infobox blocks,
 * and :::predefinicao blocks, preserving fenced code blocks (``` ... ```) intact.
 */
export function parseMarkdownWithInfoboxes(markdown: string): MarkdownSegment[] {
  const codeChunks = markdown.split(/(```[\s\S]*?```)/g);
  const segments: MarkdownSegment[] = [];

  const pushMarkdown = (text: string) => {
    if (!text) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.kind === 'markdown') {
      prev.content += text;
    } else {
      segments.push({ kind: 'markdown', content: text });
    }
  };

  const directiveRegex =
    /^:::(infobox|predefinicao|reflist)(?:[ \t]+([a-zA-Z0-9_-]+))?[ \t]*\r?\n([\s\S]*?)^:::[ \t]*$/gm;

  for (let i = 0; i < codeChunks.length; i++) {
    const chunk = codeChunks[i];
    if (!chunk) continue;

    // Odd indices are fenced code blocks — leave verbatim as Markdown
    if (i % 2 === 1) {
      pushMarkdown(chunk);
      continue;
    }

    let lastIndex = 0;
    directiveRegex.lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = directiveRegex.exec(chunk)) !== null) {
      const before = chunk.slice(lastIndex, match.index);
      if (before) {
        pushMarkdown(before);
      }
      if (match[1] === 'predefinicao') {
        segments.push({
          kind: 'predefinicao',
          template: parsePredefinicaoBody(match[2], match[3]),
        });
      } else if (match[1] === 'reflist') {
        segments.push({
          kind: 'reflist',
          reflist: parseReflistBody(match[2], match[3]),
        });
      } else {
        segments.push({
          kind: 'infobox',
          infobox: parseInfoboxBody(match[2], match[3]),
        });
      }
      lastIndex = match.index + match[0].length;
    }

    const tail = chunk.slice(lastIndex);
    if (tail) {
      pushMarkdown(tail);
    }
  }

  return segments;
}

function cleanInfoboxLineValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function serializeInfoboxBlock(block: InfoboxBlock): string {
  const lines: string[] = [`:::infobox ${block.type}`];
  lines.push(`title: ${cleanInfoboxLineValue(block.title) || 'Untitled'}`);
  if (block.subtitle?.trim()) {
    lines.push(`subtitle: ${cleanInfoboxLineValue(block.subtitle)}`);
  }
  if (block.image?.trim()) {
    lines.push(`image: ${cleanInfoboxLineValue(block.image)}`);
  }
  if (block.imageCaption?.trim()) {
    lines.push(`imageCaption: ${cleanInfoboxLineValue(block.imageCaption)}`);
  }
  if (block.layout && block.layout !== 'right') {
    lines.push(`layout: ${block.layout}`);
  }
  for (const field of block.fields) {
    const key = cleanInfoboxLineValue(field.key).replace(/:/g, '').trim();
    const value = cleanInfoboxLineValue(field.value);
    if (key && value) {
      lines.push(`${key}: ${value}`);
    }
  }
  lines.push(':::');
  return lines.join('\n');
}

/**
 * Strips inline Markdown / Wikidot syntax from a heading line so TOC labels and
 * heading slugification match rendered heading text cleanly.
 */
function cleanHeadingDisplayText(raw: string): string {
  return raw
    .replace(/\[\d+\]\(https:\/\/wiki\.ref\/[^)]+\)/g, '')
    .replace(/<ref\b[^>]*\/>/gi, '')
    .replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/\[\[([^\]|]+?)\|([^\]]+?)\]\]/g, '$2')
    .replace(/\[\[([^\]]+?)\]\]/g, '$1')
    .replace(/\[([^\]]+?)\]\([^)]+\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .replace(/\s+#+\s*$/, '')
    .trim();
}

/**
 * Allocates deterministic, collision-free anchor IDs in document order
 * (e.g., "overview", "overview-2", "overview-3").
 */
export function createHeadingIdAllocator(): (rawText: string) => string {
  const counts = new Map<string, number>();
  return (rawText: string) => {
    const base = toWikiSlug(rawText) || 'section';
    const nextCount = (counts.get(base) ?? 0) + 1;
    counts.set(base, nextCount);
    return nextCount === 1 ? base : `${base}-${nextCount}`;
  };
}

/**
 * Extracts Table of Contents headings (H2 and H3 by default) from Markdown
 * outside fenced code blocks and :::infobox blocks, allocating anchor IDs
 * across H1–H3 in document order so anchors always match rendered heading IDs.
 */
export function extractToc(
  markdown: string,
  options?: { levels?: readonly (1 | 2 | 3)[] }
): TocItem[] {
  const allowedLevels = options?.levels ?? [2, 3];
  const lines = markdown.split(/\r?\n/);
  const items: TocItem[] = [];
  const allocateId = createHeadingIdAllocator();
  let inCodeFence = false;
  let inInfobox = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    if (!inInfobox && /^:::(?:infobox|predefinicao|reflist)(?:\s+[a-zA-Z0-9_-]+)?$/.test(trimmed)) {
      inInfobox = true;
      continue;
    }
    if (inInfobox) {
      if (trimmed === ':::') {
        inInfobox = false;
      }
      continue;
    }

    const match = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (match) {
      const level = match[1].length as 1 | 2 | 3;
      const text = cleanHeadingDisplayText(match[2]);
      if (!text) continue;
      const id = allocateId(text);
      if (allowedLevels.includes(level)) {
        items.push({ id, text, level });
      }
    }
  }

  return items;
}

export function formatRelativeTime(timestamp: Timestamp | null | undefined): string {
  if (!timestamp) return 'just now';
  const date = timestamp.toDate();
  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.max(0, Math.floor(diffMs / 1000));

  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;

  return date.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatAbsoluteTime(timestamp: Timestamp | null | undefined): string {
  if (!timestamp) return '—';
  return timestamp.toDate().toLocaleString('en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Smoothly scrolls to a DOM anchor without mutating `window.location.hash`
 * (preserving `#/page/<slug>` navigation) and applies a brief focus highlight.
 */
export function scrollToWikiAnchor(
  id: string,
  block: ScrollLogicalPosition = 'center'
): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block });
  el.classList.add('ring-2', 'ring-blue-600/40', 'bg-blue-50/70', 'dark:bg-blue-950/30', 'rounded');
  window.setTimeout(() => {
    el.classList.remove('ring-2', 'ring-blue-600/40', 'bg-blue-50/70', 'dark:bg-blue-950/30', 'rounded');
  }, 1600);
}
