import React from 'react';
import { ArrowRight, BadgeCheck, BookOpen, FilePlus2, Lock } from 'lucide-react';
import { formatCategoryDisplayName, getCategorySlugFromPage, isCategoryDescriptionSlug } from '../lib/categoryUtils';
import { buildEditDiffHash, type PageHashOptions } from '../lib/diffLinks';
import { formatAbsoluteTime, formatRelativeTime, slugToTitle } from '../lib/markdownUtils';
import { isUserOrDiscussionPage } from '../lib/wikiService';
import type { WikiPage } from '../types/wiki';

const DEFAULT_HOME_RECENT_LIMIT = 6;
const EXPANDED_HOME_RECENT_LIMIT = 12;

export function isEncyclopedicArticlePage(
  page: Pick<WikiPage, 'slug' | 'title' | 'tags' | 'category'>
): boolean {
  const slugLower = page.slug.trim().toLowerCase();
  const titleTrimmed = page.title.trim();
  const tagsLower = (page.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);

  if (!slugLower || slugLower === 'start') {
    return false;
  }

  // Exclude user / collaborator pages
  if (
    isUserOrDiscussionPage(page) ||
    slugLower.startsWith('user-') ||
    slugLower.startsWith('usuario-') ||
    slugLower.startsWith('usuário-') ||
    tagsLower.some(
      (t) => t === 'personal' || t === 'user' || t === 'user-page' || t === 'usuario' || t === 'usuário'
    ) ||
    /^\s*(?:User|Usu[aá]rio)\s*:/i.test(titleTrimmed)
  ) {
    return false;
  }

  // Exclude category description pages
  if (
    isCategoryDescriptionSlug(slugLower) ||
    getCategorySlugFromPage({ slug: page.slug, title: page.title }) !== null ||
    tagsLower.some((t) => t === 'category-page' || t === 'categoria-page')
  ) {
    return false;
  }

  // Exclude discussion / talk pages
  if (
    slugLower.endsWith('-discussion') ||
    slugLower.endsWith('-discussao') ||
    slugLower.endsWith('-talk') ||
    slugLower.startsWith('discussion-') ||
    slugLower.startsWith('discussao-') ||
    slugLower.startsWith('talk-') ||
    tagsLower.some(
      (t) => t === 'discussion' || t === 'discussao' || t === 'discussão' || t === 'talk'
    ) ||
    /^\s*(?:Talk|Discussion|Discuss[aã]o)\s*:/i.test(titleTrimmed)
  ) {
    return false;
  }

  // Exclude MediaWiki-style reusable template definition pages
  if (
    slugLower.startsWith('predefinicao-') ||
    slugLower.startsWith('template-') ||
    /^\s*(?:Template|Predefini[cç][aã]o)\s*:/i.test(titleTrimmed)
  ) {
    return false;
  }

  return true;
}

export function getRecentEncyclopedicArticles(pages: WikiPage[]): WikiPage[] {
  return pages
    .filter(isEncyclopedicArticlePage)
    .sort((a, b) => {
      const ta = a.updatedAt?.toMillis() ?? a.createdAt?.toMillis() ?? 0;
      const tb = b.updatedAt?.toMillis() ?? b.createdAt?.toMillis() ?? 0;
      if (tb !== ta) return tb - ta;
      return a.title.localeCompare(b.title, 'en-US');
    });
}

function extractArticleExcerpt(content: string, maxLength = 138): string {
  if (!content) return '';

  let cleaned = content
    // Remove fenced code blocks
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    // Remove infobox / template fenced directives
    .replace(/^:::(?:infobox|predefinicao)[^\n]*\r?\n[\s\S]*?^:::[ \t]*$/gm, ' ')
    // Remove bibliographic <ref> blocks
    .replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, ' ')
    .replace(/<ref\b[^>]*\/\s*>/gi, ' ')
    // Remove category declarations
    .replace(/\[\[\s*(?:Category|Categoria)\s*:[^\]]*\]\]/gi, ' ')
    // Remove images
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');

  // Iteratively strip {{...}} MediaWiki templates cleanly
  for (let i = 0; i < 4; i++) {
    const next = cleaned.replace(/\{\{[^{}]*\}\}/g, ' ');
    if (next === cleaned) break;
    cleaned = next;
  }

  cleaned = cleaned
    // Convert [[slug|label]] or [[slug]] to readable text
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, (_m, target: string) => slugToTitle(target.trim()))
    // Convert Markdown links [label](url) to label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove LaTeX math delimiters/blocks for clean summary prose
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$([^$\n]+)\$/g, '$1')
    // Strip Markdown heading/list/blockquote/emphasis markers
    .replace(/^\s{0,3}(?:#{1,6}|>|-|\*|\+|\d+\.)\s+/gm, '')
    .replace(/[*_`~]+/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';
  if (cleaned.length <= maxLength) return cleaned;

  const sliced = cleaned.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  const cutoff = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${cutoff.trimEnd()}…`;
}

interface HomeRecentArticlesProps {
  pages: WikiPage[];
  enableDiffLinks?: boolean;
  onSelectPage: (slug: string, options?: PageHashOptions) => void;
  onOpenRecentChanges?: () => void;
  onCreateArticle?: () => void;
}

export const HomeRecentArticles: React.FC<HomeRecentArticlesProps> = ({
  pages,
  enableDiffLinks = true,
  onSelectPage,
  onOpenRecentChanges,
  onCreateArticle,
}) => {
  const [expanded, setExpanded] = React.useState(false);

  const recentArticles = React.useMemo(
    () => getRecentEncyclopedicArticles(pages),
    [pages]
  );

  const visibleLimit = expanded ? EXPANDED_HOME_RECENT_LIMIT : DEFAULT_HOME_RECENT_LIMIT;
  const visibleArticles = React.useMemo(
    () => recentArticles.slice(0, visibleLimit),
    [recentArticles, visibleLimit]
  );

  return (
    <section
      aria-labelledby="home-recent-articles-heading"
      className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4 print:hidden"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <BookOpen className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" data-wiki-surface="link" />
            <h2
              id="home-recent-articles-heading"
              className="font-display text-xl font-semibold tracking-tight"
            >
              Recent Articles
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              ({recentArticles.length})
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Latest encyclopedic articles created or updated in this wiki (excluding user, category, and discussion pages).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {recentArticles.length > DEFAULT_HOME_RECENT_LIMIT && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              data-wiki-surface="inset"
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {expanded
                ? 'Show fewer'
                : `Show more (${Math.min(recentArticles.length, EXPANDED_HOME_RECENT_LIMIT)})`}
            </button>
          )}

          {onOpenRecentChanges && recentArticles.length > 0 && (
            <button
              type="button"
              onClick={onOpenRecentChanges}
              data-wiki-surface="inset"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>All recent changes</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {visibleArticles.length === 0 ? (
        <div
          data-wiki-surface="inset"
          className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No encyclopedic articles published yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create your first article to populate this home feed (user, category, and discussion pages are kept separate).
            </p>
          </div>

          {onCreateArticle && (
            <button
              type="button"
              onClick={onCreateArticle}
              data-wiki-surface="accent"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5 shrink-0" />
              <span>Create Article</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleArticles.map((page) => {
            const excerpt = extractArticleExcerpt(page.content);
            const categoryLabel = formatCategoryDisplayName(page.category);
            const timestamp = page.updatedAt ?? page.createdAt;
            const timeLabel = timestamp ? formatRelativeTime(timestamp) : 'Curated';
            const editorName = page.lastEditorName || page.authorName || 'Collaborator';

            return (
              <div
                key={page.slug}
                data-wiki-surface="inset"
                className="group flex flex-col justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] hover:border-blue-700/60 dark:hover:border-blue-500/60 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectPage(page.slug)}
                      className="text-left font-display text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors cursor-pointer break-words leading-snug focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded-xs"
                    >
                      {page.title}
                    </button>
                    <span className="inline-flex items-center gap-1.5 mt-1 shrink-0">
                      {page.isCertified && (
                        <span
                          title={
                            page.certifiedByName
                              ? `Certified Article · Verified by Bureaucrat ${page.certifiedByName}`
                              : 'Certified Article'
                          }
                          aria-label="Certified article"
                          className="inline-flex items-center text-emerald-700 dark:text-emerald-400"
                        >
                          <BadgeCheck className="w-4 h-4 shrink-0" />
                        </span>
                      )}
                      {(page.isLocked || page.visibility === 'private') && (
                        <Lock
                          className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0"
                          aria-label={
                            page.visibility === 'private' ? 'Private article' : 'Editing locked'
                          }
                        />
                      )}
                    </span>
                  </div>

                  {excerpt && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {excerpt}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {categoryLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className="tabular-nums"
                      title={timestamp ? formatAbsoluteTime(timestamp) : 'Built-in editorial entry'}
                    >
                      {timeLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[11rem]">{editorName}</span>
                  </div>

                  <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums shrink-0">
                    <span>v{page.version}</span>
                    {enableDiffLinks && page.version > 1 && (
                      <a
                        href={buildEditDiffHash(page.slug, page.version)}
                        onClick={(e) => {
                          if (
                            e.metaKey ||
                            e.ctrlKey ||
                            e.shiftKey ||
                            e.altKey ||
                            e.button !== 0
                          ) {
                            return;
                          }
                          e.preventDefault();
                          onSelectPage(page.slug, {
                            tab: 'history',
                            diff: page.version,
                            oldid: 'prev',
                          });
                        }}
                        title={`View diff for ${page.title} (v${page.version})`}
                        data-wiki-surface="link"
                        className="text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        diff
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
