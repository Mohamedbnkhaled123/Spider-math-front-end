import { TestBed } from '@angular/core/testing';
import { AppIconComponent, AppIconName, loadExtendedIcons } from './app-icon.component';
import { APP_ICON_CORE_REGISTRY, APP_ICON_REGISTRY } from './app-icon.registry';

describe('AppIconComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppIconComponent]
    }).compileComponents();
  });

  it('should create the icon component', () => {
    const fixture = TestBed.createComponent(AppIconComponent);
    fixture.componentRef.setInput('name', 'globe');
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should keep eager core icon registry strictly to the 10 core header/landing icons', () => {
    expect(Object.keys(APP_ICON_CORE_REGISTRY).length).toBe(10);
  });

  it('should render the target placement icon with concentric circles and an arrow hitting the center', () => {
    const fixture = TestBed.createComponent(AppIconComponent);
    fixture.componentRef.setInput('name', 'target');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('circle').length).toBeGreaterThanOrEqual(3);
    expect(el.querySelector('path')).toBeTruthy();
    expect(el.querySelectorAll('polyline').length).toBeGreaterThanOrEqual(2);
  });

  it('should render SVG primitives for every registered icon and preserve whatsapp/telegram fill and stroke', async () => {
    const fixture = TestBed.createComponent(AppIconComponent);
    const iconNames = Object.keys(APP_ICON_REGISTRY) as AppIconName[];
    expect(iconNames.length).toBe(79);

    await loadExtendedIcons();

    for (const iconName of iconNames) {
      fixture.componentRef.setInput('name', iconName);
      fixture.detectChanges();
      const svg: SVGSVGElement | null = fixture.nativeElement.querySelector('svg');
      expect(svg).toBeTruthy();
      expect(svg!.querySelectorAll('path, circle, rect, line, polyline, polygon').length).toBeGreaterThan(0);

      if (iconName === 'whatsapp' || iconName === 'telegram') {
        const path = svg!.querySelector('path');
        expect(path?.getAttribute('fill')).toBe('currentColor');
        expect(path?.getAttribute('stroke')).toBe('none');
      }
    }
  });
});
