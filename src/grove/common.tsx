import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LoaderCircle, Square, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { sections } from '../data/navigation';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { plain } from './text';
import { groveRecording } from './speech';
import './shared.css';

export function GroveNav({active,children}:{active:'tree'|'path'|'scene'; children?:ReactNode}){
  return <div className="grove-nav">
    <nav aria-label="进阶探索">{(['tree','path','scene'] as const).map(k=>
      <a href={'#'+k} key={k} aria-current={active===k?'page':undefined}>{sections[k]}</a>)}</nav>
    {children}
  </div>;
}

export function Ruby({line}:{line:string}) {
  const {profile,knownBases}=useStudy();
  const parts=line.split(/([一-龯々]+\[[ぁ-ゖー]+])/);
  const mode=profile.furiganaMode;
  return <span lang="ja" className="grove-line">{parts.map((s,i)=>{
    if(!(i%2))return s;
    const [base,reading]=s.slice(0,-1).split('[');
    if(mode==='none'|| mode==='unknown' && knownBases.has(base))return base;
    return <ruby key={i} className={mode==='hover'?'furigana-hover':''}>{base}<rt>{reading}</rt></ruby>;
  })}</span>;
}

export function Listen({line,rate=1,label='播放',compact=false,recording,interval,after}:{
  line:string;rate?:number;label?:string;compact?:boolean;recording?:string;interval?:[number,number];after?:()=>void;
}){
  const [state,set]=useState<'off'|'waiting'|'playing'>('off');
  const active=useRef(false);
  useEffect(()=>()=>{if(active.current)stopJapaneseSpeech();},[line]);
  function play(){
    if(active.current){stopJapaneseSpeech();return;}
    function end(){active.current=false; set('off');}
    active.current=true;
    set('waiting');
    const text=plain(line);
    speakJapanese(text,{rate,interval,recording:recording??groveRecording(text),onStart:()=>set('playing'),onEnd:()=>{end();after?.();},onCancel:end,onError:end});
  }
  const Icon=state==='off'?Volume2:state==='waiting'?LoaderCircle:Square;
  const name=state==='off'?label:'停止播放';
  return <button className={'grove-sound '+state+(compact?' compact':'')} aria-label={name} onClick={play}>
    <Icon size={17}/>{!compact && name}
  </button>;
}
