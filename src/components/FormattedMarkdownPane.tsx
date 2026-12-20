import React from 'react';
import { AtSign, ExternalLink, Link2, Unlink, X } from 'lucide-react';
import {
  createFormattedUserMentionHtml,
  editorElementToMarkdown,
  markdownToEditorHtml,
  wikiSnippetToEditorHtml,
} from '../lib/markdownRichBridge';
import { sanitizeSafeImageSrc, sanitizeSafeLinkHref, toWikiSlug } from '../lib/markdownUtils';
import { getActiveMentionAutocompleteQuery } from '../lib/userMentionUtils';
import type { ExternalMentionTrigger, UserCitationInsertMode } from './UserMentionControls';

export type RichFormatCommand =
  | 'bold'
  | 'italic'
  | 'heading2'
  | 'heading3'
  | 'paragraph'
  | 'wikilink'
  | 'externallink'
  | 'bulletList'
  | 'orderedList'
  | 'checklist'
  | 'blockquote'
  | 'codeBlock'
  | 'table'
  | 'hr';

export interface ActiveRichFormats {
  bold: boolean;
  italic: boolean;
  blockTag: string;
  unorderedList: boolean;
  orderedList: boolean;
}

export interface FormattedEditorHandle {
  focus: () => void;
  applyFormat: (command: RichFormatCommand) => void;
  insertRawWikiSnippet: (rawSnippet: string) => void;
  insertUserCitation: (
    entry: { displayName: string; personalPageSlug: string; uid?: string },
    mode: UserCitationInsertMode
  ) => void;
  replaceActiveMentionWithUser: (
    entry: { displayName: string; personalPageSlug: string; uid?: string },
    mode: UserCitationInsertMode
  ) => void;
}

interface FormattedMarkdownPaneProps {
  value: string;
  onChange: (nextMarkdown: string) => void;
  onActiveFormatsChange?: (formats: ActiveRichFormats) => void;
  onMentionTriggerChange?: (trigger: ExternalMentionTrigger | null) => void;
  onMentionKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => boolean;
  placeholder?: string;
  roundedClassName?: string;
  minHeightClassName?: string;
}

interface SelectedLinkEditState {
  anchor: HTMLAnchorElement;
  kind: 'wiki' | 'external' | 'user';
  target: string;
  label: string;
}

export const FormattedMarkdownPane = React.forwardRef<
  FormattedEditorHandle,
  FormattedMarkdownPaneProps
>(
  (
    {
      value,
      onChange,
      onActiveFormatsChange,
      onMentionTriggerChange,
      onMentionKeyDown,
      placeholder = 'Write directly in formatted mode...',
      roundedClassName = 'rounded-xl',
      minHeightClassName = 'min-h-[420px]',
    },
    ref
  ) => {
    const editorRef = React.useRef<HTMLDivElement | null>(null);
    const lastSyncedMarkdownRef = React.useRef<string>(value);
    const savedRangeRef = React.useRef<Range | null>(null);
    const activeMentionTargetRef = React.useRef<{
      node: Text;
      replaceStart: number;
      replaceEnd: number;
    } | null>(null);
    const [isEmpty, setIsEmpty] = React.useState(!value.trim());
    const [selectedLink, setSelectedLink] = React.useState<SelectedLinkEditState | null>(null);

    const syncFromDom = React.useCallback(() => {
      const el = editorRef.current;
      if (!el) return;
      const nextMd = editorElementToMarkdown(el);
      lastSyncedMarkdownRef.current = nextMd;
      setIsEmpty(!nextMd.trim());
      onChange(nextMd);
    }, [onChange]);

    // Hydrate DOM on initial mount and whenever `value` changes externally (e.g. typing in Code mode)
    React.useEffect(() => {
      const el = editorRef.current;
      if (!el) return;

      if (value === lastSyncedMarkdownRef.current && el.innerHTML !== '') {
        setIsEmpty(!value.trim());
        return;
      }

      const nextHtml = markdownToEditorHtml(value);
      if (el.innerHTML !== nextHtml) {
        const hadFocus = document.activeElement === el;
        el.innerHTML = nextHtml;
        if (hadFocus) {
          const sel = window.getSelection();
          if (sel) {
            const range = document.createRange();
            range.selectNodeContents(el);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
            savedRangeRef.current = range.cloneRange();
          }
        }
      }
      lastSyncedMarkdownRef.current = value;
      setIsEmpty(!value.trim());
    }, [value]);

    const detectMentionTriggerAtSelection = React.useCallback(() => {
      if (!onMentionTriggerChange) return;
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || document.activeElement !== el || !sel || sel.rangeCount === 0) {
        activeMentionTargetRef.current = null;
        onMentionTriggerChange(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (!range.collapsed || !el.contains(range.startContainer)) {
        activeMentionTargetRef.current = null;
        onMentionTriggerChange(null);
        return;
      }
      if (range.startContainer.nodeType !== Node.TEXT_NODE) {
        activeMentionTargetRef.current = null;
        onMentionTriggerChange(null);
        return;
      }
      const textNode = range.startContainer as Text;
      // Do not trigger inside an existing anchor or code element
      const parentEl = textNode.parentElement;
      if (parentEl && parentEl.closest('a, code, pre, [contenteditable="false"]')) {
        activeMentionTargetRef.current = null;
        onMentionTriggerChange(null);
        return;
      }

      const nodeText = textNode.textContent ?? '';
      const caretOffset = range.startOffset;
      const trigger = getActiveMentionAutocompleteQuery(nodeText, caretOffset);
      if (!trigger) {
        activeMentionTargetRef.current = null;
        onMentionTriggerChange(null);
        return;
      }

      activeMentionTargetRef.current = {
        node: textNode,
        replaceStart: trigger.replaceStart,
        replaceEnd: trigger.replaceEnd,
      };
      onMentionTriggerChange({
        query: trigger.query,
        replaceStart: trigger.replaceStart,
        replaceEnd: trigger.replaceEnd,
        triggerKey: `rich:${trigger.replaceStart}:${trigger.query}`,
      });
    }, [onMentionTriggerChange]);

    const saveSelection = React.useCallback(() => {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (el.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }, []);

    const restoreSelection = React.useCallback(() => {
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      const sel = window.getSelection();
      if (!sel) return;
      if (savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      } else if (sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }, []);

    const updateActiveFormats = React.useCallback(() => {
      if (!onActiveFormatsChange) return;
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || !el.contains(sel.anchorNode)) return;

      try {
        const blockTag = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
        onActiveFormatsChange({
          bold: document.queryCommandState('bold'),
          italic: document.queryCommandState('italic'),
          blockTag,
          unorderedList: document.queryCommandState('insertUnorderedList'),
          orderedList: document.queryCommandState('insertOrderedList'),
        });
      } catch {
        // Ignore browser-specific queryCommand errors
      }
    }, [onActiveFormatsChange]);

    React.useEffect(() => {
      const handleSelectionChange = () => {
        saveSelection();
        updateActiveFormats();
        detectMentionTriggerAtSelection();
      };
      document.addEventListener('selectionchange', handleSelectionChange);
      return () => document.removeEventListener('selectionchange', handleSelectionChange);
    }, [saveSelection, updateActiveFormats, detectMentionTriggerAtSelection]);

    const insertHtmlAtSelection = React.useCallback(
      (html: string) => {
        const el = editorRef.current;
        if (!el) return;
        restoreSelection();

        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const fragment = range.createContextualFragment(html);
          const lastInserted = fragment.lastChild;
          range.insertNode(fragment);
          if (lastInserted) {
            const nextRange = document.createRange();
            nextRange.setStartAfter(lastInserted);
            nextRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(nextRange);
            savedRangeRef.current = nextRange.cloneRange();
          }
        } else {
          el.insertAdjacentHTML('beforeend', html);
        }

        syncFromDom();
      },
      [restoreSelection, syncFromDom]
    );

    const buildUserCitationHtml = React.useCallback(
      (
        entry: { displayName: string; personalPageSlug: string; uid?: string },
        mode: UserCitationInsertMode
      ): string => {
        if (mode === 'id') {
          const safeUid = (entry.uid || entry.personalPageSlug || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          return `${safeUid} `;
        }
        return `${createFormattedUserMentionHtml(
          entry.displayName,
          entry.personalPageSlug,
          mode === 'formatted' ? 'formatted' : 'mention'
        )} `;
      },
      []
    );

    const openAnchorEditor = React.useCallback((anchor: HTMLAnchorElement) => {
      const wikiUser = anchor.getAttribute('data-wiki-user');
      const wikiSlug = anchor.getAttribute('data-wiki-slug');
      const href = anchor.getAttribute('href') || '';
      const label = anchor.textContent ?? '';
      if (wikiUser || href.startsWith('https://wiki.user/')) {
        let slug = wikiUser || href.slice('https://wiki.user/'.length);
        try {
          slug = decodeURIComponent(slug);
        } catch {
          // Keep raw slug if malformed URI component
        }
        setSelectedLink({
          anchor,
          kind: 'user',
          target: slug,
          label: (label || slug).replace(/^@+/, ''),
        });
      } else if (wikiSlug) {
        setSelectedLink({
          anchor,
          kind: 'wiki',
          target: wikiSlug,
          label: label || wikiSlug,
        });
      } else if (href.startsWith('https://wiki.internal/')) {
        const slug = href.slice('https://wiki.internal/'.length);
        setSelectedLink({
          anchor,
          kind: 'wiki',
          target: slug,
          label: label || slug,
        });
      } else {
        setSelectedLink({
          anchor,
          kind: 'external',
          target: href || 'https://example.com',
          label: label || 'Link',
        });
      }
    }, []);

    const applyRichCommand = React.useCallback(
      (command: RichFormatCommand) => {
        const el = editorRef.current;
        if (!el) return;
        restoreSelection();

        const sel = window.getSelection();
        const selectedText = sel && sel.rangeCount > 0 ? sel.toString().trim() : '';

        switch (command) {
          case 'bold':
            document.execCommand('bold');
            break;
          case 'italic':
            document.execCommand('italic');
            break;
          case 'heading2': {
            const current = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
            document.execCommand('formatBlock', false, current === 'h2' ? 'P' : 'H2');
            break;
          }
          case 'heading3': {
            const current = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
            document.execCommand('formatBlock', false, current === 'h3' ? 'P' : 'H3');
            break;
          }
          case 'paragraph':
            document.execCommand('formatBlock', false, 'P');
            break;
          case 'bulletList':
            document.execCommand('insertUnorderedList');
            break;
          case 'orderedList':
            document.execCommand('insertOrderedList');
            break;
          case 'blockquote': {
            const current = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
            document.execCommand('formatBlock', false, current === 'blockquote' ? 'P' : 'BLOCKQUOTE');
            break;
          }
          case 'checklist': {
            const itemLabel = (selectedText || 'Pending task')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;')
              .replace(/'/g, '&#39;');
            insertHtmlAtSelection(
              `<ul data-task-list="true"><li data-task-item="true"><input type="checkbox" /> ${itemLabel}</li></ul><p><br /></p>`
            );
            return;
          }
          case 'codeBlock': {
            const codeSample = (selectedText || 'const example = "wiki";')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
            insertHtmlAtSelection(
              `<pre data-lang="ts"><code>${codeSample}</code></pre><p><br /></p>`
            );
            return;
          }
          case 'table': {
            insertHtmlAtSelection(
              `<table><thead><tr><th>Column 1</th><th>Column 2</th></tr></thead><tbody><tr><td>Value 1</td><td>Value 2</td></tr><tr><td>Row 2A</td><td>Row 2B</td></tr></tbody></table><p><br /></p>`
            );
            return;
          }
          case 'hr': {
            insertHtmlAtSelection('<hr /><p><br /></p>');
            return;
          }
          case 'wikilink': {
            const label = (selectedText || 'Link Text')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;')
              .replace(/'/g, '&#39;');
            const slug = selectedText ? toWikiSlug(selectedText) || 'page-slug' : 'page-slug';
            insertHtmlAtSelection(
              `<a href="https://wiki.internal/${slug}" data-wiki-slug="${slug}" class="wiki-rich-wikilink">${label}</a>`
            );
            const insertedAnchor = el.querySelector(
              `a[data-wiki-slug="${slug}"]`
            ) as HTMLAnchorElement | null;
            if (insertedAnchor) {
              openAnchorEditor(insertedAnchor);
            }
            return;
          }
          case 'externallink': {
            const label = (selectedText || 'Link Text')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;')
              .replace(/'/g, '&#39;');
            const href = 'https://example.com';
            insertHtmlAtSelection(`<a href="${href}">${label}</a>`);
            const anchors = el.querySelectorAll(`a[href="${href}"]`);
            const insertedAnchor = anchors[anchors.length - 1] as HTMLAnchorElement | undefined;
            if (insertedAnchor) {
              openAnchorEditor(insertedAnchor);
            }
            return;
          }
        }

        syncFromDom();
        updateActiveFormats();
      },
      [insertHtmlAtSelection, openAnchorEditor, restoreSelection, syncFromDom, updateActiveFormats]
    );

    React.useImperativeHandle(
      ref,
      () => ({
        focus: () => {
          editorRef.current?.focus();
        },
        applyFormat: applyRichCommand,
        insertRawWikiSnippet: (rawSnippet: string) => {
          const fragmentHtml = wikiSnippetToEditorHtml(rawSnippet);
          const isBlock = rawSnippet.trim().startsWith(':::');
          insertHtmlAtSelection(isBlock ? `${fragmentHtml}<p><br /></p>` : `${fragmentHtml} `);
        },
        insertUserCitation: (entry, mode) => {
          insertHtmlAtSelection(buildUserCitationHtml(entry, mode));
          activeMentionTargetRef.current = null;
          onMentionTriggerChange?.(null);
        },
        replaceActiveMentionWithUser: (entry, mode) => {
          const el = editorRef.current;
          const target = activeMentionTargetRef.current;
          if (el && target && el.contains(target.node)) {
            const nodeLen = target.node.textContent?.length ?? 0;
            const start = Math.max(0, Math.min(target.replaceStart, nodeLen));
            const end = Math.max(start, Math.min(target.replaceEnd, nodeLen));
            const range = document.createRange();
            range.setStart(target.node, start);
            range.setEnd(target.node, end);
            const sel = window.getSelection();
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(range);
              savedRangeRef.current = range.cloneRange();
            }
          }
          insertHtmlAtSelection(buildUserCitationHtml(entry, mode));
          activeMentionTargetRef.current = null;
          onMentionTriggerChange?.(null);
        },
      }),
      [
        applyRichCommand,
        buildUserCitationHtml,
        insertHtmlAtSelection,
        onMentionTriggerChange,
      ]
    );

    const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      if (target instanceof HTMLInputElement && target.type === 'checkbox') {
        if (target.checked) {
          target.setAttribute('checked', '');
        } else {
          target.removeAttribute('checked');
        }
        syncFromDom();
        return;
      }

      const anchor = target.closest('a');
      if (anchor && editorRef.current?.contains(anchor)) {
        e.preventDefault();
        openAnchorEditor(anchor);
        return;
      }

      if (selectedLink) {
        setSelectedLink(null);
      }
    };

    const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (onMentionKeyDown?.(e)) {
        return;
      }

      const isMod = e.metaKey || e.ctrlKey;
      const keyLower = e.key.toLowerCase();

      if (isMod && !e.shiftKey) {
        if (keyLower === 'b') {
          e.preventDefault();
          applyRichCommand('bold');
          return;
        }
        if (keyLower === 'i') {
          e.preventDefault();
          applyRichCommand('italic');
          return;
        }
        // Defer Undo (Ctrl+Z), Redo (Ctrl+R / Ctrl+Y), and Replace (Ctrl+H) to MarkdownEditor's unified history/panel
        if (keyLower === 'z' || keyLower === 'r' || keyLower === 'y' || keyLower === 'h') {
          e.preventDefault();
          return;
        }
      }

      if (isMod && e.shiftKey && keyLower === 'z') {
        e.preventDefault();
        return;
      }

      if (isMod && e.shiftKey && keyLower === 'l') {
        e.preventDefault();
        applyRichCommand('wikilink');
        return;
      }

      if (e.key === 'Tab') {
        const sel = window.getSelection();
        const anchorNode = sel?.anchorNode;
        const cell =
          anchorNode instanceof HTMLElement
            ? anchorNode.closest('td, th')
            : anchorNode?.parentElement?.closest('td, th');
        if (cell && editorRef.current?.contains(cell)) {
          e.preventDefault();
          const table = cell.closest('table');
          if (table) {
            const cells = Array.from(table.querySelectorAll('th, td'));
            const idx = cells.indexOf(cell);
            const nextCell = e.shiftKey ? cells[idx - 1] : cells[idx + 1];
            if (nextCell) {
              const range = document.createRange();
              range.selectNodeContents(nextCell);
              range.collapse(false);
              sel?.removeAllRanges();
              sel?.addRange(range);
            }
          }
        }
      }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
      const htmlData = e.clipboardData.getData('text/html');
      const textData = e.clipboardData.getData('text/plain');

      if (!htmlData && textData) {
        // Insert plain text cleanly respecting line breaks
        e.preventDefault();
        const escaped = textData
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/\r?\n/g, '<br />');
        document.execCommand('insertHTML', false, escaped);
        syncFromDom();
        return;
      }

      if (htmlData) {
        // Strict allowlist sanitizer for pasted HTML (blocks scripts, embeds, SVGs, math, forms, styles, event handlers, and unsafe URL schemes)
        e.preventDefault();
        const ALLOWED_TAGS = new Set([
          'p',
          'br',
          'h1',
          'h2',
          'h3',
          'h4',
          'h5',
          'h6',
          'strong',
          'b',
          'em',
          'i',
          'del',
          's',
          'strike',
          'u',
          'code',
          'pre',
          'blockquote',
          'ul',
          'ol',
          'li',
          'table',
          'thead',
          'tbody',
          'tr',
          'th',
          'td',
          'hr',
          'a',
          'img',
          'span',
          'div',
        ]);
        const DROP_WITH_CONTENT_TAGS = new Set([
          'script',
          'style',
          'iframe',
          'object',
          'embed',
          'svg',
          'math',
          'noscript',
          'template',
          'form',
          'input',
          'button',
          'textarea',
          'select',
          'option',
          'link',
          'meta',
          'base',
          'title',
          'head',
        ]);

        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlData, 'text/html');
        const cleanRoot = document.createDocumentFragment();

        const sanitizeNode = (node: Node, targetParent: Node): void => {
          if (node.nodeType === Node.TEXT_NODE) {
            targetParent.appendChild(document.createTextNode(node.textContent ?? ''));
            return;
          }
          if (node.nodeType !== Node.ELEMENT_NODE) {
            return;
          }

          const srcEl = node as HTMLElement;
          const tag = srcEl.tagName.toLowerCase();

          if (DROP_WITH_CONTENT_TAGS.has(tag)) {
            return;
          }

          if (!ALLOWED_TAGS.has(tag)) {
            Array.from(srcEl.childNodes).forEach((child) => sanitizeNode(child, targetParent));
            return;
          }

          if (tag === 'img') {
            const safeSrc = sanitizeSafeImageSrc(srcEl.getAttribute('src'));
            if (!safeSrc) return;
            const cleanImg = document.createElement('img');
            cleanImg.setAttribute('src', safeSrc);
            const alt = srcEl.getAttribute('alt');
            if (alt) cleanImg.setAttribute('alt', alt.slice(0, 200));
            targetParent.appendChild(cleanImg);
            return;
          }

          const cleanEl = document.createElement(tag);

          if (tag === 'a') {
            const safeHref = sanitizeSafeLinkHref(srcEl.getAttribute('href'));
            cleanEl.setAttribute('href', safeHref);
            if (/^https?:\/\//i.test(safeHref)) {
              cleanEl.setAttribute('rel', 'noopener noreferrer');
            }
          } else if (tag === 'ol') {
            const rawStart = srcEl.getAttribute('start');
            if (rawStart && /^\d+$/.test(rawStart)) {
              cleanEl.setAttribute('start', String(Math.max(1, Number.parseInt(rawStart, 10))));
            }
          }

          Array.from(srcEl.childNodes).forEach((child) => sanitizeNode(child, cleanEl));
          targetParent.appendChild(cleanEl);
        };

        Array.from(doc.body.childNodes).forEach((child) => sanitizeNode(child, cleanRoot));
        const wrapper = document.createElement('div');
        wrapper.appendChild(cleanRoot);
        document.execCommand('insertHTML', false, wrapper.innerHTML);
        syncFromDom();
      }
    };

    const handleApplyLinkEdit = (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedLink || !editorRef.current?.contains(selectedLink.anchor)) {
        setSelectedLink(null);
        return;
      }

      const { anchor, kind, target, label } = selectedLink;
      const cleanedLabel = label.trim() || target.trim() || 'Link';

      if (kind === 'user') {
        const cleanedSlug = target.trim().replace(/^@+/, '') || 'start';
        const cleanDisplay = cleanedLabel.replace(/^@+/, '').trim() || cleanedSlug;
        anchor.removeAttribute('data-wiki-slug');
        anchor.setAttribute('data-wiki-user', cleanedSlug);
        anchor.setAttribute('href', `https://wiki.user/${encodeURIComponent(cleanedSlug)}`);
        anchor.className = 'wiki-rich-usermark';
        anchor.textContent = `@${cleanDisplay}`;
      } else if (kind === 'wiki') {
        const cleanedSlug = toWikiSlug(target) || 'start';
        anchor.removeAttribute('data-wiki-user');
        anchor.removeAttribute('data-wiki-user-format');
        anchor.setAttribute('data-wiki-slug', cleanedSlug);
        anchor.setAttribute('href', `https://wiki.internal/${cleanedSlug}`);
        anchor.className = 'wiki-rich-wikilink';
        anchor.textContent = cleanedLabel;
      } else {
        const trimmedUrl = target.trim();
        const candidate = sanitizeSafeLinkHref(trimmedUrl);
        const safeUrl = candidate && candidate !== '#' ? candidate : 'https://example.com';
        anchor.removeAttribute('data-wiki-slug');
        anchor.removeAttribute('data-wiki-user');
        anchor.removeAttribute('data-wiki-user-format');
        anchor.removeAttribute('class');
        anchor.setAttribute('href', safeUrl);
        anchor.textContent = cleanedLabel;
      }

      setSelectedLink(null);
      syncFromDom();
    };

    const handleUnlink = () => {
      if (!selectedLink || !editorRef.current?.contains(selectedLink.anchor)) {
        setSelectedLink(null);
        return;
      }
      const textNode = document.createTextNode(selectedLink.anchor.textContent || selectedLink.label);
      selectedLink.anchor.replaceWith(textNode);
      setSelectedLink(null);
      syncFromDom();
    };

    return (
      <div className="relative flex flex-col">
        {selectedLink && (
          <form
            onSubmit={handleApplyLinkEdit}
            className="mb-2 p-2.5 rounded-lg border border-blue-200 dark:border-blue-800/80 bg-blue-50/90 dark:bg-blue-950/40 flex flex-wrap items-center gap-2 text-xs"
          >
            <span className="inline-flex items-center gap-1 font-semibold text-blue-900 dark:text-blue-200 shrink-0">
              {selectedLink.kind === 'user' ? (
                <>
                  <AtSign className="w-3.5 h-3.5" />
                  <span>User citation</span>
                </>
              ) : selectedLink.kind === 'wiki' ? (
                <>
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Internal link</span>
                </>
              ) : (
                <>
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>External URL</span>
                </>
              )}
            </span>
            <input
              type="text"
              value={selectedLink.target}
              onChange={(e) =>
                setSelectedLink((prev) => (prev ? { ...prev, target: e.target.value } : null))
              }
              placeholder={
                selectedLink.kind === 'user'
                  ? 'user-slug'
                  : selectedLink.kind === 'wiki'
                  ? 'page-slug'
                  : 'https://...'
              }
              aria-label={
                selectedLink.kind === 'user'
                  ? 'User personal page slug'
                  : selectedLink.kind === 'wiki'
                  ? 'Page slug'
                  : 'External URL'
              }
              className="flex-1 min-w-[140px] px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 font-mono text-xs focus:outline-none focus:border-blue-700"
            />
            <input
              type="text"
              value={selectedLink.label}
              onChange={(e) =>
                setSelectedLink((prev) => (prev ? { ...prev, label: e.target.value } : null))
              }
              placeholder="Display text"
              aria-label="Link display text"
              className="flex-1 min-w-[130px] px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:border-blue-700"
            />
            <button
              type="submit"
              className="px-2.5 py-1 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800 transition-colors cursor-pointer shrink-0"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={handleUnlink}
              title="Remove link while keeping text"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <Unlink className="w-3 h-3" />
              <span>Unlink</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedLink(null)}
              aria-label="Close link editor"
              className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}

        <div className="relative">
          {isEmpty && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-4 left-4 right-4 text-sm text-slate-400 dark:text-slate-500 select-none"
            >
              {placeholder}
            </div>
          )}

          <div
            ref={editorRef}
            role="textbox"
            aria-multiline="true"
            aria-label="Formatted text editor"
            contentEditable
            suppressContentEditableWarning
            onInput={() => {
              const el = editorRef.current;
              if (el && el.innerHTML === '') {
                el.innerHTML = '<p><br /></p>';
              }
              syncFromDom();
              updateActiveFormats();
              detectMentionTriggerAtSelection();
            }}
            onClick={handleEditorClick}
            onKeyDown={handleEditorKeyDown}
            onPaste={handlePaste}
            onBlur={() => {
              saveSelection();
              syncFromDom();
              window.setTimeout(() => {
                if (document.activeElement !== editorRef.current) {
                  onMentionTriggerChange?.(null);
                }
              }, 150);
            }}
            className={`${minHeightClassName} max-h-[680px] overflow-y-auto p-4 sm:p-5 text-sm leading-relaxed ${roundedClassName} border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 [&_h1]:font-display [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:text-left [&_h1]:mt-4 [&_h1]:mb-2 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-left [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:pb-1 [&_h2]:border-b [&_h2]:border-slate-200 dark:[&_h2]:border-slate-800 [&_h3]:font-display [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-left [&_h3]:mt-4 [&_h3]:mb-1.5 [&_p]:my-2 [&_p]:text-justify [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2 [&_ul[data-task-list]]:list-none [&_ul[data-task-list]]:pl-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2 [&_li]:my-1 [&_li]:text-justify [&_blockquote]:border-l-3 [&_blockquote]:border-blue-600/70 [&_blockquote]:pl-3.5 [&_blockquote]:py-0.5 [&_blockquote]:my-3 [&_blockquote]:text-slate-600 dark:[&_blockquote]:text-slate-300 [&_blockquote]:italic [&_blockquote]:text-justify [&_code]:font-mono [&_code]:text-xs [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:bg-slate-100 dark:[&_code]:bg-slate-800 [&_pre]:font-mono [&_pre]:text-xs [&_pre]:text-left [&_pre]:p-3 [&_pre]:my-3 [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-slate-200 dark:[&_pre]:border-slate-800 [&_pre]:bg-slate-50 dark:[&_pre]:bg-[#0f1623] [&_pre]:overflow-x-auto [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_a]:text-blue-700 dark:[&_a]:text-blue-400 [&_a]:underline [&_a]:decoration-blue-500/60 [&_a]:underline-offset-2 [&_a.wiki-rich-wikilink]:font-medium [&_a.wiki-rich-usermark]:inline-flex [&_a.wiki-rich-usermark]:items-baseline [&_a.wiki-rich-usermark]:px-1.5 [&_a.wiki-rich-usermark]:py-0.5 [&_a.wiki-rich-usermark]:mx-0.5 [&_a.wiki-rich-usermark]:rounded-md [&_a.wiki-rich-usermark]:border [&_a.wiki-rich-usermark]:border-blue-200 dark:[&_a.wiki-rich-usermark]:border-blue-800/70 [&_a.wiki-rich-usermark]:bg-blue-50/85 dark:[&_a.wiki-rich-usermark]:bg-blue-950/40 [&_a.wiki-rich-usermark]:text-blue-800 dark:[&_a.wiki-rich-usermark]:text-blue-200 [&_a.wiki-rich-usermark]:no-underline [&_a.wiki-rich-usermark]:font-medium [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_img]:border [&_img]:border-slate-200 dark:[&_img]:border-slate-800 [&_img]:my-2 [&_hr]:my-4 [&_hr]:border-slate-200 dark:[&_hr]:border-slate-800 [&_table]:w-full [&_table]:my-3 [&_table]:border-collapse [&_table]:text-xs [&_th]:border [&_th]:border-slate-300 dark:[&_th]:border-slate-700 [&_th]:bg-slate-100 dark:[&_th]:bg-slate-800/80 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border [&_td]:border-slate-300 dark:[&_td]:border-slate-700 [&_td]:px-2.5 [&_td]:py-1.5 [&_.wiki-rich-token-inline]:inline-flex [&_.wiki-rich-token-inline]:items-center [&_.wiki-rich-token-inline]:px-1.5 [&_.wiki-rich-token-inline]:py-0.5 [&_.wiki-rich-token-inline]:mx-0.5 [&_.wiki-rich-token-inline]:rounded [&_.wiki-rich-token-inline]:border [&_.wiki-rich-token-inline]:border-blue-200 dark:[&_span.wiki-rich-token-inline]:border-blue-800 [&_.wiki-rich-token-inline]:bg-blue-50/80 dark:[&_.wiki-rich-token-inline]:bg-blue-950/40 [&_.wiki-rich-token-inline]:font-mono [&_.wiki-rich-token-inline]:text-[11px] [&_.wiki-rich-token-inline]:text-blue-800 dark:[&_.wiki-rich-token-inline]:text-blue-300 [&_.wiki-rich-token-inline]:select-none [&_.wiki-rich-token-block]:my-2.5 [&_.wiki-rich-token-block]:px-3 [&_.wiki-rich-token-block]:py-2 [&_.wiki-rich-token-block]:rounded-lg [&_.wiki-rich-token-block]:border [&_.wiki-rich-token-block]:border-blue-200 dark:[&_.wiki-rich-token-block]:border-blue-800 [&_.wiki-rich-token-block]:bg-blue-50/60 dark:[&_.wiki-rich-token-block]:bg-blue-950/30 [&_.wiki-rich-token-block]:font-mono [&_.wiki-rich-token-block]:text-xs [&_.wiki-rich-token-block]:text-blue-900 dark:[&_.wiki-rich-token-block]:text-blue-200 [&_.wiki-rich-token-block]:select-none`}
          />
        </div>
      </div>
    );
  }
);

FormattedMarkdownPane.displayName = 'FormattedMarkdownPane';
