import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  AiExtractionMode,
  IAdminAssessmentQuestion,
  IStagedQuestion,
  IStagedQuestionOriginalSnapshot
} from '@core/models';
import { MathTopicsService } from '../../../../../core/services/math-topics.service';
import {
  applyBoundingBoxPadding,
  cropBoundingBoxToBlob
} from '../../../../../shared/utils/box2d-cropper.util';
import { IAiExtractionBackendResponse } from '../ai-question-extraction-modal.models';
import {
  MAX_ANSWER_KEY_PDF_BYTES,
  buildAnswerKeyPdfTooLargeError,
  detectAnswerKeyPdfPageCount,
  detectImageMimeFromDataUrl,
  readAndValidateAnswerKeyFile,
  renderAnswerKeyPdfPageToDataUrl
} from './ai-extraction-answer-key.helper';
import {
  buildFinalQuestionsFromStaged,
  formatAiExtractionError,
  optimizeCanvasForAiPayload,
  uploadAndPrepareStagedQuestions
} from './ai-extraction-insertion.helper';
import type { AiExtractionFileCloudService } from './ai-extraction-file-cloud.service';

export interface ExtractPageRequestContext {
  pageNumber: number;
  pageCanvas: HTMLCanvasElement | null;
  pageDataUrl: string | null;
  pageTextLayer?: string | null;
  extractionMode: AiExtractionMode;
  curriculum: string;
  gradeLevel: string;
  customApiKey: string;
  isMultiModule: boolean;
  targetModuleIndex: 1 | 2;
  isArabic?: boolean;
}

export type AnswerKeyMimeType = 'image/webp' | 'image/jpeg' | 'image/png' | 'application/pdf';

@Injectable({ providedIn: 'root' })
export class AiExtractionApiService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  private readonly topicsService = inject(MathTopicsService);

  // R2: Optional Answer Key (image or PDF) & step-by-step solution mode for extraction runs
  readonly answerKeyImageBase64 = signal<string | null>(null);
  readonly answerKeyFileName = signal<string | null>(null);
  readonly answerKeyMimeType = signal<AnswerKeyMimeType>('image/webp');
  readonly answerKeyPdfFile = signal<File | null>(null);
  readonly answerKeyTotalPages = signal<number>(0);
  readonly answerKeySelectedPage = signal<'ALL' | number>('ALL');
  readonly answerKeyRenderedPageBase64 = signal<string | null>(null);
  readonly answerKeyOwnerAssessmentId = signal<string | null>(null);
  readonly answerKeyOwnerSourceFileName = signal<string | null>(null);
  private answerKeyOwnerSourceFingerprint: string | null = null;
  readonly isReadingAnswerKey = signal<boolean>(false);
  readonly isRenderingAnswerKeyPage = signal<boolean>(false);
  readonly answerKeyError = signal<string | null>(null);
  readonly includeStepByStepSolutions = signal<boolean>(true);
  readonly isCombinedQuestionsAndAnswers = signal<boolean>(false);

  private answerKeyUploadToken = 0;
  private answerKeyRenderToken = 0;
  private inFlightReadPromise: Promise<void> | null = null;
  private inFlightRenderPromise: Promise<void> | null = null;
  private inFlightRenderPage: number | null = null;

  toggleCombinedQuestionsAndAnswers(enabled: boolean): void {
    this.isCombinedQuestionsAndAnswers.set(enabled);
    if (enabled) {
      this.clearAnswerKey();
    }
  }

  clearAnswerKey(): void {
    this.answerKeyUploadToken++;
    this.answerKeyRenderToken++;
    this.inFlightReadPromise = null;
    this.inFlightRenderPromise = null;
    this.inFlightRenderPage = null;
    this.answerKeyOwnerSourceFingerprint = null;
    this.answerKeyImageBase64.set(null);
    this.answerKeyFileName.set(null);
    this.answerKeyMimeType.set('image/webp');
    this.answerKeyPdfFile.set(null);
    this.answerKeyTotalPages.set(0);
    this.answerKeySelectedPage.set('ALL');
    this.answerKeyRenderedPageBase64.set(null);
    this.answerKeyOwnerAssessmentId.set(null);
    this.answerKeyOwnerSourceFileName.set(null);
    this.isReadingAnswerKey.set(false);
    this.isRenderingAnswerKeyPage.set(false);
    this.answerKeyError.set(null);
    this.includeStepByStepSolutions.set(true);
  }

  syncAnswerKeyForAssessment(assessmentId: string): void {
    if (!this.answerKeyFileName() && !this.answerKeyImageBase64()) return;
    const owner = (this.answerKeyOwnerAssessmentId() || '').trim();
    const cleanId = (assessmentId || '').trim();
    if (owner !== cleanId) this.clearAnswerKey();
  }

  syncAnswerKeyForSourceFile(
    assessmentId: string,
    newSourceFileName: string,
    prevSourceFileName?: string,
    newSourceFingerprint?: string | null
  ): void {
    const cleanId = (assessmentId || '').trim();
    const cleanNew = (newSourceFileName || '').trim();
    const cleanFp = (newSourceFingerprint || '').trim() || null;
    const ownerId = (this.answerKeyOwnerAssessmentId() || '').trim();
    const ownerFile = (this.answerKeyOwnerSourceFileName() || prevSourceFileName || '').trim();

    if (ownerId && cleanId && ownerId !== cleanId) {
      this.clearAnswerKey();
      return;
    }
    if (this.answerKeyFileName() || this.answerKeyImageBase64()) {
      const nameChanged = Boolean(ownerFile && cleanNew && ownerFile !== cleanNew);
      const sameNameDifferentFile = Boolean(
        ownerFile && cleanNew && ownerFile === cleanNew &&
          this.answerKeyOwnerSourceFingerprint && cleanFp && this.answerKeyOwnerSourceFingerprint !== cleanFp
      );
      if (nameChanged || sameNameDifferentFile) {
        this.clearAnswerKey();
        return;
      }
      if (cleanId) this.answerKeyOwnerAssessmentId.set(cleanId);
      if (cleanNew) this.answerKeyOwnerSourceFileName.set(cleanNew);
      if (cleanFp) this.answerKeyOwnerSourceFingerprint = cleanFp;
    }
  }

  attachAnswerKeyFile(
    rawFile: File,
    isArabic: boolean,
    fileCloud: AiExtractionFileCloudService,
    assessmentId: string,
    sourceFileName: string,
    cloudReadErrorMessage: string,
    sourceFileFingerprint?: string | null
  ): Promise<void> {
    this.answerKeyError.set(null);
    if (
      rawFile.size > MAX_ANSWER_KEY_PDF_BYTES &&
      ((rawFile.type || '').toLowerCase() === 'application/pdf' ||
        (rawFile.name || '').toLowerCase().endsWith('.pdf'))
    ) {
      this.answerKeyError.set(buildAnswerKeyPdfTooLargeError(isArabic));
      return Promise.resolve();
    }
    const token = ++this.answerKeyUploadToken;
    this.answerKeyRenderToken++;
    this.inFlightRenderPromise = null;
    this.inFlightRenderPage = null;
    this.isRenderingAnswerKeyPage.set(false);
    this.isReadingAnswerKey.set(true);
    const task = (async () => {
      try {
        const result = await readAndValidateAnswerKeyFile({
          rawFile,
          isArabic,
          fileCloud,
          optimizeFn: (c, fb, maxDim, quality) => this.getOptimizedAiBase64(c, fb, maxDim, quality)
        });
        if (token !== this.answerKeyUploadToken) return;
        if (result.kind === 'error') {
          this.answerKeyError.set(result.message);
          return;
        }
        this.answerKeyOwnerAssessmentId.set((assessmentId || '').trim() || null);
        this.answerKeyOwnerSourceFileName.set((sourceFileName || '').trim() || null);
        this.answerKeyOwnerSourceFingerprint = (sourceFileFingerprint || '').trim() || null;
        this.answerKeySelectedPage.set('ALL');
        this.answerKeyRenderedPageBase64.set(null);
        this.answerKeyTotalPages.set(0);
        this.answerKeyImageBase64.set(result.dataUrl);
        this.answerKeyFileName.set(result.fileName);
        this.includeStepByStepSolutions.set(true);

        if (result.kind === 'pdf') {
          this.answerKeyMimeType.set('application/pdf');
          this.answerKeyPdfFile.set(result.file);
          const pageCount = await detectAnswerKeyPdfPageCount(result.file);
          if (token === this.answerKeyUploadToken && pageCount > 0) this.answerKeyTotalPages.set(pageCount);
        } else {
          this.answerKeyMimeType.set(detectImageMimeFromDataUrl(result.dataUrl));
          this.answerKeyPdfFile.set(null);
        }
      } catch {
        if (token === this.answerKeyUploadToken) this.answerKeyError.set(cloudReadErrorMessage);
      } finally {
        if (token === this.answerKeyUploadToken) {
          this.isReadingAnswerKey.set(false);
          this.inFlightReadPromise = null;
        }
      }
    })();
    this.inFlightReadPromise = task;
    return task;
  }

  selectAnswerKeyPage(selection: 'ALL' | number, isArabic: boolean): Promise<void> {
    const token = ++this.answerKeyRenderToken;
    this.answerKeyError.set(null);
    if (selection === 'ALL') {
      this.inFlightRenderPromise = null;
      this.inFlightRenderPage = null;
      this.answerKeySelectedPage.set('ALL');
      this.answerKeyRenderedPageBase64.set(null);
      this.isRenderingAnswerKeyPage.set(false);
      return Promise.resolve();
    }
    const pdfFile = this.answerKeyPdfFile();
    if (!pdfFile || this.answerKeyMimeType() !== 'application/pdf') return Promise.resolve();
    const total = Math.max(1, this.answerKeyTotalPages() || 1);
    const safePage = Math.max(1, Math.min(total, Math.round(selection)));
    this.answerKeySelectedPage.set(safePage);
    this.answerKeyRenderedPageBase64.set(null);
    this.isRenderingAnswerKeyPage.set(true);
    this.inFlightRenderPage = safePage;
    const task = (async () => {
      try {
        const dataUrl = await renderAnswerKeyPdfPageToDataUrl(pdfFile, safePage, (c, fb, maxDim, quality) =>
          this.getOptimizedAiBase64(c, fb, maxDim, quality)
        );
        if (token === this.answerKeyRenderToken) this.answerKeyRenderedPageBase64.set(dataUrl);
      } catch {
        if (token === this.answerKeyRenderToken) {
          this.answerKeyError.set(
            isArabic
              ? `تعذر تحويل صفحة ${safePage} من نموذج الإجابة إلى صورة.`
              : `Failed to render answer key page ${safePage} as an image.`
          );
        }
      } finally {
        if (token === this.answerKeyRenderToken) {
          this.isRenderingAnswerKeyPage.set(false);
          this.inFlightRenderPromise = null;
          this.inFlightRenderPage = null;
        }
      }
    })();
    this.inFlightRenderPromise = task;
    return task;
  }

  private getReadyAnswerKeyPayload():
    | { base64: string; mimeType: AnswerKeyMimeType }
    | null
    | 'NEEDS_RENDER' {
    const rawBase64 = this.answerKeyImageBase64();
    if (!rawBase64) return null;
    const selected = this.answerKeySelectedPage();
    if (this.answerKeyMimeType() === 'application/pdf' && typeof selected === 'number') {
      const rendered = this.answerKeyRenderedPageBase64();
      return rendered ? { base64: rendered, mimeType: detectImageMimeFromDataUrl(rendered) } : 'NEEDS_RENDER';
    }
    return { base64: rawBase64, mimeType: this.answerKeyMimeType() };
  }

  private async ensureRenderedAnswerKeyPayload(
    isArabic: boolean
  ): Promise<{ base64: string; mimeType: AnswerKeyMimeType }> {
    const selected = this.answerKeySelectedPage();
    const pageNum = typeof selected === 'number' ? selected : 1;
    let rendered = this.answerKeyRenderedPageBase64();
    if (!rendered) {
      if (this.inFlightRenderPromise && this.inFlightRenderPage === pageNum) {
        await this.inFlightRenderPromise;
      } else {
        await this.selectAnswerKeyPage(pageNum, isArabic);
      }
      rendered = this.answerKeyRenderedPageBase64();
    }
    if (!rendered) {
      throw new Error(
        isArabic
          ? `تعذر تجهيز صفحة ${pageNum} من نموذج الإجابة. يرجى اختيار "جميع الصفحات" أو المحاولة مرة أخرى.`
          : `Could not prepare answer key page ${pageNum}. Please choose "All pages" or try again.`
      );
    }
    return { base64: rendered, mimeType: detectImageMimeFromDataUrl(rendered) };
  }

  /**
   * Scales oversized canvases down to <=1400px for fast AI inference (~1.3s),
   * while preserving smaller canvases verbatim and keeping the 2.0x original for local crops.
   */
  getOptimizedAiBase64(
    canvas: HTMLCanvasElement | null,
    fallbackDataUrl: string | null,
    maxDim = 1800,
    quality = 0.9
  ): string {
    return optimizeCanvasForAiPayload(
      canvas,
      fallbackDataUrl,
      isPlatformBrowser(this.platformId),
      maxDim,
      quality
    );
  }

  formatExtractionError(err: any, isArabic: boolean): string {
    return formatAiExtractionError(err, isArabic);
  }

  extractQuestionsFromPage(ctx: ExtractPageRequestContext): Promise<IStagedQuestion[]> {
    if (this.inFlightReadPromise) {
      return this.inFlightReadPromise.then(() => this.extractQuestionsFromPage(ctx));
    }
    const readyAnswerKey = this.getReadyAnswerKeyPayload();
    if (readyAnswerKey === 'NEEDS_RENDER') {
      return this.ensureRenderedAnswerKeyPayload(ctx.isArabic ?? true).then((resolvedKey) =>
        this.executeExtractPageRequest(ctx, resolvedKey)
      );
    }
    return this.executeExtractPageRequest(ctx, readyAnswerKey);
  }

  private async executeExtractPageRequest(
    ctx: ExtractPageRequestContext,
    effectiveAnswerKey: { base64: string; mimeType: AnswerKeyMimeType } | null
  ): Promise<IStagedQuestion[]> {
    const isTextOnlyMode = ctx.extractionMode === 'TEXT_LATEX_ONLY';
    const customKey = ctx.customApiKey.trim();
    const headers: Record<string, string> = {};
    if (customKey) {
      headers['x-gemini-api-key'] = customKey;
    }

    const imageBase64 = this.getOptimizedAiBase64(ctx.pageCanvas, ctx.pageDataUrl);
    const detectedMimeMatch = /^data:(image\/(?:webp|jpeg|png));base64,/i.exec(imageBase64);
    const detectedMimeType = detectedMimeMatch ? detectedMimeMatch[1].toLowerCase() : 'image/webp';

    const payload: Record<string, any> = {
      imageBase64,
      mimeType: detectedMimeType,
      mode: ctx.extractionMode,
      curriculum: ctx.curriculum,
      gradeLevel: ctx.gradeLevel,
      includeStepByStepSolutions:
        this.includeStepByStepSolutions() || Boolean(effectiveAnswerKey)
    };
    if (effectiveAnswerKey) {
      payload['answerKeyImageBase64'] = effectiveAnswerKey.base64;
      payload['answerKeyMimeType'] = effectiveAnswerKey.mimeType;
    }
    const cleanTextLayer = (ctx.pageTextLayer || '').trim();
    if (cleanTextLayer) {
      payload['pageTextLayer'] = cleanTextLayer;
    }
    const topics = this.topicsService.topics();
    if (topics.length > 0) {
      payload['availableTopics'] = topics.map((t) => ({
        key: t.key,
        name_en: t.nameEn,
        name_ar: t.nameAr
      }));
    }
    if (customKey) {
      payload['apiKey'] = customKey;
    }

    const res = await firstValueFrom(
      this.http.post<IAiExtractionBackendResponse>(
        '/api/v1/assessments/ai-extract-questions',
        payload,
        { headers }
      )
    );

    const rawQuestions = res?.data?.questions || [];
    const staged: IStagedQuestion[] = [];
    const isSmartHybridMode = ctx.extractionMode === 'SMART_HYBRID';

    for (let i = 0; i < rawQuestions.length; i++) {
      const rawQ = rawQuestions[i];
      let localCropBlob: Blob | null = null;
      let localCropPreviewUrl: string | null = null;
      const shouldCropImage =
        !isTextOnlyMode &&
        Boolean(rawQ.box_2d) &&
        (!isSmartHybridMode || Boolean(rawQ.has_geometry_diagram));
      let effectiveBox = shouldCropImage ? rawQ.box_2d : undefined;

      if (
        effectiveBox &&
        ctx.pageCanvas &&
        isPlatformBrowser(this.platformId) &&
        shouldCropImage
      ) {
        try {
          effectiveBox = isSmartHybridMode
            ? applyBoundingBoxPadding(effectiveBox, 0.045, 10)
            : applyBoundingBoxPadding(effectiveBox, 0.02, 4);
          const cropRes = await cropBoundingBoxToBlob(ctx.pageCanvas, effectiveBox);
          localCropBlob = cropRes.blob;
          localCropPreviewUrl = cropRes.dataUrl;
        } catch (cropErr) {
          console.warn('Auto-crop bounding box skipped:', cropErr);
        }
      }

      let localOptionCropBlobs: Array<Blob | null> | undefined;
      let localOptionCropPreviewUrls: Array<string | null> | undefined;
      if (
        !isTextOnlyMode &&
        Array.isArray(rawQ.option_boxes_2d) &&
        rawQ.option_boxes_2d.some(Boolean) &&
        ctx.pageCanvas &&
        isPlatformBrowser(this.platformId)
      ) {
        const optBlobs: Array<Blob | null> = [];
        const optPreviews: Array<string | null> = [];
        for (const optBox of rawQ.option_boxes_2d) {
          if (!optBox) {
            optBlobs.push(null);
            optPreviews.push(null);
            continue;
          }
          try {
            const paddedOptBox = applyBoundingBoxPadding(optBox, 0.03, 6);
            const optCrop = await cropBoundingBoxToBlob(ctx.pageCanvas, paddedOptBox);
            optBlobs.push(optCrop.blob);
            optPreviews.push(optCrop.dataUrl);
          } catch {
            optBlobs.push(null);
            optPreviews.push(null);
          }
        }
        if (optPreviews.some(Boolean)) {
          localOptionCropBlobs = optBlobs;
          localOptionCropPreviewUrls = optPreviews;
        }
      }

      const validRawOptions = Array.isArray(rawQ.options)
        ? rawQ.options.map((o) => (o || '').trim()).filter((o) => o.length > 0)
        : [];
      const croppedOptionImgCount = (localOptionCropPreviewUrls || []).filter(Boolean).length;
      const isActuallyMcq = validRawOptions.length >= 2 || croppedOptionImgCount >= 2;
      const resolvedType = isActuallyMcq ? 'MCQ' : 'ESSAY';
      const optSlotCount = isActuallyMcq
        ? Math.max(rawQ.options?.length || 0, localOptionCropPreviewUrls?.length || 0, 2)
        : 4;
      const resolvedOptions = isActuallyMcq
        ? Array.from({ length: optSlotCount }, (_, idx) => rawQ.options?.[idx] || '')
        : ['', '', '', ''];
      const isAnswerKeyUnmatched = rawQ.answer_key_matched === false;
      const isAiFallbackSolved = isAnswerKeyUnmatched && rawQ.ai_fallback_solved === true;
      const resolvedCorrectIndex =
        isActuallyMcq && isAnswerKeyUnmatched && !isAiFallbackSolved ? -1 : (rawQ.correct_option_index ?? 0);
      const resolvedSourceQuestionNumber = (rawQ.source_question_number || '').trim() || undefined;
      const resolvedAnswerKeyValue =
        typeof rawQ.answer_key_value === 'string' && rawQ.answer_key_value.trim()
          ? rawQ.answer_key_value.trim()
          : undefined;
      const resolvedAnswerKeyMatched =
        typeof rawQ.answer_key_matched === 'boolean' ? rawQ.answer_key_matched : undefined;
      const resolvedAiFallbackSolved = isAiFallbackSolved ? true : undefined;
      const resolvedPoints = rawQ.points > 0 ? rawQ.points : 1;
      const resolvedModuleIndex: 1 | 2 =
        ctx.isMultiModule && ctx.targetModuleIndex === 2 ? 2 : 1;
      const resolvedHasDiagram =
        !isTextOnlyMode &&
        (isSmartHybridMode
          ? Boolean(rawQ.has_geometry_diagram) && Boolean(effectiveBox)
          : Boolean(rawQ.has_geometry_diagram) || Boolean(effectiveBox));
      const resolvedBox2d = isTextOnlyMode
        ? undefined
        : effectiveBox
          ? ([...effectiveBox] as [number, number, number, number])
          : undefined;
      const resolvedCropBlob = isTextOnlyMode ? null : localCropBlob;
      const resolvedCropPreviewUrl = isTextOnlyMode ? null : localCropPreviewUrl;
      const resolvedModelAnswer =
        isAnswerKeyUnmatched && !isAiFallbackSolved ? '' : (rawQ.model_answer_text || '').trim();
      const resolvedTopicKey = (rawQ.topic_key || '').trim().toLowerCase() || null;
      const matchedTopic = resolvedTopicKey
        ? this.topicsService.topics().find((t) => t.key === resolvedTopicKey)
        : null;
      const resolvedTopicId = matchedTopic?.id || null;

      const originalSnapshot: IStagedQuestionOriginalSnapshot = {
        type: resolvedType,
        question_text: rawQ.question_text || '',
        options: [...resolvedOptions],
        ...(rawQ.option_boxes_2d && !isTextOnlyMode
          ? {
              option_boxes_2d: rawQ.option_boxes_2d.map((b) =>
                Array.isArray(b) ? ([...b] as [number, number, number, number]) : null
              )
            }
          : {}),
        ...(localOptionCropBlobs ? { localOptionCropBlobs: [...localOptionCropBlobs] } : {}),
        ...(localOptionCropPreviewUrls
          ? { localOptionCropPreviewUrls: [...localOptionCropPreviewUrls] }
          : {}),
        correct_option_index: resolvedCorrectIndex,
        points: resolvedPoints,
        moduleIndex: resolvedModuleIndex,
        model_answer_text: resolvedModelAnswer,
        topicId: resolvedTopicId,
        topicKey: resolvedTopicKey,
        ...(resolvedSourceQuestionNumber ? { source_question_number: resolvedSourceQuestionNumber } : {}),
        ...(resolvedAnswerKeyValue ? { answer_key_value: resolvedAnswerKeyValue } : {}),
        ...(typeof resolvedAnswerKeyMatched === 'boolean' ? { answer_key_matched: resolvedAnswerKeyMatched } : {}),
        ...(resolvedAiFallbackSolved ? { ai_fallback_solved: true } : {}),
        has_geometry_diagram: resolvedHasDiagram,
        box_2d: resolvedBox2d
          ? ([...resolvedBox2d] as [number, number, number, number])
          : undefined,
        localCropBlob: resolvedCropBlob,
        localCropPreviewUrl: resolvedCropPreviewUrl,
        question_image_url: null,
        isManualCrop: false
      };

      staged.push({
        id: `staged_${Date.now()}_${ctx.pageNumber}_${i}_${Math.random().toString(36).substring(2, 7)}`,
        checked: true,
        pageNumber: ctx.pageNumber,
        pageDataUrl: ctx.pageDataUrl,
        question_text: rawQ.question_text || '',
        type: resolvedType,
        options: [...resolvedOptions],
        ...(rawQ.option_boxes_2d && !isTextOnlyMode ? { option_boxes_2d: rawQ.option_boxes_2d } : {}),
        ...(localOptionCropBlobs ? { localOptionCropBlobs: [...localOptionCropBlobs] } : {}),
        ...(localOptionCropPreviewUrls
          ? { localOptionCropPreviewUrls: [...localOptionCropPreviewUrls] }
          : {}),
        correct_option_index: resolvedCorrectIndex,
        points: resolvedPoints,
        model_answer_text: resolvedModelAnswer,
        topicId: resolvedTopicId,
        topicKey: resolvedTopicKey,
        ...(resolvedSourceQuestionNumber ? { source_question_number: resolvedSourceQuestionNumber } : {}),
        ...(resolvedAnswerKeyValue ? { answer_key_value: resolvedAnswerKeyValue } : {}),
        ...(typeof resolvedAnswerKeyMatched === 'boolean' ? { answer_key_matched: resolvedAnswerKeyMatched } : {}),
        ...(resolvedAiFallbackSolved ? { ai_fallback_solved: true } : {}),
        has_geometry_diagram: resolvedHasDiagram,
        box_2d: resolvedBox2d,
        localCropBlob: resolvedCropBlob,
        localCropPreviewUrl: resolvedCropPreviewUrl,
        question_image_url: null,
        isManualCrop: false,
        moduleIndex: resolvedModuleIndex,
        originalSnapshot
      });
    }

    return staged;
  }

  buildFinalQuestionsSync(
    checked: IStagedQuestion[],
    isMultiModule: boolean,
    targetModuleIndex: 1 | 2,
    isArabic: boolean
  ): IAdminAssessmentQuestion[] {
    return buildFinalQuestionsFromStaged(checked, isMultiModule, targetModuleIndex, isArabic);
  }

  prepareQuestionsForInsertion(
    checked: IStagedQuestion[],
    isMultiModule: boolean,
    targetModuleIndex: 1 | 2,
    isArabic: boolean
  ): Promise<IAdminAssessmentQuestion[]> {
    return uploadAndPrepareStagedQuestions(
      checked,
      isMultiModule,
      targetModuleIndex,
      isArabic,
      this.http
    );
  }
}
