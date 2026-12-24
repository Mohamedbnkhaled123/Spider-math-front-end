import { ICachedFileSession, IStagedQuestion } from '@core/models';
import { AiExtractionWizardStore } from './ai-extraction-wizard.store';
import type { AiExtractionApiService } from './ai-extraction-api.service';
import { doesSessionNeedRecovery } from './ai-extraction-media-cache.helper';

export interface ExtractionLifecycleHost {
  readonly store: AiExtractionWizardStore;
  readonly extractionApi?: AiExtractionApiService;
  lastAssessmentId: string | null;
  wasOpen: boolean;
  activeHydrationToken: number;
  pendingPdfPageNavigation: number | null;
  currentCanvasPageNumber: number | null;
  registerModal: () => void;
  restoreCachedSession: (session: ICachedFileSession) => void;
  clearPageCanvasCache: () => void;
  getStoredPageFromSessionStorage: (assessmentId: string, fileName: string) => number | null;
  emitFileSession: () => void;
  markForCheck: () => void;
}

export async function hydrateExtractionSessionFromDb(
  host: ExtractionLifecycleHost,
  effId: string,
  token: number
): Promise<void> {
  const store = host.store;
  const record = await store.fileCloud.getSession(effId);
  if (
    !record ||
    token !== host.activeHydrationToken ||
    store.getEffectiveAssessmentId() !== effId ||
    store.canPreviewPage() ||
    store.stagedQuestions().length > 0 ||
    store.currentStep() !== 'UPLOAD_AND_SELECT'
  ) {
    return;
  }
  const cachedSession = store.fileCloud.toCachedFileSession(record);
  const staged = record.stagedQuestions || [];
  if (staged.length > 0) {
    store.stagedByAssessment.set(effId, staged);
    store.stagedQuestions.set(staged);
  }
  if (
    cachedSession.file ||
    cachedSession.dataUrl ||
    cachedSession.uploadedImages?.length ||
    cachedSession.remoteFileUrl ||
    cachedSession.remoteFileUrls?.length
  ) {
    host.restoreCachedSession(cachedSession);
    await store.rebuildOrHydrateSession(cachedSession);
  }
  if (staged.length > 0) store.currentStep.set('STAGING_REVIEW');
  else if (store.canPreviewPage()) store.currentStep.set('PREVIEW_AND_PAGE');
  if (
    store.uploadedFile() ||
    store.currentDataUrl() ||
    store.currentCanvas ||
    store.remoteFileUrl()
  ) {
    host.emitFileSession();
  }
  host.markForCheck();
}

export function syncExtractionModalOpenState(
  host: ExtractionLifecycleHost,
  open: boolean,
  currentId: string,
  session: ICachedFileSession | null,
  isMultiMod: boolean,
  defaultMod: 1 | 2
): void {
  const store = host.store;
  if (!open) {
    host.wasOpen = false;
    return;
  }
  const justOpened = !host.wasOpen;
  host.wasOpen = true;
  host.registerModal();

  const effId = store.getEffectiveAssessmentId();
  const syncPersisted = store.fileCloud.getSessionSync(effId);
  if (justOpened || host.lastAssessmentId !== currentId) {
    store.targetModuleIndex.set(isMultiMod ? (defaultMod === 2 ? 2 : 1) : 1);
  } else if (!isMultiMod) {
    store.targetModuleIndex.set(1);
  }

  if (host.lastAssessmentId !== currentId) {
    host.extractionApi?.syncAnswerKeyForAssessment(effId);
    host.lastAssessmentId = currentId;
    host.pendingPdfPageNavigation = null;
    host.activeHydrationToken++;
    store.bumpCloudDownloadToken();
    store.clearPendingPageSync();
    store.resetFileAndCloudState();
    host.currentCanvasPageNumber = null;
    host.clearPageCanvasCache();

    const memoryStaged = store.stagedByAssessment.get(effId);
    const effectiveSession =
      session || (syncPersisted ? store.fileCloud.toCachedFileSession(syncPersisted) : null);
    const restoredStaged: IStagedQuestion[] = memoryStaged?.length
      ? memoryStaged
      : syncPersisted?.stagedQuestions || effectiveSession?.stagedQuestions || [];
    store.stagedQuestions.set(restoredStaged);

    if (effectiveSession) {
      host.restoreCachedSession(effectiveSession);
      store.currentStep.set(
        restoredStaged.length > 0 && syncPersisted?.currentStep !== 'PREVIEW_AND_PAGE'
          ? 'STAGING_REVIEW'
          : 'PREVIEW_AND_PAGE'
      );
      void store.rebuildOrHydrateSession(effectiveSession);
    } else {
      store.currentStep.set(restoredStaged.length > 0 ? 'STAGING_REVIEW' : 'UPLOAD_AND_SELECT');
      void hydrateExtractionSessionFromDb(host, effId, host.activeHydrationToken);
    }
    return;
  }

  if (justOpened) {
    host.pendingPdfPageNavigation = null;
    const memoryStaged = store.stagedByAssessment.get(effId);
    if (!store.stagedQuestions().length && memoryStaged?.length) store.stagedQuestions.set(memoryStaged);
    const effectiveSession =
      session || (syncPersisted ? store.fileCloud.toCachedFileSession(syncPersisted) : null);
    if (!store.stagedQuestions().length && syncPersisted?.stagedQuestions?.length) {
      store.stagedQuestions.set(syncPersisted.stagedQuestions);
    }
    const needsRecovery = doesSessionNeedRecovery({
      effectiveSession,
      uploadedFile: store.uploadedFile(),
      uploadedImagesCount: store.uploadedImages().length,
      currentCanvas: store.currentCanvas,
      currentDataUrl: store.currentDataUrl()
    });
    if (effectiveSession && needsRecovery) {
      host.restoreCachedSession(effectiveSession);
      void store.rebuildOrHydrateSession(effectiveSession);
    } else if (session?.pageNumber) {
      store.currentPageNumber.set(session.pageNumber);
    } else {
      const storedPage = host.getStoredPageFromSessionStorage(effId, store.fileName());
      if (storedPage) store.currentPageNumber.set(storedPage);
    }
    if (store.stagedQuestions().length > 0 && syncPersisted?.currentStep !== 'PREVIEW_AND_PAGE') {
      store.currentStep.set('STAGING_REVIEW');
    } else if (store.canPreviewPage()) {
      store.currentStep.set('PREVIEW_AND_PAGE');
    } else {
      void hydrateExtractionSessionFromDb(host, effId, ++host.activeHydrationToken);
    }
    return;
  }

  if (
    session &&
    !store.canPreviewPage() &&
    store.stagedQuestions().length === 0 &&
    store.currentStep() === 'UPLOAD_AND_SELECT'
  ) {
    host.pendingPdfPageNavigation = null;
    host.restoreCachedSession(session);
    const staged = session.stagedQuestions || [];
    if (staged.length > 0) {
      store.stagedQuestions.set(staged);
      store.currentStep.set('STAGING_REVIEW');
    } else {
      store.currentStep.set('PREVIEW_AND_PAGE');
    }
    void store.rebuildOrHydrateSession(session);
  }
}

export function persistWizardExtractionState(store: AiExtractionWizardStore): void {
  const aid = store.getEffectiveAssessmentId();
  const stagedCopy = store.fileCloud.cloneStagedQuestions(store.stagedQuestions());
  if (aid) store.stagedByAssessment.set(aid, stagedCopy);
  store.fileCloud.saveExtractionState({
    assessmentId: aid,
    fileName: store.fileName(),
    fileType: store.fileType(),
    uploadedFile: store.uploadedFile(),
    uploadedImages: store.uploadedImages(),
    pageNumber: store.currentPageNumber(),
    totalPages: store.totalPages(),
    currentDataUrl: store.currentDataUrl(),
    rangeStartPage: store.rangeStartPage(),
    rangeEndPage: store.rangeEndPage(),
    pageScopeMode: store.pageScopeMode(),
    extractionMode: store.extractionMode(),
    stagedQuestions: stagedCopy,
    targetModuleIndex: store.targetModuleIndex(),
    currentStep: store.currentStep(),
    remoteFileUrl: store.remoteFileUrl(),
    remoteFileUrls: store.remoteFileUrls(),
    remoteFileNames: store.remoteFileNames(),
    remotePublicId: store.remotePublicId(),
    remotePublicIds: store.remotePublicIds(),
    remoteResourceType: store.remoteResourceType(),
    remoteUpdatedAt: store.remoteUpdatedAt()
  });
}
