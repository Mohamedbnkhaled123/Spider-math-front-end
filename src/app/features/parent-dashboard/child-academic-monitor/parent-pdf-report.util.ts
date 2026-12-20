import { ChildAcademicReport } from './child-academic-monitor.models';
import { IParentWeeklyTrendItem } from '../../../core/services/analytics.models';

const PRINT_CLEANUP_FALLBACK_MS = 60_000;

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

const PRINT_REPORT_STYLES = `
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #111629;
    font-family: 'IBM Plex Sans Arabic', 'Tajawal', 'Inter', system-ui, -apple-system, sans-serif;
    font-size: 12px;
    line-height: 1.6;
    letter-spacing: 0;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .report-shell { width: 100%; max-width: 100%; }
  .header-band {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    padding-bottom: 12px;
    border-bottom: 2px solid #9E6F18;
    margin-bottom: 14px;
  }
  .brand-title { font-size: 18px; font-weight: 700; color: #111629; margin: 0 0 2px 0; }
  .brand-sub { font-size: 11px; color: #6E7587; margin: 0; }
  .meta-box { text-align: end; font-size: 11px; color: #3E4559; }
  .student-name { font-size: 15px; font-weight: 700; color: #111629; margin: 0 0 2px 0; }
  .num { font-variant-numeric: tabular-nums; font-weight: 700; }
  .section {
    border: 1px solid #E2E5EC;
    border-radius: 10px;
    padding: 12px 14px;
    margin-bottom: 12px;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .section-title {
    font-size: 13px;
    font-weight: 700;
    color: #111629;
    margin: 0 0 8px 0;
    padding-bottom: 4px;
    border-bottom: 1px solid #EEF0F5;
  }
  .summary-box {
    background: #FAF6F0;
    border-inline-start: 4px solid #9E6F18;
  }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 12px;
  }
  .kpi-card {
    border: 1px solid #E2E5EC;
    border-radius: 8px;
    padding: 8px 10px;
    background: #FCFDFE;
  }
  .kpi-label { font-size: 10px; color: #6E7587; margin-bottom: 2px; }
  .kpi-val { font-size: 15px; font-weight: 700; color: #111629; font-variant-numeric: tabular-nums; }
  .kpi-sub { font-size: 10px; color: #3E4559; margin-top: 2px; }
  .two-col {
    display: grid;
    grid-template-columns: 1.3fr 1fr;
    gap: 12px;
    margin-bottom: 12px;
  }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td {
    padding: 6px 8px;
    border-bottom: 1px solid #EEF0F5;
    text-align: start;
    vertical-align: top;
  }
  th { font-weight: 700; color: #3E4559; background: #F7F8FB; }
  .note-text { white-space: pre-line; color: #111629; margin: 4px 0; }
  .note-meta { font-size: 10px; color: #6E7587; }
  .pill {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 6px;
    border: 1px solid #E2E5EC;
    background: #F7F8FB;
    font-size: 10px;
    margin-inline-end: 6px;
  }
  .footer-note {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid #EEF0F5;
    font-size: 10px;
    color: #6E7587;
    display: flex;
    justify-content: space-between;
  }
`;

function buildWeeklyTrendSvgHtml(trend: IParentWeeklyTrendItem[], isArabic: boolean): string {
  if (!trend || trend.length === 0) {
    return `<p style="font-size:11px;color:#6E7587;margin:6px 0;">${escapeHtml(
      isArabic ? 'لا توجد نتائج كافية لعرض المنحنى الأسبوعي' : 'Not enough weekly data to chart yet'
    )}</p>`;
  }

  const leftPad = 42;
  const rightPad = 24;
  const usableW = 540 - leftPad - rightPad;
  const count = trend.length;
  const pts = trend.map((item, idx) => {
    const pct = Math.max(0, Math.min(100, Math.round(item.avgPct)));
    const x = count === 1 ? leftPad + usableW / 2 : leftPad + (idx / (count - 1)) * usableW;
    const y = 140 - (pct / 100) * 116;
    const label = isArabic ? item.weekLabelAr || item.weekLabelEn : item.weekLabelEn || item.weekLabelAr;
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      pct,
      label
    };
  });

  const gridLines = [100, 50, 0]
    .map((level) => {
      const y = 140 - (level / 100) * 116;
      return `
        <line x1="${leftPad}" x2="${540 - rightPad}" y1="${y}" y2="${y}" stroke="#E2E5EC" stroke-width="1" stroke-dasharray="3 3" />
        <text x="${leftPad - 6}" y="${y + 3}" text-anchor="end" font-size="10" fill="#6E7587">${escapeHtml(level)}%</text>
      `;
    })
    .join('');

  const polyline =
    pts.length >= 2
      ? `<polygon points="${pts[0].x},140 ${pts.map((p) => `${p.x},${p.y}`).join(' ')} ${pts[pts.length - 1].x},140" fill="#9E6F18" fill-opacity="0.10" />
         <polyline points="${pts.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#9E6F18" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`
      : '';

  const nodes = pts
    .map(
      (p) => `
      <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#ffffff" stroke="#9E6F18" stroke-width="2.2" />
      <text x="${p.x}" y="${p.y - 9}" text-anchor="middle" font-size="10" font-weight="700" fill="#111629">${escapeHtml(p.pct)}%</text>
      <text x="${p.x}" y="160" text-anchor="middle" font-size="10" fill="#6E7587">${escapeHtml(p.label)}</text>
    `
    )
    .join('');

  return `<svg viewBox="0 0 540 172" style="width:100%;height:150px;display:block;" role="img" aria-label="${escapeHtml(
    isArabic ? 'اتجاه الأداء خلال أربعة أسابيع' : 'Four-week performance trend'
  )}">${gridLines}${polyline}${nodes}</svg>`;
}

function formatPrintDate(isArabic: boolean): string {
  try {
    return new Intl.DateTimeFormat(isArabic ? 'ar-EG-u-nu-latn' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }).format(new Date());
  } catch {
    return '';
  }
}

function getConsistencyLabel(status: string | undefined, isArabic: boolean): string {
  if (status === 'STABLE') return isArabic ? 'أداء مستقر' : 'Stable';
  if (status === 'FLUCTUATING') return isArabic ? 'أداء متذبذب' : 'Fluctuating';
  return isArabic ? 'بيانات قيد التجميع' : 'Gathering Data';
}

export function buildParentPdfReportHtml(report: ChildAcademicReport, isArabic: boolean): string {
  const dir = isArabic ? 'rtl' : 'ltr';
  const lang = isArabic ? 'ar' : 'en';
  const ins = report.insights ?? null;
  const showLiveAttendance = Boolean(
    report.liveAttendance &&
      ins?.commitment?.isLiveMember &&
      ins.commitment.liveAttendancePct !== null
  );

  const reportTitle = isArabic ? 'تقرير متابعة ولي الأمر' : 'Parent Academic Progress Report';
  const summaryText = ins
    ? (isArabic ? ins.monthlySummary.ar : ins.monthlySummary.en)
    : (isArabic ? 'ملخص مستوى الطالب وتقدمه في الوحدات والاختبارات.' : 'Student progress summary across units and assessments.');

  const kpiCards: string[] = [];
  kpiCards.push(`
    <div class="kpi-card">
      <div class="kpi-label">${escapeHtml(isArabic ? 'متوسط الاختبارات' : 'Exam Average')}</div>
      <div class="kpi-val">${escapeHtml(ins?.commitment?.avgExamPct !== null && ins?.commitment?.avgExamPct !== undefined ? `${ins.commitment.avgExamPct}%` : '—')}</div>
      <div class="kpi-sub">${escapeHtml(isArabic ? 'الاختبارات المعتمدة' : 'Published scores')}</div>
    </div>
  `);
  kpiCards.push(`
    <div class="kpi-card">
      <div class="kpi-label">${escapeHtml(isArabic ? 'الالتزام بالواجبات' : 'On-Time Homework')}</div>
      <div class="kpi-val">${escapeHtml(ins?.commitment?.onTimeHomeworkPct !== null && ins?.commitment?.onTimeHomeworkPct !== undefined ? `${ins.commitment.onTimeHomeworkPct}%` : '—')}</div>
      <div class="kpi-sub">${escapeHtml(`${ins?.commitment?.onTimeHomeworkCount ?? 0} / ${ins?.commitment?.totalHomeworkCount ?? 0}`)}</div>
    </div>
  `);
  kpiCards.push(`
    <div class="kpi-card">
      <div class="kpi-label">${escapeHtml(isArabic ? 'إنجاز المحاضرات' : 'Lecture Progress')}</div>
      <div class="kpi-val">${escapeHtml(report.overallWatchPercentage)}%</div>
      <div class="kpi-sub">${escapeHtml(isArabic ? 'متابعة الدروس' : 'Watched lessons')}</div>
    </div>
  `);
  if (showLiveAttendance) {
    kpiCards.push(`
      <div class="kpi-card">
        <div class="kpi-label">${escapeHtml(isArabic ? 'حضور البث المباشر' : 'Live Attendance')}</div>
        <div class="kpi-val">${escapeHtml(ins?.commitment?.liveAttendancePct)}%</div>
        <div class="kpi-sub">${escapeHtml(isArabic ? 'حصة المجموعة المباشرة' : 'Live group sessions')}</div>
      </div>
    `);
  } else {
    kpiCards.push(`
      <div class="kpi-card">
        <div class="kpi-label">${escapeHtml(isArabic ? 'الترتيب على الدفعة' : 'Grade Rank')}</div>
        <div class="kpi-val">${escapeHtml(ins?.commitment?.gradeRank !== null && ins?.commitment?.gradeRank !== undefined ? `${ins.commitment.gradeRank} / ${ins.commitment.gradeTotalStudents}` : '—')}</div>
        <div class="kpi-sub">${escapeHtml(isArabic ? 'مقارنة بأقران الصف' : 'Among grade peers')}</div>
      </div>
    `);
  }

  const unitsRows = (report.units || [])
    .slice(0, 8)
    .map(
      (u) => `
      <tr>
        <td>${escapeHtml(isArabic ? u.unitTitleAr : (u.unitTitleEn || u.unitTitleAr))}</td>
        <td class="num">${escapeHtml(u.completedLectures)} / ${escapeHtml(u.totalLectures)}</td>
        <td class="num">${escapeHtml(u.watchPercentage)}%</td>
      </tr>`
    )
    .join('');

  const submissionRows = (report.submissions || [])
    .slice(0, 10)
    .map((s) => {
      const scoreLabel = s.isResultLocked
        ? (isArabic ? 'محجوب حتى انتهاء الموعد' : 'Scheduled reveal')
        : s.isPendingReview
          ? (isArabic ? 'قيد المراجعة' : 'Pending review')
          : s.scorePercentage !== null
            ? `${s.scorePercentage}%`
            : '—';
      return `
        <tr>
          <td>${escapeHtml(isArabic ? s.assessmentTitleAr : (s.assessmentTitleEn || s.assessmentTitleAr))}</td>
          <td>${escapeHtml(isArabic ? s.unitTitleAr : (s.unitTitleEn || s.unitTitleAr))}</td>
          <td class="num">${escapeHtml(scoreLabel)}</td>
        </tr>`;
    })
    .join('');

  const teacherNoteHtml = ins?.teacherMonthlyNote?.noteText
    ? `
      <div class="section">
        <h2 class="section-title">${escapeHtml(isArabic ? 'ملاحظة المعلمة الشهرية' : 'Teacher Monthly Note')}</h2>
        <p class="note-text">${escapeHtml(ins.teacherMonthlyNote.noteText)}</p>
        <div class="note-meta">
          ${escapeHtml(ins.teacherMonthlyNote.writtenByName)} — <span dir="ltr">${escapeHtml(ins.teacherMonthlyNote.monthKey)}</span>
        </div>
      </div>`
    : '';

  const progressHtml = ins
    ? `
      <div class="two-col">
        <div class="section" style="margin-bottom:0;">
          <h2 class="section-title">${escapeHtml(isArabic ? 'اتجاه الأداء الأسبوعي' : 'Weekly Performance Trend')}</h2>
          ${buildWeeklyTrendSvgHtml(ins.progressAnalysis.weeklyTrend, isArabic)}
        </div>
        <div class="section" style="margin-bottom:0;">
          <h2 class="section-title">${escapeHtml(isArabic ? 'مؤشرات التطور' : 'Progress Breakdown')}</h2>
          <table>
            <tbody>
              <tr>
                <td>${escapeHtml(isArabic ? 'معالجة الأخطاء' : 'Mistake Recovery')}</td>
                <td class="num">${escapeHtml(ins.progressAnalysis.mistakeRecoveryPct)}% (${escapeHtml(ins.progressAnalysis.masteredMistakes)})</td>
              </tr>
              <tr>
                <td>${escapeHtml(isArabic ? 'مؤشر الاستقرار' : 'Consistency')}</td>
                <td>${escapeHtml(getConsistencyLabel(ins.progressAnalysis.consistencyStatus, isArabic))}</td>
              </tr>
              <tr>
                <td>${escapeHtml(isArabic ? 'الأسئلة الموضوعية' : 'MCQ Accuracy')}</td>
                <td class="num">${escapeHtml(ins.progressAnalysis.mcqAccuracyPct !== null ? `${ins.progressAnalysis.mcqAccuracyPct}%` : '—')}</td>
              </tr>
              <tr>
                <td>${escapeHtml(isArabic ? 'الأسئلة المقالية' : 'Written Accuracy')}</td>
                <td class="num">${escapeHtml(ins.progressAnalysis.writtenAccuracyPct !== null ? `${ins.progressAnalysis.writtenAccuracyPct}%` : '—')}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}" dir="${escapeHtml(dir)}">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(reportTitle)} — ${escapeHtml(report.studentName)}</title>
    <style>${PRINT_REPORT_STYLES}</style>
  </head>
  <body>
    <main class="report-shell">
      <header class="header-band">
        <div>
          <h1 class="brand-title">${escapeHtml(reportTitle)}</h1>
          <p class="brand-sub">${escapeHtml(isArabic ? 'منصة سبايدر ماث التعليمية' : 'Spider Math Educational Platform')}</p>
        </div>
        <div class="meta-box">
          <p class="student-name">${escapeHtml(report.studentName)}</p>
          ${report.haCode ? `<div><bdi dir="ltr">${escapeHtml(report.haCode)}</bdi></div>` : ''}
          <div>${escapeHtml(formatPrintDate(isArabic))}</div>
        </div>
      </header>

      <section class="section summary-box">
        <h2 class="section-title">${escapeHtml(isArabic ? 'الملخص الشهري' : 'Monthly Summary')}</h2>
        <p style="margin:0 0 6px 0;">${escapeHtml(summaryText)}</p>
        ${
          ins?.monthlySummary?.strongestTopicAr || ins?.monthlySummary?.focusTopicAr
            ? `<div>
                ${
                  ins.monthlySummary.strongestTopicAr
                    ? `<span class="pill">${escapeHtml(isArabic ? 'أقوى فرع:' : 'Strongest:')} ${escapeHtml(isArabic ? ins.monthlySummary.strongestTopicAr : (ins.monthlySummary.strongestTopicEn || ins.monthlySummary.strongestTopicAr))}</span>`
                    : ''
                }
                ${
                  ins.monthlySummary.focusTopicAr
                    ? `<span class="pill">${escapeHtml(isArabic ? 'فرع التركيز:' : 'Focus area:')} ${escapeHtml(isArabic ? ins.monthlySummary.focusTopicAr : (ins.monthlySummary.focusTopicEn || ins.monthlySummary.focusTopicAr))}</span>`
                    : ''
                }
              </div>`
            : ''
        }
      </section>

      <section class="kpi-grid">
        ${kpiCards.join('')}
      </section>

      ${progressHtml}
      ${teacherNoteHtml}

      ${
        unitsRows
          ? `<section class="section">
              <h2 class="section-title">${escapeHtml(isArabic ? 'إنجاز الوحدات الدراسية' : 'Unit Progress')}</h2>
              <table>
                <thead>
                  <tr>
                    <th>${escapeHtml(isArabic ? 'الوحدة' : 'Unit')}</th>
                    <th>${escapeHtml(isArabic ? 'الدروس المكتملة' : 'Completed')}</th>
                    <th>${escapeHtml(isArabic ? 'نسبة الإنجاز' : 'Completion')}</th>
                  </tr>
                </thead>
                <tbody>${unitsRows}</tbody>
              </table>
            </section>`
          : ''
      }

      ${
        submissionRows
          ? `<section class="section">
              <h2 class="section-title">${escapeHtml(isArabic ? 'أحدث التقييمات والواجبات' : 'Recent Assessments & Homework')}</h2>
              <table>
                <thead>
                  <tr>
                    <th>${escapeHtml(isArabic ? 'التقييم' : 'Assessment')}</th>
                    <th>${escapeHtml(isArabic ? 'الوحدة' : 'Unit')}</th>
                    <th>${escapeHtml(isArabic ? 'النتيجة' : 'Score')}</th>
                  </tr>
                </thead>
                <tbody>${submissionRows}</tbody>
              </table>
            </section>`
          : ''
      }

      <footer class="footer-note">
        <span>${escapeHtml(isArabic ? 'أُصدر تلقائياً من بوابة ولي الأمر' : 'Generated from Parent Academic Portal')}</span>
        <span class="num">${escapeHtml(formatPrintDate(isArabic))}</span>
      </footer>
    </main>
  </body>
</html>`;
}

export function printParentReport(report: ChildAcademicReport, isArabic: boolean): void {
  if (typeof document === 'undefined') return;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText =
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
  document.body.appendChild(iframe);

  const iframeWin = iframe.contentWindow;
  const iframeDoc = iframeWin?.document;
  if (!iframeWin || !iframeDoc) {
    iframe.remove();
    return;
  }

  let cleaned = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    iframeWin.removeEventListener('afterprint', cleanup);
    iframe.remove();
  };

  const html = buildParentPdfReportHtml(report, isArabic);
  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  iframeWin.addEventListener('afterprint', cleanup, { once: true });
  fallbackTimer = setTimeout(cleanup, PRINT_CLEANUP_FALLBACK_MS);

  setTimeout(() => {
    if (cleaned) return;
    try {
      iframeWin.focus();
      iframeWin.print();
    } catch {
      cleanup();
    }
  }, 150);
}
