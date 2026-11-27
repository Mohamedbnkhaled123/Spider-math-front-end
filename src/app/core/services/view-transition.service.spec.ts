import { ApplicationRef, DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ViewTransitionService } from './view-transition.service';

describe('ViewTransitionService', () => {
  let service: ViewTransitionService;
  let doc: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ViewTransitionService);
    doc = TestBed.inject(DOCUMENT);
  });

  it('should execute updateFn synchronously under Karma by default to keep unit tests deterministic', () => {
    let updated = false;
    service.run(() => {
      updated = true;
    });
    expect(updated).toBeTrue();
  });

  it('should invoke document.startViewTransition and flush ApplicationRef.tick when supported', () => {
    const appRef = TestBed.inject(ApplicationRef);
    const tickSpy = spyOn(appRef, 'tick');
    const origStart = (doc as any).startViewTransition;
    let updated = false;

    const startSpy = jasmine.createSpy('startViewTransition').and.callFake((cb: () => void) => {
      cb();
      return { finished: Promise.resolve() };
    });
    (doc as any).startViewTransition = startSpy;

    try {
      service.run(
        () => {
          updated = true;
        },
        { forceInTests: true }
      );
      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(updated).toBeTrue();
      expect(tickSpy).toHaveBeenCalledTimes(1);
    } finally {
      (doc as any).startViewTransition = origStart;
    }
  });

  it('should fall back cleanly to updateFn and CSS crossfade class when startViewTransition is unavailable', () => {
    const origStart = (doc as any).startViewTransition;
    let updated = false;
    (doc as any).startViewTransition = undefined;

    try {
      service.run(
        () => {
          updated = true;
        },
        { forceInTests: true }
      );
      expect(updated).toBeTrue();
      expect(doc.body.classList.contains('spider-view-fade-fallback')).toBeTrue();
    } finally {
      doc.body.classList.remove('spider-view-fade-fallback');
      (doc as any).startViewTransition = origStart;
    }
  });
});
