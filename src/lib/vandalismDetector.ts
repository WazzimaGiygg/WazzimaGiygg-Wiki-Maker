import { VALIDATION_LIMITS } from '../types/wiki';

export type VandalismSeverity = 'warning' | 'critical';

export type VandalismSignalCode =
  | 'blanking'
  | 'massive-deletion'
  | 'repetitive-spam'
  | 'external-link-flood'
  | 'vandalism-phrase'
  | 'structure-strip'
  | 'keyboard-mash';

export interface VandalismSignal {
  code: VandalismSignalCode;
  label: string;
  detail: string;
  weight: number;
}

export interface VandalismAnalysisInput {
  mode: 'create' | 'edit';
  previousTitle?: string;
  nextTitle: string;
  previousContent?: string;
  nextContent: string;
  deletionThresholdPercent?: number;
  isCategoryPage?: boolean;
}

export interface VandalismAnalysisResult {
  isSuspicious: boolean;
  severity: VandalismSeverity;
  score: number;
  deletionPercent: number;
  previousLength: number;
  nextLength: number;
  signals: VandalismSignal[];
}

export const DEFAULT_VANDALISM_DELETION_THRESHOLD = 60;
export const MIN_VANDALISM_DELETION_THRESHOLD = 30;
export const MAX_VANDALISM_DELETION_THRESHOLD = 95;

const POSSIBLE_VANDALISM_TEMPLATE_REGEX =
  /\{\{\s*(?:poss[ií]vel[\s_-]+vandalismo|possible[\s_-]+vandalism|alerta[\s_-]+vandalismo|vandalismo[\s_-]+pendente)\b/i;

const VANDALISM_PHRASE_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\b(?:hacked|pwned|defaced)\s+by\b/i, label: 'defacement signature' },
  { regex: /\bvandalizad[oa]\b|\bvandalismo\s+aqui\b/i, label: 'explicit vandalism claim' },
  {
    regex: /\b(?:este|esse)\s+(?:artigo|site|wiki|texto)\s+(?:foi\s+)?(?:apagad[oa]|deletad[oa]|lixo)\b/i,
    label: 'disruptive page replacement text',
  },
  {
    regex: /\b(?:apaguei\s+tudo|apagar\s+tudo\s+aqui|eu\s+estive\s+aqui|fulano\s+esteve\s+aqui)\b/i,
    label: 'graffiti / blanking claim',
  },
  { regex: /\b(?:was\s+here\s+lol|i\s+deleted\s+everything|you\s+got\s+hacked)\b/i, label: 'graffiti / blanking claim' },
  { regex: /\b(?:bla\s*){4,}|\bblablabla+\b/i, label: 'placeholder nonsense repetition' },
  { regex: /\b(?:teste\s+){4,}|\b(?:test\s+){4,}/i, label: 'repeated test edit spam' },
  { regex: /\blixo\s+total\b|\b(?:odeio\s+tudo\s+isso|vai\s+se\s+ferrar|foda-?se)\b/i, label: 'abusive text' },
  { regex: /\b(?:poop\s+){3,}|\bfuck\s+you\b|\bstupid\s+wiki\b/i, label: 'abusive text' },
];

const KEYBOARD_MASH_SUBSTRINGS = [
  'asdfgh',
  'sdfghj',
  'dfghjk',
  'fghjkl',
  'qwertyu',
  'wertyui',
  'ertyuio',
  'rtyuiop',
  'zxcvbn',
  'xcvbnm',
  'hjklç',
  'lkjhgf',
];

function clampThreshold(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_VANDALISM_DELETION_THRESHOLD;
  }
  return Math.max(
    MIN_VANDALISM_DELETION_THRESHOLD,
    Math.min(MAX_VANDALISM_DELETION_THRESHOLD, Math.round(value))
  );
}

/**
 * Returns only text lines that were newly added (not present in the previous version)
 * so existing legitimate references or quotations never cause false positives.
 */
function extractAddedText(previousContent: string, nextContent: string): string {
  if (!previousContent.trim()) {
    return nextContent;
  }
  const prevLines = new Set(
    previousContent
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  );
  const addedLines = nextContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !prevLines.has(line));
  return addedLines.join('\n');
}

function countMarkdownHeadings(content: string): number {
  const matches = content.match(/^#{2,6}\s+\S/gm);
  return matches ? matches.length : 0;
}

function countInfoboxBlocks(content: string): number {
  const matches = content.match(/^:::\s*infobox\b/gim);
  return matches ? matches.length : 0;
}

function countCategoryTags(content: string): number {
  const matches = content.match(/\[\[\s*(?:Category|Categoria)\s*:[^\]]+\]\]/gi);
  return matches ? matches.length : 0;
}

function extractHttpUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s)>"'\]]+/gi);
  return matches ?? [];
}

function hasRepetitiveCharacters(addedText: string): string | null {
  // Ignore common Markdown horizontal/divider syntax and URLs
  const stripped = addedText
    .replace(/https?:\/\/[^\s)>"'\]]+/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ');
  const regex = /([a-zA-Z0-9À-ÿ!@#$%^&*?])\1{11,}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(stripped)) !== null) {
    const ch = match[1];
    if (ch === '-' || ch === '=' || ch === '*' || ch === '_' || ch === '.' || ch === ':') {
      continue;
    }
    return match[0].slice(0, 24);
  }
  return null;
}

function hasRepetitiveWords(addedText: string): string | null {
  const stripped = addedText
    .replace(/https?:\/\/[^\s)>"'\]]+/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ');
  const match = stripped.match(/\b([a-zA-ZÀ-ÿ0-9]{2,20})(?:\s+\1){5,}\b/i);
  return match ? match[1] : null;
}

function hasKeyboardMash(addedText: string): string | null {
  const lower = addedText
    .replace(/https?:\/\/[^\s)>"'\]]+/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .toLowerCase();

  for (const seq of KEYBOARD_MASH_SUBSTRINGS) {
    if (lower.includes(seq)) {
      return seq;
    }
  }

  // Check for very long nonsense words with tiny unique character diversity
  const tokens = lower.match(/[a-z]{22,}/g) ?? [];
  for (const tok of tokens) {
    const uniqueChars = new Set(tok.split('')).size;
    if (uniqueChars <= 5) {
      return tok.slice(0, 24);
    }
  }
  return null;
}

/**
 * Pure heuristic detector for possible vandalism during editing or article creation.
 */
export function analyzeEditForVandalism(input: VandalismAnalysisInput): VandalismAnalysisResult {
  const prevContent = input.previousContent ?? '';
  const nextContent = input.nextContent ?? '';
  const prevTrimmed = prevContent.trim();
  const nextTrimmed = nextContent.trim();
  const prevLen = prevTrimmed.length;
  const nextLen = nextTrimmed.length;
  const threshold = clampThreshold(input.deletionThresholdPercent);

  const signals: VandalismSignal[] = [];
  let score = 0;

  const deletionPercent =
    prevLen > 0 && nextLen < prevLen ? Math.round(((prevLen - nextLen) / prevLen) * 100) : 0;

  // 1. Page blanking
  if (
    input.mode === 'edit' &&
    prevLen >= 80 &&
    (nextLen <= 20 || (nextLen < 40 && deletionPercent >= 90))
  ) {
    signals.push({
      code: 'blanking',
      label: 'Esvaziamento de página',
      detail: `Praticamente todo o conteúdo foi removido (${prevLen} → ${nextLen} caracteres, -${deletionPercent}%).`,
      weight: 90,
    });
    score += 90;
  } else if (input.mode === 'edit' && prevLen >= 200 && deletionPercent >= threshold) {
    // 2. Massive content deletion
    const severe = deletionPercent >= Math.max(85, threshold + 15);
    const weight = severe ? 80 : 60;
    signals.push({
      code: 'massive-deletion',
      label: 'Remoção massiva de conteúdo',
      detail: `Remoção de ${deletionPercent}% do texto (${prevLen} → ${nextLen} caracteres; limite configurado: ${threshold}%).`,
      weight,
    });
    score += weight;
  }

  // 3. Structural stripping (headings / infobox / category tags)
  if (input.mode === 'edit' && prevLen >= 120) {
    const removedHeadings = Math.max(0, countMarkdownHeadings(prevContent) - countMarkdownHeadings(nextContent));
    const removedInfoboxes = Math.max(0, countInfoboxBlocks(prevContent) - countInfoboxBlocks(nextContent));
    const removedCategories = input.isCategoryPage
      ? 0
      : Math.max(0, countCategoryTags(prevContent) - countCategoryTags(nextContent));

    const parts: string[] = [];
    if (removedHeadings >= 3) {
      parts.push(`${removedHeadings} seções/títulos`);
    }
    if (removedInfoboxes >= 1) {
      parts.push(`${removedInfoboxes} infobox`);
    }
    if (removedCategories >= 2) {
      parts.push(`${removedCategories} categorias`);
    }
    if (parts.length > 0) {
      signals.push({
        code: 'structure-strip',
        label: 'Remoção de estrutura do artigo',
        detail: `Foram removidos elementos estruturais importantes: ${parts.join(', ')}.`,
        weight: 45,
      });
      score += 45;
    }
  }

  const addedText =
    input.mode === 'create'
      ? `${input.nextTitle}\n${nextContent}`
      : `${input.nextTitle !== input.previousTitle ? input.nextTitle : ''}\n${extractAddedText(prevContent, nextContent)}`;

  if (addedText.trim().length > 0) {
    // 4. Repetitive character or word spam
    const repChars = hasRepetitiveCharacters(addedText);
    const repWords = hasRepetitiveWords(addedText);
    if (repChars || repWords) {
      const sample = repChars || `"${repWords}"`;
      signals.push({
        code: 'repetitive-spam',
        label: 'Repetição excessiva / spam',
        detail: `Trecho repetitivo detectado no texto adicionado (${sample}).`,
        weight: 60,
      });
      score += 60;
    }

    // 5. Keyboard mash / gibberish
    const mash = hasKeyboardMash(addedText);
    if (mash) {
      signals.push({
        code: 'keyboard-mash',
        label: 'Sequência sem sentido / teclado aleatório',
        detail: `Sequência incomum detectada no texto adicionado (${mash}).`,
        weight: 45,
      });
      score += 45;
    }

    // 6. Common vandalism phrases
    const matchedLabels = new Set<string>();
    for (const pat of VANDALISM_PHRASE_PATTERNS) {
      if (pat.regex.test(addedText)) {
        matchedLabels.add(pat.label);
      }
    }
    if (matchedLabels.size > 0) {
      signals.push({
        code: 'vandalism-phrase',
        label: 'Padrão textual de vandalismo',
        detail: `Foram identificados termos típicos de vandalismo/graffiti: ${Array.from(matchedLabels)
          .slice(0, 3)
          .join(', ')}.`,
        weight: 75,
      });
      score += 75;
    }

    // 7. External link flood
    const prevUrls = new Set(extractHttpUrls(prevContent).map((u) => u.toLowerCase()));
    const addedUrls = extractHttpUrls(addedText).filter((u) => !prevUrls.has(u.toLowerCase()));
    if (addedUrls.length >= 5) {
      const addedUrlChars = addedUrls.reduce((acc, u) => acc + u.length, 0);
      const urlRatio = addedText.length > 0 ? addedUrlChars / addedText.length : 0;
      const domainCounts = new Map<string, number>();
      let maxDomainCount = 0;
      for (const rawUrl of addedUrls) {
        try {
          const host = new URL(rawUrl).hostname.toLowerCase();
          const nextCount = (domainCounts.get(host) ?? 0) + 1;
          domainCounts.set(host, nextCount);
          if (nextCount > maxDomainCount) maxDomainCount = nextCount;
        } catch {
          // ignore malformed url
        }
      }
      if (urlRatio >= 0.45 || (addedText.length < 1200 && maxDomainCount >= 3)) {
        signals.push({
          code: 'external-link-flood',
          label: 'Excesso de links externos',
          detail: `${addedUrls.length} novos links externos concentrados em pouco texto${
            maxDomainCount >= 3 ? ` (${maxDomainCount} do mesmo domínio)` : ''
          }.`,
          weight: 55,
        });
        score += 55;
      }
    }
  }

  const isSuspicious = score >= 45;
  const hasBlanking = signals.some((s) => s.code === 'blanking');
  const severity: VandalismSeverity = hasBlanking || score >= 80 ? 'critical' : 'warning';

  return {
    isSuspicious,
    severity,
    score,
    deletionPercent,
    previousLength: prevLen,
    nextLength: nextLen,
    signals,
  };
}

export function hasPossibleVandalismPreset(content: string): boolean {
  return POSSIBLE_VANDALISM_TEMPLATE_REGEX.test(content);
}

function sanitizeTemplateParam(value: string, maxLen = 180): string {
  return value
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '·')
    .replace(/\{\{/g, '(')
    .replace(/\}\}/g, ')')
    .trim()
    .slice(0, maxLen);
}

/**
 * Safely prepends the `{{Possível vandalismo|...}}` preset to article content.
 * Idempotent if the preset is already present, and strictly respects `CONTENT_MAX_LENGTH`.
 */
export function injectPossibleVandalismPreset(
  content: string,
  meta: {
    reasons: string[];
    editorName: string;
    dateIso?: string;
  }
): { content: string; inserted: boolean } {
  if (hasPossibleVandalismPreset(content)) {
    return { content, inserted: false };
  }

  const reasonText = sanitizeTemplateParam(
    meta.reasons.slice(0, 3).join('; ') || 'Edição sinalizada automaticamente para revisão.',
    220
  );
  const editorText = sanitizeTemplateParam(meta.editorName || 'Colaborador', 80);
  const dateText = sanitizeTemplateParam(
    meta.dateIso || new Date().toISOString().slice(0, 10),
    32
  );

  const presetBlock = `{{Possível vandalismo|motivo=${reasonText}|usuario=${editorText}|data=${dateText}|status=Pendente de revisão}}`;
  const separator = content.trim().length > 0 ? '\n\n' : '';
  const combined = `${presetBlock}${separator}${content}`;

  if (combined.length <= VALIDATION_LIMITS.CONTENT_MAX_LENGTH) {
    return { content: combined, inserted: true };
  }

  // Keep article body within the Firestore size ceiling by trimming tail if at exact limit
  const availableForBody = Math.max(
    0,
    VALIDATION_LIMITS.CONTENT_MAX_LENGTH - presetBlock.length - separator.length
  );
  return {
    content: `${presetBlock}${separator}${content.slice(0, availableForBody)}`,
    inserted: true,
  };
}

/**
 * Formats title and message for `/admin_notifications` within Firestore length boundaries.
 */
export function buildVandalismAdminNotificationText(input: {
  pageSlug: string;
  pageTitle: string;
  editorName: string;
  analysis: VandalismAnalysisResult;
  presetInserted: boolean;
}): { title: string; message: string } {
  const safePageTitle = input.pageTitle.trim().slice(0, 72) || input.pageSlug;
  const severityTag = input.analysis.severity === 'critical' ? 'CRÍTICO' : 'ALERTA';
  const title = `Possível vandalismo (${severityTag}): ${safePageTitle}`.slice(
    0,
    VALIDATION_LIMITS.NOTIFICATION_TITLE_MAX_LENGTH
  );

  const reasons = input.analysis.signals
    .map((s) => s.label)
    .slice(0, 3)
    .join(', ');
  const deltaPart =
    input.analysis.deletionPercent > 0
      ? ` · remoção de ${input.analysis.deletionPercent}%`
      : '';
  const presetPart = input.presetInserted
    ? ' Predefinição {{Possível vandalismo}} aplicada automaticamente.'
    : '';

  const rawMessage = `O editor "${input.editorName}" ignorou o alerta de possível vandalismo na página :${input.pageSlug} (pontuação ${input.analysis.score}${deltaPart}). Motivos: ${reasons || 'heurística editorial'}.${presetPart}`;

  return {
    title,
    message: rawMessage.slice(0, VALIDATION_LIMITS.NOTIFICATION_MESSAGE_MAX_LENGTH),
  };
}
