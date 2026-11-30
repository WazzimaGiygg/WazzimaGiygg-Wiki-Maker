export interface DiffToken {
  type: 'equal' | 'add' | 'remove';
  text: string;
}

export interface LineDiffOp {
  type: 'equal' | 'add' | 'remove';
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface SideBySideDiffRow {
  kind: 'context' | 'modified' | 'added' | 'removed';
  oldLine?: number;
  newLine?: number;
  oldText?: string;
  newText?: string;
  oldTokens?: DiffToken[];
  newTokens?: DiffToken[];
}

export interface UnifiedDiffRow {
  kind: 'context' | 'added' | 'removed';
  oldLine?: number;
  newLine?: number;
  text: string;
  tokens?: DiffToken[];
}

export interface DiffHunk<TRow> {
  id: string;
  collapsed: boolean;
  oldStartLine: number;
  newStartLine: number;
  rows: TRow[];
}

export interface ComputedDiffSummary {
  addedLines: number;
  removedLines: number;
  changedLines: number;
  unchangedLines: number;
  oldTotalLines: number;
  newTotalLines: number;
  addedWords: number;
  removedWords: number;
}

export interface SectionHeadingEntry {
  line: number;
  level: number;
  title: string;
}

export type VisualBlockKind =
  | 'heading'
  | 'paragraph'
  | 'list-item'
  | 'blockquote'
  | 'code'
  | 'table'
  | 'directive'
  | 'hr';

export interface DirectiveFieldEntry {
  key: string;
  value: string;
}

export interface VisualDocBlock {
  id: string;
  kind: VisualBlockKind;
  raw: string;
  displayText: string;
  lineStart: number;
  sectionTitle?: string;
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  ordered?: boolean;
  marker?: string;
  depth?: number;
  checked?: boolean | null;
  language?: string;
  code?: string;
  headers?: string[];
  tableRows?: string[][];
  directiveKind?: 'infobox' | 'predefinicao' | 'reflist';
  directiveSubtype?: string;
  directiveTitle?: string;
  directiveFields?: DirectiveFieldEntry[];
}

export interface VisualTableCellDiff {
  kind: 'equal' | 'modified' | 'added' | 'removed';
  tokens: DiffToken[];
  oldText: string;
  newText: string;
}

export interface VisualTableRowDiff {
  kind: 'context' | 'modified' | 'added' | 'removed';
  cells: VisualTableCellDiff[];
}

export interface VisualDirectiveFieldDiff {
  key: string;
  kind: 'equal' | 'modified' | 'added' | 'removed';
  oldValue?: string;
  newValue?: string;
  tokens?: DiffToken[];
}

export interface VisualDiffBlock {
  id: string;
  kind: 'context' | 'modified' | 'added' | 'removed';
  oldBlock?: VisualDocBlock;
  newBlock?: VisualDocBlock;
  unifiedTokens?: DiffToken[];
  formattingOnlyChanged?: boolean;
  sourceUnifiedTokens?: DiffToken[];
  codeRows?: UnifiedDiffRow[];
  tableHeaderDiff?: VisualTableRowDiff;
  tableRowDiffs?: VisualTableRowDiff[];
  directiveFieldDiffs?: VisualDirectiveFieldDiff[];
  oldLine?: number;
  newLine?: number;
}

export interface VisualDiffSummary {
  addedBlocks: number;
  removedBlocks: number;
  modifiedBlocks: number;
  unchangedBlocks: number;
  addedWords: number;
  removedWords: number;
}

const utf8Encoder = new TextEncoder();

export function getUtf8ByteLength(text: string): number {
  if (!text) return 0;
  return utf8Encoder.encode(text).length;
}

export function formatByteDelta(delta: number): string {
  if (delta > 0) return `+${delta.toLocaleString('en-US')}`;
  if (delta < 0) return `${delta.toLocaleString('en-US')}`;
  return '0';
}

function splitLines(text: string): string[] {
  if (!text) return [];
  return text.replace(/\r\n/g, '\n').split('\n');
}

function tokenizeLineForWordDiff(line: string): string[] {
  if (!line) return [];
  const tokens = line.match(/[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]+/gu);
  return tokens ?? [line];
}

function mergeAdjacentTokens(tokens: DiffToken[]): DiffToken[] {
  const merged: DiffToken[] = [];
  for (const tok of tokens) {
    if (!tok.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.type === tok.type) {
      prev.text += tok.text;
    } else {
      merged.push({ ...tok });
    }
  }
  return merged;
}

/**
 * Computes word/punctuation-level inline diff tokens between two modified lines.
 */
export function diffInlineWords(
  oldLine: string,
  newLine: string
): { oldTokens: DiffToken[]; newTokens: DiffToken[] } {
  if (oldLine === newLine) {
    return {
      oldTokens: oldLine ? [{ type: 'equal', text: oldLine }] : [],
      newTokens: newLine ? [{ type: 'equal', text: newLine }] : [],
    };
  }

  const a = tokenizeLineForWordDiff(oldLine);
  const b = tokenizeLineForWordDiff(newLine);

  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const aMid = a.slice(prefix, a.length - suffix);
  const bMid = b.slice(prefix, b.length - suffix);

  const prefixText = a.slice(0, prefix).join('');
  const suffixText = suffix > 0 ? a.slice(a.length - suffix).join('') : '';

  const oldMidTokens: DiffToken[] = [];
  const newMidTokens: DiffToken[] = [];

  if (aMid.length === 0 && bMid.length === 0) {
    // Identical after trimming
  } else if (aMid.length === 0) {
    newMidTokens.push({ type: 'add', text: bMid.join('') });
  } else if (bMid.length === 0) {
    oldMidTokens.push({ type: 'remove', text: aMid.join('') });
  } else if (aMid.length * bMid.length > 60_000) {
    // Safety bound for unusually huge single-paragraph lines
    oldMidTokens.push({ type: 'remove', text: aMid.join('') });
    newMidTokens.push({ type: 'add', text: bMid.join('') });
  } else {
    const n = aMid.length;
    const m = bMid.length;
    const stride = m + 1;
    const dp = new Int32Array((n + 1) * (m + 1));

    for (let i = n - 1; i >= 0; i--) {
      const rowOffset = i * stride;
      const nextRowOffset = (i + 1) * stride;
      for (let j = m - 1; j >= 0; j--) {
        if (aMid[i] === bMid[j]) {
          dp[rowOffset + j] = dp[nextRowOffset + (j + 1)] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + (j + 1)];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (aMid[i] === bMid[j]) {
        oldMidTokens.push({ type: 'equal', text: aMid[i] });
        newMidTokens.push({ type: 'equal', text: bMid[j] });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
        oldMidTokens.push({ type: 'remove', text: aMid[i] });
        i += 1;
      } else {
        newMidTokens.push({ type: 'add', text: bMid[j] });
        j += 1;
      }
    }
    while (i < n) {
      oldMidTokens.push({ type: 'remove', text: aMid[i] });
      i += 1;
    }
    while (j < m) {
      newMidTokens.push({ type: 'add', text: bMid[j] });
      j += 1;
    }
  }

  const oldTokens = mergeAdjacentTokens([
    ...(prefixText ? [{ type: 'equal' as const, text: prefixText }] : []),
    ...oldMidTokens,
    ...(suffixText ? [{ type: 'equal' as const, text: suffixText }] : []),
  ]);

  const newTokens = mergeAdjacentTokens([
    ...(prefixText ? [{ type: 'equal' as const, text: prefixText }] : []),
    ...newMidTokens,
    ...(suffixText ? [{ type: 'equal' as const, text: suffixText }] : []),
  ]);

  return { oldTokens, newTokens };
}

/**
 * Computes line-level diff operations between two texts using prefix/suffix trimming and LCS.
 */
export function computeLineDiff(oldText: string, newText: string): LineDiffOp[] {
  const a = splitLines(oldText);
  const b = splitLines(newText);

  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const ops: LineDiffOp[] = [];
  for (let p = 0; p < prefix; p++) {
    ops.push({ type: 'equal', text: a[p], oldLine: p + 1, newLine: p + 1 });
  }

  const aMid = a.slice(prefix, a.length - suffix);
  const bMid = b.slice(prefix, b.length - suffix);
  const n = aMid.length;
  const m = bMid.length;

  if (n === 0 && m > 0) {
    for (let j = 0; j < m; j++) {
      ops.push({ type: 'add', text: bMid[j], newLine: prefix + j + 1 });
    }
  } else if (m === 0 && n > 0) {
    for (let i = 0; i < n; i++) {
      ops.push({ type: 'remove', text: aMid[i], oldLine: prefix + i + 1 });
    }
  } else if (n > 0 && m > 0) {
    if (n * m <= 1_600_000) {
      const stride = m + 1;
      const dp = new Int32Array((n + 1) * (m + 1));

      for (let i = n - 1; i >= 0; i--) {
        const rowOffset = i * stride;
        const nextRowOffset = (i + 1) * stride;
        for (let j = m - 1; j >= 0; j--) {
          if (aMid[i] === bMid[j]) {
            dp[rowOffset + j] = dp[nextRowOffset + (j + 1)] + 1;
          } else {
            const down = dp[nextRowOffset + j];
            const right = dp[rowOffset + (j + 1)];
            dp[rowOffset + j] = down >= right ? down : right;
          }
        }
      }

      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (aMid[i] === bMid[j]) {
          ops.push({
            type: 'equal',
            text: aMid[i],
            oldLine: prefix + i + 1,
            newLine: prefix + j + 1,
          });
          i += 1;
          j += 1;
        } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
          ops.push({ type: 'remove', text: aMid[i], oldLine: prefix + i + 1 });
          i += 1;
        } else {
          ops.push({ type: 'add', text: bMid[j], newLine: prefix + j + 1 });
          j += 1;
        }
      }
      while (i < n) {
        ops.push({ type: 'remove', text: aMid[i], oldLine: prefix + i + 1 });
        i += 1;
      }
      while (j < m) {
        ops.push({ type: 'add', text: bMid[j], newLine: prefix + j + 1 });
        j += 1;
      }
    } else {
      // Fallback for extreme >1.2k x 1.2k changed middle blocks
      for (let i = 0; i < n; i++) {
        ops.push({ type: 'remove', text: aMid[i], oldLine: prefix + i + 1 });
      }
      for (let j = 0; j < m; j++) {
        ops.push({ type: 'add', text: bMid[j], newLine: prefix + j + 1 });
      }
    }
  }

  for (let s = 0; s < suffix; s++) {
    const oldIdx = a.length - suffix + s;
    const newIdx = b.length - suffix + s;
    ops.push({
      type: 'equal',
      text: a[oldIdx],
      oldLine: oldIdx + 1,
      newLine: newIdx + 1,
    });
  }

  return ops;
}

/**
 * Converts flat line diff operations into paired Side-by-Side rows with inline word diffs
 * and summary statistics.
 */
function countWordsInString(text: string): number {
  if (!text) return 0;
  const matches = text.match(/[\p{L}\p{N}_]+/gu);
  return matches ? matches.length : 0;
}

function countWordsInTokens(tokens: DiffToken[], targetType: 'add' | 'remove'): number {
  let count = 0;
  for (const tok of tokens) {
    if (tok.type === targetType) {
      count += countWordsInString(tok.text);
    }
  }
  return count;
}

export function buildSideBySideRowsAndSummary(ops: LineDiffOp[]): {
  rows: SideBySideDiffRow[];
  summary: ComputedDiffSummary;
} {
  const rows: SideBySideDiffRow[] = [];
  let addedLines = 0;
  let removedLines = 0;
  let changedLines = 0;
  let unchangedLines = 0;
  let oldTotalLines = 0;
  let newTotalLines = 0;
  let addedWords = 0;
  let removedWords = 0;

  let i = 0;
  while (i < ops.length) {
    if (ops[i].type === 'equal') {
      const op = ops[i];
      rows.push({
        kind: 'context',
        oldLine: op.oldLine,
        newLine: op.newLine,
        oldText: op.text,
        newText: op.text,
      });
      unchangedLines += 1;
      oldTotalLines += 1;
      newTotalLines += 1;
      i += 1;
      continue;
    }

    const removedBatch: LineDiffOp[] = [];
    const addedBatch: LineDiffOp[] = [];
    while (i < ops.length && ops[i].type !== 'equal') {
      if (ops[i].type === 'remove') {
        removedBatch.push(ops[i]);
      } else {
        addedBatch.push(ops[i]);
      }
      i += 1;
    }

    oldTotalLines += removedBatch.length;
    newTotalLines += addedBatch.length;

    const pairCount = Math.min(removedBatch.length, addedBatch.length);
    for (let k = 0; k < pairCount; k++) {
      const rem = removedBatch[k];
      const add = addedBatch[k];
      const { oldTokens, newTokens } = diffInlineWords(rem.text, add.text);
      removedWords += countWordsInTokens(oldTokens, 'remove');
      addedWords += countWordsInTokens(newTokens, 'add');
      rows.push({
        kind: 'modified',
        oldLine: rem.oldLine,
        newLine: add.newLine,
        oldText: rem.text,
        newText: add.text,
        oldTokens,
        newTokens,
      });
      changedLines += 1;
    }

    for (let k = pairCount; k < removedBatch.length; k++) {
      const rem = removedBatch[k];
      removedWords += countWordsInString(rem.text);
      rows.push({
        kind: 'removed',
        oldLine: rem.oldLine,
        oldText: rem.text,
        oldTokens: rem.text ? [{ type: 'remove', text: rem.text }] : [],
      });
      removedLines += 1;
    }

    for (let k = pairCount; k < addedBatch.length; k++) {
      const add = addedBatch[k];
      addedWords += countWordsInString(add.text);
      rows.push({
        kind: 'added',
        newLine: add.newLine,
        newText: add.text,
        newTokens: add.text ? [{ type: 'add', text: add.text }] : [],
      });
      addedLines += 1;
    }
  }

  return {
    rows,
    summary: {
      addedLines,
      removedLines,
      changedLines,
      unchangedLines,
      oldTotalLines,
      newTotalLines,
      addedWords,
      removedWords,
    },
  };
}

/**
 * Converts Side-by-Side rows into Unified (inline) rows preserving inline word highlights.
 */
export function buildUnifiedRows(sideRows: SideBySideDiffRow[]): UnifiedDiffRow[] {
  const unified: UnifiedDiffRow[] = [];
  for (const row of sideRows) {
    if (row.kind === 'context') {
      unified.push({
        kind: 'context',
        oldLine: row.oldLine,
        newLine: row.newLine,
        text: row.oldText ?? '',
      });
    } else if (row.kind === 'removed') {
      unified.push({
        kind: 'removed',
        oldLine: row.oldLine,
        text: row.oldText ?? '',
        tokens: row.oldTokens,
      });
    } else if (row.kind === 'added') {
      unified.push({
        kind: 'added',
        newLine: row.newLine,
        text: row.newText ?? '',
        tokens: row.newTokens,
      });
    } else {
      unified.push({
        kind: 'removed',
        oldLine: row.oldLine,
        text: row.oldText ?? '',
        tokens: row.oldTokens,
      });
      unified.push({
        kind: 'added',
        newLine: row.newLine,
        text: row.newText ?? '',
        tokens: row.newTokens,
      });
    }
  }
  return unified;
}

/**
 * Groups long spans of unchanged lines into expandable collapsed hunks while keeping
 * `contextLines` visible around every change (Wikipedia/MediaWiki style).
 */
export function groupRowsIntoHunks<
  TRow extends { kind: string; oldLine?: number; newLine?: number }
>(rows: TRow[], contextLines: number, showFullDocument: boolean): DiffHunk<TRow>[] {
  if (rows.length === 0) return [];
  if (showFullDocument) {
    return [
      {
        id: 'full-0',
        collapsed: false,
        oldStartLine: rows[0].oldLine ?? 1,
        newStartLine: rows[0].newLine ?? 1,
        rows,
      },
    ];
  }

  const isVisible = new Array<boolean>(rows.length).fill(false);
  let hasAnyChange = false;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].kind !== 'context') {
      hasAnyChange = true;
      const start = Math.max(0, i - contextLines);
      const end = Math.min(rows.length - 1, i + contextLines);
      for (let k = start; k <= end; k++) {
        isVisible[k] = true;
      }
    }
  }

  if (!hasAnyChange) {
    return [];
  }

  const hunks: DiffHunk<TRow>[] = [];
  let idx = 0;
  let hunkIndex = 0;

  while (idx < rows.length) {
    const visibleState = isVisible[idx];
    const startIdx = idx;
    while (idx < rows.length && isVisible[idx] === visibleState) {
      idx += 1;
    }
    const slice = rows.slice(startIdx, idx);

    // Don't collapse tiny 1-2 line gaps — showing them directly is cleaner than a gap button
    if (!visibleState && slice.length <= 2) {
      const prev = hunks[hunks.length - 1];
      if (prev && !prev.collapsed) {
        prev.rows.push(...slice);
        continue;
      }
      hunks.push({
        id: `hunk-${hunkIndex++}`,
        collapsed: false,
        oldStartLine: slice[0].oldLine ?? 1,
        newStartLine: slice[0].newLine ?? 1,
        rows: slice,
      });
      continue;
    }

    // Merge consecutive visible slices if an earlier tiny gap was absorbed
    const prev = hunks[hunks.length - 1];
    if (visibleState && prev && !prev.collapsed) {
      prev.rows.push(...slice);
      continue;
    }

    hunks.push({
      id: `hunk-${hunkIndex++}`,
      collapsed: !visibleState,
      oldStartLine: slice[0].oldLine ?? 1,
      newStartLine: slice[0].newLine ?? 1,
      rows: slice,
    });
  }

  return hunks;
}

/**
 * Produces a single unified stream of word/punctuation tokens (`equal` | `remove` | `add`)
 * suitable for inline visual redline rendering.
 */
export function diffUnifiedInlineWords(oldText: string, newText: string): DiffToken[] {
  if (oldText === newText) {
    return oldText ? [{ type: 'equal', text: oldText }] : [];
  }
  if (!oldText) {
    return newText ? [{ type: 'add', text: newText }] : [];
  }
  if (!newText) {
    return oldText ? [{ type: 'remove', text: oldText }] : [];
  }

  const a = tokenizeLineForWordDiff(oldText);
  const b = tokenizeLineForWordDiff(newText);

  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const aMid = a.slice(prefix, a.length - suffix);
  const bMid = b.slice(prefix, b.length - suffix);

  const prefixText = a.slice(0, prefix).join('');
  const suffixText = suffix > 0 ? a.slice(a.length - suffix).join('') : '';

  const midTokens: DiffToken[] = [];

  if (aMid.length === 0 && bMid.length === 0) {
    // Nothing changed in middle
  } else if (aMid.length === 0) {
    midTokens.push({ type: 'add', text: bMid.join('') });
  } else if (bMid.length === 0) {
    midTokens.push({ type: 'remove', text: aMid.join('') });
  } else if (aMid.length * bMid.length > 80_000) {
    midTokens.push({ type: 'remove', text: aMid.join('') });
    midTokens.push({ type: 'add', text: bMid.join('') });
  } else {
    const n = aMid.length;
    const m = bMid.length;
    const stride = m + 1;
    const dp = new Int32Array((n + 1) * (m + 1));

    for (let i = n - 1; i >= 0; i--) {
      const rowOffset = i * stride;
      const nextRowOffset = (i + 1) * stride;
      for (let j = m - 1; j >= 0; j--) {
        if (aMid[i] === bMid[j]) {
          dp[rowOffset + j] = dp[nextRowOffset + (j + 1)] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + (j + 1)];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (aMid[i] === bMid[j]) {
        midTokens.push({ type: 'equal', text: aMid[i] });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
        midTokens.push({ type: 'remove', text: aMid[i] });
        i += 1;
      } else {
        midTokens.push({ type: 'add', text: bMid[j] });
        j += 1;
      }
    }
    while (i < n) {
      midTokens.push({ type: 'remove', text: aMid[i] });
      i += 1;
    }
    while (j < m) {
      midTokens.push({ type: 'add', text: bMid[j] });
      j += 1;
    }
  }

  return mergeAdjacentTokens([
    ...(prefixText ? [{ type: 'equal' as const, text: prefixText }] : []),
    ...midTokens,
    ...(suffixText ? [{ type: 'equal' as const, text: suffixText }] : []),
  ]);
}

function stripInlineSyntaxForVisualDisplay(raw: string): string {
  return raw
    .replace(/<ref\b[^>]*name=["']?([^"'>/\s]+)["']?[^>]*\/>/gi, ' [$1]')
    .replace(/<ref\b[^>]*\/>/gi, ' [ref]')
    .replace(/<ref\b[^>]*>([\s\S]*?)<\/ref>/gi, (_m, inner: string) => {
      const compact = inner.replace(/\s+/g, ' ').trim();
      return compact ? ` [ref: ${compact}]` : ' [ref]';
    })
    .replace(/\[\[\s*(?:Category|Categoria)\s*:[^\]]+\]\]/gi, '')
    .replace(/\[\[([^\]|]+?)\|([^\]]+?)\]\]/g, '$2')
    .replace(/\[\[([^\]]+?)\]\]/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, (_m, alt: string) =>
      alt ? `[Image: ${alt}]` : '[Image]'
    )
    .replace(/\[([^\]]+?)\]\([^)]+\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Scans Markdown lines to record section heading boundaries outside code/directive blocks.
 */
export function extractLineSectionHeadings(text: string): SectionHeadingEntry[] {
  const lines = splitLines(text);
  const headings: SectionHeadingEntry[] = [];
  let inCodeFence = false;
  let inDirective = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    if (!inDirective && /^:::(?:infobox|predefinicao|reflist)\b/i.test(trimmed)) {
      inDirective = true;
      continue;
    }
    if (inDirective) {
      if (trimmed === ':::') {
        inDirective = false;
      }
      continue;
    }

    const match = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
    if (match) {
      const title = stripInlineSyntaxForVisualDisplay(match[2]);
      if (title) {
        headings.push({
          line: i + 1,
          level: match[1].length,
          title,
        });
      }
    }
  }

  return headings;
}

export function findSectionForLine(
  headings: SectionHeadingEntry[],
  lineNumber: number
): string | null {
  let active: string | null = null;
  for (const h of headings) {
    if (h.line <= lineNumber) {
      active = h.title;
    } else {
      break;
    }
  }
  return active;
}

function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let current = '';
  let escaped = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (escaped) {
      current += ch;
      escaped = false;
    } else if (ch === '\\') {
      escaped = true;
    } else if (ch === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = splitMarkdownTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseDirectiveFields(
  kind: 'infobox' | 'predefinicao' | 'reflist',
  subtype: string,
  bodyLines: string[]
): { title: string; fields: DirectiveFieldEntry[] } {
  let title = '';
  const fields: DirectiveFieldEntry[] = [];
  for (const rawLine of bodyLines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim();
    const value = line.slice(colonIdx + 1).trim();
    const lowerKey = key.toLowerCase();
    if (lowerKey === 'title' && value) {
      title = value;
    }
    if (key && value) {
      fields.push({ key, value });
    }
  }
  if (!title) {
    if (kind === 'reflist') {
      title = subtype ? `References (${subtype})` : 'References';
    } else if (kind === 'predefinicao') {
      title = subtype ? `Template: ${subtype}` : 'Template block';
    } else {
      title = subtype ? `Infobox (${subtype})` : 'Infobox';
    }
  }
  return { title, fields };
}

/**
 * Parses a Markdown document (with optional expanded :::infobox / :::predefinicao / :::reflist blocks)
 * into semantic blocks for visual diff comparison.
 */
export function parseVisualDocBlocks(markdown: string): VisualDocBlock[] {
  const lines = splitLines(markdown);
  const blocks: VisualDocBlock[] = [];
  let i = 0;
  let activeSection: string | undefined;
  let blockSeq = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 1. Fenced code block (``` or ~~~)
    const fenceMatch = /^(```+|~~~+)(.*)$/.exec(trimmed);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const fenceChar = fence[0];
      const language = fenceMatch[2].trim();
      const startLine = i + 1;
      const codeLines: string[] = [];
      const rawLines: string[] = [line];
      i += 1;
      while (i < lines.length) {
        rawLines.push(lines[i]);
        if (lines[i].trim().startsWith(fenceChar.repeat(3))) {
          i += 1;
          break;
        }
        codeLines.push(lines[i]);
        i += 1;
      }
      const code = codeLines.join('\n');
      blocks.push({
        id: `blk-${blockSeq++}`,
        kind: 'code',
        raw: rawLines.join('\n'),
        displayText: code,
        lineStart: startLine,
        sectionTitle: activeSection,
        language,
        code,
      });
      continue;
    }

    // 2. Directive blocks (:::infobox, :::predefinicao, :::reflist)
    const dirMatch = /^:::(infobox|predefinicao|reflist)(?:[ \t]+([a-zA-Z0-9_-]+))?[ \t]*$/i.exec(
      trimmed
    );
    if (dirMatch) {
      const directiveKind = dirMatch[1].toLowerCase() as 'infobox' | 'predefinicao' | 'reflist';
      const directiveSubtype = dirMatch[2]?.trim() ?? '';
      const startLine = i + 1;
      const bodyLines: string[] = [];
      const rawLines: string[] = [line];
      i += 1;
      while (i < lines.length) {
        rawLines.push(lines[i]);
        if (lines[i].trim() === ':::') {
          i += 1;
          break;
        }
        bodyLines.push(lines[i]);
        i += 1;
      }
      const parsed = parseDirectiveFields(directiveKind, directiveSubtype, bodyLines);
      blocks.push({
        id: `blk-${blockSeq++}`,
        kind: 'directive',
        raw: rawLines.join('\n'),
        displayText: `${parsed.title} ${parsed.fields.map((f) => `${f.key}: ${f.value}`).join(' ')}`.trim(),
        lineStart: startLine,
        sectionTitle: activeSection,
        directiveKind,
        directiveSubtype,
        directiveTitle: parsed.title,
        directiveFields: parsed.fields,
      });
      continue;
    }

    // 3. Heading (# ... ######)
    const headingMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      const displayText = stripInlineSyntaxForVisualDisplay(headingMatch[2]);
      activeSection = displayText || activeSection;
      blocks.push({
        id: `blk-${blockSeq++}`,
        kind: 'heading',
        raw: line,
        displayText,
        lineStart: i + 1,
        sectionTitle: activeSection,
        level,
      });
      i += 1;
      continue;
    }

    // 4. Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({
        id: `blk-${blockSeq++}`,
        kind: 'hr',
        raw: trimmed,
        displayText: '---',
        lineStart: i + 1,
        sectionTitle: activeSection,
      });
      i += 1;
      continue;
    }

    // 5. GFM Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1])
    ) {
      const startLine = i + 1;
      const headers = splitMarkdownTableRow(line);
      const rawLines = [line, lines[i + 1]];
      const tableRows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rawLines.push(lines[i]);
        tableRows.push(splitMarkdownTableRow(lines[i]));
        i += 1;
      }
      blocks.push({
        id: `blk-${blockSeq++}`,
        kind: 'table',
        raw: rawLines.join('\n'),
        displayText: [headers.join(' '), ...tableRows.map((r) => r.join(' '))].join(' '),
        lineStart: startLine,
        sectionTitle: activeSection,
        headers,
        tableRows,
      });
      continue;
    }

    // 6. Blockquote
    if (trimmed.startsWith('>')) {
      const startLine = i + 1;
      const quoteLines: string[] = [];
      const rawLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        rawLines.push(lines[i]);
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const rawJoined = rawLines.join('\n');
      blocks.push({
        id: `blk-${blockSeq++}`,
        kind: 'blockquote',
        raw: rawJoined,
        displayText: stripInlineSyntaxForVisualDisplay(quoteLines.join(' ')),
        lineStart: startLine,
        sectionTitle: activeSection,
      });
      continue;
    }

    // 7. List item (unordered, ordered, or task item)
    const listMatch = /^([ \t]*)([-*+]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/.exec(line);
    if (listMatch) {
      const indent = listMatch[1].replace(/\t/g, '  ').length;
      const marker = listMatch[2];
      const ordered = /^\d+[.)]$/.test(marker);
      const checked =
        listMatch[3] === undefined ? null : listMatch[3].toLowerCase() === 'x';
      const startLine = i + 1;
      const itemTextLines = [listMatch[4]];
      const rawLines = [line];
      i += 1;
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        /^[ \t]{2,}[^\s-*+\d>]/.test(lines[i]) &&
        !/^[ \t]*([-*+]|\d+[.)])\s+/.test(lines[i])
      ) {
        rawLines.push(lines[i]);
        itemTextLines.push(lines[i].trim());
        i += 1;
      }
      blocks.push({
        id: `blk-${blockSeq++}`,
        kind: 'list-item',
        raw: rawLines.join('\n'),
        displayText: stripInlineSyntaxForVisualDisplay(itemTextLines.join(' ')),
        lineStart: startLine,
        sectionTitle: activeSection,
        ordered,
        marker,
        depth: Math.min(4, Math.floor(indent / 2)),
        checked,
      });
      continue;
    }

    // 8. Paragraph (accumulate until blank line or another block opener)
    const startLine = i + 1;
    const paraLines: string[] = [line];
    i += 1;
    while (i < lines.length) {
      const next = lines[i];
      const nextTrimmed = next.trim();
      if (!nextTrimmed) break;
      if (
        /^(```+|~~~+)/.test(nextTrimmed) ||
        /^:::(?:infobox|predefinicao|reflist)\b/i.test(nextTrimmed) ||
        /^#{1,6}\s+/.test(nextTrimmed) ||
        /^(?:-{3,}|\*{3,}|_{3,})$/.test(nextTrimmed) ||
        nextTrimmed.startsWith('>') ||
        /^[ \t]*([-*+]|\d+[.)])\s+/.test(next) ||
        (nextTrimmed.includes('|') &&
          i + 1 < lines.length &&
          isMarkdownTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    const rawPara = paraLines.join('\n');
    blocks.push({
      id: `blk-${blockSeq++}`,
      kind: 'paragraph',
      raw: rawPara,
      displayText: stripInlineSyntaxForVisualDisplay(paraLines.join(' ')),
      lineStart: startLine,
      sectionTitle: activeSection,
    });
  }

  return blocks;
}

function areVisualBlocksCompatible(a: VisualDocBlock, b: VisualDocBlock): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'directive' && b.kind === 'directive') {
    return a.directiveKind === b.directiveKind;
  }
  return a.kind !== 'hr';
}

function computeWordOverlapSimilarity(aText: string, bText: string): number {
  const wordsA = (aText.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []);
  const wordsB = (bText.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []);
  if (wordsA.length === 0 && wordsB.length === 0) return 1;
  if (wordsA.length === 0 || wordsB.length === 0) return 0;

  const setA = new Set(wordsA);
  const setB = new Set(wordsB);
  let shared = 0;
  for (const w of setA) {
    if (setB.has(w)) shared += 1;
  }
  return shared / Math.max(setA.size, setB.size);
}

function buildTableRowDiff(
  kind: 'context' | 'modified' | 'added' | 'removed',
  oldCells: string[],
  newCells: string[]
): VisualTableRowDiff {
  const colCount = Math.max(oldCells.length, newCells.length);
  const cells: VisualTableCellDiff[] = [];
  for (let c = 0; c < colCount; c++) {
    const oldVal = stripInlineSyntaxForVisualDisplay(oldCells[c] ?? '');
    const newVal = stripInlineSyntaxForVisualDisplay(newCells[c] ?? '');
    if (kind === 'added') {
      cells.push({
        kind: 'added',
        oldText: '',
        newText: newVal,
        tokens: newVal ? [{ type: 'add', text: newVal }] : [],
      });
    } else if (kind === 'removed') {
      cells.push({
        kind: 'removed',
        oldText: oldVal,
        newText: '',
        tokens: oldVal ? [{ type: 'remove', text: oldVal }] : [],
      });
    } else if (oldVal === newVal) {
      cells.push({
        kind: 'equal',
        oldText: oldVal,
        newText: newVal,
        tokens: oldVal ? [{ type: 'equal', text: oldVal }] : [],
      });
    } else {
      cells.push({
        kind: 'modified',
        oldText: oldVal,
        newText: newVal,
        tokens: diffUnifiedInlineWords(oldVal, newVal),
      });
    }
  }
  return { kind, cells };
}

function computeTableDiff(
  oldBlock: VisualDocBlock,
  newBlock: VisualDocBlock
): {
  headerDiff: VisualTableRowDiff;
  rowDiffs: VisualTableRowDiff[];
  addedWords: number;
  removedWords: number;
} {
  const oldHeaders = oldBlock.headers ?? [];
  const newHeaders = newBlock.headers ?? [];
  const headerChanged = oldHeaders.join('\u0001') !== newHeaders.join('\u0001');
  const headerDiff = buildTableRowDiff(
    headerChanged ? 'modified' : 'context',
    oldHeaders,
    newHeaders
  );

  const oldRows = oldBlock.tableRows ?? [];
  const newRows = newBlock.tableRows ?? [];
  const rowKeysA = oldRows.map((r) => r.join('\u0001'));
  const rowKeysB = newRows.map((r) => r.join('\u0001'));
  const lineOps = computeLineDiff(rowKeysA.join('\n'), rowKeysB.join('\n'));
  const { rows: paired } = buildSideBySideRowsAndSummary(lineOps);

  const rowDiffs: VisualTableRowDiff[] = paired.map((p) => {
    const oIdx = p.oldLine ? p.oldLine - 1 : -1;
    const nIdx = p.newLine ? p.newLine - 1 : -1;
    const oCells = oIdx >= 0 ? oldRows[oIdx] ?? [] : [];
    const nCells = nIdx >= 0 ? newRows[nIdx] ?? [] : [];
    return buildTableRowDiff(p.kind, oCells, nCells);
  });

  let addedWords = 0;
  let removedWords = 0;
  for (const row of [headerDiff, ...rowDiffs]) {
    for (const cell of row.cells) {
      addedWords += countWordsInTokens(cell.tokens, 'add');
      removedWords += countWordsInTokens(cell.tokens, 'remove');
    }
  }

  return { headerDiff, rowDiffs, addedWords, removedWords };
}

function computeDirectiveFieldDiffs(
  oldBlock: VisualDocBlock,
  newBlock: VisualDocBlock
): {
  fieldDiffs: VisualDirectiveFieldDiff[];
  addedWords: number;
  removedWords: number;
} {
  const oldFields = oldBlock.directiveFields ?? [];
  const newFields = newBlock.directiveFields ?? [];
  const fieldDiffs: VisualDirectiveFieldDiff[] = [];
  const matchedNewIndices = new Set<number>();

  let addedWords = 0;
  let removedWords = 0;

  for (const oldField of oldFields) {
    const matchIdx = newFields.findIndex(
      (nf, idx) =>
        !matchedNewIndices.has(idx) &&
        nf.key.toLowerCase() === oldField.key.toLowerCase()
    );
    if (matchIdx === -1) {
      const cleanOld = stripInlineSyntaxForVisualDisplay(oldField.value);
      removedWords += countWordsInString(cleanOld);
      fieldDiffs.push({
        key: oldField.key,
        kind: 'removed',
        oldValue: cleanOld,
        tokens: cleanOld ? [{ type: 'remove', text: cleanOld }] : [],
      });
    } else {
      matchedNewIndices.add(matchIdx);
      const newField = newFields[matchIdx];
      const cleanOld = stripInlineSyntaxForVisualDisplay(oldField.value);
      const cleanNew = stripInlineSyntaxForVisualDisplay(newField.value);
      if (cleanOld === cleanNew) {
        fieldDiffs.push({
          key: newField.key,
          kind: 'equal',
          oldValue: cleanOld,
          newValue: cleanNew,
          tokens: cleanNew ? [{ type: 'equal', text: cleanNew }] : [],
        });
      } else {
        const tokens = diffUnifiedInlineWords(cleanOld, cleanNew);
        addedWords += countWordsInTokens(tokens, 'add');
        removedWords += countWordsInTokens(tokens, 'remove');
        fieldDiffs.push({
          key: newField.key,
          kind: 'modified',
          oldValue: cleanOld,
          newValue: cleanNew,
          tokens,
        });
      }
    }
  }

  for (let idx = 0; idx < newFields.length; idx++) {
    if (matchedNewIndices.has(idx)) continue;
    const nf = newFields[idx];
    const cleanNew = stripInlineSyntaxForVisualDisplay(nf.value);
    addedWords += countWordsInString(cleanNew);
    fieldDiffs.push({
      key: nf.key,
      kind: 'added',
      newValue: cleanNew,
      tokens: cleanNew ? [{ type: 'add', text: cleanNew }] : [],
    });
  }

  return { fieldDiffs, addedWords, removedWords };
}

function createModifiedVisualBlock(
  seq: number,
  oldBlock: VisualDocBlock,
  newBlock: VisualDocBlock
): { diffBlock: VisualDiffBlock; addedWords: number; removedWords: number } {
  if (oldBlock.kind === 'code' && newBlock.kind === 'code') {
    const lineOps = computeLineDiff(oldBlock.code ?? '', newBlock.code ?? '');
    const { rows, summary } = buildSideBySideRowsAndSummary(lineOps);
    const codeRows = buildUnifiedRows(rows);
    return {
      diffBlock: {
        id: `vblk-${seq}`,
        kind: 'modified',
        oldBlock,
        newBlock,
        codeRows,
        oldLine: oldBlock.lineStart,
        newLine: newBlock.lineStart,
      },
      addedWords: summary.addedWords,
      removedWords: summary.removedWords,
    };
  }

  if (oldBlock.kind === 'table' && newBlock.kind === 'table') {
    const tableDiff = computeTableDiff(oldBlock, newBlock);
    return {
      diffBlock: {
        id: `vblk-${seq}`,
        kind: 'modified',
        oldBlock,
        newBlock,
        tableHeaderDiff: tableDiff.headerDiff,
        tableRowDiffs: tableDiff.rowDiffs,
        oldLine: oldBlock.lineStart,
        newLine: newBlock.lineStart,
      },
      addedWords: tableDiff.addedWords,
      removedWords: tableDiff.removedWords,
    };
  }

  if (oldBlock.kind === 'directive' && newBlock.kind === 'directive') {
    const dirDiff = computeDirectiveFieldDiffs(oldBlock, newBlock);
    return {
      diffBlock: {
        id: `vblk-${seq}`,
        kind: 'modified',
        oldBlock,
        newBlock,
        directiveFieldDiffs: dirDiff.fieldDiffs,
        oldLine: oldBlock.lineStart,
        newLine: newBlock.lineStart,
      },
      addedWords: dirDiff.addedWords,
      removedWords: dirDiff.removedWords,
    };
  }

  const formattingOnlyChanged =
    oldBlock.displayText === newBlock.displayText && oldBlock.raw !== newBlock.raw;
  const unifiedTokens = diffUnifiedInlineWords(oldBlock.displayText, newBlock.displayText);
  const sourceUnifiedTokens = formattingOnlyChanged
    ? diffUnifiedInlineWords(oldBlock.raw, newBlock.raw)
    : undefined;

  return {
    diffBlock: {
      id: `vblk-${seq}`,
      kind: 'modified',
      oldBlock,
      newBlock,
      unifiedTokens,
      formattingOnlyChanged,
      sourceUnifiedTokens,
      oldLine: oldBlock.lineStart,
      newLine: newBlock.lineStart,
    },
    addedWords: countWordsInTokens(unifiedTokens, 'add'),
    removedWords: countWordsInTokens(unifiedTokens, 'remove'),
  };
}

/**
 * Computes a semantic block-level and inline word-level visual diff between two Markdown documents.
 */
export function computeVisualBlockDiff(
  oldText: string,
  newText: string
): { blocks: VisualDiffBlock[]; summary: VisualDiffSummary } {
  const oldBlocks = parseVisualDocBlocks(oldText);
  const newBlocks = parseVisualDocBlocks(newText);

  const sigA = oldBlocks.map((b) => `${b.kind}:${b.raw.trim()}`);
  const sigB = newBlocks.map((b) => `${b.kind}:${b.raw.trim()}`);

  let prefix = 0;
  while (prefix < sigA.length && prefix < sigB.length && sigA[prefix] === sigB[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < sigA.length - prefix &&
    suffix < sigB.length - prefix &&
    sigA[sigA.length - 1 - suffix] === sigB[sigB.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  type RawBlockOp =
    | { type: 'equal'; oldBlock: VisualDocBlock; newBlock: VisualDocBlock }
    | { type: 'remove'; oldBlock: VisualDocBlock }
    | { type: 'add'; newBlock: VisualDocBlock };

  const ops: RawBlockOp[] = [];
  for (let p = 0; p < prefix; p++) {
    ops.push({ type: 'equal', oldBlock: oldBlocks[p], newBlock: newBlocks[p] });
  }

  const aMid = oldBlocks.slice(prefix, oldBlocks.length - suffix);
  const bMid = newBlocks.slice(prefix, newBlocks.length - suffix);
  const n = aMid.length;
  const m = bMid.length;

  if (n === 0 && m > 0) {
    for (const nb of bMid) ops.push({ type: 'add', newBlock: nb });
  } else if (m === 0 && n > 0) {
    for (const ob of aMid) ops.push({ type: 'remove', oldBlock: ob });
  } else if (n > 0 && m > 0) {
    if (n * m <= 250_000) {
      const stride = m + 1;
      const dp = new Int32Array((n + 1) * (m + 1));
      for (let i = n - 1; i >= 0; i--) {
        const rowOffset = i * stride;
        const nextRowOffset = (i + 1) * stride;
        for (let j = m - 1; j >= 0; j--) {
          if (sigA[prefix + i] === sigB[prefix + j]) {
            dp[rowOffset + j] = dp[nextRowOffset + (j + 1)] + 1;
          } else {
            const down = dp[nextRowOffset + j];
            const right = dp[rowOffset + (j + 1)];
            dp[rowOffset + j] = down >= right ? down : right;
          }
        }
      }
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (sigA[prefix + i] === sigB[prefix + j]) {
          ops.push({ type: 'equal', oldBlock: aMid[i], newBlock: bMid[j] });
          i += 1;
          j += 1;
        } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
          ops.push({ type: 'remove', oldBlock: aMid[i] });
          i += 1;
        } else {
          ops.push({ type: 'add', newBlock: bMid[j] });
          j += 1;
        }
      }
      while (i < n) {
        ops.push({ type: 'remove', oldBlock: aMid[i] });
        i += 1;
      }
      while (j < m) {
        ops.push({ type: 'add', newBlock: bMid[j] });
        j += 1;
      }
    } else {
      for (const ob of aMid) ops.push({ type: 'remove', oldBlock: ob });
      for (const nb of bMid) ops.push({ type: 'add', newBlock: nb });
    }
  }

  for (let s = 0; s < suffix; s++) {
    ops.push({
      type: 'equal',
      oldBlock: oldBlocks[oldBlocks.length - suffix + s],
      newBlock: newBlocks[newBlocks.length - suffix + s],
    });
  }

  const diffBlocks: VisualDiffBlock[] = [];
  let seq = 0;
  let addedBlocks = 0;
  let removedBlocks = 0;
  let modifiedBlocks = 0;
  let unchangedBlocks = 0;
  let addedWords = 0;
  let removedWords = 0;

  let cursor = 0;
  while (cursor < ops.length) {
    const current = ops[cursor];
    if (current.type === 'equal') {
      diffBlocks.push({
        id: `vblk-${seq++}`,
        kind: 'context',
        oldBlock: current.oldBlock,
        newBlock: current.newBlock,
        oldLine: current.oldBlock.lineStart,
        newLine: current.newBlock.lineStart,
      });
      unchangedBlocks += 1;
      cursor += 1;
      continue;
    }

    const removedBatch: VisualDocBlock[] = [];
    const addedBatch: VisualDocBlock[] = [];
    while (cursor < ops.length && ops[cursor].type !== 'equal') {
      const gapOp = ops[cursor];
      if (gapOp.type === 'remove') removedBatch.push(gapOp.oldBlock);
      else if (gapOp.type === 'add') addedBatch.push(gapOp.newBlock);
      cursor += 1;
    }

    // Order-preserving smart pairing of compatible removed/added blocks
    const pairTarget = new Array<number>(removedBatch.length).fill(-1);
    let minNewIdx = 0;

    for (let rIdx = 0; rIdx < removedBatch.length; rIdx++) {
      const rBlk = removedBatch[rIdx];
      let bestMatchIdx = -1;
      let bestScore = 0;

      for (let aIdx = minNewIdx; aIdx < addedBatch.length; aIdx++) {
        const aBlk = addedBatch[aIdx];
        if (!areVisualBlocksCompatible(rBlk, aBlk)) continue;

        const isSingleSameKindGap =
          removedBatch.length === 1 && addedBatch.length === 1;
        const sim = computeWordOverlapSimilarity(rBlk.displayText, aBlk.displayText);
        const minThreshold =
          rBlk.kind === 'table' || rBlk.kind === 'directive' || rBlk.kind === 'heading'
            ? 0.12
            : 0.2;

        if (isSingleSameKindGap || sim >= minThreshold) {
          if (sim > bestScore || isSingleSameKindGap) {
            bestScore = Math.max(sim, 0.25);
            bestMatchIdx = aIdx;
            if (sim >= 0.7) break;
          }
        }
      }

      if (bestMatchIdx !== -1) {
        pairTarget[rIdx] = bestMatchIdx;
        minNewIdx = bestMatchIdx + 1;
      }
    }

    let nextAddIdx = 0;
    for (let rIdx = 0; rIdx < removedBatch.length; rIdx++) {
      const rBlk = removedBatch[rIdx];
      const matchedAddIdx = pairTarget[rIdx];

      if (matchedAddIdx === -1) {
        removedWords += countWordsInString(rBlk.displayText);
        diffBlocks.push({
          id: `vblk-${seq++}`,
          kind: 'removed',
          oldBlock: rBlk,
          oldLine: rBlk.lineStart,
        });
        removedBlocks += 1;
        continue;
      }

      while (nextAddIdx < matchedAddIdx) {
        const aBlk = addedBatch[nextAddIdx];
        addedWords += countWordsInString(aBlk.displayText);
        diffBlocks.push({
          id: `vblk-${seq++}`,
          kind: 'added',
          newBlock: aBlk,
          newLine: aBlk.lineStart,
        });
        addedBlocks += 1;
        nextAddIdx += 1;
      }

      const modified = createModifiedVisualBlock(seq++, rBlk, addedBatch[matchedAddIdx]);
      diffBlocks.push(modified.diffBlock);
      modifiedBlocks += 1;
      addedWords += modified.addedWords;
      removedWords += modified.removedWords;
      nextAddIdx = matchedAddIdx + 1;
    }

    while (nextAddIdx < addedBatch.length) {
      const aBlk = addedBatch[nextAddIdx];
      addedWords += countWordsInString(aBlk.displayText);
      diffBlocks.push({
        id: `vblk-${seq++}`,
        kind: 'added',
        newBlock: aBlk,
        newLine: aBlk.lineStart,
      });
      addedBlocks += 1;
      nextAddIdx += 1;
    }
  }

  return {
    blocks: diffBlocks,
    summary: {
      addedBlocks,
      removedBlocks,
      modifiedBlocks,
      unchangedBlocks,
      addedWords,
      removedWords,
    },
  };
}
