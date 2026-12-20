import React from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Ban,
  BookOpen,
  Check,
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  FileCode2,
  Globe,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  type ImportedArticlePayload,
  isBlockedWikipediaUrl,
  normalizeImporterSlug,
  type PopularEnglishArticleItem,
} from '../lib/articleImporter';
import {
  fetchGovernanceBots,
  type ResolvedGovernanceBot,
  verifyNewArticleWithBots,
} from '../lib/governanceBotsService';
import { createWikiPage } from '../lib/wikiService';
import {
  type PageVisibility,
  VALIDATION_LIMITS,
  WIKI_CATEGORIES,
  type WikiPage,
} from '../types/wiki';
import { ArticleViewer } from './ArticleViewer';

interface EnglishArticleImporterViewProps {
  siteTitle?: string;
  user: User | null;
  isBureaucrat: boolean;
  isGovernanceReady?: boolean;
  isBlocked: boolean;
  existingSlugs: Set<string>;
  wikiPages: WikiPage[];
  externalLinkPrefix?: string;
  encodeExternalLinkTarget?: boolean;
  onSelectPage: (slug: string) => void;
  onSelectCategory?: (slug: string) => void;
  onOpenAllCategories?: () => void;
  onSignIn: () => void;
  onNotify?: (notice: {
    tone: 'success' | 'info' | 'warning';
    title: string;
    description: string;
  }) => void;
}

type FeedTopicFilter = 'all' | 'top-web' | 'science' | 'technology' | 'world';

interface BatchImportResult {
  url: string;
  title: string;
  status: 'imported' | 'failed';
  slug?: string;
  error?: string;
}

function resolveUniqueSlug(baseSlug: string, usedSlugs: Set<string>): string {
  const normalizedBase =
    normalizeImporterSlug(baseSlug).slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH - 12) ||
    'imported-article';
  if (!usedSlugs.has(normalizedBase)) {
    return normalizedBase;
  }
  for (let i = 2; i < 200; i++) {
    const candidate = `${normalizedBase}-${i}`.slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH);
    if (!usedSlugs.has(candidate)) {
      return candidate;
    }
  }
  return `${normalizedBase}-${Date.now().toString(36)}`.slice(0, VALIDATION_LIMITS.SLUG_MAX_LENGTH);
}

const SUGGESTED_NON_WIKI_SOURCES = [
  { label: 'NASA Science', url: 'https://science.nasa.gov/universe/' },
  { label: 'MDN Web Docs', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview' },
  { label: 'Britannica', url: 'https://www.britannica.com/technology/World-Wide-Web' },
  { label: 'Stanford Encyclopedia', url: 'https://plato.stanford.edu/entries/turing/' },
];

export const EnglishArticleImporterView: React.FC<EnglishArticleImporterViewProps> = ({
  siteTitle = 'WazzimaGiygg Maker',
  user,
  isBureaucrat,
  isGovernanceReady = true,
  isBlocked,
  existingSlugs,
  wikiPages,
  externalLinkPrefix,
  encodeExternalLinkTarget = false,
  onSelectPage,
  onSelectCategory,
  onOpenAllCategories,
  onSignIn,
  onNotify,
}) => {
  const [urlInput, setUrlInput] = React.useState('');
  const [fetchingUrl, setFetchingUrl] = React.useState(false);
  const [urlError, setUrlError] = React.useState<string | null>(null);

  // Popular English feeds state
  const [feedItems, setFeedItems] = React.useState<PopularEnglishArticleItem[]>([]);
  const [feedLoading, setFeedLoading] = React.useState(true);
  const [feedError, setFeedError] = React.useState<string | null>(null);
  const [feedFetchedAt, setFeedFetchedAt] = React.useState<string>('');
  const [topicFilter, setTopicFilter] = React.useState<FeedTopicFilter>('all');
  const [feedSearch, setFeedSearch] = React.useState('');
  const [selectedFeedUrls, setSelectedFeedUrls] = React.useState<Set<string>>(() => new Set());
  const selectAllCheckboxRef = React.useRef<HTMLInputElement | null>(null);
  const [importingFeedUrl, setImportingFeedUrl] = React.useState<string | null>(null);

  // Batch import state
  const [batchRunning, setBatchRunning] = React.useState(false);
  const [batchProgress, setBatchProgress] = React.useState<{ current: number; total: number } | null>(
    null
  );
  const [batchResults, setBatchResults] = React.useState<BatchImportResult[]>([]);

  // Draft preview & save state
  const [draft, setDraft] = React.useState<ImportedArticlePayload | null>(null);
  const [draftTitle, setDraftTitle] = React.useState('');
  const [draftSlug, setDraftSlug] = React.useState('');
  const [draftCategory, setDraftCategory] = React.useState('reference');
  const [draftTagsText, setDraftTagsText] = React.useState('');
  const [draftVisibility, setDraftVisibility] = React.useState<PageVisibility>('public');
  const [draftContent, setDraftContent] = React.useState('');
  const [draftImageUrl, setDraftImageUrl] = React.useState('');
  const [previewMode, setPreviewMode] = React.useState<'rendered' | 'markdown'>('rendered');
  const [savingToDb, setSavingToDb] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [lastSavedSlug, setLastSavedSlug] = React.useState<string | null>(null);

  const canAccessImporter = Boolean(
    user && user.emailVerified && !isBlocked && isBureaucrat && isGovernanceReady
  );

  const loadPopularFeeds = React.useCallback(
    async (forceRefresh = false) => {
      if (!user || !user.emailVerified || isBlocked || !isBureaucrat || !isGovernanceReady) {
        setFeedLoading(false);
        return;
      }
      setFeedLoading(true);
      setFeedError(null);
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 20_000);
      try {
        const idToken = await user.getIdToken();
        const endpoint = forceRefresh
          ? '/api/popular-english-articles?refresh=1'
          : '/api/popular-english-articles';
        const res = await fetch(endpoint, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          signal: controller.signal,
        });
        const rawText = await res.text();
        let data: {
          items?: PopularEnglishArticleItem[];
          fetchedAt?: string;
          error?: string;
        } = {};
        if (rawText) {
          try {
            data = JSON.parse(rawText) as typeof data;
          } catch {
            if (!res.ok) {
              throw new Error(`Failed to load popular English articles (HTTP ${res.status}).`);
            }
            throw new Error('Server returned an unexpected non-JSON response for article feeds.');
          }
        }
        if (!res.ok) {
          throw new Error(data.error || `Failed to load popular English articles (HTTP ${res.status}).`);
        }
        const cleanItems = (data.items || []).filter((item) => !isBlockedWikipediaUrl(item.url));
        const cleanUrlSet = new Set(cleanItems.map((item) => item.url));
        setFeedItems(cleanItems);
        setSelectedFeedUrls((prev) => {
          if (prev.size === 0) return prev;
          const pruned = new Set(Array.from(prev).filter((url) => cleanUrlSet.has(url)));
          return pruned.size === prev.size ? prev : pruned;
        });
        setFeedFetchedAt(data.fetchedAt || '');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setFeedError('Timed out while loading popular English article feeds. Please try again.');
        } else {
          setFeedError(
            err instanceof Error ? err.message : 'Unable to reach popular English article feeds.'
          );
        }
      } finally {
        window.clearTimeout(timeoutId);
        setFeedLoading(false);
      }
    },
    [user, isBlocked, isBureaucrat, isGovernanceReady]
  );

  React.useEffect(() => {
    if (!canAccessImporter) {
      setFeedItems([]);
      setFeedLoading(false);
      return;
    }
    void loadPopularFeeds(false);
  }, [canAccessImporter, loadPopularFeeds]);

  const populateDraft = React.useCallback(
    (payload: ImportedArticlePayload) => {
      const uniqueSlug = resolveUniqueSlug(payload.suggestedSlug, existingSlugs);
      const certifiedTags = Array.from(
        new Set(['certified', 'english-import', ...payload.tags])
      ).slice(0, VALIDATION_LIMITS.TAGS_MAX_COUNT);
      setDraft(payload);
      setDraftTitle(payload.title);
      setDraftSlug(uniqueSlug);
      setDraftCategory(payload.category || 'reference');
      setDraftTagsText(certifiedTags.join(', '));
      setDraftVisibility('public');
      setDraftContent(payload.wikiContent);
      setDraftImageUrl(payload.imageUrl || '');
      setSaveError(null);
      setLastSavedSlug(null);
      setPreviewMode('rendered');
    },
    [existingSlugs]
  );

  const requestConvertedArticle = async (targetUrl: string): Promise<ImportedArticlePayload> => {
    if (!user || !isBureaucrat || !user.emailVerified || isBlocked) {
      throw new Error('Only verified Bureaucrats may import English articles.');
    }
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      throw new Error('Please provide a valid English article URL.');
    }
    if (isBlockedWikipediaUrl(trimmed)) {
      throw new Error(
        'Wikipedia and Wikimedia Foundation URLs are strictly blocked by this importer.'
      );
    }

    const idToken = await user.getIdToken();
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20_000);
    let res: Response;
    let rawText = '';
    try {
      res = await fetch('/api/import-article', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ url: trimmed }),
        signal: controller.signal,
      });
      rawText = await res.text();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Timed out while fetching and converting this article. Please try again.');
      }
      throw err;
    } finally {
      window.clearTimeout(timeoutId);
    }

    let data: Partial<ImportedArticlePayload> & { error?: string } = {};
    if (rawText) {
      try {
        data = JSON.parse(rawText) as typeof data;
      } catch {
        if (!res.ok) {
          throw new Error(`Could not fetch or convert this article (HTTP ${res.status}).`);
        }
        throw new Error('Server returned an unexpected non-JSON response while importing.');
      }
    }
    if (!res.ok || !data.title || !data.wikiContent) {
      throw new Error(data.error || 'Could not fetch or convert this article into Wiki format.');
    }
    return data as ImportedArticlePayload;
  };

  const handleFetchFromUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setUrlError('Enter an English article URL (excluding Wikipedia).');
      return;
    }
    if (isBlockedWikipediaUrl(trimmed)) {
      setUrlError(
        'Wikipedia and Wikimedia Foundation domains are strictly excluded. Enter any other authoritative English website.'
      );
      return;
    }

    setFetchingUrl(true);
    try {
      const converted = await requestConvertedArticle(trimmed);
      populateDraft(converted);
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Import conversion failed.');
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleLoadFeedItem = async (item: PopularEnglishArticleItem) => {
    setUrlError(null);
    setImportingFeedUrl(item.url);
    try {
      const converted = await requestConvertedArticle(item.url);
      populateDraft(converted);
    } catch (err) {
      setUrlError(
        err instanceof Error
          ? `Could not fetch "${item.title}": ${err.message}`
          : `Could not fetch "${item.title}".`
      );
    } finally {
      setImportingFeedUrl(null);
    }
  };

  const toggleFeedSelection = (url: string) => {
    setSelectedFeedUrls((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };

  const handleSaveDraftToDatabase = async () => {
    if (!draft || !user) return;
    if (!isBureaucrat) {
      setSaveError('Only verified Bureaucrats may certify and import English articles.');
      return;
    }
    if (!user.emailVerified) {
      setSaveError('Please verify your email address before saving certified articles to Firestore.');
      return;
    }
    if (isBlocked) {
      setSaveError('Your account is currently blocked from publishing wiki pages.');
      return;
    }

    const normalizedSlug = normalizeImporterSlug(draftSlug);
    if (!normalizedSlug) {
      setSaveError('Please provide a valid URL slug (letters, numbers, hyphens).');
      return;
    }
    if (existingSlugs.has(normalizedSlug)) {
      setSaveError(
        `A wiki page with slug ":${normalizedSlug}" already exists. Adjust the slug before importing.`
      );
      return;
    }

    const parsedUserTags = draftTagsText
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const cleanTags = Array.from(
      new Set(['certified', 'english-import', ...parsedUserTags])
    ).slice(0, VALIDATION_LIMITS.TAGS_MAX_COUNT);

    setSavingToDb(true);
    setSaveError(null);
    try {
      const savedSlug = await createWikiPage(
        {
          slug: normalizedSlug,
          title: draftTitle.trim() || draft.title,
          content: draftContent,
          category: draftCategory.trim() || 'reference',
          tags: cleanTags,
          visibility: draftVisibility,
          isLocked: false,
          headerImageUrl: draftImageUrl.trim(),
          summary: `Certified English article imported from ${draft.sourceName} (${draft.sourceUrl})`,
          certification: {
            isCertified: true,
            certificationLevel: 'imported-certified',
            certifiedSourceUrl: draft.sourceUrl,
          },
        },
        user
      );
      setLastSavedSlug(savedSlug);

      const actorName = user.displayName || user.email?.split('@')[0] || 'Bureaucrat';
      const botReport = await verifyNewArticleWithBots({
        article: {
          slug: savedSlug,
          title: draftTitle.trim() || draft.title,
          content: draftContent,
          category: draftCategory.trim() || 'reference',
          tags: cleanTags,
          visibility: draftVisibility,
          authorId: user.uid,
          authorName: actorName,
          isCertified: true,
          certificationLevel: 'imported-certified',
          certifiedBy: user.uid,
          certifiedByName: actorName,
          certifiedSourceUrl: draft.sourceUrl,
        },
        actor: user,
        actorIsBureaucrat: isBureaucrat,
        wikiPages,
      });

      const botNote = !botReport.checked
        ? ''
        : botReport.passed
        ? ' Automatic bot verification passed.'
        : ` Bot flagged ${botReport.issues.length} item(s): ${botReport.issues
            .map((i) => i.title)
            .slice(0, 2)
            .join(' · ')}.`;

      onNotify?.({
        tone: botReport.checked && !botReport.passed ? 'warning' : 'success',
        title: 'Certified English article imported to Wiki DB',
        description: `"${draftTitle}" saved and certified as :${savedSlug} with full source references.${botNote}`,
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save certified imported article.');
    } finally {
      setSavingToDb(false);
    }
  };

  const handleBatchImportSelected = async () => {
    if (
      !user ||
      !user.emailVerified ||
      !isBureaucrat ||
      isBlocked ||
      selectedFeedUrls.size === 0
    ) {
      return;
    }

    const selectedItems = feedItems.filter((item) => selectedFeedUrls.has(item.url));
    if (selectedItems.length === 0) return;

    setBatchRunning(true);
    setBatchResults([]);
    setBatchProgress({ current: 0, total: selectedItems.length });

    const usedSlugs = new Set<string>(existingSlugs);
    const results: BatchImportResult[] = [];
    const actorName = user.displayName || user.email?.split('@')[0] || 'Bureaucrat';
    let cachedBots: ResolvedGovernanceBot[] | undefined;
    try {
      cachedBots = await fetchGovernanceBots();
    } catch {
      cachedBots = undefined;
    }
    let totalBotIssues = 0;

    for (let i = 0; i < selectedItems.length; i++) {
      const item = selectedItems[i];
      setBatchProgress({ current: i + 1, total: selectedItems.length });

      try {
        const converted = await requestConvertedArticle(item.url);
        const slug = resolveUniqueSlug(converted.suggestedSlug, usedSlugs);
        usedSlugs.add(slug);

        const certifiedTags = Array.from(
          new Set(['certified', 'english-import', ...converted.tags])
        ).slice(0, VALIDATION_LIMITS.TAGS_MAX_COUNT);

        await createWikiPage(
          {
            slug,
            title: converted.title,
            content: converted.wikiContent,
            category: converted.category || 'reference',
            tags: certifiedTags,
            visibility: 'public',
            isLocked: false,
            headerImageUrl: converted.imageUrl || '',
            summary: `Certified English article batch-imported from ${converted.sourceName} (${converted.sourceUrl})`,
            certification: {
              isCertified: true,
              certificationLevel: 'imported-certified',
              certifiedSourceUrl: converted.sourceUrl,
            },
          },
          user
        );

        const botReport = await verifyNewArticleWithBots({
          article: {
            slug,
            title: converted.title,
            content: converted.wikiContent,
            category: converted.category || 'reference',
            tags: certifiedTags,
            visibility: 'public',
            authorId: user.uid,
            authorName: actorName,
            isCertified: true,
            certificationLevel: 'imported-certified',
            certifiedBy: user.uid,
            certifiedByName: actorName,
            certifiedSourceUrl: converted.sourceUrl,
          },
          actor: user,
          actorIsBureaucrat: isBureaucrat,
          wikiPages,
          bots: cachedBots,
        });
        totalBotIssues += botReport.issues.length;

        results.push({
          url: item.url,
          title: converted.title,
          status: 'imported',
          slug,
        });
      } catch (err) {
        results.push({
          url: item.url,
          title: item.title,
          status: 'failed',
          error: err instanceof Error ? err.message : 'Import failed',
        });
      }
      setBatchResults([...results]);
    }

    setBatchRunning(false);
    setSelectedFeedUrls(new Set());

    const okCount = results.filter((r) => r.status === 'imported').length;
    const botSummarySuffix =
      okCount > 0
        ? totalBotIssues > 0
          ? ` Bots detected ${totalBotIssues} audit item(s) across imported articles.`
          : ' All imported articles passed automatic bot verification.'
        : '';
    onNotify?.({
      tone: okCount > 0 ? (totalBotIssues > 0 ? 'warning' : 'success') : 'warning',
      title: `Certified batch import finished (${okCount}/${results.length})`,
      description:
        okCount > 0
          ? `${okCount} Certified English article${okCount === 1 ? '' : 's'} imported into the wiki database with verified citations.${botSummarySuffix}`
          : 'No selected articles could be imported.',
    });
  };

  const filteredFeedItems = React.useMemo(() => {
    const q = feedSearch.trim().toLowerCase();
    return feedItems.filter((item) => {
      if (topicFilter !== 'all' && item.topic !== topicFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.sourceName.toLowerCase().includes(q) ||
        item.domain.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [feedItems, topicFilter, feedSearch]);

  const selectedVisibleCount = React.useMemo(
    () => filteredFeedItems.filter((item) => selectedFeedUrls.has(item.url)).length,
    [filteredFeedItems, selectedFeedUrls]
  );
  const allVisibleSelected =
    filteredFeedItems.length > 0 && selectedVisibleCount === filteredFeedItems.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  React.useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const handleToggleSelectAllVisible = () => {
    if (filteredFeedItems.length === 0 || batchRunning) return;
    setSelectedFeedUrls((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        filteredFeedItems.forEach((item) => next.delete(item.url));
      } else {
        filteredFeedItems.forEach((item) => next.add(item.url));
      }
      return next;
    });
  };

  const handleClearAllSelection = () => {
    if (batchRunning) return;
    setSelectedFeedUrls(new Set());
  };

  const inputLooksWikipedia = isBlockedWikipediaUrl(urlInput);
  const normalizedDraftSlug = normalizeImporterSlug(draftSlug);
  const slugConflict = Boolean(
    normalizedDraftSlug && existingSlugs.has(normalizedDraftSlug) && lastSavedSlug !== normalizedDraftSlug
  );

  if (user && !isGovernanceReady) {
    return (
      <div className="space-y-4 py-6" aria-busy="true" aria-label="Verifying Bureaucrat credentials">
        <div className="h-4 w-56 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-8 w-80 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-24 w-full rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      </div>
    );
  }

  if (!canAccessImporter) {
    return (
      <div className="py-8 space-y-5">
        <div className="text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
          wiki / import-english-articles · Bureaucrat-Only Certified Access
        </div>

        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] space-y-4 max-w-2xl">
          <div className="flex items-start gap-3">
            {!user || !isBureaucrat ? (
              <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <Lock className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                Bureaucrat Access Required
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {!user
                  ? `Only verified ${siteTitle} Bureaucrats may import external English articles into the wiki database. Every imported article must be published as a Certified Article with verified non-Wikipedia origin.`
                  : isBlocked
                    ? 'This account is currently blocked and cannot access the Bureaucrat article importer.'
                    : !user.emailVerified
                      ? 'Email verification and Bureaucrat role privileges are required to import and certify external English articles.'
                      : `Your account does not hold the Bureaucrat role. Only Bureaucrats may import English articles, and all imported entries must carry official Certified Article verification.`}
              </p>
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            {!user && (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Sign in with Google</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectPage('start')}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Return to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Editorial Header */}
      <header className="pb-6 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
          wiki / import-english-articles · Bureaucrat-Only · Certified Articles · Wikipedia Excluded
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 text-balance">
              Bureaucrat Certified English Article Importer
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Fetch trending, high-readership English articles from the open web or any direct URL,
              structure them with an Infobox, clean Wiki sections, and numbered{' '}
              <code className="font-mono text-xs px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                &lt;ref&gt;
              </code>{' '}
              citations, and publish them exclusively as <strong>Certified Articles</strong> in{' '}
              {siteTitle}&rsquo;s database.
            </p>
          </div>
          <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-1.5 rounded-lg">
              <BadgeCheck className="w-4 h-4 shrink-0" />
              <span>Bureaucrat-Certified Output</span>
            </div>
            <div className="flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-1.5 rounded-lg">
              <Ban className="w-4 h-4 shrink-0" />
              <span>Wikipedia &amp; Wikimedia domains excluded</span>
            </div>
          </div>
        </div>
      </header>

      {/* Section 1: Direct English URL Import */}
      <section className="space-y-3" aria-label="Import English article by URL">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Link2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
            <span>Import Any English Web Article by URL</span>
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Extracts author, publisher, publication date, sections &amp; outbound sources
          </span>
        </div>

        <form onSubmit={(e) => void handleFetchFromUrl(e)} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (urlError) setUrlError(null);
              }}
              placeholder="https://science.nasa.gov/... or https://www.bbc.com/..."
              aria-label="English article URL to import"
              className={`w-full pl-9 pr-3 py-2 text-sm rounded-lg border bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none ${
                inputLooksWikipedia
                  ? 'border-red-500 dark:border-red-600 focus:border-red-600'
                  : 'border-slate-300 dark:border-slate-700 focus:border-blue-700'
              }`}
            />
          </div>

          <button
            type="submit"
            disabled={fetchingUrl || inputLooksWikipedia}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {fetchingUrl ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Fetching &amp; Converting...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Fetch &amp; Convert to Wiki</span>
              </>
            )}
          </button>
        </form>

        {/* Suggested Non-Wiki Authoritative Domains */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-600 dark:text-slate-300">Example sources:</span>
          {SUGGESTED_NON_WIKI_SOURCES.map((example) => (
            <button
              key={example.url}
              type="button"
              onClick={() => {
                setUrlInput(example.url);
                setUrlError(null);
              }}
              className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {example.label}
            </button>
          ))}
        </div>

        {(inputLooksWikipedia || urlError) && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-300 dark:border-red-800/80 bg-red-50 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {inputLooksWikipedia
                ? 'Blocked: Wikipedia and Wikimedia Foundation URLs are excluded. Please provide an independent English source URL.'
                : urlError}
            </span>
          </div>
        )}
      </section>

      {/* Section 2: Draft Wiki Conversion Preview & Editor -> Save to Firestore */}
      {draft && (
        <section
          aria-label="Converted Wiki article preview and database import"
          className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-slate-50/60 dark:bg-[#0b0f17] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-mono text-blue-700 dark:text-blue-400">
                READY FOR WIKI DATABASE · {draft.sourceDomain} · {draft.wordCount} words ·{' '}
                {draft.references.length} verified sources
              </div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                Review &amp; Save Wiki Version
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewMode('rendered')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  previewMode === 'rendered'
                    ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Rendered Wiki</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('markdown')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  previewMode === 'markdown'
                    ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-300'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Edit Wiki Markdown</span>
              </button>
            </div>
          </div>

          {/* Metadata Form Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1 md:col-span-2">
              <label
                htmlFor="import-draft-title"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Wiki Article Title
              </label>
              <input
                id="import-draft-title"
                type="text"
                maxLength={VALIDATION_LIMITS.TITLE_MAX_LENGTH}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="import-draft-slug"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Target Slug (:slug)
              </label>
              <input
                id="import-draft-slug"
                type="text"
                maxLength={VALIDATION_LIMITS.SLUG_MAX_LENGTH}
                value={draftSlug}
                onChange={(e) => setDraftSlug(e.target.value)}
                className={`w-full px-3 py-1.5 text-sm font-mono rounded-lg border bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none ${
                  slugConflict
                    ? 'border-amber-500 dark:border-amber-600'
                    : 'border-slate-300 dark:border-slate-700 focus:border-blue-700'
                }`}
              />
              {slugConflict && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                  Slug :{normalizedDraftSlug} already exists in DB.
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="import-draft-category"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Category &amp; Visibility
              </label>
              <div className="flex gap-2">
                <select
                  id="import-draft-category"
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none"
                >
                  {WIKI_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Visibility"
                  value={draftVisibility}
                  onChange={(e) => setDraftVisibility(e.target.value as PageVisibility)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none"
                >
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </div>
            </div>

            <div className="space-y-1 md:col-span-2">
              <label
                htmlFor="import-draft-tags"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Tags (comma-separated, max 8)
              </label>
              <input
                id="import-draft-tags"
                type="text"
                value={draftTagsText}
                onChange={(e) => setDraftTagsText(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
              />
            </div>

            <div className="space-y-1 md:col-span-2">
              <label
                htmlFor="import-draft-source"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Primary Source URL
              </label>
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] text-slate-600 dark:text-slate-300">
                <span className="truncate">{draft.sourceUrl}</span>
                <a
                  href={draft.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 dark:text-blue-400 shrink-0 inline-flex items-center gap-1 hover:underline"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          {/* Preview or Source Editor */}
          {previewMode === 'rendered' ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-5 sm:p-7 max-h-[560px] overflow-y-auto">
              <ArticleViewer
                content={draftContent}
                existingSlugs={existingSlugs}
                wikiPages={wikiPages}
                currentSlug={normalizedDraftSlug || 'imported-preview'}
                currentTitle={draftTitle}
                onNavigateSlug={onSelectPage}
                onSelectCategory={onSelectCategory}
                onOpenAllCategories={onOpenAllCategories}
                showToc={true}
                enableReferences={true}
                enableInfoboxes={true}
                enableTemplates={true}
                showReferencesFooter={true}
                externalLinkPrefix={externalLinkPrefix}
                encodeExternalLinkTarget={encodeExternalLinkTarget}
              />
            </div>
          ) : (
            <textarea
              aria-label="Edit generated Wiki Markdown"
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              rows={18}
              className="w-full p-4 text-xs font-mono leading-relaxed rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
            />
          )}

          {saveError && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{saveError}</span>
            </div>
          )}

          {lastSavedSlug && (
            <div className="p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>
                  Saved to database as <strong className="font-mono">:{lastSavedSlug}</strong> with
                  full attribution and references.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelectPage(lastSavedSlug)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Open Wiki Article</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Close Preview
            </button>

            <button
              type="button"
              disabled={!canAccessImporter || savingToDb || slugConflict || !normalizedDraftSlug}
              onClick={() => void handleSaveDraftToDatabase()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {savingToDb ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Certifying &amp; Saving...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Certify &amp; Import to Wiki Database</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* Section 3: Most-Read English Articles on the Internet (Excl. Wikipedia) */}
      <section className="space-y-4 pt-2" aria-label="Most-read English articles across the web">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>Most-Read English Articles on the Internet (Excl. Wikipedia)</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Live curated feed from BBC News, NPR, The Guardian, NASA, arXiv, and Hacker News Top
              Stories — Wikipedia and Wikimedia are strictly filtered out.
              {feedFetchedAt && (
                <span className="font-mono ml-1.5">
                  · Synced {feedFetchedAt.slice(0, 16).replace('T', ' ')} UTC
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {filteredFeedItems.length > 0 && (
              <button
                type="button"
                disabled={batchRunning}
                onClick={handleToggleSelectAllVisible}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 tabular-nums"
              >
                <Check className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                <span>
                  {allVisibleSelected
                    ? `Deselect all (${filteredFeedItems.length})`
                    : `Select all (${filteredFeedItems.length})`}
                </span>
              </button>
            )}

            {selectedFeedUrls.size > 0 && (
              <button
                type="button"
                disabled={!canAccessImporter || batchRunning}
                onClick={() => void handleBatchImportSelected()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
              >
                {batchRunning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      Certifying {batchProgress?.current ?? 0}/{batchProgress?.total ?? 0}...
                    </span>
                  </>
                ) : (
                  <>
                    <Database className="w-3.5 h-3.5" />
                    <span>Certify &amp; Import Selected ({selectedFeedUrls.size})</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={feedLoading}
              onClick={() => void loadPopularFeeds(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${feedLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Feed</span>
            </button>
          </div>
        </div>

        {/* Batch Import Summary */}
        {batchResults.length > 0 && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] space-y-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Batch Import Log ({batchResults.filter((r) => r.status === 'imported').length} saved,{' '}
              {batchResults.filter((r) => r.status === 'failed').length} failed)
            </div>
            <ul className="space-y-1.5 text-xs">
              {batchResults.map((res) => (
                <li
                  key={res.url}
                  className="flex flex-wrap items-center justify-between gap-2 text-slate-700 dark:text-slate-300"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    {res.status === 'imported' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                    )}
                    <span className="truncate font-medium">{res.title}</span>
                  </span>
                  {res.status === 'imported' && res.slug ? (
                    <button
                      type="button"
                      onClick={() => onSelectPage(res.slug!)}
                      className="font-mono text-blue-700 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                    >
                      Open :{res.slug}
                    </button>
                  ) : (
                    <span className="text-red-700 dark:text-red-400 shrink-0">{res.error}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Topic Filters & Feed Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
            {(
              [
                { id: 'all', label: 'All Sources' },
                { id: 'top-web', label: 'Top Web News' },
                { id: 'science', label: 'Science & Space' },
                { id: 'technology', label: 'Technology' },
                { id: 'world', label: 'World Affairs' },
              ] as Array<{ id: FeedTopicFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTopicFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  topicFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={feedSearch}
              onChange={(e) => setFeedSearch(e.target.value)}
              placeholder="Filter trending articles or sources..."
              aria-label="Filter popular English articles"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
            />
          </div>
        </div>

        {/* Feed Results */}
        {feedLoading && feedItems.length === 0 ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading English articles">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-3 w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              </div>
            ))}
          </div>
        ) : feedError ? (
          <div className="p-5 rounded-xl border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/25 text-xs text-red-800 dark:text-red-300 flex flex-wrap items-center justify-between gap-3">
            <span>{feedError}</span>
            <button
              type="button"
              onClick={() => void loadPopularFeeds(true)}
              className="px-3 py-1.5 font-medium rounded-lg border border-red-300 dark:border-red-700 bg-white dark:bg-[#0b0f17] cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredFeedItems.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            No trending English articles match your active filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0b0f17] overflow-hidden">
            <div className="px-4 sm:px-5 py-3 bg-slate-50/80 dark:bg-[#0f1623] flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-3 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                <input
                  ref={selectAllCheckboxRef}
                  type="checkbox"
                  checked={allVisibleSelected}
                  disabled={batchRunning || filteredFeedItems.length === 0}
                  onChange={handleToggleSelectAllVisible}
                  aria-label="Select all visible English articles for batch import"
                  className="rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-600 cursor-pointer shrink-0 disabled:opacity-50"
                />
                <span className="tabular-nums">
                  {allVisibleSelected
                    ? `All ${filteredFeedItems.length} visible articles selected`
                    : `Select all (${filteredFeedItems.length})`}
                </span>
              </label>

              <div className="flex items-center gap-3">
                {selectedFeedUrls.size > 0 ? (
                  <>
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {selectedFeedUrls.size} selected
                    </span>
                    <button
                      type="button"
                      disabled={batchRunning}
                      onClick={handleClearAllSelection}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      Clear selection
                    </button>
                  </>
                ) : (
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {filteredFeedItems.length} article{filteredFeedItems.length === 1 ? '' : 's'}
                  </span>
                )}
              </div>
            </div>
            {filteredFeedItems.map((item) => {
              const isSelected = selectedFeedUrls.has(item.url);
              const isLoadingThis = importingFeedUrl === item.url;

              return (
                <article
                  key={item.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={batchRunning}
                      onChange={() => toggleFeedSelection(item.url)}
                      aria-label={`Select "${item.title}" for batch import`}
                      className="mt-1 rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-600 cursor-pointer shrink-0"
                    />
                    <div className="space-y-1.5 min-w-0">
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {item.feedLabel}
                        </span>
                        <span>·</span>
                        <span>{item.domain}</span>
                        <span>·</span>
                        <span>{item.topicLabel}</span>
                        {item.publishedAt && (
                          <>
                            <span>·</span>
                            <span className="tabular-nums">{item.publishedAt}</span>
                          </>
                        )}
                      </div>

                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {item.title}
                      </h3>

                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {item.summary}
                      </p>

                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-3 pt-0.5">
                        {item.author && <span>By {item.author}</span>}
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          <span>Original source</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 sm:pt-1">
                    <button
                      type="button"
                      disabled={isLoadingThis || batchRunning}
                      onClick={() => void handleLoadFeedItem(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-blue-700/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {isLoadingThis ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Converting...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                          <span>Convert &amp; Preview</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
