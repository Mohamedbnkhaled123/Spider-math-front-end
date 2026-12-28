import { stripUnicodeBidiControls } from '../math-formula/math-formula-sanitizer.util';

/**
 * Extracts a clean, layout-preserving digital text layer from a loaded `pdf.js` page
 * so AI extraction receives exact lossless digits, negative signs, sets, and MCQ badge
 * letters alongside the page image — while automatically returning `null` for scanned
 * (image-only) PDFs or PDFs with broken/unmapped custom font encodings.
 */

export interface IPdfTextContentItemLike {
  readonly str?: unknown;
  readonly transform?: readonly number[];
  readonly width?: unknown;
  readonly height?: unknown;
}

export interface IPdfPageTextLike {
  getTextContent(): Promise<{ items?: readonly IPdfTextContentItemLike[] }>;
}

export interface IPdfDocTextLike {
  getPage(pageNum: number): Promise<IPdfPageTextLike>;
}

interface PositionedSpan {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface VisualLine {
  y: number;
  maxHeight: number;
  spans: PositionedSpan[];
}

const MAX_TEXT_LAYER_CHARS = 14_000;
const MIN_USABLE_NON_WS_CHARS = 15;
const MAX_CORRUPT_GLYPH_RATIO = 0.2;

/**
 * Validates that extracted PDF text is genuine readable Unicode rather than
 * scanned-image emptiness or missing-ToUnicode Private Use / replacement garbage.
 */
export function isUsablePdfTextLayer(rawText: string): boolean {
  const nonWs = rawText.replace(/\s+/g, '');
  if (nonWs.length < MIN_USABLE_NON_WS_CHARS) {
    return false;
  }

  let corruptCount = 0;
  let meaningfulCount = 0;
  for (const ch of nonWs) {
    const code = ch.charCodeAt(0);
    const isReplacementOrPua =
      code === 0xfffd || (code >= 0xe000 && code <= 0xf8ff) || code < 0x20;
    if (isReplacementOrPua) {
      corruptCount += 1;
      continue;
    }
    if (/[0-9a-zA-Z\u0600-\u06FF\u0660-\u0669]/.test(ch)) {
      meaningfulCount += 1;
    }
  }

  if (meaningfulCount < 10) {
    return false;
  }
  return corruptCount / nonWs.length <= MAX_CORRUPT_GLYPH_RATIO;
}

/**
 * Pure layout-aware formatter converting `pdf.js` text items into visual top-to-bottom
 * lines with horizontal column gap markers (` | `) while preserving exact Left-to-Right
 * x-coordinates so numbers, negative signs, sets, and MCQ badges stay intact.
 */
export function formatPdfTextContentItems(
  items: readonly IPdfTextContentItemLike[] | null | undefined
): string | null {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  const spans: PositionedSpan[] = [];
  for (const item of items) {
    if (typeof item?.str !== 'string') continue;
    const cleaned = stripUnicodeBidiControls(item.str)
      .normalize('NFKC')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) continue;

    const transform = Array.isArray(item.transform) ? item.transform : [];
    const x = typeof transform[4] === 'number' && Number.isFinite(transform[4]) ? transform[4] : 0;
    const y = typeof transform[5] === 'number' && Number.isFinite(transform[5]) ? transform[5] : 0;
    const scaleY =
      typeof transform[3] === 'number' && Number.isFinite(transform[3])
        ? Math.abs(transform[3])
        : 0;
    const rawHeight = typeof item.height === 'number' && item.height > 0 ? item.height : scaleY;
    const height = rawHeight > 0 ? rawHeight : 10;
    const width =
      typeof item.width === 'number' && Number.isFinite(item.width) && item.width >= 0
        ? item.width
        : cleaned.length * height * 0.45;

    spans.push({ text: cleaned, x, y, width, height });
  }

  if (spans.length === 0) {
    return null;
  }

  // Sort strictly top-to-bottom (PDF y increases upward), then left-to-right (x ascending)
  spans.sort((a, b) => {
    const dy = b.y - a.y;
    if (Math.abs(dy) > 2) return dy;
    return a.x - b.x;
  });

  const lines: VisualLine[] = [];
  for (const span of spans) {
    let matchedLine: VisualLine | null = null;
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 4); i -= 1) {
      const candidate = lines[i];
      const tolerance = Math.max(4, Math.min(candidate.maxHeight, span.height) * 0.55);
      if (Math.abs(candidate.y - span.y) <= tolerance) {
        matchedLine = candidate;
        break;
      }
    }

    if (matchedLine) {
      matchedLine.spans.push(span);
      matchedLine.maxHeight = Math.max(matchedLine.maxHeight, span.height);
    } else {
      lines.push({
        y: span.y,
        maxHeight: span.height,
        spans: [span]
      });
    }
  }

  lines.sort((a, b) => b.y - a.y);

  const formattedLines: string[] = [];
  for (const line of lines) {
    line.spans.sort((a, b) => a.x - b.x);
    let out = '';
    let prevEndX = 0;

    for (let i = 0; i < line.spans.length; i += 1) {
      const cur = line.spans[i];
      if (i === 0) {
        out = cur.text;
      } else {
        const gap = cur.x - prevEndX;
        const colThreshold = Math.max(24, line.maxHeight * 2.4);
        if (gap >= colThreshold) {
          out += `  |  ${cur.text}`;
        } else if (gap >= 1.5) {
          out += ` ${cur.text}`;
        } else {
          const needsSpace =
            !/^[.,،:;!?؟)\]}]$/.test(cur.text) && !/[(\[{]$/.test(out);
          out += needsSpace ? ` ${cur.text}` : cur.text;
        }
      }
      prevEndX = Math.max(prevEndX, cur.x + cur.width);
    }

    const trimmedLine = out.trim();
    if (trimmedLine) {
      formattedLines.push(trimmedLine);
    }
  }

  const joined = formattedLines.join('\n').trim();
  if (!isUsablePdfTextLayer(joined)) {
    return null;
  }

  return joined.length > MAX_TEXT_LAYER_CHARS ? joined.slice(0, MAX_TEXT_LAYER_CHARS) : joined;
}

/**
 * Extracts and validates the digital text layer for a single page of a loaded `pdf.js` document.
 * Never throws; returns `null` if unavailable, scanned, or corrupted so image-only Vision proceeds safely.
 */
export async function extractPdfPageTextLayer(
  pdfDoc: IPdfDocTextLike | null | undefined,
  pageNum: number
): Promise<string | null> {
  if (!pdfDoc || typeof pdfDoc.getPage !== 'function') {
    return null;
  }
  try {
    const page = await pdfDoc.getPage(pageNum);
    if (!page || typeof page.getTextContent !== 'function') {
      return null;
    }
    const content = await page.getTextContent();
    return formatPdfTextContentItems(content?.items);
  } catch {
    return null;
  }
}
