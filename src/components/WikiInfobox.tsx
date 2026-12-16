import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  Award,
  BookOpen,
  Building2,
  Calendar,
  Cpu,
  ExternalLink,
  FilePlus2,
  Film,
  FlaskConical,
  Gamepad2,
  Globe,
  HeartPulse,
  ImageOff,
  Info,
  Landmark,
  Layers,
  Leaf,
  MapPin,
  Music,
  Orbit,
  Package,
  Rocket,
  Scale,
  Trophy,
  User,
  UserCheck,
  UserRound,
  Utensils,
} from 'lucide-react';
import {
  type InfoboxBlock,
  type InfoboxType,
  preprocessWikiLinks,
  sanitizeSafeImageSrc,
} from '../lib/markdownUtils';
import {
  applyExternalLinkPrefix,
  DEFAULT_EXTERNAL_LINK_PREFIX,
} from '../lib/extensionsService';

interface WikiInfoboxProps {
  infobox: InfoboxBlock;
  existingSlugs: Set<string>;
  onNavigateSlug: (slug: string) => void;
  onSelectCategory?: (slug: string) => void;
  disableFloat?: boolean;
  externalLinkPrefix?: string;
  encodeExternalLinkTarget?: boolean;
}

const TYPE_STYLES: Record<
  InfoboxType,
  {
    label: string;
    headerClass: string;
    labelClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  general: {
    label: 'General Info',
    headerClass:
      'bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700',
    labelClass: 'text-slate-600 dark:text-slate-300',
    icon: Info,
  },
  user: {
    label: 'Collaborator',
    headerClass:
      'bg-sky-50 dark:bg-sky-950/45 border-b border-sky-200/80 dark:border-sky-900/70',
    labelClass: 'text-sky-800 dark:text-sky-300',
    icon: UserCheck,
  },
  character: {
    label: 'Character',
    headerClass:
      'bg-blue-50 dark:bg-blue-950/50 border-b border-blue-200/80 dark:border-blue-900/70',
    labelClass: 'text-blue-800 dark:text-blue-300',
    icon: User,
  },
  location: {
    label: 'Location',
    headerClass:
      'bg-emerald-50 dark:bg-emerald-950/45 border-b border-emerald-200/80 dark:border-emerald-900/70',
    labelClass: 'text-emerald-800 dark:text-emerald-300',
    icon: MapPin,
  },
  item: {
    label: 'Item / Artifact',
    headerClass:
      'bg-amber-50 dark:bg-amber-950/45 border-b border-amber-200/80 dark:border-amber-900/70',
    labelClass: 'text-amber-800 dark:text-amber-300',
    icon: Package,
  },
  organization: {
    label: 'Organization',
    headerClass:
      'bg-rose-50 dark:bg-rose-950/45 border-b border-rose-200/80 dark:border-rose-900/70',
    labelClass: 'text-rose-800 dark:text-rose-300',
    icon: Building2,
  },
  project: {
    label: 'Project / System',
    headerClass:
      'bg-indigo-50 dark:bg-indigo-950/50 border-b border-indigo-200/80 dark:border-indigo-900/70',
    labelClass: 'text-indigo-800 dark:text-indigo-300',
    icon: Layers,
  },
  event: {
    label: 'Event / History',
    headerClass:
      'bg-orange-50 dark:bg-orange-950/45 border-b border-orange-200/80 dark:border-orange-900/70',
    labelClass: 'text-orange-800 dark:text-orange-300',
    icon: Calendar,
  },
  media: {
    label: 'Media / Work',
    headerClass:
      'bg-purple-50 dark:bg-purple-950/45 border-b border-purple-200/80 dark:border-purple-900/70',
    labelClass: 'text-purple-800 dark:text-purple-300',
    icon: Film,
  },
  species: {
    label: 'Species / Biology',
    headerClass:
      'bg-lime-50 dark:bg-lime-950/40 border-b border-lime-200/80 dark:border-lime-900/70',
    labelClass: 'text-lime-800 dark:text-lime-300',
    icon: Leaf,
  },
  science: {
    label: 'Science / Medicine',
    headerClass:
      'bg-teal-50 dark:bg-teal-950/45 border-b border-teal-200/80 dark:border-teal-900/70',
    labelClass: 'text-teal-800 dark:text-teal-300',
    icon: FlaskConical,
  },
  vehicle: {
    label: 'Vehicle / Craft',
    headerClass:
      'bg-cyan-50 dark:bg-cyan-950/45 border-b border-cyan-200/80 dark:border-cyan-900/70',
    labelClass: 'text-cyan-800 dark:text-cyan-300',
    icon: Rocket,
  },
  software: {
    label: 'Software / Digital',
    headerClass:
      'bg-violet-50 dark:bg-violet-950/45 border-b border-violet-200/80 dark:border-violet-900/70',
    labelClass: 'text-violet-800 dark:text-violet-300',
    icon: Cpu,
  },
  biography: {
    label: 'Biography',
    headerClass:
      'bg-blue-50 dark:bg-blue-950/45 border-b border-blue-200/80 dark:border-blue-900/70',
    labelClass: 'text-blue-800 dark:text-blue-300',
    icon: UserRound,
  },
  country: {
    label: 'Country / Territory',
    headerClass:
      'bg-emerald-50 dark:bg-emerald-950/45 border-b border-emerald-200/80 dark:border-emerald-900/70',
    labelClass: 'text-emerald-800 dark:text-emerald-300',
    icon: Globe,
  },
  architecture: {
    label: 'Architecture',
    headerClass:
      'bg-stone-100 dark:bg-stone-900/60 border-b border-stone-200 dark:border-stone-700',
    labelClass: 'text-stone-700 dark:text-stone-300',
    icon: Landmark,
  },
  book: {
    label: 'Book / Publication',
    headerClass:
      'bg-amber-50 dark:bg-amber-950/45 border-b border-amber-200/80 dark:border-amber-900/70',
    labelClass: 'text-amber-800 dark:text-amber-300',
    icon: BookOpen,
  },
  music: {
    label: 'Music / Audio',
    headerClass:
      'bg-fuchsia-50 dark:bg-fuchsia-950/45 border-b border-fuchsia-200/80 dark:border-fuchsia-900/70',
    labelClass: 'text-fuchsia-800 dark:text-fuchsia-300',
    icon: Music,
  },
  game: {
    label: 'Game / Interactive',
    headerClass:
      'bg-indigo-50 dark:bg-indigo-950/45 border-b border-indigo-200/80 dark:border-indigo-900/70',
    labelClass: 'text-indigo-800 dark:text-indigo-300',
    icon: Gamepad2,
  },
  sport: {
    label: 'Sport / Club',
    headerClass:
      'bg-green-50 dark:bg-green-950/45 border-b border-green-200/80 dark:border-green-900/70',
    labelClass: 'text-green-800 dark:text-green-300',
    icon: Trophy,
  },
  food: {
    label: 'Food / Culinary',
    headerClass:
      'bg-orange-50 dark:bg-orange-950/45 border-b border-orange-200/80 dark:border-orange-900/70',
    labelClass: 'text-orange-800 dark:text-orange-300',
    icon: Utensils,
  },
  law: {
    label: 'Law / Policy',
    headerClass:
      'bg-slate-100 dark:bg-slate-800/80 border-b border-slate-300 dark:border-slate-700',
    labelClass: 'text-slate-700 dark:text-slate-300',
    icon: Scale,
  },
  astronomy: {
    label: 'Astronomy / Space',
    headerClass:
      'bg-sky-50 dark:bg-sky-950/45 border-b border-sky-200/80 dark:border-sky-900/70',
    labelClass: 'text-sky-800 dark:text-sky-300',
    icon: Orbit,
  },
  medicine: {
    label: 'Medicine / Health',
    headerClass:
      'bg-rose-50 dark:bg-rose-950/45 border-b border-rose-200/80 dark:border-rose-900/70',
    labelClass: 'text-rose-800 dark:text-rose-300',
    icon: HeartPulse,
  },
  award: {
    label: 'Award / Honor',
    headerClass:
      'bg-yellow-50 dark:bg-yellow-950/40 border-b border-yellow-200/80 dark:border-yellow-900/70',
    labelClass: 'text-yellow-800 dark:text-yellow-300',
    icon: Award,
  },
};

function getSafeImageUrl(url?: string): string | null {
  return sanitizeSafeImageSrc(url);
}

export const WikiInfobox: React.FC<WikiInfoboxProps> = ({
  infobox,
  existingSlugs,
  onNavigateSlug,
  onSelectCategory,
  disableFloat = false,
  externalLinkPrefix = DEFAULT_EXTERNAL_LINK_PREFIX,
  encodeExternalLinkTarget = false,
}) => {
  const [imageFailed, setImageFailed] = React.useState(false);

  React.useEffect(() => {
    setImageFailed(false);
  }, [infobox.image]);

  const theme = TYPE_STYLES[infobox.type] ?? TYPE_STYLES.general;
  const Icon = theme.icon;

  const layoutClass = disableFloat
    ? 'w-full'
    : infobox.layout === 'full'
    ? 'w-full my-5'
    : infobox.layout === 'left'
    ? 'w-full md:w-80 md:float-left md:mr-6 md:mb-4 my-4'
    : 'w-full md:w-80 md:float-right md:ml-6 md:mb-4 my-4';

  const safeImageUrl = getSafeImageUrl(infobox.image);
  const hasValidImage = Boolean(safeImageUrl);

  return (
    <aside
      aria-label={`${theme.label}: ${infobox.title}`}
      className={`${layoutClass} not-prose rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] overflow-hidden shadow-xs`}
    >
      {/* Colored Header Band */}
      <div className={`px-4 py-3 ${theme.headerClass}`}>
        <div
          className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold ${theme.labelClass}`}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          <span>{theme.label}</span>
        </div>
        <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-50 mt-0.5 leading-snug">
          {infobox.title}
        </div>
        {infobox.subtitle && (
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
            {infobox.subtitle}
          </div>
        )}
      </div>

      {/* Optional Media */}
      {hasValidImage && safeImageUrl && (
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d131f]">
          {!imageFailed ? (
            <img
              src={safeImageUrl}
              alt={infobox.imageCaption || infobox.title}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="w-full max-h-56 object-cover block"
            />
          ) : (
            <div className="h-24 flex flex-col items-center justify-center gap-1 text-xs text-slate-400 dark:text-slate-500">
              <ImageOff className="w-4 h-4" />
              <span>Image unavailable</span>
            </div>
          )}
          {infobox.imageCaption && (
            <div className="px-3.5 py-2 text-[11px] text-slate-500 dark:text-slate-400 text-center border-t border-slate-200/70 dark:border-slate-800/80">
              {infobox.imageCaption}
            </div>
          )}
        </div>
      )}

      {/* Structured Key-Value Rows */}
      {infobox.fields.length > 0 ? (
        <dl className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
          {infobox.fields.map((field, index) => (
            <div
              key={`${field.key}-${index}`}
              className="grid grid-cols-12 gap-3 px-4 py-2.5 items-baseline"
            >
              <dt className="col-span-5 font-medium text-slate-500 dark:text-slate-400 break-words">
                {field.key}
              </dt>
              <dd className="col-span-7 text-slate-800 dark:text-slate-200 tabular-nums break-words">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm, remarkMath]}
                  rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
                  components={{
                    p: ({ children }) => <>{children}</>,
                    a: ({ href, children }) => {
                      if (href && href.startsWith('https://wiki.category/')) {
                        const catSlug = href.replace('https://wiki.category/', '');
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              if (onSelectCategory) {
                                onSelectCategory(catSlug);
                              } else {
                                window.location.hash = `#/category/${catSlug}`;
                              }
                            }}
                            className="inline font-medium text-blue-700 dark:text-blue-400 underline decoration-blue-700/30 dark:decoration-blue-400/40 underline-offset-2 hover:decoration-blue-700 dark:hover:decoration-blue-400 transition-colors cursor-pointer text-left"
                          >
                            {children}
                          </button>
                        );
                      }
                      if (href && href.startsWith('https://wiki.internal/')) {
                        const targetSlug = href.replace('https://wiki.internal/', '');
                        const exists = existingSlugs.has(targetSlug);
                        return (
                          <button
                            type="button"
                            onClick={() => onNavigateSlug(targetSlug)}
                            title={
                              exists
                                ? `Open page :${targetSlug}`
                                : `Create missing page :${targetSlug}`
                            }
                            className={
                              exists
                                ? 'inline font-medium text-blue-700 dark:text-blue-400 underline decoration-blue-700/30 dark:decoration-blue-400/40 underline-offset-2 hover:decoration-blue-700 dark:hover:decoration-blue-400 transition-colors cursor-pointer text-left'
                                : 'inline-flex items-baseline gap-0.5 font-medium text-amber-800 dark:text-amber-400 underline decoration-dashed decoration-amber-700/60 underline-offset-2 hover:text-amber-900 dark:hover:text-amber-300 transition-colors cursor-pointer text-left'
                            }
                          >
                            <span>{children}</span>
                            {!exists && (
                              <FilePlus2 className="w-3 h-3 inline self-center shrink-0" />
                            )}
                          </button>
                        );
                      }
                      if (href && href.startsWith('#/')) {
                        return (
                          <a
                            href={href}
                            onClick={(e) => {
                              e.preventDefault();
                              window.location.hash = href;
                            }}
                            className="inline font-medium text-blue-700 dark:text-blue-400 underline decoration-blue-700/30 dark:decoration-blue-400/40 underline-offset-2 hover:decoration-blue-700 dark:hover:decoration-blue-400 transition-colors cursor-pointer text-left"
                          >
                            {children}
                          </a>
                        );
                      }
                      const prefixedHref = applyExternalLinkPrefix(
                        href,
                        externalLinkPrefix,
                        encodeExternalLinkTarget
                      );
                      return (
                        <a
                          href={prefixedHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-baseline gap-0.5 font-medium text-blue-700 dark:text-blue-400 underline decoration-blue-700/30 underline-offset-2 hover:decoration-blue-700 transition-colors"
                        >
                          <span>{children}</span>
                          <ExternalLink className="w-2.5 h-2.5 inline self-center shrink-0 opacity-70" />
                        </a>
                      );
                    },
                  }}
                >
                  {preprocessWikiLinks(field.value)}
                </ReactMarkdown>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 italic">
          No metadata rows added.
        </div>
      )}
    </aside>
  );
};
