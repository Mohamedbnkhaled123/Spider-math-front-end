export interface AppIconPath {
  readonly d: string;
  readonly fill?: string;
  readonly stroke?: string;
}

export interface AppIconCircle {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

export interface AppIconRect {
  readonly width: number;
  readonly height: number;
  readonly x: number;
  readonly y: number;
  readonly rx?: number;
  readonly ry?: number;
}

export interface AppIconLine {
  readonly x1: number;
  readonly x2: number;
  readonly y1: number;
  readonly y2: number;
}

export interface AppIconDefinition {
  readonly paths?: ReadonlyArray<AppIconPath>;
  readonly circles?: ReadonlyArray<AppIconCircle>;
  readonly rects?: ReadonlyArray<AppIconRect>;
  readonly lines?: ReadonlyArray<AppIconLine>;
  readonly polylines?: ReadonlyArray<string>;
  readonly polygons?: ReadonlyArray<string>;
}

/**
 * Core 10 icons rendered eagerly on guest header and above-the-fold landing page.
 * All remaining icons are code-split and loaded dynamically on demand.
 */
export const APP_ICON_CORE_REGISTRY = {
  'globe': {
    circles: [{ cx: 12, cy: 12, r: 10 }],
    paths: [
      { d: 'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20' },
      { d: 'M2 12h20' }
    ]
  },
  'sun': {
    circles: [{ cx: 12, cy: 12, r: 4 }],
    paths: [
      { d: 'M12 2v2' },
      { d: 'M12 20v2' },
      { d: 'm4.93 4.93 1.41 1.41' },
      { d: 'm17.66 17.66 1.41 1.41' },
      { d: 'M2 12h2' },
      { d: 'M20 12h2' },
      { d: 'm6.34 17.66-1.41 1.41' },
      { d: 'm19.07 4.93-1.41 1.41' }
    ]
  },
  'moon': {
    paths: [{ d: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z' }]
  },
  'bell': {
    paths: [
      { d: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9' },
      { d: 'M10.3 21a1.94 1.94 0 0 0 3.4 0' }
    ]
  },
  'menu': {
    lines: [
      { x1: 4, x2: 20, y1: 12, y2: 12 },
      { x1: 4, x2: 20, y1: 6, y2: 6 },
      { x1: 4, x2: 20, y1: 18, y2: 18 }
    ]
  },
  'x': {
    paths: [
      { d: 'M18 6 6 18' },
      { d: 'm6 6 12 12' }
    ]
  },
  'check': {
    polylines: ['20 6 9 17 4 12']
  },
  'award': {
    circles: [{ cx: 12, cy: 8, r: 6 }],
    paths: [{ d: 'M15.477 12.89 17 22l-5-3-5 3 1.523-9.11' }]
  },
  'target': {
    circles: [
      { cx: 12, cy: 12, r: 9 },
      { cx: 12, cy: 12, r: 5 },
      { cx: 12, cy: 12, r: 1.5 }
    ],
    paths: [{ d: 'M21 3 12.5 11.5' }],
    polylines: ['12.5 8.5 12.5 11.5 15.5 11.5', '18.5 2.5 19.5 4.5 21.5 5.5']
  },
  'search': {
    circles: [{ cx: 11, cy: 11, r: 8 }],
    paths: [{ d: 'm21 21-4.3-4.3' }]
  },
  'whatsapp': {
    paths: [{
      fill: 'currentColor',
      stroke: 'none',
      d: 'M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.23 8.23 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.24 8.24-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.32a8.19 8.19 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24m-3.53 4.26c-.19 0-.42.07-.64.31-.22.24-.85.83-.85 2.02s.87 2.34.99 2.5c.12.16 1.7 2.6 4.12 3.65.58.25 1.02.4 1.38.51.58.18 1.11.16 1.53.1.47-.07 1.44-.59 1.64-1.16.2-.57.2-1.06.14-1.16-.06-.1-.22-.16-.47-.28-.25-.12-1.44-.71-1.66-.79-.22-.08-.38-.12-.54.12-.16.24-.62.79-.76.95-.14.16-.28.18-.53.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.14-.24-.02-.38.11-.5.11-.11.25-.28.37-.43.12-.14.16-.24.25-.4.08-.16.04-.31-.02-.43-.06-.12-.54-1.3-.74-1.78-.2-.48-.4-.41-.55-.42z'
    }]
  }
} as const satisfies Record<string, AppIconDefinition>;
