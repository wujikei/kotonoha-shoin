import { useEffect, useState } from 'react';
import type { StudyProfile } from '../types';

export function useReviewTime(cards: StudyProfile['fsrsCards']) {
  const [now, update] = useState(Date.now);
  useEffect(() => {
    let next = Infinity;
    for (const {due} of Object.values(cards)) {
      if (due > now && due < next) next = due;
    }
    const refresh = () => update(Date.now());
    const timer = Number.isFinite(next)
      ? window.setTimeout(refresh, Math.min(86400000, Math.max(1, next - Date.now())))
      : undefined;
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [cards, now]);
  return now;
}
