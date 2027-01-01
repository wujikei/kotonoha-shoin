import { useEffect, useState } from 'react';
import { BookmarkPlus, Check, Ear, Eye, EyeOff, Square, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { lessonData } from '../data/lessonData';
import { earTraining } from '../data/earTraining';
import { wordPages } from '../data/lessonWords';
import { LessonPlate } from './LessonPlate';
import '../styles/lessons.css';

function beats(text:string) {
  return text.match(/[ぁ-ゔー][ゃゅょぁぃぅぇぉ]?/g)?.join('・') ?? text;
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
  const [covered, cover] = useState(false);
  const [revealed, reveal] = useState<number[]>([]);
  const [slow, slowDown] = useState(false);
  useEffect(() => stopJapaneseSpeech, []);
  function hear(index:number, all=false) {
    const finish=()=>play(-1);
    select(index);
    speakJapanese(words[index][1], {
      rate:slow?.75:1, onCancel:finish, onError:finish,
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
    <ul className="word-list">
      {words.map(([word,reading,meaning,note],i)=>{
        const key = 'kana-'+word;
        const saved = !!profile.fsrsCards[key];
        const masked = covered && !revealed.includes(i);
        return <li key={word} data-active={active===i} data-playing={playing===i}>
          <button className="word-sound" aria-label={'听读：'+word} onClick={()=>hear(i)}>
            <Volume2/><span lang="ja"><b>{word}</b>
              <small>{number<=15 ? beats(reading) : reading}</small>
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
