import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { AiExtractionAnswerKeyPanelComponent } from './ai-extraction-answer-key-panel.component';
import { AiExtractionApiService } from '../services/ai-extraction-api.service';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';

describe('AiExtractionAnswerKeyPanelComponent', () => {
  let component: AiExtractionAnswerKeyPanelComponent;
  let fixture: ComponentFixture<AiExtractionAnswerKeyPanelComponent>;
  let api: AiExtractionApiService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AiExtractionAnswerKeyPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        AiExtractionWizardStore
      ]
    }).compileComponents();

    api = TestBed.inject(AiExtractionApiService);
    api.clearAnswerKey();
    fixture = TestBed.createComponent(AiExtractionAnswerKeyPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    api.clearAnswerKey();
    fixture.destroy();
  });

  it('should render dropzone, options, and compact layouts cleanly without duplicating upload buttons', () => {
    expect(fixture.nativeElement.querySelector('[data-testid="radio-extract-only"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="answer-key-dropzone"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="preview-answer-key-bar"]')).toBeNull();

    fixture.componentRef.setInput('variant', 'dropzone');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="answer-key-dropzone"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="answer-key-file-input"]')).toBeTruthy();

    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="preview-answer-key-bar"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="preview-upload-answer-key-btn"]')).toBeTruthy();
  });

  it('should show PDF page selector when attached PDF has more than 1 page and switch between ALL and specific page', async () => {
    api.answerKeyFileName.set('answers_5p.pdf');
    api.answerKeyMimeType.set('application/pdf');
    api.answerKeyImageBase64.set('data:application/pdf;base64,JVBERi0xLjQK');
    api.answerKeyTotalPages.set(5);
    spyOn(api, 'selectAnswerKeyPage').and.resolveTo();

    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();

    const selectEl = fixture.nativeElement.querySelector(
      '[data-testid="answer-key-page-select"]'
    ) as HTMLSelectElement;
    expect(selectEl).toBeTruthy();
    expect(selectEl.options.length).toBe(6);

    await component.onAnswerKeyPageSelectChanged('3');
    expect(api.selectAnswerKeyPage).toHaveBeenCalledWith(3, jasmine.any(Boolean));

    await component.onAnswerKeyPageSelectChanged('ALL');
    expect(api.selectAnswerKeyPage).toHaveBeenCalledWith('ALL', jasmine.any(Boolean));
  });
});
