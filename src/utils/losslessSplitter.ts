export type SplitMode =
  | 'all'
  | 'code'
  | 'markdown'
  | 'script'
  | 'normal'
  | 'structured'
  | 'srt'
  | 'equal'
  | 'heading'
  | 'lines'
  | 'paragraph'
  | 'delimiter';

export type LimitUnit = 'chars' | 'bytes';
export type DelimiterPlacement = 'end' | 'start';
export type BreakStrictness = 'natural' | 'tight';

export type SplitBoundaryReason =
  | 'fence'
  | 'heading'
  | 'divider'
  | 'paragraph'
  | 'sentence'
  | 'record'
  | 'cue'
  | 'block'
  | 'line'
  | 'lines'
  | 'equal'
  | 'word'
  | 'hard'
  | 'delimiter'
  | 'end';

export interface SplitOptions {
  maxLimit: number;
  mode: SplitMode;
  unit: LimitUnit;
  addChatWrapper: boolean;
  autoRepairFences: boolean;
  customDelimiter: string;
  delimiterPlacement: DelimiterPlacement;
  packToLimit: boolean;
  headingMaxLevel: 1 | 2 | 3;
  equalParts: number;
  linesPerChunk: number;
  overlapChars: number;
  breakStrictness: BreakStrictness;
  sourceFileName?: string;
  includeFileHeader?: boolean;
  includeFileNameInHeader?: boolean;
  splitNamePattern?: string;
}

export interface SplitChunk {
  index: number;
  total: number;
  splitLabel: string;
  rawContent: string;
  formattedContent: string;
  rawCharCount: number;
  rawByteCount: number;
  formattedCharCount: number;
  formattedByteCount: number;
  wordCount: number;
  lineCount: number;
  isOverLimit: boolean;
  fenceRepairedEnd: boolean;
  fenceRepairedStart: boolean;
  overlapCharCount: number;
  splitReason: SplitBoundaryReason;
}

export interface SplitResult {
  chunks: SplitChunk[];
  isLossless: boolean;
  originalCharCount: number;
  originalByteCount: number;
  originalWordCount: number;
  originalLineCount: number;
  reconstructedCharCount: number;
  originalChecksum: string;
  reconstructedChecksum: string;
  overLimitCount: number;
  hardSplitCount: number;
  elapsedMs: number;
}

export function getUtf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i++;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export function measureUnit(text: string, unit: LimitUnit): number {
  return unit === 'bytes' ? getUtf8ByteLength(text) : text.length;
}

const NO_SPACE_SCRIPT_RE =
  /[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u30FF\u31F0-\u31FF\u0E00-\u0EFF\u1000-\u109F\u1780-\u17FF]/;

const COMBINING_MARK_RE = /^\p{M}/u;

let cachedWordSegmenter: Intl.Segmenter | null | undefined;
function getWordSegmenter(): Intl.Segmenter | null {
  if (cachedWordSegmenter !== undefined) return cachedWordSegmenter;
  try {
    cachedWordSegmenter =
      typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter(undefined, { granularity: 'word' })
        : null;
  } catch {
    cachedWordSegmenter = null;
  }
  return cachedWordSegmenter;
}

export function countWordsFast(text: string): number {
  if (!text) return 0;

  // Use native Intl.Segmenter only when non-space-delimited scripts (CJK/Japanese/Thai/etc.) appear
  if (NO_SPACE_SCRIPT_RE.test(text)) {
    const seg = getWordSegmenter();
    if (seg) {
      let words = 0;
      for (const part of seg.segment(text)) {
        if (part.isWordLike) words++;
      }
      return words;
    }
  }

  let count = 0;
  let inWord = false;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const isSpace =
      code === 32 ||
      code === 9 ||
      code === 10 ||
      code === 13 ||
      code === 11 ||
      code === 12 ||
      code === 160 ||
      code === 0x3000;
    if (isSpace) {
      inWord = false;
    } else if (!inWord) {
      inWord = true;
      count++;
    }
  }
  return count;
}

export function countLinesFast(text: string): number {
  if (!text) return 0;
  let lines = 1;
  const end = text.charCodeAt(text.length - 1) === 10 ? text.length - 1 : text.length;
  for (let i = 0; i < end; i++) {
    if (text.charCodeAt(i) === 10) lines++;
  }
  return lines;
}

// Fast 32-bit FNV-1a checksum supporting incremental updates across chunks
function fnv1aUpdate(hash: number, str: string): number {
  let h = hash >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

function formatChecksum(hash: number): string {
  return (hash >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

export function computeChecksum(text: string): string {
  return formatChecksum(fnv1aUpdate(0x811c9dc5, text));
}

function isIndicVirama(code: number): boolean {
  return (
    code === 0x094d || // Devanagari
    code === 0x09cd || // Bengali
    code === 0x0a4d || // Gurmukhi
    code === 0x0acd || // Gujarati
    code === 0x0b4d || // Oriya
    code === 0x0bcd || // Tamil
    code === 0x0c4d || // Telugu
    code === 0x0ccd || // Kannada
    code === 0x0d4d || // Malayalam
    code === 0x0e3a || // Thai phinthu
    code === 0x0eba // Lao
  );
}

function isJoinControlOrVariation(code: number): boolean {
  return (
    code === 0x200c || // ZWNJ (Persian, Malayalam, Indic)
    code === 0x200d || // ZWJ (Indic conjuncts, emoji)
    (code >= 0xfe00 && code <= 0xfe0f) // Variation selectors
  );
}

function isHangulJamo(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x11ff) ||
    (code >= 0xa960 && code <= 0xa97f) ||
    (code >= 0xd7b0 && code <= 0xd7ff)
  );
}

function avoidGraphemeSplit(text: string, idx: number, minIdx: number): number {
  if (idx >= text.length || idx <= minIdx) return idx;

  // Fast path: pure ASCII boundary cannot split any grapheme cluster
  const prevFast = text.charCodeAt(idx - 1);
  const nextFast = text.charCodeAt(idx);
  if (prevFast < 0x80 && nextFast < 0x80) return idx;

  let safe = idx;
  let guard = 0;

  while (safe > minIdx && guard < 16) {
    guard++;
    const prev = text.charCodeAt(safe - 1);
    const next = text.charCodeAt(safe);

    // 1. UTF-16 surrogate pair
    if (prev >= 0xd800 && prev <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) {
      safe -= 1;
      continue;
    }

    // 2. Join controls (ZWJ/ZWNJ), variation selectors, or Indic virama/halant conjuncts
    if (isJoinControlOrVariation(prev) || isJoinControlOrVariation(next) || isIndicVirama(prev)) {
      safe -= 1;
      continue;
    }

    // 3. Combining marks, Arabic/Hebrew vowel diacritics, Indic vowel signs/nukta, Thai tones
    const nextSlice = text.slice(safe, safe + 2);
    if (COMBINING_MARK_RE.test(nextSlice)) {
      safe -= 1;
      continue;
    }

    // 4. Hangul Jamo cluster
    if (isHangulJamo(prev) && isHangulJamo(next)) {
      safe -= 1;
      continue;
    }

    break;
  }

  // Always guarantee forward progress even on pathological combining-mark runs
  if (safe <= minIdx) {
    const prev = text.charCodeAt(idx - 1);
    const next = text.charCodeAt(idx);
    if (prev >= 0xd800 && prev <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) {
      return idx + 1 < text.length ? idx + 1 : idx;
    }
    return idx;
  }
  return safe;
}

function findSafeWindowEnd(
  text: string,
  start: number,
  maxUnits: number,
  unit: LimitUnit
): number {
  if (unit === 'chars') {
    const end = avoidGraphemeSplit(text, Math.min(text.length, start + maxUnits), start);
    return Math.max(start + 1, end);
  }

  let bytes = 0;
  let idx = start;
  while (idx < text.length) {
    const code = text.charCodeAt(idx);
    let cpBytes = 1;
    let charStep = 1;

    if (code >= 0xd800 && code <= 0xdbff && idx + 1 < text.length) {
      const next = text.charCodeAt(idx + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        cpBytes = 4;
        charStep = 2;
      } else {
        cpBytes = 3;
      }
    } else if (code <= 0x7f) {
      cpBytes = 1;
    } else if (code <= 0x7ff) {
      cpBytes = 2;
    } else {
      cpBytes = 3;
    }

    if (bytes + cpBytes > maxUnits) {
      if (idx === start) return start + charStep;
      const safe = avoidGraphemeSplit(text, idx, start);
      return safe > start ? safe : idx;
    }

    bytes += cpBytes;
    idx += charStep;
  }

  return avoidGraphemeSplit(text, idx, start);
}

interface FenceState {
  open: boolean;
  markerChar: string;
  markerLen: number;
  openLine: string;
}

function parseFenceToggle(
  state: FenceState,
  rawLine: string
): { nextState: FenceState; opened: boolean; closed: boolean } {
  const trimmed = rawLine.replace(/^ {0,3}/, '');
  if (trimmed.length >= 3) {
    const ch = trimmed[0];
    if (ch === '`' || ch === '~') {
      let len = 0;
      while (len < trimmed.length && trimmed[len] === ch) len++;

      if (len >= 3) {
        if (!state.open) {
          const info = trimmed.slice(len);
          if (ch !== '`' || !info.includes('`')) {
            return {
              nextState: { open: true, markerChar: ch, markerLen: len, openLine: trimmed },
              opened: true,
              closed: false,
            };
          }
        } else if (ch === state.markerChar && len >= state.markerLen) {
          if (trimmed.slice(len).trim().length === 0) {
            return {
              nextState: { open: false, markerChar: '', markerLen: 0, openLine: '' },
              opened: false,
              closed: true,
            };
          }
        }
      }
    }
  }
  return { nextState: state, opened: false, closed: false };
}

function advanceFenceState(initial: FenceState, slice: string): FenceState {
  let state = initial;
  let lineStart = 0;

  while (lineStart <= slice.length) {
    let lineEnd = slice.indexOf('\n', lineStart);
    if (lineEnd === -1) lineEnd = slice.length;

    let rawLine = slice.slice(lineStart, lineEnd);
    if (rawLine.endsWith('\r')) rawLine = rawLine.slice(0, -1);

    state = parseFenceToggle(state, rawLine).nextState;

    if (lineEnd === slice.length) break;
    lineStart = lineEnd + 1;
  }

  return state;
}

interface FenceSpan {
  start: number;
  end: number;
}

function findFenceSpans(text: string): FenceSpan[] {
  const spans: FenceSpan[] = [];
  let state: FenceState = { open: false, markerChar: '', markerLen: 0, openLine: '' };
  let blockStart = 0;
  let lineStart = 0;

  while (lineStart < text.length) {
    const nlIdx = text.indexOf('\n', lineStart);
    const lineEnd = nlIdx === -1 ? text.length : nlIdx + 1;
    let rawLine = text.slice(lineStart, nlIdx === -1 ? text.length : nlIdx);
    if (rawLine.endsWith('\r')) rawLine = rawLine.slice(0, -1);

    const parsed = parseFenceToggle(state, rawLine);
    if (parsed.opened) blockStart = lineStart;
    if (parsed.closed) spans.push({ start: blockStart, end: lineEnd });
    state = parsed.nextState;

    if (nlIdx === -1) break;
    lineStart = lineEnd;
  }

  if (state.open) {
    spans.push({ start: blockStart, end: text.length });
  }

  return spans;
}

interface RawSlice {
  slice: string;
  reason: SplitBoundaryReason;
}

function splitByParagraph(text: string): RawSlice[] {
  const parts: RawSlice[] = [];
  const regex = /\r?\n[ \t]*\r?\n+/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const end = match.index + match[0].length;
    if (end < text.length) {
      parts.push({ slice: text.slice(cursor, end), reason: 'paragraph' });
      cursor = end;
    } else {
      parts.push({ slice: text.slice(cursor), reason: 'end' });
      cursor = text.length;
      break;
    }
  }

  if (cursor < text.length) {
    parts.push({ slice: text.slice(cursor), reason: 'end' });
  }

  return parts;
}

function splitByDelimiter(
  text: string,
  delimiter: string,
  placement: DelimiterPlacement
): RawSlice[] {
  if (!delimiter) {
    return [{ slice: text, reason: 'end' }];
  }

  const parts: RawSlice[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const idx = text.indexOf(delimiter, cursor);
    if (idx === -1) {
      parts.push({ slice: text.slice(cursor), reason: 'end' });
      break;
    }

    if (placement === 'start') {
      if (idx === cursor) {
        // Current chunk starts with the delimiter; search for the next one after it
        const nextIdx = text.indexOf(delimiter, idx + delimiter.length);
        if (nextIdx === -1) {
          parts.push({ slice: text.slice(cursor), reason: 'end' });
          break;
        }
        parts.push({ slice: text.slice(cursor, nextIdx), reason: 'delimiter' });
        cursor = nextIdx;
      } else {
        parts.push({ slice: text.slice(cursor, idx), reason: 'delimiter' });
        cursor = idx;
      }
    } else {
      const end = idx + delimiter.length;
      if (end >= text.length) {
        parts.push({ slice: text.slice(cursor), reason: 'end' });
        break;
      }
      parts.push({ slice: text.slice(cursor, end), reason: 'delimiter' });
      cursor = end;
    }
  }

  return parts;
}

// Splits strictly before Markdown headings up to headingMaxLevel, ignoring # inside code fences
function splitByHeading(text: string, maxLevel: 1 | 2 | 3): RawSlice[] {
  const parts: RawSlice[] = [];
  let state: FenceState = { open: false, markerChar: '', markerLen: 0, openLine: '' };
  let cursor = 0;
  let lineStart = 0;

  while (lineStart < text.length) {
    const nlIdx = text.indexOf('\n', lineStart);
    const lineEnd = nlIdx === -1 ? text.length : nlIdx + 1;
    let rawLine = text.slice(lineStart, nlIdx === -1 ? text.length : nlIdx);
    if (rawLine.endsWith('\r')) rawLine = rawLine.slice(0, -1);

    const parsed = parseFenceToggle(state, rawLine);
    const wasOpen = state.open;
    state = parsed.nextState;

    if (!wasOpen && !parsed.opened && lineStart > cursor) {
      const headingMatch = /^ {0,3}(#{1,6})[ \t]+\S/.exec(rawLine);
      if (headingMatch && headingMatch[1].length <= maxLevel) {
        parts.push({ slice: text.slice(cursor, lineStart), reason: 'heading' });
        cursor = lineStart;
      }
    }

    if (nlIdx === -1) break;
    lineStart = lineEnd;
  }

  if (cursor < text.length) {
    parts.push({ slice: text.slice(cursor), reason: 'end' });
  }

  return parts;
}

function splitByLineCount(text: string, linesPerChunk: number): RawSlice[] {
  const target = Math.max(1, Math.floor(linesPerChunk || 100));
  const parts: RawSlice[] = [];
  let cursor = 0;
  let lineCount = 0;

  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      lineCount++;
      if (lineCount >= target && i + 1 < text.length) {
        parts.push({ slice: text.slice(cursor, i + 1), reason: 'lines' });
        cursor = i + 1;
        lineCount = 0;
      }
    }
  }

  if (cursor < text.length) {
    parts.push({ slice: text.slice(cursor), reason: 'end' });
  }

  return parts;
}

// Greedily merge consecutive atomic structural slices while they fit inside safeLimit
function packSlicesToLimit(slices: RawSlice[], safeLimit: number, unit: LimitUnit): RawSlice[] {
  if (slices.length <= 1) return slices;

  const packed: RawSlice[] = [];
  let buffer = slices[0].slice;
  let bufferUnits = measureUnit(buffer, unit);
  let lastReason = slices[0].reason;

  for (let i = 1; i < slices.length; i++) {
    const next = slices[i];
    const nextUnits = measureUnit(next.slice, unit);

    if (bufferUnits + nextUnits <= safeLimit) {
      buffer += next.slice;
      bufferUnits += nextUnits;
      lastReason = next.reason;
    } else {
      packed.push({ slice: buffer, reason: lastReason });
      buffer = next.slice;
      bufferUnits = nextUnits;
      lastReason = next.reason;
    }
  }

  packed.push({ slice: buffer, reason: lastReason });
  return packed;
}

// Split into N roughly equal balanced parts snapping cleanly to natural boundaries
function splitIntoEqualParts(text: string, targetParts: number): RawSlice[] {
  const count = Math.max(2, Math.min(50, Math.floor(targetParts || 2)));
  if (text.length <= count) {
    return [{ slice: text, reason: 'end' }];
  }

  const parts: RawSlice[] = [];
  let cursor = 0;
  const rules: BoundaryRule[] = [
    { token: '\n# ', reason: 'heading', breakBeforeToken: true },
    { token: '\n## ', reason: 'heading', breakBeforeToken: true },
    { token: '\n\n', reason: 'paragraph' },
    { token: '\r\n\r\n', reason: 'paragraph' },
    { token: '. ', reason: 'sentence' },
    { token: '? ', reason: 'sentence' },
    { token: '! ', reason: 'sentence' },
    { token: '؟ ', reason: 'sentence' },
    { token: '؟', reason: 'sentence' },
    { token: '। ', reason: 'sentence' },
    { token: '॥', reason: 'sentence' },
    { token: '।', reason: 'sentence' },
    { token: '。', reason: 'sentence' },
    { token: '？', reason: 'sentence' },
    { token: '！', reason: 'sentence' },
    { token: '\n', reason: 'line' },
    { token: '\u3000', reason: 'word' },
    { token: ' ', reason: 'word' },
  ];

  for (let p = 0; p < count - 1 && cursor < text.length; p++) {
    const remainingParts = count - p;
    const remainingLen = text.length - cursor;
    const idealStep = Math.round(remainingLen / remainingParts);
    const searchStart = Math.max(cursor + 1, cursor + Math.floor(idealStep * 0.78));
    const searchEnd = Math.min(
      text.length - 1,
      cursor + Math.ceil(idealStep * 1.22)
    );

    if (searchEnd <= searchStart) {
      const cut = avoidGraphemeSplit(text, cursor + Math.max(1, idealStep), cursor);
      parts.push({ slice: text.slice(cursor, cut), reason: 'equal' });
      cursor = cut;
      continue;
    }

    const windowText = text.slice(searchStart, searchEnd);
    const targetRel = cursor + idealStep - searchStart;
    let bestPos = -1;
    let bestReason: SplitBoundaryReason = 'equal';

    // Prefer strongest boundary closest to the ideal balanced midpoint
    for (const rule of rules) {
      let bestDist = Infinity;
      let idx = windowText.indexOf(rule.token);
      while (idx !== -1) {
        const candidateRel = rule.breakBeforeToken ? idx + 1 : idx + rule.token.length;
        const absPos = searchStart + candidateRel;
        const dist = Math.abs(candidateRel - targetRel);
        if (absPos > cursor && absPos < text.length && dist < bestDist) {
          bestDist = dist;
          bestPos = absPos;
          bestReason = rule.reason;
        }
        idx = windowText.indexOf(rule.token, idx + 1);
      }
      if (bestPos !== -1) break;
    }

    if (bestPos === -1) {
      bestPos = avoidGraphemeSplit(text, cursor + idealStep, cursor);
      bestReason = 'equal';
    }

    parts.push({ slice: text.slice(cursor, bestPos), reason: bestReason });
    cursor = bestPos;
  }

  if (cursor < text.length) {
    parts.push({ slice: text.slice(cursor), reason: 'end' });
  }

  return parts;
}

interface BoundaryRule {
  token: string;
  reason: SplitBoundaryReason;
  breakBeforeToken?: boolean;
}

function getBoundaryRules(mode: SplitMode): BoundaryRule[] {
  switch (mode) {
    case 'markdown':
      return [
        { token: '\n# ', reason: 'heading', breakBeforeToken: true },
        { token: '\n## ', reason: 'heading', breakBeforeToken: true },
        { token: '\n### ', reason: 'heading', breakBeforeToken: true },
        { token: '\n#### ', reason: 'heading', breakBeforeToken: true },
        { token: '\n---\n', reason: 'divider' },
        { token: '\n***\n', reason: 'divider' },
        { token: '\n\n', reason: 'paragraph' },
        { token: '\r\n\r\n', reason: 'paragraph' },
        { token: '\n', reason: 'line' },
        { token: ' ', reason: 'word' },
      ];
    case 'script':
      return [
        { token: '\n\n', reason: 'paragraph' },
        { token: '\r\n\r\n', reason: 'paragraph' },
        { token: '.\n', reason: 'sentence' },
        { token: '?\n', reason: 'sentence' },
        { token: '!\n', reason: 'sentence' },
        { token: '. ', reason: 'sentence' },
        { token: '? ', reason: 'sentence' },
        { token: '! ', reason: 'sentence' },
        { token: '؟\n', reason: 'sentence' },
        { token: '؟ ', reason: 'sentence' },
        { token: '؟', reason: 'sentence' },
        { token: '؛ ', reason: 'sentence' },
        { token: '।\n', reason: 'sentence' },
        { token: '। ', reason: 'sentence' },
        { token: '॥', reason: 'sentence' },
        { token: '।', reason: 'sentence' },
        { token: '。', reason: 'sentence' },
        { token: '？', reason: 'sentence' },
        { token: '！', reason: 'sentence' },
        { token: '；', reason: 'sentence' },
        { token: '\n', reason: 'line' },
        { token: '\u3000', reason: 'word' },
        { token: ' ', reason: 'word' },
      ];
    case 'code':
      return [
        { token: '\n}\n', reason: 'block' },
        { token: '\n];\n', reason: 'block' },
        { token: '\n\n', reason: 'paragraph' },
        { token: '\r\n\r\n', reason: 'paragraph' },
        { token: '\n', reason: 'line' },
        { token: ' ', reason: 'word' },
      ];
    case 'structured':
      return [
        { token: '\n\n', reason: 'record' },
        { token: '\r\n\r\n', reason: 'record' },
        { token: '\n{', reason: 'record', breakBeforeToken: true },
        { token: '\n[', reason: 'record', breakBeforeToken: true },
        { token: '\n', reason: 'line' },
        { token: ',', reason: 'record' },
        { token: ' ', reason: 'word' },
      ];
    case 'srt':
      return [
        { token: '\r\n\r\n', reason: 'cue' },
        { token: '\n\n', reason: 'cue' },
        { token: '\n', reason: 'line' },
        { token: ' ', reason: 'word' },
      ];
    case 'normal':
      return [
        { token: '\n\n', reason: 'paragraph' },
        { token: '\r\n\r\n', reason: 'paragraph' },
        { token: '. ', reason: 'sentence' },
        { token: '? ', reason: 'sentence' },
        { token: '! ', reason: 'sentence' },
        { token: '؟ ', reason: 'sentence' },
        { token: '؟', reason: 'sentence' },
        { token: '। ', reason: 'sentence' },
        { token: '॥', reason: 'sentence' },
        { token: '।', reason: 'sentence' },
        { token: '。', reason: 'sentence' },
        { token: '？', reason: 'sentence' },
        { token: '！', reason: 'sentence' },
        { token: '\n', reason: 'line' },
        { token: '\u3000', reason: 'word' },
        { token: ' ', reason: 'word' },
      ];
    case 'all':
    default:
      return [
        { token: '\n# ', reason: 'heading', breakBeforeToken: true },
        { token: '\n## ', reason: 'heading', breakBeforeToken: true },
        { token: '\n### ', reason: 'heading', breakBeforeToken: true },
        { token: '\n---\n', reason: 'divider' },
        { token: '\n\n', reason: 'paragraph' },
        { token: '\r\n\r\n', reason: 'paragraph' },
        { token: '. ', reason: 'sentence' },
        { token: '? ', reason: 'sentence' },
        { token: '! ', reason: 'sentence' },
        { token: '؟ ', reason: 'sentence' },
        { token: '। ', reason: 'sentence' },
        { token: '॥', reason: 'sentence' },
        { token: '।', reason: 'sentence' },
        { token: '。', reason: 'sentence' },
        { token: '？', reason: 'sentence' },
        { token: '！', reason: 'sentence' },
        { token: '\n', reason: 'line' },
        { token: '\u3000', reason: 'word' },
        { token: ' ', reason: 'word' },
      ];
  }
}

function getOverlapTail(prevSlice: string, targetChars: number): string {
  if (!prevSlice || targetChars <= 0) return '';
  let startRaw = Math.max(0, prevSlice.length - targetChars);

  // Never start an overlap slice inside a surrogate pair or combining-mark cluster
  if (startRaw > 0) {
    let guard = 0;
    while (startRaw < prevSlice.length && guard < 16) {
      const code = prevSlice.charCodeAt(startRaw);
      const isLowSurrogate = code >= 0xdc00 && code <= 0xdfff;
      const isCombining = COMBINING_MARK_RE.test(prevSlice.slice(startRaw, startRaw + 2));
      if (isLowSurrogate || isJoinControlOrVariation(code) || isCombining) {
        startRaw++;
        guard++;
      } else {
        break;
      }
    }
  }

  let tail = prevSlice.slice(startRaw);

  // If we sliced into the middle of the previous chunk, snap forward to a clean word/line start
  if (startRaw > 0) {
    const firstSpace = tail.search(/[\s\n]/);
    if (firstSpace !== -1 && firstSpace < tail.length * 0.45) {
      tail = tail.slice(firstSpace + 1);
    }
  }

  return tail.trimStart();
}

export function formatSplitLabel(
  pattern: string | undefined,
  partNum: number,
  total: number,
  sourceFileName?: string
): string {
  const cleanName = (sourceFileName ?? '').trim();
  const dotIdx = cleanName.lastIndexOf('.');
  const base = dotIdx > 0 ? cleanName.slice(0, dotIdx) : cleanName || 'part';
  const ext = dotIdx > 0 ? cleanName.slice(dotIdx) : '';
  const rawPattern = (pattern ?? '').trim() || 'Part';

  const hasPlaceholder = /\{(name|base|ext|n|total)\}/.test(rawPattern);
  if (!hasPlaceholder) {
    return `${rawPattern} ${partNum}/${total}`;
  }

  return rawPattern
    .replaceAll('{name}', cleanName || base)
    .replaceAll('{base}', base)
    .replaceAll('{ext}', ext)
    .replaceAll('{n}', String(partNum))
    .replaceAll('{total}', String(total));
}

function buildTopLineHeader(
  partNum: number,
  total: number,
  splitLabel: string,
  sourceFileName: string,
  includeFileName: boolean,
  pattern: string
): string {
  const cleanName = sourceFileName.trim();
  const patternHasFile = /\{(name|base)\}/.test(pattern);
  const filePrefix = includeFileName && cleanName && !patternHasFile ? `File: ${cleanName} | ` : '';
  const status = partNum < total ? 'Wait for the next part.' : 'All parts sent.';
  return `${filePrefix}${splitLabel} — ${status}\n\n`;
}

function buildWrapperHeader(
  partNum: number,
  total: number,
  splitLabel: string,
  sourceFileName: string,
  includeFileName: boolean,
  includeWaitNotice: boolean,
  pattern: string
): string {
  const cleanName = sourceFileName.trim();
  const patternHasFile = /\{(name|base)\}/.test(pattern);
  const fileSuffix = includeFileName && cleanName && !patternHasFile ? ` — File: ${cleanName}` : '';
  const lead = includeWaitNotice
    ? `Hold your response until I send all ${total} parts. Wait for the next part.`
    : `Hold your response until I send all ${total} parts. Reply only "Received ${partNum}/${total}".`;
  if (partNum === total && includeWaitNotice) {
    return `[START ${splitLabel}${fileSuffix}]\nAll ${total} parts sent.\n\n`;
  }
  return `[START ${splitLabel}${fileSuffix}]\n${lead}\n\n`;
}

function buildWrapperFooter(partNum: number, total: number, splitLabel: string): string {
  return partNum === total
    ? `\n\n[END ${splitLabel} — ALL PARTS SENT. YOU MAY NOW RESPOND.]`
    : `\n\n[END ${splitLabel}]`;
}

function getWrapperOverhead(
  unit: LimitUnit,
  addChatWrapper: boolean,
  includeFileHeader: boolean,
  includeFileName: boolean,
  sourceFileName: string,
  splitNamePattern: string,
  autoRepairFences: boolean,
  overlapChars: number
): number {
  let overhead = 0;
  const sampleLabel = formatSplitLabel(splitNamePattern, 999, 999, sourceFileName);
  if (addChatWrapper) {
    const h = buildWrapperHeader(
      998,
      999,
      sampleLabel,
      sourceFileName,
      includeFileName,
      includeFileHeader,
      splitNamePattern
    );
    const f = buildWrapperFooter(999, 999, sampleLabel);
    overhead += Math.max(measureUnit(h, unit), 0) + Math.max(measureUnit(f, unit), 0) + 8;
  } else if (includeFileHeader) {
    const h = buildTopLineHeader(
      998,
      999,
      sampleLabel,
      sourceFileName,
      includeFileName,
      splitNamePattern
    );
    overhead += measureUnit(h, unit) + 4;
  }
  if (autoRepairFences) {
    overhead += 32;
  }
  if (overlapChars > 0) {
    // Reserve room for optional continuity overlap snippet
    overhead += unit === 'bytes' ? Math.ceil(overlapChars * 1.15) + 4 : overlapChars + 4;
  }
  return overhead;
}

export function splitTextLossless(text: string, options: SplitOptions): SplitResult {
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const originalCharCount = text.length;
  const originalByteCount = getUtf8ByteLength(text);
  const originalWordCount = countWordsFast(text);
  const originalLineCount = countLinesFast(text);
  const originalChecksum = computeChecksum(text);

  if (!text) {
    return {
      chunks: [],
      isLossless: true,
      originalCharCount: 0,
      originalByteCount: 0,
      originalWordCount: 0,
      originalLineCount: 0,
      reconstructedCharCount: 0,
      originalChecksum,
      reconstructedChecksum: originalChecksum,
      overLimitCount: 0,
      hardSplitCount: 0,
      elapsedMs: 0,
    };
  }

  const maxLimit = Math.max(100, Math.floor(options.maxLimit || 25000));
  const useFenceAwareness = options.mode === 'all' || options.mode === 'code';
  const repairFencesActive = useFenceAwareness && options.autoRepairFences;
  const effectiveOverlap =
    options.overlapChars > 0 && options.overlapChars < maxLimit * 0.45
      ? Math.floor(options.overlapChars)
      : 0;
  const sourceFileName = options.sourceFileName ?? '';
  const includeFileHeader = Boolean(options.includeFileHeader);
  const includeFileNameInHeader = Boolean(options.includeFileNameInHeader);
  const splitNamePattern = options.splitNamePattern ?? 'Part';

  const overhead = getWrapperOverhead(
    options.unit,
    options.addChatWrapper,
    includeFileHeader,
    includeFileNameInHeader,
    sourceFileName,
    splitNamePattern,
    repairFencesActive,
    effectiveOverlap
  );
  const safeLimit =
    maxLimit > overhead + 80 ? maxLimit - overhead : Math.max(50, Math.floor(maxLimit * 0.75));

  let rawSlices: RawSlice[] = [];

  if (options.mode === 'paragraph') {
    const atomic = splitByParagraph(text);
    rawSlices = options.packToLimit ? packSlicesToLimit(atomic, safeLimit, options.unit) : atomic;
  } else if (options.mode === 'delimiter') {
    const atomic = splitByDelimiter(text, options.customDelimiter, options.delimiterPlacement);
    rawSlices = options.packToLimit ? packSlicesToLimit(atomic, safeLimit, options.unit) : atomic;
  } else if (options.mode === 'heading') {
    const atomic = splitByHeading(text, options.headingMaxLevel);
    rawSlices = options.packToLimit ? packSlicesToLimit(atomic, safeLimit, options.unit) : atomic;
  } else if (options.mode === 'lines') {
    rawSlices = splitByLineCount(text, options.linesPerChunk);
  } else if (options.mode === 'equal') {
    rawSlices = splitIntoEqualParts(text, options.equalParts);
  } else {
    const rules = getBoundaryRules(options.mode);
    const fenceSpans = useFenceAwareness ? findFenceSpans(text) : [];
    const minRatio = options.breakStrictness === 'tight' ? 0.72 : 0.35;
    const minFenceRatio = options.breakStrictness === 'tight' ? 0.55 : 0.22;
    let fenceIdx = 0;
    let cursor = 0;

    while (cursor < text.length) {
      const windowEnd = findSafeWindowEnd(text, cursor, safeLimit, options.unit);

      if (windowEnd >= text.length) {
        rawSlices.push({ slice: text.slice(cursor), reason: 'end' });
        break;
      }

      let splitPos = -1;
      let reason: SplitBoundaryReason = 'hard';
      const windowLen = windowEnd - cursor;
      const minThreshold = cursor + Math.floor(windowLen * minRatio);
      const minFenceThreshold = cursor + Math.floor(windowLen * minFenceRatio);

      // 1. Code fence protection
      if (useFenceAwareness && fenceSpans.length > 0) {
        while (fenceIdx < fenceSpans.length && fenceSpans[fenceIdx].end <= cursor) {
          fenceIdx++;
        }

        const span = fenceSpans[fenceIdx];
        if (span && span.start < windowEnd && span.end > windowEnd) {
          if (span.start >= minFenceThreshold && span.start > cursor) {
            splitPos = span.start;
            reason = 'fence';
          }
        } else if (span && span.end <= windowEnd && span.end >= minThreshold) {
          let latestEnd = -1;
          let probe = fenceIdx;
          while (probe < fenceSpans.length && fenceSpans[probe].end <= windowEnd) {
            if (fenceSpans[probe].end >= minThreshold) {
              latestEnd = fenceSpans[probe].end;
            }
            probe++;
          }
          if (latestEnd > cursor) {
            splitPos = latestEnd;
            reason = 'fence';
          }
        }
      }

      // 2. Mode-specific natural boundaries scanned backward inside window
      if (splitPos === -1) {
        const windowText = text.slice(cursor, windowEnd);
        const relMin = Math.floor(windowLen * minRatio);

        for (const rule of rules) {
          const idx = windowText.lastIndexOf(rule.token);
          if (idx >= relMin) {
            const candidate = rule.breakBeforeToken ? idx + 1 : idx + rule.token.length;
            if (candidate > 0 && candidate <= windowLen) {
              splitPos = cursor + candidate;
              reason = rule.reason;
              break;
            }
          }
        }

        // If tight packing found no natural break in the last ~28%, gently widen fallback search once
        if (splitPos === -1 && options.breakStrictness === 'tight') {
          const fallbackMin = Math.floor(windowLen * 0.25);
          for (const rule of rules) {
            const idx = windowText.lastIndexOf(rule.token);
            if (idx >= fallbackMin) {
              const candidate = rule.breakBeforeToken ? idx + 1 : idx + rule.token.length;
              if (candidate > 0 && candidate <= windowLen) {
                splitPos = cursor + candidate;
                reason = rule.reason;
                break;
              }
            }
          }
        }
      }

      // 3. Fallback hard slice (guarantees forward progress & never breaks surrogate pairs)
      if (splitPos <= cursor) {
        splitPos = windowEnd;
        reason = 'hard';
      }

      rawSlices.push({ slice: text.slice(cursor, splitPos), reason });
      cursor = splitPos;
    }
  }

  const total = rawSlices.length;
  let fenceState: FenceState = { open: false, markerChar: '', markerLen: 0, openLine: '' };
  let reconstructedCharCount = 0;
  let reconstructedHash = 0x811c9dc5;
  let overLimitCount = 0;
  let hardSplitCount = 0;

  const chunks: SplitChunk[] = rawSlices.map(({ slice, reason }, i) => {
    const partNum = i + 1;
    const rawCharCount = slice.length;
    const rawByteCount = getUtf8ByteLength(slice);

    reconstructedCharCount += rawCharCount;
    reconstructedHash = fnv1aUpdate(reconstructedHash, slice);

    if (reason === 'hard') hardSplitCount++;

    const startedInFence = fenceState.open;
    const reopenPrefix =
      repairFencesActive && startedInFence ? `${fenceState.openLine}\n` : '';
    const nextFenceState = useFenceAwareness ? advanceFenceState(fenceState, slice) : fenceState;
    const endedInFence = nextFenceState.open;
    const closeSuffix =
      repairFencesActive && endedInFence && partNum < total
        ? `${slice.endsWith('\n') ? '' : '\n'}${nextFenceState.markerChar.repeat(nextFenceState.markerLen)}`
        : '';

    fenceState = nextFenceState;

    const overlapText =
      effectiveOverlap > 0 && i > 0 && !reopenPrefix
        ? getOverlapTail(rawSlices[i - 1].slice, effectiveOverlap)
        : '';
    const overlapPrefix = overlapText ? `${overlapText}\n` : '';

    const payload = `${overlapPrefix}${reopenPrefix}${slice}${closeSuffix}`;
    const splitLabel = formatSplitLabel(splitNamePattern, partNum, total, sourceFileName);
    const header = options.addChatWrapper
      ? buildWrapperHeader(
          partNum,
          total,
          splitLabel,
          sourceFileName,
          includeFileNameInHeader,
          includeFileHeader,
          splitNamePattern
        )
      : includeFileHeader
      ? buildTopLineHeader(
          partNum,
          total,
          splitLabel,
          sourceFileName,
          includeFileNameInHeader,
          splitNamePattern
        )
      : '';
    const footer = options.addChatWrapper ? buildWrapperFooter(partNum, total, splitLabel) : '';
    const formattedContent = `${header}${payload}${footer}`;
    const formattedCharCount = formattedContent.length;
    const formattedByteCount = getUtf8ByteLength(formattedContent);
    const measured = options.unit === 'bytes' ? formattedByteCount : formattedCharCount;
    const isOverLimit = measured > maxLimit;

    if (isOverLimit) overLimitCount++;

    return {
      index: partNum,
      total,
      splitLabel,
      rawContent: slice,
      formattedContent,
      rawCharCount,
      rawByteCount,
      formattedCharCount,
      formattedByteCount,
      wordCount: countWordsFast(slice),
      lineCount: countLinesFast(slice),
      isOverLimit,
      fenceRepairedStart: Boolean(reopenPrefix),
      fenceRepairedEnd: Boolean(closeSuffix),
      overlapCharCount: overlapText.length,
      splitReason: reason,
    };
  });

  const reconstructedChecksum = formatChecksum(reconstructedHash);
  const elapsedMs =
    (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime;

  return {
    chunks,
    isLossless:
      reconstructedCharCount === originalCharCount &&
      reconstructedChecksum === originalChecksum,
    originalCharCount,
    originalByteCount,
    originalWordCount,
    originalLineCount,
    reconstructedCharCount,
    originalChecksum,
    reconstructedChecksum,
    overLimitCount,
    hardSplitCount,
    elapsedMs,
  };
}
