import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Check, Columns2, Expand, List, Pause, Play, Plus, Repeat1, SkipBack, SkipForward, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { Dialog } from '../components/ui/Dialog';
import { Dictionary } from '../components/japanese/Dictionary';
import { Lens } from '../atlas/Lens';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { useStoryAudio } from '../lib/useStoryAudio';
import { probe, type Picked } from '../lib/reading';
import { bookById } from '../data/library';
import { alongURL, bindStory, pairing, pageStarts, roles, ruby, type Chapter, type StoryId } from '../data/lantern';
import gloveTracks from '../data/lanternAudio.json';
import waterTracks from '../data/yamanashiAudio.json';
import gloves from '../../content/tebukuro.txt?raw';
import water from '../../content/yamanashi.txt?raw';
import StoryPairs from './StoryPairs';
import '../styles/lantern.css';

const stories={tebukuro:bindStory(gloves,gloveTracks),yamanashi:bindStory(water,waterTracks)};
const speedOptions=[.75,1,1.2];
const time=(ms:number)=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
const pad=(n:number)=>String(n).padStart(2,'0');

function gloss(text:string){
  const parts=text.split(ruby);
  return parts.map((s,n)=>n%3===0?s:n%3===1?<ruby key={n}>{s}<rt>{parts[n+1]}</rt></ruby>:null);
}

function Margins({id:book,scene,turn,stop}:{id:StoryId;scene:number;turn:()=>void;stop:()=>void}){
  const {scenes}=stories[book];
  const {profile,enqueueCardToFSRS,markPassageRead}=useStudy();
  const [picked,pick]=useState('');
  const {words,quiz:[question,answer,wrong,reason],parts}=scenes[scene];
  const done=profile.passagesRead.includes('book:'+book);
  const options=(scene+question.length)%2?[answer,wrong]:[wrong,answer];
  return <div className="lantern-notes">
    <h3>读到这里</h3>
    <p>{question}</p>
    <div className="lantern-choices">
      {options.map(option=><button key={option} onClick={()=>pick(option)} aria-pressed={picked===option}
        className={picked===option&&option===answer?'understood':''}>{option}</button>)}
    </div>
    {picked&&<p className="lantern-reason" role="status"><strong>{picked===answer?'答对了。':'再想想。'}</strong>{reason}</p>}
    {words.map(([word,reading,meaning,note],i)=>{
      const id='story-'+book+'-'+scene+'-'+i;
      const saved=!!profile.fsrsCards[id];
      const line=parts.find(part=>part.text.includes(word))!;
      return <div className="lantern-word" key={word}>
        <div>
          <button lang="ja" aria-label={'听读：'+word} onClick={()=>{stop();speakJapanese(book==='tebukuro'?reading:word);}}>
            <Volume2/>{word}{word!==reading&&<small>{reading}</small>}
          </button>
          <button disabled={saved} aria-label={word+(saved?'已加入复习':'加入复习')} onClick={()=>enqueueCardToFSRS(id,{
            word,reading,meaning,example:line.text,translation:line.translation,
          })}>{saved?<Check/>:<Plus/>}{saved?'已收':'复习'}</button>
        </div>
        <p><b>{meaning}</b>　{note}</p>
      </div>;
    })}
    {scene<scenes.length-1?<button className="text-link" onClick={turn}>下一幕 · {scenes[scene+1].title}<ArrowRight/></button>
      :<button className="button-outline" onClick={()=>markPassageRead('book:'+book)} disabled={done}>
        {done?<><Check/>已读完全本</>:'标为已读完'}</button>}
    {scene===scenes.length-1&&<a className="text-link" href="#reading/listen">去听书室选下一本<ArrowRight/></a>}
  </div>;
}

function SidePrint({chapter,open}:{chapter:Chapter;open:()=>void}){
  const {picture,art,focus,caption}=chapter;
  const {artist,preview,full}=pairing(picture);
  return <figure className="lantern-art" data-plate={picture}>
    <button onClick={open} aria-label={'看完整图版：'+art}>
      <img key={picture} alt={art} src={preview} srcSet={preview===full?undefined:preview+' 1x, '+full+' 2x'}
        style={{objectPosition:'50% '+focus+'%'}}/>
      <span><Expand/></span>
    </button>
    <figcaption><b lang="ja">{artist}　{art}</b><p>{caption}</p></figcaption>
  </figure>;
}

export default function Lantern({id,target}:{id:StoryId;target:number}){
  const story=stories[id];
  const {scenes,tracks,cues,first}=story;
  const {title,author}=bookById(id)!;
  const alongId='audio:'+id;
  const {profile,setBookPage}=useStudy();
  const initial=cues[target-1]?target-1:Math.min(profile.bookPages[alongId]??0,cues.length-1);
  const {audio,index,current:{scene,line},playing,go,pause,speed,rate,loop,repeat,error,ended,toggle}=useStoryAudio(initial,story);
  const [showKana,kana]=useState(true);
  const [bilingual,translate]=useState(false);
  const [panel,show]=useState<'index'|'picture'|'pairs'|Picked>();
  const [detached,detach]=useState(false);
  const scroll=useRef<HTMLDivElement>(null);
  const selected=useRef<HTMLDivElement>(null);
  const chapter=scenes[scene];
  const {artist,full,credit,href}=pairing(chapter.picture);
  const page=pageStarts[id].findLastIndex(n=>n<=index)+1;
  const printed='#reading/book/'+id+'/'+page+'/along/'+(index+1);
  const save=useEffectEvent(setBookPage);
  useEffect(()=>{
    save(alongId,index);
    history.replaceState(null,'',alongURL(id)+'/'+(index+1));
  },[index,id,alongId]);
  useLayoutEffect(()=>{
    scroll.current!.scrollTop=0;
  },[scene]);
  useLayoutEffect(()=>{
    const active=selected.current, box=scroll.current;
    if(detached||!active||!box)return;
    const area=box.getBoundingClientRect(),row=active.getBoundingClientRect();
    if(row.top>=area.top&&row.bottom<=area.bottom-10)return;
    box.scrollBy({top:row.top-area.top-Math.max(6,(area.height-row.height)*.32),
      behavior:playing&&row.height<=area.height&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
  },[index,detached,showKana,bilingual,playing]);
  function move(next:number,play=playing){
    detach(false);
    show(undefined);
    go(next,play);
  }
  function open(layer:NonNullable<typeof panel>){
    pause();
    show(layer);
  }
  function close(){
    stopJapaneseSpeech();
    show(undefined);
  }
  function free(){
    if(playing)detach(true);
  }
  return <div className="reader lantern" data-book={id}>
    <header className="lantern-bar">
      <a href="#reading" aria-label="返回书架"><ArrowLeft/><span>书架</span></a>
      <h1 lang="ja">{title}</h1>
      <span lang="ja">{author}</span>
      <a href={printed}><BookOpen/>原页</a>
      <button onClick={()=>open('pairs')}><Columns2/>对读</button>
      <button onClick={()=>open('index')}><List/>目录</button>
    </header>
    <div className="lantern-stage" onWheel={free} onTouchMove={free} ref={scroll}>
      <SidePrint chapter={chapter} open={()=>open('picture')}/>
      <article className="lantern-leaf">
        <header><div>
          <span className="lantern-seal">{pad(scene+1)}</span><h2>{id==='yamanashi'&&<span className="lantern-month">{scene<6?'五月':'十二月'}</span>}{chapter.title}</h2>
        </div>
        <div className="lantern-hints">
          <button aria-pressed={showKana} onClick={()=>kana(!showKana)}>注音</button>
          <button aria-pressed={bilingual} onClick={()=>translate(!bilingual)}>中译</button>
        </div></header>
        <div className="lantern-parts" key={scene} style={{'--story-size':profile.readerSize+'px'} as React.CSSProperties}>
          {chapter.parts.map((part,i)=>{
            const selectedLine=line===i;
            const role=roles[part.role];
            return <div className="lantern-line" key={i} aria-current={selectedLine?'step':undefined}
              ref={selectedLine?selected:undefined}>
              <button aria-label={selectedLine&&playing?'暂停这句':'从第 '+(i+1)+' 句听 · '+role}
                onClick={()=>selectedLine&&playing?pause():move(first[scene]+i,true)}>
                {selectedLine&&playing?<Pause/>:<Play/>}
              </button>
              <div>
                {chapter.parts[i-1]?.role!==part.role&&<small>{role}</small>}
                <p lang="ja" onClick={e=>{const picked=probe(e,part.text);if(picked)open(picked);}}>
                  {showKana?gloss(part.line):part.text}
                </p>
                {bilingual&&<p className="lantern-translation">{part.translation}</p>}
              </div>
            </div>;
          })}
        </div>
        <Margins id={id} key={'notes-'+scene} scene={scene} turn={()=>move(first[scene+1],false)} stop={pause}/>
      </article>
    </div>
    <div className="lantern-player">
      <audio ref={audio} onEnded={ended} onPause={e=>{if(e.currentTarget.paused&&!e.currentTarget.ended)pause();}}/>
      {error&&<span className="lantern-rejoin" role="alert">未能播放，请重试</span>}
      {detached&&!error&&<button className="lantern-rejoin" onClick={()=>detach(false)}>回到正在听的句子</button>}
      <div className="lantern-transport">
        <button aria-label="上一句" onClick={()=>move(index-1)} disabled={!index}><SkipBack/></button>
        <button aria-label={playing?'暂停伴读':'播放伴读'} className="lantern-play" onClick={()=>{detach(false);toggle();}}>
          {playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}
        </button>
        <button aria-label="下一句" onClick={()=>move(index+1)} disabled={index===cues.length-1}><SkipForward/></button>
      </div>
      <div className="lantern-timeline">
        <span>{pad(scene+1)} / {scenes.length} 幕</span>
        <input type="range" min={0} max={cues.length-1} value={index} aria-label="全本进度"
          style={{'--progress':(index*100/(cues.length-1))+'%'} as React.CSSProperties}
          aria-valuetext={chapter.title+'，第 '+(line+1)+' 句'} onChange={e=>move(Number(e.target.value))}/>
        <span>{line+1} / {chapter.parts.length} 句</span>
      </div>
      <div className="lantern-modes">
        <button aria-label="单句循环" title="单句循环" aria-pressed={loop} onClick={()=>repeat(!loop)}><Repeat1/><span>单句</span></button>
        <button aria-label={'语速 '+speed+' 倍，点击切换'} onClick={()=>rate(speedOptions[(speedOptions.indexOf(speed)+1)%speedOptions.length])}>{speed}×</button>
      </div>
    </div>
    {panel==='pairs'&&<StoryPairs id={id} scene={scene} story={story} speed={speed}
      close={close} jump={n=>move(n,false)}/>}
    {panel==='index'&&<Dialog title={title+' · 全本伴读'} close={close} className="lantern-index">
      <div>
        <p>{author}　·　全 {scenes.length} 幕　·　{time(tracks.reduce((sum,t)=>sum+t.length,0))}</p>
        <p>点日文查词，点行侧三角从这里听。分幕、中译和配画为伴读编排，原文未删节。</p>
        {id==='yamanashi'&&<p>前六幕为五月，后六幕为十二月。原作没有为每句对白标出说话人，兄弟的分声是这次朗读的处理。</p>}
        {scenes.map(({title,picture},i)=><button key={title} aria-current={scene===i?'step':undefined}
          onClick={()=>move(first[i],false)}><img src={pairing(picture).preview} alt="" loading="lazy"/>
          <small>{pad(i+1)}</small><b>{title}</b><span>{time(tracks[i].length)}</span></button>)}
        <a className="text-link" href={printed}>对照青空文库底本<ArrowRight/></a>
        <p>日语朗读：VOICEVOX Nemo 合成语音</p>
      </div>
    </Dialog>}
    {panel==='picture'&&<Dialog className="fudoki-lightbox" title={artist+' · '+chapter.art} close={close}>
      <Lens src={full} alt={chapter.art}/>
      <div className="plate-label"><div>{chapter.caption}</div>
        <a href={href} target="_blank" rel="noreferrer">{credit}<ArrowUpRight/></a></div>
    </Dialog>}
    {panel&&typeof panel==='object'&&<Dialog title={'查词 · '+panel.text} close={close} className="reader-dialog">
      <div className="reader-panel"><Dictionary query={panel.text} scan={panel.scan} sentence={panel.sentence}/></div>
    </Dialog>}
  </div>;
}
