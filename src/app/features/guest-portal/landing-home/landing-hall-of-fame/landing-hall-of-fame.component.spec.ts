import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_HALL_OF_FAME_COPY } from '../../../../testing/component-spec-fixtures.util';
import { LandingHallOfFameComponent } from './landing-hall-of-fame.component';

describe('LandingHallOfFameComponent', () => {
  let fixture: ComponentFixture<LandingHallOfFameComponent>;
  let component: LandingHallOfFameComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LandingHallOfFameComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LandingHallOfFameComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('sectionCopy', MOCK_HALL_OF_FAME_COPY);
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render with required inputs', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should show real XP without fake accuracy on auto #1 podium cards when accuracy is undefined', () => {
    fixture.componentRef.setInput('topThree', [
      {
        id: 'auto_top_EGYPTIAN_SEC_3',
        rank: 1,
        nameAr: 'عبدالرحمن محمود محمد السيد',
        systemAr: 'المنهج المصري • الصف الثالث الثانوي',
        achievementAr: 'الأول على الصف',
        badgeAr: 'الأول تلقائياً',
        xp: 1450,
        isAutoTop: true
      }
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const xpOnlyBox = el.querySelector('[data-testid="podium-xp-only-box"]');
    expect(xpOnlyBox).toBeTruthy();
    expect(xpOnlyBox?.textContent).toContain('1,450');
    expect(xpOnlyBox?.textContent).not.toContain('99.8%');
    expect(el.textContent).toContain('عبدالرحمن محمود محمد السيد');
  });
});
