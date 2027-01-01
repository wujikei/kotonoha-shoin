import type { MorphemeToken } from '../types';

export function tokens(s: string): MorphemeToken[] {
  return s.split(' ').map(part => {
    const [surface, reading, meaning, base] = part.split('/');
    return { surface, reading: reading || surface, base: base || surface, meaning: meaning ?? '',
      pos: !meaning ? 'punct' : 'expr' };
  });
}

export function spokenToken({ surface, reading }: Pick<MorphemeToken, 'surface' | 'reading'>) {
  if (surface === 'は') return 'わ';
  if (surface === 'へ') return 'え';
  if (surface === '春は') return 'はるわ';
  return reading || surface;
}

export function textOf(parts: MorphemeToken[]) {
  return parts.map(t => t.surface).join('');
}
