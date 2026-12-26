import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { By } from '@angular/platform-browser';
import { AiQuestionExtractionModalComponent } from './ai-question-extraction-modal.component';
import { AiExtractionUploadStepComponent } from './ai-extraction-upload-step/ai-extraction-upload-step.component';
import { AiExtractionApiService } from './services/ai-extraction-api.service';
import {
  detectAnswerKeyPdfPageCount,
  renderAnswerKeyPdfPageToDataUrl
} from './services/ai-extraction-answer-key.helper';
import { IAdminAssessmentQuestion, ICachedFileSession, IStagedQuestion } from '@core/models';
import { AiExtractionSessionService } from '../../../../core/offline-db/ai-extraction-session.service';
import { ModalNavigationService } from '../../../../core/services/modal-navigation.service';

describe('AiQuestionExtractionModalComponent', () => {
  let component: AiQuestionExtractionModalComponent;
  let fixture: ComponentFixture<AiQuestionExtractionModalComponent>;
  let httpTestingController: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AiQuestionExtractionModalComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: ModalNavigationService,
          useValue: {
            registerModal: jasmine.createSpy('registerModal'),
            dismissModal: jasmine.createSpy('dismissModal').and.returnValue(Promise.resolve()),
            dismissModalWithoutHistoryBack: jasmine.createSpy('dismissModalWithoutHistoryBack')
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AiQuestionExtractionModalComponent);
    component = fixture.componentInstance;
    httpTestingController = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    httpTestingController.verify();
  });

  it('should create the AI question extraction modal component with default state', () => {
    expect(component).toBeTruthy();
    expect(component.isOpen()).toBe(false);
    expect(component.currentStep()).toBe('UPLOAD_AND_SELECT');
    expect(component.extractionMode()).toBe('SMART_HYBRID');
    expect(component.stagedQuestions().length).toBe(0);
    expect(component.isProcessing()).toBe(false);
    expect(component.isInserting()).toBe(false);
  });

  it('should switch extraction modes correctly', () => {
    component.extractionMode.set('TEXT_LATEX_ONLY');
    expect(component.extractionMode()).toBe('TEXT_LATEX_ONLY');

    component.extractionMode.set('FULL_IMAGE_CROP');
    expect(component.extractionMode()).toBe('FULL_IMAGE_CROP');

    component.extractionMode.set('MANUAL_CROP');
    expect(component.extractionMode()).toBe('MANUAL_CROP');

    component.extractionMode.set('SMART_HYBRID');
    expect(component.extractionMode()).toBe('SMART_HYBRID');
  });

  it('should handle file selection for a PDF document', () => {
    const mockPdfFile = new File(['%PDF-1.4 test'], 'exam_prep.pdf', {
      type: 'application/pdf'
    });

    component.handleSelectedFile(mockPdfFile);

    expect(component.uploadedFile()).toBe(mockPdfFile);
    expect(component.fileName()).toBe('exam_prep.pdf');
    expect(component.fileType()).toBe('pdf');
    expect(component.currentStep()).toBe('UPLOAD_AND_SELECT');
    expect(component.errorMessage()).toBeNull();
  });

  it('should render side-by-side questions and optional answer-key dropzones and advance only when clicking Continue', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="questions-dropzone"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="answer-key-dropzone"]')).toBeTruthy();

    const continueBtnBefore = el.querySelector('[data-testid="upload-continue-btn"]') as HTMLButtonElement;
    expect(continueBtnBefore).toBeTruthy();
    expect(continueBtnBefore.disabled).toBeTrue();

    const mockPdfFile = new File(['%PDF-1.4 exam'], 'exam_only.pdf', { type: 'application/pdf' });
    component.handleSelectedFile(mockPdfFile);
    fixture.detectChanges();

    // Still on Step 1 — never auto-advances without explicit button click
    expect(component.currentStep()).toBe('UPLOAD_AND_SELECT');
    const continueBtnAfter = el.querySelector('[data-testid="upload-continue-btn"]') as HTMLButtonElement;
    expect(continueBtnAfter.disabled).toBeFalse();

    // Clicking Continue proceeds to Preview even when no answer key is attached (optional)
    continueBtnAfter.click();
    fixture.detectChanges();
    expect(component.currentStep()).toBe('PREVIEW_AND_PAGE');
  });

  it('should reject unsupported file types with Arabic error message', () => {
    const mockTxtFile = new File(['hello'], 'document.txt', {
      type: 'text/plain'
    });

    component.handleSelectedFile(mockTxtFile);

    expect(component.errorMessage()).toBeTruthy();
    expect(component.currentStep()).toBe('UPLOAD_AND_SELECT');
  });

  it('should update state and emit cache when PDF page is rendered', () => {
    let sessionEmitted: any = undefined;
    component.fileSessionCached.subscribe((sess: ICachedFileSession) => {
      sessionEmitted = sess;
    });

    const mockCanvas = document.createElement('canvas');
    mockCanvas.width = 400;
    mockCanvas.height = 600;

    component.onPdfPageRendered({
      pageNumber: 2,
      totalPages: 5,
      canvas: mockCanvas,
      blob: new Blob(['canvas-blob'], { type: 'image/webp' }),
      dataUrl: 'data:image/webp;base64,mockRenderedPage',
      width: 400,
      height: 600
    });

    expect(component.currentPageNumber()).toBe(2);
    expect(component.totalPages()).toBe(5);
    expect(component.currentDataUrl()).toBe('data:image/webp;base64,mockRenderedPage');
    expect(component.currentCanvas).toBe(mockCanvas);
    expect(sessionEmitted).toBeTruthy();
    expect(sessionEmitted?.pageNumber).toBe(2);
  });

  it('should toggle all questions checked status in staging', () => {
    const questions: IStagedQuestion[] = [
      {
        id: 'q1',
        checked: true,
        question_text: '$x^2 + 1 = 0$',
        type: 'MCQ',
        options: ['1', '2', '3', '4'],
        correct_option_index: 0,
        points: 1,
        has_geometry_diagram: false
      },
      {
        id: 'q2',
        checked: true,
        question_text: '$\\int_0^1 x dx$',
        type: 'MCQ',
        options: ['1/2', '1', '2', '0'],
        correct_option_index: 0,
        points: 2,
        has_geometry_diagram: false
      }
    ];

    component.stagedQuestions.set(questions);
    expect(component.allChecked()).toBe(true);
    expect(component.selectedCount()).toBe(2);

    component.toggleAll(false);
    expect(component.allChecked()).toBe(false);
    expect(component.selectedCount()).toBe(0);

    component.toggleAll(true);
    expect(component.allChecked()).toBe(true);
    expect(component.selectedCount()).toBe(2);
  });

  it('should toggle a single question checked status and clamp points', () => {
    const questions: IStagedQuestion[] = [
      {
        id: 'q1',
        checked: true,
        question_text: '$\\triangle ABC$',
        type: 'MCQ',
        options: ['A', 'B', 'C', 'D'],
        correct_option_index: 1,
        points: 1,
        has_geometry_diagram: true
      }
    ];

    component.stagedQuestions.set(questions);
    component.toggleQuestion('q1');
    expect(component.stagedQuestions()[0].checked).toBe(false);
    expect(component.selectedCount()).toBe(0);

    component.toggleQuestion('q1');
    expect(component.stagedQuestions()[0].checked).toBe(true);

    component.updatePoints(component.stagedQuestions()[0], 100);
    expect(component.stagedQuestions()[0].points).toBe(50); // Clamped to 50

    component.updatePoints(component.stagedQuestions()[0], -5);
    expect(component.stagedQuestions()[0].points).toBe(1); // Clamped to 1
  });

  it('should delete a staged question', () => {
    const questions: IStagedQuestion[] = [
      {
        id: 'q1',
        checked: true,
        question_text: 'Question 1',
        type: 'ESSAY',
        options: [],
        correct_option_index: 0,
        points: 1,
        has_geometry_diagram: false
      },
      {
        id: 'q2',
        checked: true,
        question_text: 'Question 2',
        type: 'ESSAY',
        options: [],
        correct_option_index: 0,
        points: 1,
        has_geometry_diagram: false
      }
    ];

    component.stagedQuestions.set(questions);
    expect(component.stagedQuestions().length).toBe(2);

    component.deleteStagedQuestion('q1');
    expect(component.stagedQuestions().length).toBe(1);
    expect(component.stagedQuestions()[0].id).toBe('q2');
  });

  it('should remove cropped image from a staged question', () => {
    const mockBlob = new Blob(['img'], { type: 'image/webp' });
    const questions: IStagedQuestion[] = [
      {
        id: 'q1',
        checked: true,
        question_text: 'Geometry question',
        type: 'ESSAY',
        options: [],
        correct_option_index: 0,
        points: 2,
        has_geometry_diagram: true,
        localCropBlob: mockBlob,
        localCropPreviewUrl: 'blob:preview',
        question_image_url: 'https://cloudinary.com/test.webp'
      }
    ];

    component.stagedQuestions.set(questions);
    component.removeCroppedImage(component.stagedQuestions()[0]);

    const updated = component.stagedQuestions()[0];
    expect(updated.localCropBlob).toBeNull();
    expect(updated.localCropPreviewUrl).toBeNull();
    expect(updated.question_image_url).toBeNull();
  });

  it('should perform AI question extraction via HTTP call and populate staging', async () => {
    component.currentDataUrl.set('data:image/webp;base64,mockPageImageBase64');
    component.extractionMode.set('SMART_HYBRID');

    const extractPromise = component.startAiExtraction();

    const req = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.mode).toBe('SMART_HYBRID');

    req.flush({
      success: true,
      data: {
        questions: [
          {
            question_text: 'أوجد قيمة $x$ إذا كان $2x + 6 = 10$',
            options: ['$x=2$', '$x=4$', '$x=3$', '$x=1$'],
            correct_option_index: 0,
            has_geometry_diagram: false,
            points: 1
          }
        ],
        count: 1
      }
    });

    await extractPromise;

    expect(component.stagedQuestions().length).toBe(1);
    expect(component.stagedQuestions()[0].question_text).toBe('أوجد قيمة $x$ إذا كان $2x + 6 = 10$');
    expect(component.currentStep()).toBe('STAGING_REVIEW');
  });

  it('should emit questionsExtracted on insertSelectedQuestions for checked questions', async () => {
    let extractedQuestions: any[] = [];
    component.questionsExtracted.subscribe((qs) => {
      extractedQuestions = qs;
    });

    const questions: IStagedQuestion[] = [
      {
        id: 'q1',
        checked: true,
        question_text: 'نص السؤال الأول $x$',
        type: 'MCQ',
        options: ['1', '2', '3', '4'],
        correct_option_index: 0,
        points: 2,
        has_geometry_diagram: false
      },
      {
        id: 'q2',
        checked: false, // Unchecked: must NOT be inserted!
        question_text: 'نص السؤال الثاني',
        type: 'ESSAY',
        options: [],
        correct_option_index: 0,
        points: 1,
        has_geometry_diagram: false
      }
    ];

    component.stagedQuestions.set(questions);
    component.isOpen.set(true);

    await component.insertSelectedQuestions();

    expect(extractedQuestions.length).toBe(1);
    expect(extractedQuestions[0].textAr).toBe('نص السؤال الأول $x$');
    expect(extractedQuestions[0].type).toBe('MCQ');
    expect(extractedQuestions[0].points).toBe(2);
    expect(component.isOpen()).toBe(false);
  });

  it('should retain previously staged questions from other pages when extracting a new page', async () => {
    // Stage a question from page 1
    component.currentPageNumber.set(1);
    component.currentDataUrl.set('data:image/webp;base64,page1');

    const extractP1 = component.startAiExtraction();
    const req1 = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
    req1.flush({
      success: true,
      data: {
        questions: [{ question_text: 'Question from Page 1', options: [], correct_option_index: 0, has_geometry_diagram: false, points: 1 }],
        count: 1
      }
    });
    await extractP1;
    expect(component.stagedQuestions().length).toBe(1);
    expect(component.stagedQuestions()[0].pageNumber).toBe(1);

    // Extract page 2
    component.currentPageNumber.set(2);
    component.currentDataUrl.set('data:image/webp;base64,page2');

    const extractP2 = component.startAiExtraction();
    const req2 = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
    req2.flush({
      success: true,
      data: {
        questions: [{ question_text: 'Question from Page 2', options: [], correct_option_index: 0, has_geometry_diagram: false, points: 1 }],
        count: 1
      }
    });
    await extractP2;

    // Both questions should be preserved
    expect(component.stagedQuestions().length).toBe(2);
    expect(component.stagedQuestions()[0].question_text).toBe('Question from Page 1');
    expect(component.stagedQuestions()[1].question_text).toBe('Question from Page 2');
  });

  it('should preserve correct option index when empty choices are trimmed', async () => {
    let insertedList: any[] = [];
    component.questionsExtracted.subscribe((res) => {
      insertedList = res;
    });

    component.stagedQuestions.set([
      {
        id: 'q_test_idx',
        checked: true,
        question_text: 'MCQ with empty option',
        type: 'MCQ',
        // Option 0 is empty, correct choice was originally Option 2 ("Choice C")
        options: ['', 'Choice B', 'Choice C', 'Choice D'],
        correct_option_index: 2,
        points: 5,
        has_geometry_diagram: false
      }
    ]);
    component.isOpen.set(true);

    await component.insertSelectedQuestions();

    expect(insertedList.length).toBe(1);
    const q = insertedList[0];
    expect(q.options).toEqual(['Choice B', 'Choice C', 'Choice D']);
    // "Choice C" is at index 1 in trimmed options, so correctOptionIndex must be 1!
    expect(q.options[q.correctOptionIndex]).toBe('Choice C');
  });

  it('should toggle question type between MCQ and ESSAY', () => {
    const q: IStagedQuestion = {
      id: 'q_toggle',
      checked: true,
      question_text: 'مسألة مقالية بدون خيارات',
      type: 'MCQ',
      options: ['A', 'B', 'C', 'D'],
      correct_option_index: 0,
      points: 2,
      has_geometry_diagram: false
    };
    component.stagedQuestions.set([q]);

    component.setQuestionType(component.stagedQuestions()[0], 'ESSAY');
    expect(component.stagedQuestions()[0].type).toBe('ESSAY');

    component.setQuestionType(component.stagedQuestions()[0], 'MCQ');
    expect(component.stagedQuestions()[0].type).toBe('MCQ');
  });

  it('should show confirmation dialog before deleting question from staging', () => {
    const q: IStagedQuestion = {
      id: 'q_del',
      checked: true,
      question_text: 'سؤال للتجربة',
      type: 'MCQ',
      options: ['1', '2'],
      correct_option_index: 0,
      points: 1,
      has_geometry_diagram: false
    };
    component.stagedQuestions.set([q]);

    component.promptDeleteQuestion('q_del');
    expect(component.confirmationDialog()).not.toBeNull();
    expect(component.confirmationDialog()?.title).toContain('تأكيد حذف');

    // Confirm deletion
    component.confirmationDialog()?.onConfirm();
    expect(component.stagedQuestions().length).toBe(0);
    expect(component.confirmationDialog()).toBeNull();
  });

  it('should show confirmation dialog before removing cropped diagram', () => {
    const q: IStagedQuestion = {
      id: 'q_diag',
      checked: true,
      question_text: 'سؤال برسم',
      type: 'MCQ',
      options: ['1', '2'],
      correct_option_index: 0,
      points: 1,
      has_geometry_diagram: true,
      localCropPreviewUrl: 'data:image/webp;base64,diag'
    };
    component.stagedQuestions.set([q]);

    component.promptRemoveCroppedImage(component.stagedQuestions()[0]);
    expect(component.confirmationDialog()).not.toBeNull();
    expect(component.confirmationDialog()?.title).toContain('الرسم الهندسي');

    // Confirm diagram removal
    component.confirmationDialog()?.onConfirm();
    expect(component.stagedQuestions()[0].has_geometry_diagram).toBeFalse();
    expect(component.stagedQuestions()[0].localCropPreviewUrl).toBeNull();
  });

  it('should update staged question with sliced diagram and normalized box_2d on sliceSaved', () => {
    const q: IStagedQuestion = {
      id: 'q_slice_test',
      checked: true,
      question_text: 'مسألة هندسية',
      type: 'MCQ',
      options: ['A', 'B'],
      correct_option_index: 0,
      points: 1,
      has_geometry_diagram: false
    };
    component.stagedQuestions.set([q]);
    component.openManualSlicerForQuestion(q);
    expect(component.isSlicerOpen()).toBeTrue();
    expect(component.activeSlicingQuestion()?.id).toBe('q_slice_test');

    const mockBlob = new Blob(['mock-slice'], { type: 'image/webp' });
    component.onSliceSaved({
      imageUrl: 'data:image/webp;base64,newcrop',
      dataUrl: 'data:image/webp;base64,newcrop',
      blob: mockBlob,
      sizeKb: 45,
      width: 250,
      height: 200,
      box_2d: [150, 150, 450, 550]
    });

    expect(component.isSlicerOpen()).toBeFalse();
    expect(component.activeSlicingQuestion()).toBeNull();
    const updated = component.stagedQuestions()[0];
    expect(updated.has_geometry_diagram).toBeTrue();
    expect(updated.localCropPreviewUrl).toBe('data:image/webp;base64,newcrop');
    expect(updated.box_2d).toEqual([150, 150, 450, 550]);
  });

  it('should emit fileSessionCached and manualSlicingRequested when useFileForManualSlicing is called', () => {
    let sessionEmitted: any = undefined;
    let manualReqEmitted: any = undefined;

    component.fileSessionCached.subscribe((sess) => {
      sessionEmitted = sess;
    });
    component.manualSlicingRequested.subscribe((sess) => {
      manualReqEmitted = sess;
    });

    component.isOpen.set(true);
    component.fileName.set('sample_exam.pdf');
    component.fileType.set('pdf');
    component.currentPageNumber.set(4);
    component.currentDataUrl.set('data:image/webp;base64,page4data');

    component.useFileForManualSlicing();

    expect(sessionEmitted).toBeTruthy();
    expect(sessionEmitted.pageNumber).toBe(4);
    expect(manualReqEmitted).toBeTruthy();
    expect(manualReqEmitted.pageNumber).toBe(4);
    expect(component.isOpen()).toBe(false);
  });

  it('should redirect startAiExtraction to useFileForManualSlicing when extractionMode is MANUAL_CROP', async () => {
    spyOn(component, 'useFileForManualSlicing');
    component.extractionMode.set('MANUAL_CROP');
    await component.startAiExtraction();
    expect(component.useFileForManualSlicing).toHaveBeenCalled();
  });

  it('should restore cached session and keep step on UPLOAD_AND_SELECT so modes are visible', () => {
    const mockSession = {
      fileName: 'geometry_final.pdf',
      fileType: 'pdf' as const,
      file: null,
      pageNumber: 2,
      canvas: null,
      dataUrl: 'data:image/webp;base64,mockdata'
    };

    (component as any).restoreCachedSession(mockSession);

    expect(component.fileName()).toBe('geometry_final.pdf');
    expect(component.fileType()).toBe('pdf');
    expect(component.currentPageNumber()).toBe(2);
    expect(component.currentStep()).toBe('UPLOAD_AND_SELECT');
  });

  describe('Multi-Page Extraction & Page Range Controls', () => {
    beforeEach(() => {
      component.totalPages.set(20);
      component.currentPageNumber.set(5);
    });

    it('should initialize with CURRENT_PAGE mode and 1 selected page count', () => {
      expect(component.pageScopeMode()).toBe('CURRENT_PAGE');
      expect(component.selectedPageCount()).toBe(1);
      expect(component.isRangeValid()).toBeTrue();
    });

    it('should switch to PAGE_RANGE mode and configure default range', () => {
      component.setPageScopeMode('PAGE_RANGE');
      expect(component.pageScopeMode()).toBe('PAGE_RANGE');
      expect(component.rangeStartPage()).toBe(5);
      expect(component.rangeEndPage()).toBe(6);
      expect(component.selectedPageCount()).toBe(2);
      expect(component.isRangeValid()).toBeTrue();
    });

    it('should validate page range boundaries with maximum 3 pages and clamp appropriately', () => {
      component.setPageScopeMode('PAGE_RANGE');
      component.onStartPageChanged(8);
      expect(component.rangeStartPage()).toBe(8);
      expect(component.rangeEndPage()).toBe(8);
      expect(component.maxRangeEndPage()).toBe(10);

      // 3 pages (8, 9, 10) is valid
      component.onEndPageChanged(10);
      expect(component.rangeEndPage()).toBe(10);
      expect(component.selectedPageCount()).toBe(3);
      expect(component.isRangeValid()).toBeTrue();

      // 4 pages (8..11) exceeds maximum 3 pages
      component.onEndPageChanged(11);
      expect(component.rangeEndPage()).toBe(11);
      expect(component.selectedPageCount()).toBe(4);
      expect(component.isRangeValid()).toBeFalse();

      // Out-of-bounds clamping on blur/change
      component.onEndPageChanged(99);
      expect(component.rangeEndPage()).toBe(20);
      expect(component.isRangeValid()).toBeFalse();

      component.onEndPageChanged(NaN);
      expect(component.rangeEndPage()).toBe(8);
      expect(component.isRangeValid()).toBeTrue();
    });

    it('should remove +1/+3/+5 preset buttons, remove star icon from extract button, use compact preview action buttons, and enforce max 3 pages in UI', async () => {
      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessmentId', 'asm_ui_check');
      fixture.detectChanges();

      component.fileType.set('pdf');
      component.totalPages.set(19);
      component.currentPageNumber.set(6);
      component.currentDataUrl.set('data:image/webp;base64,mockpage');
      component.currentStep.set('PREVIEW_AND_PAGE');
      component.setPageScopeMode('PAGE_RANGE');
      component.rangeStartPage.set(3);
      component.rangeEndPage.set(5);
      fixture.detectChanges();

      const hostEl = fixture.nativeElement as HTMLElement;

      // 1. +1, +3, +5 preset buttons must not exist
      expect(hostEl.querySelector('[data-testid="preset-1-btn"]')).toBeNull();
      expect(hostEl.querySelector('[data-testid="preset-3-btn"]')).toBeNull();
      expect(hostEl.querySelector('[data-testid="preset-5-btn"]')).toBeNull();
      const rangeBar = hostEl.querySelector('[data-testid="page-range-controls"]') as HTMLElement;
      expect(rangeBar).toBeTruthy();
      expect(rangeBar.querySelectorAll('button').length).toBe(0);

      // 2. Extract button must not contain any star/sparkle icon
      const extractBtn = hostEl.querySelector('[data-testid="start-ai-extraction-btn"]') as HTMLButtonElement;
      expect(extractBtn).toBeTruthy();
      expect(extractBtn.querySelector('app-icon')).toBeNull();
      expect(extractBtn.querySelector('svg')).toBeNull();
      expect(extractBtn.disabled).toBeFalse();

      // 3. Preview action buttons container wraps cleanly on mobile, stays single-row on desktop, and buttons use compact styling
      const actionsContainer = hostEl.querySelector('[data-testid="preview-action-buttons"]') as HTMLElement;
      expect(actionsContainer.classList.contains('flex-wrap')).toBeTrue();
      expect(actionsContainer.classList.contains('md:flex-nowrap')).toBeTrue();
      const manualShortcutBtn = hostEl.querySelector('[data-testid="manual-crop-shortcut-btn"]') as HTMLButtonElement;
      expect(manualShortcutBtn.classList.contains('whitespace-nowrap')).toBeTrue();
      expect(manualShortcutBtn.classList.contains('py-1.5')).toBeTrue();
      expect(extractBtn.classList.contains('whitespace-nowrap')).toBeTrue();
      expect(extractBtn.classList.contains('py-1.5')).toBeTrue();

      // 4. Exceeding 3 pages (e.g. typing 6 -> pages 3..6 = 4 pages) disables extract button and shows max 3 error
      const endInput = hostEl.querySelector('[data-testid="range-end-input"]') as HTMLInputElement;
      expect(endInput.getAttribute('max')).toBe('5');
      endInput.value = '6';
      endInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(component.selectedPageCount()).toBe(4);
      expect(component.isRangeValid()).toBeFalse();
      expect(extractBtn.disabled).toBeTrue();
      const limitError = hostEl.querySelector('[data-testid="page-range-limit-error"]') as HTMLElement;
      expect(limitError).toBeTruthy();
      expect(limitError.textContent).toContain('3');

      // 5. Calling startAiExtraction directly when range > 3 pages blocks HTTP and shows 3-page error
      await component.startAiExtraction();
      httpTestingController.expectNone('/api/v1/assessments/ai-extract-questions');
      expect(component.errorMessage()).toContain('3');

      // 6. Out-of-bounds or inverted range (e.g. start > end) shows accurate range bounds error rather than max-3 error
      const startInput = hostEl.querySelector('[data-testid="range-start-input"]') as HTMLInputElement;
      startInput.value = '8';
      startInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(component.isRangeValid()).toBeFalse();
      expect(extractBtn.disabled).toBeTrue();
      const boundsError = hostEl.querySelector('[data-testid="page-range-limit-error"]') as HTMLElement;
      expect(boundsError.textContent).toContain('19');
      expect(boundsError.textContent).not.toContain('أقصى حد 3');
    });

    it('should clamp cached session range (even without totalPages), reset stale range on file switch, and handle mixed file drop', async () => {
      component.pageScopeMode.set('PAGE_RANGE');
      (component as any).restoreCachedSession({
        fileName: 'big_exam.pdf',
        fileType: 'pdf',
        file: null,
        pageNumber: 3,
        canvas: null,
        dataUrl: 'data:image/webp;base64,mock',
        lastSelectedRange: { startPage: 3, endPage: 8 }
      });

      expect(component.rangeStartPage()).toBe(3);
      expect(component.rangeEndPage()).toBe(5);
      expect(component.selectedPageCount()).toBe(3);
      expect(component.isRangeValid()).toBeTrue();

      // Switching to a different smaller PDF must reset stale range state
      const smallerPdf = new File(['%PDF-1.4 small'], 'small_5p.pdf', { type: 'application/pdf' });
      component.handleSelectedFile(smallerPdf);
      expect(component.pageScopeMode()).toBe('CURRENT_PAGE');
      expect(component.rangeStartPage()).toBe(1);
      expect(component.rangeEndPage()).toBe(1);

      const c = document.createElement('canvas');
      c.width = 10;
      c.height = 10;
      spyOn<any>(component, 'loadImageFileToCanvas').and.resolveTo({
        fileName: 'page.png',
        canvas: c,
        dataUrl: 'data:image/webp;base64,img'
      });

      const imgs = [1, 2, 3, 4, 5].map((i) => new File(['x'], `p${i}.png`, { type: 'image/png' }));
      await (component as any).processMultipleImages(imgs);
      expect(component.totalPages()).toBe(5);
      expect(component.rangeStartPage()).toBe(1);
      expect(component.rangeEndPage()).toBe(3);
      expect(component.isRangeValid()).toBeTrue();

      // Dropping 1 image + 1 unrelated file should use single-image path (no "(+0 صور)")
      const singleImg = new File(['x'], 'only_one.png', { type: 'image/png' });
      const ignoredTxt = new File(['y'], 'notes.txt', { type: 'text/plain' });
      spyOn(component, 'handleSelectedFile');
      component.handleSelectedFiles([singleImg, ignoredTxt]);
      expect(component.handleSelectedFile).toHaveBeenCalledWith(singleImg);
    });

    it('should sequentially extract questions from multiple pages in range', async () => {
      component.setPageScopeMode('PAGE_RANGE');
      component.rangeStartPage.set(1);
      component.rangeEndPage.set(2);
      component.totalPages.set(10);
      component.fileType.set('pdf');
      component.currentPageNumber.set(1);

      const mockCanvas1 = document.createElement('canvas');
      mockCanvas1.width = 100;
      mockCanvas1.height = 100;
      component.currentCanvas = mockCanvas1;
      component.currentDataUrl.set('data:image/webp;base64,page1');

      const mockCanvas2 = document.createElement('canvas');
      mockCanvas2.width = 100;
      mockCanvas2.height = 100;
      const mockViewer = {
        renderPageToDataUrl: jasmine.createSpy('renderPageToDataUrl').and.resolveTo({
          canvas: mockCanvas2,
          dataUrl: 'data:image/webp;base64,page2'
        })
      };
      (component as any).pdfViewer = () => mockViewer;

      const extractionPromise = component.startAiExtraction();

      const req1 = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      expect(req1.request.body.imageBase64).toBe('data:image/webp;base64,page1');
      req1.flush({
        success: true,
        data: {
          questions: [
            {
              question_text: 'Question from page 1',
              options: ['A', 'B', 'C', 'D'],
              correct_option_index: 0,
              has_geometry_diagram: false,
              points: 1
            }
          ],
          count: 1
        }
      });

      await new Promise(r => setTimeout(r, 10));

      const req2 = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      expect(req2.request.body.imageBase64).toBe('data:image/webp;base64,page2');
      req2.flush({
        success: true,
        data: {
          questions: [
            {
              question_text: 'Question from page 2',
              options: ['1', '2', '3', '4'],
              correct_option_index: 1,
              has_geometry_diagram: false,
              points: 2
            }
          ],
          count: 1
        }
      });

      await extractionPromise;

      expect(component.stagedQuestions().length).toBe(2);
      expect(component.stagedQuestions()[0].pageNumber).toBe(1);
      expect(component.stagedQuestions()[0].question_text).toBe('Question from page 1');
      expect(component.stagedQuestions()[1].pageNumber).toBe(2);
      expect(component.stagedQuestions()[1].question_text).toBe('Question from page 2');
      expect(component.currentPageNumber()).toBe(2);
      expect(component.currentStep()).toBe('STAGING_REVIEW');
    });
  });

  describe('PDF Page Memory & Session Isolation', () => {
    it('should persist page to sessionStorage on page change and restore it', () => {
      const assessmentId = 'asm_test_session_1';
      const fileName = 'unit3_math.pdf';
      (component as any).assessmentId = () => assessmentId;
      component.fileName.set(fileName);

      component.onPdfPageChanged(7);
      expect(component.currentPageNumber()).toBe(7);

      const stored = component.getStoredPageFromSessionStorage(assessmentId, fileName);
      expect(stored).toBe(7);
    });

    it('should reset currentPageNumber to 1 when a different file is selected', () => {
      component.fileName.set('original_book.pdf');
      component.currentPageNumber.set(15);

      const newFile = new File(['content'], 'new_chapter.pdf', { type: 'application/pdf' });
      component.handleSelectedFile(newFile);

      expect(component.fileName()).toBe('new_chapter.pdf');
      expect(component.currentPageNumber()).toBe(1);
    });

    it('should return to PREVIEW_AND_PAGE step after insertSelectedQuestions', () => {
      component.currentStep.set('STAGING_REVIEW');
      component.stagedQuestions.set([
        {
          id: 'q_test_1',
          checked: true,
          question_text: 'Sample question',
          type: 'MCQ',
          options: ['A', 'B'],
          correct_option_index: 0,
          points: 1,
          has_geometry_diagram: false
        }
      ]);

      component.insertSelectedQuestions();

      expect(component.currentStep()).toBe('PREVIEW_AND_PAGE');
      expect(component.isOpen()).toBeFalse();
    });

    it('should use fallbackDraftId so empty assessmentId drafts never collide', () => {
      (component as any).assessmentId = () => '';
      const effId = component.getEffectiveAssessmentId();
      expect(effId).toBeTruthy();
      expect(effId.startsWith('draft_asm_')).toBeTrue();
    });

    it('should strictly isolate sessions between different assessments so assessment 2 does not inherit assessment 1 file or page', () => {
      const sessionAsm1: ICachedFileSession = {
        fileName: 'quiz1_exam.pdf',
        fileType: 'pdf',
        file: new File(['mock content'], 'quiz1_exam.pdf', { type: 'application/pdf' }),
        pageNumber: 30,
        canvas: document.createElement('canvas'),
        dataUrl: 'data:image/webp;base64,mock',
        totalPages: 45
      };

      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessmentId', 'assessment_quiz_1');
      fixture.componentRef.setInput('existingSession', sessionAsm1);
      fixture.detectChanges();

      expect(component.fileName()).toBe('quiz1_exam.pdf');
      expect(component.currentPageNumber()).toBe(30);

      // Now switch to Assessment 2 (e.g. homework) with NO session
      fixture.componentRef.setInput('assessmentId', 'assessment_homework_2');
      fixture.componentRef.setInput('existingSession', null);
      fixture.detectChanges();

      // Assessment 2 must start fresh on UPLOAD_AND_SELECT with empty file and page 1
      expect(component.fileName()).toBe('');
      expect(component.uploadedFile()).toBeNull();
      expect(component.currentPageNumber()).toBe(1);
      expect(component.currentStep()).toBe('UPLOAD_AND_SELECT');
      expect(component.currentCanvas).toBeNull();
      expect(component.currentDataUrl()).toBeNull();
    });

    it('should restore last viewed page when re-selecting the same file for the assessment', () => {
      const assessmentId = 'asm_test_restore_page';
      const fileName = 'unit_math_40_pages.pdf';
      (component as any).assessmentId = () => assessmentId;

      component.persistPageToSessionStorage(assessmentId, fileName, 30);

      const file = new File(['mock pdf content'], fileName, { type: 'application/pdf' });
      component.handleSelectedFile(file);

      expect(component.fileName()).toBe(fileName);
      expect(component.currentPageNumber()).toBe(30);
    });

    it('should configure narrower width and taller height on modal window for tablet and desktop viewports', () => {
      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessmentId', 'asm_layout_test');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const modalWin = hostEl.querySelector('.modal-window');
      expect(modalWin).toBeTruthy();
      expect(modalWin?.classList.contains('md:max-w-3xl')).toBeTrue();
      expect(modalWin?.classList.contains('lg:max-w-[820px]')).toBeTrue();
      expect(modalWin?.classList.contains('h-full')).toBeTrue();
      expect(modalWin?.classList.contains('max-h-full')).toBeTrue();
      expect(modalWin?.classList.contains('max-w-5xl')).toBeFalse();
      expect(modalWin?.classList.contains('lg:h-[calc(100dvh-10.5rem)]')).toBeFalse();
    });

    it('should compress oversized canvas for AI payload while preserving small canvases verbatim', () => {
      const smallCanvas = document.createElement('canvas');
      smallCanvas.width = 800;
      smallCanvas.height = 1000;
      expect(component.getOptimizedAiBase64(smallCanvas, 'data:image/webp;base64,small')).toBe('data:image/webp;base64,small');

      const largeCanvas = document.createElement('canvas');
      largeCanvas.width = 2400;
      largeCanvas.height = 3200;
      const optimized = component.getOptimizedAiBase64(largeCanvas, 'data:image/webp;base64,huge');
      expect(optimized.startsWith('data:image/')).toBeTrue();
      expect(optimized).not.toBe('data:image/webp;base64,huge');
    });

    it('should extract multiple uploaded images sequentially', async () => {
      const c1 = document.createElement('canvas');
      c1.width = 100;
      c1.height = 100;
      const c2 = document.createElement('canvas');
      c2.width = 100;
      c2.height = 100;

      component.fileType.set('image');
      component.uploadedImages.set([
        { fileName: 'img1.png', canvas: c1, dataUrl: 'data:image/webp;base64,img1' },
        { fileName: 'img2.png', canvas: c2, dataUrl: 'data:image/webp;base64,img2' }
      ]);
      component.totalPages.set(2);
      component.currentPageNumber.set(1);
      component.currentCanvas = c1;
      component.currentDataUrl.set('data:image/webp;base64,img1');
      component.pageScopeMode.set('PAGE_RANGE');
      component.rangeStartPage.set(1);
      component.rangeEndPage.set(2);

      const extractionPromise = component.startAiExtraction();

      const req1 = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      expect(req1.request.body.imageBase64).toBe('data:image/webp;base64,img1');
      req1.flush({
        success: true,
        data: {
          questions: [{ question_text: 'Image 1 Q', options: ['A', 'B'], correct_option_index: 0, has_geometry_diagram: false, points: 1 }]
        }
      });

      await new Promise(r => setTimeout(r, 10));

      const req2 = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      expect(req2.request.body.imageBase64).toBe('data:image/webp;base64,img2');
      req2.flush({
        success: true,
        data: {
          questions: [{ question_text: 'Image 2 Q', options: ['C', 'D'], correct_option_index: 1, has_geometry_diagram: false, points: 2 }]
        }
      });

      await extractionPromise;

      expect(component.stagedQuestions().length).toBe(2);
      expect(component.stagedQuestions()[0].question_text).toBe('Image 1 Q');
      expect(component.stagedQuestions()[1].question_text).toBe('Image 2 Q');
      expect(component.currentStep()).toBe('STAGING_REVIEW');
    });

    it('should preserve extracted questions on partial 504 failure during multi-page batch', async () => {
      component.setPageScopeMode('PAGE_RANGE');
      component.rangeStartPage.set(1);
      component.rangeEndPage.set(2);
      component.totalPages.set(5);
      component.fileType.set('pdf');
      component.currentPageNumber.set(1);

      const mockCanvas1 = document.createElement('canvas');
      mockCanvas1.width = 100;
      mockCanvas1.height = 100;
      component.currentCanvas = mockCanvas1;
      component.currentDataUrl.set('data:image/webp;base64,page1');

      const mockCanvas2 = document.createElement('canvas');
      mockCanvas2.width = 100;
      mockCanvas2.height = 100;
      const mockViewer = {
        renderPageToDataUrl: jasmine.createSpy('renderPageToDataUrl').and.resolveTo({
          canvas: mockCanvas2,
          dataUrl: 'data:image/webp;base64,page2'
        })
      };
      (component as any).pdfViewer = () => mockViewer;

      const extractionPromise = component.startAiExtraction();

      const req1 = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      req1.flush({
        success: true,
        data: {
          questions: [{ question_text: 'Saved Q from Page 1', options: ['A', 'B'], correct_option_index: 0, has_geometry_diagram: false, points: 1 }]
        }
      });

      await new Promise(r => setTimeout(r, 10));

      const req2 = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      req2.flush('An error occurred with your deployment', { status: 504, statusText: 'Gateway Timeout' });

      await extractionPromise;

      expect(component.stagedQuestions().length).toBe(1);
      expect(component.stagedQuestions()[0].question_text).toBe('Saved Q from Page 1');
      expect(component.currentStep()).toBe('STAGING_REVIEW');
      expect(component.errorMessage()).toContain('2');
    });

    it('should format 504 deployment timeout into clear Arabic guidance when all pages fail', async () => {
      component.currentDataUrl.set('data:image/webp;base64,page1');
      component.fileType.set('image');

      const extractionPromise = component.startAiExtraction();

      const req = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      req.flush('An error occurred with your deployment', { status: 504, statusText: 'Gateway Timeout' });

      await extractionPromise;

      expect(component.errorMessage()).toContain('504');
    });

    it('should persist uploaded file, last page, and staged questions in IndexedDB across refresh while keeping assessments strictly isolated', async () => {
      const sessionService = TestBed.inject(AiExtractionSessionService);
      const asmId = `asm_persist_${Date.now()}`;
      const otherAsmId = `asm_other_${Date.now()}`;

      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessmentId', asmId);
      fixture.detectChanges();

      const pdfFile = new File(['%PDF-1.4 sample'], 'persist_exam.pdf', { type: 'application/pdf' });
      component.handleSelectedFile(pdfFile);

      const canvas = document.createElement('canvas');
      canvas.width = 200;
      canvas.height = 300;
      component.onPdfPageRendered({
        pageNumber: 14,
        totalPages: 40,
        canvas,
        blob: new Blob(['p14'], { type: 'image/webp' }),
        dataUrl: 'data:image/webp;base64,p14data',
        width: 200,
        height: 300
      });

      const extractPromise = component.startAiExtraction();
      const req = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      req.flush({
        success: true,
        data: {
          questions: [
            {
              question_text: 'سؤال محفوظ من الصفحة 14',
              options: ['1', '2', '3', '4'],
              correct_option_index: 2,
              has_geometry_diagram: false,
              points: 5
            }
          ]
        }
      });
      await extractPromise;

      component.close();
      // Allow async IndexedDB saveSession transaction to fully commit
      await new Promise((r) => setTimeout(r, 200));

      // Simulate full browser reload: destroy component and wipe in-memory cache
      fixture.destroy();
      sessionService.clearMemoryCache();

      const fixtureAfterRefresh = TestBed.createComponent(AiQuestionExtractionModalComponent);
      const compAfterRefresh = fixtureAfterRefresh.componentInstance;
      fixtureAfterRefresh.componentRef.setInput('isOpen', true);
      fixtureAfterRefresh.componentRef.setInput('assessmentId', asmId);
      fixtureAfterRefresh.componentRef.setInput('existingSession', null);
      fixtureAfterRefresh.detectChanges();

      // Poll until async IndexedDB restore completes
      for (let i = 0; i < 20 && !compAfterRefresh.fileName(); i++) {
        await new Promise((r) => setTimeout(r, 25));
        fixtureAfterRefresh.detectChanges();
      }

      expect(compAfterRefresh.fileName()).toBe('persist_exam.pdf');
      expect(compAfterRefresh.uploadedFile() instanceof File).toBeTrue();
      expect(compAfterRefresh.currentPageNumber()).toBe(14);
      expect(compAfterRefresh.totalPages()).toBe(40);
      expect(compAfterRefresh.stagedQuestions().length).toBe(1);
      expect(compAfterRefresh.stagedQuestions()[0].question_text).toBe('سؤال محفوظ من الصفحة 14');
      expect(compAfterRefresh.currentStep()).toBe('STAGING_REVIEW');

      // Switching to another assessment must remain strictly isolated
      fixtureAfterRefresh.componentRef.setInput('assessmentId', otherAsmId);
      fixtureAfterRefresh.componentRef.setInput('existingSession', null);
      fixtureAfterRefresh.detectChanges();
      await new Promise((r) => setTimeout(r, 50));

      expect(compAfterRefresh.fileName()).toBe('');
      expect(compAfterRefresh.uploadedFile()).toBeNull();
      expect(compAfterRefresh.currentPageNumber()).toBe(1);
      expect(compAfterRefresh.stagedQuestions().length).toBe(0);
      expect(compAfterRefresh.currentStep()).toBe('UPLOAD_AND_SELECT');

      await sessionService.deleteSession(asmId);
      fixtureAfterRefresh.destroy();
    });

    it('should disambiguate duplicate MCQ options and pad fewer than 2 options in insertSelectedQuestions', async () => {
      let emitted: any[] = [];
      component.questionsExtracted.subscribe((qs) => (emitted = qs));

      component.stagedQuestions.set([
        {
          id: 'q_dup_opts',
          checked: true,
          question_text: 'سؤال بخيارات مكررة من AI',
          type: 'MCQ',
          options: ['4', '4', '8', ''],
          correct_option_index: 1,
          points: 2,
          has_geometry_diagram: false
        },
        {
          id: 'q_one_opt',
          checked: true,
          question_text: 'سؤال بخيار واحد',
          type: 'MCQ',
          options: ['نعم', '', '', ''],
          correct_option_index: 0,
          points: 3,
          has_geometry_diagram: false
        }
      ]);
      component.isOpen.set(true);

      await component.insertSelectedQuestions();

      expect(emitted.length).toBe(2);
      expect(emitted[0].options).toEqual(['4', '4 (2)', '8']);
      expect(emitted[0].correctOptionIndex).toBe(1);
      expect(emitted[1].options.length).toBe(2);
      expect(new Set(emitted[1].options).size).toBe(2);
    });

    it('should honor defaultModuleIndex = 2 in two-module mode and allow per-question module assignment on emit', async () => {
      const emitted: IAdminAssessmentQuestion[] = [];
      component.questionsExtracted.subscribe((qs) => emitted.push(...qs));

      fixture.componentRef.setInput('assessmentId', 'asm_m2_ai_modal');
      fixture.componentRef.setInput('isMultiModule', true);
      fixture.componentRef.setInput('defaultModuleIndex', 2);
      component.isOpen.set(true);
      fixture.detectChanges();

      expect(component.targetModuleIndex()).toBe(2);

      component.stagedQuestions.set([
        {
          id: 'q_m2_1',
          checked: true,
          question_text: 'سؤال موديول 2',
          type: 'MCQ',
          options: ['1', '2', '3', '4'],
          correct_option_index: 0,
          points: 5,
          has_geometry_diagram: false,
          moduleIndex: 2
        },
        {
          id: 'q_m2_to_m1',
          checked: true,
          question_text: 'سؤال تم تحويله لموديول 1',
          type: 'MCQ',
          options: ['5', '6', '7', '8'],
          correct_option_index: 1,
          points: 5,
          has_geometry_diagram: false,
          moduleIndex: 2
        }
      ]);

      const secondQ = component.stagedQuestions()[1];
      component.setStagedQuestionModule(secondQ, 1);

      await component.insertSelectedQuestions();

      expect(emitted.length).toBe(2);
      expect(emitted[0].moduleIndex).toBe(2);
      expect(emitted[1].moduleIndex).toBe(1);
    });

    it('should stay on PREVIEW_AND_PAGE when switching from STAGING_REVIEW even when existingSession updates from parent', () => {
      const asmId = 'asm_preview_step_lock';
      const pdfFile = new File(['%PDF-1.4 preview'], 'preview.pdf', { type: 'application/pdf' });

      let latestEmittedSession: ICachedFileSession | null = null;
      component.fileSessionCached.subscribe((s) => {
        latestEmittedSession = s;
        fixture.componentRef.setInput('existingSession', s);
        fixture.detectChanges();
      });

      fixture.componentRef.setInput('assessmentId', asmId);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.handleSelectedFile(pdfFile);
      component.stagedQuestions.set([
        {
          id: 'q_staged_1',
          checked: true,
          pageNumber: 4,
          question_text: 'سؤال مستخرج',
          type: 'MCQ',
          options: ['1', '2', '3', '4'],
          correct_option_index: 0,
          points: 1,
          has_geometry_diagram: false
        }
      ]);
      component.goToStep('STAGING_REVIEW');
      fixture.detectChanges();

      expect(component.currentStep()).toBe('STAGING_REVIEW');

      // User clicks "Page Preview" tab while staged questions exist
      const previewTabBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="step-preview-tab-btn"]');
      expect(previewTabBtn).toBeTruthy();
      previewTabBtn!.click();
      fixture.detectChanges();

      expect(component.currentStep()).toBe('PREVIEW_AND_PAGE');

      // Simulate PdfPageViewer emitting pageRendered while Step 2 is open, echoing existingSession back via parent
      const mockCanvas = document.createElement('canvas');
      mockCanvas.width = 100;
      mockCanvas.height = 100;
      component.onPdfPageRendered({
        pageNumber: 4,
        totalPages: 10,
        canvas: mockCanvas,
        blob: new Blob(['p4'], { type: 'image/webp' }),
        dataUrl: 'data:image/webp;base64,p4',
        width: 100,
        height: 100
      });
      fixture.detectChanges();

      expect(latestEmittedSession).toBeTruthy();
      expect(component.currentStep()).toBe('PREVIEW_AND_PAGE');
    });

    it('should render cached currentDataUrl fallback in PREVIEW_AND_PAGE when PDF File object is unavailable', () => {
      fixture.componentRef.setInput('assessmentId', 'asm_pdf_fallback');
      fixture.componentRef.setInput('isOpen', true);
      component.fileType.set('pdf');
      component.uploadedFile.set(null);
      component.currentDataUrl.set('data:image/webp;base64,cachedFallback');
      component.goToStep('PREVIEW_AND_PAGE');
      fixture.detectChanges();

      expect(component.canPreviewPage()).toBeTrue();
      const fallbackEl = fixture.nativeElement.querySelector('[data-testid="pdf-fallback-preview"]');
      expect(fallbackEl).toBeTruthy();
    });
  });

  describe('Google Drive & Cloud File Picker Resilience', () => {
    it('should include both application/pdf MIME type and .pdf extension in file input accept attribute', () => {
      fixture.componentRef.setInput('isOpen', true);
      component.currentStep.set('UPLOAD_AND_SELECT');
      fixture.detectChanges();

      const inputEl: HTMLInputElement | null = fixture.nativeElement.querySelector('input[type="file"]');
      expect(inputEl).toBeTruthy();
      const accept = inputEl?.getAttribute('accept') || '';
      expect(accept).toContain('application/pdf');
      expect(accept).toContain('.pdf');
      expect(accept).toContain('image/*');
    });

    it('should detect and materialize a Google Drive PDF with missing extension and octet-stream MIME via magic bytes', async () => {
      const drivePdfFile = new File(['%PDF-1.7\n1 0 obj\n<<>>\nendobj'], '1000048291', {
        type: 'application/octet-stream'
      });

      await component.ingestUserSelectedFiles([drivePdfFile]);

      expect(component.errorMessage()).toBeNull();
      expect(component.fileType()).toBe('pdf');
      expect(component.fileName()).toBe('1000048291.pdf');
      expect(component.uploadedFile()?.type).toBe('application/pdf');
      expect(component.currentStep()).toBe('UPLOAD_AND_SELECT');
    });

    it('should detect a Google Drive PNG image with empty MIME and missing extension via magic bytes', async () => {
      const pngHeader = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
      const driveImgFile = new File([pngHeader], 'drive_photo_99', { type: '' });

      spyOn(component as any, 'processImageFile');
      await component.ingestUserSelectedFiles([driveImgFile]);

      expect(component.errorMessage()).toBeNull();
      expect(component.fileType()).toBe('image');
      expect(component.fileName()).toBe('drive_photo_99.png');
      expect(component.uploadedFile()?.type).toBe('image/png');
    });

    it('should display a clear cloud storage error when an empty or unreadable Google Drive file is selected', async () => {
      const emptyDriveFile = new File([], 'cloud_failed.pdf', { type: 'application/pdf' });

      await component.ingestUserSelectedFiles([emptyDriveFile]);

      expect(component.errorMessage()).toBeTruthy();
      expect(component.isProcessing()).toBeFalse();
      expect(component.currentStep()).toBe('UPLOAD_AND_SELECT');
    });

    it('should reset file input value in onFileInputChanged so retrying the same cloud file triggers change again', () => {
      const drivePdfFile = new File(['%PDF-1.4 test'], 'retry_exam.pdf', { type: 'application/pdf' });
      const ingestSpy = spyOn(component, 'ingestUserSelectedFiles').and.returnValue(Promise.resolve());
      const fakeInput = {
        files: [drivePdfFile],
        value: 'C:\\fakepath\\retry_exam.pdf'
      } as unknown as HTMLInputElement;

      component.onFileInputChanged({ target: fakeInput } as unknown as Event);

      expect(fakeInput.value).toBe('');
      expect(ingestSpy).toHaveBeenCalledWith([drivePdfFile]);
    });
  });

  describe('Cross-Device Cloud PDF & Image Sync', () => {
    it('should upload selected PDF to Cloudinary raw endpoint and PATCH lightweight metadata to backend', async () => {
      const validMongoId = '65f0a1b2c3d4e5f60718293a';
      const emittedSources: any[] = [];
      component.extractionSourceUpdated.subscribe((src) => emittedSources.push(src));

      fixture.componentRef.setInput('assessmentId', validMongoId);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const pdfBytes = '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF';
      const pdfFile = new File([pdfBytes], 'chapter4_exam.pdf', { type: 'application/pdf' });

      const fetchSpy = spyOn(window, 'fetch').and.callFake(async (url: RequestInfo | URL, init?: RequestInit) => {
        expect(String(url)).toContain('/raw/upload');
        expect(init?.method).toBe('POST');
        const fd = init?.body as FormData;
        const uploadedEntry = fd.get('file') as File;
        expect(uploadedEntry.name.endsWith('.bin')).toBeTrue();
        return new Response(
          JSON.stringify({
            secure_url: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/source_99.bin',
            public_id: 'spider-math-extraction-sources/source_99.bin'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      const waitForRequest = async (url: string, timeoutMs = 1500) => {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
          const matches = httpTestingController.match(url);
          if (matches.length > 0) return matches[0];
          await new Promise((r) => setTimeout(r, 10));
        }
        return httpTestingController.expectOne(url);
      };

      component.handleSelectedFile(pdfFile);
      const sigReq = await waitForRequest('/api/v1/assessments/upload-signature?target=extraction_pdf');
      expect(sigReq.request.method).toBe('GET');
      sigReq.flush({
        success: true,
        data: {
          signature: 'abc123sig',
          timestamp: 1700000000,
          folder: 'spider-math-extraction-sources',
          apiKey: 'demo_key',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/raw/upload',
          resourceType: 'raw'
        }
      });

      const patchReq = await waitForRequest(`/api/v1/admin/assessments/${validMongoId}/extraction-source`);
      expect(patchReq.request.method).toBe('PATCH');
      expect(patchReq.request.body.extraction_source.file_url).toContain('spider-math-extraction-sources/source_99.bin');
      expect(patchReq.request.body.extraction_source.file_type).toBe('pdf');
      expect(patchReq.request.body.extraction_source.resource_type).toBe('raw');
      patchReq.flush({ success: true, data: { id: validMongoId } });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(component.remoteFileUrl()).toContain('source_99.bin');
      expect(emittedSources.length).toBeGreaterThan(0);
      expect(emittedSources[emittedSources.length - 1].publicId).toBe('spider-math-extraction-sources/source_99.bin');
      expect(component.isUploadingRemoteFile()).toBeFalse();
    });

    it('should automatically hydrate full multi-page PDF on Device B from remoteFileUrl with signed fallback on 401', async () => {
      const validMongoId = '65f0a1b2c3d4e5f60718293b';
      const remoteUrl = 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/restricted.pdf';
      const signedUrl = 'https://api.cloudinary.com/v1_1/demo/raw/download?signature=ok';
      const pdfBytes = new TextEncoder().encode('%PDF-1.4\n%MultiPageBook\n%%EOF');

      spyOn(window, 'fetch').and.callFake(async (url: RequestInfo | URL) => {
        if (String(url) === remoteUrl) {
          return new Response('Unauthorized', { status: 401 });
        }
        if (String(url) === signedUrl) {
          return new Response(pdfBytes, { status: 200, headers: { 'Content-Type': 'application/octet-stream' } });
        }
        return new Response('Not Found', { status: 404 });
      });

      const deviceBSession: ICachedFileSession = {
        fileName: 'term2_book.pdf',
        fileType: 'pdf',
        file: null,
        pageNumber: 7,
        canvas: null,
        dataUrl: null,
        totalPages: 18,
        remoteFileUrl: remoteUrl,
        remotePublicId: 'spider-math-extraction-sources/restricted.pdf',
        remoteResourceType: 'raw'
      };

      fixture.componentRef.setInput('assessmentId', validMongoId);
      fixture.componentRef.setInput('existingSession', deviceBSession);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      await new Promise((r) => setTimeout(r, 30));

      const signedReq = httpTestingController.expectOne(
        `/api/v1/assessments/extraction-source-download?publicId=${encodeURIComponent('spider-math-extraction-sources/restricted.pdf')}`
      );
      expect(signedReq.request.method).toBe('GET');
      signedReq.flush({ success: true, data: { downloadUrl: signedUrl } });

      await new Promise((r) => setTimeout(r, 60));
      fixture.detectChanges();

      expect(component.isDownloadingRemoteFile()).toBeFalse();
      expect(component.remoteDownloadError()).toBeNull();
      expect(component.uploadedFile() instanceof File).toBeTrue();
      expect(component.uploadedFile()!.type).toBe('application/pdf');
      expect(component.uploadedFile()!.name).toBe('term2_book.pdf');
      expect(component.currentPageNumber()).toBe(7);
      expect(component.totalPages()).toBe(18);
      expect(component.currentStep()).toBe('PREVIEW_AND_PAGE');

      const sessionService = TestBed.inject(AiExtractionSessionService);
      await sessionService.deleteSession(validMongoId);
    });

    it('should show non-blocking warning without failing local preview when PDF exceeds 10MB cloud limit', async () => {
      const validMongoId = '65f0a1b2c3d4e5f60718293c';
      fixture.componentRef.setInput('assessmentId', validMongoId);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const bigPdf = new File(['%PDF-1.4'], 'huge_textbook.pdf', { type: 'application/pdf' });
      Object.defineProperty(bigPdf, 'size', { value: 12 * 1024 * 1024 });

      component.handleSelectedFile(bigPdf);
      await new Promise((r) => setTimeout(r, 20));
      fixture.detectChanges();

      expect(component.currentStep()).toBe('UPLOAD_AND_SELECT');
      expect(component.uploadedFile()).toBe(bigPdf);
      expect(component.remoteSyncWarning()).toBeTruthy();
      expect(component.isUploadingRemoteFile()).toBeFalse();
    });

    it('should display retryable remoteDownloadError when cloud download fails and recover on retry', async () => {
      const validMongoId = '65f0a1b2c3d4e5f60718293d';
      const remoteUrl = 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/flaky.bin';
      const pdfBytes = new TextEncoder().encode('%PDF-1.4\n%%EOF');
      let attempts = 0;

      spyOn(window, 'fetch').and.callFake(async () => {
        attempts++;
        if (attempts === 1) {
          return new Response('Server Error', { status: 500 });
        }
        return new Response(pdfBytes, { status: 200 });
      });

      const session: ICachedFileSession = {
        fileName: 'flaky.pdf',
        fileType: 'pdf',
        file: null,
        pageNumber: 3,
        canvas: null,
        dataUrl: null,
        totalPages: 10,
        remoteFileUrl: remoteUrl,
        remotePublicId: null,
        remoteResourceType: 'raw'
      };

      fixture.componentRef.setInput('assessmentId', validMongoId);
      fixture.componentRef.setInput('existingSession', session);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      await new Promise((r) => setTimeout(r, 50));
      fixture.detectChanges();

      expect(component.remoteDownloadError()).toBeTruthy();
      expect(component.uploadedFile()).toBeNull();
      const retryBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="retry-remote-download-btn"]');
      expect(retryBtn).toBeTruthy();

      retryBtn!.click();
      await new Promise((r) => setTimeout(r, 50));
      fixture.detectChanges();

      expect(component.remoteDownloadError()).toBeNull();
      expect(component.uploadedFile() instanceof File).toBeTrue();
      expect(component.currentPageNumber()).toBe(3);

      const sessionService = TestBed.inject(AiExtractionSessionService);
      await sessionService.deleteSession(validMongoId);
    });

    it('should fall back to authenticated backend stream (?stream=1) when both direct CDN 401 and signed URL CORS fail', async () => {
      const validMongoId = '65f0a1b2c3d4e5f60718293e';
      const remoteUrl = 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/cors_blocked.bin';
      const signedUrl = 'https://api.cloudinary.com/v1_1/demo/raw/download?signature=cors';
      const pdfBytes = new TextEncoder().encode('%PDF-1.4\n%StreamedFallback\n%%EOF');

      spyOn(window, 'fetch').and.callFake(async (url: RequestInfo | URL) => {
        if (String(url) === remoteUrl) {
          return new Response('Unauthorized', { status: 401 });
        }
        if (String(url) === signedUrl) {
          throw new TypeError('Failed to fetch (CORS blocked)');
        }
        return new Response('Not Found', { status: 404 });
      });

      const session: ICachedFileSession = {
        fileName: 'cors_book.pdf',
        fileType: 'pdf',
        file: null,
        pageNumber: 4,
        canvas: null,
        dataUrl: null,
        totalPages: 12,
        remoteFileUrl: remoteUrl,
        remotePublicId: 'spider-math-extraction-sources/cors_blocked.bin',
        remoteResourceType: 'raw'
      };

      fixture.componentRef.setInput('assessmentId', validMongoId);
      fixture.componentRef.setInput('existingSession', session);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      await new Promise((r) => setTimeout(r, 30));

      const signedReq = httpTestingController.expectOne(
        `/api/v1/assessments/extraction-source-download?publicId=${encodeURIComponent('spider-math-extraction-sources/cors_blocked.bin')}`
      );
      signedReq.flush({ success: true, data: { downloadUrl: signedUrl } });

      await new Promise((r) => setTimeout(r, 30));

      const streamReq = httpTestingController.expectOne(
        `/api/v1/assessments/extraction-source-download?publicId=${encodeURIComponent('spider-math-extraction-sources/cors_blocked.bin')}&stream=1`
      );
      expect(streamReq.request.responseType).toBe('arraybuffer');
      streamReq.flush(pdfBytes.buffer.slice(0));

      await new Promise((r) => setTimeout(r, 50));
      fixture.detectChanges();

      expect(component.remoteDownloadError()).toBeNull();
      expect(component.uploadedFile() instanceof File).toBeTrue();
      expect(component.uploadedFile()!.name).toBe('cors_book.pdf');
      expect(component.currentPageNumber()).toBe(4);

      const sessionService = TestBed.inject(AiExtractionSessionService);
      await sessionService.deleteSession(validMongoId);
    });

    it('should still PATCH Quiz A extraction_source when teacher switches to Quiz B before Cloudinary upload completes', async () => {
      const quizA = '65f0a1b2c3d4e5f60718294a';
      const quizB = '65f0a1b2c3d4e5f60718294b';
      let resolveUpload!: (res: Response) => void;

      spyOn(window, 'fetch').and.callFake(
        () =>
          new Promise<Response>((resolve) => {
            resolveUpload = resolve;
          })
      );

      fixture.componentRef.setInput('assessmentId', quizA);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const pdfFile = new File(['%PDF-1.4\n%%EOF'], 'quiz_a_book.pdf', { type: 'application/pdf' });
      component.handleSelectedFile(pdfFile);

      let sigReqs = httpTestingController.match('/api/v1/assessments/upload-signature?target=extraction_pdf');
      for (let i = 0; i < 20 && sigReqs.length === 0; i++) {
        await new Promise((r) => setTimeout(r, 15));
        sigReqs = httpTestingController.match('/api/v1/assessments/upload-signature?target=extraction_pdf');
      }
      expect(sigReqs.length).toBe(1);
      const sigReq = sigReqs[0];
      sigReq.flush({
        success: true,
        data: {
          signature: 'sigA',
          timestamp: 1700000000,
          folder: 'spider-math-extraction-sources',
          apiKey: 'demo_key',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/raw/upload',
          resourceType: 'raw'
        }
      });

      await new Promise((r) => setTimeout(r, 20));

      // Teacher switches to Quiz B before Cloudinary responds
      fixture.componentRef.setInput('assessmentId', quizB);
      fixture.detectChanges();

      // Cloudinary finishes uploading Quiz A's PDF
      resolveUpload(
        new Response(
          JSON.stringify({
            secure_url: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/quiz_a.bin',
            public_id: 'spider-math-extraction-sources/quiz_a.bin'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      await new Promise((r) => setTimeout(r, 60));

      // Quiz A MUST still receive its PATCH so it does not lose its cloud URL or orphan the Cloudinary file
      const patchReq = httpTestingController.expectOne(`/api/v1/admin/assessments/${quizA}/extraction-source`);
      expect(patchReq.request.method).toBe('PATCH');
      expect(patchReq.request.body.extraction_source.file_url).toContain('quiz_a.bin');
      patchReq.flush({ success: true, data: { id: quizA } });

      // Quiz B UI must remain clean (not polluted by Quiz A's URL)
      expect(component.remoteFileUrl()).toBeNull();

      const sessionService = TestBed.inject(AiExtractionSessionService);
      await sessionService.deleteSession(quizA);
      await sessionService.deleteSession(quizB);
    });

    it('should preserve remote cloud metadata when useFileForManualSlicing() emits manualSlicingRequested', () => {
      const validMongoId = '65f0a1b2c3d4e5f60718294c';
      const emittedSlicing: ICachedFileSession[] = [];
      component.manualSlicingRequested.subscribe((s) => emittedSlicing.push(s));

      fixture.componentRef.setInput('assessmentId', validMongoId);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.fileName.set('geom.pdf');
      component.fileType.set('pdf');
      component.currentDataUrl.set('data:image/webp;base64,page2');
      component.currentPageNumber.set(2);
      component.totalPages.set(9);
      component.remoteFileUrl.set('https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/geom.bin');
      component.remotePublicId.set('spider-math-extraction-sources/geom.bin');
      component.remoteResourceType.set('raw');

      component.useFileForManualSlicing();

      const syncReq = httpTestingController.expectOne(`/api/v1/admin/assessments/${validMongoId}/extraction-source`);
      expect(syncReq.request.method).toBe('PATCH');
      syncReq.flush({ success: true, data: { id: validMongoId } });

      expect(emittedSlicing.length).toBe(1);
      expect(emittedSlicing[0].remoteFileUrl).toContain('geom.bin');
      expect(emittedSlicing[0].remotePublicId).toBe('spider-math-extraction-sources/geom.bin');
      expect(emittedSlicing[0].remoteResourceType).toBe('raw');
      expect(emittedSlicing[0].pageNumber).toBe(2);
    });

    it('should prevent stale sessionStorage page from overriding an explicitly synced remote pageNumber', () => {
      const validMongoId = '65f0a1b2c3d4e5f60718294d';
      component.persistPageToSessionStorage(validMongoId, 'exam.pdf', 9);

      const syncedSession: ICachedFileSession = {
        fileName: 'exam.pdf',
        fileType: 'pdf',
        file: new File(['%PDF-1.4'], 'exam.pdf', { type: 'application/pdf' }),
        pageNumber: 3,
        canvas: null,
        dataUrl: null,
        totalPages: 5,
        remoteFileUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/exam.bin',
        remoteUpdatedAt: '2026-11-25T14:00:00.000Z'
      };

      fixture.componentRef.setInput('assessmentId', validMongoId);
      fixture.componentRef.setInput('existingSession', syncedSession);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      expect(component.currentPageNumber()).toBe(3);
      expect(component.totalPages()).toBe(5);
    });

    it('should upload multiple images to Cloudinary and hydrate them on Device B preserving pageNumber', async () => {
      const validMongoId = '65f0a1b2c3d4e5f60718294e';
      // Build a real 1x1 PNG blob via canvas so Image decoding works cleanly in ChromeHeadless
      const makePngBlob = async (): Promise<Blob> => {
        const c = document.createElement('canvas');
        c.width = 4;
        c.height = 4;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(0, 0, 4, 4);
        return new Promise<Blob>((resolve) => c.toBlob((b) => resolve(b!), 'image/png'));
      };
      const pngBlob = await makePngBlob();
      const imgFile1 = new File([pngBlob], 'sheet1.png', { type: 'image/png' });
      const imgFile2 = new File([pngBlob], 'sheet2.png', { type: 'image/png' });

      let uploadIdx = 0;
      spyOn(window, 'fetch').and.callFake(async (url: RequestInfo | URL) => {
        const u = String(url);
        if (u.includes('/image/upload')) {
          uploadIdx++;
          return new Response(
            JSON.stringify({
              secure_url: `https://res.cloudinary.com/demo/image/upload/v1/spider-math-extraction-sources/img_${uploadIdx}.webp`,
              public_id: `spider-math-extraction-sources/img_${uploadIdx}`
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(pngBlob, { status: 200, headers: { 'Content-Type': 'image/png' } });
      });

      fixture.componentRef.setInput('assessmentId', validMongoId);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.handleSelectedFiles([imgFile1, imgFile2]);
      await new Promise((r) => setTimeout(r, 80));

      // Flush signature #1
      const sig1 = httpTestingController.expectOne('/api/v1/assessments/upload-signature?target=extraction_image');
      sig1.flush({
        success: true,
        data: {
          signature: 'imgsig1',
          timestamp: 1700000000,
          folder: 'spider-math-extraction-sources',
          apiKey: 'demo_key',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
          resourceType: 'image'
        }
      });

      await new Promise((r) => setTimeout(r, 60));

      // Flush signature #2
      const sig2 = httpTestingController.expectOne('/api/v1/assessments/upload-signature?target=extraction_image');
      sig2.flush({
        success: true,
        data: {
          signature: 'imgsig2',
          timestamp: 1700000001,
          folder: 'spider-math-extraction-sources',
          apiKey: 'demo_key',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
          resourceType: 'image'
        }
      });

      await new Promise((r) => setTimeout(r, 60));

      const patchReq = httpTestingController.expectOne(`/api/v1/admin/assessments/${validMongoId}/extraction-source`);
      expect(patchReq.request.method).toBe('PATCH');
      expect(patchReq.request.body.extraction_source.file_type).toBe('image');
      expect(patchReq.request.body.extraction_source.file_urls.length).toBe(2);
      expect(patchReq.request.body.extraction_source.public_ids.length).toBe(2);
      patchReq.flush({ success: true, data: { id: validMongoId } });

      expect(component.remoteFileUrls().length).toBe(2);
      expect(component.totalPages()).toBe(2);

      const sessionService = TestBed.inject(AiExtractionSessionService);
      await sessionService.deleteSession(validMongoId);
    });
  });

  describe('Rapid PDF Page Change Guard & Stale Snapshot Prevention', () => {
    it('should invalidate stale currentDataUrl/currentCanvas on rapid onPdfPageChanged without hammering IndexedDB, drop stale renders, and reset pending navigation on close', () => {
      const saveSpy = spyOn(component.store.fileCloud, 'saveExtractionState').and.callThrough();
      const canvas1 = document.createElement('canvas');
      const canvas5 = document.createElement('canvas');

      component.fileType.set('pdf');
      component.fileName.set('algebra_19pages.pdf');
      component.totalPages.set(19);
      component.currentPageNumber.set(1);
      component.currentDataUrl.set('data:image/webp;base64,PAGE_1_DATA');
      component.currentCanvas = canvas1;
      saveSpy.calls.reset();

      // Rapidly click Next 4 times (pages 2 -> 3 -> 4 -> 5)
      component.onPdfPageChanged(2);
      component.onPdfPageChanged(3);
      component.onPdfPageChanged(4);
      component.onPdfPageChanged(5);

      expect(component.currentPageNumber()).toBe(5);
      // Stale page 1 image/canvas must be cleared immediately so Extract/Crop cannot use Page 1 as Page 5
      expect(component.currentDataUrl()).toBeNull();
      expect(component.currentCanvas).toBeNull();
      // Rapid page clicks must NOT hammer IndexedDB with multi-MB writes on every click
      expect(saveSpy).not.toHaveBeenCalled();

      // Stale late render event for page 2 must be ignored
      component.onPdfPageRendered({
        pageNumber: 2,
        totalPages: 19,
        canvas: canvas1,
        blob: new Blob(),
        dataUrl: 'data:image/webp;base64,PAGE_2_STALE',
        width: 200,
        height: 280
      });
      expect(component.currentPageNumber()).toBe(5);
      expect(component.currentDataUrl()).toBeNull();

      // Target page 5 render event is accepted and persisted once
      component.onPdfPageRendered({
        pageNumber: 5,
        totalPages: 19,
        canvas: canvas5,
        blob: new Blob(),
        dataUrl: 'data:image/webp;base64,PAGE_5_READY',
        width: 200,
        height: 280
      });
      expect(component.currentPageNumber()).toBe(5);
      expect(component.currentDataUrl()).toBe('data:image/webp;base64,PAGE_5_READY');
      expect(component.currentCanvas).toBe(canvas5);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // Closing mid-navigation clears pendingPdfPageNavigation so subsequent renders are never dropped
      component.onPdfPageChanged(9);
      component.close();
      component.onPdfPageRendered({
        pageNumber: 1,
        totalPages: 19,
        canvas: canvas1,
        blob: new Blob(),
        dataUrl: 'data:image/webp;base64,PAGE_1_REOPENED',
        width: 200,
        height: 280
      });
      expect(component.currentPageNumber()).toBe(1);
      expect(component.currentDataUrl()).toBe('data:image/webp;base64,PAGE_1_REOPENED');
    });
  });

  describe('Single-Target Undo to Original (Milestone 4 - R4 Flow A)', () => {
    it('should capture originalSnapshot on extraction, guard undo with warning confirm dialog, and restore text/options/crop in one step', async () => {
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = 400;
      srcCanvas.height = 400;
      const sctx = srcCanvas.getContext('2d')!;
      sctx.fillStyle = '#ffffff';
      sctx.fillRect(0, 0, 400, 400);
      sctx.fillStyle = '#0f172a';
      sctx.fillRect(40, 40, 200, 200);

      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.currentCanvas = srcCanvas;
      component.currentCanvasPageNumber = 1;
      component.currentPageNumber.set(1);
      component.currentDataUrl.set('data:image/webp;base64,mockPageBase64');
      component.extractionMode.set('SMART_HYBRID');
      fixture.detectChanges();

      const extractPromise = component.startAiExtraction();
      const req = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      req.flush({
        success: true,
        data: {
          questions: [
            {
              question_text: 'Original AI question $x^2 = 9$',
              options: ['3', '-3', '±3', '9'],
              correct_option_index: 2,
              has_geometry_diagram: true,
              box_2d: [100, 100, 500, 500],
              points: 3
            }
          ],
          count: 1
        }
      });
      await extractPromise;
      fixture.detectChanges();

      const stagedQ = component.stagedQuestions()[0];
      expect(stagedQ.originalSnapshot).toBeTruthy();
      expect(stagedQ.originalSnapshot?.question_text).toBe('Original AI question $x^2 = 9$');
      expect(stagedQ.originalSnapshot?.options).toEqual(['3', '-3', '±3', '9']);
      expect(stagedQ.originalSnapshot?.correct_option_index).toBe(2);
      expect(stagedQ.originalSnapshot?.has_geometry_diagram).toBeTrue();
      expect(stagedQ.originalSnapshot?.isManualCrop).toBeFalse();
      const originalPreviewUrl = stagedQ.localCropPreviewUrl;
      const originalBlob = stagedQ.localCropBlob;
      expect(originalPreviewUrl).toBeTruthy();

      const hostEl = fixture.nativeElement as HTMLElement;
      // R3 constraint: Copy Question + Options must NOT exist in AI staging review
      expect(hostEl.querySelector('[data-testid="copy-question-options-btn"]')).toBeNull();

      // Initially unmodified -> Undo button disabled
      let undoBtn = hostEl.querySelector('[data-testid="staged-undo-original-btn"]') as HTMLButtonElement;
      expect(undoBtn).toBeTruthy();
      expect(undoBtn.disabled).toBeTrue();

      // Edit text, type, options, points, and manual re-crop
      component.onVisualQuestionTextChange(stagedQ, 'Edited text');
      component.setQuestionType(stagedQ, 'INPUT_TEXT');
      component.onVisualAcceptedAnswerChange(stagedQ, 0, '42');
      component.updatePoints(stagedQ, 12);
      component.openManualSlicerForQuestion(stagedQ);
      component.onSliceSaved({
        imageUrl: 'data:image/webp;base64,manualReCrop',
        dataUrl: 'data:image/webp;base64,manualReCrop',
        blob: new Blob(['manual'], { type: 'image/webp' }),
        sizeKb: 10,
        width: 120,
        height: 120,
        box_2d: [200, 200, 700, 700]
      });
      fixture.detectChanges();

      const modified = component.stagedQuestions()[0];
      // Single-target invariant: originalSnapshot must remain untouched across all edits
      expect(modified.originalSnapshot?.question_text).toBe('Original AI question $x^2 = 9$');
      expect(modified.originalSnapshot?.type).toBe('MCQ');
      expect(modified.originalSnapshot?.isManualCrop).toBeFalse();
      expect(modified.isManualCrop).toBeTrue();

      undoBtn = hostEl.querySelector('[data-testid="staged-undo-original-btn"]') as HTMLButtonElement;
      expect(undoBtn.disabled).toBeFalse();

      // Click Undo -> opens warning confirm dialog
      undoBtn.click();
      fixture.detectChanges();
      const dialog = hostEl.querySelector('[data-testid="staged-undo-original-dialog"]') as HTMLElement;
      expect(dialog).toBeTruthy();
      expect(component.confirmationDialog()?.tone).toBe('warning');
      expect(component.confirmationDialog()?.icon).toBe('rotate-ccw');

      // Zero Unicode emojis in dialog
      const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
      expect(emojiRegex.test(dialog.textContent || '')).toBeFalse();

      // Cancel preserves current edits
      const cancelBtn = hostEl.querySelector('[data-testid="staged-undo-original-cancel-btn"]') as HTMLButtonElement;
      cancelBtn.click();
      fixture.detectChanges();
      expect(component.confirmationDialog()).toBeNull();
      expect(component.stagedQuestions()[0].question_text).toBe('Edited text');
      expect(component.stagedQuestions()[0].localCropPreviewUrl).toBe('data:image/webp;base64,manualReCrop');

      // Re-open Undo and confirm -> restores everything in one step
      undoBtn = hostEl.querySelector('[data-testid="staged-undo-original-btn"]') as HTMLButtonElement;
      undoBtn.click();
      fixture.detectChanges();
      const confirmBtn = hostEl.querySelector('[data-testid="staged-undo-original-confirm-btn"]') as HTMLButtonElement;
      confirmBtn.click();
      fixture.detectChanges();

      const restored = component.stagedQuestions()[0];
      expect(restored.type).toBe('MCQ');
      expect(restored.question_text).toBe('Original AI question $x^2 = 9$');
      expect(restored.options).toEqual(['3', '-3', '±3', '9']);
      expect(restored.correct_option_index).toBe(2);
      expect(restored.points).toBe(3);
      expect(restored.has_geometry_diagram).toBeTrue();
      expect(restored.localCropPreviewUrl).toBe(originalPreviewUrl);
      expect(restored.localCropBlob).toBe(originalBlob);
      expect(restored.isManualCrop).toBeFalse();
      expect(restored.originalSnapshot).toBeTruthy();

      undoBtn = hostEl.querySelector('[data-testid="staged-undo-original-btn"]') as HTMLButtonElement;
      expect(undoBtn.disabled).toBeTrue();
    });

    it('should strip originalSnapshot.localCropBlob in IndexedDB and upload restored dataUrl diagram to Cloudinary on insert', async () => {
      const sessionService = TestBed.inject(AiExtractionSessionService);
      const asmId = 'asm_r4_idb_restore';
      const tinyPngDataUrl =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const rawBlob = new Blob(['img'], { type: 'image/png' });

      await sessionService.saveSession({
        assessmentId: asmId,
        fileName: 'geom.pdf',
        fileType: 'pdf',
        fileBlob: null,
        uploadedImages: [],
        pageNumber: 1,
        totalPages: 1,
        currentDataUrl: null,
        pageScopeMode: 'CURRENT_PAGE',
        extractionMode: 'SMART_HYBRID',
        stagedQuestions: [
          {
            id: 'q_idb_1',
            checked: true,
            question_text: 'Edited',
            type: 'ESSAY',
            options: ['', '', '', ''],
            correct_option_index: 0,
            points: 5,
            has_geometry_diagram: false,
            localCropBlob: null,
            localCropPreviewUrl: null,
            question_image_url: null,
            originalSnapshot: {
              type: 'ESSAY',
              question_text: 'Original diagram question',
              options: ['', '', '', ''],
              correct_option_index: 0,
              points: 2,
              moduleIndex: 1,
              has_geometry_diagram: true,
              box_2d: [100, 100, 300, 300],
              localCropBlob: rawBlob,
              localCropPreviewUrl: tinyPngDataUrl,
              question_image_url: null,
              isManualCrop: false
            }
          }
        ],
        currentStep: 'STAGING_REVIEW',
        updatedAt: Date.now()
      });

      sessionService.clearMemoryCache();
      const loaded = await sessionService.getSession(asmId);
      expect(loaded).toBeTruthy();
      expect(loaded!.stagedQuestions[0].localCropBlob).toBeNull();
      expect(loaded!.stagedQuestions[0].originalSnapshot?.localCropBlob).toBeNull();
      expect(loaded!.stagedQuestions[0].originalSnapshot?.localCropPreviewUrl).toBe(tinyPngDataUrl);

      component.stagedQuestions.set(loaded!.stagedQuestions);
      component.undoStagedQuestionToOriginal('q_idb_1');
      expect(component.stagedQuestions()[0].localCropBlob).toBeNull();
      expect(component.stagedQuestions()[0].localCropPreviewUrl).toBe(tinyPngDataUrl);

      spyOn(window, 'fetch').and.resolveTo(
        new Response(
          JSON.stringify({
            secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/spider-math-questions/restored.webp'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      let emitted: any[] = [];
      component.questionsExtracted.subscribe((qs) => (emitted = qs));
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const insertPromise = component.insertSelectedQuestions();
      await new Promise((r) => setTimeout(r, 10));
      const sigReq = httpTestingController.expectOne('/api/v1/assessments/upload-signature?target=question');
      sigReq.flush({
        success: true,
        data: {
          signature: 'sig_r4',
          timestamp: 1700000000,
          folder: 'spider-math-questions',
          apiKey: 'demo_key',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
        }
      });

      await insertPromise;

      expect(emitted.length).toBe(1);
      expect(emitted[0].questionImageUrl).toBe(
        'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_960,c_limit/v1/spider-math-questions/restored.webp'
      );

      await sessionService.deleteSession(asmId);
    });
  });

  describe('Manual Re-Crop Source Resolution, Bounded Canvas Cache & Upload Width (Milestone 2 - R2)', () => {
    it('should return cached per-page raw HTMLCanvasElement from resolveSlicerImageSource without cross-page canvas contamination', () => {
      const sharedMainCanvas = document.createElement('canvas');
      sharedMainCanvas.width = 100;
      sharedMainCanvas.height = 100;
      const ctx = sharedMainCanvas.getContext('2d')!;

      // Render Page 1 in red
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(0, 0, 100, 100);
      component.onPdfPageRendered({
        pageNumber: 1,
        totalPages: 3,
        canvas: sharedMainCanvas,
        blob: new Blob(),
        dataUrl: 'data:image/webp;base64,p1_lossy',
        width: 100,
        height: 100
      });

      // Simulate PdfPageViewer reusing the SAME canvas element for Page 2 in blue
      ctx.fillStyle = '#0000ff';
      ctx.fillRect(0, 0, 100, 100);
      component.onPdfPageRendered({
        pageNumber: 2,
        totalPages: 3,
        canvas: sharedMainCanvas,
        blob: new Blob(),
        dataUrl: 'data:image/webp;base64,p2_lossy',
        width: 100,
        height: 100
      });

      const qPage1: IStagedQuestion = {
        id: 'q_p1',
        checked: true,
        pageNumber: 1,
        pageDataUrl: 'data:image/webp;base64,p1_lossy',
        question_text: 'Page 1 Question',
        type: 'ESSAY',
        options: [],
        correct_option_index: 0,
        points: 1,
        has_geometry_diagram: true
      };

      component.openManualSlicerForQuestion(qPage1);
      const resolved = component.resolveSlicerImageSource();

      expect(resolved instanceof HTMLCanvasElement).toBeTrue();
      expect(resolved).not.toBe(sharedMainCanvas);
      const pixel = (resolved as HTMLCanvasElement).getContext('2d')!.getImageData(10, 10, 1, 1).data;
      expect(Array.from(pixel)).toEqual([255, 0, 0, 255]);

      // When cache lacks page 1 while currentCanvas is on page 2, never return page 2's currentCanvas
      (component as any).clearPageCanvasCache();
      const fallbackResolved = component.resolveSlicerImageSource();
      expect(fallbackResolved).toBe('data:image/webp;base64,p1_lossy');
    });

    it('should bound pageCanvasCache to 8 entries and prioritize keeping pages referenced by stagedQuestions', () => {
      component.stagedQuestions.set([
        {
          id: 'q_keep_p1',
          checked: true,
          pageNumber: 1,
          question_text: 'Keep page 1',
          type: 'ESSAY',
          options: [],
          correct_option_index: 0,
          points: 1,
          has_geometry_diagram: false
        }
      ]);

      const canvasesByPage = new Map<number, HTMLCanvasElement>();
      for (let p = 1; p <= 10; p++) {
        const c = document.createElement('canvas');
        c.width = 80;
        c.height = 80;
        (component as any).cachePageCanvas(p, c, true);
        canvasesByPage.set(p, c);
      }

      const cache: Map<number, HTMLCanvasElement> = (component as any).pageCanvasCache;
      expect(cache.size).toBe(8);
      // Page 1 is referenced by stagedQuestions so it must be retained; unreferenced oldest pages (2, 3) evicted and zeroed
      expect(cache.has(1)).toBeTrue();
      expect(cache.has(2)).toBeFalse();
      expect(cache.has(3)).toBeFalse();
      expect(canvasesByPage.get(2)!.width).toBe(0);
      expect(canvasesByPage.get(2)!.height).toBe(0);
      expect(canvasesByPage.get(3)!.width).toBe(0);
      expect(canvasesByPage.get(3)!.height).toBe(0);
      expect(cache.has(10)).toBeTrue();
    });

    it('should upload isManualCrop questions with w_1600,c_limit while keeping non-manual AI crops at w_960,c_limit', async () => {
      let uploadSeq = 0;
      spyOn(window, 'fetch').and.callFake(async () => {
        uploadSeq++;
        return new Response(
          JSON.stringify({
            secure_url: `https://res.cloudinary.com/demo/image/upload/v1/spider-math-questions/q_${uploadSeq}.webp`
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      const staged: IStagedQuestion[] = [
        {
          id: 'q_manual_crop',
          checked: true,
          question_text: 'Manual Re-Crop Question',
          type: 'ESSAY',
          options: [],
          correct_option_index: 0,
          points: 2,
          has_geometry_diagram: true,
          localCropBlob: new Blob(['manual'], { type: 'image/webp' }),
          localCropPreviewUrl: 'data:image/webp;base64,manual',
          question_image_url: null,
          isManualCrop: true
        },
        {
          id: 'q_auto_crop',
          checked: true,
          question_text: 'Auto AI Crop Question',
          type: 'ESSAY',
          options: [],
          correct_option_index: 0,
          points: 2,
          has_geometry_diagram: true,
          localCropBlob: new Blob(['auto'], { type: 'image/webp' }),
          localCropPreviewUrl: 'data:image/webp;base64,auto',
          question_image_url: null,
          isManualCrop: false
        }
      ];

      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.stagedQuestions.set(staged);
      let emitted: IAdminAssessmentQuestion[] = [];
      component.questionsExtracted.subscribe((qs) => (emitted = qs));

      const insertPromise = component.insertSelectedQuestions();

      // Sequential uploads: first signature for q_manual_crop, then second for q_auto_crop
      let sigReqs1 = httpTestingController.match('/api/v1/assessments/upload-signature?target=question');
      for (let i = 0; i < 20 && sigReqs1.length === 0; i++) {
        await new Promise((r) => setTimeout(r, 10));
        sigReqs1 = httpTestingController.match('/api/v1/assessments/upload-signature?target=question');
      }
      expect(sigReqs1.length).toBe(1);
      sigReqs1[0].flush({
        success: true,
        data: {
          signature: 'sig_1',
          timestamp: 1700000001,
          folder: 'spider-math-questions',
          apiKey: 'demo_key',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
        }
      });

      let sigReqs2 = httpTestingController.match('/api/v1/assessments/upload-signature?target=question');
      for (let i = 0; i < 20 && sigReqs2.length === 0; i++) {
        await new Promise((r) => setTimeout(r, 10));
        sigReqs2 = httpTestingController.match('/api/v1/assessments/upload-signature?target=question');
      }
      expect(sigReqs2.length).toBe(1);
      sigReqs2[0].flush({
        success: true,
        data: {
          signature: 'sig_2',
          timestamp: 1700000002,
          folder: 'spider-math-questions',
          apiKey: 'demo_key',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
        }
      });

      await insertPromise;

      expect(emitted.length).toBe(2);
      expect(emitted[0].questionImageUrl).toContain('w_1600,c_limit');
      expect(emitted[1].questionImageUrl).toContain('w_960,c_limit');
    });
  });

  describe('Answer Key Google Drive & PDF Resilience', () => {
    function getUploadStep(): AiExtractionUploadStepComponent {
      fixture.componentRef.setInput('isOpen', true);
      component.currentStep.set('UPLOAD_AND_SELECT');
      component.extractionMode.set('SMART_HYBRID');
      fixture.detectChanges();
      const debugEl = fixture.debugElement.query(By.directive(AiExtractionUploadStepComponent));
      return debugEl.componentInstance as AiExtractionUploadStepComponent;
    }

    async function makeRealPngFile(name: string, type: string): Promise<File> {
      const c = document.createElement('canvas');
      c.width = 4;
      c.height = 4;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(0, 0, 4, 4);
      const blob = await new Promise<Blob>((resolve) => c.toBlob((b) => resolve(b!), 'image/png'));
      return new File([blob], name, { type });
    }

    afterEach(() => {
      TestBed.inject(AiExtractionApiService).clearAnswerKey();
    });

    it('should include application/pdf, .pdf, and image/* in answer key input accept attribute', () => {
      getUploadStep();
      const inputEl: HTMLInputElement | null = fixture.nativeElement.querySelector(
        '[data-testid="answer-key-file-input"]'
      );
      expect(inputEl).toBeTruthy();
      const accept = inputEl?.getAttribute('accept') || '';
      expect(accept).toContain('application/pdf');
      expect(accept).toContain('.pdf');
      expect(accept).toContain('image/*');
    });

    it('should materialize and accept a Google Drive PDF answer key with octet-stream MIME and missing extension', async () => {
      const step = getUploadStep();
      const api = TestBed.inject(AiExtractionApiService);
      const drivePdf = new File(['%PDF-1.7\n1 0 obj\n<<>>\nendobj'], 'answer_key_102', {
        type: 'application/octet-stream'
      });
      const fakeInput = { files: [drivePdf], value: 'C:\\fakepath\\answer_key_102' } as unknown as HTMLInputElement;

      await step.onAnswerKeyFileSelected({ target: fakeInput } as unknown as Event);
      fixture.detectChanges();

      expect(fakeInput.value).toBe('');
      expect(step.answerKeyError()).toBeNull();
      expect(api.answerKeyMimeType()).toBe('application/pdf');
      expect(api.answerKeyFileName()).toBe('answer_key_102.pdf');
      expect(api.answerKeyImageBase64()).toBeTruthy();
      expect(api.includeStepByStepSolutions()).toBeTrue();
    });

    it('should materialize and compress a Google Drive PNG answer key with empty MIME and missing extension', async () => {
      const step = getUploadStep();
      const api = TestBed.inject(AiExtractionApiService);
      const driveImg = await makeRealPngFile('key_photo_77', '');

      await step.onAnswerKeyFileSelected({
        target: { files: [driveImg], value: 'photo' }
      } as unknown as Event);
      fixture.detectChanges();

      expect(step.answerKeyError()).toBeNull();
      expect(api.answerKeyMimeType()).toBe('image/webp');
      expect(api.answerKeyFileName()).toBe('key_photo_77.png');
      expect(api.answerKeyImageBase64()?.startsWith('data:image/webp;base64,')).toBeTrue();
      expect(api.includeStepByStepSolutions()).toBeTrue();
    });

    it('should show clear error when answer key file from Google Drive is empty or unreadable', async () => {
      const step = getUploadStep();
      const api = TestBed.inject(AiExtractionApiService);
      const emptyFile = new File([], 'unreadable_key.pdf', { type: 'application/pdf' });

      await step.onAnswerKeyFileSelected({
        target: { files: [emptyFile], value: 'unreadable_key.pdf' }
      } as unknown as Event);
      fixture.detectChanges();

      expect(api.answerKeyImageBase64()).toBeNull();
      expect(step.answerKeyError()).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-testid="answer-key-error-banner"]')).toBeTruthy();
    });

    it('should reject oversized answer key PDFs (> 2.5 MB) with a clear error banner', async () => {
      const step = getUploadStep();
      const api = TestBed.inject(AiExtractionApiService);
      const pdfBytes = new Uint8Array(Math.floor(2.6 * 1024 * 1024));
      pdfBytes.set(new TextEncoder().encode('%PDF-1.4\n%%EOF'));
      const bigPdf = new File([pdfBytes], 'huge_key', { type: 'application/octet-stream' });

      await step.onAnswerKeyFileSelected({
        target: { files: [bigPdf], value: 'huge_key' }
      } as unknown as Event);
      fixture.detectChanges();

      expect(api.answerKeyImageBase64()).toBeNull();
      expect(step.answerKeyError()).toContain('2.5');
      expect(fixture.nativeElement.querySelector('[data-testid="answer-key-error-banner"]')).toBeTruthy();
    });

    it('should reject unsupported answer key file types and clear state cleanly', async () => {
      const step = getUploadStep();
      const txtFile = new File(['hello world'], 'notes.txt', { type: 'text/plain' });

      await step.onAnswerKeyFileSelected({
        target: { files: [txtFile], value: 'notes.txt' }
      } as unknown as Event);
      fixture.detectChanges();

      expect(step.answerKeyError()).toBeTruthy();
      step.clearAnswerKeySelection();
      expect(step.answerKeyError()).toBeNull();
    });
  });

  describe('Answer Key Lifecycle, Page Selection, Unmatched Warning & Strict Cloudinary Upload', () => {
    afterEach(() => {
      TestBed.inject(AiExtractionApiService).clearAnswerKey();
    });

    it('should keep answer key alive across pages and reopen of the same assessment, clear on assessment switch, and clear on source file change', () => {
      const api = TestBed.inject(AiExtractionApiService);
      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessmentId', 'asm_ak_1');
      fixture.detectChanges();

      // Attach answer key BEFORE uploading the first source questions file
      api.answerKeyImageBase64.set('data:application/pdf;base64,JVBERi0xLjQK');
      api.answerKeyFileName.set('key_main.pdf');
      api.answerKeyMimeType.set('application/pdf');
      api.answerKeyOwnerAssessmentId.set('asm_ak_1');
      api.answerKeyOwnerSourceFileName.set(null);

      // Uploading first exam file binds ownerSourceFileName without clearing
      const exam1 = new File(['%PDF-1.4 exam1'], 'exam_1.pdf', { type: 'application/pdf' });
      component.handleSelectedFile(exam1);
      expect(api.answerKeyFileName()).toBe('key_main.pdf');
      expect(api.answerKeyOwnerSourceFileName()).toBe('exam_1.pdf');

      // Moving to page 2 & closing/reopening same assessment keeps answer key alive
      component.onPdfPageChanged(2);
      fixture.componentRef.setInput('isOpen', false);
      fixture.detectChanges();
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();
      expect(api.answerKeyFileName()).toBe('key_main.pdf');

      // Dropping an unsupported file must NOT clear the attached answer key
      const badTxt = new File(['bad'], 'notes.txt', { type: 'text/plain' });
      component.handleSelectedFile(badTxt);
      expect(api.answerKeyFileName()).toBe('key_main.pdf');

      // Switching source questions file clears answer key automatically
      const exam2 = new File(['%PDF-1.4 exam2'], 'exam_2.pdf', { type: 'application/pdf' });
      component.handleSelectedFile(exam2);
      expect(api.answerKeyFileName()).toBeNull();
      expect(api.answerKeyImageBase64()).toBeNull();

      // Switching assessment clears answer key automatically
      api.answerKeyImageBase64.set('data:application/pdf;base64,JVBERi0xLjQK');
      api.answerKeyFileName.set('key_asm1.pdf');
      api.answerKeyOwnerAssessmentId.set('asm_ak_1');
      fixture.componentRef.setInput('assessmentId', 'asm_ak_2');
      fixture.detectChanges();
      expect(api.answerKeyFileName()).toBeNull();
      expect(api.answerKeyImageBase64()).toBeNull();
    });

    it('should clear stale answer key when reopening a new assessment on a fresh component instance', () => {
      const api = TestBed.inject(AiExtractionApiService);
      api.answerKeyImageBase64.set('data:image/webp;base64,stale');
      api.answerKeyFileName.set('stale_key.webp');
      api.answerKeyOwnerAssessmentId.set('asm_previous');

      fixture.componentRef.setInput('assessmentId', 'asm_different');
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      expect(api.answerKeyFileName()).toBeNull();
      expect(api.answerKeyImageBase64()).toBeNull();
    });

    it('should show compact answer key bar in Step 2 and send rendered page image when a specific PDF page is selected', async () => {
      const api = TestBed.inject(AiExtractionApiService);
      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessmentId', 'asm_ak_preview');
      fixture.detectChanges();

      component.fileType.set('pdf');
      component.currentDataUrl.set('data:image/webp;base64,examPage1');
      component.currentStep.set('PREVIEW_AND_PAGE');

      api.answerKeyFileName.set('key_5p.pdf');
      api.answerKeyMimeType.set('application/pdf');
      api.answerKeyImageBase64.set('data:application/pdf;base64,FULLPDF');
      api.answerKeyPdfFile.set(new File(['%PDF-1.4'], 'key_5p.pdf', { type: 'application/pdf' }));
      api.answerKeyOwnerAssessmentId.set('asm_ak_preview');
      api.answerKeyTotalPages.set(5);
      api.answerKeySelectedPage.set(3);
      api.answerKeyRenderedPageBase64.set('data:image/webp;base64,RENDERED_KEY_PAGE_3');
      fixture.detectChanges();

      const hostEl = fixture.nativeElement as HTMLElement;
      expect(hostEl.querySelector('[data-testid="preview-answer-key-bar"]')).toBeTruthy();
      expect(hostEl.querySelector('[data-testid="answer-key-page-select"]')).toBeTruthy();
      expect(hostEl.querySelector('[data-testid="answer-key-page-ready-badge"]')).toBeTruthy();

      const extractPromise = component.startAiExtraction();
      await new Promise((r) => setTimeout(r, 10));
      const req = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      expect(req.request.body.answerKeyImageBase64).toBe('data:image/webp;base64,RENDERED_KEY_PAGE_3');
      expect(req.request.body.answerKeyMimeType).toBe('image/webp');
      req.flush({
        success: true,
        data: {
          questions: [
            {
              question_text: 'سؤال مع رقم',
              options: ['$1$', '$2$', '$3$', '$4$'],
              correct_option_index: 2,
              has_geometry_diagram: false,
              points: 1,
              source_question_number: '7',
              answer_key_value: 'ج) $3$',
              answer_key_matched: true
            }
          ],
          count: 1
        }
      });
      await extractPromise;

      expect(component.stagedQuestions()[0].source_question_number).toBe('7');
      expect(component.stagedQuestions()[0].answer_key_matched).toBeTrue();
      expect(component.stagedQuestions()[0].correct_option_index).toBe(2);
    });

    it('should not silently send full PDF when selected answer key page failed to render', async () => {
      const api = TestBed.inject(AiExtractionApiService);
      api.answerKeyFileName.set('key_5p.pdf');
      api.answerKeyMimeType.set('application/pdf');
      api.answerKeyImageBase64.set('data:application/pdf;base64,FULLPDF');
      api.answerKeyPdfFile.set(new File(['%PDF-1.4'], 'key_5p.pdf', { type: 'application/pdf' }));
      api.answerKeyTotalPages.set(5);
      api.answerKeySelectedPage.set(4);
      api.answerKeyRenderedPageBase64.set(null);
      spyOn(api, 'selectAnswerKeyPage').and.resolveTo();

      component.currentDataUrl.set('data:image/webp;base64,examPage1');
      await component.startAiExtraction();

      httpTestingController.expectNone('/api/v1/assessments/ai-extract-questions');
      expect(component.errorMessage()).toBeTruthy();
    });

    it('should flag unmatched MCQ with correct_option_index=-1, show warning badge, block insertion until selected, and restore on Undo', async () => {
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();
      component.currentDataUrl.set('data:image/webp;base64,examPage1');

      const extractPromise = component.startAiExtraction();
      const req = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      req.flush({
        success: true,
        data: {
          questions: [
            {
              question_text: 'سؤال غير مطابق للنموذج',
              options: ['$2$', '$4$', '$6$', '$8$'],
              correct_option_index: 0,
              has_geometry_diagram: false,
              points: 1,
              source_question_number: '12',
              answer_key_value: 'أ) $99$',
              answer_key_matched: false
            }
          ],
          count: 1
        }
      });
      await extractPromise;
      fixture.detectChanges();

      const staged = component.stagedQuestions()[0];
      expect(staged.correct_option_index).toBe(-1);
      expect(staged.answer_key_matched).toBeFalse();
      expect(staged.source_question_number).toBe('12');

      const hostEl = fixture.nativeElement as HTMLElement;
      expect(hostEl.querySelector('[data-testid="answer-key-unmatched-badge"]')).toBeTruthy();
      expect(hostEl.querySelector('[data-testid="source-question-number-badge"]')?.textContent).toContain('12');
      const checkedRadios = hostEl.querySelectorAll('input[type="radio"]:checked');
      expect(checkedRadios.length).toBe(0);

      // Insertion must be blocked until teacher picks an option
      let emittedCount = 0;
      component.questionsExtracted.subscribe(() => emittedCount++);
      await component.insertSelectedQuestions();
      expect(emittedCount).toBe(0);
      expect(component.isOpen()).toBeTrue();
      expect(component.errorMessage()).toBeTruthy();

      // Selecting option 2 clears unmatched warning without falsely showing "Key Matched"; Undo restores unmatched state
      component.setCorrectOption(staged, 2);
      fixture.detectChanges();
      expect(component.stagedQuestions()[0].correct_option_index).toBe(2);
      expect(component.stagedQuestions()[0].answer_key_matched).toBeUndefined();
      expect(hostEl.querySelector('[data-testid="answer-key-unmatched-badge"]')).toBeNull();
      expect(hostEl.querySelector('[data-testid="answer-key-matched-badge"]')).toBeNull();

      component.undoStagedQuestionToOriginal(staged.id);
      fixture.detectChanges();
      expect(component.stagedQuestions()[0].correct_option_index).toBe(-1);
      expect(component.stagedQuestions()[0].answer_key_matched).toBeFalse();
      expect(hostEl.querySelector('[data-testid="answer-key-unmatched-badge"]')).toBeTruthy();
    });

    it('should list exact unmatched question numbers in error banner, show jump-bar pills, and auto-scroll to first missing question on insert', async () => {
      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessmentId', 'asm_unmatched_jump');
      fixture.detectChanges();
      component.currentStep.set('STAGING_REVIEW');
      component.stagedQuestions.set([
        {
          id: 'q_ok_1',
          checked: true,
          question_text: 'Question 1',
          type: 'MCQ',
          options: ['1', '2', '3', '4'],
          correct_option_index: 0,
          points: 1,
          has_geometry_diagram: false,
          answer_key_matched: true,
          source_question_number: '1'
        },
        {
          id: 'q_miss_2',
          checked: true,
          question_text: 'Question 2 missing answer',
          type: 'MCQ',
          options: ['1', '2', '3', '4'],
          correct_option_index: -1,
          points: 1,
          has_geometry_diagram: false,
          answer_key_matched: false,
          source_question_number: '12'
        },
        {
          id: 'q_miss_3',
          checked: true,
          question_text: 'Question 3 missing answer',
          type: 'MCQ',
          options: ['a', 'b', 'c', 'd'],
          correct_option_index: -1,
          points: 1,
          has_geometry_diagram: false,
          answer_key_matched: false,
          source_question_number: '3'
        }
      ]);
      fixture.detectChanges();

      const hostEl = fixture.nativeElement as HTMLElement;
      expect(hostEl.querySelector('[data-testid="unmatched-mcq-jump-bar"]')).toBeTruthy();
      const jumpBtn2 = hostEl.querySelector('[data-testid="unmatched-jump-btn-2"]') as HTMLButtonElement | null;
      const jumpBtn3 = hostEl.querySelector('[data-testid="unmatched-jump-btn-3"]') as HTMLButtonElement | null;
      expect(jumpBtn2).toBeTruthy();
      expect(jumpBtn3).toBeTruthy();
      expect(jumpBtn2?.textContent).toContain('#2');
      expect(jumpBtn2?.textContent).toContain('12');

      const card2 = document.getElementById('staged-q-card-q_miss_2');
      const card3 = document.getElementById('staged-q-card-q_miss_3');
      expect(card2).toBeTruthy();
      expect(card3).toBeTruthy();
      const scrollSpy2 = spyOn(card2!, 'scrollIntoView');
      const scrollSpy3 = spyOn(card3!, 'scrollIntoView');

      await component.insertSelectedQuestions();
      expect(component.errorMessage()).toContain('#2');
      expect(component.errorMessage()).toContain('12');
      expect(component.errorMessage()).toContain('#3');
      expect(scrollSpy2).toHaveBeenCalled();

      jumpBtn3?.click();
      expect(scrollSpy3).toHaveBeenCalled();

      // Selecting answers for both unmatched questions removes the jump bar completely
      component.setCorrectOption(component.stagedQuestions()[1], 1);
      component.setCorrectOption(component.stagedQuestions()[2], 2);
      fixture.detectChanges();
      expect(hostEl.querySelector('[data-testid="unmatched-mcq-jump-bar"]')).toBeNull();
    });

    it('should render raw LaTeX in answer_key_value clue via MathFormulaComponent instead of raw dollar delimiters', () => {
      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessmentId', 'asm_latex_clue');
      fixture.detectChanges();
      component.currentStep.set('STAGING_REVIEW');
      component.stagedQuestions.set([
        {
          id: 'q_latex_clue',
          checked: true,
          question_text: 'سؤال مع كسر',
          type: 'MCQ',
          options: ['$1$', '$2$', '$3$', '$4$'],
          correct_option_index: -1,
          points: 1,
          has_geometry_diagram: false,
          answer_key_value: 'أ) $\\frac{1}{2}$',
          answer_key_matched: false
        }
      ]);
      fixture.detectChanges();

      const clueEl = fixture.nativeElement.querySelector('[data-testid="answer-key-value-clue"]') as HTMLElement;
      expect(clueEl).toBeTruthy();
      expect(clueEl.querySelector('app-math-formula')).toBeTruthy();
      const katexHtml = clueEl.querySelector('.katex-html') as HTMLElement | null;
      expect(katexHtml).toBeTruthy();
      expect(katexHtml?.textContent || '').not.toContain('\\frac');
      expect(katexHtml?.textContent || '').not.toContain('$');
    });

    it('should force correct_option_index=-1 when converting an unmatched ESSAY question to MCQ', async () => {
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();
      const essayUnmatched: IStagedQuestion = {
        id: 'q_essay_unmatched',
        checked: true,
        question_text: 'سؤال مقالي غير مطابق',
        type: 'ESSAY',
        options: ['', '', '', ''],
        correct_option_index: 0,
        points: 2,
        has_geometry_diagram: false,
        answer_key_matched: false
      };
      component.stagedQuestions.set([essayUnmatched]);
      component.setQuestionType(essayUnmatched, 'MCQ');
      expect(component.stagedQuestions()[0].correct_option_index).toBe(-1);

      let emitted = 0;
      component.questionsExtracted.subscribe(() => emitted++);
      await component.insertSelectedQuestions();
      expect(emitted).toBe(0);
      expect(component.errorMessage()).toBeTruthy();
    });

    it('should clear unowned answer keys on assessment switch and clear when same filename has different size/lastModified', () => {
      const api = TestBed.inject(AiExtractionApiService);
      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessmentId', 'asm_fp_1');
      fixture.detectChanges();

      // Unowned answer key (ownerAssessmentId is null) must clear when switching assessment
      api.answerKeyImageBase64.set('data:image/webp;base64,unowned');
      api.answerKeyFileName.set('orphan_key.webp');
      api.answerKeyOwnerAssessmentId.set(null);
      fixture.componentRef.setInput('assessmentId', 'asm_fp_2');
      fixture.detectChanges();
      expect(api.answerKeyFileName()).toBeNull();

      // Same filename but different size/lastModified must clear stale answer key
      const examA = new File(['%PDF-1.4 exam A'], 'document.pdf', { type: 'application/pdf', lastModified: 1000 });
      component.handleSelectedFile(examA);
      api.answerKeyImageBase64.set('data:application/pdf;base64,KEY_FOR_A');
      api.answerKeyFileName.set('key_a.pdf');
      api.answerKeyOwnerAssessmentId.set('asm_fp_2');
      api.syncAnswerKeyForSourceFile('asm_fp_2', 'document.pdf', 'document.pdf', `${examA.size}:${examA.lastModified}`);
      expect(api.answerKeyFileName()).toBe('key_a.pdf');

      const examB = new File(['%PDF-1.4 much longer exam B content'], 'document.pdf', { type: 'application/pdf', lastModified: 2000 });
      component.handleSelectedFile(examB);
      expect(api.answerKeyFileName()).toBeNull();
    });

    it('should disable Extract button while reading or rendering answer key and clear stuck rendering state on replace', async () => {
      const api = TestBed.inject(AiExtractionApiService);
      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessmentId', 'asm_busy_ak');
      fixture.detectChanges();
      component.fileType.set('pdf');
      component.currentDataUrl.set('data:image/webp;base64,examPage1');
      component.currentStep.set('PREVIEW_AND_PAGE');
      fixture.detectChanges();

      const extractBtn = fixture.nativeElement.querySelector('[data-testid="start-ai-extraction-btn"]') as HTMLButtonElement;
      expect(extractBtn.disabled).toBeFalse();

      api.isReadingAnswerKey.set(true);
      fixture.detectChanges();
      expect(extractBtn.disabled).toBeTrue();

      api.isReadingAnswerKey.set(false);
      api.isRenderingAnswerKeyPage.set(true);
      fixture.detectChanges();
      expect(extractBtn.disabled).toBeTrue();

      // Replacing the answer key file mid-render must clear the stuck isRenderingAnswerKeyPage flag
      const badBigPdf = new File(['x'], 'replacement.txt', { type: 'text/plain' });
      await api.attachAnswerKeyFile(badBigPdf, true, component.store.fileCloud, 'asm_busy_ak', 'exam.pdf', 'err');
      expect(api.isRenderingAnswerKeyPage()).toBeFalse();
      fixture.detectChanges();
      expect(extractBtn.disabled).toBeFalse();
    });

    it('should deduplicate in-flight PDF page render and await in-flight read when extracting', async () => {
      const api = TestBed.inject(AiExtractionApiService);
      api.answerKeyFileName.set('key_5p.pdf');
      api.answerKeyMimeType.set('application/pdf');
      api.answerKeyImageBase64.set('data:application/pdf;base64,FULLPDF');
      api.answerKeyPdfFile.set(new File(['%PDF-1.4'], 'key_5p.pdf', { type: 'application/pdf' }));
      api.answerKeyTotalPages.set(5);
      api.answerKeySelectedPage.set(2);
      api.answerKeyRenderedPageBase64.set(null);

      let resolveRead!: () => void;
      const pendingRead = new Promise<void>((resolve) => {
        resolveRead = () => {
          api.answerKeyFileName.set('key_5p.pdf');
          api.answerKeyMimeType.set('application/pdf');
          api.answerKeyImageBase64.set('data:application/pdf;base64,FULLPDF');
          api.answerKeyPdfFile.set(new File(['%PDF-1.4'], 'key_5p.pdf', { type: 'application/pdf' }));
          api.answerKeyTotalPages.set(5);
          api.answerKeySelectedPage.set(2);
          api.answerKeyRenderedPageBase64.set(null);
          resolve();
        };
      });

      let resolveRender!: () => void;
      const pendingRender = new Promise<void>((resolve) => {
        resolveRender = () => {
          api.answerKeyRenderedPageBase64.set('data:image/png;base64,PNG_FALLBACK_PAGE_2');
          resolve();
        };
      });
      const internal = api as unknown as {
        inFlightReadPromise: Promise<void> | null;
        inFlightRenderPromise: Promise<void> | null;
        inFlightRenderPage: number | null;
      };
      internal.inFlightReadPromise = pendingRead;
      internal.inFlightRenderPromise = pendingRender;
      internal.inFlightRenderPage = 2;
      const selectSpy = spyOn(api, 'selectAnswerKeyPage').and.resolveTo();

      const extractPromise = api.extractQuestionsFromPage({
        pageNumber: 1,
        pageCanvas: null,
        pageDataUrl: 'data:image/webp;base64,exam1',
        extractionMode: 'SMART_HYBRID',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'PREP_2',
        customApiKey: '',
        isMultiModule: false,
        targetModuleIndex: 1,
        isArabic: true
      });

      httpTestingController.expectNone('/api/v1/assessments/ai-extract-questions');
      internal.inFlightReadPromise = null;
      resolveRead();
      await new Promise((r) => setTimeout(r, 10));
      httpTestingController.expectNone('/api/v1/assessments/ai-extract-questions');
      resolveRender();
      await new Promise((r) => setTimeout(r, 10));
      expect(selectSpy).not.toHaveBeenCalled();

      const req = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      expect(req.request.body.answerKeyImageBase64).toBe('data:image/png;base64,PNG_FALLBACK_PAGE_2');
      expect(req.request.body.answerKeyMimeType).toBe('image/png');
      req.flush({ success: true, data: { questions: [], count: 0 } });
      await extractPromise;
    });

    it('should strip unrelated model_answer_text on unmatched questions during extraction', async () => {
      component.currentDataUrl.set('data:image/webp;base64,examPage1');
      const extractPromise = component.startAiExtraction();
      const req = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      req.flush({
        success: true,
        data: {
          questions: [
            {
              question_text: 'سؤال غير مطابق',
              options: ['$1$', '$2$', '$3$', '$4$'],
              correct_option_index: 0,
              has_geometry_diagram: false,
              points: 1,
              answer_key_value: 'أ) $99$',
              answer_key_matched: false,
              model_answer_text: 'حل غير مرتبط'
            }
          ],
          count: 1
        }
      });
      await extractPromise;
      expect(component.stagedQuestions()[0].model_answer_text).toBe('');
    });

    it('should preserve AI fallback answer & steps, allow insertion, and show a compact dismissible yellow warning', async () => {
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();
      component.currentDataUrl.set('data:image/webp;base64,examPageFallback');

      const extractPromise = component.startAiExtraction();
      const req = httpTestingController.expectOne('/api/v1/assessments/ai-extract-questions');
      req.flush({
        success: true,
        data: {
          questions: [
            {
              question_text: 'أوجد قيمة $x$ إذا كان $x + 5 = 7$',
              options: ['$4$', '$2$', '$3$', '$5$'],
              correct_option_index: 1,
              has_geometry_diagram: false,
              points: 2,
              source_question_number: '3',
              answer_key_matched: false,
              ai_fallback_solved: true,
              model_answer_text: 'بطرح 5 من الطرفين: $x = 7 - 5 = 2$.'
            }
          ],
          count: 1
        }
      });
      await extractPromise;
      fixture.detectChanges();

      const staged = component.stagedQuestions()[0];
      expect(staged.answer_key_matched).toBeFalse();
      expect(staged.ai_fallback_solved).toBeTrue();
      expect(staged.correct_option_index).toBe(1);
      expect(staged.model_answer_text).toBe('بطرح 5 من الطرفين: $x = 7 - 5 = 2$.');

      const hostEl = fixture.nativeElement as HTMLElement;
      expect(hostEl.querySelector('[data-testid="unmatched-mcq-jump-bar"]')).toBeNull();
      expect(hostEl.querySelector('[data-testid="answer-key-unmatched-badge"]')).toBeNull();
      const yellowBadge = hostEl.querySelector('[data-testid="ai-fallback-warning-badge"]');
      expect(yellowBadge).toBeTruthy();

      // Teacher can dismiss the small yellow AI-solved notice
      const dismissBtn = hostEl.querySelector(
        '[data-testid="dismiss-ai-fallback-warning-btn"]'
      ) as HTMLButtonElement | null;
      expect(dismissBtn).toBeTruthy();
      dismissBtn?.click();
      fixture.detectChanges();

      expect(component.stagedQuestions()[0].ai_fallback_warning_dismissed).toBeTrue();
      expect(hostEl.querySelector('[data-testid="ai-fallback-warning-badge"]')).toBeNull();

      // Undo restores original AI fallback badge state
      component.undoStagedQuestionToOriginal(staged.id);
      fixture.detectChanges();
      expect(component.stagedQuestions()[0].ai_fallback_warning_dismissed).toBeUndefined();
      expect(hostEl.querySelector('[data-testid="ai-fallback-warning-badge"]')).toBeTruthy();

      // Insertion succeeds directly without blocking
      let inserted: IAdminAssessmentQuestion[] = [];
      component.questionsExtracted.subscribe((qs) => (inserted = qs));
      await component.insertSelectedQuestions();
      expect(inserted.length).toBe(1);
      expect(inserted[0].correctOptionIndex).toBe(1);
      expect(inserted[0].explanationAr).toBe('بطرح 5 من الطرفين: $x = 7 - 5 = 2$.');
    });

    it('should propagate Cloudinary upload failure and invalid dataUrl conversion failure for option crops', async () => {
      const fetchSpy = spyOn(window, 'fetch').and.resolveTo(
        new Response('Cloudinary unavailable', { status: 500 })
      );

      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const validOptDataUrl = 'data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAQAcJaQAA3AA/v39gAA=';
      component.stagedQuestions.set([
        {
          id: 'q_opt_fail_upload',
          checked: true,
          question_text: 'سؤال باختيارات مرسومة',
          type: 'MCQ',
          options: ['', '', '', ''],
          correct_option_index: 0,
          points: 2,
          has_geometry_diagram: false,
          localOptionCropBlobs: [new Blob(['opt'], { type: 'image/webp' }), null, null, null],
          localOptionCropPreviewUrls: [validOptDataUrl, null, null, null],
          option_image_urls: undefined
        }
      ]);

      let emitted = false;
      component.questionsExtracted.subscribe(() => (emitted = true));

      const insertPromise = component.insertSelectedQuestions();
      let sigReqs = httpTestingController.match('/api/v1/assessments/upload-signature?target=question');
      for (let i = 0; i < 20 && sigReqs.length === 0; i++) {
        await new Promise((r) => setTimeout(r, 10));
        sigReqs = httpTestingController.match('/api/v1/assessments/upload-signature?target=question');
      }
      expect(sigReqs.length).toBe(1);
      sigReqs[0].flush({
        success: true,
        data: {
          signature: 'sig_opt_fail',
          timestamp: 1700000003,
          folder: 'spider-math-questions',
          apiKey: 'demo_key',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
        }
      });

      await insertPromise;
      expect(emitted).toBeFalse();
      expect(component.isOpen()).toBeTrue();
      expect(component.errorMessage()).toBeTruthy();
      expect(component.stagedQuestions()[0].option_image_urls).toBeUndefined();

      // Invalid option dataUrl with missing Blob must also fail cleanly without storing base64
      fetchSpy.and.rejectWith(new TypeError('Failed to fetch'));
      component.errorMessage.set(null);
      component.stagedQuestions.set([
        {
          id: 'q_opt_bad_dataurl',
          checked: true,
          question_text: 'سؤال ببيانات اختيار تالفة',
          type: 'MCQ',
          options: ['', '', '', ''],
          correct_option_index: 0,
          points: 1,
          has_geometry_diagram: false,
          localOptionCropPreviewUrls: ['data:image/webp;base64,!!!INVALID!!!', null, null, null],
          option_image_urls: undefined
        }
      ]);

      await component.insertSelectedQuestions();
      expect(emitted).toBeFalse();
      expect(component.isOpen()).toBeTrue();
      expect(component.errorMessage()).toBeTruthy();
      expect(component.stagedQuestions()[0].option_image_urls).toBeUndefined();
    });

    it('should detect page count and render page 2 of a real 2-page PDF with PDF.js in browser', async () => {
      const buildMinimalTwoPagePdf = (): File => {
        const objects = [
          '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
          '2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n',
          '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 5 0 R >>\nendobj\n',
          '4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 6 0 R >>\nendobj\n',
          '5 0 obj\n<< /Length 26 >>\nstream\n0 0 1 rg 20 20 80 80 re f\nendstream\nendobj\n',
          '6 0 obj\n<< /Length 26 >>\nstream\n0 1 0 rg 40 40 80 80 re f\nendstream\nendobj\n'
        ];
        let pdf = '%PDF-1.4\n';
        const offsets: number[] = [0];
        for (const obj of objects) {
          offsets.push(pdf.length);
          pdf += obj;
        }
        const xrefStart = pdf.length;
        pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
        for (let i = 1; i <= objects.length; i++) {
          pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
        }
        pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
        return new File([pdf], 'real_2p_key.pdf', { type: 'application/pdf' });
      };

      const pdfFile = buildMinimalTwoPagePdf();
      const pageCount = await detectAnswerKeyPdfPageCount(pdfFile);
      expect(pageCount).toBe(2);

      const api = TestBed.inject(AiExtractionApiService);
      const renderedUrl = await renderAnswerKeyPdfPageToDataUrl(
        pdfFile,
        2,
        (c, fb, maxDim, q) => api.getOptimizedAiBase64(c, fb, maxDim, q)
      );
      expect(renderedUrl.startsWith('data:image/')).toBeTrue();
      expect(renderedUrl.length).toBeGreaterThan(100);
    });

    it('should propagate Cloudinary upload failure for question crops instead of silently storing base64 data URLs', async () => {
      spyOn(window, 'fetch').and.resolveTo(
        new Response('Cloudinary unavailable', { status: 500 })
      );

      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const dataUrl = 'data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAQAcJaQAA3AA/v39gAA=';
      const stagedQ: IStagedQuestion = {
        id: 'q_fail_upload',
        checked: true,
        question_text: 'سؤال برسم',
        type: 'ESSAY',
        options: [],
        correct_option_index: 0,
        points: 2,
        has_geometry_diagram: true,
        localCropBlob: new Blob(['img'], { type: 'image/webp' }),
        localCropPreviewUrl: dataUrl,
        question_image_url: null
      };
      component.stagedQuestions.set([stagedQ]);

      let emitted = false;
      component.questionsExtracted.subscribe(() => (emitted = true));

      const insertPromise = component.insertSelectedQuestions();
      let sigReqs = httpTestingController.match('/api/v1/assessments/upload-signature?target=question');
      for (let i = 0; i < 20 && sigReqs.length === 0; i++) {
        await new Promise((r) => setTimeout(r, 10));
        sigReqs = httpTestingController.match('/api/v1/assessments/upload-signature?target=question');
      }
      expect(sigReqs.length).toBe(1);
      sigReqs[0].flush({
        success: true,
        data: {
          signature: 'sig_fail',
          timestamp: 1700000001,
          folder: 'spider-math-questions',
          apiKey: 'demo_key',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
        }
      });

      await insertPromise;

      expect(emitted).toBeFalse();
      expect(component.isOpen()).toBeTrue();
      expect(component.errorMessage()).toBeTruthy();
      expect(component.stagedQuestions()[0].question_image_url).toBeNull();
    });

    it('should never fall back to a different page canvas in Staging Review and should carry sourcePageNumber/sourceBox2d on insert', () => {
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const page1Canvas = document.createElement('canvas');
      page1Canvas.width = 400;
      page1Canvas.height = 600;
      const page6Canvas = document.createElement('canvas');
      page6Canvas.width = 400;
      page6Canvas.height = 600;

      component.fileType.set('pdf');
      component.totalPages.set(6);
      component.currentPageNumber.set(6);
      component.currentCanvas = page6Canvas;
      component.currentCanvasPageNumber = 6;
      component.currentDataUrl.set('data:image/webp;base64,PAGE6_DATA');

      // Question from Page 1 whose pageDataUrl was cleared (e.g. Day 2 IDB quota fallback)
      const qFromPage1: IStagedQuestion = {
        id: 'q_p1_day2',
        checked: true,
        pageNumber: 1,
        pageDataUrl: null,
        question_text: 'سؤال من الصفحة الأولى',
        type: 'MCQ',
        options: ['1', '2', '3', '4'],
        correct_option_index: 0,
        points: 2,
        has_geometry_diagram: true,
        box_2d: [150, 600, 320, 910],
        question_image_url: 'https://res.cloudinary.com/demo/image/upload/v1/q_p1.webp'
      };
      component.stagedQuestions.set([qFromPage1]);

      // Without Page 1 cached or PDF loaded, resolver must NOT return Page 6's canvas/dataUrl!
      component.activeSlicingQuestion.set(qFromPage1);
      expect(component.resolveSlicerImageSource()).toBeNull();

      // Once Page 1 canvas is cached, openManualSlicerForQuestion resolves Page 1 specifically
      (component as unknown as { canvasCacheHelper: { put: (p: number, c: HTMLCanvasElement, cur: HTMLCanvasElement | null, qs: readonly IStagedQuestion[]) => void } })
        .canvasCacheHelper.put(1, page1Canvas, page6Canvas, [qFromPage1]);
      component.openManualSlicerForQuestion(qFromPage1);
      expect(component.slicerPageNumber()).toBe(1);
      expect(component.slicerImageSource()).not.toBe(page6Canvas);
      expect(component.slicerImageSource() instanceof HTMLCanvasElement).toBeTrue();

      // Inserting selected questions persists sourcePageNumber & sourceBox2d onto the final question
      const emittedBatches: IAdminAssessmentQuestion[][] = [];
      component.questionsExtracted.subscribe((qs) => emittedBatches.push(qs));
      void component.insertSelectedQuestions();

      expect(emittedBatches.length).toBe(1);
      expect(emittedBatches[0][0].sourcePageNumber).toBe(1);
      expect(emittedBatches[0][0].sourceBox2d).toEqual([150, 600, 320, 910]);
    });
  });
});
