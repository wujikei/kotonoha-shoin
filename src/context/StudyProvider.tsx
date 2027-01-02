import { native } from '../lib/pocket';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { StudyProfile } from '../types';
import { createNewFSRSCard, reviewFSRSCard } from '../lib/fsrs';
import { playTactileSound } from '../lib/audio';
import { STORAGE_KEY, attendance, emptyProfile, localDate, readProfile, rollover } from '../lib/profile';
import { StudyContext, type StudyContextValue } from './StudyContext';

function toggle<T>(a: T[], x: T) {
  return a.includes(x) ? a.filter(v => v !== x) : [...a, x];
}

function initialRecord() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        return {profile:readProfile(saved), issue:''};
      } catch {
        localStorage.setItem(STORAGE_KEY + '_recovery_' + Date.now(), saved);
        return {profile:emptyProfile(), issue:'旧记录无法识别，原文件已在本机单独保留。'};
      }
    }
  } catch {
    return {profile:emptyProfile(), issue:'暂时不能在本机保存。退出前请在学习记录中导出备份。', blocked:true};
  }
  return {profile:emptyProfile(), issue:''};
}

export function StudyProvider({ children, vocabBaseMap }: { children: ReactNode; vocabBaseMap: Record<string, string> }) {
  const [initial] = useState(initialRecord);
  const [storageIssue, setStorageIssue] = useState(initial.issue);
  const [profile, setProfile] = useState(initial.profile);
  const blocked = useRef(initial.blocked);
  const failed = useRef(!!initial.blocked);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = profile.theme;
    document.documentElement.dataset.ambient = String(profile.ambient);
    const color = getComputedStyle(document.documentElement).getPropertyValue('--bg-canvas').trim();
    native('theme',{color});
    document.querySelector('meta[name=theme-color]')?.setAttribute('content',color);
    document.documentElement.style.setProperty('--ease-atelier', 'cubic-bezier(' + profile.customBezier.join(',') + ')');
  },[profile.theme,profile.ambient,profile.customBezier]);

  useEffect(() => {
    try {
      const text = JSON.stringify(profile);
      const previous = localStorage.getItem(STORAGE_KEY);
      if (previous !== text) {
        if (blocked.current && previous) {
          localStorage.setItem(STORAGE_KEY + '_recovery_' + Date.now(), previous);
        }
        localStorage.setItem(STORAGE_KEY, text);
      }
      blocked.current = false;
      if (failed.current) {
        failed.current = false;
        queueMicrotask(() => setStorageIssue(initial.blocked ? '' : initial.issue));
      }
    } catch {
      failed.current = true;
      queueMicrotask(() => setStorageIssue('学习记录未能写入本机。请到学习记录导出备份。'));
    }
  }, [profile, initial]);

  useEffect(() => {
    const studying = () => !document.hidden && /^#(learn|kana|shadowing|jlpt|morphology|fsrs|kanji|reading|atlas|season|tree|path|scene)(\/|$)/.test(location.hash);
    let last = Date.now();
    let active = last;
    let running = studying();
    let remainder = 0;
    const tick = () => {
      const now = Date.now();
      if (running && now - last <= 30000) remainder += Math.max(0,Math.min(now,active + 120000) - last);
      const seconds = Math.floor(remainder / 1000);
      remainder -= seconds * 1000;
      const since = last;
      last = now;
      setProfile(prev => {
        const p = rollover(prev);
        if (!seconds) return p;
        const delta = localDate(new Date(since)) === p.activityDate ? seconds :
          Math.min(seconds,Math.floor((now - new Date().setHours(0,0,0,0))/1000));
        const todaySeconds = p.todaySeconds + delta;
        return { ...p, todaySeconds, todayMinutes: Math.floor(todaySeconds / 60) };
      });
    };
    const touch = () => {
      if (Date.now() - active >= 120000) tick();
      active = Date.now();
    };
    const resume = () => {
      if (document.hidden) flushSync(tick);
      else tick();
      running = studying();
      active = Date.now();
    };
    const sync = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        if (localStorage.getItem(STORAGE_KEY) === e.newValue) setProfile(readProfile(e.newValue));
      } catch { /* Leave the working copy intact. */ }
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(e => window.addEventListener(e, touch, { passive: true, capture: true }));
    window.addEventListener('storage', sync);
    window.addEventListener('hashchange', resume);
    document.addEventListener('visibilitychange', resume);
    const timer = window.setInterval(tick, 10000);
    return () => {
      events.forEach(e => window.removeEventListener(e, touch, true));
      window.removeEventListener('storage', sync);
      window.removeEventListener('hashchange', resume);
      document.removeEventListener('visibilitychange', resume);
      clearInterval(timer);
    };
  }, []);

  const knownBases = useMemo(() => {
    const set = new Set<string>();
    for (const card of Object.values(profile.fsrsCards)) {
      const w = vocabBaseMap[card.cardId] || profile.savedWords[card.cardId]?.word;
      if (w && card.state === 2 && card.stability >= 5) set.add(w);
    }
    return set;
  }, [profile.fsrsCards, profile.savedWords, vocabBaseMap]);

  function patch(fields: Partial<StudyProfile>) {
    setProfile(p => ({ ...p, ...fields }));
  }
  const sound = (name: Parameters<typeof playTactileSound>[0]) => playTactileSound(name, profile.soundEnabled);

  const value: StudyContextValue = {
    profile, knownBases,
    saveGrove: (id, tree) => {
      const at=Date.now();
      setProfile(p=>{
        const groves={...p.groves};
        if (tree) groves[id]={...tree,at};
        else delete groves[id];
        return {...p,groves};
      });
    },
    practice: (id,step) => {
      const at=Date.now();
      setProfile(p=>{
        const last=p.traces[id];
        const entry={...last,...step,at,seen:(last?.seen??0)|(step.seen??0)};
        return {...(step.answer ? attendance(p) : p), traces:{...p.traces,[id]:entry}};
      });
    },
    setAmbient: ambient => patch({ ambient }),
    setTrack: (homeTrack,homeLevel) => patch(homeLevel?{homeTrack,homeLevel}:{homeTrack}),
    setTheme: theme => { sound('click'); patch({ theme }); },
    setCover: id => setProfile(p=>({ ...p, covers:{...p.covers, [p.theme]: id} })),
    setFuriganaMode: furiganaMode => patch({ furiganaMode }),
    setSoundEnabled: soundEnabled => { playTactileSound('click', soundEnabled); patch({ soundEnabled }); },
    setBezier: (customBezier, bezierPreset) => patch({ customBezier, bezierPreset }),
    setDesiredRetention: desiredRetention => patch({ desiredRetention }),
    setDailyGoalMinutes: dailyGoalMinutes => patch({ dailyGoalMinutes }),
    setRitualOrder: ritualOrder => patch({ ritualOrder }),
    isStampedToday: profile.stampedDates.includes(profile.activityDate),
    stampToday: () => {
      sound('stamp');
      setProfile(p => p.stampedDates.includes(localDate()) ? p : { ...attendance(p), xp: p.xp + 50 });
    },
    gradeFSRSCard: (id, rating) => {
      const updated = reviewFSRSCard(profile.fsrsCards[id] || createNewFSRSCard(id), rating, profile.desiredRetention);
      sound(rating >= 3 ? 'correct' : 'soft-error');
      setProfile(prev => {
        const p = attendance(prev);
        return { ...p, fsrsCards: { ...p.fsrsCards, [id]: updated },
          todayReviews: p.todayReviews + 1, xp: p.xp + (rating >= 3 ? 20 : 8) };
      });
      return updated;
    },
    enqueueCardToFSRS: (id, word) => {
      sound('click');
      setProfile(p => ({
        ...p,
        fsrsCards: { ...p.fsrsCards, [id]: p.fsrsCards[id] ?? createNewFSRSCard(id) },
        savedWords: word ? { ...p.savedWords, [id]: word } : p.savedWords,
        customVocabIds: p.customVocabIds.includes(id) ? p.customVocabIds : [...p.customVocabIds, id],
      }));
    },
    toggleKanaMastered: char => {
      sound('correct');
      setProfile(p => ({ ...attendance(p), kanaMastered: toggle(p.kanaMastered, char),
        xp: Math.max(0, p.xp + (p.kanaMastered.includes(char) ? -15 : 15)) }));
    },
    recordConjugationSolve: () => {
      sound('correct');
      setProfile(p => ({ ...attendance(p), conjugationSolved: p.conjugationSolved + 1, xp: p.xp + 18 }));
    },
    recordShadowingTake: () => {
      sound('chime');
      setProfile(p => ({ ...attendance(p), shadowingRecorded: p.shadowingRecorded + 1, xp: p.xp + 30 }));
    },
    markPassageRead: id => {
      sound('stamp');
      setProfile(p => p.passagesRead.includes(id) ? p : {
        ...attendance(p), passagesRead: [...p.passagesRead, id], xp: p.xp + 45,
      });
    },
    recordQuestionResult: (id, correct) => {
      setProfile(p => {
        const prev = p.mistakes[id];
        const mistakes = { ...p.mistakes };
        if (!correct) mistakes[id] = { questionId: id, wrongCount: (prev?.wrongCount ?? 0) + 1,
          rightStreak: 0, lastMissedAt: Date.now(), mastered: false };
        else if (prev) mistakes[id] = { ...prev, rightStreak: prev.rightStreak + 1, mastered: prev.rightStreak >= 1 };
        const traces:StudyProfile['traces'] = {
          ...p.traces, ['exam-'+id]:{at:Date.now(),seen:1,answer:correct ? 1 : -1},
        };
        return { ...attendance(p), mistakes, traces, xp: p.xp + (correct ? 25 : 5) };
      });
    },
    setLesson: (lesson, step, studiedWords) => setProfile(p => {
      const learned = studiedWords && !p.wordLessons.includes(lesson);
      if (p.currentLesson === lesson && p.lessonSteps[lesson] === step && !learned) return p;
      return { ...p, currentLesson: lesson, lessonSteps: { ...p.lessonSteps, [lesson]: step },
        wordLessons: learned ? [...p.wordLessons, lesson] : p.wordLessons };
    }),
    markContrast: group => setProfile(p => p.contrastSets.includes(group) ? p : {
      ...attendance(p), contrastSets: [...p.contrastSets, group],
    }),
    markEcho: n => setProfile(p=>p.echoes.includes(n)?p:{...attendance(p),echoes:[...p.echoes,n]}),
    recordListening: (n, score) => setProfile(p => ({
      ...attendance(p), listeningBest: { ...p.listeningBest, [n]: Math.max(p.listeningBest[n] ?? 0, score) },
    })),
    finishLesson: (lesson, next) => {
      sound('stamp');
      setProfile(p => ({
        ...attendance(p), currentLesson: next,
        lessons: p.lessons.includes(lesson) ? p.lessons : [...p.lessons, lesson],
        lessonSteps: { ...p.lessonSteps, [lesson]: 0 },
        xp: p.xp + (p.lessons.includes(lesson) ? 0 : 35),
      }));
    },
    markAtlasLine: (id,mode) => setProfile(p=>{
      const key=mode==='voice'?'atlasVoices':mode==='reply'?'atlasReplies':'atlasLines';
      return { ...attendance(p), [key]:p[key].includes(id)?p[key]:[...p[key],id] };
    }),
    toggleAtlasPin: path => setProfile(p => ({ ...p, atlasPins: toggle(p.atlasPins, path) })),
    toggleFavorite: id => setProfile(p => ({ ...p, favorites: toggle(p.favorites, id) })),
    setBookPage: (id, page) => setProfile(p => p.lastBook === id && p.bookPages[id] === page ? p : {
      ...p, lastBook: id, bookPages: { ...p.bookPages, [id]: page },
    }),
    toggleBookmark: (id, page) => setProfile(p => ({
      ...p, bookmarks: { ...p.bookmarks, [id]: toggle(p.bookmarks[id] ?? [], page).sort((a, b) => a - b) },
    })),
    forgetLocalBook: id => setProfile(p => {
      const bookPages = { ...p.bookPages };
      const bookmarks = { ...p.bookmarks };
      delete bookPages[id];
      delete bookmarks[id];
      return {
        ...p, bookPages, bookmarks, lastBook: p.lastBook === id ? '' : p.lastBook,
        favorites: p.favorites.filter(k => k !== id), passagesRead: p.passagesRead.filter(k => k !== 'book:' + id),
      };
    }),
    setReaderPrefs: patch,
    exportProfileJSON: () => JSON.stringify(profile, null, 2),
    importProfileJSON: raw => {
      try {
        const next = readProfile(raw);
        if (blocked.current && localStorage.getItem(STORAGE_KEY)) return false;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        setProfile(next);
      } catch { return false; }
      sound('chime');
      return true;
    },
    resetProfile: () => setProfile(emptyProfile()),
  };

  return <StudyContext.Provider value={value}>
    {storageIssue && <div role="alert" className="storage-warning">{storageIssue}</div>}
    {children}
  </StudyContext.Provider>;
}
