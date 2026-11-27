export interface ISilkPoint {
  x: number;
  y: number;
}

interface ISilkGeometryCache {
  W: number;
  H: number;
  dpr: number;
  spiderOrigins: ISilkPoint[];
  cardAnchors: ISilkPoint[];
}

export interface ISilkCanvasRefs {
  getDesktopContainer: () => HTMLDivElement | undefined;
  getDesktopSpider: () => HTMLImageElement | undefined;
  getDesktopCanvas: () => HTMLCanvasElement | undefined;
  getMobileContainer: () => HTMLDivElement | undefined;
  getMobileSpider: () => HTMLImageElement | undefined;
  getMobileCanvas: () => HTMLCanvasElement | undefined;
  isDarkTheme: () => boolean;
  isTrackModalOpen: () => boolean;
  onFirstVisible: () => void;
}

/**
 * Browser-only Canvas 2D spider-silk physics renderer and viewport observer lifecycle engine.
 * Safe under SSR when attach() is only invoked inside an isPlatformBrowser() guard.
 */
export class CurriculumSilkCanvasEngine {
  private silkAnimFrameId = 0;
  private isSilkLoopRunning = false;
  private isSectionVisible = false;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private desktopSilkCache: ISilkGeometryCache | null = null;
  private mobileSilkCache: ISilkGeometryCache | null = null;
  private refs: ISilkCanvasRefs | null = null;

  attach(refs: ISilkCanvasRefs): void {
    this.refs = refs;
    const desktopEl = refs.getDesktopContainer();
    const mobileEl = refs.getMobileContainer();

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          this.isSectionVisible = visible;
          if (visible) {
            refs.onFirstVisible();
            this.scheduleRender();
          } else {
            this.stop();
          }
        },
        { rootMargin: '200px 0px' }
      );
      if (desktopEl) this.intersectionObserver.observe(desktopEl);
      if (mobileEl) this.intersectionObserver.observe(mobileEl);
    } else {
      this.isSectionVisible = true;
      refs.onFirstVisible();
      this.scheduleRender();
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.invalidateCache();
        if (this.isSectionVisible) {
          this.scheduleRender();
        }
      });
      if (desktopEl) this.resizeObserver.observe(desktopEl);
      if (mobileEl) this.resizeObserver.observe(mobileEl);
    }

    const onImgLoad = () => {
      this.invalidateCache();
      if (this.isSectionVisible) this.scheduleRender();
    };
    const spiderDesktop = refs.getDesktopSpider();
    const spiderMobile = refs.getMobileSpider();
    if (spiderDesktop && !spiderDesktop.complete) {
      spiderDesktop.addEventListener('load', onImgLoad, { once: true });
    }
    if (spiderMobile && !spiderMobile.complete) {
      spiderMobile.addEventListener('load', onImgLoad, { once: true });
    }
  }

  invalidateCache(): void {
    this.desktopSilkCache = null;
    this.mobileSilkCache = null;
  }

  scheduleRender(): void {
    if (!this.refs || this.refs.isTrackModalOpen()) return;
    this.invalidateCache();
    this.startLoop();
  }

  stop(): void {
    this.isSilkLoopRunning = false;
    if (this.silkAnimFrameId) {
      cancelAnimationFrame(this.silkAnimFrameId);
      this.silkAnimFrameId = 0;
    }
  }

  destroy(): void {
    this.stop();
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver = null;
    this.refs = null;
  }

  private startLoop(): void {
    if (!this.refs || this.isSilkLoopRunning || !this.isSectionVisible || this.refs.isTrackModalOpen()) {
      return;
    }

    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      this.renderCurrentFrame(0);
      return;
    }

    this.isSilkLoopRunning = true;
    const step = (timeMs: number) => {
      if (!this.refs || !this.isSilkLoopRunning || !this.isSectionVisible || this.refs.isTrackModalOpen()) {
        this.isSilkLoopRunning = false;
        this.silkAnimFrameId = 0;
        return;
      }
      this.renderCurrentFrame(timeMs * 0.001);
      this.silkAnimFrameId = requestAnimationFrame(step);
    };
    this.silkAnimFrameId = requestAnimationFrame(step);
  }

  private updateDesktopGeometry(): void {
    if (!this.refs) return;
    const canvasEl = this.refs.getDesktopCanvas();
    const containerEl = this.refs.getDesktopContainer();
    const spiderEl = this.refs.getDesktopSpider();
    if (!canvasEl || !containerEl || !spiderEl) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const containerRect = containerEl.getBoundingClientRect();
    const W = containerRect.width;
    const H = containerRect.height;
    if (W === 0 || H === 0) return;

    const spiderRect = spiderEl.getBoundingClientRect();
    const cardEls = containerEl.querySelectorAll<HTMLElement>('.curriculum-card');
    const cardRects: DOMRect[] = [];
    for (let i = 0; i < 4; i++) {
      if (cardEls[i]) cardRects.push(cardEls[i].getBoundingClientRect());
    }

    const spiderX = spiderRect.left - containerRect.left;
    const spiderY = spiderRect.top - containerRect.top;
    const spiderW = spiderRect.width;
    const spiderH = spiderRect.height;

    const spiderOrigins: ISilkPoint[] = [
      { x: spiderX + spiderW * 0.16, y: spiderY + spiderH * 0.94 },
      { x: spiderX + spiderW * 0.38, y: spiderY + spiderH * 0.96 },
      { x: spiderX + spiderW * 0.62, y: spiderY + spiderH * 0.96 },
      { x: spiderX + spiderW * 0.84, y: spiderY + spiderH * 0.94 }
    ];

    const cardAnchors: ISilkPoint[] = [];
    for (let i = 0; i < 4; i++) {
      if (cardRects[i]) {
        const r = cardRects[i];
        cardAnchors.push({ x: r.left - containerRect.left + r.width * 0.5, y: r.top - containerRect.top + 1 });
      } else {
        cardAnchors.push({ x: W * (0.125 + i * 0.25), y: H * 0.85 });
      }
    }

    const targetW = Math.round(W * dpr);
    const targetH = Math.round(H * dpr);
    if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
      canvasEl.width = targetW;
      canvasEl.height = targetH;
    }

    this.desktopSilkCache = { W, H, dpr, spiderOrigins, cardAnchors };
  }

  private updateMobileGeometry(): void {
    if (!this.refs) return;
    const canvasEl = this.refs.getMobileCanvas();
    const containerEl = this.refs.getMobileContainer();
    const spiderEl = this.refs.getMobileSpider();
    if (!canvasEl || !containerEl || !spiderEl) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const curContainerRect = containerEl.getBoundingClientRect();
    const W = curContainerRect.width;
    const H = curContainerRect.height;
    if (W === 0 || H === 0) return;

    const cardEls = containerEl.querySelectorAll<HTMLElement>('.curriculum-card');
    const cardRects: DOMRect[] = [];
    for (let i = 0; i < cardEls.length; i++) {
      cardRects.push(cardEls[i].getBoundingClientRect());
    }
    const curSpiderRect = spiderEl.getBoundingClientRect();

    const spiderOrigins: ISilkPoint[] = [
      { x: W * 0.38, y: H * 0.45 },
      { x: W * 0.62, y: H * 0.45 },
      { x: W * 0.36, y: H * 0.55 },
      { x: W * 0.64, y: H * 0.55 }
    ];

    const cardAnchors: ISilkPoint[] = [
      { x: W * 0.25, y: H * 0.28 },
      { x: W * 0.75, y: H * 0.28 },
      { x: W * 0.25, y: H * 0.72 },
      { x: W * 0.75, y: H * 0.72 }
    ];

    if (cardRects.length >= 4) {
      const [r0, r1, r2, r3] = cardRects;
      if (r0.height > 10 && r2.height > 10) {
        cardAnchors[0] = { x: r0.left - curContainerRect.left + r0.width * 0.5, y: r0.bottom - curContainerRect.top };
        cardAnchors[1] = { x: r1.left - curContainerRect.left + r1.width * 0.5, y: r1.bottom - curContainerRect.top };
        cardAnchors[2] = { x: r2.left - curContainerRect.left + r2.width * 0.5, y: r2.top - curContainerRect.top };
        cardAnchors[3] = { x: r3.left - curContainerRect.left + r3.width * 0.5, y: r3.top - curContainerRect.top };
      }
    }

    if (curSpiderRect.width > 20) {
      const sx = curSpiderRect.left - curContainerRect.left;
      const sy = curSpiderRect.top - curContainerRect.top;
      const sw = curSpiderRect.width;
      const sh = curSpiderRect.height;
      spiderOrigins[0] = { x: sx + sw * 0.28, y: sy + sh * 0.35 };
      spiderOrigins[1] = { x: sx + sw * 0.76, y: sy + sh * 0.22 };
      spiderOrigins[2] = { x: sx + sw * 0.18, y: sy + sh * 0.94 };
      spiderOrigins[3] = { x: sx + sw * 0.82, y: sy + sh * 0.94 };
    }

    const targetW = Math.round(W * dpr);
    const targetH = Math.round(H * dpr);
    if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
      canvasEl.width = targetW;
      canvasEl.height = targetH;
    }

    this.mobileSilkCache = { W, H, dpr, spiderOrigins, cardAnchors };
  }

  private renderCurrentFrame(timeSec: number): void {
    if (typeof window === 'undefined' || !this.refs || this.refs.isTrackModalOpen()) return;
    const isDesktop = window.innerWidth >= 1024;
    const isDark = this.refs.isDarkTheme();
    const canvasEl = isDesktop ? this.refs.getDesktopCanvas() : this.refs.getMobileCanvas();
    if (!canvasEl) return;

    if (isDesktop) {
      if (!this.desktopSilkCache) this.updateDesktopGeometry();
    } else {
      if (!this.mobileSilkCache) this.updateMobileGeometry();
    }

    const geom = isDesktop ? this.desktopSilkCache : this.mobileSilkCache;
    if (!geom) return;

    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(geom.dpr, 0, 0, geom.dpr, 0, 0);
    ctx.clearRect(0, 0, geom.W, geom.H);
    renderCardConnectedWeb(ctx, geom.spiderOrigins, geom.cardAnchors, timeSec, !isDesktop, isDark, geom.W, geom.H);
    for (const anchor of geom.cardAnchors) {
      drawSubtleCardAnchorFlare(ctx, anchor.x, anchor.y, isDark);
    }
  }
}

function renderCardConnectedWeb(
  ctx: CanvasRenderingContext2D,
  origins: ISilkPoint[],
  anchors: ISilkPoint[],
  time: number,
  isMobile: boolean,
  isDark: boolean = true,
  measuredW?: number,
  measuredH?: number
): void {
  ctx.save();

  const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? Math.min(window.devicePixelRatio, 2) : 1;
  const canvasW = measuredW ?? ctx.canvas.width / dpr;
  const canvasH = measuredH ?? ctx.canvas.height / dpr;

  ctx.shadowColor = isDark ? 'rgba(212, 175, 106, 0.20)' : 'rgba(165, 110, 25, 0.28)';
  ctx.shadowBlur = isDark ? 2 : 3;

  const makeBranchRays = (origin: ISilkPoint, anchor: ISilkPoint, isOuter: boolean) => {
    const dy = anchor.y - origin.y;
    const spreadX = isMobile ? 10 : isOuter ? 22 : 18;
    const sag = isMobile ? (dy < 0 ? -0.01 : 0.015) : isOuter ? 0.038 : 0.055;
    const sideOffset = isMobile ? 1.5 : 2.5;
    const sideSag = isMobile ? sag : sag * 1.08;
    return [
      { s: { x: origin.x - sideOffset, y: origin.y }, c: { x: anchor.x - spreadX, y: anchor.y }, sag: sideSag },
      { s: origin, c: anchor, sag },
      { s: { x: origin.x + sideOffset, y: origin.y }, c: { x: anchor.x + spreadX, y: anchor.y }, sag: sideSag }
    ];
  };

  const branches = [
    makeBranchRays(origins[0], anchors[0], true),
    makeBranchRays(origins[1], anchors[1], false),
    makeBranchRays(origins[2], anchors[2], false),
    makeBranchRays(origins[3], anchors[3], true)
  ];

  const getRayPoint = (s: ISilkPoint, c: ISilkPoint, sag: number, t: number, branchIdx: number, rayIdx: number) => {
    const envelope = Math.sin(t * Math.PI);
    const dist = Math.hypot(c.x - s.x, c.y - s.y);
    const rayPhase = isMobile ? 0 : rayIdx * 0.15;
    const primaryWave = Math.sin(time * 1.15 + t * 2.8 + branchIdx * 0.9 + rayPhase);
    const secondaryWave = 0.35 * Math.sin(time * 1.8 + t * 4.5 + branchIdx * 1.2);
    const swayX = (primaryWave + secondaryWave) * (isMobile ? 1.2 : 2.8) * envelope;
    const swayY = Math.sin(time * 0.9 + t * 2.4 + branchIdx * 0.8 + rayPhase) * (isMobile ? 0.6 : 1.6) * envelope;
    return {
      x: s.x + (c.x - s.x) * t + swayX,
      y: s.y + (c.y - s.y) * t + dist * sag * envelope + swayY
    };
  };

  // 1. Inward-Scalloped Cross-Threads
  ctx.strokeStyle = isDark ? 'rgba(212, 175, 106, 0.35)' : 'rgba(160, 105, 20, 0.80)';
  ctx.lineWidth = isDark ? 0.55 : 1.05;
  const ringT = isMobile ? [0.35, 0.65] : [0.22, 0.42, 0.62, 0.8];

  for (let b = 0; b < branches.length; b++) {
    const rays = branches[b];
    for (const t of ringT) {
      const envelope = Math.sin(t * Math.PI);
      for (let r = 0; r < rays.length - 1; r++) {
        const p1 = getRayPoint(rays[r].s, rays[r].c, rays[r].sag, t, b, r);
        const p2 = getRayPoint(rays[r + 1].s, rays[r + 1].c, rays[r + 1].sag, t, b, r + 1);
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        const cdx = p2.x - p1.x;
        const cdy = p2.y - p1.y;
        const chordLen = Math.hypot(cdx, cdy) || 1;
        let nx = -cdy / chordLen;
        let ny = cdx / chordLen;
        const branchDy = anchors[b] ? anchors[b].y - origins[b].y : 1;
        if ((isMobile && branchDy < 0 && ny < 0) || (!(isMobile && branchDy < 0) && ny > 0)) {
          nx = -nx;
          ny = -ny;
        }
        const dip = Math.min(chordLen * 0.26, 7);
        const arcBreathing = Math.sin(time * 1.1 + t * 3.2 + b) * 1.2 * envelope;

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(midX + nx * (dip + arcBreathing), midY + ny * (dip + arcBreathing), p2.x, p2.y);
        ctx.stroke();

        ctx.fillStyle = isDark ? 'rgba(255, 250, 235, 0.45)' : 'rgba(140, 85, 12, 0.95)';
        const nodeRadius = isDark ? 0.85 : 1.35;
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, nodeRadius, 0, Math.PI * 2);
        ctx.fill();
        if (r === rays.length - 2) {
          ctx.beginPath();
          ctx.arc(p2.x, p2.y, nodeRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // 2. Fanning Web Spokes
  ctx.strokeStyle = isDark ? 'rgba(212, 175, 106, 0.28)' : 'rgba(170, 115, 25, 0.72)';
  ctx.lineWidth = isDark ? 0.5 : 0.95;
  for (let b = 0; b < branches.length; b++) {
    const rays = branches[b];
    for (let r = 0; r < rays.length; r++) {
      if (r === 1) continue;
      const segs = isMobile ? 14 : 22;
      ctx.beginPath();
      for (let k = 0; k <= segs; k++) {
        const pt = getRayPoint(rays[r].s, rays[r].c, rays[r].sag, k / segs, b, r);
        if (k === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
  }

  // 3. Main Guide Strands
  for (let i = 0; i < 4; i++) {
    const s = origins[i];
    const c = anchors[i];
    if (!s || !c) continue;
    const sagBase = i === 0 || i === 3 ? 0.038 : 0.055;
    const segs = isMobile ? 18 : 28;

    ctx.beginPath();
    for (let k = 0; k <= segs; k++) {
      const pt = getRayPoint(s, c, sagBase, k / segs, i, 1);
      if (k === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = isDark ? 'rgba(240, 222, 175, 0.62)' : 'rgba(145, 88, 12, 0.98)';
    ctx.lineWidth = isDark ? 0.75 : 1.55;
    ctx.stroke();

    ctx.beginPath();
    for (let k = 0; k <= segs; k++) {
      const pt = getRayPoint(s, c, sagBase * 1.22, k / segs, i, 1);
      if (k === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = isDark ? 'rgba(212, 175, 106, 0.35)' : 'rgba(175, 120, 28, 0.80)';
    ctx.lineWidth = isDark ? 0.4 : 0.95;
    ctx.stroke();
  }

  const fadeH = 40;
  if (canvasH > fadeH) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const bottomFade = ctx.createLinearGradient(0, canvasH - fadeH, 0, canvasH);
    bottomFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bottomFade.addColorStop(1, 'rgba(0, 0, 0, 1)');
    ctx.fillStyle = bottomFade;
    ctx.fillRect(0, canvasH - fadeH, canvasW, fadeH);
    ctx.restore();
  }

  ctx.restore();
}

function drawSubtleCardAnchorFlare(ctx: CanvasRenderingContext2D, x: number, y: number, isDark: boolean = true): void {
  ctx.save();
  const radius = isDark ? 8 : 10;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  if (isDark) {
    grad.addColorStop(0, 'rgba(255, 250, 235, 0.55)');
    grad.addColorStop(0.4, 'rgba(245, 215, 142, 0.35)');
    grad.addColorStop(1, 'rgba(212, 175, 106, 0)');
  } else {
    grad.addColorStop(0, 'rgba(185, 125, 25, 0.70)');
    grad.addColorStop(0.5, 'rgba(212, 165, 75, 0.35)');
    grad.addColorStop(1, 'rgba(212, 175, 106, 0)');
  }

  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(x, y, isDark ? 10 : 12, isDark ? 1.4 : 1.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? 'rgba(245, 225, 170, 0.45)' : 'rgba(160, 100, 18, 0.90)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, isDark ? 1.2 : 1.5, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.65)' : 'rgba(130, 75, 8, 1)';
  ctx.fill();
  ctx.restore();
}
