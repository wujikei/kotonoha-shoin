import { createContext, useContext } from 'react';
import type { FSRSCardProgress, FSRSRating, FuriganaMode, SavedWord, StudyProfile, ThemeId } from '../types';

type Preferences = Pick<StudyProfile, 'readerSize' | 'vertical'>;

export interface StudyContextValue {
  profile: StudyProfile;
  saveGrove: (id:string, tree:Omit<StudyProfile['groves'][string],'at'> | null) => void;
  practice: (id:string, step:Partial<Omit<StudyProfile['traces'][string],'at'>>) => void;
  setAmbient: (enabled: boolean) => void;
  setTrack: (track:StudyProfile['homeTrack'],level?:StudyProfile['homeLevel']) => void;
  setTheme: (theme: ThemeId) => void;
  setCover: (id: string | undefined) => void;
  setFuriganaMode: (mode: FuriganaMode) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setBezier: (points: [number, number, number, number], preset: string) => void;
  setDesiredRetention: (r: number) => void;
  setDailyGoalMinutes: (mins: number) => void;
  stampToday: () => void;
  isStampedToday: boolean;
  gradeFSRSCard: (cardId: string, rating: FSRSRating) => FSRSCardProgress;
  enqueueCardToFSRS: (cardId: string, word?: SavedWord) => void;
  toggleKanaMastered: (char: string) => void;
  recordConjugationSolve: () => void;
  recordShadowingTake: () => void;
  markPassageRead: (id: string) => void;
  recordQuestionResult: (questionId: string, isCorrect: boolean) => void;
  setRitualOrder: (order: string[]) => void;
  knownBases: Set<string>;
  exportProfileJSON: () => string;
  importProfileJSON: (raw: string) => boolean;
  resetProfile: () => void;
  setLesson: (lesson: number, step: number, studiedWords: boolean) => void;
  markContrast: (group: string) => void;
  markEcho: (lesson:number) => void;
  recordListening: (chapter: number, score: number) => void;
  finishLesson: (lesson: number, next: number) => void;
  toggleFavorite: (id: string) => void;
  markAtlasLine: (id:string, mode?:'reply'|'listen'|'voice') => void;
  toggleAtlasPin: (path:string) => void;
  forgetLocalBook: (id:string) => void;
  setBookPage: (id: string, page: number) => void;
  toggleBookmark: (id: string, page: number) => void;
  setReaderPrefs: (prefs: Partial<Preferences>) => void;
}

export const StudyContext = createContext<StudyContextValue | null>(null);

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error('StudyProvider missing');
  return ctx;
}
