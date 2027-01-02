import type { StudyProfile } from '../types';
import { rollover, streak } from './profile';

function union<T>(a: T[], b: T[]) {
  return [...new Set([...a, ...b])];
}

function combine<T>(a: Record<string,T>, b: Record<string,T>, choose: (x:T,y:T) => T) {
  return Object.fromEntries(union(Object.keys(a), Object.keys(b)).map(key => [
    key, !Object.hasOwn(a, key) ? b[key] : !Object.hasOwn(b, key) ? a[key] : choose(a[key], b[key]),
  ]));
}

export function mergeProfile(here: StudyProfile, incoming: StudyProfile): StudyProfile {
  const a = rollover(here);
  const b = rollover(incoming);
  const lessons = union(a.lessons, b.lessons);
  const resume = [a.currentLesson, b.currentLesson].filter(n => !lessons.includes(n));
  const stampedDates = union(a.stampedDates, b.stampedDates).sort();
  const fsrsCards = combine(a.fsrsCards, b.fsrsCards, (x, y) => {
    const delta = (y.lastReview ?? 0) - (x.lastReview ?? 0);
    return (delta || y.reps - x.reps) > 0 ? y : x;
  });

  return {
    ...a,
    groves: combine(a.groves, b.groves, (x,y)=>y.at>x.at?y:x),
    traces: combine(a.traces, b.traces, (x,y)=>({
      ...(x.at>=y.at?{...y,...x}:{...x,...y}), seen:x.seen|y.seen,
    })),
    currentLesson: resume.length ? Math.max(...resume) : a.currentLesson,
    lessons,
    lessonSteps: combine(a.lessonSteps, b.lessonSteps, Math.max),
    wordLessons: union(a.wordLessons, b.wordLessons),
    listeningBest: combine(a.listeningBest, b.listeningBest, Math.max),
    echoes: union(a.echoes, b.echoes),
    kanaMastered: union(a.kanaMastered, b.kanaMastered),
    contrastSets: union(a.contrastSets, b.contrastSets),
    fsrsCards,
    customVocabIds: union(a.customVocabIds, b.customVocabIds),
    savedWords: { ...b.savedWords, ...a.savedWords },
    mistakes: combine(a.mistakes, b.mistakes, (x, y) =>
      (y.lastMissedAt - x.lastMissedAt || y.rightStreak - x.rightStreak) > 0 ? y : x),
    atlasPins: union(a.atlasPins, b.atlasPins),
    atlasLines: union(a.atlasLines, b.atlasLines),
    atlasReplies: union(a.atlasReplies, b.atlasReplies),
    atlasVoices: union(a.atlasVoices, b.atlasVoices),
    passagesRead: union(a.passagesRead, b.passagesRead),
    favorites: union(a.favorites, b.favorites),
    lastBook: a.lastBook || b.lastBook,
    bookPages: combine(a.bookPages, b.bookPages, Math.max),
    bookmarks: combine(a.bookmarks, b.bookmarks, (x, y) => union(x, y).sort((m,n) => m - n)),
    stampedDates,
    streakDays: streak(stampedDates),
    // A backup may already contain part or all of this device's history.
    xp: Math.max(a.xp, b.xp),
    conjugationSolved: Math.max(a.conjugationSolved, b.conjugationSolved),
    shadowingRecorded: Math.max(a.shadowingRecorded, b.shadowingRecorded),
    todaySeconds: Math.max(a.todaySeconds, b.todaySeconds),
    todayMinutes: Math.max(a.todayMinutes, b.todayMinutes),
    todayReviews: Math.max(a.todayReviews, b.todayReviews),
  };
}
