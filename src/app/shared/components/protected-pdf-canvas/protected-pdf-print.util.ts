/**
 * Draws a tiled diagonal watermark onto a PDF canvas context.
 */
export function stampCanvasWatermark(
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  watermarkText: string,
  dprScale = 1
): void {
  if (!watermarkText) return;

  ctx.save();
  ctx.setTransform(dprScale, 0, 0, dprScale, 0, 0);
  ctx.font = 'bold 16px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(109, 40, 217, 0.12)';
  ctx.textAlign = 'center';
  ctx.rotate(-Math.PI / 6);

  const stepX = 280;
  const stepY = 180;
  for (let x = -logicalWidth; x < logicalWidth * 2; x += stepX) {
    for (let y = -logicalHeight; y < logicalHeight * 2; y += stepY) {
      ctx.fillText(watermarkText, x, y);
    }
  }
  ctx.restore();
}

const PRINT_IFRAME_STYLES = `
  @page { size: A4 portrait; margin: 0mm; }
  html, body { margin: 0; padding: 0; background: #ffffff; width: 100%; }
  #print-container, .print-page { direction: ltr !important; }
  .print-page {
    page-break-after: always; page-break-inside: avoid;
    break-after: page; break-inside: avoid;
    width: 100vw; height: 100vh;
    display: flex; align-items: center; justify-content: center;
    box-sizing: border-box; padding: 0; margin: 0; overflow: hidden;
  }
  .print-page:last-child { page-break-after: auto; break-after: auto; }
  .print-page img { width: 100%; height: 100%; object-fit: contain; display: block; }
`;

export interface PrintPdfOptions {
  pdfDoc: any;
  totalPages: number;
  title: string;
  watermarkText: string;
  onProgress: (current: number, total: number) => void;
}

/**
 * Renders every PDF page at 2x scale with watermark into a hidden print iframe and invokes print().
 */
export async function printProtectedPdfDocument(options: PrintPdfOptions): Promise<void> {
  const { pdfDoc, totalPages, title, watermarkText, onProgress } = options;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText =
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow?.document;
  if (!iframeDoc) {
    iframe.remove();
    return;
  }

  iframeDoc.open();
  iframeDoc.write(`<!DOCTYPE html>
    <html dir="rtl">
      <head>
        <meta charset="utf-8">
        <title>${title || 'مذكرة الشرح والتمارين'}</title>
        <style>${PRINT_IFRAME_STYLES}</style>
      </head>
      <body><div id="print-container"></div></body>
    </html>`);
  iframeDoc.close();

  const container = iframeDoc.getElementById('print-container');
  const printScale = 2.0;

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    onProgress(pageNum, totalPages);
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: printScale });

    const offscreen = document.createElement('canvas');
    offscreen.setAttribute('dir', 'ltr');
    offscreen.width = viewport.width;
    offscreen.height = viewport.height;
    const ctx = offscreen.getContext('2d');
    if (!ctx) continue;

    ctx.direction = 'ltr';
    await page.render({ canvasContext: ctx, viewport }).promise;
    stampCanvasWatermark(ctx, offscreen.width, offscreen.height, watermarkText);

    const pageDiv = iframeDoc.createElement('div');
    pageDiv.className = 'print-page';
    const img = iframeDoc.createElement('img');
    img.src = offscreen.toDataURL('image/jpeg', 0.92);
    pageDiv.appendChild(img);
    container?.appendChild(pageDiv);
  }

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 5000);
  }, 500);
}
