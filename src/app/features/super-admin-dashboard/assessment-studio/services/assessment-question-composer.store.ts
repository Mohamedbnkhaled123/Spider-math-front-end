import { computed, signal } from '@angular/core';
import { IAdminAssessmentQuestion, ICachedFileSession, QuestionType } from '@core/models';
import { AssessmentDraft } from '../../../../core/offline-db/assessment-draft.models';
import {
  IVisualMathEditorTarget,
  stripLatexDelimiters,
  toVisualMath
} from '../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import { cleanOptionText } from '../../../../shared/utils/option-formatter.util';
import {
  AdminQuestionComposerDraft,
  AdminQuestionDraftType
} from '../../shared/admin-question-composer/admin-question-composer.component';

export class AssessmentQuestionComposerStore {
  readonly isExamOptionsOpen = signal<boolean>(false);
  readonly isQuestionDrawerOpen = signal<boolean>(false);
  readonly isMathKeyboardOpen = signal<boolean>(false);
  readonly mathKeyboardTarget = signal<
    HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget | null
  >(null);
  readonly isManualSlicerOpen = signal<boolean>(false);
  readonly isManualSlicerLoading = signal<boolean>(false);
  readonly manualSlicerImageSource = signal<HTMLCanvasElement | string | null>(null);
  readonly manualSlicerPageNumber = signal<number | null>(null);
  readonly manualSlicerTotalPages = signal<number>(1);
  readonly manualSlicerInitialBox2d = signal<[number, number, number, number] | null>(null);
  readonly activeQuestionForSlicing = signal<IAdminAssessmentQuestion | null>(null);

  readonly newQuestionType = signal<QuestionType>('MCQ');
  readonly newQuestionTextAr = signal<string>('');
  readonly newQuestionImageUrl = signal<string | null>(null);
  readonly newQuestionSourcePageNumber = signal<number | null>(null);
  readonly newQuestionSourceBox2d = signal<[number, number, number, number] | null>(null);
  readonly newQuestionOptions = signal<string[]>(['', '', '', '']);
  readonly newQuestionOptionImageUrls = signal<(string | null)[]>([null, null, null, null]);
  readonly newQuestionAcceptedAnswers = signal<string[]>(['']);
  readonly newQuestionCorrectIndex = signal<number>(0);
  readonly newQuestionPoints = signal<number>(5);
  readonly newQuestionModuleIndex = signal<1 | 2>(1);
  readonly newQuestionYoutubeUrl = signal<string>('');
  readonly newQuestionSolutionType = signal<'VIDEO' | 'POST'>('VIDEO');
  readonly newQuestionModelAnswerText = signal<string>('');
  readonly newQuestionTopicId = signal<string | null>(null);
  readonly newQuestionTopicKey = signal<string | null>(null);
  readonly editingQuestionId = signal<string | null>(null);
  readonly composerOriginalSnapshot = signal<AdminQuestionComposerDraft | null>(null);
  wasComposerEmptyBeforeLastChange = false;

  readonly composerDraft = computed<AdminQuestionComposerDraft>(() => {
    const rawType = this.newQuestionType();
    const type: AdminQuestionDraftType =
      rawType === 'INPUT_TEXT' ? 'INPUT_TEXT' : rawType === 'MCQ' ? 'MCQ' : 'ESSAY';
    return {
      type,
      textAr: this.newQuestionTextAr(),
      imageUrl: this.newQuestionImageUrl(),
      options: this.newQuestionOptions(),
      optionImageUrls: this.newQuestionOptionImageUrls().some(Boolean)
        ? this.newQuestionOptionImageUrls()
        : undefined,
      correctIndex: this.newQuestionCorrectIndex(),
      acceptedAnswers: this.newQuestionAcceptedAnswers(),
      youtubeUrl: this.newQuestionYoutubeUrl(),
      solutionType: this.newQuestionSolutionType(),
      modelAnswerText: this.newQuestionModelAnswerText(),
      topicId: this.newQuestionTopicId(),
      topicKey: this.newQuestionTopicKey(),
      points: this.newQuestionPoints(),
      moduleIndex: this.newQuestionModuleIndex()
    };
  });

  readonly isComposerDirtyFromOriginal = computed<boolean>(() => {
    const snap = this.composerOriginalSnapshot();
    if (!snap) return false;
    const cur = this.composerDraft();
    if (cur.type !== snap.type) return true;
    if ((cur.textAr || '') !== (snap.textAr || '')) return true;
    if ((cur.imageUrl || null) !== (snap.imageUrl || null)) return true;
    if (cur.correctIndex !== snap.correctIndex) return true;
    if ((cur.youtubeUrl || '') !== (snap.youtubeUrl || '')) return true;
    if (cur.solutionType !== snap.solutionType) return true;
    if ((cur.modelAnswerText || '') !== (snap.modelAnswerText || '')) return true;
    if ((cur.topicKey || null) !== (snap.topicKey || null)) return true;
    if (cur.points !== snap.points) return true;
    if (cur.moduleIndex !== snap.moduleIndex) return true;
    if (cur.options.length !== snap.options.length) return true;
    for (let i = 0; i < cur.options.length; i++) {
      if ((cur.options[i] || '') !== (snap.options[i] || '')) return true;
      if ((cur.optionImageUrls?.[i] || null) !== (snap.optionImageUrls?.[i] || null)) return true;
    }
    if (cur.acceptedAnswers.length !== snap.acceptedAnswers.length) return true;
    for (let i = 0; i < cur.acceptedAnswers.length; i++) {
      if ((cur.acceptedAnswers[i] || '') !== (snap.acceptedAnswers[i] || '')) return true;
    }
    return false;
  });

  cloneComposerDraft(draft: AdminQuestionComposerDraft): AdminQuestionComposerDraft {
    return {
      type: draft.type,
      textAr: draft.textAr || '',
      imageUrl: draft.imageUrl || null,
      options: Array.isArray(draft.options) ? [...draft.options] : ['', '', '', ''],
      optionImageUrls: Array.isArray(draft.optionImageUrls) && draft.optionImageUrls.some(Boolean)
        ? [...draft.optionImageUrls]
        : undefined,
      correctIndex: Number.isFinite(draft.correctIndex) ? draft.correctIndex : 0,
      acceptedAnswers:
        Array.isArray(draft.acceptedAnswers) && draft.acceptedAnswers.length > 0
          ? [...draft.acceptedAnswers]
          : [''],
      youtubeUrl: draft.youtubeUrl || '',
      solutionType: draft.solutionType === 'POST' ? 'POST' : 'VIDEO',
      modelAnswerText: draft.modelAnswerText || '',
      topicId: draft.topicId || null,
      topicKey: draft.topicKey || null,
      points: Number.isFinite(draft.points) ? draft.points : 5,
      moduleIndex: draft.moduleIndex === 2 ? 2 : 1
    };
  }

  hasUnsavedComposerInput(): boolean {
    return (
      Boolean(this.newQuestionTextAr().trim()) ||
      Boolean(this.newQuestionImageUrl()) ||
      this.newQuestionOptions().some((o) => Boolean((o || '').trim())) ||
      this.newQuestionOptionImageUrls().some(Boolean) ||
      this.newQuestionAcceptedAnswers().some((a) => Boolean((a || '').trim()))
    );
  }

  resetQuestionForm(moduleFilterTab: 'ALL' | 1 | 2, resetModuleToDefault = false): void {
    this.isQuestionDrawerOpen.set(false);
    this.isExamOptionsOpen.set(false);
    this.isMathKeyboardOpen.set(false);
    this.mathKeyboardTarget.set(null);
    this.editingQuestionId.set(null);
    this.newQuestionType.set('MCQ');
    this.newQuestionTextAr.set('');
    this.newQuestionImageUrl.set(null);
    this.newQuestionSourcePageNumber.set(null);
    this.newQuestionSourceBox2d.set(null);
    this.newQuestionOptions.set(['', '', '', '']);
    this.newQuestionOptionImageUrls.set([null, null, null, null]);
    this.newQuestionAcceptedAnswers.set(['']);
    this.newQuestionCorrectIndex.set(0);
    this.newQuestionPoints.set(5);
    if (resetModuleToDefault) {
      this.newQuestionModuleIndex.set(1);
    } else if (moduleFilterTab === 1 || moduleFilterTab === 2) {
      this.newQuestionModuleIndex.set(moduleFilterTab);
    }
    this.newQuestionYoutubeUrl.set('');
    this.newQuestionSolutionType.set('VIDEO');
    this.newQuestionModelAnswerText.set('');
    this.newQuestionTopicId.set(null);
    this.newQuestionTopicKey.set(null);
    this.composerOriginalSnapshot.set(null);
    this.wasComposerEmptyBeforeLastChange = false;
  }

  loadQuestionForEdit(q: IAdminAssessmentQuestion): void {
    this.mathKeyboardTarget.set(null);
    this.editingQuestionId.set(q.id);
    this.newQuestionType.set(q.type === 'ESSAY_PHOTO' ? 'ESSAY' : q.type);
    this.newQuestionTextAr.set(q.textAr || '');
    this.newQuestionImageUrl.set(q.questionImageUrl || null);
    this.newQuestionSourcePageNumber.set(q.sourcePageNumber ?? null);
    this.newQuestionSourceBox2d.set(
      Array.isArray(q.sourceBox2d) && q.sourceBox2d.length === 4 ? [...q.sourceBox2d] : null
    );
    const rawOpts =
      q.options?.length === 4
        ? [...q.options]
        : q.options?.length
          ? [...q.options, '', '', ''].slice(0, 4)
          : ['', '', '', ''];
    this.newQuestionOptions.set(rawOpts);
    const rawOptImgs = q.optionImageUrls || [];
    this.newQuestionOptionImageUrls.set(
      Array.from({ length: rawOpts.length }, (_, i) => rawOptImgs[i] || null)
    );
    this.newQuestionAcceptedAnswers.set(q.acceptedAnswers?.length ? [...q.acceptedAnswers] : ['']);
    this.newQuestionCorrectIndex.set(q.correctOptionIndex >= 0 ? q.correctOptionIndex : 0);
    this.newQuestionPoints.set(Math.max(1, Math.min(50, Number(q.points) || 5)));
    this.newQuestionModuleIndex.set(q.moduleIndex === 2 ? 2 : 1);
    const yt = (q.youtubeSolutionUrl || '').trim();
    this.newQuestionYoutubeUrl.set(yt);
    this.newQuestionSolutionType.set(
      yt.includes('/post/') || yt.includes('/community') ? 'POST' : 'VIDEO'
    );
    this.newQuestionModelAnswerText.set(q.explanationAr || '');
    this.newQuestionTopicId.set(q.topicId || null);
    this.newQuestionTopicKey.set(q.topicKey || null);
    this.composerOriginalSnapshot.set(this.cloneComposerDraft(this.composerDraft()));
    this.wasComposerEmptyBeforeLastChange = false;
  }

  applyDraftFields(next: AdminQuestionComposerDraft): {
    imageChanged: boolean;
    moduleChanged: boolean;
  } {
    this.wasComposerEmptyBeforeLastChange = !this.hasUnsavedComposerInput();
    const prevImg = this.newQuestionImageUrl();
    const prevMod = this.newQuestionModuleIndex();
    this.newQuestionType.set(next.type);
    this.newQuestionTextAr.set(next.textAr);
    this.newQuestionImageUrl.set(next.imageUrl);
    this.newQuestionOptions.set(next.options);
    this.newQuestionOptionImageUrls.set(
      Array.from({ length: Math.max(4, next.options.length) }, (_, i) => next.optionImageUrls?.[i] || null)
    );
    this.newQuestionCorrectIndex.set(next.correctIndex);
    this.newQuestionAcceptedAnswers.set(next.acceptedAnswers);
    this.newQuestionYoutubeUrl.set(next.youtubeUrl);
    this.newQuestionSolutionType.set(next.solutionType);
    this.newQuestionModelAnswerText.set(next.modelAnswerText ?? '');
    this.newQuestionTopicId.set(next.topicId ?? null);
    this.newQuestionTopicKey.set(next.topicKey ?? null);
    this.newQuestionPoints.set(next.points);
    return {
      imageChanged: Boolean(next.imageUrl && next.imageUrl !== prevImg),
      moduleChanged: next.moduleIndex !== prevMod
    };
  }

  captureSnapshotIfPastedIntoEmpty(): boolean {
    const captured =
      this.wasComposerEmptyBeforeLastChange &&
      !this.editingQuestionId() &&
      !this.composerOriginalSnapshot() &&
      this.hasUnsavedComposerInput();
    if (captured) {
      this.composerOriginalSnapshot.set(this.cloneComposerDraft(this.composerDraft()));
    }
    this.wasComposerEmptyBeforeLastChange = false;
    return captured;
  }

  undoToOriginalSnapshot(): boolean {
    const snap = this.composerOriginalSnapshot();
    if (!snap) return false;
    const restored = this.cloneComposerDraft(snap);
    this.newQuestionType.set(restored.type);
    this.newQuestionTextAr.set(restored.textAr);
    this.newQuestionImageUrl.set(restored.imageUrl);
    this.newQuestionOptions.set(restored.options);
    this.newQuestionOptionImageUrls.set(
      Array.from({ length: Math.max(4, restored.options.length) }, (_, i) => restored.optionImageUrls?.[i] || null)
    );
    this.newQuestionCorrectIndex.set(restored.correctIndex);
    this.newQuestionAcceptedAnswers.set(restored.acceptedAnswers);
    this.newQuestionYoutubeUrl.set(restored.youtubeUrl);
    this.newQuestionSolutionType.set(restored.solutionType);
    this.newQuestionModelAnswerText.set(restored.modelAnswerText || '');
    this.newQuestionTopicId.set(restored.topicId || null);
    this.newQuestionTopicKey.set(restored.topicKey || null);
    this.newQuestionPoints.set(restored.points);
    this.newQuestionModuleIndex.set(restored.moduleIndex);
    this.wasComposerEmptyBeforeLastChange = false;
    return true;
  }

  buildQuestionFields(isMultiModule: boolean, isArabic: boolean) {
    const text = this.newQuestionTextAr().trim();
    const qType = this.newQuestionType();
    const points = Math.max(1, Math.min(50, Number(this.newQuestionPoints()) || 5));
    return {
      type: qType,
      textAr: text || (isArabic ? 'مسألة رياضية مصورة' : 'Visual Math Problem'),
      questionImageUrl: this.newQuestionImageUrl(),
      options: qType === 'MCQ' ? this.newQuestionOptions().map((o) => cleanOptionText(o).trim()) : [],
      ...(qType === 'MCQ' && this.newQuestionOptionImageUrls().some(Boolean)
        ? { optionImageUrls: [...this.newQuestionOptionImageUrls()] }
        : { optionImageUrls: undefined }),
      correctOptionIndex: qType === 'MCQ' ? this.newQuestionCorrectIndex() : -1,
      acceptedAnswers:
        qType === 'INPUT_TEXT'
          ? this.newQuestionAcceptedAnswers()
              .map((a) => a.trim())
              .filter(Boolean)
          : undefined,
      points,
      moduleIndex: (isMultiModule ? (this.newQuestionModuleIndex() === 2 ? 2 : 1) : 1) as 1 | 2,
      topicId: this.newQuestionTopicId() || null,
      topicKey: this.newQuestionTopicKey() || null,
      explanationAr: (this.newQuestionModelAnswerText() || '').trim(),
      youtubeSolutionUrl: (this.newQuestionYoutubeUrl() || '').trim() || null,
      ...(this.newQuestionSourcePageNumber() !== null
        ? { sourcePageNumber: this.newQuestionSourcePageNumber() }
        : {}),
      ...(this.newQuestionSourceBox2d()
        ? { sourceBox2d: [...this.newQuestionSourceBox2d()!] as [number, number, number, number] }
        : {})
    };
  }

  buildComposerSnapshot(): AssessmentDraft['composerSnapshot'] {
    return {
      editingQuestionId: this.editingQuestionId(),
      type: this.newQuestionType(),
      textAr: this.newQuestionTextAr(),
      imageUrl: this.newQuestionImageUrl(),
      options: this.newQuestionOptions(),
      acceptedAnswers: this.newQuestionAcceptedAnswers(),
      correctIndex: this.newQuestionCorrectIndex(),
      points: this.newQuestionPoints(),
      moduleIndex: this.newQuestionModuleIndex(),
      youtubeUrl: this.newQuestionYoutubeUrl(),
      solutionType: this.newQuestionSolutionType(),
      modelAnswerText: this.newQuestionModelAnswerText(),
      topicId: this.newQuestionTopicId(),
      topicKey: this.newQuestionTopicKey(),
      originalSnapshot: this.composerOriginalSnapshot()
        ? this.cloneComposerDraft(this.composerOriginalSnapshot()!)
        : null
    };
  }

  restoreFromSnapshot(
    snapshot: AssessmentDraft['composerSnapshot'] | undefined,
    moduleFilterTab: 'ALL' | 1 | 2
  ): void {
    if (
      snapshot &&
      (Boolean(snapshot.textAr?.trim()) ||
        Boolean(snapshot.imageUrl) ||
        (snapshot.options || []).some((o) => Boolean((o || '').trim())) ||
        (snapshot.acceptedAnswers || []).some((a) => Boolean((a || '').trim())))
    ) {
      this.editingQuestionId.set(snapshot.editingQuestionId);
      this.newQuestionType.set(snapshot.type || 'MCQ');
      this.newQuestionTextAr.set(snapshot.textAr || '');
      this.newQuestionImageUrl.set(snapshot.imageUrl || null);
      this.newQuestionOptions.set(snapshot.options || ['', '', '', '']);
      this.newQuestionAcceptedAnswers.set(
        snapshot.acceptedAnswers?.length ? [...snapshot.acceptedAnswers] : ['']
      );
      this.newQuestionCorrectIndex.set(snapshot.correctIndex ?? 0);
      this.newQuestionPoints.set(snapshot.points ?? 5);
      this.newQuestionModuleIndex.set(snapshot.moduleIndex ?? 1);
      this.newQuestionYoutubeUrl.set(snapshot.youtubeUrl || '');
      this.newQuestionModelAnswerText.set(snapshot.modelAnswerText || '');
      this.newQuestionTopicId.set(snapshot.topicId || null);
      this.newQuestionTopicKey.set(snapshot.topicKey || null);
      this.newQuestionSolutionType.set(
        snapshot.solutionType === 'POST'
          ? 'POST'
          : (snapshot.youtubeUrl || '').includes('/post/') ||
              (snapshot.youtubeUrl || '').includes('/community')
            ? 'POST'
            : 'VIDEO'
      );
      this.composerOriginalSnapshot.set(
        snapshot.originalSnapshot ? this.cloneComposerDraft(snapshot.originalSnapshot) : null
      );
      this.wasComposerEmptyBeforeLastChange = false;
    } else {
      this.resetQuestionForm(moduleFilterTab);
    }
  }

  updateOption(index: number, value: string): void {
    const visualVal = toVisualMath(value);
    this.newQuestionOptions.update((opts) => {
      const copy = opts.length === 4 ? [...opts] : [...opts, '', '', ''].slice(0, 4);
      copy[index] = visualVal;
      return copy;
    });
  }

  updateAcceptedAnswer(idx: number, eventOrVal: Event | string): void {
    const val =
      typeof eventOrVal === 'string'
        ? toVisualMath(eventOrVal)
        : toVisualMath((eventOrVal.target as HTMLInputElement)?.value || '');
    this.newQuestionAcceptedAnswers.update((arr) => {
      const copy = [...arr];
      copy[idx] = val;
      return copy;
    });
  }

  applyMathKeyboardValueChange(val: string): boolean {
    const target = this.mathKeyboardTarget();
    if (!target || !('tagName' in target)) return false;
    const visualVal = stripLatexDelimiters(val);
    if (target.value !== visualVal) {
      const rawPos = target.selectionStart ?? val.length;
      const adjustedPos = Math.min(stripLatexDelimiters(val.slice(0, rawPos)).length, visualVal.length);
      target.value = visualVal;
      target.setSelectionRange(adjustedPos, adjustedPos);
    }
    if (target.tagName.toLowerCase() === 'textarea') {
      this.newQuestionTextAr.set(visualVal);
    } else {
      const optIdx = target.getAttribute('data-opt-index');
      if (optIdx !== null) this.updateOption(Number(optIdx), visualVal);
      const ansIdx = target.getAttribute('data-ans-index');
      if (ansIdx !== null) this.updateAcceptedAnswer(Number(ansIdx), visualVal);
    }
    return true;
  }

  resolveManualSlicerImageSource(sess: ICachedFileSession | null): HTMLCanvasElement | string | null {
    if (!sess) return null;
    if (sess.canvas) return sess.canvas;
    if (sess.dataUrl) return sess.dataUrl;
    if (sess.fileType === 'image') {
      const idx = Math.max(0, (sess.pageNumber || 1) - 1);
      if (sess.remoteFileUrls?.length) {
        return sess.remoteFileUrls[idx] || sess.remoteFileUrls[0] || sess.remoteFileUrl || null;
      }
      return sess.remoteFileUrl || null;
    }
    return null;
  }
}
