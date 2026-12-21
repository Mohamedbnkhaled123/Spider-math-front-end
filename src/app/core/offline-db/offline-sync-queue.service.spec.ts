import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OfflineSyncQueueService } from './offline-sync-queue.service';
import { spiderMathDb } from './spider-math-db';

describe('OfflineSyncQueueService', () => {
  let service: OfflineSyncQueueService;

  beforeEach(async () => {
    // Avoid real 1s-15s jitter/backoff waits and leftover Dexie items from other specs.
    spyOn<any>(OfflineSyncQueueService.prototype, 'delay').and.returnValue(Promise.resolve());
    await spiderMathDb.syncQueue.clear();
    TestBed.configureTestingModule({
      providers: [
        OfflineSyncQueueService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(OfflineSyncQueueService);
  });

  afterEach(() => {
    service.ngOnDestroy();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should generate valid UUIDv4 strings', () => {
    const uuid = service.generateUUIDv4();
    expect(uuid).toBeDefined();
    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(uuidRegex.test(uuid)).toBeTrue();
  });

  it('should queue attempt and return an idempotency key', async () => {
    const key = await service.queueAttempt(
      'assessment_123',
      [{ question_id: 'q1', selected_option_index: 0 }],
      [],
      new Date().toISOString(),
      120,
      undefined,
      undefined,
      undefined,
      true
    );
    expect(key).toBeDefined();
    expect(typeof key).toBe('string');
  });

  it('should retry after 429 backoff and succeed without getting stuck on SYNCING', async () => {
    const httpTesting = TestBed.inject(HttpTestingController);

    const key = 'test-retry-' + Date.now();
    await spiderMathDb.syncQueue.put({
      idempotencyKey: key,
      assessmentId: 'asm_retry',
      mcqAnswers: [{ question_id: 'q1', selected_option_index: 0 }],
      uploadedSolutionImgs: [],
      clientStartedAt: new Date().toISOString(),
      clientSubmittedAt: new Date().toISOString(),
      elapsedTimeSec: 45,
      isAutoSubmit: true,
      isOfflineCached: true,
      offlineDisconnectCount: 1,
      status: 'QUEUED_OFFLINE',
      retryCount: 0,
      createdAt: Date.now()
    });

    const waitForReq = async (url: string) => {
      for (let i = 0; i < 40; i++) {
        const matches = httpTesting.match(url);
        if (matches.length > 0) return matches[0];
        await new Promise((r) => setTimeout(r, 15));
      }
      throw new Error(`Timed out waiting for request: ${url}`);
    };

    const procPromise = service.processQueue();
    const firstReq = await waitForReq('/api/v1/assessments/asm_retry/sync-submission');
    expect(firstReq.request.body.is_auto_submit).toBeTrue();
    firstReq.flush({ error: 'busy' }, { status: 429, statusText: 'Too Many Requests' });

    const retryReq = await waitForReq('/api/v1/assessments/asm_retry/sync-submission');
    retryReq.flush({ success: true, data: { message: 'Synced!' } });

    await procPromise;
    expect(service.syncShieldState()).toBe('SYNCED_ONLINE');
    expect(service.isSyncing()).toBeFalse();
    await spiderMathDb.syncQueue.delete(key);
  });

  it('should report pending status via hasPendingForAssessment', async () => {
    const key = 'test-pending-' + Date.now();
    await spiderMathDb.syncQueue.put({
      idempotencyKey: key,
      assessmentId: 'asm_pending_check',
      mcqAnswers: [],
      uploadedSolutionImgs: [],
      clientStartedAt: new Date().toISOString(),
      clientSubmittedAt: new Date().toISOString(),
      elapsedTimeSec: 10,
      isOfflineCached: true,
      offlineDisconnectCount: 1,
      status: 'QUEUED_OFFLINE',
      retryCount: 0,
      createdAt: Date.now()
    });

    expect(await service.hasPendingForAssessment('asm_pending_check')).toBeTrue();
    expect(await service.hasPendingForAssessment('asm_none')).toBeFalse();
    await spiderMathDb.syncQueue.delete(key);
  });
});
