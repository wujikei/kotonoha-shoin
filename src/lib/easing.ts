import BezierEasing from 'bezier-easing';
import type { BezierControlPoints } from '../types';

export const BEZIER_PRESETS: Record<string, BezierControlPoints> = {
  'sumi-brush': {
    name: 'sumi-brush',
    labelJa: '墨筆・緩急 (Sumi Brush)',
    x1: 0.22,
    y1: 1.0,
    x2: 0.36,
    y2: 1.0,
  },
  'apple-silk': {
    name: 'apple-silk',
    labelJa: '硝子・流麗 (Liquid Silk)',
    x1: 0.32,
    y1: 0.72,
    x2: 0.0,
    y2: 1.0,
  },
  'swiss-snap': {
    name: 'swiss-snap',
    labelJa: '版画・切味 (Swiss Snap)',
    x1: 0.16,
    y1: 0.96,
    x2: 0.24,
    y2: 1.0,
  },
  'ukiyo-drift': {
    name: 'ukiyo-drift',
    labelJa: '夜桜・余韻 (Nocturne Drift)',
    x1: 0.45,
    y1: 0.05,
    x2: 0.2,
    y2: 0.99,
  },
};

export function createEasingFn(points: [number, number, number, number]): (t: number) => number {
  const [x1, y1, x2, y2] = points;
  const cx1 = Math.min(1, Math.max(0, x1));
  const cx2 = Math.min(1, Math.max(0, x2));
  return BezierEasing(cx1, y1, cx2, y2);
}

export function sampleBezierCurve(
  points: [number, number, number, number],
  samples = 36
): { t: number; v: number }[] {
  const fn = createEasingFn(points);
  const out: { t: number; v: number }[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    out.push({ t, v: fn(t) });
  }
  return out;
}
