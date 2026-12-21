import { SplitMode } from '../utils/losslessSplitter';

export interface LimitPreset {
  id: string;
  label: string;
  shortLabel: string;
  limit: number;
  unit: 'chars' | 'bytes';
  hint: string;
}

export const LIMIT_PRESETS: LimitPreset[] = [
  {
    id: 'chatgpt-safe',
    label: 'ChatGPT Safe Paste',
    shortLabel: 'ChatGPT Safe',
    limit: 25000,
    unit: 'chars',
    hint: '25,000 chars',
  },
  {
    id: 'chatgpt-max',
    label: 'ChatGPT Max Cap',
    shortLabel: 'ChatGPT Max',
    limit: 32000,
    unit: 'chars',
    hint: '32,000 chars',
  },
  {
    id: 'gemini',
    label: 'AI Studio / Gemini',
    shortLabel: 'AI Studio',
    limit: 30000,
    unit: 'chars',
    hint: '30,000 chars',
  },
  {
    id: 'claude-safe',
    label: 'Claude Safe Paste',
    shortLabel: 'Claude Safe',
    limit: 20000,
    unit: 'chars',
    hint: '20,000 chars',
  },
  {
    id: 'tts',
    label: 'Speech / TTS Segment',
    shortLabel: 'TTS Speech',
    limit: 4000,
    unit: 'chars',
    hint: '4,000 chars',
  },
];

export interface SplitModeOption {
  id: SplitMode;
  label: string;
  description: string;
  group: 'smart' | 'structural';
}

export const SPLIT_MODES: SplitModeOption[] = [
  // Content-aware rules (Priority 1)
  {
    id: 'all',
    label: 'Mixed',
    description: 'Balances code fences, headings, paragraphs, and sentences.',
    group: 'smart',
  },
  {
    id: 'code',
    label: 'Code',
    description: 'Keeps code blocks intact and breaks cleanly between lines.',
    group: 'smart',
  },
  {
    id: 'markdown',
    label: 'Markdown',
    description: 'Prefers headings (#, ##, ###) and dividers (---).',
    group: 'smart',
  },
  {
    id: 'structured',
    label: 'JSON / Logs',
    description: 'Breaks between complete records or log entries.',
    group: 'smart',
  },
  {
    id: 'srt',
    label: 'Subtitles',
    description: 'Keeps SRT and VTT cue blocks paired with timestamps.',
    group: 'smart',
  },
  {
    id: 'script',
    label: 'Script',
    description: 'Breaks at paragraphs and sentence endings (. ? !) for TTS.',
    group: 'smart',
  },
  {
    id: 'normal',
    label: 'Plain text',
    description: 'Splits at blank lines, sentences, newlines, or spaces.',
    group: 'smart',
  },
  // Exact structural / count rules
  {
    id: 'heading',
    label: 'Headings',
    description: 'Starts a new part at headings; ignores # inside code blocks.',
    group: 'structural',
  },
  {
    id: 'lines',
    label: 'Lines',
    description: 'Splits every fixed line count for logs, code, and CSV.',
    group: 'structural',
  },
  {
    id: 'equal',
    label: 'Equal parts',
    description: 'Divides into balanced parts at nearby natural breaks.',
    group: 'structural',
  },
  {
    id: 'paragraph',
    label: 'Paragraphs',
    description: 'Splits on blank lines while preserving every newline.',
    group: 'structural',
  },
  {
    id: 'delimiter',
    label: 'Marker',
    description: 'Splits at an exact plain-text separator (no regex).',
    group: 'structural',
  },
];

export const SMART_SPLIT_MODES = SPLIT_MODES.filter((m) => m.group === 'smart');
export const STRUCTURAL_SPLIT_MODES = SPLIT_MODES.filter((m) => m.group === 'structural');

export const DELIMITER_QUICK_PICKS = [
  { label: '---', value: '---' },
  { label: '===', value: '===' },
  { label: '***', value: '***' },
  { label: '### ', value: '### ' },
  { label: '[SCENE]', value: '[SCENE]' },
];

export const OVERLAP_OPTIONS = [
  { label: 'Off', value: 0 },
  { label: '100', value: 100 },
  { label: '200', value: 200 },
  { label: '400', value: 400 },
];

// Professional sample document showcasing headings, paragraphs, dividers, and a fenced code block
export const SAMPLE_TEXT = `# Quarterly Documentation Standards Guide

Clear technical writing reduces review cycles, speeds up onboarding, and keeps engineering decisions easy to revisit months after shipping. This guide defines the core structure our team uses when preparing specifications, release briefs, and long-form narration scripts.

## 1. Structure Before Style

Start every document with a single-sentence summary that states what changed, who is affected, and what action is required. Group supporting details under concise headings so readers can scan directly to the section they need without reading linearly from top to bottom.

Short paragraphs improve both human comprehension and automated processing. Aim for two to four sentences per paragraph, keeping each block focused on a single concept, requirement, or operational step.

---

## 2. Code and Configuration Examples

Include minimal, reproducible examples whenever a workflow depends on exact syntax or environment settings. Keep snippets self-contained so they can be copied and executed without hidden prerequisites:

\`\`\`ts
export interface ReleaseNote {
  version: string;
  publishedAt: string;
  highlights: string[];
}

export function formatSummary(note: ReleaseNote): string {
  const header = \`Release \${note.version} (\${note.publishedAt})\`;
  const bullets = note.highlights.map((item) => \`- \${item}\`).join('\\n');
  return \`\${header}\\n\\n\${bullets}\`;
}
\`\`\`

## 3. Preparing Content for Voiceover and Review

When adapting written specifications into audio briefings or slide speaker notes, finish every thought on a clean sentence boundary. Spell out ambiguous abbreviations on first mention, verify numerical units, and separate major transitions with blank lines or section dividers.

Before publishing, read the opening and closing lines of each section aloud to confirm natural pacing, accurate terminology, and consistent tone across the entire document.`;

export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'How is zero data loss verified?',
    answer:
      'Input is sliced with a forward index cursor—no regex replacements or trimmed whitespace. After splitting, total character length and a 32-bit FNV-1a checksum are compared against the original text.',
  },
  {
    question: 'Characters vs. UTF-8 bytes?',
    answer:
      'Characters match standard chat textboxes (UTF-16 units). Bytes match strict TTS and API limits across accented text, CJK, and emoji. Neither cuts mid-character.',
  },
  {
    question: 'Do headers, repair, or overlap alter the source?',
    answer:
      'No. Raw slices stay exact and checksum-verified. Optional headers, repaired fences, and overlap appear only in the copied output, with their size deducted from your limit.',
  },
  {
    question: 'What does “Group up to limit” do?',
    answer:
      'When on, consecutive headings, paragraphs, or marker sections pack together until the next one would pass your limit. When off, each section stays in its own part.',
  },
  {
    question: 'Are custom markers regular expressions?',
    answer:
      'No. Markers are always literal plain text, safe for symbols like ---, ***, or [SCENE]. Choose whether the marker ends each part or starts the next.',
  },
  {
    question: 'Which languages, scripts, and encodings are supported?',
    answer:
      'All five writing system categories—plus hybrid Japanese—are supported losslessly: Alphabets (Latin, Cyrillic, Greek), Abjads (Arabic, Hebrew, Persian with RTL and cursive joining), Abugidas (Devanagari, Malayalam, Tamil, Thai with complex shaping), Logographic (Chinese Hanzi), Hybrid (Japanese Kanji + Kana), and Featural Alphabet (Korean Hangul). Uploads are auto-decoded from Unicode (UTF-8, UTF-16), ASCII, Latin-1 / ISO-8859, Windows-1251/1252/1253/1255/1256, Windows-874, ISCII-91, GBK / GB18030, Big5, Shift JIS, EUC-JP, ISO-2022-JP, and EUC-KR without splitting mid-character or mid-cluster.',
  },
  {
    question: 'Can I split Excel, CSV, TSV, or Markdown tables?',
    answer:
      'Yes. Open the Sheets tab to upload or paste .xlsx, .xls, .ods, .csv, .tsv, Markdown, or HTML tables. Split by row count, equal parts, column value, character/byte limit, or worksheet tab with repeating headers, column selection, row verification, and multi-sheet .xlsx or UTF-8 BOM CSV export.',
  },
  {
    question: 'Is anything uploaded to a server?',
    answer:
      'No. All reading, splitting, verification, and copying run locally in your browser.',
  },
];
