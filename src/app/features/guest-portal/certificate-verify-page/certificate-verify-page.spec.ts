import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { CertificateVerifyPageComponent } from './certificate-verify-page.component';
import { buildCertificateVerifyUrl } from '../../../shared/utils/certificate-canvas.util';

describe('CertificateVerifyPageComponent (Phase 5)', () => {
  let fixture: ComponentFixture<CertificateVerifyPageComponent>;
  let httpMock: HttpTestingController;

  function setupWithSerial(serial: string): void {
    TestBed.configureTestingModule({
      imports: [CertificateVerifyPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string) => (key === 'serial' ? serial : null)
              }
            }
          }
        }
      ]
    });

    fixture = TestBed.createComponent(CertificateVerifyPageComponent);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  }

  afterEach(() => {
    httpMock?.verify();
  });

  it('builds official spider-math.com/verify/<serial> URL cleanly', () => {
    expect(buildCertificateVerifyUrl(' sm-2026-000142 ')).toBe(
      'https://spider-math.com/verify/SM-2026-000142'
    );
  });

  it('renders verified official certificate details when status is VALID', () => {
    setupWithSerial('SM-2026-000042');

    const req = httpMock.expectOne('/api/v1/public/certificates/verify/SM-2026-000042');
    req.flush({
      success: true,
      data: {
        valid: true,
        status: 'VALID',
        certificate: {
          serialNumber: 'SM-2026-000042',
          studentName: 'أنس بسام',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'PREP_2',
          titleAr: 'شهادة تفوق وتميز',
          titleEn: 'Certificate of Excellence',
          reasonLabel: 'اختبار شهر نوفمبر',
          scoreDisplay: '98%',
          issuedAt: '2026-12-20T10:00:00.000Z'
        }
      }
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="verify-status-valid"]')).toBeTruthy();
    expect(el.textContent).toContain('أنس بسام');
    expect(el.textContent).toContain('98%');
    expect(el.textContent).toContain('SM-2026-000042');
  });

  it('renders revoked banner when certificate status is REVOKED', () => {
    setupWithSerial('SM-2026-000099');

    const req = httpMock.expectOne('/api/v1/public/certificates/verify/SM-2026-000099');
    req.flush({
      success: true,
      data: {
        valid: false,
        status: 'REVOKED',
        certificate: {
          serialNumber: 'SM-2026-000099',
          studentName: 'طالب تجريبي',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_3',
          titleAr: 'شهادة تفوق',
          titleEn: 'Certificate',
          reasonLabel: 'واجب 1',
          scoreDisplay: null,
          issuedAt: '2026-12-20T10:00:00.000Z'
        }
      }
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="verify-status-revoked"]')).toBeTruthy();
  });
});
