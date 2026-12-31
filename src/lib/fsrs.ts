import type { FSRSCardProgress, FSRSRating, FSRSState } from '../types';

/**
 * FSRS-based spaced repetition with local learning steps
 * Reference: Open Spaced Repetition / Anki FSRS-4.5 mathematical model
 *
 * Core equations:
 *   Retrievability: R(t, S) = (1 + FACTOR * t / S) ^ DECAY
 *   Interval:       I(r, S) = (S / FACTOR) * (r ^ (1 / DECAY) - 1)
 */

const DECAY = -0.5;
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1; // 19/81 ≈ 0.2345679...
const MS_PER_DAY = 86_400_000;

// Initial model weights
export const FSRS_W = [
  0.40255, 1.18385, 3.173, 15.69105, // w0..w3: Initial stability for Again/Hard/Good/Easy
  7.1949, 0.5345, // w4..w5: Initial difficulty
  1.4604, 0.0046, // w6..w7: Difficulty update & mean reversion
  1.54575, 0.1192, 1.01925, // w8..w10: Stability after recall
  1.9395, 0.11, 0.29605, 2.2698, // w11..w14: Stability after lapse (forgetting)
  0.2315, 2.9898, // w15..w16: Hard penalty & Easy bonus
  0.51655, 0.6621, // w17..w18: Same-day review stability
] as const;

export function createNewFSRSCard(cardId: string, now = Date.now()): FSRSCardProgress {
  return {
    cardId,
    due: now,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 0,
  };
}

export function clampDifficulty(d: number): number {
  return Math.min(10, Math.max(1, d));
}

export function forgettingCurve(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  return Math.pow(1 + (FACTOR * Math.max(0, elapsedDays)) / stability, DECAY);
}

export function nextInterval(stability: number, desiredRetention: number, maxInterval = 3650): number {
  const raw = (stability / FACTOR) * (Math.pow(desiredRetention, 1 / DECAY) - 1);
  return Math.min(Math.max(1, Math.round(raw)), maxInterval);
}

function initStability(rating: FSRSRating): number {
  return Math.max(0.1, FSRS_W[rating - 1]);
}

function initDifficulty(rating: FSRSRating): number {
  return clampDifficulty(FSRS_W[4] - Math.exp(FSRS_W[5] * (rating - 1)) + 1);
}

function nextDifficulty(d: number, rating: FSRSRating): number {
  const nextD = d - FSRS_W[6] * (rating - 3);
  const d0Easy = initDifficulty(4);
  return clampDifficulty(FSRS_W[7] * d0Easy + (1 - FSRS_W[7]) * nextD);
}

function nextRecallStability(d: number, s: number, r: number, rating: FSRSRating): number {
  const hardPenalty = rating === 2 ? FSRS_W[15] : 1;
  const easyBonus = rating === 4 ? FSRS_W[16] : 1;
  const inc =
    Math.exp(FSRS_W[8]) *
    (11 - d) *
    Math.pow(s, -FSRS_W[9]) *
    (Math.exp((1 - r) * FSRS_W[10]) - 1) *
    hardPenalty *
    easyBonus;
  return Math.max(0.1, s * (1 + inc));
}

function nextForgetStability(d: number, s: number, r: number): number {
  return Math.max(
    0.1,
    FSRS_W[11] *
      Math.pow(d, -FSRS_W[12]) *
      (Math.pow(s + 1, FSRS_W[13]) - 1) *
      Math.exp((1 - r) * FSRS_W[14])
  );
}

function shortTermStability(s: number, rating: FSRSRating): number {
  return Math.max(0.1, s * Math.exp(FSRS_W[17] * (rating - 3 + FSRS_W[18])));
}

export interface SchedulePreview {
  rating: FSRSRating;
  labelJa: string;
  labelZh: string;
  intervalText: string;
  nextCard: FSRSCardProgress;
}

export function formatInterval(days: number, minutesFallback?: number): string {
  if (minutesFallback && days === 0) {
    return `${minutesFallback} 分钟`;
  }
  if (days < 1) return `${Math.max(1, Math.round(days * 24))} 小时`;
  if (days < 30) return `${days} 天`;
  if (days < 365) return `${(days / 30).toFixed(1)}个月`;
  return `${(days / 365).toFixed(1)}年`;
}

export function reviewFSRSCard(
  card: FSRSCardProgress,
  rating: FSRSRating,
  desiredRetention = 0.9,
  now = Date.now()
): FSRSCardProgress {
  const elapsedDays = card.lastReview ? Math.max(0, (now - card.lastReview) / MS_PER_DAY) : 0;
  const reps = card.reps + 1;
  let lapses = card.lapses;
  let stability = card.stability;
  let difficulty = card.difficulty;
  let state: FSRSState = card.state;
  let scheduledDays = 0;
  let due = now;

  if (card.state === 0) {
    // New card
    stability = initStability(rating);
    difficulty = initDifficulty(rating);
    if (rating === 1) {
      state = 1; // Learning
      scheduledDays = 0;
      due = now + 5 * 60_000; // 5 min
    } else if (rating === 2) {
      state = 1;
      scheduledDays = 0;
      due = now + 10 * 60_000; // 10 min
    } else if (rating === 3) {
      state = 2; // Review
      scheduledDays = nextInterval(stability, desiredRetention);
      due = now + scheduledDays * MS_PER_DAY;
    } else {
      state = 2;
      scheduledDays = Math.max(nextInterval(stability, desiredRetention), 4);
      due = now + scheduledDays * MS_PER_DAY;
    }
  } else if (card.state === 1 || card.state === 3) {
    // Learning / Relearning
    stability = shortTermStability(Math.max(0.1, card.stability), rating);
    difficulty = nextDifficulty(card.difficulty || 5, rating);
    if (rating === 1) {
      state = card.state;
      scheduledDays = 0;
      due = now + 5 * 60_000;
    } else if (rating === 2) {
      state = card.state;
      scheduledDays = 0;
      due = now + 12 * 60_000;
    } else {
      state = 2;
      scheduledDays = nextInterval(stability, desiredRetention);
      due = now + scheduledDays * MS_PER_DAY;
    }
  } else {
    // Review state (state === 2)
    const r = forgettingCurve(elapsedDays, Math.max(0.1, card.stability));
    difficulty = nextDifficulty(card.difficulty, rating);

    if (rating === 1) {
      lapses += 1;
      state = 3; // Relearning
      stability = nextForgetStability(difficulty, Math.max(0.1, card.stability), r);
      scheduledDays = 0;
      due = now + 10 * 60_000;
    } else {
      state = 2;
      stability =
        elapsedDays < 1
          ? shortTermStability(card.stability, rating)
          : nextRecallStability(difficulty, Math.max(0.1, card.stability), r, rating);
      scheduledDays = nextInterval(stability, desiredRetention);
      if (rating === 2) {
        scheduledDays = Math.max(1, Math.min(scheduledDays, Math.max(1, Math.round(card.scheduledDays * 1.2))));
      } else if (rating === 4) {
        scheduledDays = Math.max(scheduledDays, card.scheduledDays + 2);
      }
      due = now + scheduledDays * MS_PER_DAY;
    }
  }

  return {
    cardId: card.cardId,
    due,
    stability: Number(stability.toFixed(2)),
    difficulty: Number(difficulty.toFixed(2)),
    elapsedDays: Number(elapsedDays.toFixed(2)),
    scheduledDays,
    reps,
    lapses,
    state,
    lastReview: now,
  };
}

export function previewFSRSOptions(
  card: FSRSCardProgress,
  desiredRetention = 0.9,
  now = Date.now()
): SchedulePreview[] {
  const meta: { rating: FSRSRating; labelJa: string; labelZh: string; mins?: number }[] = [
    { rating: 1, labelJa: 'もう一度', labelZh: '没想起', mins: 5 },
    { rating: 2, labelJa: '難しい', labelZh: '有点难', mins: 10 },
    { rating: 3, labelJa: '普通', labelZh: '想起来了' },
    { rating: 4, labelJa: '簡単', labelZh: '很轻松' },
  ];

  return meta.map((m) => {
    const nextCard = reviewFSRSCard(card, m.rating, desiredRetention, now);
    const diffMins = Math.max(1, Math.round((nextCard.due - now) / 60_000));
    const intervalText =
      nextCard.scheduledDays === 0 ? `${diffMins} 分钟` : formatInterval(nextCard.scheduledDays);
    return {
      rating: m.rating,
      labelJa: m.labelJa,
      labelZh: m.labelZh,
      intervalText,
      nextCard,
    };
  });
}

export function getRetrievabilityNow(card: FSRSCardProgress, now = Date.now()): number {
  if (card.state === 0 || !card.lastReview || card.stability <= 0) return 0;
  const elapsed = Math.max(0, (now - card.lastReview) / MS_PER_DAY);
  return forgettingCurve(elapsed, card.stability);
}

export function sampleForgettingCurve(stability: number, maxDays = 30, steps = 40): { day: number; retention: number }[] {
  const s = Math.max(0.1, stability);
  const pts: { day: number; retention: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const day = (maxDays * i) / steps;
    pts.push({
      day,
      retention: forgettingCurve(day, s),
    });
  }
  return pts;
}
