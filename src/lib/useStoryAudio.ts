import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { stopJapaneseSpeech } from './audio';
import { pocket } from './pocket';
import type { Story } from '../data/lantern';

export function useStoryAudio(initial:number,{cues,tracks}:Story){
  const audio=useRef<HTMLAudioElement>(null);
  const position=useRef(initial);
  const [index,setIndex]=useState(initial);
  const [playing,play]=useState(false);
  const [speed,changeSpeed]=useState(1);
  const [loop,repeat]=useState(false);
  const [error,warn]=useState(false);
  const current=cues[index];

  function pause(){
    audio.current?.pause();
    play(false);
  }
  function choose(next:number){
    position.current=next;
    setIndex(next);
  }
  function go(next:number,resume=playing,keepTime=false){
    const el=audio.current;
    if(!el||!cues[next])return;
    stopJapaneseSpeech();
    choose(next);
    warn(false);
    const {start,scene}=cues[next];
    const src='/voices/'+tracks[scene].voice+(pocket?'.flac':'.wav');
    if(el.getAttribute('src')!==src||el.error){
      el.src=src;
      el.load();
    }
    if(!keepTime||el.ended)el.currentTime=start/1000;
    el.playbackRate=speed;
    if(!resume){pause();return;}
    play(true);
    el.play().catch(e=>{
      if(e.name!=='AbortError'&&audio.current===el&&el.getAttribute('src')===src){
        play(false);
        warn(true);
      }
    });
  }
  function rate(value:number){
    changeSpeed(value);
    if(audio.current)audio.current.playbackRate=value;
  }
  function ended(){
    const n=position.current;
    if(loop)go(n,true);
    else if(cues[n+1])go(n+1,true);
    else pause();
  }
  // Frames keep the cut precise; media events still fire if a WebView suspends painting.
  const follow=useEffectEvent(()=>{
    const el=audio.current;
    if(!el||el.paused||el.seeking||el.readyState<2)return;
    const ms=el.currentTime*1000;
    const n=position.current;
    if(ms<cues[n].end)return;
    if(loop){
      el.currentTime=cues[n].start/1000;
      return;
    }
    let to=n;
    while(cues[to+1]?.scene===cues[n].scene&&ms>=cues[to+1].start)to++;
    if(to!==n)choose(to);
  });
  useEffect(()=>{
    if(!playing)return;
    const el=audio.current!;
    function update(){follow();}
    function tick(){update();id=requestAnimationFrame(tick);}
    let id=requestAnimationFrame(tick);
    el.addEventListener('timeupdate',update);
    el.addEventListener('seeked',update);
    return ()=>{
      cancelAnimationFrame(id);
      el.removeEventListener('timeupdate',update);
      el.removeEventListener('seeked',update);
    };
  },[playing]);
  useEffect(()=>{
    const el=audio.current!;
    const hide=()=>{if(document.hidden)pause();};
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      document.removeEventListener('visibilitychange',hide);
      el.pause();
      stopJapaneseSpeech();
    };
  },[]);

  return {audio,index,current,playing,go,pause,speed,rate,loop,repeat,error,ended,
    toggle:()=>playing?pause():go(index,true,!!audio.current?.getAttribute('src')&&!error)};
}
