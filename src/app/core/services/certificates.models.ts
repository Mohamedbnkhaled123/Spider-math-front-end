export interface ICertificateFieldPos {
  x_pct: number;
  y_pct: number;
  font_size_pct: number;
  color: string;
}

export interface ICertificateQrPos {
  x_pct: number;
  y_pct: number;
  size_pct: number;
}

export interface ICertificateLayoutConfig {
  name_pos: ICertificateFieldPos;
  title_pos: ICertificateFieldPos;
  reason_pos: ICertificateFieldPos;
  score_pos: ICertificateFieldPos;
  date_pos: ICertificateFieldPos;
  serial_pos: ICertificateFieldPos;
  qr_pos: ICertificateQrPos;
}

export const DEFAULT_CERTIFICATE_LAYOUT: ICertificateLayoutConfig = {
  name_pos: { x_pct: 50, y_pct: 46, font_size_pct: 5.2, color: '#1E1430' },
  title_pos: { x_pct: 50, y_pct: 28, font_size_pct: 3.6, color: '#9E6F18' },
  reason_pos: { x_pct: 50, y_pct: 58, font_size_pct: 2.8, color: '#3E4559' },
  score_pos: { x_pct: 50, y_pct: 67, font_size_pct: 3.2, color: '#059669' },
  date_pos: { x_pct: 24, y_pct: 82, font_size_pct: 2.1, color: '#4B5563' },
  serial_pos: { x_pct: 76, y_pct: 88, font_size_pct: 1.9, color: '#4B5563' },
  qr_pos: { x_pct: 84, y_pct: 77, size_pct: 14 }
};

export interface ICertificateTemplateResponse {
  certificateTemplateUrl: string | null;
  certificateLayout: ICertificateLayoutConfig;
}

export interface ICertificateSummary {
  id: string;
  serialNumber: string;
  studentId: string;
  studentName: string;
  studentHaCode: string;
  curriculum: string;
  gradeLevel: string;
  titleAr: string;
  titleEn: string;
  reasonLabel: string;
  scoreDisplay: string | null;
  assessmentId: string | null;
  templateUrlSnapshot: string | null;
  issuedAt: string;
  isRevoked: boolean;
  revokedAt: string | null;
}

export interface ICertificatesListResponse {
  certificates: ICertificateSummary[];
  template: ICertificateTemplateResponse;
}

export interface IIssueCertificatePayload {
  student_id: string;
  title_ar: string;
  title_en?: string;
  reason_label: string;
  score_display?: string | null;
  assessment_id?: string | null;
}

export interface IUpdateCertificateTemplatePayload {
  certificate_template_url?: string | null;
  certificate_layout?: ICertificateLayoutConfig;
}

export interface IPublicCertificateVerification {
  valid: boolean;
  status: 'VALID' | 'REVOKED' | 'NOT_FOUND';
  certificate: {
    serialNumber: string;
    studentName: string;
    curriculum: string;
    gradeLevel: string;
    titleAr: string;
    titleEn: string;
    reasonLabel: string;
    scoreDisplay: string | null;
    issuedAt: string;
  } | null;
}
