import { useEffect, useState } from 'react';
import { ArrowUpRight, Play, Square, Volume2 } from 'lucide-react';
import { Dialog } from '../components/ui/Dialog';
import { pairing, type Story, type StoryId } from '../data/lantern';
import { parallels } from '../data/parallels';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import '../styles/diptych.css';

type Props = {
  id:StoryId;
  scene:number;
  story:Story;
  speed:number;
  jump:(index:number)=>void;
  close:()=>void;
};

export default function StoryPairs({id,scene,story,speed,jump,close}:Props){
  const pairs=parallels[id];
  const [pick,choose]=useState(()=>Math.max(0,pairs.findIndex(p=>p.sides.some(([s])=>s===scene+1))));
  const [playing,play]=useState<number>();
  const [both,chain]=useState(false);
  const [revealed,reveal]=useState(false);
  const [failed,warn]=useState(false);
  const {sides,clue,note}=pairs[pick];
  useEffect(()=>stopJapaneseSpeech,[]);
  function stop(){
    play(undefined);
    chain(false);
  }
  function listen(i:number,again=false){
    const [s,l]=sides[i];
    const {start,end}=story.cues[story.first[s-1]+l-1];
    warn(false);
    speakJapanese(story.scenes[s-1].parts[l-1].text,{
      excerpt:story.tracks[s-1].voice, interval:[start,end],rate:speed,
      onCancel:stop,
      onError:()=>{stop();warn(true);},
      onEnd:()=>again?listen(1):stop(),
    });
    play(i);
  }
  return <Dialog title={id==='yamanashi'?'对读 · 两帧蓝色幻灯':'对读 · 雪夜的回声'} close={close} className="story-pairs">
    <div className="diptych-themes">
      {pairs.map(({title},i)=><button key={title} aria-pressed={pick===i} onClick={()=>{
        stopJapaneseSpeech();choose(i);reveal(false);warn(false);
      }}>{title}</button>)}
    </div>
    <div className="diptych-content" key={pick}>
      <div className="diptych-spread">
        {sides.map(([s,l,word],i)=>{
          const chapter=story.scenes[s-1];
          const {text,translation}=chapter.parts[l-1];
          const {preview}=pairing(chapter.picture);
          const n=text.indexOf(word);
          const label=id==='yamanashi'?(i===0?'五月':'十二月'):'第 '+s+' 幕';
          return <section key={l+'-'+s} className={playing===i?'sounding':''}>
            <figure data-plate={chapter.picture}>
              <img src={preview} alt={chapter.art} style={{objectPosition:'50% '+chapter.focus+'%'}}/>
              <figcaption>{label}</figcaption>
            </figure>
            <div>
              <p lang="ja">{text.slice(0,n)}<mark>{word}</mark>{text.slice(n+word.length)}</p>
              {revealed&&<p className="diptych-meaning">{translation}</p>}
              <footer>
                <button aria-label={(playing===i?'停止':'听')+' · '+label+' · '+word}
                  onClick={()=>playing===i?stopJapaneseSpeech():listen(i)}>
                  {playing===i?<Square/>:<Volume2/>}听原句
                </button>
                <button onClick={()=>jump(story.first[s-1]+l-1)}>看上下文<ArrowUpRight/></button>
              </footer>
            </div>
          </section>;
        })}
      </div>
      <div className="diptych-thought">
        <button className="primary-action" onClick={()=>{
          if(both)stopJapaneseSpeech();
          else {listen(0,true);chain(true);}
        }}>{both?<><Square/>停下</>:<><Play/>连听两句</>}</button>
        <h3>{clue}</h3>
        <button className="text-link" aria-expanded={revealed} onClick={()=>reveal(!revealed)}>
          {revealed?'收起译注':'看译文与解读'}
        </button>
      </div>
      {revealed&&<p className="diptych-answer">{note}</p>}
      {failed&&<p role="alert">暂时没能播放，再试一次。</p>}
    </div>
  </Dialog>;
}
