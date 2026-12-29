import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DailyMotivationalBannerComponent } from './daily-motivational-banner.component';

describe('DailyMotivationalBannerComponent', () => {
  let fixture: ComponentFixture<DailyMotivationalBannerComponent>;
  let component: DailyMotivationalBannerComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DailyMotivationalBannerComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DailyMotivationalBannerComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render without throwing', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('renders the Message of the Day badge, custom message text, and Spider Math signature', () => {
    fixture.componentRef.setInput('message', {
      ar: 'النجاح عادة تبدأ بتركيز عشر دقائق',
      en: 'Success is a habit that starts with ten minutes of focus'
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const badge = el.querySelector('[data-testid="daily-motivational-banner-badge"]');
    const text = el.querySelector('[data-testid="daily-motivational-banner-text"]');
    const signature = el.querySelector('[data-testid="daily-motivational-banner-signature"]');

    expect(badge?.textContent).toContain('رسالة اليوم');
    expect(text?.textContent?.trim()).toBe('النجاح عادة تبدأ بتركيز عشر دقائق');
    expect(signature?.textContent).toContain('Spider Math');

    const card = el.querySelector('.sm-motd-card');
    const medallion = el.querySelector('.sm-motd-medallion');
    const sheen = el.querySelector('.sm-motd-medallion-sheen');
    const glints = el.querySelectorAll('.sm-motd-glint');

    expect(card).toBeTruthy();
    expect(medallion).toBeTruthy();
    expect(sheen).toBeTruthy();
    expect(glints.length).toBe(4);
    expect(el.querySelector('.daily-motd-stage')).toBeNull();
  });
});
