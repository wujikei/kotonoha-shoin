import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Captions, Check, ChevronRight, Disc3, Eye, Headphones, Mic, Play, RotateCcw, Sprout, Square, Volume2 } from 'lucide-react';
import { Rehearsal } from '../../components/japanese/Rehearsal';
import { useStudy } from '../../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../../lib/audio';
import waveforms from '../../data/sceneWaves.json';
import { Ruby } from '../common';
import { units } from '../course';
import { groveRecording } from '../speech';
import { phonetics, plain } from '../text';
import { letters, letterURL } from './letters';
import { acts, nextAct, nextKey, openingStill, type Episode, type Turn } from './stage';
import { episodes } from './episodes';
import { Journal } from './Journal';
import { Still } from './Still';
import type { Sequel } from './sequels';

const waves:Record<string,number[]>=waveforms;
function nearby(selector:string,position:ScrollLogicalPosition='nearest'){
  requestAnimationFrame(()=>document.querySelector<HTMLElement>(selector)?.scrollIntoView({block:position}));
}

function Footlights({e}:{e:Episode}) {
  const other=episodes.find(row=>row.id===e.mirror);
  const course=units.find(u=>u.points.some(p=>p[0]===e.point))!;
  const point=course.points.find(p=>p[0]===e.point)!;
  const next=episodes[episodes.indexOf(e)+1];
  const letter=letters.find(l=>l.scene===e.id);
  return <footer className="footlights">
    <div>
      <a href={'#tree/'+encodeURIComponent('w:'+e.seed)}><Sprout size={18}/>展开「{e.seed}」</a>
      <a href={'#path/'+course.level+'/'+e.point}>{course.level} · {point[1]}<ChevronRight size={16}/></a>
    </div>
    {letter&&<a href={letterURL(letter)} className="grove-link">回信室 · {letter.title}（读{letter.author}）<ArrowRight/></a>}
    {other && <a href={'#scene/'+other.id} className="another-take">
      <div><Still name={other.image}/></div>
      <span><small>{['moon','scope'].includes(other.id)?'同一段录音，换一个地方':'换个角度再听'}</small>{other.title}</span><ArrowRight/>
    </a>}
    <a href={next?'#scene/'+next.id:'#scene/notes'} className="primary-action">
      {next?'下一场 · '+next.title:'回看我的手记'}<ArrowRight/>
    </a>
  </footer>;
}

type Later={index:number; episode:Sequel; art:string; waves:Record<string,number[]>};

export function Playhouse({e,journal,after}:{e:Episode;journal:boolean;after?:Later}){
  const {profile,practice}=useStudy();
  const id=after?nextKey(e,after.index):'scene-'+e.id;
  const [setting,words,cue]=after?.episode??[e.open,e.words,e.cue];
  const replies=after?[after.episode[4],after.episode[5]]:e.replies;
  const start=after?e.replies[after.index]:undefined;
  const previous=start?[e.cue,start[0],start[1]]:[];
  const recordings=after?.waves??waves;
  const entry=profile.traces[id];
  const [slow,pace]=useState(false);
  const [text,caption]=useState(journal);
  const [heard,unlock]=useState(journal);
  const [playing,play]=useState('');
  const [choice,pick]=useState<number>();
  const [opinion,guess]=useState<boolean|undefined>(()=>journal ? entry?.answer===1 : undefined);
  const [order]=useState(()=>Math.random()<.5?[true,false]:[false,true]);
  const [record,open]=useState(false);
  const [speaking,voice]=useState(-4);
  const [noteView,viewNote]=useState(journal);
  const meter=useRef<HTMLSpanElement>(null);
  const [duration,...bars]=recordings[plain(cue[0])];
  const answer=choice!==undefined?replies[choice]:undefined;
  const decided=after?heard:opinion!==undefined;
  const mask=entry?.seen??0;
  const isWriting=noteView||!!answer;
  useEffect(()=>{
    if(journal)nearby('#scene-pen','start');
    return stopJapaneseSpeech;
  },[journal]);

  function ready(transcript:boolean){
    if(!heard)nearby('.audience');
    unlock(true);
    practice(id,{seen:transcript?2:1});
  }
  function say(tag:string,lines:Turn[],start?:number){
    stopJapaneseSpeech();
    if(playing===tag && start===undefined)return;
    function reset(){play('');voice(-4);}
    const rate=slow?.75:1;
    if(tag==='cue'&&meter.current)meter.current.style.setProperty('--played',(start??0)*100+'%');
    function position(n:number) {
      if(tag==='complete'||tag==='previous')return n-3;
      if(tag.startsWith('dialogue-'))return n+1;
      if(tag==='cue')return 0;
      return tag==='all'?n:Number(tag);
    }
    function one(n:number){
      const message=plain(lines[n][0]);
      play(tag);
      speakJapanese(message,{
        rate,recording:groveRecording(message),
        interval:start===undefined?undefined:[start*duration,duration],
        onStart:()=>voice(position(n)),
        onCancel:reset,
        onError:()=>{reset();if(tag==='cue'){caption(true);ready(true);}},
        onProgress:amount=>{if(meter.current && tag==='cue')meter.current.style.setProperty('--played',amount*100+'%');},
        onEnd:()=>{
          if(n+1<lines.length)one(n+1);
          else {reset();if(tag==='cue')ready(false);}
        },
      });
    }
    one(0);
  }
  function replay(){
    stopJapaneseSpeech();
    viewNote(false);guess(undefined);pick(undefined);caption(false);unlock(false);
    nearby('.playhouse','start');
  }
  function reply(i:number){
    pick(i);
    practice(id,{seen:8<<i});
    const [you,they]=replies[i];
    say('dialogue-'+i,[you,they]);
    nearby('.rejoinder','start');
  }
  const active=playing==='cue';
  const firstHalf=(playing==='complete' && speaking<0) || playing.startsWith('-');
  const lines=firstHalf?previous:answer?[cue,answer[0],answer[1]]:[];
  const offset=firstHalf?-3:0;
  const trial=heard||text||decided;
  const CueIcon=active?Square:Play;
  return <article className={after?'playhouse second-act':'playhouse'}>
    <nav className="marquee">
      <a href={after?'#scene/'+e.id:'#scene/act-'+e.act}><ArrowLeft size={16}/>{after?'回到第一幕':acts[e.act][0]}</a>
      <span>{after?'第二幕 · '+e.role:e.at}</span>
    </nav>
    <div className="cinema-frame">
      <Still name={after?.art??openingStill(e)} priority/>
      <div className="frame-open">
        <h1>{e.title}</h1>
        <p>{setting}</p>
        <div className="turntable">
          <button className={'cue-player'+(active?' live':'')} onClick={()=>say('cue',[cue])}>
            <CueIcon size={15} fill="currentColor"/>{active?'停止播放':heard?'再听一次':'听'+e.role+'说'}
          </button>
          <button aria-label="切换语速" aria-pressed={slow} onClick={()=>{stopJapaneseSpeech();pace(!slow);}}>{slow?'0.75':'1.0'}×</button>
          <button aria-pressed={text} onClick={()=>{if(!text)ready(true);caption(!text);}}>
            <Captions size={19}/>{text?'收起':'原句'}
          </button>
        </div>
        <button type="button" className="cue-track" aria-label="从半句处听" title="点波形，从这里听"
          onClick={event=>{
            const box=event.currentTarget.getBoundingClientRect();
            const pos=event.detail?(event.clientX-box.left)/box.width:.5;
            say('cue',[cue],Math.max(0,Math.min(pos,1-340/duration)));
          }}>
          <span ref={meter} aria-hidden="true">
            {bars.map((v,i)=><i key={i} style={{height:1+v/10,background:`linear-gradient(90deg,#ffdb93 calc(var(--played,0%) * 100 - ${i*100}%),currentColor 0)`}}/>)}
          </span>
          <small>{(duration/(slow?750:1000)).toFixed(1)} s</small>
        </button>
      </div>
    </div>
    <div className="playhouse-ink">
      {start && <details className="earlier">
        <summary><span>上一幕，我说</span><span lang="ja">{plain(start[0][0])}</span><ChevronRight size={18}/></summary>
        <div>
          <div><p>{e.open}</p>
            <button className="grove-link" onClick={()=>say('previous',previous)}>
              {playing==='previous'?<><Square size={16}/>停止</>:<><Headphones size={16}/>连听上一幕</>}
            </button>
          </div>
          <ol className="scene-lines">{previous.map((turn,i)=>
            <li key={i} aria-current={speaking===i-3?'true':undefined}>
              <button onClick={()=>say(String(i-3),[turn])}>
                <small>{i===1?'我':e.role}<Volume2 size={14}/></small>
                <Ruby line={turn[0]}/><span>{turn[1]}</span>
              </button>
            </li>)}</ol>
        </div>
      </details>}
      <div className="audience">
        <div className="libretto">
          <h2>{text||decided?e.role:'先认词'}</h2>
          {(text||(!after && decided))&&<div className="cue-copy"><Ruby line={cue[0]}/><p>{cue[1]}</p></div>}
          <ul>{words.split('　').map(row=>{
            const [a,b]=row.split('｜');
            return <li key={a}><span lang="ja">{a}</span>{b}</li>;
          })}</ul>
        </div>
        <section className="heard">
          <h2>{after?'这句话，重在哪里？':e.act===5?'哪种解读更贴近这句话？':'哪种理解更有依据？'}</h2>
          {!trial?<div className="audition-hint"><Headphones size={21}/><span>先听一句，或<button className="grove-link" onClick={()=>{caption(true);ready(true);}}>直接看原文</button>。</span></div>:
            after?<details className="second-clue" open={answer?true:undefined}>
              <summary>听话里的分寸<ChevronRight size={16}/></summary>
              <p>{after.episode[3]}</p>
            </details>:<div className="interpret">{order.map(yes=><button key={String(yes)}
              className={decided?yes?'supported':opinion===false?'doubt':'':''} disabled={decided}
              onClick={()=>{
                stopJapaneseSpeech();guess(yes);practice(id,{seen:4,answer:yes?1:-1});
                nearby('.cue-hint');
              }}>{e.guess[yes?0:1]}{decided && yes && <Check size={17}/>}</button>)}
            </div>}
          {!after && decided && <p role="status" className="cue-hint"><b>{opinion?'你抓到了线索。':'这一步还不能断定。'}</b>{e.guess[2]}</p>}
        </section>
      </div>
      {decided && <>
        <section className="responses">
          <header>
            <h2>你想怎么接？</h2>
            <button className="grove-link" onClick={replay}><RotateCcw/>{after?'重听这一幕':'重听开场'}</button>
          </header>
          <p>选一句，听对方怎么回。也可以换种说法试试。</p>
          <div>{replies.map(([[line,zh]],i)=>
            <button key={i} aria-pressed={choice===i} onClick={()=>reply(i)}>
              <Ruby line={line}/>
              <span>{zh}</span>
              {choice===i?<Disc3/>:mask&(8<<i)?<Check aria-label="已试"/>:<Play/>}
            </button>)}
          </div>
        </section>
        {answer && <section className="rejoinder" key={choice}>
          <div>
            <h2>{playing==='complete' ? (firstHalf?'两幕连听 · 第一幕':'两幕连听 · 第二幕') : '刚才的对话'}</h2>
            <ol className="scene-lines">
              {lines.map((turn,i)=>
                <li key={i+offset} aria-current={speaking===i+offset?'true':undefined}>
                  <button onClick={()=>say(String(i+offset),[turn])}>
                    <small>{i===1?'我':e.role}{playing===String(i+offset)?<Square/>:<Volume2/>}</small>
                    <Ruby line={turn[0]}/>
                    <span>{turn[1]}</span>
                  </button>
                </li>)}
            </ol>
            <div className="scene-tools">
              <button aria-label="对话语速" aria-pressed={slow} onClick={()=>{stopJapaneseSpeech();pace(!slow);}}>{slow?'0.75':'1.0'}×</button>
              <button onClick={()=>say('all',[cue,answer[0],answer[1]])}>{playing==='all'?<Square/>:<Headphones/>}{playing==='all'?'停止':'连听对话'}</button>
              {after && <button onClick={()=>say('complete',[...previous,cue,answer[0],answer[1]])}>
                {playing==='complete'?<><Square/>停止</>:<><Headphones/>两幕连听</>}
              </button>}
              <button onClick={()=>{stopJapaneseSpeech();open(true);}}><Mic/>录下我的回答</button>
            </div>
          </div>
          <aside aria-live="polite">
            <h3>你的这句话</h3>
            <p>{firstHalf && start ? start[2] : answer[2]}</p>
            <button className="grove-link" onClick={()=>{stopJapaneseSpeech();nearby('.responses','start');}}>
              <RotateCcw/>换句话试试
            </button>
            {!after && choice!==undefined && <a className="after-door" href={nextAct(e,choice)}>
              走进第二幕<ArrowRight size={18}/>
            </a>}
          </aside>
        </section>}
        {answer && after && <nav className="other-roads" aria-label="换一条路">
          <h3>如果当初这样说</h3>
          {e.replies.map(([[line,zh]],i)=>i===after.index?null:<a key={i} href={nextAct(e,i)}>
            <div><Ruby line={line}/><span>{zh}</span></div><ArrowRight size={18}/>
          </a>)}
        </nav>}
      </>}
      {!isWriting && entry?.draft && <a className="grove-link prior-note" href={'#scene/'+e.id+'/note'}><Eye/>查看上次手记</a>}
      {isWriting && <><Journal e={e}/><Footlights e={e}/></>}
    </div>
    {record && answer && <Rehearsal
      prompt={plain(cue[0])} answer={plain(answer[1][0])} wave={recordings[plain(answer[0][0])]}
      line={[plain(answer[0][0]),phonetics(answer[0][0]),answer[0][1]]} close={()=>open(false)}/>}
  </article>;
}
