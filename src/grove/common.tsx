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

export function Ruby({line,highlight}:{line:string;highlight?:string}) {
  const {profile,knownBases}=useStudy();
  const parts=line.split(/([一-龯々]+\[[ぁ-ゖー]+])/);
  const mode=profile.furiganaMode;
  const start=highlight?plain(line).indexOf(highlight):-1;
  return <span lang="ja" className="grove-line">{parts.map((s,i)=>{
    const [base,reading]=i%2?s.slice(0,-1).split('['):[s];
    const offset=start<0?0:plain(parts.slice(0,i).join('')).length;
    const left=Math.max(0,start-offset);
    const right=start+(highlight?.length??0)-offset;
    const text=start>=0&&left<base.length&&right>left?
      <span key={i}>{base.slice(0,left)}<mark>{base.slice(left,right)}</mark>{base.slice(right)}</span>:base;
    if(!reading||mode==='none'||mode==='unknown'&&knownBases.has(base))return text;
    return <ruby key={i} className={mode==='hover'?'furigana-hover':''}>{text}<rt>{reading}</rt></ruby>;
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
