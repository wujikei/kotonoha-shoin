import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Captions, Check, ChevronRight, Disc3, Eye, Headphones, Mic, Play, RotateCcw, Sprout, Square, Volume2 } from 'lucide-react';
import { Rehearsal } from '../../components/japanese/Rehearsal';
import { useStudy } from '../../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../../lib/audio';
import waveforms from '../../data/sceneWaves.json';
import { Ruby } from '../common';
import { units } from '../course';
import { groveRecording } from '../speech';
import { plain } from '../text';
import { acts, type Episode, type Turn } from './stage';
import { episodes } from './episodes';
import { Journal } from './Journal';
import { Still } from './Still';

const waves:Record<string,number[]>=waveforms;
const phonetics=(s:string)=>s.replace(/[一-龯々]+\[([ぁ-ゖー]+)]/g,'$1');
function nearby(selector:string,position:ScrollLogicalPosition='nearest'){
  requestAnimationFrame(()=>document.querySelector<HTMLElement>(selector)?.scrollIntoView({block:position}));
}

function Footlights({e}:{e:Episode}) {
  const other=episodes.find(row=>row.id===e.mirror);
  const course=units.find(u=>u.points.some(p=>p[0]===e.point))!;
  const point=course.points.find(p=>p[0]===e.point)!;
  const next=episodes[episodes.indexOf(e)+1];
  return <footer className="footlights">
    <div>
      <a href={'#tree/'+encodeURIComponent('w:'+e.seed)}><Sprout size={18}/>展开「{e.seed}」</a>
      <a href={'#path/'+course.level+'/'+e.point}>{course.level} · {point[1]}<ChevronRight size={16}/></a>
    </div>
    {other && <a href={'#scene/'+other.id} className="another-take">
      <div><Still name={other.image}/></div>
      <span><small>{['moon','scope'].includes(other.id)?'同一段录音，换一个地方':'换个角度再听'}</small>{other.title}</span><ArrowRight/>
    </a>}
    <a href={next?'#scene/'+next.id:'#scene/notes'} className="primary-action">
      {next?'下一场 · '+next.title:'回看我的手记'}<ArrowRight/>
    </a>
  </footer>;
}

export function Playhouse({e,journal}:{e:Episode;journal:boolean}){
  const {profile,practice}=useStudy();
  const id='scene-'+e.id;
  const entry=profile.traces[id];
  const [slow,pace]=useState(false);
  const [text,caption]=useState(journal);
  const [heard,unlock]=useState(journal);
  const [playing,play]=useState('');
  const [choice,pick]=useState<number>();
  const [opinion,guess]=useState<boolean|undefined>(()=>journal ? entry?.answer===1 : undefined);
  const [order]=useState(()=>Math.random()<.5?[true,false]:[false,true]);
  const [record,open]=useState(false);
  const [speaking,voice]=useState(-1);
  const [noteView,viewNote]=useState(journal);
  const meter=useRef<HTMLSpanElement>(null);
  const [duration,...bars]=waves[plain(e.cue[0])];
  const answer=choice!==undefined?e.replies[choice]:undefined;
  const decided=opinion!==undefined;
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
    function reset(){play('');voice(-1);}
    const rate=slow?.75:1;
    if(tag==='cue'&&meter.current)meter.current.style.setProperty('--played',(start??0)*100+'%');
    function one(n:number){
      const message=plain(lines[n][0]);
      play(tag);
      speakJapanese(message,{
        rate,recording:groveRecording(message),
        interval:start===undefined?undefined:[start*duration,duration],
        onStart:()=>voice(tag==='all'?n:tag.startsWith('dialogue-')?n+1:tag==='cue'?0:Number(tag)),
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
    const [you,they]=e.replies[i];
    say('dialogue-'+i,[you,they]);
    nearby('.rejoinder','start');
  }
  const active=playing==='cue';
  const trial=heard||text||decided;
  const CueIcon=active?Square:Play;
  return <article className="playhouse">
    <nav className="marquee">
      <a href={'#scene/act-'+e.act}><ArrowLeft size={16}/>{acts[e.act][0]}</a>
      <span>{e.at}</span>
    </nav>
    <div className="cinema-frame">
      <Still name={e.image} priority/>
      <div className="frame-open">
        <h1>{e.title}</h1>
        <p>{e.open}</p>
        <div className="turntable">
          <button className={'cue-player'+(active?' live':'')} onClick={()=>say('cue',[e.cue])}>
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
            say('cue',[e.cue],Math.max(0,Math.min(pos,1-340/duration)));
          }}>
          <span ref={meter} aria-hidden="true">
            {bars.map((v,i)=><i key={i} style={{height:1+v/10,background:`linear-gradient(90deg,#ffdb93 calc(var(--played,0%) * 100 - ${i*100}%),currentColor 0)`}}/>)}
          </span>
          <small>{(duration/(slow?750:1000)).toFixed(1)} s</small>
        </button>
      </div>
    </div>
    <div className="playhouse-ink">
      <div className="audience">
        <div className="libretto">
          <h2>{text||decided?e.role:'先认词'}</h2>
          {(text||decided)&&<div className="cue-copy"><Ruby line={e.cue[0]}/><p>{e.cue[1]}</p></div>}
          <ul>{e.words.split('　').map(row=>{
            const [a,b]=row.split('｜');
            return <li key={a}><span lang="ja">{a}</span>{b}</li>;
          })}</ul>
        </div>
        <section className="heard">
          <h2>{e.act===5?'哪种解读更贴近这句话？':'哪种理解更有依据？'}</h2>
          {!trial?<div className="audition-hint"><Headphones size={21}/><span>先听一句，或<button className="grove-link" onClick={()=>{caption(true);ready(true);}}>直接看原文</button>。</span></div>:
            <div className="interpret">{order.map(yes=><button key={String(yes)}
              className={decided?yes?'supported':opinion===false?'doubt':'':''} disabled={decided}
              onClick={()=>{
                stopJapaneseSpeech();guess(yes);practice(id,{seen:4,answer:yes?1:-1});
                nearby('.cue-hint');
              }}>{e.guess[yes?0:1]}{decided && yes && <Check size={17}/>}</button>)}
            </div>}
          {decided && <p role="status" className="cue-hint"><b>{opinion?'你抓到了线索。':'这一步还不能断定。'}</b>{e.guess[2]}</p>}
        </section>
      </div>
      {decided && <>
        <section className="responses">
          <header>
            <h2>你想怎么接？</h2>
            <button className="grove-link" onClick={replay}><RotateCcw/>重听开场</button>
          </header>
          <p>选一句，听对方怎么回。也可以换种说法试试。</p>
          <div>{e.replies.map(([[line,zh]],i)=>
            <button key={i} aria-pressed={choice===i} onClick={()=>reply(i)}>
              <Ruby line={line}/>
              <span>{zh}</span>
              {choice===i?<Disc3/>:mask&(8<<i)?<Check aria-label="已试"/>:<Play/>}
            </button>)}
          </div>
        </section>
        {answer && <section className="rejoinder" key={choice}>
          <div>
            <h2>刚才的对话</h2>
            <ol className="scene-lines">
              {[e.cue,answer[0],answer[1]].map((turn,i)=>
                <li key={i} aria-current={speaking===i?'true':undefined}>
                  <button onClick={()=>say(String(i),[turn])}>
                    <small>{i===1?'我':e.role}{playing===String(i)?<Square/>:<Volume2/>}</small>
                    <Ruby line={turn[0]}/>
                    <span>{turn[1]}</span>
                  </button>
                </li>)}
            </ol>
            <div className="scene-tools">
              <button aria-label="对话语速" aria-pressed={slow} onClick={()=>{stopJapaneseSpeech();pace(!slow);}}>{slow?'0.75':'1.0'}×</button>
              <button onClick={()=>say('all',[e.cue,answer[0],answer[1]])}>{playing==='all'?<Square/>:<Headphones/>}{playing==='all'?'停止':'连听对话'}</button>
              <button onClick={()=>{stopJapaneseSpeech();open(true);}}><Mic/>录下我的回答</button>
            </div>
          </div>
          <aside aria-live="polite">
            <h3>你的这句话</h3>
            <p>{answer[2]}</p>
            <button className="grove-link" onClick={()=>{stopJapaneseSpeech();nearby('.responses','start');}}>
              <RotateCcw/>换句话试试
            </button>
          </aside>
        </section>}
      </>}
      {!isWriting && entry?.draft && <a className="grove-link prior-note" href={'#scene/'+e.id+'/note'}><Eye/>查看上次手记</a>}
      {isWriting && <><Journal e={e}/><Footlights e={e}/></>}
    </div>
    {record && answer && <Rehearsal
      prompt={plain(e.cue[0])} answer={plain(answer[1][0])} wave={waves[plain(answer[0][0])]}
      line={[plain(answer[0][0]),phonetics(answer[0][0]),answer[0][1]]} close={()=>open(false)}/>}
  </article>;
}
