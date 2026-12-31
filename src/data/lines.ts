import type { MorphemeToken } from '../types';

export function tokens(s: string): MorphemeToken[] {
  return s.split(' ').map(part => {
    const [surface, reading, meaning, base] = part.split('/');
    return { surface, reading: reading || surface, base: base || surface, meaning: meaning ?? '',
      pos: !meaning ? 'punct' : 'expr' };
  });
}

export function textOf(parts: MorphemeToken[]) {
  return parts.map(t => t.surface).join('');
}
