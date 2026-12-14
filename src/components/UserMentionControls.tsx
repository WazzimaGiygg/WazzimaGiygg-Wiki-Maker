import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  AtSign,
  Ban,
  Check,
  Fingerprint,
  Link2,
  Loader2,
  Lock,
  Radio,
  Search,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { toWikiSlug } from '../lib/markdownUtils';
import {
  filterMentionDirectory,
  formatFormattedUserMentionSnippet,
  formatUserMentionSnippet,
  getActiveMentionAutocompleteQuery,
  mergeMentionDirectories,
  resolveExactOrBestUserMatch,
  searchSystemUsersLive,
  type BlockedUserPageInfo,
  type ExtractedUserMention,
  type UserMentionDirectoryEntry,
} from '../lib/userMentionUtils';

export type UserCitationInsertMode = 'formatted' | 'mention' | 'id';

export function removeBlockedMentionsFromText(
  text: string,
  blockedMentions: ExtractedUserMention[]
): string {
  if (!text || blockedMentions.length === 0) return text;
  const sortedDesc = [...blockedMentions].sort((a, b) => b.start - a.start);
  let next = text;
  for (const mention of sortedDesc) {
    if (mention.start >= 0 && mention.end <= next.length && mention.end > mention.start) {
      next = `${next.slice(0, mention.start)}${next.slice(mention.end)}`;
    }
  }
  return next.replace(/[ \t]{2,}/g, ' ');
}

export interface ExternalMentionTrigger {
  query: string;
  replaceStart: number;
  replaceEnd: number;
  triggerKey?: string;
}

interface UserMentionAutocompletePopoverProps {
  text?: string;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  externalTrigger?: ExternalMentionTrigger | null;
  onDismissExternalTrigger?: () => void;
  keyHandlerRef?: React.MutableRefObject<((e: React.KeyboardEvent | KeyboardEvent) => boolean) | null>;
  directory: UserMentionDirectoryEntry[];
  onApplyText?: (nextText: string, nextCursorPos: number) => void;
  onSelectCitation?: (entry: UserMentionDirectoryEntry, mode: UserCitationInsertMode) => void;
  defaultInsertMode?: UserCitationInsertMode;
  maxResults?: number;
  isSignedIn?: boolean;
  blockedUids?: Set<string> | string[];
  onDirectoryExpanded?: () => void;
}

export const UserMentionAutocompletePopover: React.FC<UserMentionAutocompletePopoverProps> = ({
  text = '',
  textareaRef,
  externalTrigger,
  onDismissExternalTrigger,
  keyHandlerRef,
  directory,
  onApplyText,
  onSelectCitation,
  defaultInsertMode = 'mention',
  maxResults = 7,
  isSignedIn = true,
  blockedUids,
  onDirectoryExpanded,
}) => {
  const [caretPos, setCaretPos] = React.useState<number | null>(null);
  const [isFocused, setIsFocused] = React.useState(false);
  const [dismissedTriggerKey, setDismissedTriggerKey] = React.useState<string | null>(null);
  const [highlightedIndex, setHighlightedIndex] = React.useState(0);
  const [isSearchingSystem, setIsSearchingSystem] = React.useState(false);
  const [remoteState, setRemoteState] = React.useState<{
    queryKey: string;
    matches: UserMentionDirectoryEntry[];
    exactMatch: UserMentionDirectoryEntry | null;
  } | null>(null);

  const isExternalMode = externalTrigger !== undefined;

  React.useEffect(() => {
    if (isExternalMode) return;
    const el = textareaRef?.current;
    if (!el) return;

    const syncCaret = () => {
      if (document.activeElement === el) {
        setIsFocused(true);
        setCaretPos(el.selectionStart ?? null);
      }
    };

    const handleBlur = () => {
      window.setTimeout(() => {
        if (document.activeElement !== el) {
          setIsFocused(false);
        }
      }, 150);
    };

    el.addEventListener('focus', syncCaret);
    el.addEventListener('click', syncCaret);
    el.addEventListener('keyup', syncCaret);
    el.addEventListener('input', syncCaret);
    el.addEventListener('blur', handleBlur);

    return () => {
      el.removeEventListener('focus', syncCaret);
      el.removeEventListener('click', syncCaret);
      el.removeEventListener('keyup', syncCaret);
      el.removeEventListener('input', syncCaret);
      el.removeEventListener('blur', handleBlur);
    };
  }, [isExternalMode, textareaRef]);

  React.useEffect(() => {
    if (isExternalMode) return;
    const el = textareaRef?.current;
    if (el && document.activeElement === el) {
      setIsFocused(true);
      setCaretPos(el.selectionStart ?? text.length);
    }
  }, [isExternalMode, text, textareaRef]);

  const activeTrigger = React.useMemo<ExternalMentionTrigger | null>(() => {
    if (isExternalMode) {
      return externalTrigger ?? null;
    }
    if (!isFocused || caretPos === null) return null;
    return getActiveMentionAutocompleteQuery(text, caretPos);
  }, [isExternalMode, externalTrigger, isFocused, caretPos, text]);

  const triggerKey = activeTrigger
    ? activeTrigger.triggerKey ?? `${activeTrigger.replaceStart}:${activeTrigger.query}`
    : null;

  React.useEffect(() => {
    setHighlightedIndex(0);
    if (dismissedTriggerKey && dismissedTriggerKey !== triggerKey) {
      setDismissedTriggerKey(null);
    }
  }, [triggerKey, dismissedTriggerKey]);

  const localMatches = React.useMemo(() => {
    if (!activeTrigger) return [];
    return filterMentionDirectory(directory, activeTrigger.query, maxResults);
  }, [activeTrigger, directory, maxResults]);

  // Automatic debounced system lookup (Firestore /collaborators & /live_presence + ID lookup) while typing
  React.useEffect(() => {
    if (!activeTrigger || !triggerKey) {
      setIsSearchingSystem(false);
      return;
    }

    let cancelled = false;
    setIsSearchingSystem(true);

    const timer = window.setTimeout(() => {
      void searchSystemUsersLive({
        query: activeTrigger.query,
        localDirectory: directory,
        isSignedIn,
        blockedUids,
        maxResults,
      })
        .then((res) => {
          if (cancelled) return;
          setRemoteState({
            queryKey: triggerKey,
            matches: res.matches,
            exactMatch: res.exactMatch,
          });
          if (res.mergedDirectory.length > directory.length) {
            onDirectoryExpanded?.();
          }
        })
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) {
            setIsSearchingSystem(false);
          }
        });
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeTrigger,
    triggerKey,
    directory,
    isSignedIn,
    blockedUids,
    maxResults,
    onDirectoryExpanded,
  ]);

  const matches = React.useMemo(() => {
    if (!activeTrigger) return [];
    if (remoteState && remoteState.queryKey === triggerKey) {
      const combined = mergeMentionDirectories(localMatches, remoteState.matches);
      return filterMentionDirectory(combined, activeTrigger.query, maxResults);
    }
    return localMatches;
  }, [activeTrigger, triggerKey, localMatches, remoteState, maxResults]);

  const autoMatchedEntry = React.useMemo(() => {
    if (!activeTrigger) return null;
    if (remoteState && remoteState.queryKey === triggerKey && remoteState.exactMatch) {
      return remoteState.exactMatch;
    }
    return resolveExactOrBestUserMatch(activeTrigger.query, matches);
  }, [activeTrigger, triggerKey, remoteState, matches]);

  const isDismissed = Boolean(triggerKey && dismissedTriggerKey === triggerKey);
  const isVisible =
    Boolean(activeTrigger) &&
    !isDismissed &&
    (matches.length > 0 || isSearchingSystem || (activeTrigger?.query.trim().length ?? 0) >= 1);

  const applyMentionReplacement = React.useCallback(
    (snippet: string) => {
      if (!activeTrigger || !onApplyText) return;
      const nextText =
        text.slice(0, activeTrigger.replaceStart) +
        snippet +
        text.slice(activeTrigger.replaceEnd);
      const nextCursor = activeTrigger.replaceStart + snippet.length;
      onApplyText(nextText, nextCursor);
      requestAnimationFrame(() => {
        const el = textareaRef?.current;
        if (el) {
          el.focus();
          el.setSelectionRange(nextCursor, nextCursor);
          setCaretPos(nextCursor);
          setIsFocused(true);
        }
      });
    },
    [activeTrigger, onApplyText, text, textareaRef]
  );

  const handleSelectWithMode = React.useCallback(
    (entry: UserMentionDirectoryEntry, mode: UserCitationInsertMode) => {
      if (onSelectCitation) {
        onSelectCitation(entry, mode);
        return;
      }
      if (mode === 'formatted') {
        applyMentionReplacement(`${formatFormattedUserMentionSnippet(entry)} `);
      } else if (mode === 'id') {
        applyMentionReplacement(`${entry.uid} `);
      } else {
        applyMentionReplacement(`${formatUserMentionSnippet(entry)} `);
      }
    },
    [onSelectCitation, applyMentionReplacement]
  );

  const handlePopoverKeyDown = React.useCallback(
    (e: React.KeyboardEvent | KeyboardEvent): boolean => {
      if (!isVisible || !activeTrigger) return false;
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissedTriggerKey(triggerKey);
        onDismissExternalTrigger?.();
        return true;
      }
      if (matches.length === 0) return false;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % matches.length);
        return true;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + matches.length) % matches.length);
        return true;
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) {
        const target = matches[Math.min(highlightedIndex, matches.length - 1)];
        if (target) {
          e.preventDefault();
          e.stopPropagation();
          handleSelectWithMode(target, defaultInsertMode);
          return true;
        }
      }
      return false;
    },
    [
      isVisible,
      activeTrigger,
      triggerKey,
      onDismissExternalTrigger,
      matches,
      highlightedIndex,
      handleSelectWithMode,
      defaultInsertMode,
    ]
  );

  React.useEffect(() => {
    if (keyHandlerRef) {
      keyHandlerRef.current = isVisible ? handlePopoverKeyDown : null;
      return () => {
        keyHandlerRef.current = null;
      };
    }
    return undefined;
  }, [keyHandlerRef, isVisible, handlePopoverKeyDown]);

  React.useEffect(() => {
    if (isExternalMode) return;
    const el = textareaRef?.current;
    if (!el || !isVisible || !activeTrigger) return;

    const onKeyDown = (e: KeyboardEvent) => {
      handlePopoverKeyDown(e);
    };

    el.addEventListener('keydown', onKeyDown);
    return () => el.removeEventListener('keydown', onKeyDown);
  }, [isExternalMode, textareaRef, isVisible, activeTrigger, handlePopoverKeyDown]);

  if (!isVisible || !activeTrigger) {
    return null;
  }

  const safeHighlight =
    matches.length > 0 ? Math.min(highlightedIndex, matches.length - 1) : 0;

  return (
    <div
      role="listbox"
      aria-label="Buscar usuário do Wiki-site para citar"
      className="mt-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] shadow-lg overflow-hidden z-20"
    >
      <div className="px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5 font-medium min-w-0 truncate">
          <AtSign className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
          <span className="truncate">Usuários do Wiki-site · Busca automática de ID</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] shrink-0">
          {isSearchingSystem ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin text-blue-700 dark:text-blue-400" />
              <span>Buscando no sistema...</span>
            </>
          ) : (
            <span>{activeTrigger.query ? `@${activeTrigger.query}` : '@'}</span>
          )}
        </span>
      </div>

      {autoMatchedEntry && (
        <div className="px-3 py-1.5 border-b border-blue-200/70 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-blue-900 dark:text-blue-200 min-w-0">
            <Fingerprint className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
            <span className="font-medium">ID encontrado no sistema:</span>
            <code className="px-1.5 py-0.5 rounded bg-white/90 dark:bg-[#0b0f17] border border-blue-200 dark:border-blue-800 font-mono text-[10px] text-blue-900 dark:text-blue-100 select-all">
              {autoMatchedEntry.uid}
            </code>
            <span className="text-slate-600 dark:text-slate-400 truncate">
              ({autoMatchedEntry.displayName})
            </span>
          </span>
          <span className="text-[10px] text-blue-800/80 dark:text-blue-300/80 font-mono">
            Enter / Tab para inserir {defaultInsertMode === 'formatted' ? '(formatado)' : ''}
          </span>
        </div>
      )}

      {matches.length === 0 ? (
        <div className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
          <span>
            {isSearchingSystem
              ? 'Consultando usuários cadastrados no Wiki-site...'
              : `Nenhum usuário encontrado no Wiki-site para "${activeTrigger.query}".`}
          </span>
        </div>
      ) : (
        <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {matches.map((entry, idx) => {
            const isHighlighted = idx === safeHighlight;
            return (
              <div
                key={`${entry.uid}-${entry.personalPageSlug}`}
                role="option"
                aria-selected={isHighlighted}
                onMouseEnter={() => setHighlightedIndex(idx)}
                className={`px-3 py-2 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                  entry.isBlocked
                    ? isHighlighted
                      ? 'bg-rose-100/80 dark:bg-rose-950/45'
                      : 'bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100/80 dark:hover:bg-rose-950/45'
                    : isHighlighted
                    ? 'bg-blue-50/90 dark:bg-slate-800/80'
                    : 'hover:bg-blue-50/70 dark:hover:bg-slate-800/70'
                }`}
              >
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelectWithMode(entry, defaultInsertMode)}
                  className="flex-1 min-w-[160px] text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {entry.isBlocked ? (
                      <Ban className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400 shrink-0" />
                    ) : (
                      <UserCheck className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                    )}
                    <span className="truncate">@{entry.displayName}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                      <span className="text-[10px] uppercase text-slate-400 dark:text-slate-500">ID:</span>
                      <span>{entry.uid}</span>
                    </span>
                    <span className="truncate opacity-80">:{entry.personalPageSlug}</span>
                  </div>
                </button>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {entry.isBlocked && (
                    <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md border border-rose-300 dark:border-rose-800 bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 whitespace-nowrap">
                      Bloqueado · evite citar
                    </span>
                  )}
                  <button
                    type="button"
                    title={`Inserir apenas a ID do usuário (${entry.uid})`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectWithMode(entry, 'id')}
                    className="px-2 py-0.5 text-[10px] font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    Usar ID
                  </button>
                  <button
                    type="button"
                    title="Inserir citação padrão (@[Nome](slug))"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectWithMode(entry, 'mention')}
                    className="px-2 py-0.5 text-[10px] font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    Inserir @
                  </button>
                  <button
                    type="button"
                    title="Inserir em versão formatada com link clicável"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectWithMode(entry, 'formatted')}
                    className="px-2 py-0.5 text-[10px] font-mono rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/50 whitespace-nowrap cursor-pointer"
                  >
                    Formatado
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface WikiUserCitationSearchModalProps {
  isOpen: boolean;
  directory: UserMentionDirectoryEntry[];
  isSignedIn?: boolean;
  blockedUids?: Set<string> | string[];
  initialFormat?: 'formatted' | 'mention';
  isFormattedEditorActive?: boolean;
  onDirectoryExpanded?: () => void;
  onSelectUser: (entry: UserMentionDirectoryEntry, mode: UserCitationInsertMode) => void;
  onClose: () => void;
}

export const WikiUserCitationSearchModal: React.FC<WikiUserCitationSearchModalProps> = ({
  isOpen,
  directory,
  isSignedIn = true,
  blockedUids,
  initialFormat = 'formatted',
  isFormattedEditorActive = false,
  onDirectoryExpanded,
  onSelectUser,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [insertFormat, setInsertFormat] = React.useState<'formatted' | 'mention'>(initialFormat);
  const [highlightedIndex, setHighlightedIndex] = React.useState(0);
  const [isSearching, setIsSearching] = React.useState(false);
  const [remoteMatches, setRemoteMatches] = React.useState<UserMentionDirectoryEntry[] | null>(null);
  const [exactMatch, setExactMatch] = React.useState<UserMentionDirectoryEntry | null>(null);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setInsertFormat(initialFormat);
    setHighlightedIndex(0);
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [isOpen, initialFormat]);

  React.useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsSearching(true);

    const delay = searchQuery.trim() ? 130 : 0;
    const timer = window.setTimeout(() => {
      void searchSystemUsersLive({
        query: searchQuery,
        localDirectory: directory,
        isSignedIn,
        blockedUids,
        maxResults: 40,
        forceRefresh: !searchQuery.trim(),
      })
        .then((res) => {
          if (cancelled) return;
          setRemoteMatches(res.matches);
          setExactMatch(res.exactMatch);
          if (res.mergedDirectory.length > directory.length) {
            onDirectoryExpanded?.();
          }
        })
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) setIsSearching(false);
        });
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, searchQuery, directory, isSignedIn, blockedUids, onDirectoryExpanded]);

  const localFiltered = React.useMemo(
    () => filterMentionDirectory(directory, searchQuery, 40),
    [directory, searchQuery]
  );

  const visibleMatches = React.useMemo(() => {
    if (!remoteMatches) return localFiltered;
    return filterMentionDirectory(
      mergeMentionDirectories(localFiltered, remoteMatches),
      searchQuery,
      40
    );
  }, [localFiltered, remoteMatches, searchQuery]);

  React.useEffect(() => {
    setHighlightedIndex(0);
  }, [searchQuery]);

  const customHandleCandidate = React.useMemo<UserMentionDirectoryEntry | null>(() => {
    const clean = searchQuery.trim().replace(/^@+/, '');
    if (clean.length < 2) return null;
    const slug = toWikiSlug(clean);
    if (!slug) return null;
    const targetSlug = slug.startsWith('user-') ? slug : `user-${slug}`;
    return {
      uid: clean,
      displayName: clean,
      handle: targetSlug,
      personalPageSlug: targetSlug,
      discussionPageSlug: `${targetSlug}-discussion`,
      isBlocked: false,
    };
  }, [searchQuery]);

  const handleChoose = React.useCallback(
    (entry: UserMentionDirectoryEntry, mode: UserCitationInsertMode) => {
      onSelectUser(entry, mode);
      onClose();
    },
    [onSelectUser, onClose]
  );

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const safeHighlight =
    visibleMatches.length > 0 ? Math.min(highlightedIndex, visibleMatches.length - 1) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wiki-user-citation-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/55 backdrop-blur-[2px] print:hidden"
      onClick={onClose}
    >
      <div
        data-wiki-surface="panel"
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <AtSign className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <h2
                id="wiki-user-citation-modal-title"
                className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
              >
                Citar Usuário do Wiki-site
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Busque colaboradores cadastrados no Wiki-site por nome, página pessoal ou ID, ou insira em versão formatada.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca de usuários"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search + Format Controls */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' && visibleMatches.length > 0) {
                  e.preventDefault();
                  setHighlightedIndex((prev) => (prev + 1) % visibleMatches.length);
                } else if (e.key === 'ArrowUp' && visibleMatches.length > 0) {
                  e.preventDefault();
                  setHighlightedIndex(
                    (prev) => (prev - 1 + visibleMatches.length) % visibleMatches.length
                  );
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  const target = visibleMatches[safeHighlight];
                  if (target) {
                    handleChoose(target, insertFormat);
                  } else if (customHandleCandidate) {
                    handleChoose(customHandleCandidate, insertFormat);
                  }
                }
              }}
              placeholder="Buscar usuário no Wiki-site (nome, :user-... ou ID)..."
              aria-label="Buscar usuário do Wiki-site"
              className="w-full pl-9 pr-24 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
            {isSearching && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-[11px] font-mono text-blue-700 dark:text-blue-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Buscando</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400 font-medium">
              Formato ao selecionar / Enter:
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={insertFormat === 'formatted'}
                onClick={() => setInsertFormat('formatted')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                  insertFormat === 'formatted'
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Versão formatada</span>
                {insertFormat === 'formatted' && <Check className="w-3 h-3" />}
              </button>
              <button
                type="button"
                aria-pressed={insertFormat === 'mention'}
                onClick={() => setInsertFormat('mention')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                  insertFormat === 'mention'
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <AtSign className="w-3.5 h-3.5" />
                <span>Citação @</span>
                {insertFormat === 'mention' && <Check className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {isFormattedEditorActive && (
            <p className="text-[11px] text-blue-800 dark:text-blue-300">
              Editor formatado ativo: a citação será inserida diretamente como link visual clicável no texto.
            </p>
          )}
        </div>

        {/* Exact Match System ID Banner */}
        {exactMatch && (
          <div className="px-5 py-2 border-b border-blue-200/70 dark:border-blue-900/50 bg-blue-50/75 dark:bg-blue-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-blue-900 dark:text-blue-200 min-w-0">
              <Fingerprint className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
              <span className="font-medium">ID localizada no sistema:</span>
              <code className="px-1.5 py-0.5 rounded bg-white/90 dark:bg-[#0b0f17] border border-blue-200 dark:border-blue-800 font-mono text-[11px] text-blue-900 dark:text-blue-100 select-all">
                {exactMatch.uid}
              </code>
              <span className="truncate text-slate-600 dark:text-slate-400">
                ({exactMatch.displayName})
              </span>
            </span>
          </div>
        )}

        {/* User List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {visibleMatches.length === 0 ? (
            <div className="px-5 py-8 text-center space-y-2">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {isSearching
                  ? 'Consultando colaboradores cadastrados no Wiki-site...'
                  : searchQuery.trim()
                  ? `Nenhum usuário do Wiki-site encontrado para "${searchQuery.trim()}".`
                  : 'Nenhum colaborador listado ainda no Wiki-site.'}
              </p>
              {!isSearching && customHandleCandidate && (
                <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleChoose(customHandleCandidate, 'formatted')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Inserir @{customHandleCandidate.displayName} (formatado)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChoose(customHandleCandidate, 'mention')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <AtSign className="w-3.5 h-3.5" />
                    <span>Inserir @{customHandleCandidate.displayName}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            visibleMatches.map((entry, idx) => {
              const isHighlighted = idx === safeHighlight;
              return (
                <div
                  key={`${entry.uid}-${entry.personalPageSlug}`}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={`px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                    entry.isBlocked
                      ? isHighlighted
                        ? 'bg-rose-100/80 dark:bg-rose-950/45'
                        : 'bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100/80 dark:hover:bg-rose-950/45'
                      : isHighlighted
                      ? 'bg-blue-50/90 dark:bg-slate-800/80'
                      : 'hover:bg-blue-50/60 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleChoose(entry, insertFormat)}
                    className="flex-1 min-w-[200px] text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {entry.isBlocked ? (
                        <Ban className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
                      ) : (
                        <UserCheck className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                      )}
                      <span className="truncate">@{entry.displayName}</span>
                      {entry.isBlocked && (
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md border border-rose-300 dark:border-rose-800 bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 whitespace-nowrap">
                          Bloqueado · evite citar
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-6 mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                        <span className="text-[10px] uppercase text-slate-400 dark:text-slate-500">
                          ID:
                        </span>
                        <span>{entry.uid}</span>
                      </span>
                      <span className="truncate opacity-80">:{entry.personalPageSlug}</span>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      title={`Inserir apenas a ID do usuário (${entry.uid})`}
                      onClick={() => handleChoose(entry, 'id')}
                      className="px-2.5 py-1 text-[11px] font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      Usar ID
                    </button>
                    <button
                      type="button"
                      title="Inserir citação padrão (@[Nome](slug))"
                      onClick={() => handleChoose(entry, 'mention')}
                      className="px-2.5 py-1 text-[11px] font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      Inserir @
                    </button>
                    <button
                      type="button"
                      title="Inserir em versão formatada clicável"
                      onClick={() => handleChoose(entry, 'formatted')}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
                    >
                      Inserir formatado
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            {visibleMatches.length} {visibleMatches.length === 1 ? 'usuário encontrado' : 'usuários encontrados'} no Wiki-site
          </span>
          <span className="font-mono">↑↓ navegar · Enter inserir · Esc fechar</span>
        </div>
      </div>
    </div>
  );
};

interface EditorialGovernanceAlertsProps {
  mode?: 'view' | 'create' | 'edit' | 'comment';
  blockedUserPageInfo?: BlockedUserPageInfo | null;
  blockedMentions?: ExtractedUserMention[];
  isProtectedPage?: boolean;
  protectionDetails?: string;
  simultaneousEditors?: Array<{
    uid: string;
    displayName: string;
    activity: 'viewing' | 'editing' | 'creating';
  }>;
  onReturnAndDiscard?: () => void;
  onRemoveBlockedMentions?: () => void;
  compact?: boolean;
}

export const EditorialGovernanceAlerts: React.FC<EditorialGovernanceAlertsProps> = ({
  mode = 'edit',
  blockedUserPageInfo = null,
  blockedMentions = [],
  isProtectedPage = false,
  protectionDetails,
  simultaneousEditors = [],
  onReturnAndDiscard,
  onRemoveBlockedMentions,
  compact = false,
}) => {
  const showNewPageNotice = mode === 'create';
  const showProtectedNotice = isProtectedPage && (mode === 'edit' || mode === 'view');
  const showBlockedPageNotice = Boolean(blockedUserPageInfo?.isBlockedPage);
  const showBlockedMentionNotice = blockedMentions.length > 0;
  const activeEditorsOnly = simultaneousEditors.filter(
    (entry) => entry.activity === 'editing' || entry.activity === 'creating'
  );
  const showSimultaneousNotice = activeEditorsOnly.length > 0 && (mode === 'edit' || mode === 'create');

  if (
    !showNewPageNotice &&
    !showProtectedNotice &&
    !showBlockedPageNotice &&
    !showBlockedMentionNotice &&
    !showSimultaneousNotice
  ) {
    return null;
  }

  const paddingCls = compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-xs';

  return (
    <div className="space-y-2.5">
      {/* WMK.E.C.1048.7EA: Standard notice on new page creation */}
      {showNewPageNotice && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/85 dark:bg-blue-950/30 text-blue-950 dark:text-blue-100 ${paddingCls}`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Aviso de Criação de Nova Página
              </p>
              <p className="text-blue-900/90 dark:text-blue-200/90">
                Se você clicou nesta página por engano, pode retornar para que as alterações sejam
                descartadas.
              </p>
            </div>
          </div>
          {onReturnAndDiscard && (
            <button
              type="button"
              onClick={onReturnAndDiscard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-blue-300 dark:border-blue-700 bg-white dark:bg-blue-950/60 text-blue-900 dark:text-blue-100 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Retornar e descartar alterações</span>
            </button>
          )}
        </div>
      )}

      {/* WMK.E.C.104853.7EA: Protected page editing warning */}
      {showProtectedNotice && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100 ${paddingCls}`}
        >
          <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Aviso: Página protegida {mode === 'edit' ? 'sendo editada' : 'com proteção editorial'}
            </p>
            <p className="text-amber-900 dark:text-amber-200/95">
              Esta página está protegida contra alterações comuns
              {protectionDetails ? ` (${protectionDetails})` : ''}. Revise rigorosamente todas as
              modificações e registre um resumo claro no histórico antes de salvar.
            </p>
          </div>
        </div>
      )}

      {/* WMK.E.C.1049.7EA: Blocked user personal / discussion page alteration warning */}
      {showBlockedPageNotice && blockedUserPageInfo && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-lg border border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100 ${paddingCls}`}
        >
          <ShieldAlert className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Aviso de Alteração — Página {blockedUserPageInfo.pageKind === 'discussion' ? 'de Discussão' : 'Pessoal'} de Usuário Bloqueado ({blockedUserPageInfo.targetName})
            </p>
            <p className="text-rose-900 dark:text-rose-200">
              Esta conta encontra-se bloqueada no momento
              {blockedUserPageInfo.reason ? ` (${blockedUserPageInfo.reason})` : ''}. É proibido
              citar usuários bloqueados para evitar assédio a usuários que não podem responder.
            </p>
          </div>
        </div>
      )}

      {/* WMK.E.C.1050.7EA: Citing blocked users via @ special character */}
      {showBlockedMentionNotice && (
        <div
          role="alert"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100 ${paddingCls}`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Ban className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Aviso: Citação de usuário bloqueado detectada (@)
              </p>
              <p className="text-rose-900 dark:text-rose-200">
                Evite citações de usuários bloqueados (
                <span className="font-mono font-semibold">
                  {Array.from(
                    new Set(blockedMentions.map((m) => `@${m.entry?.displayName || m.label}`))
                  ).join(', ')}
                </span>
                ) para evitar uma discussão contra um usuário que não pode responder.
              </p>
            </div>
          </div>
          {onRemoveBlockedMentions && (
            <button
              type="button"
              onClick={onRemoveBlockedMentions}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-rose-300 dark:border-rose-700 bg-white dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Remover citações bloqueadas
            </button>
          )}
        </div>
      )}

      {/* WMK.E.C.1045.7EA: Real-time simultaneous editing notice */}
      {showSimultaneousNotice && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/85 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100 ${paddingCls}`}
        >
          <Radio className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5 animate-pulse" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Sincronização em tempo real: outro colaborador ativo nesta página
            </p>
            <p className="text-emerald-900 dark:text-emerald-200/95">
              Em edição agora por{' '}
              <strong>{activeEditorsOnly.map((e) => e.displayName).join(', ')}</strong>.
              Coordene suas alterações para evitar conflitos de revisão.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
