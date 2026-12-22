import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AdminDesktopHeaderComponent } from './admin-desktop-header.component';

describe('AdminDesktopHeaderComponent', () => {
  let fixture: ComponentFixture<AdminDesktopHeaderComponent>;
  let component: AdminDesktopHeaderComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminDesktopHeaderComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminDesktopHeaderComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('activeTab', 'analytics');
    fixture.componentRef.setInput('notifications', []);
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render with required inputs', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });
});
