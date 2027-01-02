export type ThemeId = 'washi' | 'glass' | 'ukiyo' | 'yozakura' | 'anime';

export const tracks = {intro:'入门课', path:'进阶研习', scene:'情境听说', tree:'无限词树'} as const;
export type Track = keyof typeof tracks;

export type FuriganaMode = 'all' | 'unknown' | 'hover' | 'none';

export const levels = ['N5','N4','N3','N2','N1'] as const;
export type JLPTLevel = (typeof levels)[number];

export type NavSection =
  | 'home'
  | 'learn'
  | 'tree'
  | 'path'
  | 'scene'
  | 'practice'
  | 'kana'
  | 'fsrs'
  | 'morphology'
  | 'kanji'
  | 'jlpt'
  | 'reading'
  | 'atlas'
  | 'season'
  | 'shadowing'
  | 'vault';

export interface BezierControlPoints {
  name: string;
  labelJa: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PitchAccent {
  pattern: number; // 0 = Heiban (平板), 1 = Atamadaka (頭高), 2..n-1 = Nakadaka (中高), n = Odaka (尾高)
  type: 'heiban' | 'atamadaka' | 'nakadaka' | 'odaka';
  morae: string[]; // Mora-split reading e.g. ['た', 'べ', 'る'] or ['きょう', 'と']
}

export interface MorphemeToken {
  surface: string;
  reading: string; // Hiragana reading for kanji surfaces
  base: string; // Dictionary form
  pos:
    | 'noun'
    | 'verb'
    | 'adj-i'
    | 'adj-na'
    | 'particle'
    | 'aux'
    | 'adverb'
    | 'conj'
    | 'expr'
    | 'punct';
  meaning: string;
  jlpt?: JLPTLevel;
  pitch?: PitchAccent;
  conjugationChain?: {
    part: string;
    role: string;
    detail: string;
  }[];
  grammarNote?: string;
}

export interface VocabItem {
  id: string;
  word: string;
  reading: string;
  meaningZh: string;
  meaningEn: string;
  jlpt: JLPTLevel;
  pos: string;
  pitch: PitchAccent;
  category: 'vocab' | 'grammar';
  tags: string[];
  nuance?: string;
  example: {
    tokens: MorphemeToken[];
    translationZh: string;
  };
}

// FSRS-4.5 State
export type FSRSState = 0 | 1 | 2 | 3; // 0=New, 1=Learning, 2=Review, 3=Relearning
export type FSRSRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export interface FSRSCardProgress {
  cardId: string;
  due: number; // timestamp ms
  stability: number; // days
  difficulty: number; // 1..10
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  state: FSRSState;
  lastReview?: number;
}

export interface KanaChar {
  hiragana: string;
  katakana: string;
  romaji: string;
  row: string;
  group: 'seion' | 'dakuon' | 'handakuon' | 'yoon';
  originKanjiHira: string;
  originKanjiKata: string;
  mnemonicHira: string;
  mnemonicKata: string;
  strokesHira: string[];
  strokesKata: string[];
  sampleWord: {
    word: string;
    reading: string;
    meaning: string;
    pitch: PitchAccent;
  };
}

export interface SurvivalPhrase {
  id: string;
  scene: 'airport' | 'konbini' | 'train' | 'izakaya' | 'directions' | 'emergency';
  sceneJa: string;
  sceneZh: string;
  japanese: string;
  tokens: MorphemeToken[];
  romaji: string;
  translationZh: string;
  politeness: '丁寧 (Polite)' | '謙譲 (Humble)' | 'カジュアル (Casual)';
  pitchHighlight?: { word: string; pitch: PitchAccent };
  cultureTip: string;
}

export interface KanjiEntry {
  char: string;
  jlpt: JLPTLevel;
  strokes: number;
  meaningZh: string;
  meaningEn: string;
  onyomi: string[]; // Katakana
  kunyomi: string[]; // Hiragana
  radicals: { symbol: string; name: string; meaning: string }[];
  mnemonic: string;
  etymology: string;
  compounds: {
    word: string;
    reading: string;
    meaningZh: string;
    pitch: PitchAccent;
    readingType: '音読み' | '訓読み' | '重箱/湯桶' | '熟字訓';
  }[];
}

export interface MorphologyShowcase {
  id: string;
  surface: string;
  reading: string;
  translationZh: string;
  jlpt: JLPTLevel;
  baseForm: string;
  baseReading: string;
  baseMeaning: string;
  verbClass: string;
  nuance: string;
  layers: {
    segment: string;
    reading: string;
    labelJa: string;
    labelZh: string;
    role: 'stem' | 'voice' | 'aspect' | 'mood' | 'polarity' | 'tense' | 'politeness';
    rule: string;
  }[];
}

export interface JLPTQuestion {
  id: string;
  level: JLPTLevel;
  section: 'vocab' | 'grammar' | 'star-order' | 'reading';
  prompt: string;
  passage?: MorphemeToken[];
  notice?: { print: number; title: string; lines: [string,string][]; foot: string };
  sentenceTokens?: MorphemeToken[];
  options?: string[];
  correctIndex?: number;
  // For ★ star-order drag-and-drop questions:
  starBefore?: string;
  starAfter?: string;
  starFragments?: { id: string; text: string }[];
  starCorrectOrder?: string[]; // fragment ids in correct order (index 2 = ★)
  explanationZh: string;
  distractorNotes: string;
  relatedVocabId?: string;
}

export interface ConfusableGrammarGroup {
  id: string;
  title: string;
  jlpt: JLPTLevel;
  coreThemeZh: string;
  items: {
    pattern: string;
    connection: string;
    register: string;
    coreNuanceZh: string;
    exampleTokens: MorphemeToken[];
    translationZh: string;
    trapWarning: string;
  }[];
}

export interface ReadingPassage {
  id: string;
  channel: 'news' | 'anime' | 'novel' | 'game';
  channelJa: string;
  channelZh: string;
  titleJa: string;
  titleZh: string;
  subtitle: string;
  jlpt: JLPTLevel;
  image: string;
  readMinutes: number;
  supportsVertical?: boolean;
  culturalHeader: string;
  paragraphs: {
    speaker?: string;
    registerNote?: string;
    tokens: MorphemeToken[];
    translationZh: string;
  }[];
}

export interface ShadowingDialogue {
  id: string;
  titleJa: string;
  titleZh: string;
  sceneTag: string;
  jlpt: JLPTLevel;
  image: string;
  contextZh: string;
  lines: {
    id: string;
    speaker: string;
    speakerRole: 'A' | 'B';
    tokens: MorphemeToken[];
    plainText: string;
    translationZh: string;
    keyNote: string;
  }[];
}

export interface MistakeRecord {
  questionId: string;
  wrongCount: number;
  rightStreak: number;
  lastMissedAt: number;
  mastered: boolean;
}

export interface SavedWord {
  level?: JLPTLevel;
  word: string;
  reading: string;
  meaning: string;
  example: string;
  translation: string;
}

export interface Seed {
  key: string;
  word: string;
  reading: string;
  meaning: string;
  level?: JLPTLevel;
  sense?: string;
}

export interface Branch extends Seed {
  parent: number;
  via: string;
  closed?: boolean;
  offset?: [number, number];
}

export interface Grove {
  at: number;
  focus: number;
  nodes: Branch[];
}

export interface Trace {
  at: number;
  seen: number;
  answer?: 1 | -1;
  draft?: string;
}

export interface StudyProfile {
  groves: Record<string, Grove>;
  traces: Record<string, Trace>;
  activityDate: string;
  todaySeconds: number;
  lessons: number[];
  echoes: number[];
  currentLesson: number;
  listeningBest: Record<number, number>;
  lessonSteps: Record<number, number>;
  wordLessons: number[];
  savedWords: Record<string, SavedWord>;
  favorites: string[];
  atlasPins: string[];
  atlasLines: string[];
  atlasReplies: string[];
  atlasVoices: string[];
  bookPages: Record<string, number>;
  lastBook: string;
  bookmarks: Record<string, number[]>;
  readerSize: number;
  vertical: boolean;
  theme: ThemeId;
  homeTrack: Track;
  homeLevel?: JLPTLevel;
  covers: Partial<Record<ThemeId,string>>;
  ambient: boolean;
  furiganaMode: FuriganaMode;
  soundEnabled: boolean;
  bezierPreset: string;
  customBezier: [number, number, number, number];
  desiredRetention: number; // 0.85..0.95
  dailyGoalMinutes: number;
  todayMinutes: number;
  todayReviews: number;
  streakDays: number;
  stampedDates: string[]; // YYYY-MM-DD
  xp: number;
  kanaMastered: string[];
  contrastSets: string[];
  conjugationSolved: number;
  shadowingRecorded: number;
  passagesRead: string[];
  fsrsCards: Record<string, FSRSCardProgress>;
  customVocabIds: string[];
  mistakes: Record<string, MistakeRecord>;
  ritualOrder: string[];
}
