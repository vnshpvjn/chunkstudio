import * as XLSX from 'xlsx';
import { computeChecksum, getUtf8ByteLength } from './losslessSplitter';
import { decodeBytesAuto } from './textEncoding';

export type SheetSourceFormat = 'xlsx' | 'xls' | 'ods' | 'csv' | 'tsv' | 'psv' | 'semicolon' | 'markdown' | 'html';
export type SheetDelimiter = ',' | '\t' | ';' | '|';
export type SheetSplitMode = 'rows' | 'equal' | 'group' | 'limit' | 'sheet';
export type SheetOutputFormat = 'csv' | 'tsv' | 'markdown' | 'json' | 'xlsx';
export type SheetLimitUnit = 'chars' | 'bytes';

export interface ParsedSheet {
  name: string;
  rows: string[][];
  colCount: number;
  blankRowCount: number;
  emptyCellCount: number;
}

export interface ParsedWorkbook {
  fileName: string;
  format: SheetSourceFormat;
  detectedDelimiter: SheetDelimiter | null;
  sheets: ParsedSheet[];
  rawTextPreview?: string;
}

export interface SheetSplitOptions {
  mode: SheetSplitMode;
  rowsPerPart: number;
  equalParts: number;
  groupByColumn: number;
  maxLimit: number;
  limitUnit: SheetLimitUnit;
  hasHeader: boolean;
  headerRowIndex: number; // 0-based
  repeatHeader: boolean;
  includedColumns: number[]; // indices into source columns; empty = all
  skipBlankRows: boolean;
  outputFormat: SheetOutputFormat;
  includeBom: boolean;
  partNamePattern: string;
}

export interface SheetSplitChunk {
  index: number;
  total: number;
  label: string;
  sheetName: string;
  groupValue?: string;
  headers: string[];
  dataRows: string[][];
  hasRepeatedHeader: boolean;
  rowCount: number; // data rows only
  colCount: number;
  charCount: number;
  byteCount: number;
  isOverLimit: boolean;
  formattedText: string; // csv / tsv / markdown / json preview text
}

export interface SheetSplitResult {
  chunks: SheetSplitChunk[];
  isLossless: boolean;
  originalDataRows: number;
  reconstructedDataRows: number;
  skippedBlankRows: number;
  originalCellCount: number;
  reconstructedCellCount: number;
  originalChecksum: string;
  reconstructedChecksum: string;
  overLimitCount: number;
  headers: string[];
  duplicateHeaders: string[];
  numericColumns: boolean[];
  elapsedMs: number;
}

export const SHEET_SUPPORTED_EXTENSIONS = '.xlsx,.xls,.ods,.csv,.tsv,.txt,.md,.html,.htm';

export const SPREADSHEET_BINARY_RE = /\.(xlsx|xls|xlsm|xlsb|ods)$/i;

export const SAMPLE_CSV_FILENAME = 'Q4_Sales_Regions.csv';

export const SAMPLE_CSV_TEXT = `Order ID,Date,Region,Account,Amount,Status,Notes
ORD-1001,2026-10-03,North,Northstar Logistics,4820.50,Closed Won,"Renewal, annual plan"
ORD-1002,2026-10-05,East,Harborline Media,1950.00,Closed Won,First-time customer
ORD-1003,2026-10-07,West,Redwood Systems,7400.25,Open,"Needs security review, Q4"
ORD-1004,2026-10-09,South,Gulfcrest Energy,3120.00,Closed Won,Standard onboarding
ORD-1005,2026-10-12,North,Pinehurst Labs,5600.00,Pending,Waiting PO approval
ORD-1006,2026-10-14,East,Beacon Freight,2890.75,Closed Won,"Multi-seat, discount 5%"
ORD-1007,2026-10-16,West,Sierra Robotics,9150.00,Closed Won,Enterprise tier
ORD-1008,2026-10-18,South,Magnolia Health,4280.40,Open,Follow-up scheduled
ORD-1009,2026-10-21,North,Glacier Analytics,3390.00,Closed Won,Quarterly billing
ORD-1010,2026-10-24,East,Alder Consulting,1450.00,Pending,Draft contract sent
ORD-1011,2026-10-27,West,Cascadia Cloud,8200.00,Closed Won,"Expansion, +12 seats"
ORD-1012,2026-10-29,South,Sunbelt Solar,6140.50,Closed Won,Signed 2-year term
ORD-1013,2026-11-02,North,Summit Retail,2760.00,Open,Pilot extension requested
ORD-1014,2026-11-05,East,Chesapeake Bio,5400.20,Closed Won,Annual prepayment
ORD-1015,2026-11-08,West,Pacific Freightways,3890.00,Pending,Legal redlines in review
ORD-1016,2026-11-11,South,Savannah Textiles,2110.00,Closed Won,Auto-renew enabled
ORD-1017,2026-11-14,North,Timberline Works,4980.00,Closed Won,"Includes training, remote"
ORD-1018,2026-11-17,East,Liberty Print Co,1725.50,Open,Requested sample invoice
ORD-1019,2026-11-20,West,Golden Gate Foods,6840.00,Closed Won,Migration completed
ORD-1020,2026-11-23,South,Bluebonnet Supply,3550.80,Closed Won,Referral partner lead
ORD-1021,2026-11-26,North,Ironwood Capital,7920.00,Pending,Executive sign-off
ORD-1022,2026-11-29,East,Keystone Dental,2340.00,Closed Won,Monthly billing
ORD-1023,2026-12-03,West,Olympia Sports,4610.25,Closed Won,"Holiday campaign, urgent"
ORD-1024,2026-12-07,South,Delta Marine,5290.00,Open,Technical Q&A complete`;

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function normalizeRows(rawRows: string[][]): {
  rows: string[][];
  colCount: number;
  blankRowCount: number;
  emptyCellCount: number;
} {
  if (rawRows.length === 0) {
    return { rows: [], colCount: 0, blankRowCount: 0, emptyCellCount: 0 };
  }

  let maxCols = 0;
  for (const row of rawRows) {
    if (row.length > maxCols) maxCols = row.length;
  }

  let blankRowCount = 0;
  let emptyCellCount = 0;
  const rows = rawRows.map((row) => {
    const padded = row.length < maxCols ? [...row, ...new Array<string>(maxCols - row.length).fill('')] : row;
    let isBlank = true;
    for (let c = 0; c < padded.length; c++) {
      if (padded[c].trim() !== '') {
        isBlank = false;
      } else {
        emptyCellCount += 1;
      }
    }
    if (isBlank) blankRowCount += 1;
    return padded;
  });

  return { rows, colCount: maxCols, blankRowCount, emptyCellCount };
}

function buildParsedSheet(name: string, rawRows: string[][]): ParsedSheet {
  const norm = normalizeRows(rawRows);
  return {
    name: name.trim() || 'Sheet 1',
    rows: norm.rows,
    colCount: norm.colCount,
    blankRowCount: norm.blankRowCount,
    emptyCellCount: norm.emptyCellCount,
  };
}

export function isRowBlank(row: string[]): boolean {
  for (let i = 0; i < row.length; i++) {
    if (row[i].trim() !== '') return false;
  }
  return true;
}

/**
 * Quote-safe RFC-4180 CSV/TSV/PSV/Semicolon parser handling embedded newlines and escaped quotes.
 */
export function parseDelimitedText(input: string, delimiter: SheetDelimiter): string[][] {
  const text = stripBom(input);
  if (!text) return [];

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      if (i + 1 < text.length && text[i + 1] === '\n') {
        i += 1;
      }
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  // Push trailing row if non-empty or if the text didn't end cleanly on a newline
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export function detectDelimiter(text: string): SheetDelimiter {
  const clean = stripBom(text);
  const sampleLines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 20);
  if (sampleLines.length === 0) return ',';

  const candidates: SheetDelimiter[] = ['\t', ',', ';', '|'];
  let bestDelim: SheetDelimiter = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => {
      let count = 0;
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            i += 1;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === delim && !inQuotes) {
          count += 1;
        }
      }
      return count;
    });

    const total = counts.reduce((acc, c) => acc + c, 0);
    if (total === 0) continue;

    const first = counts[0];
    const matching = counts.filter((c) => c === first && c > 0).length;
    const avg = total / counts.length;
    // Prefer consistent column counts across lines, slightly favoring tabs for pasted spreadsheet ranges
    const bonus = delim === '\t' ? 0.25 : 0;
    const score = (matching / counts.length) * 100 + Math.min(avg, 20) + bonus;

    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }

  return bestDelim;
}

function isMarkdownSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = splitMarkdownRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

function splitMarkdownRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '\\' && i + 1 < trimmed.length && trimmed[i + 1] === '|') {
      current += '|';
      i += 1;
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

export function looksLikeMarkdownTable(text: string): boolean {
  const lines = stripBom(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return false;
  return lines[0].includes('|') && isMarkdownSeparatorLine(lines[1]);
}

export function parseMarkdownTable(text: string): string[][] {
  const lines = stripBom(text).split(/\r?\n/);
  const rows: string[][] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || !trimmed.includes('|')) {
      if (rows.length > 0) break;
      continue;
    }
    if (isMarkdownSeparatorLine(trimmed)) continue;
    rows.push(splitMarkdownRow(trimmed));
  }

  return rows;
}

export function looksLikeHtmlTable(text: string): boolean {
  return /<table[\s>]/i.test(text) && /<tr[\s>]/i.test(text);
}

export function parseHtmlTable(text: string): ParsedSheet[] {
  if (typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const tables = Array.from(doc.querySelectorAll('table'));
  if (tables.length === 0) return [];

  return tables.map((table, idx) => {
    const rawRows: string[][] = [];
    const trs = Array.from(table.querySelectorAll('tr'));
    for (const tr of trs) {
      const cells = Array.from(tr.querySelectorAll('th, td'));
      if (cells.length === 0) continue;
      const row: string[] = [];
      for (const cell of cells) {
        const val = (cell.textContent ?? '').replace(/\s+/g, ' ').trim();
        const colspan = Math.min(20, Math.max(1, parseInt(cell.getAttribute('colspan') ?? '1', 10) || 1));
        for (let c = 0; c < colspan; c++) {
          row.push(c === 0 ? val : '');
        }
      }
      rawRows.push(row);
    }
    const caption = table.querySelector('caption')?.textContent?.trim();
    return buildParsedSheet(caption || `Table ${idx + 1}`, rawRows);
  });
}

function delimiterToFormat(delim: SheetDelimiter): SheetSourceFormat {
  switch (delim) {
    case '\t':
      return 'tsv';
    case ';':
      return 'semicolon';
    case '|':
      return 'psv';
    case ',':
    default:
      return 'csv';
  }
}

export function getDelimiterLabel(delim: SheetDelimiter | null, format: SheetSourceFormat): string {
  if (format === 'xlsx') return 'Excel (.xlsx)';
  if (format === 'xls') return 'Excel (.xls)';
  if (format === 'ods') return 'OpenDocument (.ods)';
  if (format === 'markdown') return 'Markdown table';
  if (format === 'html') return 'HTML table';
  if (delim === '\t') return 'TSV (tab)';
  if (delim === ';') return 'CSV (semicolon)';
  if (delim === '|') return 'Pipe table';
  return 'CSV (comma)';
}

function countUnquotedDelimiter(line: string, delim: SheetDelimiter): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delim && !inQuotes) {
      count += 1;
    }
  }
  return count;
}

/**
 * Conservatively determines whether a file or pasted text should automatically open in
 * Sheet / Table mode. Returns false for normal prose, code, JSON, SRT/VTT, and Markdown docs.
 */
export function detectShouldUseSheetMode(text: string, fileName = ''): boolean {
  const lower = fileName.trim().toLowerCase();
  if (SPREADSHEET_BINARY_RE.test(lower)) return true;
  if (/\.(csv|tsv)$/i.test(lower)) return true;

  const clean = stripBom(text);
  const trimmed = clean.trim();
  if (!trimmed) return false;

  // Explicit table markup always triggers Sheet mode
  if (looksLikeHtmlTable(clean)) return true;
  if (looksLikeMarkdownTable(clean)) return true;

  // Explicit non-table extensions stay in Text mode
  if (/\.(md|markdown|py|ts|tsx|js|jsx|mjs|cjs|json|srt|vtt|log|rs|go|java|kt|swift|c|cpp|h|css|scss|sql|xml|ya?ml|toml|sh)$/i.test(lower)) {
    return false;
  }

  // Reject obvious JSON, subtitles, or code snippets
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return false;
  if (/\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}/.test(trimmed.slice(0, 1200))) return false;
  if (/(^|\n)\s*(import |export |function |const |let |var |class |def |from |return |#include|package |fn |pub fn )/m.test(trimmed.slice(0, 1500))) {
    return false;
  }
  if (/^\s*```/m.test(trimmed.slice(0, 1200))) return false;

  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 20);
  if (lines.length < 2) return false;

  // Strong signal: pasted spreadsheet rows separated by tabs
  const tabCounts = lines.map((l) => countUnquotedDelimiter(l, '\t'));
  const firstTab = tabCounts[0];
  if (firstTab >= 1 && tabCounts.filter((c) => c === firstTab).length / lines.length >= 0.8) {
    return true;
  }

  // Delimited CSV / semicolon / pipe require at least 3 consistent rows (or 2 rows with >= 3 cols)
  const otherDelims: SheetDelimiter[] = [',', ';', '|'];
  for (const delim of otherDelims) {
    // Avoid false positives on logical OR (||) or prose
    if (delim === '|' && lines.some((l) => l.includes('||'))) continue;

    const counts = lines.map((l) => countUnquotedDelimiter(l, delim));
    const first = counts[0];
    if (first < 1) continue;
    if (lines.length === 2 && first < 2) continue;

    const matchingRatio = counts.filter((c) => c === first).length / lines.length;
    if (matchingRatio < 0.85) continue;

    // Avoid prose paragraphs that happen to have the same number of commas per sentence
    const avgCellLen =
      lines.reduce((acc, l) => acc + l.length / (first + 1), 0) / lines.length;
    if (avgCellLen > 45) continue;

    const sentenceEndingLines = lines.filter((l) => /\.\s*$/.test(l.trim())).length;
    if (delim === ',' && sentenceEndingLines / lines.length >= 0.6) continue;

    return true;
  }

  return false;
}

export function detectTextContentLabel(text: string, fileName = ''): {
  kind: 'code' | 'markdown' | 'srt' | 'json' | 'script' | 'text';
  label: string;
} {
  const lower = fileName.trim().toLowerCase();
  const sample = text.slice(0, 4000);

  if (/\.(srt|vtt)$/i.test(lower) || /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}/.test(sample)) {
    return { kind: 'srt', label: 'Subtitles (SRT/VTT)' };
  }
  if (/\.json$/i.test(lower) || (/^\s*[{\[]/.test(sample) && /[}\]]\s*$/.test(text.trim()))) {
    return { kind: 'json', label: 'JSON / Data' };
  }
  if (
    /\.(py|ts|tsx|js|jsx|mjs|cjs|rs|go|java|kt|swift|c|cpp|h|css|scss|sql|sh|html|htm|xml|ya?ml|toml)$/i.test(lower) ||
    /```[\s\S]*```/.test(sample) ||
    /(^|\n)\s*(import |export |function |const |class |def |pub fn |#include|SELECT |CREATE TABLE )/m.test(sample)
  ) {
    return { kind: 'code', label: 'Code / Technical' };
  }
  if (/\.(md|markdown)$/i.test(lower) || /^#{1,3}\s+\S/m.test(sample)) {
    return { kind: 'markdown', label: 'Markdown' };
  }
  if (/^(INT\.|EXT\.|NARRATOR:|SPEAKER\s+\d+:|[A-Z][A-Z0-9 _]{2,20}:)/m.test(sample)) {
    return { kind: 'script', label: 'Script / Dialogue' };
  }
  return { kind: 'text', label: 'Plain text' };
}

export function parseTableText(
  text: string,
  fileName = '',
  delimiterOverride?: SheetDelimiter
): ParsedWorkbook {
  const clean = stripBom(text);
  const sheetBase = fileName.trim()
    ? fileName.trim().replace(/\.[a-z0-9]+$/i, '').slice(0, 31) || 'Sheet 1'
    : 'Sheet 1';

  if (!clean.trim()) {
    return {
      fileName: fileName.trim(),
      format: 'csv',
      detectedDelimiter: ',',
      sheets: [],
      rawTextPreview: '',
    };
  }

  if (!delimiterOverride && looksLikeHtmlTable(clean)) {
    const sheets = parseHtmlTable(clean);
    if (sheets.length > 0 && sheets.some((s) => s.rows.length > 0)) {
      return {
        fileName: fileName.trim(),
        format: 'html',
        detectedDelimiter: null,
        sheets,
        rawTextPreview: clean,
      };
    }
  }

  if (!delimiterOverride && looksLikeMarkdownTable(clean)) {
    const rows = parseMarkdownTable(clean);
    if (rows.length > 0) {
      return {
        fileName: fileName.trim(),
        format: 'markdown',
        detectedDelimiter: null,
        sheets: [buildParsedSheet(sheetBase, rows)],
        rawTextPreview: clean,
      };
    }
  }

  const ext = fileName.trim().toLowerCase();
  const inferredDelim: SheetDelimiter =
    delimiterOverride ??
    (ext.endsWith('.tsv') ? '\t' : detectDelimiter(clean));
  const rows = parseDelimitedText(clean, inferredDelim);

  return {
    fileName: fileName.trim(),
    format: delimiterToFormat(inferredDelim),
    detectedDelimiter: inferredDelim,
    sheets: rows.length > 0 ? [buildParsedSheet(sheetBase, rows)] : [],
    rawTextPreview: clean,
  };
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedWorkbook> {
  const buffer = await file.arrayBuffer();
  const name = file.name;
  const lower = name.toLowerCase();

  if (SPREADSHEET_BINARY_RE.test(lower)) {
    const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array', cellDates: false });
    const sheets: ParsedSheet[] = workbook.SheetNames.map((sheetName) => {
      const ws = workbook.Sheets[sheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        raw: false,
        defval: '',
      });
      const stringRows = matrix.map((row) =>
        Array.isArray(row) ? row.map((cell) => (cell === null || cell === undefined ? '' : String(cell))) : []
      );
      return buildParsedSheet(sheetName, stringRows);
    });

    const format: SheetSourceFormat = lower.endsWith('.ods')
      ? 'ods'
      : lower.endsWith('.xls')
      ? 'xls'
      : 'xlsx';

    return {
      fileName: name,
      format,
      detectedDelimiter: null,
      sheets,
    };
  }

  const decoded = decodeBytesAuto(new Uint8Array(buffer)).text;
  return parseTableText(decoded, name);
}

export function getExcelColumnLetter(index: number): string {
  let col = index;
  let label = '';
  while (col >= 0) {
    label = String.fromCharCode((col % 26) + 65) + label;
    col = Math.floor(col / 26) - 1;
  }
  return label;
}

export function findDuplicateHeaders(headers: string[]): string[] {
  const counts = new Map<string, number>();
  for (const h of headers) {
    const key = h.trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const dupes: string[] = [];
  counts.forEach((count, key) => {
    if (count > 1) dupes.push(key);
  });
  return dupes;
}

function makeUniqueHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((raw, idx) => {
    const base = raw.trim() || `Column ${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

function detectNumericColumns(rows: string[][], colCount: number): boolean[] {
  const flags: boolean[] = [];
  for (let c = 0; c < colCount; c++) {
    let nonEmpty = 0;
    let numeric = 0;
    for (let r = 0; r < Math.min(rows.length, 200); r++) {
      const raw = (rows[r][c] ?? '').trim();
      if (!raw) continue;
      nonEmpty += 1;
      const cleaned = raw.replace(/[$,€£¥₹%\s,]/g, '');
      if (cleaned !== '' && !Number.isNaN(Number(cleaned)) && /^[-+]?\d*\.?\d+$/.test(cleaned)) {
        numeric += 1;
      }
    }
    flags.push(nonEmpty > 0 && numeric / nonEmpty >= 0.75);
  }
  return flags;
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatCsv(headers: string[] | null, rows: string[][]): string {
  const lines: string[] = [];
  if (headers) {
    lines.push(headers.map(escapeCsvCell).join(','));
  }
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\n');
}

function escapeTsvCell(value: string): string {
  if (/[\t\r\n"]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatTsv(headers: string[] | null, rows: string[][]): string {
  const lines: string[] = [];
  if (headers) {
    lines.push(headers.map(escapeTsvCell).join('\t'));
  }
  for (const row of rows) {
    lines.push(row.map(escapeTsvCell).join('\t'));
  }
  return lines.join('\n');
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function formatMarkdownTable(headers: string[] | null, rows: string[][], colCount: number): string {
  const effectiveHeaders =
    headers ?? Array.from({ length: colCount }, (_, i) => getExcelColumnLetter(i));
  const sep = effectiveHeaders.map(() => '---');
  const lines = [
    `| ${effectiveHeaders.map(escapeMarkdownCell).join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
  ];
  for (const row of rows) {
    lines.push(`| ${row.map(escapeMarkdownCell).join(' | ')} |`);
  }
  return lines.join('\n');
}

function formatJsonRows(headers: string[] | null, rows: string[][], colCount: number): string {
  const keys = makeUniqueHeaders(
    headers ?? Array.from({ length: colCount }, (_, i) => `col_${i + 1}`)
  );
  const objects = rows.map((row) => {
    const obj: Record<string, string> = {};
    for (let c = 0; c < keys.length; c++) {
      obj[keys[c]] = row[c] ?? '';
    }
    return obj;
  });
  return JSON.stringify(objects, null, 2);
}

export function formatSheetChunk(
  headers: string[] | null,
  dataRows: string[][],
  format: SheetOutputFormat,
  colCount: number
): string {
  if (format === 'tsv') return formatTsv(headers, dataRows);
  if (format === 'markdown') return formatMarkdownTable(headers, dataRows, colCount);
  if (format === 'json') return formatJsonRows(headers, dataRows, colCount);
  // Both 'csv' and 'xlsx' display CSV text in the copy/preview panel
  return formatCsv(headers, dataRows);
}

function measureLimit(text: string, unit: SheetLimitUnit): number {
  return unit === 'bytes' ? getUtf8ByteLength(text) : text.length;
}

function hashRowsCanonical(rows: string[][]): string {
  // Length-prefixed cell serialization guarantees zero delimiter collisions
  let payload = '';
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    payload += `${row.length}:`;
    for (let c = 0; c < row.length; c++) {
      const cell = row[c] ?? '';
      payload += `${cell.length}:${cell};`;
    }
    payload += '\n';
  }
  return computeChecksum(payload);
}

export function formatSheetPartLabel(
  pattern: string,
  partNum: number,
  total: number,
  sheetName: string,
  groupValue?: string
): string {
  const raw = pattern.trim() || 'Part';
  if (/\{(sheet|group|n|total)\}/.test(raw)) {
    return raw
      .replaceAll('{sheet}', sheetName)
      .replaceAll('{group}', groupValue ?? '')
      .replaceAll('{n}', String(partNum))
      .replaceAll('{total}', String(total));
  }
  if (groupValue !== undefined) {
    return `${raw} ${partNum}/${total} · ${groupValue}`;
  }
  return `${raw} ${partNum}/${total}`;
}

function sanitizeSheetName(raw: string, fallbackIndex: number, used: Set<string>): string {
  let clean = raw
    .replace(/\//g, '-')
    .replace(/[\\?*[\]:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) clean = `Part ${fallbackIndex}`;
  clean = clean.slice(0, 31).trim();

  let candidate = clean;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    const tag = ` (${suffix})`;
    candidate = `${clean.slice(0, 31 - tag.length)}${tag}`;
    suffix += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export function buildXlsxBlobFromChunks(chunks: SheetSplitChunk[], includeHeaders: boolean): Blob {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  chunks.forEach((chunk, idx) => {
    const matrix =
      includeHeaders && chunk.hasRepeatedHeader && chunk.headers.length > 0
        ? [chunk.headers, ...chunk.dataRows]
        : chunk.dataRows;
    const ws = XLSX.utils.aoa_to_sheet(matrix);
    const name = sanitizeSheetName(
      chunk.groupValue !== undefined ? chunk.groupValue : chunk.label,
      idx + 1,
      usedNames
    );
    XLSX.utils.book_append_sheet(wb, ws, name);
  });

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function buildSingleXlsxBlob(chunk: SheetSplitChunk, includeHeader: boolean): Blob {
  return buildXlsxBlobFromChunks([chunk], includeHeader);
}

export function getOutputExtension(format: SheetOutputFormat): string {
  switch (format) {
    case 'tsv':
      return '.tsv';
    case 'markdown':
      return '.md';
    case 'json':
      return '.json';
    case 'xlsx':
      return '.xlsx';
    case 'csv':
    default:
      return '.csv';
  }
}

export function getOutputMimeType(format: SheetOutputFormat): string {
  switch (format) {
    case 'tsv':
      return 'text/tab-separated-values;charset=utf-8';
    case 'markdown':
      return 'text/markdown;charset=utf-8';
    case 'json':
      return 'application/json;charset=utf-8';
    case 'csv':
    default:
      return 'text/csv;charset=utf-8';
  }
}

export function projectRow(row: string[], colIndices: number[]): string[] {
  return colIndices.map((idx) => row[idx] ?? '');
}

export function extractSheetHeaderAndBody(
  sheet: ParsedSheet,
  options: Pick<SheetSplitOptions, 'hasHeader' | 'headerRowIndex' | 'skipBlankRows' | 'includedColumns'>
): {
  headers: string[];
  bodyRows: string[][];
  skippedBlankRows: number;
  activeColIndices: number[];
  rawHeaders: string[];
  duplicateHeaders: string[];
  numericColumns: boolean[];
} {
  const allCols = Array.from({ length: sheet.colCount }, (_, i) => i);
  const activeColIndices =
    options.includedColumns.length > 0
      ? options.includedColumns.filter((i) => i >= 0 && i < sheet.colCount)
      : allCols;
  const safeCols = activeColIndices.length > 0 ? activeColIndices : allCols;

  const clampedHeaderIdx = Math.min(
    Math.max(0, options.headerRowIndex),
    Math.max(0, sheet.rows.length - 1)
  );

  const rawHeaders =
    options.hasHeader && sheet.rows.length > 0
      ? sheet.rows[clampedHeaderIdx].map((cell, i) => cell || getExcelColumnLetter(i))
      : allCols.map((i) => getExcelColumnLetter(i));

  const headers = projectRow(rawHeaders, safeCols);

  const rawBody = options.hasHeader ? sheet.rows.slice(clampedHeaderIdx + 1) : sheet.rows;
  let skippedBlankRows = 0;
  const bodyRows: string[][] = [];

  for (const row of rawBody) {
    if (options.skipBlankRows && isRowBlank(row)) {
      skippedBlankRows += 1;
      continue;
    }
    bodyRows.push(projectRow(row, safeCols));
  }

  return {
    headers,
    bodyRows,
    skippedBlankRows,
    activeColIndices: safeCols,
    rawHeaders,
    duplicateHeaders: options.hasHeader ? findDuplicateHeaders(headers) : [],
    numericColumns: detectNumericColumns(bodyRows, headers.length),
  };
}

interface RawSheetPartition {
  sheetName: string;
  headers: string[];
  rows: string[][];
  groupValue?: string;
}

export function splitWorkbook(
  workbook: ParsedWorkbook | null,
  activeSheetIndex: number,
  options: SheetSplitOptions
): SheetSplitResult {
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

  if (!workbook || workbook.sheets.length === 0) {
    return {
      chunks: [],
      isLossless: true,
      originalDataRows: 0,
      reconstructedDataRows: 0,
      skippedBlankRows: 0,
      originalCellCount: 0,
      reconstructedCellCount: 0,
      originalChecksum: hashRowsCanonical([]),
      reconstructedChecksum: hashRowsCanonical([]),
      overLimitCount: 0,
      headers: [],
      duplicateHeaders: [],
      numericColumns: [],
      elapsedMs: 0,
    };
  }

  const safeSheetIdx = Math.min(Math.max(0, activeSheetIndex), workbook.sheets.length - 1);
  const activeSheet = workbook.sheets[safeSheetIdx];

  const extractedActive = extractSheetHeaderAndBody(activeSheet, options);

  const partitions: RawSheetPartition[] = [];
  let expectedRowsForCheck: string[][] = [];
  let skippedBlankRows = extractedActive.skippedBlankRows;

  if (options.mode === 'sheet' && workbook.sheets.length > 0) {
    for (const sheet of workbook.sheets) {
      // For multi-sheet mode, apply header/blank settings per sheet, keeping all sheet columns
      const extracted = extractSheetHeaderAndBody(sheet, {
        ...options,
        includedColumns: sheet.name === activeSheet.name ? options.includedColumns : [],
      });
      expectedRowsForCheck = expectedRowsForCheck.concat(extracted.bodyRows);
      partitions.push({
        sheetName: sheet.name,
        headers: extracted.headers,
        rows: extracted.bodyRows,
      });
    }
    skippedBlankRows = workbook.sheets.reduce((acc, sheet) => {
      if (!options.skipBlankRows) return acc;
      const start = options.hasHeader ? Math.min(options.headerRowIndex + 1, sheet.rows.length) : 0;
      return acc + sheet.rows.slice(start).filter(isRowBlank).length;
    }, 0);
  } else {
    const { headers, bodyRows } = extractedActive;
    expectedRowsForCheck = bodyRows;

    if (bodyRows.length > 0) {
      if (options.mode === 'rows') {
        const size = Math.max(1, Math.floor(options.rowsPerPart || 50));
        for (let i = 0; i < bodyRows.length; i += size) {
          partitions.push({
            sheetName: activeSheet.name,
            headers,
            rows: bodyRows.slice(i, i + size),
          });
        }
      } else if (options.mode === 'equal') {
        const target = Math.min(50, Math.max(2, Math.floor(options.equalParts || 2)));
        const count = Math.min(target, bodyRows.length);
        const base = Math.floor(bodyRows.length / count);
        let remainder = bodyRows.length % count;
        let cursor = 0;
        for (let p = 0; p < count; p++) {
          const take = base + (remainder > 0 ? 1 : 0);
          if (remainder > 0) remainder -= 1;
          if (take > 0) {
            partitions.push({
              sheetName: activeSheet.name,
              headers,
              rows: bodyRows.slice(cursor, cursor + take),
            });
            cursor += take;
          }
        }
      } else if (options.mode === 'group') {
        const colIdx = Math.min(
          Math.max(0, options.groupByColumn),
          Math.max(0, headers.length - 1)
        );
        const groups = new Map<string, string[][]>();
        for (const row of bodyRows) {
          const key = (row[colIdx] ?? '').trim() || '(blank)';
          const existing = groups.get(key);
          if (existing) {
            existing.push(row);
          } else {
            groups.set(key, [row]);
          }
        }
        groups.forEach((rows, groupValue) => {
          partitions.push({
            sheetName: activeSheet.name,
            headers,
            rows,
            groupValue,
          });
        });
      } else if (options.mode === 'limit') {
        const maxLimit = Math.max(100, Math.floor(options.maxLimit || 25000));
        let buffer: string[][] = [];

        for (let r = 0; r < bodyRows.length; r++) {
          const nextRow = bodyRows[r];
          const candidateRows = [...buffer, nextRow];
          const headerForMeasure =
            options.hasHeader && (options.repeatHeader || partitions.length === 0) ? headers : null;
          const formatted = formatSheetChunk(
            headerForMeasure,
            candidateRows,
            options.outputFormat,
            headers.length
          );
          const measured = measureLimit(formatted, options.limitUnit);

          if (buffer.length > 0 && measured > maxLimit) {
            partitions.push({
              sheetName: activeSheet.name,
              headers,
              rows: buffer,
            });
            buffer = [nextRow];
          } else {
            buffer = candidateRows;
          }
        }

        if (buffer.length > 0) {
          partitions.push({
            sheetName: activeSheet.name,
            headers,
            rows: buffer,
          });
        }
      } else {
        partitions.push({
          sheetName: activeSheet.name,
          headers,
          rows: bodyRows,
        });
      }
    }
  }

  const total = partitions.length;
  const maxLimit = Math.max(100, Math.floor(options.maxLimit || 25000));
  let reconstructedRows: string[][] = [];
  let overLimitCount = 0;

  const chunks: SheetSplitChunk[] = partitions.map((part, idx) => {
    const partNum = idx + 1;
    const includeHeaderInPart =
      options.hasHeader && (options.repeatHeader || partNum === 1 || options.mode === 'sheet');
    const formattedText = formatSheetChunk(
      includeHeaderInPart ? part.headers : null,
      part.rows,
      options.outputFormat,
      part.headers.length
    );
    const charCount = formattedText.length;
    const byteCount = getUtf8ByteLength(formattedText);
    const measured = options.limitUnit === 'bytes' ? byteCount : charCount;
    const isOverLimit = options.mode === 'limit' && measured > maxLimit;
    if (isOverLimit) overLimitCount += 1;

    reconstructedRows = reconstructedRows.concat(part.rows);

    const label =
      options.mode === 'sheet'
        ? part.sheetName
        : formatSheetPartLabel(
            options.partNamePattern,
            partNum,
            total,
            part.sheetName,
            part.groupValue
          );

    return {
      index: partNum,
      total,
      label,
      sheetName: part.sheetName,
      groupValue: part.groupValue,
      headers: part.headers,
      dataRows: part.rows,
      hasRepeatedHeader: includeHeaderInPart,
      rowCount: part.rows.length,
      colCount: part.headers.length,
      charCount,
      byteCount,
      isOverLimit,
      formattedText,
    };
  });

  // For 'group' mode rows are reordered by group value, so verify multiset equality via sorted canonical rows
  const canonicalOriginal =
    options.mode === 'group'
      ? [...expectedRowsForCheck].sort((a, b) => a.join('\u0001').localeCompare(b.join('\u0001')))
      : expectedRowsForCheck;
  const canonicalReconstructed =
    options.mode === 'group'
      ? [...reconstructedRows].sort((a, b) => a.join('\u0001').localeCompare(b.join('\u0001')))
      : reconstructedRows;

  const originalChecksum = hashRowsCanonical(canonicalOriginal);
  const reconstructedChecksum = hashRowsCanonical(canonicalReconstructed);
  const originalCellCount = expectedRowsForCheck.reduce((acc, r) => acc + r.length, 0);
  const reconstructedCellCount = reconstructedRows.reduce((acc, r) => acc + r.length, 0);
  const elapsedMs =
    (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime;

  return {
    chunks,
    isLossless:
      expectedRowsForCheck.length === reconstructedRows.length &&
      originalCellCount === reconstructedCellCount &&
      originalChecksum === reconstructedChecksum,
    originalDataRows: expectedRowsForCheck.length,
    reconstructedDataRows: reconstructedRows.length,
    skippedBlankRows,
    originalCellCount,
    reconstructedCellCount,
    originalChecksum,
    reconstructedChecksum,
    overLimitCount,
    headers: extractedActive.headers,
    duplicateHeaders: extractedActive.duplicateHeaders,
    numericColumns: extractedActive.numericColumns,
    elapsedMs,
  };
}
