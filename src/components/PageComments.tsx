import React from 'react';
import { AtSign, Ban, MessageSquare, Send, Trash2 } from 'lucide-react';
import type { PageComment, WikiPage } from '../types/wiki';
import { VALIDATION_LIMITS } from '../types/wiki';
import { formatAbsoluteTime, formatRelativeTime } from '../lib/markdownUtils';
import { checkArticleProfanity } from '../lib/profanityFilter';
import {
  buildUserMentionDirectory,
  detectBlockedUserPage,
  extractUserMentions,
  formatFormattedUserMentionSnippet,
  formatUserMentionSnippet,
  type UserMentionDirectoryEntry,
} from '../lib/userMentionUtils';
import {
  EditorialGovernanceAlerts,
  removeBlockedMentionsFromText,
  type UserCitationInsertMode,
  UserMentionAutocompletePopover,
  WikiUserCitationSearchModal,
} from './UserMentionControls';

interface PageCommentsProps {
  comments: PageComment[];
  currentUserId: string | null;
  canModerate: boolean;
  isSignedIn: boolean;
  wikiPages?: WikiPage[];
  activePage?: WikiPage | null;
  blockedUids?: Set<string> | string[];
  onNavigateSlug?: (slug: string) => void;
  onAddComment: (body: string) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onSignIn: () => void;
}

function renderCommentBodyWithMentions(
  body: string,
  directory: UserMentionDirectoryEntry[],
  onNavigateSlug?: (slug: string) => void
): React.ReactNode {
  const mentions = extractUserMentions(body, directory);
  if (mentions.length === 0) return body;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  mentions.forEach((mention, idx) => {
    if (mention.start > cursor) {
      nodes.push(body.slice(cursor, mention.start));
    }
    const targetSlug = mention.entry?.personalPageSlug ?? mention.token;
    const displayLabel = mention.entry?.displayName ?? mention.label;
    nodes.push(
      <button
        key={`mention-${idx}-${mention.start}`}
        type="button"
        onClick={() => {
          if (onNavigateSlug) {
            onNavigateSlug(targetSlug);
          } else {
            window.location.hash = `#/page/${targetSlug}`;
          }
        }}
        title={
          mention.isBlocked
            ? `Usuário bloqueado (${displayLabel}${mention.entry?.uid ? ` · ID: ${mention.entry.uid}` : ''}) — evite citar usuários que não podem responder`
            : `Abrir página pessoal :${targetSlug}${mention.entry?.uid ? ` · ID: ${mention.entry.uid}` : ''}`
        }
        className={`inline-flex items-baseline gap-1 px-1.5 py-0.5 mx-0.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
          mention.isBlocked
            ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
            : 'border-blue-200 dark:border-blue-800/70 bg-blue-50/80 dark:bg-blue-950/35 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/45'
        }`}
      >
        <span>@{displayLabel}</span>
        {mention.isBlocked && (
          <Ban className="w-3 h-3 inline self-center shrink-0 text-rose-700 dark:text-rose-400" />
        )}
      </button>
    );
    cursor = mention.end;
  });

  if (cursor < body.length) {
    nodes.push(body.slice(cursor));
  }

  return nodes;
}

export const PageComments: React.FC<PageCommentsProps> = ({
  comments,
  currentUserId,
  canModerate,
  isSignedIn,
  wikiPages = [],
  activePage = null,
  blockedUids,
  onNavigateSlug,
  onAddComment,
  onDeleteComment,
  onSignIn,
}) => {
  const [body, setBody] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [userMentionModalOpen, setUserMentionModalOpen] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const [directoryRefreshTick, setDirectoryRefreshTick] = React.useState(0);

  const mentionDirectory = React.useMemo(
    () => buildUserMentionDirectory(wikiPages, blockedUids),
    [wikiPages, blockedUids, directoryRefreshTick]
  );

  const blockedUserPageInfo = React.useMemo(
    () => detectBlockedUserPage(activePage, mentionDirectory, blockedUids),
    [activePage, mentionDirectory, blockedUids]
  );

  const blockedMentions = React.useMemo(
    () => extractUserMentions(body, mentionDirectory).filter((m) => m.isBlocked),
    [body, mentionDirectory]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    const profanity = checkArticleProfanity({ content: trimmed });
    if (profanity.hasProfanity) {
      setError(
        `Seu comentário contém termos não permitidos pela política editorial (${profanity.uniqueMaskedTerms
          .slice(0, 3)
          .join(', ')}). Revise o texto antes de publicar.`
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onAddComment(trimmed);
      setBody('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <EditorialGovernanceAlerts
        mode="comment"
        blockedUserPageInfo={blockedUserPageInfo}
        blockedMentions={blockedMentions}
        onRemoveBlockedMentions={() =>
          setBody((prev) => removeBlockedMentionsFromText(prev, blockedMentions))
        }
        compact
      />

      {isSignedIn ? (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="comment-textarea"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Add a discussion note
            </label>
            <button
              type="button"
              onClick={() => setUserMentionModalOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <AtSign className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              <span>Citar usuário (@)</span>
            </button>
          </div>
          <div>
            <textarea
              ref={textareaRef}
              id="comment-textarea"
              rows={3}
              value={body}
              maxLength={VALIDATION_LIMITS.COMMENT_BODY_MAX_LENGTH}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share feedback, questions, or use @usuario to mention a collaborator..."
              className="w-full p-3 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 resize-y"
            />
            <UserMentionAutocompletePopover
              text={body}
              textareaRef={textareaRef}
              directory={mentionDirectory}
              isSignedIn={isSignedIn}
              blockedUids={blockedUids}
              onDirectoryExpanded={() => setDirectoryRefreshTick((n) => n + 1)}
              onApplyText={(nextText) => setBody(nextText)}
            />
          </div>
          <WikiUserCitationSearchModal
            isOpen={userMentionModalOpen}
            directory={mentionDirectory}
            isSignedIn={isSignedIn}
            blockedUids={blockedUids}
            initialFormat="formatted"
            onDirectoryExpanded={() => setDirectoryRefreshTick((n) => n + 1)}
            onSelectUser={(entry, insertMode: UserCitationInsertMode) => {
              const snippet =
                insertMode === 'formatted'
                  ? `${formatFormattedUserMentionSnippet(entry)} `
                  : insertMode === 'id'
                  ? `${entry.uid} `
                  : `${formatUserMentionSnippet(entry)} `;
              const el = textareaRef.current;
              const pos = el?.selectionStart ?? body.length;
              const needsSpace = pos > 0 && !/[\s(>\[,;:—–-]/.test(body[pos - 1]);
              const inserted = `${needsSpace ? ' ' : ''}${snippet}`;
              const next = body.slice(0, pos) + inserted + body.slice(pos);
              const nextPos = pos + inserted.length;
              setBody(next);
              requestAnimationFrame(() => {
                el?.focus();
                el?.setSelectionRange(nextPos, nextPos);
              });
            }}
            onClose={() => setUserMentionModalOpen(false)}
          />
          {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {body.length} / {VALIDATION_LIMITS.COMMENT_BODY_MAX_LENGTH}
            </span>
            <button
              type="submit"
              disabled={submitting || !body.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Posting...' : 'Post comment'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>Sign in with your Google account to join the discussion on this page.</span>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            Sign in with Google
          </button>
        </div>
      )}

      <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
        {comments.length === 0 ? (
          <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
            No comments posted yet. Be the first to start the conversation.
          </p>
        ) : (
          comments.map((comment) => {
            const canDelete = canModerate || (currentUserId && comment.authorId === currentUserId);
            return (
              <div key={comment.id} className="py-4 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {comment.authorName}
                    </span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className="tabular-nums"
                      title={formatAbsoluteTime(comment.createdAt)}
                    >
                      {formatRelativeTime(comment.createdAt)}
                    </span>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void onDeleteComment(comment.id)}
                      title="Delete comment"
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-700 dark:hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {renderCommentBodyWithMentions(comment.body, mentionDirectory, onNavigateSlug)}
                </p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
