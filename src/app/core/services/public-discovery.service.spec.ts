import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PublicDiscoveryService } from './public-discovery.service';

describe('PublicDiscoveryService', () => {
  let service: PublicDiscoveryService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PublicDiscoveryService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(PublicDiscoveryService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('propagates HTTP error on submitAnonymousPlacement instead of fabricating 85% pass', () => {
    let emittedNext = false;
    let caughtStatus: number | undefined;

    service
      .submitAnonymousPlacement({
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        academicTerm: 'TERM_1',
        answers: [{ questionId: 'q1', selectedOption: 0 }]
      })
      .subscribe({
        next: () => (emittedNext = true),
        error: (err) => (caughtStatus = err.status)
      });

    const req = httpMock.expectOne('/api/v1/public/placement-test/submit-anonymous');
    req.flush({ success: false }, { status: 500, statusText: 'Server Error' });

    expect(emittedNext).toBeFalse();
    expect(caughtStatus).toBe(500);
  });
});
