import { modules, syllabus } from '../data/syllabus';
import { defaultOrder } from '../data/navigation';
import { levels, tracks, type StudyProfile } from '../types';

export const STORAGE_KEY = 'kotonoha_atelier_profile_v1';

export function localDate(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

export function streak(dates: string[]) {
  const date = new Date();
  const seen = new Set(dates);
  if (!seen.has(localDate(date))) date.setDate(date.getDate() - 1);
  let days = 0;
  while (seen.has(localDate(date))) {
    days++;
    date.setDate(date.getDate() - 1);
  }
  return days;
}

export function rollover(profile: StudyProfile): StudyProfile {
  const today = localDate();
  return profile.activityDate === today ? profile : {
    ...profile, activityDate: today, todayMinutes: 0, todaySeconds: 0, todayReviews: 0,
    streakDays: streak(profile.stampedDates),
  };
}

export function attendance(profile: StudyProfile) {
  const p = rollover(profile);
  if (p.stampedDates.includes(p.activityDate)) return p;
  const stampedDates = [...p.stampedDates, p.activityDate];
  return { ...p, stampedDates, streakDays: streak(stampedDates) };
}

export function emptyProfile(): StudyProfile {
  return {
    groves:{}, traces:{},
    theme: 'washi', homeTrack:'intro', covers:{}, ambient:true, furiganaMode: 'all', soundEnabled: true,
    bezierPreset: 'sumi-brush', customBezier: [0.22, 1, 0.36, 1], desiredRetention: 0.9,
    dailyGoalMinutes: 15, activityDate: localDate(), todayMinutes: 0, todaySeconds: 0,
    todayReviews: 0, streakDays: 0, stampedDates: [], xp: 0, kanaMastered: [], contrastSets: [],
    conjugationSolved: 0, shadowingRecorded: 0, passagesRead: [],
    fsrsCards: {}, customVocabIds: [], mistakes: {},
    ritualOrder: [...defaultOrder],
    lessons: [], listeningBest: {}, currentLesson: 1, lessonSteps: {}, wordLessons: [], savedWords: {},
    favorites: [], atlasPins: [], atlasLines: [], atlasReplies: [], atlasVoices: [], echoes: [], lastBook: '', bookPages: {}, bookmarks: {}, readerSize: 21, vertical: false,
  };
}

const record = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v);
const date = (s: string) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && localDate(new Date(s + 'T12:00:00')) === s;
const timestamp = (n: number) => Number.isFinite(n) && n >= 0 && n <= 8.64e15;
const integer = (v: number) => Number.isSafeInteger(v) && v >= 0;

export function readProfile(raw: string): StudyProfile {
  const data = JSON.parse(raw);
  if (!record(data) || !record(data.fsrsCards) || !Array.isArray(data.kanaMastered) || !Array.isArray(data.stampedDates)) throw Error('无效的学习记录');
  const p: StudyProfile = { ...emptyProfile(), ...data };
  if (
    !['washi', 'glass', 'ukiyo', 'yozakura', 'anime'].includes(p.theme) ||
    typeof p.homeTrack!=='string' || !Object.hasOwn(tracks,p.homeTrack) || (p.homeLevel!==undefined && !levels.includes(p.homeLevel)) ||
    !['all', 'unknown', 'hover', 'none'].includes(p.furiganaMode) ||
    !record(p.covers) || !Object.values(p.covers).every(v => typeof v === 'string') ||
    ![p.vertical,p.ambient,p.soundEnabled].every(v=>typeof v==='boolean') ||
    typeof p.lastBook !== 'string' || typeof p.bezierPreset !== 'string' || !date(p.activityDate) ||
    !Array.isArray(p.customBezier) || p.customBezier.length !== 4 || !p.customBezier.every(Number.isFinite) ||
    ![p.customBezier[0], p.customBezier[2]].every(x => x >= 0 && x <= 1) ||
    ![p.xp, p.todayMinutes, p.todayReviews, p.conjugationSolved, p.shadowingRecorded, p.todaySeconds,
      p.dailyGoalMinutes, p.currentLesson, p.readerSize].every(integer) ||
    p.currentLesson < 1 || p.currentLesson > syllabus.length ||
    p.dailyGoalMinutes < 1 || p.readerSize < 15 || p.readerSize > 36 ||
    !Number.isFinite(p.desiredRetention) || p.desiredRetention <= 0 || p.desiredRetention >= 1 ||
    ![p.kanaMastered, p.contrastSets, p.customVocabIds, p.stampedDates, p.favorites, p.atlasPins, p.atlasLines, p.atlasReplies, p.atlasVoices, p.passagesRead, p.ritualOrder].every(
      a => Array.isArray(a) && a.every(x => typeof x === 'string')
    ) || ![p.lessons,p.echoes,p.wordLessons].every(a=>Array.isArray(a) && a.every(n=>integer(n) && n>=1 && n<=syllabus.length)) ||
    ![...p.atlasPins,...p.atlasLines,...p.atlasReplies].every(k => /^\d{5}$/.test(k)) ||
    !p.atlasVoices.every(k => /^\d{5}:[01]$/.test(k)) ||
    !p.stampedDates.every(date) ||
    !record(p.groves) || !Object.entries(p.groves).every(([id,tree]) =>
      /^g-[a-z0-9-]+$/.test(id) && tree && timestamp(tree.at) && Array.isArray(tree.nodes) &&
      integer(tree.focus) && tree.focus < tree.nodes.length && tree.nodes.every((n,i) =>
        n && (i===0 ? n.parent===-1 : integer(n.parent) && n.parent<i) &&
        [n.key,n.word,n.reading,n.meaning,n.via].every(s=>typeof s==='string') && n.word && n.key &&
        (n.sense===undefined || typeof n.sense==='string' && /^[a-f0-9]{12}:\d{6,9}:\d{1,2}$/.test(n.sense)) &&
        (!n.level || /^N[1-5]$/.test(n.level)) && (n.closed===undefined || typeof n.closed==='boolean') &&
        (n.offset===undefined || (Array.isArray(n.offset) && n.offset.length===2 &&
          n.offset.every(x=>Number.isFinite(x) && Math.abs(x)<1e7))))) ||
    !record(p.traces) || !Object.entries(p.traces).every(([id,v]) =>
      /^(?:(?:path|scene|read|exam)-[a-z0-9-]+|term-n[1-5]-\d+)$/.test(id) && v && timestamp(v.at) && integer(v.seen) &&
      (v.answer===undefined || v.answer===1 || v.answer===-1) && (v.draft===undefined || typeof v.draft==='string')) ||
    ![p.fsrsCards, p.mistakes, p.savedWords, p.lessonSteps, p.listeningBest, p.bookPages, p.bookmarks].every(record) ||
    !Object.entries(p.listeningBest).every(([k,n]) => modules[Number(k)-1] && integer(n) && n<=5) ||
    !Object.values(p.bookmarks).every(v => Array.isArray(v) && v.every(integer)) ||
    ![...Object.values(p.bookPages), ...Object.values(p.lessonSteps)].every(integer) ||
    !Object.entries(p.fsrsCards).every(([id,c]) => c && c.cardId === id && timestamp(c.due) &&
      (c.lastReview === undefined || timestamp(c.lastReview)) && [0,1,2,3].includes(c.state) &&
      [c.reps,c.lapses].every(integer) && [c.stability,c.difficulty,c.elapsedDays,c.scheduledDays].every(v=>Number.isFinite(v)&&v>=0)) ||
    !Object.values(p.savedWords).every(w => w && (!w.level || ['N1','N2','N3','N4','N5'].includes(w.level)) && [w.word, w.reading, w.meaning, w.example, w.translation].every(v => typeof v === 'string')) ||
    !Object.entries(p.mistakes).every(([id,m]) => m && m.questionId===id && timestamp(m.lastMissedAt) && typeof m.mastered==='boolean' && integer(m.wrongCount) && integer(m.rightStreak))
  ) throw Error('学习记录的字段不完整');
  if (data.todaySeconds === undefined) p.todaySeconds = p.todayMinutes * 60;
  p.lessons = [...new Set(p.lessons)];
  p.wordLessons = [...new Set(p.wordLessons)];
  p.echoes = [...new Set(p.echoes)];
  p.atlasLines = [...new Set(p.atlasLines)];
  p.atlasReplies = [...new Set(p.atlasReplies)];
  p.atlasVoices = [...new Set(p.atlasVoices)];
  p.stampedDates = [...new Set(p.stampedDates)];
  p.kanaMastered = [...new Set(p.kanaMastered)];
  p.contrastSets = [...new Set(p.contrastSets)];
  p.streakDays = streak(p.stampedDates);
  return rollover(p);
}
