import { Fragment, useEffect, useRef, useState } from 'react';
import { BookmarkPlus, Check, Ear, Eye, EyeOff, Square, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { lessonData } from '../data/lessonData';
import { earTraining } from '../data/earTraining';
import { wordPages } from '../data/lessonWords';
import wordCues from '../data/wordCues.json';
import { LessonPlate } from './LessonPlate';
import '../styles/lessons.css';

function beats(text:string, active:number) {
  const parts = text.match(/[ぁ-ゔー][ゃゅょぁぃぅぇぉ]?/g) ?? [text];
  return parts.map((part,i) => <Fragment key={i}>
    {i > 0 && '・'}<span data-now={i === active}>{part}</span>
  </Fragment>);
}

export function LessonWords({ number, compact = false, focusKana }: { number:number; compact?:boolean; focusKana?:string }) {
  const {profile, enqueueCardToFSRS} = useStudy();
  const {words: list, lead, variation, listening, contrast} = wordPages[number-1];
  const words = focusKana ? [...list].sort(([a,r],[b,s]) =>
    Number(b===focusKana||s.includes(focusKana))-Number(a===focusKana||r.includes(focusKana))) : list;
  const lesson = lessonData[number-1];
  const [ear, kana] = earTraining[number-1];
  const [active, select] = useState(0);
  const [playing, play] = useState(-1);
  const [beat, mark] = useState(-1);
  const [covered, cover] = useState(false);
  const [revealed, reveal] = useState<number[]>([]);
  const [slow, slowDown] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const follow = useRef(false);
  useEffect(() => {
    const release = () => {follow.current=false;};
    window.addEventListener('wheel', release, {passive:true});
    window.addEventListener('touchmove', release, {passive:true});
    return () => {
      window.removeEventListener('wheel', release);
      window.removeEventListener('touchmove', release);
      stopJapaneseSpeech();
    };
  }, []);
  function hear(index:number, all=false) {
    if (index===0 && all) follow.current=true;
    if (all && follow.current) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      listRef.current?.children[index]?.scrollIntoView({block:'nearest', behavior:reduce?'instant':'smooth'});
    }
    const finish=()=>play(-1);
    select(index);
    const reading = words[index][1];
    const starts = wordCues[reading as keyof typeof wordCues] ?? [0];
    speakJapanese(reading, {
      rate:slow?.75:1, onCancel:finish, onError:finish,
      cues:number<=15 ? {starts, mark} : undefined,
      onEnd:()=>all && index+1 < words.length ? hear(index+1, true) : finish(),
    });
    play(index);
  }
  const sentences: [string,string,string][] = [];
  if (variation) sentences.push([lesson.pieces.join(''), ...variation]);
  if (ear !== lesson.model && !sentences.some(([text])=>text===ear) && !words.some(([word])=>word===ear)) {
    sentences.push([ear,kana,listening]);
  }
  return <div className="word-study">
    {!compact && <div className="word-intro">
      <LessonPlate number={number}/>
      <div><h2>本课词语</h2><p>{lead}</p></div>
    </div>}
    <div className="word-tools">
      <button className="text-link" onClick={()=>playing>=0 ? stopJapaneseSpeech() : hear(0,true)}>
        {playing>=0 ? <><Square/>停止</> : <><Ear/>连听 {words.length} 个词</>}
      </button>
      <button className="text-link" aria-pressed={slow} onClick={()=>{stopJapaneseSpeech();slowDown(!slow);}}>慢速</button>
      <button className="text-link" aria-pressed={covered} onClick={()=>{cover(!covered);reveal([]);}}>
        {covered ? <><Eye/>显示词义</> : <><EyeOff/>遮住词义</>}
      </button>
    </div>
    <ul className="word-list" ref={listRef}>
      {words.map(([word,reading,meaning,note],i)=>{
        const key = 'kana-'+word;
        const saved = !!profile.fsrsCards[key];
        const masked = covered && !revealed.includes(i);
        return <li key={word} data-active={active===i} data-playing={playing===i}>
          <button className="word-sound" aria-label={(playing===i?'停止：':'听读：')+word} onClick={()=>playing===i ? stopJapaneseSpeech() : hear(i)}>
            {playing===i ? <Square/> : <Volume2/>}<span lang="ja"><b>{word}</b>
              <small>{number<=15 ? beats(reading, playing===i ? beat : -1) : reading}</small>
            </span>
          </button>
          {masked ? <button className="show-gloss" onClick={()=>reveal([...revealed,i])}>揭开词义</button> :
            <div className="word-note"><strong>{meaning}</strong><p>{note}</p></div>}
          <button className="word-save" aria-label={word+(saved?'已加入复习':'加入复习')} disabled={saved}
            title={saved?'已加入复习':'加入复习'} onClick={()=>enqueueCardToFSRS(key,{word,reading,meaning,example:'',translation:''})}>
            {saved ? <Check/> : <BookmarkPlus/>}
          </button>
        </li>;
      })}
    </ul>
    {contrast && <div className="word-contrast">
      <h3>比一比</h3>
      {contrast.map(([word,reading,note])=>
        <button key={word} onClick={()=>speakJapanese(reading,{rate:slow?.75:1})}>
          <Volume2/><b lang="ja">{word}</b>{!covered && <span>{note}</span>}
        </button>)}
    </div>}
    {sentences.length>0 && <div className="word-variations">
      <h3>连起来读</h3>
      {sentences.map(([text,reading,meaning])=><button key={text} onClick={()=>speakJapanese(text===ear?ear:reading,{rate:slow?.75:1})}>
        <Volume2/><span><b lang="ja">{text}</b><small lang="ja">{reading}</small>{!covered&&<span>{meaning}</span>}</span>
      </button>)}
    </div>}
  </div>;
}
