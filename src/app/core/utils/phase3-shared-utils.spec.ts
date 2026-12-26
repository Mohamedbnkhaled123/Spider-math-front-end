import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import {
  getEffectivePriceEgp,
  getItemDiscountPercentage,
  getItemOriginalPriceEgp,
  hasItemDiscount
} from './unit-pricing.util';
import {
  buildYoutubeEmbedUrl,
  extractYoutubeVideoId,
  isYoutubeCommunityPost
} from './youtube-url.util';
import {
  buildWhatsAppLink,
  DEFAULT_SUPPORT_WHATSAPP_NUMBER,
  normalizeWhatsAppPhone
} from './whatsapp-link.util';
import {
  fetchCloudinaryUploadSignature,
  uploadSignedBlobToCloudinary
} from './cloudinary-upload.util';
import {
  uploadExtractionImageToCloudinary,
  uploadExtractionPdfToCloudinary
} from '../../shared/utils/extraction-source-storage.util';
import {
  normalizeCachedQuestion,
  normalizePlacementQuestion,
  resolveCanonicalQuestionType
} from './quiz-question-normalizer.util';
import { loadPdfJsLib, resetPdfJsLoaderCache } from './pdfjs-loader.util';
import {
  closeAudioContextSafely,
  playCelebrationFanfareSfx,
  playGentleCelebrationChimeSfx,
  playNotificationChimeSfx
} from './web-audio-sfx.util';
import { hasArabicChars, sanitizeEnglishText } from './bilingual-display.util';

describe('Phase 3 Core Shared Utilities (Requirement & Contract Verification)', () => {
  describe('unit-pricing.util', () => {
    it('supports both snake_case and camelCase pricing payloads consistently', () => {
      const snake = { price_egp: 300, original_price_egp: 400 };
      const camel = { priceEgp: 300, originalPriceEgp: 400 };

      expect(getEffectivePriceEgp(snake)).toBe(300);
      expect(getEffectivePriceEgp(camel)).toBe(300);
      expect(hasItemDiscount(snake)).toBeTrue();
      expect(hasItemDiscount(camel)).toBeTrue();
      expect(getItemDiscountPercentage(snake)).toBe(25);
      expect(getItemDiscountPercentage(camel)).toBe(25);
      expect(getItemOriginalPriceEgp(snake)).toBe(400);
      expect(getItemOriginalPriceEgp(camel)).toBe(400);
    });

    it('reconstructs original price from discount percentage when original price is omitted', () => {
      const item = { price_egp: 400, discount_percentage: 20 };
      expect(hasItemDiscount(item)).toBeTrue();
      expect(getItemDiscountPercentage(item)).toBe(20);
      expect(getItemOriginalPriceEgp(item)).toBe(500);
    });

    it('handles null, undefined, zero, and 100% boundary cases without NaN or Infinity', () => {
      expect(hasItemDiscount(null)).toBeFalse();
      expect(hasItemDiscount(undefined)).toBeFalse();
      expect(getEffectivePriceEgp(null)).toBe(0);
      expect(getEffectivePriceEgp({ price_egp: -50 })).toBe(0);
      expect(getItemDiscountPercentage({ price_egp: 200, original_price_egp: 200 })).toBe(0);
      expect(getItemOriginalPriceEgp({ price_egp: 200, discount_percentage: 100 })).toBe(0);
      expect(getItemOriginalPriceEgp({ price_egp: 200, discount_percentage: 0 })).toBe(0);
    });
  });

  describe('youtube-url.util', () => {
    it('extracts canonical 11-char video IDs across all supported YouTube URL formats', () => {
      const id = 'AOtzdDq7vrI';
      expect(extractYoutubeVideoId(id)).toBe(id);
      expect(extractYoutubeVideoId(`https://www.youtube.com/watch?v=${id}`)).toBe(id);
      expect(extractYoutubeVideoId(`https://www.youtube.com/watch?feature=share&v=${id}&t=30s`)).toBe(id);
      expect(extractYoutubeVideoId(`https://youtu.be/${id}?si=abc`)).toBe(id);
      expect(extractYoutubeVideoId(`https://www.youtube-nocookie.com/embed/${id}`)).toBe(id);
      expect(extractYoutubeVideoId(`https://www.youtube.com/shorts/${id}`)).toBe(id);
      expect(extractYoutubeVideoId(`https://www.youtube.com/live/${id}`)).toBe(id);
    });

    it('returns null for empty, malformed, or non-YouTube URLs', () => {
      expect(extractYoutubeVideoId(null)).toBeNull();
      expect(extractYoutubeVideoId('')).toBeNull();
      expect(extractYoutubeVideoId('   ')).toBeNull();
      expect(extractYoutubeVideoId('https://vimeo.com/12345678901')).toBeNull();
      expect(extractYoutubeVideoId('short')).toBeNull();
    });

    it('distinguishes YouTube community posts from embeddable videos', () => {
      expect(isYoutubeCommunityPost('https://www.youtube.com/post/Ugkx123456')).toBeTrue();
      expect(isYoutubeCommunityPost('https://www.youtube.com/@spidermath/community')).toBeTrue();
      expect(isYoutubeCommunityPost('https://www.youtube.com/watch?v=AOtzdDq7vrI')).toBeFalse();
      expect(isYoutubeCommunityPost(null)).toBeFalse();
    });

    it('builds privacy-enhanced youtube-nocookie.com embed URLs with requested params', () => {
      const url = buildYoutubeEmbedUrl('https://youtu.be/AOtzdDq7vrI', {
        autoplay: false,
        enableJsApi: true
      });
      expect(url).toContain('https://www.youtube-nocookie.com/embed/AOtzdDq7vrI?');
      expect(url).toContain('autoplay=0');
      expect(url).toContain('rel=0');
      expect(url).toContain('modestbranding=1');
      expect(url).toContain('enablejsapi=1');
      expect(buildYoutubeEmbedUrl('https://example.com/not-youtube')).toBeNull();
    });
  });

  describe('whatsapp-link.util', () => {
    it('normalizes Egyptian 11-digit local numbers and falls back to DEFAULT_SUPPORT_WHATSAPP_NUMBER', () => {
      expect(normalizeWhatsAppPhone('010-1234-5678')).toBe('201012345678');
      expect(normalizeWhatsAppPhone('+20 100 555 4444')).toBe('201005554444');
      expect(normalizeWhatsAppPhone('')).toBe(DEFAULT_SUPPORT_WHATSAPP_NUMBER);
      expect(normalizeWhatsAppPhone(null)).toBe('201000000001');
    });

    it('builds valid wa.me links with encoded messages and omits ?text when empty', () => {
      expect(buildWhatsAppLink('01012345678')).toBe('https://wa.me/201012345678');
      expect(buildWhatsAppLink('01012345678', '   ')).toBe('https://wa.me/201012345678');
      const link = buildWhatsAppLink('+20 101 234 5678', 'مرحباً سبايدر ماث');
      expect(link).toBe(`https://wa.me/201012345678?text=${encodeURIComponent('مرحباً سبايدر ماث')}`);
    });
  });

  describe('cloudinary-upload.util', () => {
    let http: HttpClient;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()]
      });
      http = TestBed.inject(HttpClient);
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpMock.verify();
    });

    it('fetches signed upload token and optimizes returned Cloudinary URL via native fetch', async () => {
      const fetchSpy = spyOn(window, 'fetch').and.resolveTo(
        new Response(
          JSON.stringify({
            secure_url: 'https://res.cloudinary.com/demo/image/upload/v123/spider/q1.webp'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const blob = new Blob(['fake-webp'], { type: 'image/webp' });
      const uploadPromise = uploadSignedBlobToCloudinary(blob, 'question', http);

      const sigReq = httpMock.expectOne('/api/v1/assessments/upload-signature?target=question');
      expect(sigReq.request.method).toBe('GET');
      sigReq.flush({
        success: true,
        data: {
          signature: 'sig_abc',
          timestamp: 1700000000,
          folder: 'spider-math-questions',
          apiKey: 'key_123',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
        }
      });

      const finalUrl = await uploadPromise;
      expect(fetchSpy).toHaveBeenCalled();
      expect(finalUrl).toBe(
        'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_960,c_limit/v123/spider/q1.webp'
      );
    });

    it('falls back to HttpClient POST when native fetch rejects', async () => {
      spyOn(window, 'fetch').and.rejectWith(new Error('Network blocked'));

      const blob = new Blob(['fake-hw'], { type: 'image/webp' });
      const uploadPromise = uploadSignedBlobToCloudinary(blob, 'homework', http, {
        signatureUrl: '/api/v1/public/placement-test/upload-signature'
      });

      const sigReq = httpMock.expectOne('/api/v1/public/placement-test/upload-signature');
      sigReq.flush({
        success: true,
        data: {
          signature: 'sig_hw',
          timestamp: 1700000001,
          folder: 'spider-math-homework',
          apiKey: 'key_hw',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload'
        }
      });

      await new Promise((resolve) => setTimeout(resolve, 0));

      const fallbackReq = httpMock.expectOne('https://api.cloudinary.com/v1_1/demo/image/upload');
      expect(fallbackReq.request.method).toBe('POST');
      fallbackReq.flush({
        secure_url: 'https://res.cloudinary.com/demo/image/upload/v123/hw/p1.webp'
      });

      const finalUrl = await uploadPromise;
      expect(finalUrl).toContain('w_1200,c_limit');
    });

    it('fetchCloudinaryUploadSignature honors custom signatureUrl override', async () => {
      const sigPromise = fetchCloudinaryUploadSignature(http, 'homework', '/api/v1/custom/sig');
      const req = httpMock.expectOne('/api/v1/custom/sig');
      req.flush({
        success: true,
        data: {
          signature: 's',
          timestamp: 1,
          folder: 'f',
          apiKey: 'k',
          cloudName: 'c',
          uploadUrl: 'https://upload.test',
          allowedFormats: 'jpg,jpeg,png,webp'
        }
      });
      const data = await sigPromise;
      expect(data.signature).toBe('s');
      expect(data.allowedFormats).toBe('jpg,jpeg,png,webp');
    });

    it('appends allowed_formats to FormData for signed image uploads (M-05 signature sync)', async () => {
      let capturedFormData: FormData | null = null;
      spyOn(window, 'fetch').and.callFake(async (_url, init) => {
        capturedFormData = init?.body as FormData;
        return new Response(
          JSON.stringify({
            secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/spider-math-questions/q.webp'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      const blob = new Blob(['fake-webp'], { type: 'image/webp' });
      const uploadPromise = uploadSignedBlobToCloudinary(blob, 'question', http);
      const sigReq = httpMock.expectOne('/api/v1/assessments/upload-signature?target=question');
      sigReq.flush({
        success: true,
        data: {
          signature: 'sig_sync',
          timestamp: 1700000100,
          folder: 'spider-math-questions',
          apiKey: 'key_sync',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
          allowedFormats: 'jpg,jpeg,png,webp'
        }
      });

      await uploadPromise;
      expect(capturedFormData).not.toBeNull();
      expect(capturedFormData!.get('allowed_formats')).toBe('jpg,jpeg,png,webp');
      expect(capturedFormData!.get('folder')).toBe('spider-math-questions');
    });

    it('appends allowed_formats to FormData in extraction PDF and image uploaders (M-05)', async () => {
      const capturedBodies: FormData[] = [];
      spyOn(window, 'fetch').and.callFake(async (_url, init) => {
        capturedBodies.push(init?.body as FormData);
        return new Response(
          JSON.stringify({
            secure_url: 'https://res.cloudinary.com/demo/raw/upload/v1/spider-math-extraction-sources/s.bin',
            public_id: 'spider-math-extraction-sources/s.bin'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      // 1. Extraction PDF
      const pdfBlob = new Blob(['%PDF-1.4\n%test'], { type: 'application/pdf' });
      const pdfPromise = uploadExtractionPdfToCloudinary(pdfBlob, http);
      await new Promise((resolve) => setTimeout(resolve, 10));
      const pdfSigReq = httpMock.expectOne('/api/v1/assessments/upload-signature?target=extraction_pdf');
      pdfSigReq.flush({
        success: true,
        data: {
          signature: 'sig_pdf',
          timestamp: 1700000200,
          folder: 'spider-math-extraction-sources',
          apiKey: 'key_pdf',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/raw/upload',
          resourceType: 'raw',
          allowedFormats: 'pdf,bin'
        }
      });
      await pdfPromise;

      // 2. Extraction Image
      const canvas = document.createElement('canvas');
      canvas.width = 4;
      canvas.height = 4;
      const imgPromise = uploadExtractionImageToCloudinary(canvas, http);
      await new Promise((resolve) => setTimeout(resolve, 20));
      const imgSigReq = httpMock.expectOne('/api/v1/assessments/upload-signature?target=extraction_image');
      imgSigReq.flush({
        success: true,
        data: {
          signature: 'sig_img',
          timestamp: 1700000201,
          folder: 'spider-math-extraction-sources',
          apiKey: 'key_img',
          cloudName: 'demo',
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
          resourceType: 'image',
          allowedFormats: 'jpg,jpeg,png,webp'
        }
      });
      await imgPromise;

      expect(capturedBodies.length).toBe(2);
      expect(capturedBodies[0].get('allowed_formats')).toBe('pdf,bin');
      expect(capturedBodies[1].get('allowed_formats')).toBe('jpg,jpeg,png,webp');
    });
  });

  describe('quiz-question-normalizer.util', () => {
    it('resolves canonical question types accurately across explicit types and structural inference', () => {
      expect(resolveCanonicalQuestionType({ question_type: 'SHORT_ANSWER' })).toBe('INPUT_TEXT');
      expect(resolveCanonicalQuestionType({ acceptedAnswers: ['42'] })).toBe('INPUT_TEXT');
      expect(resolveCanonicalQuestionType({ question_type: 'ESSAY_PHOTO' })).toBe('ESSAY');
      expect(resolveCanonicalQuestionType({ options: [] })).toBe('ESSAY');
      expect(resolveCanonicalQuestionType({ options: ['A', 'B'] })).toBe('MCQ');
    });

    it('normalizes cached assessment questions with dual id/_id, module_index, and Cloudinary optimization', () => {
      const normalized = normalizeCachedQuestion(
        {
          _id: 'q_db_1',
          order: 3,
          textAr: 'أوجد قيمة x',
          questionImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/q.webp',
          options: ['10', { optionIndex: 1, textAr: '20', textEn: '20' }],
          moduleIndex: 2,
          requiresDesmos: true
        },
        0
      );

      expect(normalized.id).toBe('q_db_1');
      expect(normalized._id).toBe('q_db_1');
      expect(normalized.question_order).toBe(3);
      expect(normalized.question_type).toBe('MCQ');
      expect(normalized.module_index).toBe(2);
      expect(normalized.requires_desmos).toBeTrue();
      expect(normalized.question_image_url).toContain('w_960,c_limit');
      expect(normalized.options.length).toBe(2);
      expect(normalized.options[0].text_ar).toBe('10');
      expect(normalized.options[1].option_index).toBe(1);
    });

    it('normalizes placement questions preserving ESSAY_PHOTO contract, acceptedAnswers INPUT_TEXT inference, and default Desmos flag', () => {
      const essayQ = normalizePlacementQuestion(
        { id: 'pq_1', questionText: 'أثبت النظرية', options: [] },
        0,
        true
      );
      expect(essayQ.question_id).toBe('pq_1');
      expect(essayQ.question_type).toBe('ESSAY_PHOTO');
      expect(essayQ.has_desmos_calculator).toBeTrue();
      expect(essayQ.points).toBe(5);

      const inferredInput = normalizePlacementQuestion(
        { id: 'pq_2', questionText: 'أوجد الناتج', acceptedAnswers: ['12'] },
        1
      );
      expect(inferredInput.question_type).toBe('INPUT_TEXT');
    });
  });

  describe('pdfjs-loader.util', () => {
    const originalPdfJs = (window as any).pdfjsLib;

    afterEach(() => {
      resetPdfJsLoaderCache();
      if (originalPdfJs === undefined) {
        delete (window as any).pdfjsLib;
      } else {
        (window as any).pdfjsLib = originalPdfJs;
      }
    });

    it('returns existing window.pdfjsLib immediately and ensures local workerSrc is configured', async () => {
      const mockLib = { GlobalWorkerOptions: { workerSrc: '' }, getDocument: jasmine.createSpy() };
      (window as any).pdfjsLib = mockLib;

      const loaded = await loadPdfJsLib();
      expect(loaded).toBe(mockLib);
      expect(mockLib.GlobalWorkerOptions.workerSrc).toBe('/assets/libs/pdfjs/pdf.worker.min.mjs');
    });

    it('deduplicates concurrent loads using self-hosted module without injecting external CDN scripts', async () => {
      delete (window as any).pdfjsLib;
      resetPdfJsLoaderCache();

      const appendSpy = spyOn(document.head, 'appendChild').and.callThrough();
      let importCount = 0;
      const mockLib = { GlobalWorkerOptions: { workerSrc: '' }, getDocument: () => ({}) };
      const importer = async () => {
        importCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return mockLib;
      };

      const [first, second] = await Promise.all([
        loadPdfJsLib({ moduleImporter: importer }),
        loadPdfJsLib({ moduleImporter: importer })
      ]);

      expect(first).toBe(second);
      expect(importCount).toBe(1);
      expect(first.GlobalWorkerOptions.workerSrc).toBe('/assets/libs/pdfjs/pdf.worker.min.mjs');
      expect(appendSpy).not.toHaveBeenCalled();
    });

    it('resets memoized promise after failure so a subsequent retry can succeed', async () => {
      delete (window as any).pdfjsLib;
      resetPdfJsLoaderCache();

      let shouldFail = true;
      const importer = async () => {
        if (shouldFail) {
          throw new Error('Simulated load failure');
        }
        return { GlobalWorkerOptions: { workerSrc: '' }, getDocument: () => ({}) };
      };

      await expectAsync(loadPdfJsLib({ moduleImporter: importer })).toBeRejected();

      shouldFail = false;
      const recovered = await loadPdfJsLib({ moduleImporter: importer });
      expect(recovered).toBeTruthy();
      expect(recovered.GlobalWorkerOptions.workerSrc).toBe('/assets/libs/pdfjs/pdf.worker.min.mjs');
    });
  });

  describe('web-audio-sfx.util', () => {
    it('synthesizes notification chime, gentle celebration chime, and fanfare safely without throwing', () => {
      const ctx1 = playNotificationChimeSfx();
      const ctx2 = playGentleCelebrationChimeSfx();
      const ctx3 = playCelebrationFanfareSfx();

      expect(() => closeAudioContextSafely(ctx1)).not.toThrow();
      expect(() => closeAudioContextSafely(ctx2)).not.toThrow();
      expect(() => closeAudioContextSafely(ctx3)).not.toThrow();
      expect(() => closeAudioContextSafely(null)).not.toThrow();
      expect(() => closeAudioContextSafely(undefined)).not.toThrow();
    });

    it('auto-closes notification chime AudioContext when the second oscillator ends', () => {
      const closeSpy = jasmine.createSpy('close').and.returnValue(Promise.resolve());
      const oscillators: any[] = [];
      const fakeCtx = {
        currentTime: 0,
        destination: {},
        createOscillator: () => {
          const osc: any = {
            type: 'sine',
            frequency: { setValueAtTime: jasmine.createSpy() },
            connect: jasmine.createSpy(),
            start: jasmine.createSpy(),
            stop: jasmine.createSpy(),
            onended: null
          };
          oscillators.push(osc);
          return osc;
        },
        createGain: () => ({
          gain: { setValueAtTime: jasmine.createSpy(), exponentialRampToValueAtTime: jasmine.createSpy() },
          connect: jasmine.createSpy()
        }),
        close: closeSpy
      };

      const originalAudioCtx = (window as any).AudioContext;
      (window as any).AudioContext = function () {
        return fakeCtx;
      };
      try {
        playNotificationChimeSfx();
        expect(oscillators.length).toBe(2);
        expect(typeof oscillators[1].onended).toBe('function');
        oscillators[1].onended();
        expect(closeSpy).toHaveBeenCalledTimes(1);
      } finally {
        (window as any).AudioContext = originalAudioCtx;
      }
    });
  });

  describe('bilingual-display.util', () => {
    it('should not misclassify pure-English text containing invisible ALM (U+061C) or bidi controls as Arabic', () => {
      expect(hasArabicChars('Quadratic Equations\u061C')).toBeFalse();
      expect(hasArabicChars('\u061C\u202E\u200F\uFEFF')).toBeFalse();
      expect(hasArabicChars('المعادلات التربيعية')).toBeTrue();
      expect(hasArabicChars('\u061Cالمعادلات')).toBeTrue();
      expect(
        sanitizeEnglishText('Quadratic Equations\u061C\u202E', 'المعادلات التربيعية', 'Lesson')
      ).toBe('Quadratic Equations');
      expect(
        sanitizeEnglishText('المعادلات التربيعية', 'Pure English\u061C', 'Lesson')
      ).toBe('Pure English');
      expect(
        sanitizeEnglishText('\u061Cالمعادلات التربيعية', 'المعادلات', 'Lesson')
      ).toBe('Lesson');
    });
  });
});
