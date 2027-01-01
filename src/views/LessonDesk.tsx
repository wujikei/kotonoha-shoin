import { lazy, Suspense, useEffect, useEffectEvent, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronLeft, Headphones, Mic, RotateCcw, Square, Volume2, X } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { VoiceNotebook, type Phase } from '../components/japanese/VoiceNotebook';
import { Dialog } from '../components/ui/Dialog';
import type { InkLine } from '../lib/penGuide';
import { StrokeFigure } from '../components/japanese/StrokeFigure';
import { speakJapanese, stopJapaneseSpeech, playTactileSound } from '../lib/audio';
import clips from '../data/lessonClips.json';
import cues from '../data/lessonsCues.json';
import { segments } from '../data/sentenceParts';
import { shuffle } from '../lib/quiz';
import { chapterOf, modules, syllabus } from '../data/syllabus';
import { lessonData, type Lesson } from '../data/lessonData';
import { LessonPlate } from './LessonPlate';
import { LessonWords } from './LessonWords';
import { soundChoice, tileVoice } from '../data/lessonChoice';
import { SEION_KANA } from '../data/kanaData';

const BrushRoom=lazy(()=>import('../components/japanese/BrushRoom').then(m=>({default:m.BrushRoom})));
const names = ['认一认', '学词语', '跟着读', '辨一辨', '选一选', '排一排'];

function WriteKana({char,paths,romaji,kata}:{char:string;paths:string[];romaji:string;kata:string}){
  const [open,show]=useState(false);
  const [lines,change]=useState<InkLine[]>([]);
  return <div className="write-kana">
    <button className="text-link" onClick={()=>show(true)}>写一遍「{char}」</button>
    <a className="text-link" href={'#kana/'+romaji+'/kata'}>片假名 {kata}<ArrowRight/></a>
    {open&&<Suspense fallback={<span role="status">正在铺纸…</span>}>
      <BrushRoom char={char} paths={paths} lines={lines} guide change={change} close={()=>show(false)}/>
    </Suspense>}
  </div>;
}

function StudyTiles({ lesson, number }: { lesson: Lesson; number: number }) {
  const [active, select] = useState(0);
  const [char, , note] = lesson.tiles[active];
  const kana = number <= 10 ? SEION_KANA.find(k => k.hiragana === char) : undefined;
  function say(i: number) {
    const value = lesson.tiles[i][0];
    select(i);
    speakJapanese(tileVoice(number, value), { rate: 0.85 });
  }
  return <>
    <p className="lesson-tip">{lesson.tip}</p>
    <div className={lesson.tiles.some(([w]) => w.length > 2) ? 'sound-tiles long-tiles' : 'sound-tiles'}>
      {lesson.tiles.map(([word, label], i) => <button lang="ja" key={word} aria-pressed={active === i}
        onClick={() => say(i)}>
        <strong>{word}</strong><span>{label}</span>
      </button>)}
    </div>
    <div className="tile-notes" key={char}>
      {kana ? <StrokeFigure char={char} paths={kana.strokesHira} /> : <LessonPlate number={number} />}
      <div>
        <button className="say-word" onClick={() => say(active)}><span lang="ja">{char}</span><Volume2 /></button>
        <p>{note}</p>
        {kana&&<WriteKana char={char} paths={kana.strokesHira} romaji={kana.romaji} kata={kana.katakana}/>}
      </div>
    </div>
  </>;
}

function RepeatLesson({lesson,close}:{lesson:Lesson;close:()=>void}) {
  const [phase,setPhase] = useState<Phase>('idle');
  const [progress,advance] = useState(0);
  const [rate,speed] = useState(1);
  const stop = () => {stopJapaneseSpeech();advance(0);};
  function play() {
    speakJapanese(lesson.reading,{rate,onProgress:advance,onEnd:()=>advance(0)});
  }
  return <Dialog className="lesson-record" title="跟读对照" close={()=>{stop();close();}}>
    <div className="repeat-page">
      <div className="repeat-model">
        <div><p lang="ja">{lesson.model}</p>
          {lesson.reading!==lesson.model&&<span lang="ja">{lesson.reading}</span>}</div>
        <div className="choices">{[1,.72].map(v=><button key={v} disabled={phase!=='idle'}
        onClick={()=>{stop();speed(v);}} aria-pressed={rate===v}>{v===1?'原速':'慢速'}</button>)}</div>
      </div>
      <VoiceNotebook line={{id:'lesson',plainText:lesson.reading}} rate={rate} progress={progress}
        play={play} stop={stop} phase={phase} setPhase={setPhase}/>
    </div>
  </Dialog>;
}

function Model({ lesson, number }: { lesson: Lesson; number: number }) {
  const [mark, highlight] = useState(-1);
  const [record,open] = useState(false);
  const [playing, play] = useState(0);
  const parts = segments(number,lesson.reading);
  const starts = cues[lesson.reading as keyof typeof cues];
  const beats = number <= 15;
  const [solo,setSolo] = useState(-1);
  const joined = (i:number) => ['停顿','延长'].includes(parts[i].meaning);
  function isolate(i:number) {
    stopJapaneseSpeech();
    if (solo===i) return;
    if (beats && joined(i)) {
      listen(.72);
      return;
    }
    const finish=()=>{setSolo(-1);highlight(-1);};
    setSolo(i);
    highlight(i);
    const excerpt = beats ? undefined : clips[lesson.reading as keyof typeof clips][i];
    speakJapanese(parts[i].reading === 'を' ? 'お' : parts[i].reading,{excerpt,onEnd:finish,onCancel:finish});
  }
  function listen(rate: number) {
    stopJapaneseSpeech();
    if (playing===rate) return;
    play(rate);
    speakJapanese(lesson.reading, {
      rate, onCancel:()=>play(0), onEnd:()=>play(0),
      cues:{starts, mark:highlight},
    });
  }
  const [reveal, setReveal] = useState(false);
  const { profile, enqueueCardToFSRS } = useStudy();
  const id = 'lesson-' + number;
  const saved = Boolean(profile.savedWords[id]);
  return <div className="model-layout">
    <div className="model-sheet" data-long={lesson.model.length > 20}>
      <LessonPlate number={number} />
      <div>
        <p lang="ja" className={lesson.model.length >= 10 ? 'sentence' : ''}>
          {beats ? lesson.model : parts.map(({surface}, i) =>
            <span key={i} data-now={mark === i}>{surface}</span>)}
        </p>
        {lesson.reading!==lesson.model&&<span lang="ja">{lesson.reading}</span>}
        <div className="flex gap-3 flex-wrap">
          {[1, 0.72].map(rate => <button key={rate} className="text-link" onClick={() => listen(rate)}>
            {playing===rate ? <><Square />停止</> : <><Volume2 />{rate === 1 ? '听示范' : '慢速'}</>}
          </button>)}
        </div>
      </div>
    </div>
    <div className="hear-tools">
      <span>{beats ? parts.some((_,i)=>joined(i)) ? '点听单拍，停顿和长音随词听' : '点假名听单拍' : '点词组，重听这一段'}</span>
      <button className="text-link" onClick={()=>{stopJapaneseSpeech();open(true);}}><Mic/>录下自己的读法</button>
    </div>
    <div className="hear-parts" data-beats={beats} role="group" aria-label={beats?'音拍':'句子结构'}>
      {parts.map((part,i) => <button key={i} type="button" aria-pressed={solo===i} data-now={mark===i}
        aria-label={(beats&&joined(i)?'慢听整词：':'听：')+part.surface+'，'+part.meaning}
        onClick={()=>isolate(i)} style={{animationDelay:i*40+'ms'}}>
        <span lang="ja">{part.surface}</span><small>{part.meaning}</small>
      </button>)}
    </div>
    {record&&<RepeatLesson lesson={lesson} close={()=>open(false)}/>}
    <button className="model-gloss" onClick={() => setReveal(!reveal)} aria-expanded={reveal}>
      {reveal ? lesson.meaning : '想一想，再点开中文意思'}<ChevronLeft/>
    </button>
    <p className="lesson-tip">{lesson.explain}</p>
    <button className="text-link" disabled={saved} onClick={() => enqueueCardToFSRS(id, {
      word: lesson.model, reading: lesson.reading, meaning: lesson.meaning, example: lesson.model, translation: lesson.explain,
    })}>{saved ? <><Check />已加入复习</> : '＋ 放入单词复习'}</button>
  </div>;
}

function Question({ number, quiz, pass }: { number:number; quiz: Lesson['quiz'][number]; pass: () => void }) {
  const [prompt, answer, b, c, reason, clue] = quiz;
  const [options] = useState(() => shuffle([answer, b, c]));
  const [pick, choose] = useState('');
  const { profile } = useStudy();
  const [retry, remember] = useState('');
  const [playing, play] = useState('');
  const correct = pick === answer;
  const replay = clue ? {voice:clue[1] ?? lessonData[number-1].reading, note:clue[0]} : soundChoice(number, pick);
  function listen(voice:string) {
    stopJapaneseSpeech();
    if (playing === voice) return;
    const finish=()=>play('');
    speakJapanese(voice, {rate:.85, onEnd:finish, onCancel:finish, onError:finish});
    play(voice);
  }
  function example(title:string, voice:string, tag?:string) {
    return <button onClick={()=>listen(voice)} aria-pressed={playing===voice}>
      {playing===voice ? <Square/> : <Volume2/>}
      <b lang={clue?'zh-CN':'ja'}>{title}</b>{tag && <small>{tag}</small>}
    </button>;
  }
  const previous = correct && retry && !clue ? soundChoice(number, retry) : undefined;
  return <div className="mini-check">
    <h2>{prompt}</h2>
    <div className="check-options">{options.map((option,i) =>
      <button key={option} disabled={correct} data-result={option !== pick ? '' : correct ? 'right' : 'wrong'}
        onClick={() => {
          stopJapaneseSpeech();
          choose(option);
          if (option === answer) pass();
          else {
            remember(option);
            playTactileSound('soft-error', profile.soundEnabled);
          }
        }}>
        <small>{'ABC'[i]}</small>{option}
        {option === pick && (correct ? <Check /> : <X />)}
      </button>)}
    </div>
    <p role="status" className="lesson-tip">{pick && <>
      <b>{correct ? '答对了。' : '再试一次。'}</b>
      {correct ? reason : clue ? clue[0] : <>「<span lang="ja">{pick}</span>」：{replay?.note}</>}
    </>}</p>
    {pick && replay && <div className="check-echo">
      {previous && example(retry, previous.voice, '刚才选的')}
      {example(clue ? '再听一次' : pick, replay.voice, previous ? '本题答案' : undefined)}
    </div>}
  </div>;
}

function Assemble({ lesson, pass }: { lesson: Lesson; pass: () => void }) {
  const [options] = useState(() => {
    const mixed = shuffle(lesson.pieces);
    return mixed.every((s, i) => s === lesson.pieces[i]) ? mixed.reverse() : mixed;
  });
  const [used, setUsed] = useState<number[]>([]);
  const { profile } = useStudy();
  const full = used.length === options.length;
  const error = used.findIndex((n,i) => options[n] !== lesson.pieces[i]);
  const correct = full && error < 0;
  const select = (i: number) => {
    const result = [...used, i];
    setUsed(result);
    if (result.length !== options.length) return;
    if (result.every((n,j) => options[n] === lesson.pieces[j])) pass();
    else playTactileSound('soft-error', profile.soundEnabled);
  };
  return <div className="mini-check puzzle">
    <h2>{lesson.task}</h2>
    <div className="tile-tray" aria-label="已排好的片段">
      {used.map((n, i) => <button key={n} disabled={correct} onClick={() => setUsed(used.filter(v => v !== n))}
        data-result={correct ? 'right' : full && error === i ? 'wrong' : ''}>{options[n]}</button>)}
      {options.slice(used.length).map((_,i) => <i key={i} />)}
    </div>
    <div className="puzzle-pieces">{options.map((text,i) => <button key={i} disabled={used.includes(i)} onClick={() => select(i)}>{text}</button>)}</div>
    <p role="status" className="lesson-tip">
      {correct ? '顺序正确。再大声读一遍吧。' : full ? '从第 ' + (error + 1) + ' 块开始想一想。点上方的词可以取回。' : '点下方的词放入横线，再点一次可以取回。'}
    </p>
    {!correct && <button className="text-link" onClick={() => setUsed([])}><RotateCcw />重新排列</button>}
  </div>;
}

export function LessonDesk({ number }: { number: number }) {
  const { profile, setLesson, finishLesson } = useStudy();
  const lesson = lessonData[number - 1];
  // Keep the five stored checkpoints: older learners visit the word sheet before resuming their exact question.
  const [step, move] = useState(Math.min(4, profile.lessonSteps[number] ?? 0));
  const [words, showWords] = useState(step > 0 && !profile.wordLessons.includes(number));
  const [peek, setPeek] = useState(false);
  const stage = words ? 1 : step ? step+1 : 0;
  const [passed, setPassed] = useState(false);
  const [title] = syllabus[number - 1];
  const chapter = chapterOf(number);
  const chapterDone = !modules[chapter] || modules[chapter].start === number + 1;
  const next = syllabus[number] ? number + 1 : 1;
  const needsAnswer = !words && step >= 2;
  const remember = useEffectEvent(setLesson);
  useEffect(() => {
    if (step < 5) remember(number, step, step > 0 && !words);
    window.scrollTo({ top: 0, behavior: 'instant' });
    return stopJapaneseSpeech;
  }, [step, words, number]);
  const pass = () => { playTactileSound('correct', profile.soundEnabled); setPassed(true); };
  const update = (index: number) => {
    if (index === names.length) finishLesson(number, next);
    setPassed(false);
    showWords(index === 1);
    move(index < 2 ? index : index-1);
  };
  return <div className="content-rail lesson-desk">
    <div className="desk-bar">
      <a href={'#learn/chapter/' + chapter} className="text-link"><ChevronLeft />课程目录</a>
      <span>第 {number} 课 / 共 {syllabus.length} 课</span>
    </div>
    <div className="desk-grid">
      <header>
        <div className="lesson-kicker"><i />第 {number} 课</div>
        <h1>{title}</h1>
        <ol>{names.map((name,i) => <li key={name}><button disabled={stage <= i} aria-current={stage === i ? 'step' : undefined}
          onClick={() => update(i)}><span>{stage > i ? <Check /> : i + 1}</span>{name}</button></li>)}</ol>
      </header>
      <section className="lesson-sheet">
        <div key={stage} className="lesson-stage">
          {step === 0 && <StudyTiles lesson={lesson} number={number} />}
          {words && <LessonWords number={number}/>}
          {stage === 2 && <Model lesson={lesson} number={number} />}
          {(stage === 3 || stage === 4) && <Question number={number} quiz={lesson.quiz[step - 2]} pass={pass} />}
          {stage === 5 && <Assemble lesson={lesson} pass={pass} />}
          {needsAnswer && step<5 && <button className="text-link word-lookup" aria-haspopup="dialog"
            onClick={()=>{stopJapaneseSpeech();setPeek(true);}}><BookOpen/>翻看本课词语</button>}
          {peek && <Dialog title="本课词语" className="word-dialog" close={()=>setPeek(false)}><LessonWords number={number} compact/></Dialog>}
          {step === 5 && <div className="course-done">
            <div className="hanko-seal">済</div>
            <h2>第 {number} 课完成</h2>
            <button className="say-word" onClick={() => speakJapanese(lesson.reading)}>
              <span lang="ja">{lesson.model}</span><Volume2 /></button>
            <p>{lesson.meaning}</p>
            <a href={'#learn/echo/'+number} className="text-link"><BookOpen/>课外一句 · 换个场景听<ArrowRight/></a>
            {chapterDone && <a href={'#learn/listen/' + chapter} className="text-link"><Headphones />本章听辨 · 5 题</a>}
            {syllabus[number]
              ? <a className="primary-action" href={'#learn/' + next}>下一课 · {syllabus[number][0]}<ArrowRight /></a>
              : <a className="primary-action" href="#reading/book/e-momotaro/2"><BookOpen />对照绘本读《桃太郎》</a>}
            <button className="text-link" onClick={() => update(0)}><RotateCcw />重温本课</button>
          </div>}
        </div>
        {step < 5 && <div className="lesson-actions" role="group" aria-label="课内导航">
          {stage ? <button className="text-link" onClick={() => update(stage - 1)}><ArrowLeft />上一步</button>
            : <span>第 1 / {names.length} 步</span>}
          <button className="primary-action" disabled={needsAnswer && !passed}
            onClick={() => update(words ? step+1 : stage+1)}>{stage === 5 ? '完成本课' : words&&step>1 ? '回到'+names[step+1] : '下一步'}<ArrowRight /></button>
        </div>}
      </section>
    </div>
  </div>;
}
