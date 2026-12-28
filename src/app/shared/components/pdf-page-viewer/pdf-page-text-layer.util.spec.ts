import {
  extractPdfPageTextLayer,
  formatPdfTextContentItems,
  IPdfDocTextLike,
  isUsablePdfTextLayer
} from './pdf-page-text-layer.util';

describe('pdf-page-text-layer.util', () => {
  it('should reconstruct top-to-bottom visual lines with column gaps and preserve exact digits, signs, and Arabic badges', () => {
    const items = [
      { str: '1-07', transform: [12, 0, 0, 12, 520, 760], width: 30, height: 12 },
      { str: 'العلاقات والدوال', transform: [12, 0, 0, 12, 60, 760], width: 90, height: 12 },
      { str: 'أوجد مدى العلاقة', transform: [12, 0, 0, 12, 410, 720], width: 120, height: 12 },
      { str: '{(-2, 3), (-1, 3), (-1, 5)}', transform: [12, 0, 0, 12, 230, 720], width: 165, height: 12 },
      { str: '، ثم حدد ما إذا كانت هذه', transform: [12, 0, 0, 12, 60, 720], width: 155, height: 12 },
      { str: 'أ', transform: [12, 0, 0, 12, 250, 680], width: 10, height: 12 },
      { str: '{-2, -1} ، دالة', transform: [12, 0, 0, 12, 120, 680], width: 110, height: 12 },
      { str: 'ب', transform: [12, 0, 0, 12, 520, 680], width: 10, height: 12 },
      { str: '{-2, -1} ، ليست دالة', transform: [12, 0, 0, 12, 360, 680], width: 140, height: 12 }
    ];

    const formatted = formatPdfTextContentItems(items);
    expect(formatted).toBeTruthy();
    const lines = (formatted || '').split('\n');
    expect(lines.length).toBe(3);
    expect(lines[0]).toContain('العلاقات والدوال');
    expect(lines[0]).toContain('|');
    expect(lines[0]).toContain('1-07');
    expect(lines[1]).toContain('{(-2, 3), (-1, 3), (-1, 5)}');
    expect(lines[2]).toContain('{-2, -1} ، دالة');
    expect(lines[2]).toContain('|');
    expect(lines[2]).toContain('{-2, -1} ، ليست دالة');
  });

  it('should return null for scanned image-only PDFs and broken Private Use / replacement glyph streams', () => {
    expect(formatPdfTextContentItems([])).toBeNull();
    expect(formatPdfTextContentItems([{ str: '123', transform: [12, 0, 0, 12, 10, 10] }])).toBeNull();
    expect(isUsablePdfTextLayer('\uFFFD\uFFFD\uFFFD\uE001\uE002\uE003\uFFFD\uFFFD\uFFFD\uFFFD\uFFFD1234567890')).toBeFalse();
  });

  it('should normalize Arabic Presentation Forms and strip Unicode Bidi controls safely', async () => {
    const fakePdfDoc: IPdfDocTextLike = {
      getPage: async () => ({
        getTextContent: async () => ({
          items: [
            {
              str: '\u202Eما درجة كثيرة الحدود 2x^2 - 5x^3 + 7x^4 - 9؟',
              transform: [12, 0, 0, 12, 50, 700],
              width: 300,
              height: 12
            }
          ]
        })
      })
    };

    const result = await extractPdfPageTextLayer(fakePdfDoc, 1);
    expect(result).toBe('ما درجة كثيرة الحدود 2x^2 - 5x^3 + 7x^4 - 9؟');
  });
});
