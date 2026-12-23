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
  cropBoundingBoxToBlob,
  uploadBlobToCloudinary
} from '../../../../../shared/utils/box2d-cropper.util';
import { sanitizeMcqOptionsForSave } from '../../../shared/admin-math-answer.util';
import { IAiExtractionBackendResponse } from '../ai-question-extraction-modal.models';

export interface ExtractPageRequestContext {
  pageNumber: number;
  pageCanvas: HTMLCanvasElement | null;
  pageDataUrl: string | null;
  extractionMode: AiExtractionMode;
  curriculum: string;
  gradeLevel: string;
  customApiKey: string;
  isMultiModule: boolean;
  targetModuleIndex: 1 | 2;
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
  readonly includeStepByStepSolutions = signal<boolean>(false);

  clearAnswerKey(): void {
    this.answerKeyImageBase64.set(null);
    this.answerKeyFileName.set(null);
    this.answerKeyMimeType.set('image/webp');
    this.includeStepByStepSolutions.set(false);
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
    if (
      !canvas ||
      !isPlatformBrowser(this.platformId) ||
      canvas.width === 0 ||
      canvas.height === 0 ||
      (canvas.width <= maxDim && canvas.height <= maxDim)
    ) {
      return fallbackDataUrl || '';
    }

    try {
      const scale = Math.min(maxDim / canvas.width, maxDim / canvas.height);
      const scaled = document.createElement('canvas');
      scaled.width = Math.max(1, Math.round(canvas.width * scale));
      scaled.height = Math.max(1, Math.round(canvas.height * scale));
      const ctx = scaled.getContext('2d');
      if (!ctx) return fallbackDataUrl || '';
      ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
      const compressed = scaled.toDataURL('image/webp', quality);
      return compressed && compressed.length > 30 ? compressed : fallbackDataUrl || '';
    } catch {
      return fallbackDataUrl || '';
    }
  }

  formatExtractionError(err: any, isArabic: boolean): string {
    const status = err?.status;
    let raw = 'Server error';
    if (typeof err?.error === 'object' && err?.error !== null) {
      raw = err.error?.error?.message || err.error?.message || err?.message || raw;
    } else if (typeof err?.error === 'string' && err.error.trim().length > 0) {
      raw = err.error.trim();
    } else if (err?.message) {
      raw = err.message;
    }

    if (status === 504 || /504|timeout|error occurred with your deployment/i.test(raw)) {
      return isArabic
        ? 'انتهت مهلة الاستجابة من الخادم (504). يرجى المحاولة مرة أخرى أو تقليل عدد الصفحات المحددة.'
        : 'Server gateway timeout (504). Please try again or reduce the number of selected pages.';
    }
    return raw;
  }

  async extractQuestionsFromPage(ctx: ExtractPageRequestContext): Promise<IStagedQuestion[]> {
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
        this.includeStepByStepSolutions() || Boolean(this.answerKeyImageBase64())
    };
    const answerKeyBase64 = this.answerKeyImageBase64();
    if (answerKeyBase64) {
      payload['answerKeyImageBase64'] = answerKeyBase64;
      payload['answerKeyMimeType'] = this.answerKeyMimeType();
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
      const resolvedCorrectIndex = rawQ.correct_option_index ?? 0;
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
      const resolvedModelAnswer = (rawQ.model_answer_text || '').trim();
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
    return checked.map((q) => {
      const finalImageUrl = q.question_image_url || null;
      const isMcq = q.type === 'MCQ';
      const isInputText = q.type === 'INPUT_TEXT';
      const sanitizedMcq = isMcq
        ? sanitizeMcqOptionsForSave(q.options, q.correct_option_index, isArabic, q.option_image_urls)
        : { options: [] as string[], optionImageUrls: undefined, correctIndex: 0 };

      const validAccepted = isInputText
        ? (q.acceptedAnswers || q.accepted_answers || [])
            .map((a) => (a || '').trim())
            .filter(Boolean)
        : undefined;

      return {
        id: `q_ai_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        order: 0,
        type: q.type,
        textAr:
          q.question_text.trim() ||
          (finalImageUrl
            ? isArabic
              ? 'حل المسألة الآتية'
              : 'Solve the following problem'
            : ''),
        questionImageUrl: finalImageUrl,
        options: sanitizedMcq.options,
        ...(sanitizedMcq.optionImageUrls ? { optionImageUrls: sanitizedMcq.optionImageUrls } : {}),
        correctOptionIndex: sanitizedMcq.correctIndex,
        acceptedAnswers: isInputText
          ? validAccepted && validAccepted.length > 0
            ? validAccepted
            : []
          : undefined,
        points: q.points > 0 ? q.points : 1,
        topicId: q.topicId || null,
        topicKey: q.topicKey || null,
        explanationAr: (q.model_answer_text || '').trim(),
        moduleIndex: isMultiModule
          ? q.moduleIndex === 2
            ? 2
            : q.moduleIndex === 1
              ? 1
              : targetModuleIndex === 2
                ? 2
                : 1
          : 1
      };
    });
  }

  private async dataUrlToBlob(dataUrl: string | null | undefined): Promise<Blob | null> {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
    try {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) return null;
      const header = dataUrl.slice(0, commaIdx);
      const body = dataUrl.slice(commaIdx + 1);
      const mimeMatch = header.match(/^data:([^;]+)/i);
      const mime = mimeMatch ? mimeMatch[1] : 'image/webp';
      if (/;base64/i.test(header)) {
        const binary = atob(body);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        return new Blob([bytes], { type: mime });
      }
      return new Blob([decodeURIComponent(body)], { type: mime });
    } catch {
      try {
        return await fetch(dataUrl).then((r) => r.blob());
      } catch {
        return null;
      }
    }
  }

  async prepareQuestionsForInsertion(
    checked: IStagedQuestion[],
    isMultiModule: boolean,
    targetModuleIndex: 1 | 2,
    isArabic: boolean
  ): Promise<IAdminAssessmentQuestion[]> {
    for (const q of checked) {
      if (
        !q.question_image_url &&
        (q.localCropBlob || q.localCropPreviewUrl?.startsWith('data:image/'))
      ) {
        const blobToUpload =
          q.localCropBlob || (await this.dataUrlToBlob(q.localCropPreviewUrl));
        if (!blobToUpload) {
          q.question_image_url = q.localCropPreviewUrl || null;
          continue;
        }
        try {
          q.question_image_url = await uploadBlobToCloudinary(
            blobToUpload,
            'question',
            this.http,
            q.isManualCrop ? { maxWidth: 1600 } : undefined
          );
        } catch {
          q.question_image_url = q.localCropPreviewUrl || null;
        }
      }

      if (
        q.type === 'MCQ' &&
        (q.localOptionCropBlobs?.some(Boolean) || q.localOptionCropPreviewUrls?.some(Boolean))
      ) {
        const optLen = Math.max(
          q.options?.length || 0,
          q.localOptionCropBlobs?.length || 0,
          q.localOptionCropPreviewUrls?.length || 0,
          q.option_image_urls?.length || 0
        );
        const nextOptUrls: Array<string | null> = Array.from(
          { length: optLen },
          (_, idx) => q.option_image_urls?.[idx] || null
        );
        for (let optIdx = 0; optIdx < optLen; optIdx++) {
          if (nextOptUrls[optIdx]) continue;
          const localBlob = q.localOptionCropBlobs?.[optIdx] || null;
          const localPreview = q.localOptionCropPreviewUrls?.[optIdx] || null;
          if (!localBlob && !localPreview?.startsWith('data:image/')) continue;
          const blobToUpload = localBlob || (await this.dataUrlToBlob(localPreview));
          if (!blobToUpload) continue;
          nextOptUrls[optIdx] = await uploadBlobToCloudinary(
            blobToUpload,
            'question',
            this.http,
            { maxWidth: 900 }
          );
        }
        q.option_image_urls = nextOptUrls.some(Boolean) ? nextOptUrls : undefined;
      }
    }

    return this.buildFinalQuestionsSync(checked, isMultiModule, targetModuleIndex, isArabic);
  }
}
