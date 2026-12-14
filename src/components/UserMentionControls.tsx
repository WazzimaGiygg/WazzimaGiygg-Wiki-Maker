import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  AtSign,
  Ban,
  Lock,
  Radio,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import {
  formatUserMentionSnippet,
  getActiveMentionAutocompleteQuery,
  type BlockedUserPageInfo,
  type ExtractedUserMention,
  type UserMentionDirectoryEntry,
} from '../lib/userMentionUtils';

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

interface UserMentionAutocompletePopoverProps {
  text: string;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  directory: UserMentionDirectoryEntry[];
  onApplyText: (nextText: string, nextCursorPos: number) => void;
  maxResults?: number;
}

export const UserMentionAutocompletePopover: React.FC<UserMentionAutocompletePopoverProps> = ({
  text,
  textareaRef,
  directory,
  onApplyText,
  maxResults = 7,
}) => {
  const [caretPos, setCaretPos] = React.useState<number | null>(null);
  const [isFocused, setIsFocused] = React.useState(false);

  React.useEffect(() => {
    const el = textareaRef.current;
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
      }, 140);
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
  }, [textareaRef]);

  React.useEffect(() => {
    const el = textareaRef.current;
    if (el && document.activeElement === el) {
      setIsFocused(true);
      setCaretPos(el.selectionStart ?? text.length);
    }
  }, [text, textareaRef]);

  const activeTrigger = React.useMemo(() => {
    if (!isFocused || caretPos === null) return null;
    return getActiveMentionAutocompleteQuery(text, caretPos);
  }, [isFocused, caretPos, text]);

  const matches = React.useMemo(() => {
    if (!activeTrigger) return [];
    const q = activeTrigger.query.trim().toLowerCase();
    const filtered = q
      ? directory.filter(
          (entry) =>
            entry.displayName.toLowerCase().includes(q) ||
            entry.handle.toLowerCase().includes(q) ||
            entry.personalPageSlug.toLowerCase().includes(q)
        )
      : directory;
    return filtered.slice(0, maxResults);
  }, [activeTrigger, directory, maxResults]);

  if (!activeTrigger || matches.length === 0) {
    return null;
  }

  const handleSelectEntry = (entry: UserMentionDirectoryEntry) => {
    const snippet = `${formatUserMentionSnippet(entry)} `;
    const nextText =
      text.slice(0, activeTrigger.replaceStart) +
      snippet +
      text.slice(activeTrigger.replaceEnd);
    const nextCursor = activeTrigger.replaceStart + snippet.length;
    onApplyText(nextText, nextCursor);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
        setCaretPos(nextCursor);
        setIsFocused(true);
      }
    });
  };

  return (
    <div
      role="listbox"
      aria-label="Citar colaborador com @"
      className="mt-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] shadow-lg overflow-hidden z-20"
    >
      <div className="px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17] flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <AtSign className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
          <span>Citar usuário com caractere especial (@)</span>
        </span>
        <span className="font-mono text-[10px]">
          {activeTrigger.query ? `@${activeTrigger.query}` : '@'}
        </span>
      </div>

      <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
        {matches.map((entry) => (
          <button
            key={`${entry.uid}-${entry.personalPageSlug}`}
            type="button"
            role="option"
            aria-selected={false}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleSelectEntry(entry)}
            className={`w-full px-3 py-2 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
              entry.isBlocked
                ? 'bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100/80 dark:hover:bg-rose-950/45'
                : 'hover:bg-blue-50/70 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                {entry.isBlocked ? (
                  <Ban className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400 shrink-0" />
                ) : (
                  <UserCheck className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                )}
                <span className="truncate">@{entry.displayName}</span>
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate pl-5">
                :{entry.personalPageSlug}
              </p>
            </div>

            {entry.isBlocked ? (
              <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md border border-rose-300 dark:border-rose-800 bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 whitespace-nowrap shrink-0">
                Bloqueado · evite citar
              </span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                Inserir @
              </span>
            )}
          </button>
        ))}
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
