import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GraphCalculatorModalComponent } from './graph-calculator-modal.component';
import { CalculatorModalFactory } from './calculator-modal.factory';

describe('GraphCalculatorModalComponent & CalculatorModalFactory', () => {
  let component: GraphCalculatorModalComponent;
  let fixture: ComponentFixture<GraphCalculatorModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GraphCalculatorModalComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(GraphCalculatorModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('CalculatorModalFactory should resolve DESMOS configuration correctly', () => {
    const config = CalculatorModalFactory.resolveCalculator('DESMOS');
    expect(config.type).toBe('DESMOS');
    expect(config.isSupported).toBeTrue();
    expect(config.embedUrl).toContain('desmos.com/calculator');
  });

  it('CalculatorModalFactory should STRICTLY reject GEOGEBRA with an architectural error', () => {
    expect(() => {
      CalculatorModalFactory.resolveCalculator('GEOGEBRA');
    }).toThrowError(/GeoGebra is strictly excluded from Spider Math/);
  });

  it('should toggle collapse and maximize states', () => {
    expect(component.isCollapsed()).toBeFalse();
    component.toggleCollapse();
    expect(component.isCollapsed()).toBeTrue();

    expect(component.isMaximized()).toBeFalse();
    component.toggleMaximize();
    expect(component.isMaximized()).toBeTrue();
  });

  it('should close modal when closeModal is called', () => {
    let closedEmitted = false;
    component.closed.subscribe(() => (closedEmitted = true));

    component.isOpen.set(true);
    component.closeModal();

    expect(component.isOpen()).toBeFalse();
    expect(closedEmitted).toBeTrue();
  });

  describe('Navbar Clearance, Layering & Boundaries Contract', () => {
    it('should assign z-layer-calculator to modal wrapper when open', () => {
      component.isOpen.set(true);
      fixture.detectChanges();

      const wrapper: HTMLElement | null = fixture.nativeElement.querySelector('.graph-modal-wrapper');
      expect(wrapper).toBeTruthy();
      expect(wrapper?.classList.contains('z-layer-calculator')).toBeTrue();
      expect(wrapper?.classList.contains('inset-0')).toBeFalse();
    });

    it('should clamp vertical dragging to remain safely below the sticky navbar', () => {
      component.isOpen.set(true);
      fixture.detectChanges();

      // Simulate starting drag
      component.startDrag(new MouseEvent('mousedown', { clientX: 100, clientY: 100 }));
      expect(component.isDragging()).toBeTrue();

      // Attempt to drag upward past the navbar to clientY = 0
      component.onDragMove(new MouseEvent('mousemove', { clientX: 100, clientY: 0 }));

      // Position Y should be clamped to at least navbar height (>= 68px on mobile, >= 84px on desktop)
      expect(component.position().y).toBeGreaterThanOrEqual(68);

      component.onDragEnd();
      expect(component.isDragging()).toBeFalse();
    });

    it('should contain zero Unicode emojis in rendered template', () => {
      component.isOpen.set(true);
      fixture.detectChanges();
      const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
      expect(emojiRegex.test(fixture.nativeElement.innerHTML)).toBeFalse();
    });

    it('should mount Desmos inside isolated sandbox="allow-scripts" iframe and forward expressions over MessageChannel with nonce', async () => {
      fixture.componentRef.setInput('initialExpression', 'y=x^2');
      component.isOpen.set(true);
      fixture.detectChanges();

      const iframe = fixture.nativeElement.querySelector('iframe.desmos-host') as HTMLIFrameElement | null;
      expect(iframe).toBeTruthy();
      expect(iframe?.getAttribute('src')).toBe('/assets/desmos-sandbox.html');
      expect(iframe?.getAttribute('sandbox')).toBe('allow-scripts');

      let capturedInitPayload: any = null;
      let transferredPort: MessagePort | null = null;
      const postMessageSpy = jasmine.createSpy('postMessage').and.callFake(
        (payload: any, _targetOrigin: string, transfer?: Transferable[]) => {
          capturedInitPayload = payload;
          transferredPort = (transfer?.[0] as MessagePort) ?? null;
        }
      );
      Object.defineProperty(iframe, 'contentWindow', {
        value: { postMessage: postMessageSpy },
        configurable: true
      });

      component.onDesmosFrameLoad();

      expect(postMessageSpy).toHaveBeenCalledTimes(1);
      expect(capturedInitPayload?.type).toBe('desmos:init');
      expect(typeof capturedInitPayload?.nonce).toBe('string');
      expect(capturedInitPayload.nonce.length).toBeGreaterThanOrEqual(16);
      expect(transferredPort).toBeTruthy();

      // Spoofed window message without MessageChannel must be ignored
      window.dispatchEvent(new MessageEvent('message', {
        origin: window.location.origin,
        data: { type: 'desmos:ready' }
      }));
      expect(component.isEngineLoading()).toBeTrue();

      const receivedOnIframePort = new Promise<any>((resolve) => {
        transferredPort!.onmessage = (evt: MessageEvent) => resolve(evt.data);
      });

      // Wrong nonce on port must be ignored
      transferredPort!.postMessage({ type: 'desmos:ready', nonce: 'wrong_nonce_value' });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(component.isEngineLoading()).toBeTrue();

      // Valid nonce on transferred port marks engine ready and forwards initialExpression
      transferredPort!.postMessage({ type: 'desmos:ready', nonce: capturedInitPayload.nonce });
      const forwardedMsg = await receivedOnIframePort;

      expect(component.isEngineLoading()).toBeFalse();
      expect(forwardedMsg).toEqual({
        type: 'desmos:setExpression',
        id: 'initial_expr',
        latex: 'y=x^2',
        nonce: capturedInitPayload.nonce
      });

      transferredPort!.close();
    });

    it('should reset loading state and re-establish handshake cleanly across close and reopen cycles', () => {
      component.isOpen.set(true);
      fixture.detectChanges();
      expect(component.isEngineLoading()).toBeTrue();

      // Close modal: iframe unmounts, effect clears pending fallback timer & resets loading
      component.closeModal();
      fixture.detectChanges();
      expect(component.isEngineLoading()).toBeFalse();
      expect(fixture.nativeElement.querySelector('iframe.desmos-host')).toBeNull();

      // Reopen modal: fresh iframe mounts and initiates a fresh MessageChannel handshake
      component.isOpen.set(true);
      fixture.detectChanges();
      expect(component.isEngineLoading()).toBeTrue();

      const reopenedIframe = fixture.nativeElement.querySelector('iframe.desmos-host') as HTMLIFrameElement;
      const postMessageSpy = jasmine.createSpy('postMessage');
      Object.defineProperty(reopenedIframe, 'contentWindow', {
        value: { postMessage: postMessageSpy },
        configurable: true
      });

      component.onDesmosFrameLoad();
      expect(postMessageSpy).toHaveBeenCalledTimes(1);
    });

    it('should activate docked split-screen on document root when opened and clean up on float/close', () => {
      const root = document.documentElement;
      expect(component.isDocked()).toBeTrue();
      expect(root.classList.contains('sm-desmos-split-active')).toBeFalse();

      component.isOpen.set(true);
      fixture.detectChanges();

      expect(component.isSplitActive()).toBeTrue();
      expect(root.classList.contains('sm-desmos-split-active')).toBeTrue();
      expect(root.style.getPropertyValue('--sm-desmos-split-width')).toBe('48vw');
      expect(fixture.nativeElement.querySelector('[data-testid="desmos-split-resize-handle"]')).toBeTruthy();

      // Toggle to floating mode removes split-screen class
      component.toggleDockMode();
      fixture.detectChanges();
      expect(component.isDocked()).toBeFalse();
      expect(root.classList.contains('sm-desmos-split-active')).toBeFalse();

      // Toggle back to docked mode and close cleans up
      component.toggleDockMode();
      fixture.detectChanges();
      expect(root.classList.contains('sm-desmos-split-active')).toBeTrue();

      component.closeModal();
      fixture.detectChanges();
      expect(root.classList.contains('sm-desmos-split-active')).toBeFalse();
    });

    it('should keep presets toolbar tucked by default in docked mode and toggle on demand', () => {
      component.isOpen.set(true);
      fixture.detectChanges();

      expect(component.showPresets()).toBeFalse();
      expect(fixture.nativeElement.querySelector('.presets-toolbar')).toBeNull();

      component.togglePresets();
      fixture.detectChanges();
      expect(component.showPresets()).toBeTrue();
      expect(fixture.nativeElement.querySelector('.presets-toolbar')).toBeTruthy();
    });
  });
});
