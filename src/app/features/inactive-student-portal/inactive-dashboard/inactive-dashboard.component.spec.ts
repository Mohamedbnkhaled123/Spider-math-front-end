import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { InactiveDashboardComponent } from './inactive-dashboard.component';

describe('InactiveDashboardComponent', () => {
  let component: InactiveDashboardComponent;
  let fixture: ComponentFixture<InactiveDashboardComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InactiveDashboardComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InactiveDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the InactiveDashboardComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should provide trial lectures', () => {
    expect(component.trialLectures().length).toBeGreaterThan(0);
  });

  it('should not spoof has_active_subscription when calling activateAndOpenDashboard', () => {
    const authSpy = spyOn((component as any).authService, 'updateCurrentUser');
    const routerSpy = spyOn((component as any).router, 'navigateByUrl');

    component.activateAndOpenDashboard();

    expect(authSpy).not.toHaveBeenCalled();
    expect(routerSpy).toHaveBeenCalledWith('/student');
  });

  it('should fetch secure-playback videoId on demand with loading state, cancellation, and error fallback', () => {
    const trialLecture = {
      _id: '507f1f77bcf86cd799439011',
      titleAr: 'حصة مجانية',
      titleEn: 'Free Trial',
      durationMinutes: 30,
      curriculum: 'EGYPTIAN' as const,
      gradeLevel: 'SEC_3',
      academicTerm: 'TERM_1' as const,
      descriptionAr: 'وصف',
      descriptionEn: 'Desc',
      is_free_trial: true,
      hasVideo: true,
      videoEmbedId: ''
    };
    const pdfOnlyTrial = {
      ...trialLecture,
      _id: '507f1f77bcf86cd799439012',
      hasVideo: false,
      videoEmbedId: ''
    };
    component.trialLectures.set([trialLecture, pdfOnlyTrial]);

    // 1. Opening video trial lecture shows loading state until secure-playback resolves
    component.openTrialLecture(trialLecture);
    expect(component.isLoadingTrialPlayback()).toBeTrue();

    const req = httpMock.expectOne('/api/v1/lectures/507f1f77bcf86cd799439011/secure-playback');
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, data: { videoId: 'dQw4w9WgXcQ' } });

    expect(component.isLoadingTrialPlayback()).toBeFalse();
    expect(component.activeTrialLecture()?.videoEmbedId).toBe('dQw4w9WgXcQ');

    // 2. Closing modal while secure-playback is in flight cancels the HTTP request and resets loading state
    const pendingTrial = { ...trialLecture, _id: '507f1f77bcf86cd799439013', videoEmbedId: '' };
    component.openTrialLecture(pendingTrial);
    expect(component.isLoadingTrialPlayback()).toBeTrue();
    const cancelReq = httpMock.expectOne('/api/v1/lectures/507f1f77bcf86cd799439013/secure-playback');
    component.closeTrialLecture();
    expect(cancelReq.cancelled).toBeTrue();
    expect(component.isLoadingTrialPlayback()).toBeFalse();

    // 3. Error from secure-playback clears loading state gracefully
    component.openTrialLecture(pendingTrial);
    const errReq = httpMock.expectOne('/api/v1/lectures/507f1f77bcf86cd799439013/secure-playback');
    errReq.flush({ success: false }, { status: 403, statusText: 'Forbidden' });
    expect(component.isLoadingTrialPlayback()).toBeFalse();

    // 4. PDF-only trial lecture skips secure-playback completely
    component.openTrialLecture(pdfOnlyTrial);
    expect(component.isLoadingTrialPlayback()).toBeFalse();
    httpMock.expectNone('/api/v1/lectures/507f1f77bcf86cd799439012/secure-playback');
  });
});
