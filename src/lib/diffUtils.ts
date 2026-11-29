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
