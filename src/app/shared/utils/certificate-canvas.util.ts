import QRCode from 'qrcode';
import {
  DEFAULT_CERTIFICATE_LAYOUT,
  ICertificateLayoutConfig,
  ICertificateSummary
} from '../../core/services/certificates.models';

export const CERT_CANVAS_WIDTH = 1600;
export const CERT_CANVAS_HEIGHT = 1131;

export function buildCertificateVerifyUrl(serialNumber: string): string {
  const clean = (serialNumber || '').trim().toUpperCase();
  return `https://spider-math.com/verify/${encodeURIComponent(clean)}`;
}

function loadCorsImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load certificate template image'));
    img.src = url;
  });
}

function drawDefaultAcademicBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Parchment cream base
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#FCF8F2');
  grad.addColorStop(0.5, '#F8F1E7');
  grad.addColorStop(1, '#F3E7D8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle mathematical dot grid
  ctx.fillStyle = 'rgba(158, 111, 24, 0.08)';
  for (let gx = 90; gx < w - 90; gx += 48) {
    for (let gy = 90; gy < h - 90; gy += 48) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Outer royal plum border
  ctx.strokeStyle = '#2A1D37';
  ctx.lineWidth = 22;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  // Inner brushed gold double frame
  ctx.strokeStyle = '#B8892B';
  ctx.lineWidth = 4;
  ctx.strokeRect(62, 62, w - 124, h - 124);

  ctx.strokeStyle = 'rgba(184, 137, 43, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(76, 76, w - 152, h - 152);

  // Top academy header crest
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#2A1D37';
  ctx.font = '700 32px "IBM Plex Sans Arabic", "Tajawal", sans-serif';
  ctx.fillText('منصة سبايدر ماث التعليمية  •  SPIDER MATH ACADEMY', w / 2, 146);

  // Subtle gold divider rule
  ctx.strokeStyle = '#B8892B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 220, 184);
  ctx.lineTo(w / 2 + 220, 184);
  ctx.stroke();

  // Signature block on bottom-start
  ctx.fillStyle = '#3E4559';
  ctx.font = '600 22px "IBM Plex Sans Arabic", "Tajawal", sans-serif';
  ctx.fillText('م / هبة عبدالوهاب', w * 0.24, h * 0.74);
  ctx.strokeStyle = 'rgba(42, 29, 55, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.24 - 110, h * 0.775);
  ctx.lineTo(w * 0.24 + 110, h * 0.775);
  ctx.stroke();
}

function drawCenteredWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): void {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const boundedLines = lines.slice(0, 2);
  const startY = y - ((boundedLines.length - 1) * lineHeight) / 2;
  boundedLines.forEach((line, idx) => {
    ctx.fillText(line, x, startY + idx * lineHeight);
  });
}

function formatCertificateDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }).format(dt);
}

export async function renderCertificateToCanvas(
  canvas: HTMLCanvasElement,
  cert: ICertificateSummary,
  templateUrl: string | null,
  rawLayout?: ICertificateLayoutConfig | null
): Promise<void> {
  const w = CERT_CANVAS_WIDTH;
  const h = CERT_CANVAS_HEIGHT;
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const layout = rawLayout || DEFAULT_CERTIFICATE_LAYOUT;
  const effectiveTemplateUrl = cert.templateUrlSnapshot || templateUrl;

  let drewCustomTemplate = false;
  if (effectiveTemplateUrl) {
    try {
      const bgImg = await loadCorsImage(effectiveTemplateUrl);
      ctx.drawImage(bgImg, 0, 0, w, h);
      drewCustomTemplate = true;
    } catch {
      drewCustomTemplate = false;
    }
  }

  if (!drewCustomTemplate) {
    drawDefaultAcademicBackdrop(ctx, w, h);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 1. Certificate Title
  const titleFontPx = Math.round((layout.title_pos.font_size_pct / 100) * h);
  ctx.fillStyle = layout.title_pos.color;
  ctx.font = `700 ${titleFontPx}px "Tajawal", "IBM Plex Sans Arabic", sans-serif`;
  ctx.fillText(
    cert.titleAr || cert.titleEn || 'شهادة تفوق وتميز',
    (layout.title_pos.x_pct / 100) * w,
    (layout.title_pos.y_pct / 100) * h
  );

  // 2. Student Name
  const nameFontPx = Math.round((layout.name_pos.font_size_pct / 100) * h);
  ctx.fillStyle = layout.name_pos.color;
  ctx.font = `700 ${nameFontPx}px "Tajawal", "IBM Plex Sans Arabic", sans-serif`;
  ctx.fillText(
    cert.studentName,
    (layout.name_pos.x_pct / 100) * w,
    (layout.name_pos.y_pct / 100) * h
  );

  // 3. Reason / Achievement
  const reasonFontPx = Math.round((layout.reason_pos.font_size_pct / 100) * h);
  ctx.fillStyle = layout.reason_pos.color;
  ctx.font = `500 ${reasonFontPx}px "IBM Plex Sans Arabic", "Tajawal", sans-serif`;
  drawCenteredWrappedText(
    ctx,
    cert.reasonLabel,
    (layout.reason_pos.x_pct / 100) * w,
    (layout.reason_pos.y_pct / 100) * h,
    w * 0.68,
    reasonFontPx * 1.4
  );

  // 4. Optional Score Display
  if (cert.scoreDisplay) {
    const scoreFontPx = Math.round((layout.score_pos.font_size_pct / 100) * h);
    ctx.fillStyle = layout.score_pos.color;
    ctx.font = `700 ${scoreFontPx}px "IBM Plex Sans Arabic", "Inter", sans-serif`;
    ctx.fillText(
      cert.scoreDisplay,
      (layout.score_pos.x_pct / 100) * w,
      (layout.score_pos.y_pct / 100) * h
    );
  }

  // 5. Issue Date
  const dateFontPx = Math.round((layout.date_pos.font_size_pct / 100) * h);
  ctx.fillStyle = layout.date_pos.color;
  ctx.font = `500 ${dateFontPx}px "IBM Plex Sans Arabic", "Inter", sans-serif`;
  ctx.fillText(
    formatCertificateDate(cert.issuedAt),
    (layout.date_pos.x_pct / 100) * w,
    (layout.date_pos.y_pct / 100) * h
  );

  // 6. Serial Number
  const serialFontPx = Math.round((layout.serial_pos.font_size_pct / 100) * h);
  ctx.fillStyle = layout.serial_pos.color;
  ctx.font = `600 ${serialFontPx}px "JetBrains Mono", monospace`;
  ctx.fillText(
    cert.serialNumber,
    (layout.serial_pos.x_pct / 100) * w,
    (layout.serial_pos.y_pct / 100) * h
  );

  // 7. Client-Side Verifiable QR Code
  const qrSizePx = Math.round((layout.qr_pos.size_pct / 100) * h);
  const qrCanvas = document.createElement('canvas');
  const verifyUrl = buildCertificateVerifyUrl(cert.serialNumber);

  await QRCode.toCanvas(qrCanvas, verifyUrl, {
    width: qrSizePx,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1E1430',
      light: '#FFFFFF'
    }
  });

  const qrX = Math.round((layout.qr_pos.x_pct / 100) * w - qrSizePx / 2);
  const qrY = Math.round((layout.qr_pos.y_pct / 100) * h - qrSizePx / 2);

  // Clean white quiet-zone card behind QR
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(qrX - 8, qrY - 8, qrSizePx + 16, qrSizePx + 16);
  ctx.strokeStyle = 'rgba(158, 111, 24, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(qrX - 8, qrY - 8, qrSizePx + 16, qrSizePx + 16);
  ctx.drawImage(qrCanvas, qrX, qrY, qrSizePx, qrSizePx);
}

export function downloadCertificatePng(canvas: HTMLCanvasElement, serialNumber: string): void {
  const link = document.createElement('a');
  link.download = `spider-math-certificate-${serialNumber}.png`;
  link.href = canvas.toDataURL('image/png', 1.0);
  link.click();
}

export function printCertificateAsPdf(
  canvas: HTMLCanvasElement,
  title: string,
  serialNumber: string
): boolean {
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const win = window.open('', '_blank', 'width=1100,height=780');
  if (!win) return false;

  const safeTitle = (title || 'Spider Math Certificate').replace(/[<>&"']/g, '');
  const safeSerial = (serialNumber || '').replace(/[<>&"']/g, '');

  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle} — ${safeSerial}</title>
  <style>
    @page { size: A4 landscape; margin: 0; }
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #ffffff; display: flex; align-items: center; justify-content: center; }
    img { width: 100%; height: auto; max-height: 100vh; object-fit: contain; display: block; }
  </style>
</head>
<body>
  <img src="${dataUrl}" alt="${safeTitle}" />
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 180); };</script>
</body>
</html>`);
  win.document.close();
  return true;
}
