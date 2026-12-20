import { ChildAcademicReport } from './child-academic-monitor.models';

export interface ShareParentReportOutcome {
  method: 'WEB_SHARE' | 'WHATSAPP' | 'CANCELLED';
  copied: boolean;
}

export function buildParentReportShareText(report: ChildAcademicReport, isArabic: boolean): string {
  const ins = report.insights ?? null;
  const lines: string[] = [];

  if (isArabic) {
    lines.push(`تقرير متابعة الطالب: ${report.studentName}${report.haCode ? ` (${report.haCode})` : ''}`);
    if (ins?.monthlySummary?.ar) {
      lines.push(ins.monthlySummary.ar);
    }
    if (ins?.commitment?.avgExamPct !== null && ins?.commitment?.avgExamPct !== undefined) {
      lines.push(`متوسط الاختبارات: ${ins.commitment.avgExamPct}%`);
    }
    if (ins?.commitment?.onTimeHomeworkPct !== null && ins?.commitment?.onTimeHomeworkPct !== undefined) {
      lines.push(`الالتزام بالواجبات: ${ins.commitment.onTimeHomeworkPct}%`);
    }
    lines.push(`إنجاز المحاضرات: ${report.overallWatchPercentage}%`);
    if (
      report.liveAttendance &&
      ins?.commitment?.isLiveMember &&
      ins.commitment.liveAttendancePct !== null
    ) {
      lines.push(`حضور البث المباشر: ${ins.commitment.liveAttendancePct}%`);
    }
    if (ins?.progressAnalysis) {
      lines.push(`معالجة الأخطاء: ${ins.progressAnalysis.mistakeRecoveryPct}%`);
    }
  } else {
    lines.push(`Parent Progress Report: ${report.studentName}${report.haCode ? ` (${report.haCode})` : ''}`);
    if (ins?.monthlySummary?.en) {
      lines.push(ins.monthlySummary.en);
    }
    if (ins?.commitment?.avgExamPct !== null && ins?.commitment?.avgExamPct !== undefined) {
      lines.push(`Exam Average: ${ins.commitment.avgExamPct}%`);
    }
    if (ins?.commitment?.onTimeHomeworkPct !== null && ins?.commitment?.onTimeHomeworkPct !== undefined) {
      lines.push(`On-Time Homework: ${ins.commitment.onTimeHomeworkPct}%`);
    }
    lines.push(`Lecture Progress: ${report.overallWatchPercentage}%`);
    if (
      report.liveAttendance &&
      ins?.commitment?.isLiveMember &&
      ins.commitment.liveAttendancePct !== null
    ) {
      lines.push(`Live Attendance: ${ins.commitment.liveAttendancePct}%`);
    }
    if (ins?.progressAnalysis) {
      lines.push(`Mistake Recovery: ${ins.progressAnalysis.mistakeRecoveryPct}%`);
    }
  }

  return lines.join('\n');
}

export async function shareParentReport(
  report: ChildAcademicReport,
  isArabic: boolean
): Promise<ShareParentReportOutcome> {
  const title = isArabic
    ? `تقرير ولي الأمر — ${report.studentName}`
    : `Parent Report — ${report.studentName}`;
  const text = buildParentReportShareText(report, isArabic);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return { method: 'WEB_SHARE', copied: false };
    } catch (err: unknown) {
      if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') {
        return { method: 'CANCELLED', copied: false };
      }
    }
  }

  let copied = false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = false;
    }
  }

  if (typeof window !== 'undefined') {
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  }

  return { method: 'WHATSAPP', copied };
}
