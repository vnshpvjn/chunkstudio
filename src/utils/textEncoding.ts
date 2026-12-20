export type SupportedEncoding =
  | 'utf-8'
  | 'utf-16le'
  | 'utf-16be'
  | 'iso-2022-jp'
  | 'shift_jis'
  | 'euc-jp'
  | 'gb18030'
  | 'big5'
  | 'euc-kr'
  | 'iscii-91'
  | 'windows-1256'
  | 'windows-1255'
  | 'windows-1251'
  | 'windows-1253'
  | 'windows-874'
  | 'windows-1252'
  | 'iso-8859-1'
  | 'ascii';

export interface DecodedTextResult {
  text: string;
  encoding: SupportedEncoding;
}

// ISCII-91 base code offsets for the 9 major Indic Abugida scripts
const ISCII_SCRIPT_OFFSETS: Record<number, number> = {
  0x40: 0x0900, // default (Devanagari)
  0x42: 0x0900, // Devanagari (Hindi, Marathi, Sanskrit)
  0x43: 0x0980, // Bengali
  0x44: 0x0b80, // Tamil
  0x45: 0x0c00, // Telugu
  0x46: 0x0980, // Assamese
  0x47: 0x0b00, // Oriya
  0x48: 0x0c80, // Kannada
  0x49: 0x0d00, // Malayalam
  0x4a: 0x0a80, // Gujarati
  0x4b: 0x0a00, // Gurmukhi (Punjabi)
};

// ISCII-91 (0xA0..0xEA) -> Unicode offset inside each Indic script block (0x000..0x07F)
const ISCII_TO_UNICODE_OFFSET: Record<number, number> = {
  0xa1: 0x01, 0xa2: 0x02, 0xa3: 0x03, // chandrabindu, anusvara, visarga
  0xa4: 0x05, 0xa5: 0x06, 0xa6: 0x07, 0xa7: 0x08, 0xa8: 0x09, 0xa9: 0x0a,
  0xaa: 0x0f, 0xab: 0x10, 0xac: 0x0d, 0xad: 0x12, 0xae: 0x13, 0xaf: 0x14,
  0xb0: 0x11, 0xb1: 0x0e, 0xb2: 0x0b,
  0xb3: 0x15, 0xb4: 0x16, 0xb5: 0x17, 0xb6: 0x18, 0xb7: 0x19,
  0xb8: 0x1a, 0xb9: 0x1b, 0xba: 0x1c, 0xbb: 0x1d, 0xbc: 0x1e,
  0xbd: 0x1f, 0xbe: 0x20, 0xbf: 0x21, 0xc0: 0x22, 0xc1: 0x23,
  0xc2: 0x24, 0xc3: 0x25, 0xc4: 0x26, 0xc5: 0x27, 0xc6: 0x28, 0xc7: 0x29,
  0xc8: 0x2a, 0xc9: 0x2b, 0xca: 0x2c, 0xcb: 0x2d, 0xcc: 0x2e,
  0xcd: 0x2f, 0xce: 0x5f, 0xcf: 0x30, 0xd0: 0x31, 0xd1: 0x32,
  0xd2: 0x33, 0xd3: 0x34, 0xd4: 0x35, 0xd5: 0x36, 0xd6: 0x37,
  0xd7: 0x38, 0xd8: 0x39,
  0xda: 0x3e, 0xdb: 0x3f, 0xdc: 0x40, 0xdd: 0x41, 0xde: 0x42, 0xdf: 0x43,
  0xe0: 0x47, 0xe1: 0x48, 0xe2: 0x45, 0xe3: 0x4a, 0xe4: 0x4b, 0xe5: 0x4c,
  0xe6: 0x49, 0xe7: 0x46, 0xe8: 0x4d, 0xe9: 0x3c, // virama, nukta
  0xea: 0x64, // danda (mapped to U+0964 below)
  0xf1: 0x66, 0xf2: 0x67, 0xf3: 0x68, 0xf4: 0x69, 0xf5: 0x6a,
  0xf6: 0x6b, 0xf7: 0x6c, 0xf8: 0x6d, 0xf9: 0x6e, 0xfa: 0x6f,
};

function hasExplicitIsciiAtr(bytes: Uint8Array): boolean {
  for (let i = 0; i < bytes.length - 1; i++) {
    if (bytes[i] === 0xef && bytes[i + 1] in ISCII_SCRIPT_OFFSETS) {
      return true;
    }
  }
  return false;
}

function decodeIscii91(bytes: Uint8Array): string {
  let scriptBase = 0x0900;
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0xef && i + 1 < bytes.length) {
      const next = bytes[i + 1];
      if (next in ISCII_SCRIPT_OFFSETS) {
        scriptBase = ISCII_SCRIPT_OFFSETS[next];
        i++;
        continue;
      }
    }
    if (b < 0x80) {
      out += String.fromCharCode(b);
    } else if (b === 0xea) {
      out += '\u0964'; // Devanagari danda
    } else if (b === 0xf0 && i + 1 < bytes.length && bytes[i + 1] === 0xb8) {
      out += '\u0950'; // Om
      i++;
    } else if (b in ISCII_TO_UNICODE_OFFSET) {
      out += String.fromCharCode(scriptBase + ISCII_TO_UNICODE_OFFSET[b]);
    } else if (b === 0xa0) {
      out += '\u00a0';
    } else {
      out += String.fromCharCode(b);
    }
  }
  return out;
}

function tryDecodeFatal(bytes: Uint8Array, encoding: string): string | null {
  try {
    const decoder = new TextDecoder(encoding, { fatal: true });
    return decoder.decode(bytes);
  } catch {
    return null;
  }
}

function tryDecodeLenient(bytes: Uint8Array, encoding: string): string | null {
  try {
    const decoder = new TextDecoder(encoding, { fatal: false });
    return decoder.decode(bytes);
  } catch {
    return null;
  }
}

function hasIso2022JpEscape(bytes: Uint8Array): boolean {
  for (let i = 0; i < bytes.length - 2; i++) {
    if (bytes[i] === 0x1b) {
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      if ((b1 === 0x24 && (b2 === 0x42 || b2 === 0x40)) || (b1 === 0x28 && (b2 === 0x42 || b2 === 0x4a || b2 === 0x49))) {
        return true;
      }
    }
  }
  return false;
}

function detectBomlessUtf16(bytes: Uint8Array): 'utf-16le' | 'utf-16be' | null {
  if (bytes.length < 4 || bytes.length % 2 !== 0) return null;
  const sampleLen = Math.min(bytes.length, 4096);
  let evenNulls = 0;
  let oddNulls = 0;
  const pairs = sampleLen / 2;
  for (let i = 0; i < sampleLen; i += 2) {
    if (bytes[i] === 0) evenNulls++;
    if (bytes[i + 1] === 0) oddNulls++;
  }
  if (oddNulls / pairs >= 0.3 && evenNulls / pairs < 0.05) return 'utf-16le';
  if (evenNulls / pairs >= 0.3 && oddNulls / pairs < 0.05) return 'utf-16be';
  return null;
}

function scoreCjkCandidate(text: string, encoding: 'shift_jis' | 'euc-jp' | 'gb18030' | 'big5' | 'euc-kr'): number {
  let score = 0;
  let nativeScriptHits = 0;
  let hangulHits = 0;
  let cjkHits = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if ((c >= 0x00 && c <= 0x08) || (c >= 0x0e && c <= 0x1f)) {
      score -= 10;
    } else if (c >= 0xe000 && c <= 0xf8ff) {
      score -= 25; // PUA strongly signals mis-decoded single-byte text (e.g., Thai/Arabic/Cyrillic)
    } else if (c >= 0x4e00 && c <= 0x9fff) {
      cjkHits++;
      score += encoding === 'gb18030' || encoding === 'big5' ? 4 : 2;
      nativeScriptHits++;
    } else if (c >= 0x3000 && c <= 0x303f) {
      score += 4; // CJK punctuation
    } else if (c >= 0xff01 && c <= 0xff60) {
      score += 3; // fullwidth punctuation
    } else if (c >= 0x3040 && c <= 0x30ff) {
      // Hiragana & Katakana
      if (encoding === 'shift_jis' || encoding === 'euc-jp') {
        score += 5;
        nativeScriptHits++;
      } else {
        score -= 20;
      }
    } else if (c >= 0xac00 && c <= 0xd7af) {
      // Hangul syllables
      hangulHits++;
      if (encoding === 'euc-kr') {
        score += 4;
        nativeScriptHits++;
      } else {
        score -= 3;
      }
    } else if (c >= 0xff61 && c <= 0xff9f) {
      // Halfwidth Katakana often falsely matches raw single-byte Cyrillic/Arabic/Latin
      score -= 1;
    } else if (c === 0xfffd) {
      score -= 8;
    }
  }
  // Mixed random Hangul + Hanja without real Korean structure is usually mis-decoded GBK/Big5
  if (encoding === 'euc-kr' && hangulHits > 0 && cjkHits > 0 && cjkHits >= hangulHits) {
    score -= cjkHits * 3;
  }
  return nativeScriptHits > 0 ? score : -999999;
}

function detectSingleByteEncoding(bytes: Uint8Array): SupportedEncoding {
  let highBytes = 0;
  let maxRun = 0;
  let currentRun = 0;
  let upperOrHigh = 0;
  let hebrewBand = 0;
  let arabicHints = 0;
  let thaiBand = 0;
  let latinPunct = 0;
  let greekHits = 0;
  let cyrillicHits = 0;

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 0x80) {
      highBytes++;
      currentRun++;
      if (currentRun > maxRun) maxRun = currentRun;
      if (b >= 0xc0) upperOrHigh++;
      if (b >= 0xe0 && b <= 0xfa) hebrewBand++;
      if (b === 0xa1 || b === 0xba || b === 0xbf || b === 0xc7 || b === 0xe1 || b === 0xe3 || b === 0xe6 || b === 0xed) {
        arabicHints++;
      }
      if (b >= 0xa1 && b <= 0xf9) thaiBand++;
      if (b === 0x80 || (b >= 0x91 && b <= 0x97)) latinPunct++;
      if (b === 0xdc || b === 0xdd || b === 0xde || b === 0xdf || b === 0xfc || b === 0xfd || b === 0xfe) {
        greekHits++;
      }
      if (b === 0xee || b === 0xe5 || b === 0xe0 || b === 0xe8 || b === 0xed || b === 0xf2 || b === 0xf0 || b === 0xf1) {
        cyrillicHits++;
      }
      // Arabic definite article "ال" (0xC7 0xE1)
      if (b === 0xc7 && i + 1 < bytes.length && bytes[i + 1] === 0xe1) {
        arabicHints += 4;
      }
    } else {
      currentRun = 0;
    }
  }

  if (highBytes === 0) return 'ascii';

  // Western European / Latin-1 / Windows-1252 typically has short accented runs
  if (maxRun <= 2 || highBytes / Math.max(1, bytes.length) < 0.12) {
    return latinPunct > 0 ? 'windows-1252' : 'iso-8859-1';
  }

  // Dense high bytes: compare major single-byte script families
  if (hebrewBand / Math.max(1, upperOrHigh) > 0.92 && upperOrHigh > 3 && arabicHints < hebrewBand) {
    // Check if there are Cyrillic-only/Greek-only clues; Hebrew prose stays strictly in 0xE0..0xFA
    const hasNonHebrewLetters = bytes.some((b) => b >= 0xc0 && b <= 0xdf);
    if (!hasNonHebrewLetters) return 'windows-1255';
  }

  const arabicRatio = arabicHints / Math.max(1, highBytes);
  if (arabicRatio > 0.42 && bytes.some((b) => b === 0xc7 || b === 0xa1 || b === 0xbf || b === 0xba)) {
    return 'windows-1256';
  }

  if (
    thaiBand / Math.max(1, highBytes) >= 0.9 &&
    bytes.some((b) => b >= 0xa1 && b <= 0xce) &&
    bytes.some((b) => (b >= 0xd0 && b <= 0xda) || (b >= 0xe0 && b <= 0xec)) &&
    !bytes.some((b) => (b >= 0xdb && b <= 0xde) || b >= 0xfc)
  ) {
    return 'windows-874';
  }

  if (greekHits > 0 && greekHits / Math.max(1, highBytes) >= 0.08 && cyrillicHits / Math.max(1, highBytes) < 0.45) {
    return 'windows-1253';
  }

  if (cyrillicHits / Math.max(1, highBytes) >= 0.35) {
    return 'windows-1251';
  }

  if (greekHits > 0) {
    return 'windows-1253';
  }

  return 'windows-1252';
}

export function decodeBytesAuto(bytes: Uint8Array): DecodedTextResult {
  if (bytes.length === 0) return { text: '', encoding: 'utf-8' };

  // 1. Explicit Byte Order Marks
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes), encoding: 'utf-8' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes), encoding: 'utf-16le' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes), encoding: 'utf-16be' };
  }

  // 2. ISO-2022-JP escape sequences
  if (hasIso2022JpEscape(bytes)) {
    const decoded = tryDecodeLenient(bytes, 'iso-2022-jp');
    if (decoded !== null) return { text: decoded, encoding: 'iso-2022-jp' };
  }

  // 3. BOM-less UTF-16 heuristic
  const bomless = detectBomlessUtf16(bytes);
  if (bomless) {
    const decoded = tryDecodeLenient(bytes, bomless);
    if (decoded !== null) return { text: decoded, encoding: bomless };
  }

  // 4. Strict UTF-8 (covers ASCII + all modern Unicode losslessly)
  const utf8 = tryDecodeFatal(bytes, 'utf-8');
  if (utf8 !== null) {
    return { text: utf8, encoding: bytes.every((b) => b < 0x80) ? 'ascii' : 'utf-8' };
  }

  // 5. Explicit ISCII-91 (Indic Abugida scripts with ATR 0xEF script switches)
  if (hasExplicitIsciiAtr(bytes)) {
    return { text: decodeIscii91(bytes), encoding: 'iscii-91' };
  }

  // 6. Legacy multibyte CJK encodings (GBK/GB18030, Big5, Shift JIS, EUC-JP, EUC-KR)
  const cjkCandidates: Array<'shift_jis' | 'euc-jp' | 'gb18030' | 'big5' | 'euc-kr'> = [
    'shift_jis',
    'euc-kr',
    'euc-jp',
    'gb18030',
    'big5',
  ];
  let bestCjk: DecodedTextResult | null = null;
  let bestScore = 2; // require genuine multi-char native script signal

  for (const enc of cjkCandidates) {
    const decoded = tryDecodeFatal(bytes, enc);
    if (decoded === null) continue;
    const score = scoreCjkCandidate(decoded, enc);
    if (score > bestScore) {
      bestScore = score;
      bestCjk = { text: decoded, encoding: enc };
    }
  }
  if (bestCjk) return bestCjk;

  // 7. Single-byte legacy encodings (Latin-1/Windows-1252, Cyrillic, Greek, Arabic, Hebrew, Thai)
  const sbEnc = detectSingleByteEncoding(bytes);
  const decoded = tryDecodeLenient(bytes, sbEnc) ?? new TextDecoder('utf-8').decode(bytes);
  return { text: decoded, encoding: sbEnc };
}

export function encodeText(text: string, encoding: 'utf-8' | 'utf-16le' | 'utf-16be' | 'latin1' | 'ascii' = 'utf-8'): Uint8Array {
  if (encoding === 'utf-8') {
    return new TextEncoder().encode(text);
  }
  if (encoding === 'utf-16le' || encoding === 'utf-16be') {
    const out = new Uint8Array(text.length * 2);
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (encoding === 'utf-16le') {
        out[i * 2] = code & 0xff;
        out[i * 2 + 1] = code >> 8;
      } else {
        out[i * 2] = code >> 8;
        out[i * 2 + 1] = code & 0xff;
      }
    }
    return out;
  }
  const out = new Uint8Array(text.length);
  const max = encoding === 'ascii' ? 0x7f : 0xff;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    out[i] = code <= max ? code : 0x3f; // '?' for unrepresentable chars
  }
  return out;
}
