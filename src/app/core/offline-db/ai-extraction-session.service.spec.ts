import { TestBed } from '@angular/core/testing';
import { AiExtractionSessionService } from './ai-extraction-session.service';
import { IAssessmentExtractionSource, ICachedFileSession } from '@core/models';

describe('AiExtractionSessionService (Same-Device ArrayBuffer & Cross-Device Merge)', () => {
  let service: AiExtractionSessionService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AiExtractionSessionService]
    });
    service = TestBed.inject(AiExtractionSessionService);
  });

  afterEach(async () => {
    service.clearMemoryCache();
  });

  it('should persist full multi-page PDF binary as ArrayBuffer in IndexedDB and reconstruct a valid File after memory wipe', async () => {
    const asmId = `asm_bytes_test_${Date.now()}`;
    const rawPdfContent = '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n%%EOF';
    const pdfFile = new File([rawPdfContent], 'multi_page_math.pdf', { type: 'application/pdf' });

    await service.saveSession({
      assessmentId: asmId,
      fileName: 'multi_page_math.pdf',
      fileType: 'pdf',
      fileBlob: pdfFile,
      uploadedImages: [],
      pageNumber: 6,
      totalPages: 24,
      currentDataUrl: 'data:image/webp;base64,page6preview',
      pageScopeMode: 'CURRENT_PAGE',
      extractionMode: 'SMART_HYBRID',
      stagedQuestions: [
        {
          id: 'q1',
          checked: true,
          pageNumber: 6,
          question_text: 'Solve x + 2 = 5',
          type: 'MCQ',
          options: ['1', '2', '3', '4'],
          correct_option_index: 2,
          points: 5,
          has_geometry_diagram: true,
          localCropBlob: new Blob(['crop'], { type: 'image/webp' }),
          localCropPreviewUrl: 'data:image/webp;base64,crop'
        }
      ],
      currentStep: 'PREVIEW_AND_PAGE',
      remoteFileUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/source_1.bin',
      remotePublicId: 'spider-math-extraction-sources/source_1.bin',
      remoteResourceType: 'raw',
      updatedAt: Date.now()
    });

    // Simulate full browser reload
    service.clearMemoryCache();

    const restored = await service.getSession(asmId);
    expect(restored).toBeTruthy();
    expect(restored!.fileBytes instanceof ArrayBuffer).toBeTrue();
    expect(restored!.fileBytes!.byteLength).toBe(rawPdfContent.length);
    expect(restored!.pageNumber).toBe(6);
    expect(restored!.totalPages).toBe(24);
    expect(restored!.remoteFileUrl).toContain('spider-math-extraction-sources/source_1.bin');

    const cached = service.toCachedFileSession(restored!);
    expect(cached.file instanceof File).toBeTrue();
    expect((cached.file as File).type).toBe('application/pdf');
    expect((cached.file as File).name).toBe('multi_page_math.pdf');
    const restoredText = await (cached.file as File).text();
    expect(restoredText).toBe(rawPdfContent);

    await service.deleteSession(asmId);
  });

  it('should hydrate Device B session directly from backend extractionSource when local IndexedDB is empty', () => {
    const remote: IAssessmentExtractionSource = {
      fileUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/book.bin',
      publicId: 'spider-math-extraction-sources/book.bin',
      resourceType: 'raw',
      fileName: 'calculus_unit2.pdf',
      fileType: 'pdf',
      pageNumber: 9,
      totalPages: 32,
      updatedAt: '2026-11-25T10:00:00.000Z'
    };

    const merged = service.mergeLocalAndRemoteSession(null, remote);
    expect(merged).toBeTruthy();
    expect(merged!.fileName).toBe('calculus_unit2.pdf');
    expect(merged!.fileType).toBe('pdf');
    expect(merged!.file).toBeNull();
    expect(merged!.pageNumber).toBe(9);
    expect(merged!.totalPages).toBe(32);
    expect(merged!.remoteFileUrl).toBe(remote.fileUrl);
    expect(merged!.remotePublicId).toBe(remote.publicId);
  });

  it('should enrich a local fallback-only PDF session (missing file binary) with remoteFileUrl for full recovery', () => {
    const localBroken: ICachedFileSession = {
      fileName: 'algebra.pdf',
      fileType: 'pdf',
      file: null,
      pageNumber: 1,
      canvas: null,
      dataUrl: 'data:image/webp;base64,onlypage1',
      totalPages: 1
    };
    const remote: IAssessmentExtractionSource = {
      fileUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/algebra.bin',
      publicId: 'spider-math-extraction-sources/algebra.bin',
      resourceType: 'raw',
      fileName: 'algebra.pdf',
      fileType: 'pdf',
      pageNumber: 5,
      totalPages: 18,
      updatedAt: '2026-11-25T10:00:00.000Z'
    };

    const merged = service.mergeLocalAndRemoteSession(localBroken, remote);
    expect(merged).toBeTruthy();
    expect(merged!.remoteFileUrl).toBe(remote.fileUrl);
    expect(merged!.totalPages).toBe(18);
    expect(merged!.pageNumber).toBe(5);
  });

  it('should switch to newer remote file when another device replaced the assessment source PDF', () => {
    const localOld: ICachedFileSession = {
      fileName: 'old_sheet.pdf',
      fileType: 'pdf',
      file: new File(['%PDF-1.4 old'], 'old_sheet.pdf', { type: 'application/pdf' }),
      pageNumber: 2,
      canvas: null,
      dataUrl: 'data:image/webp;base64,old',
      totalPages: 5,
      remoteFileUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/old.bin',
      remoteUpdatedAt: '2026-11-25T08:00:00.000Z'
    };
    const remoteNew: IAssessmentExtractionSource = {
      fileUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/new.bin',
      publicId: 'spider-math-extraction-sources/new.bin',
      resourceType: 'raw',
      fileName: 'new_exam.pdf',
      fileType: 'pdf',
      pageNumber: 3,
      totalPages: 15,
      updatedAt: '2026-11-25T12:00:00.000Z'
    };

    const merged = service.mergeLocalAndRemoteSession(localOld, remoteNew);
    expect(merged).toBeTruthy();
    expect(merged!.fileName).toBe('new_exam.pdf');
    expect(merged!.file).toBeNull();
    expect(merged!.remoteFileUrl).toBe(remoteNew.fileUrl);
    expect(merged!.pageNumber).toBe(3);
    expect(merged!.totalPages).toBe(15);
  });

  it('should switch to new remote file even when another device uploaded a different PDF with the SAME filename', () => {
    const localOld: ICachedFileSession = {
      fileName: 'chapter1.pdf',
      fileType: 'pdf',
      file: new File(['%PDF-1.4 old version'], 'chapter1.pdf', { type: 'application/pdf' }),
      pageNumber: 4,
      canvas: null,
      dataUrl: 'data:image/webp;base64,old',
      totalPages: 6,
      remoteFileUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/v1.bin',
      remoteUpdatedAt: '2026-11-25T08:00:00.000Z'
    };
    const remoteReplacedSameName: IAssessmentExtractionSource = {
      fileUrl: 'https://res.cloudinary.com/demo/raw/upload/v2/spider-math-extraction-sources/v2.bin',
      publicId: 'spider-math-extraction-sources/v2.bin',
      resourceType: 'raw',
      fileName: 'chapter1.pdf',
      fileType: 'pdf',
      pageNumber: 2,
      totalPages: 12,
      updatedAt: '2026-11-25T11:00:00.000Z'
    };

    const merged = service.mergeLocalAndRemoteSession(localOld, remoteReplacedSameName);
    expect(merged).toBeTruthy();
    expect(merged!.file).toBeNull();
    expect(merged!.remoteFileUrl).toBe(remoteReplacedSameName.fileUrl);
    expect(merged!.pageNumber).toBe(2);
    expect(merged!.totalPages).toBe(12);
  });

  it('should pick up newer cross-device pageNumber when same PDF was advanced on Device B', () => {
    const localPdf = new File(['%PDF-1.4 shared'], 'shared.pdf', { type: 'application/pdf' });
    const localDeviceA: ICachedFileSession = {
      fileName: 'shared.pdf',
      fileType: 'pdf',
      file: localPdf,
      pageNumber: 3,
      canvas: null,
      dataUrl: null,
      totalPages: 20,
      remoteFileUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/shared.bin',
      remoteUpdatedAt: '2026-11-25T09:00:00.000Z'
    };
    const remoteDeviceB: IAssessmentExtractionSource = {
      fileUrl: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/shared.bin',
      publicId: 'spider-math-extraction-sources/shared.bin',
      resourceType: 'raw',
      fileName: 'shared.pdf',
      fileType: 'pdf',
      pageNumber: 8,
      totalPages: 20,
      updatedAt: '2026-11-25T12:30:00.000Z'
    };

    const merged = service.mergeLocalAndRemoteSession(localDeviceA, remoteDeviceB);
    expect(merged).toBeTruthy();
    expect(merged!.file).toBe(localPdf);
    expect(merged!.pageNumber).toBe(8);
  });
});
