import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, RotateCcw, Square, Volume2, X } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { modules, syllabus } from '../data/syllabus';
import { earTraining } from '../data/earTraining';
import { wordPages } from '../data/lessonWords';
import { Dialog } from '../components/ui/Dialog';
import { LessonWords } from './LessonWords';
import { shuffle } from '../lib/quiz';
import { playTactileSound, speakJapanese, stopJapaneseSpeech } from '../lib/audio';

function round(ids: number[]) {
  return shuffle(ids).map(id => ({ id, options: shuffle(earTraining[id].slice(3,6)) }));
}

export function ListeningDesk({chapter}: {chapter: number}) {
  const { profile, recordListening } = useStudy();
  const group = modules[chapter - 1];
  const ids = Array.from({length:5},(_,i) => group.start - 1 + i);
  const [prepare, setPrepare] = useState(() => !ids.every(id=>profile.wordLessons.includes(id+1)));
  const [review, setReview] = useState(0);
  const [queue, setQueue] = useState(() => round(ids));
  const [answers, setAnswers] = useState<string[]>([]);
  const [missed, setMissed] = useState<number[]>([]);
  const [index, move] = useState(0);
  const [playing, setPlaying] = useState(0);
  const [heard, setHeard] = useState(false);
  const start = useRef<HTMLButtonElement>(null);
  const q = queue[index];
  const [line, reading, prompt, answer, , , reason] = earTraining[q?.id ?? queue[0].id];
  const picked = answers[index];
  const count = queue.length;
  const score = count - missed.length;
  useEffect(()=>stopJapaneseSpeech, []);
  function switchMode() {
    stopJapaneseSpeech();
    setPrepare(!prepare);
    window.scrollTo({top:0,behavior:'instant'});
  }
  function play(text: string, rate = 1) {
    stopJapaneseSpeech();
    setPlaying(rate);
    const end = () => setPlaying(0);
    speakJapanese(text, { rate, onStart: () => setHeard(true), onEnd: end, onCancel: end, onError: end });
  }
  function choose(option: string) {
    if (picked || !heard) return;
    stopJapaneseSpeech();
    const correct = option === answer;
    setAnswers([...answers, option]);
    if (!correct) setMissed([...missed, q.id]);
    playTactileSound(correct ? 'correct' : 'soft-error', profile.soundEnabled);
    if (index === count-1 && count === 5) recordListening(chapter,score - (correct ? 0 : 1));
  }
  function next() {
    stopJapaneseSpeech();
    setHeard(false);
    move(index+1);
    const following = queue[index+1];
    if (following) {
      start.current?.focus({preventScroll:true});
      play(earTraining[following.id][0]);
    }
    window.scrollTo({top:0, behavior:'instant'});
  }
  function retry(items: number[]) {
    const list = round(items);
    setMissed([]);
    setAnswers([]);
    setQueue(list);
    move(0);
    setHeard(false);
    play(earTraining[list[0].id][0]);
    window.scrollTo({top:0, behavior:'instant'});
  }
  return <div className="content-rail lesson-desk">
    <div className="desk-bar">
      <a href={'#learn/chapter/'+chapter} className="text-link"><ChevronLeft />{group.title}</a>
      {prepare ? <span>本章听辨 · 听前预习</span> :
        <span>{count===5 ? '本章听辨' : '错题再听'} · {Math.min(index+1,count)} / {count}</span>}
    </div>
    <div className="desk-grid ear-desk">
      <header><div className="lesson-kicker"><i />第 {chapter} 章</div>
        <h1>{group.title}</h1>
        {!prepare && <div className="ear-progress">{queue.map(({id},i) => <i key={id}
          data-state={!answers[i]? i===index ? 'current' : '' : answers[i]===earTraining[id][3]?'right':'miss'}/>)}</div>
        }
      </header>
      <section className="lesson-sheet">
        {prepare ? <>
          <div className="lesson-stage ear-preview">
            <h2>先听懂，再辨认</h2>
            <p className="lesson-tip">先按课序看一遍中文、听原声。进入听辨后，例句会打乱顺序。</p>
            {ids.map(id=>{
              const [text,kana]=earTraining[id];
              return <div className="ear-line" key={id}>
                <button className="word-sound" onClick={()=>speakJapanese(text)} aria-label={'听读：'+text}>
                  <Volume2/><span><b lang="ja">{text}</b><small lang="ja">{kana}</small>{wordPages[id].listening}</span>
                </button>
                <button className="text-link" onClick={()=>{stopJapaneseSpeech();setReview(id+1);}}>第 {id+1} 课词语</button>
              </div>;
            })}
            {review>0 && <Dialog title={'第 '+review+' 课词语'} className="word-dialog" close={()=>setReview(0)}>
              <LessonWords number={review} compact/>
            </Dialog>}
          </div>
          <div className="lesson-actions">
            <span>预习不计分</span>
            <button className="primary-action" onClick={switchMode}>{index||heard?'继续听辨':'开始听辨'}<ArrowRight/></button>
          </div>
        </> : q ? <>
          <div className="mini-check lesson-stage">
            <h2>{prompt}</h2>
            <div className="ear-play">
              <button ref={start} className="text-link" onClick={()=>playing===1 ? stopJapaneseSpeech() : play(line)}>
                {playing===1 ? <><Square/>停止</> : <><Volume2/>{heard?'再听一遍':'播放录音'}</>}
              </button>
              <button className="text-link" onClick={()=>playing===.72 ? stopJapaneseSpeech() : play(line,.72)}>
                {playing===.72 ? <><Square/>停止</> : '慢速'}
              </button>
            </div>
            <div key={q.id} className="check-options">{q.options.map((option,i) => {
              const state = !picked ? '' : option===answer ? 'right' : option===picked ? 'wrong' : '';
              return <button key={option} disabled={!heard || !!picked} data-result={state} onClick={() => choose(option)}>
                <small>{'ABC'[i]}</small>{option}{state==='right'?<Check/>:state==='wrong'?<X/>:null}
              </button>;
            })}</div>
            <div role="status">
              {picked && <div className="ear-cue">
                <p lang="ja">{line}</p>{line!==reading && <small lang="ja">{reading}</small>}
                <p className="lesson-tip"><b>{picked===answer?'答对了。':'正确答案是“'+answer+'”。'}</b>{reason}</p>
              </div>}
            </div>
          </div>
          <div className="lesson-actions">
            {picked ? <a href={'#learn/'+(q.id+1)} className="text-link">回看第 {q.id+1} 课</a> :
              <button className="text-link" onClick={switchMode}>听前预习</button>}
            <button className="primary-action" disabled={!picked} onClick={next}>{index===count-1?'看结果':'下一题'}<ArrowRight/></button>
          </div>
        </> : <div className="lesson-stage course-done ear-result" aria-live="polite">
          <h2>听对了 {score} / {count} 题</h2>
          {missed.map(i => <a key={i} href={'#learn/'+(i+1)}>{syllabus[i][0]}<span lang="ja">{earTraining[i][0]}</span><ArrowRight/></a>)}
          {missed.length > 0 ? <button className="primary-action" onClick={()=>retry(missed)}><RotateCcw/>再听错过的 {missed.length} 题</button>
            : modules[chapter] ? <a className="primary-action" href={'#learn/'+modules[chapter].start}>下一章 · {modules[chapter].title}<ArrowRight/></a>
            : <a className="primary-action" href="#reading/book/e-momotaro/2">读绘本《桃太郎》<ArrowRight/></a>}
          {missed.length < 5 && <button className="text-link" onClick={()=>retry(ids)}>重听全章</button>}
        </div>}
      </section>
    </div>
  </div>;
}
