import { useState } from 'react';
import { Check, LoaderCircle, Plus, Sprout, Square, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { Listen } from './common';
import { plain } from './text';
import { studyKey } from './studySeed';
import type { Primer } from './course';
import type { Passage, WordNote } from './passages';
import './primers.css';

type Entry = Primer | WordNote;

function WordList({words,selected,select,rate=1}:{
  words:Entry[]; selected:number; select:(index:number)=>void; rate?:number;
}){
  const [playing,play]=useState(-1);
  const [waiting,wait]=useState(false);
  const [unavailable,fail]=useState(false);
  function sound(i:number){
    stopJapaneseSpeech();
    if(playing===i)return;
    select(i);
    play(i);wait(true);fail(false);
    const done=()=>{play(-1);wait(false);};
    speakJapanese(words[i][1],{rate,onStart:()=>wait(false),onCancel:done,onEnd:done,onError:()=>{done();fail(true);}});
  }
  return <>
    <div className="prep-terms">{words.map(([word,kana,meaning],i)=>{
      const Icon=playing===i?waiting?LoaderCircle:Square:Volume2;
      return <button key={word} onClick={()=>sound(i)} type="button" aria-pressed={selected===i}
        aria-label={playing===i?'停止播放':'听读 '+word}>
        <Icon size={15} className={playing===i&&waiting?'prep-loading':undefined}/>
        <span lang="ja">{word}</span>
        {words[i].length===3&&<><small lang="ja">{word===kana?'':kana}</small><span>{meaning}</span></>}
      </button>;
    })}</div>
    {unavailable&&<p role="status">这段录音没能载入，可以再点一次。</p>}
  </>;
}

function WordActions({entry:[word,reading,meaning],source,id}:{entry:Entry;source?:[string,string];id:string}){
  const {profile,enqueueCardToFSRS}=useStudy();
  const key='primer-'+word+'-'+reading;
  const saved=!!profile.fsrsCards[key];
  return <div className="prep-keep">
    <Listen line={reading} rate={.74} label="慢放"/>
    <button className="grove-link" disabled={saved} onClick={()=>enqueueCardToFSRS(key,{
      word,reading,meaning,example:source?plain(source[0]):'',translation:source?.[1]??'',
    })}>{saved?<><Check/>已加入</>:<><Plus/>加入复习</>}</button>
    <a className="grove-link" href={'#tree/'+encodeURIComponent(word)+'/'+studyKey(id,reading)} aria-label={'在词树里展开'+word}>
      <Sprout/>词树
    </a>
  </div>;
}

export function Preview({words,id}:{words:Primer[];id:string}){
  const [selected,select]=useState(-1);
  return <aside className="prep-preview">
    <h3>先认词</h3>
    <WordList words={words} selected={selected} select={select}/>
    {selected>=0&&<WordActions entry={words[selected]} id={id}/>}
  </aside>;
}

export function Annotation({page,rate,playing,queue}:{
  page:Passage;rate:number;playing:number;queue:(line:number)=>void;
}){
  const [selected,select]=useState(0);
  const entry=page.vocab[selected];
  const [word,reading,meaning,quote,note]=entry;
  const number=page.lines.findIndex(([line])=>plain(line).includes(quote));
  const speaking=playing===number;
  return <section className="prep-note">
    <h3>先认词</h3>
    <WordList words={page.vocab} selected={selected} select={select} rate={rate}/>
    <div className="prep-margin">
      <div aria-live="polite">
        <div className="prep-definition"><b lang="ja">{word}</b>
          {word!==reading&&<small lang="ja">{reading}</small>}<span>{meaning}</span>
        </div>
        <button className="prep-quote" onClick={()=>speaking?stopJapaneseSpeech():queue(number)}
          aria-label={speaking?'停止播放':'回听原句 '+(number+1)}>
          {speaking?<Square size={15}/>:<Volume2 size={16}/>}
          <span lang="ja">{quote}</span>
          <small>第 {number+1} 句</small>
        </button>
        <p>{note}</p>
      </div>
      <WordActions entry={entry} id={page.id} source={page.lines[number]}/>
    </div>
  </section>;
}
