import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Check, ChevronLeft, Expand, Square, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { Dialog } from '../components/ui/Dialog';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { shuffle } from '../lib/quiz';
import { Lens } from '../atlas/Lens';
import { PhotoCredit, PlateCredit } from '../atlas/Photography';
import { fronts, imagePath, type Chapter as Field, type Term } from '../atlas/field';
import { unpack, useData, type Row } from '../atlas/gazetteer';
import { exchanges, talkLink } from '../atlas/exchanges';
import { echoes, echoWords } from '../data/echoes';
import { chapterOf, modules, syllabus } from '../data/syllabus';
import { alongURL, bindStory, pairing } from '../data/lantern';
import calls from '../data/calls.json';
import tracks from '../data/lanternAudio.json';
import source from '../../content/tebukuro.txt?raw';
import '../styles/echo.css';

const {scenes:chapters,cues}=bindStory(source,tracks);
type Example={
  number:number; title:string; line:Term; href:string; label:string;
  preview:string; full:string; alt:string; focus?:number; by:ReactNode;
  audio?:{excerpt:string; interval:[number,number]};
};

function Street({number,source}:{number:number;source:string}){
  const [pref,reply]=source.split(':');
  const [id,town]=calls[pref as keyof typeof calls];
  const front=fronts[id];
  const file=useData<Record<string,Field>>('field/'+pref);
  const plates=useData<Row[]>(front?'':'pictures/'+pref);
  const entry=file.data?.[id];
  if(plates.failed||file.failed)return <button className="button-outline" onClick={()=>{file.retry();plates.retry();}}>重新载入街头对话</button>;
  if(!entry||(!front&&!plates.data))return <div className="loading-paper">正在翻到{town}…</div>;
  const photo=front?undefined:unpack('pictures',plates.data!.find(p=>p[0]===entry.photo)!);
  const path=photo?imagePath(photo):'/atlas/fronts/'+front.name;
  const alt=photo?.name||front?.label||town;
  return <Sample number={number} title={town+' · '+exchanges[id].title} label="到现场接话"
    href={talkLink(undefined,id)} line={reply?exchanges[id].reply:entry.sentence}
    alt={alt} preview={path} full={path} by={photo?<PhotoCredit photo={photo}/>:<PlateCredit name={alt} detail={front}/>}/>;
}

function Sample({number,title,line:[text,reading,translation],href,label,preview,full,alt,focus,by,audio}:Example){
  const {profile,markEcho}=useStudy();
  const [,key,question,answer,other,note]=echoes[number-1];
  const [options]=useState(()=>shuffle([other,answer]));
  const [picked,pick]=useState('');
  const [readingOpen,reveal]=useState(false);
  const [listening,hear]=useState(false);
  const [slow,slowDown]=useState(false);
  const [art,show]=useState(false);
  const [studying,study]=useState(true);
  const chapter=chapterOf(number);
  const start=modules[chapter-1].start;
  const match=text.indexOf(key);
  const correct=picked===answer;
  const next=number<echoes.length?number+1:undefined;
  useEffect(()=>{
    const hide=()=>{if(document.hidden)stopJapaneseSpeech();};
    document.addEventListener('visibilitychange',hide);
    return ()=>{document.removeEventListener('visibilitychange',hide);stopJapaneseSpeech();};
  },[]);
  function listen(slower:boolean){
    const done=()=>hear(false);
    speakJapanese(text,{...audio,rate:slower?.76:1,onEnd:done,onCancel:done,onError:done});
    hear(true);
  }
  return <div className="content-rail echo">
    <header>
      <a className="text-link" href={'#learn/chapter/'+chapter}><ChevronLeft/>课程目录</a>
      <nav aria-label="本章课外一句">
        {echoes.slice(start-1,modules[chapter]?modules[chapter].start-1:undefined).map((_,i)=>{
          const n=i+start;
          const seen=profile.echoes.includes(n);
          return <a key={n} href={'#learn/echo/'+n} aria-label={'第 '+n+' 课'+(seen?' · 已答对':'')}
            aria-current={number===n?'page':undefined}>{n}{seen&&<Check/>}</a>;
        })}
      </nav>
    </header>
    <section>
      <figure>
        <button className="echo-mount" aria-label={'看图：'+alt} onClick={()=>{stopJapaneseSpeech();show(true);}}>
          <img src={preview} srcSet={full!==preview?preview+' 1x, '+full+' 2x':undefined} alt={alt} style={{objectPosition:'50% '+(focus??50)+'%'}}/>
          <Expand/>
        </button>
        <figcaption>{by}</figcaption>
      </figure>
      <article>
        <div className="lesson-kicker"><i/>课外一句<span/>第 {number} 课 · {syllabus[number-1][0]}</div>
        <h1>{title}</h1>
        <div className="echo-study">
          <div><span>听前词语</span>
            <button className="text-link" aria-expanded={studying} onClick={()=>study(!studying)}>{studying?'收起词解':'再看词解'}</button>
          </div>
          {studying && <ul>{echoWords[number-1].map(([word,kana,gloss])=>
            <li key={word}>
              <button lang="ja" aria-label={'听读：'+word} onClick={()=>speakJapanese(kana,{rate:slow?.76:1})}>
                <Volume2/><span>{word}{word!==kana&&<small>{kana}</small>}</span>
              </button>
              <span>{gloss}</span>
            </li>
          )}</ul>}
        </div>
        <h2>{question}</h2>
        <div className="echo-ear">
          <button className="primary-action" onClick={()=>listening?stopJapaneseSpeech():listen(slow)}>
            {listening?<><Square/>停止</>:<><Volume2/>听原句</>}
          </button>
          <button className="text-link" aria-pressed={slow} onClick={()=>{slowDown(!slow);if(listening)listen(!slow);}}>慢速</button>
          <button className="text-link" aria-expanded={readingOpen} onClick={()=>reveal(!readingOpen)}>{readingOpen?'收起原句':'看原句'}</button>
        </div>
        {readingOpen&&<div className="echo-line">
          <p lang="ja">{text.slice(0,match)}<mark>{key}</mark>{text.slice(match+key.length)}</p>
          <p lang="ja">{reading}</p>
          {correct&&<p>{translation}</p>}
        </div>}
        <div className="echo-options" data-short={Math.max(answer.length,other.length)<=3||undefined}
          lang={number<5?'ja':undefined}>
          {options.map(option=><button key={option} disabled={correct} aria-pressed={option===picked}
            className={correct&&option===answer?'found':''} onClick={()=>{
              pick(option);
              if(option===answer){markEcho(number);reveal(true);}
            }}>{option}{correct&&option===answer&&<Check/>}</button>)}
        </div>
        <div className="echo-result" role="status">
          {picked&&<p><b>{correct?'答对了。':'再听听。'}</b>{note}</p>}
        </div>
        <div className="echo-links">
          <a className="text-link" href={href}>{label}<ArrowUpRight/></a>
          {correct&&next&&<a className="text-link" href={'#learn/echo/'+next}>下一句<ArrowRight/></a>}
        </div>
        <footer>
          <a className="text-link" href={'#learn/'+number}>回看第 {number} 课</a>
          <a className="text-link" href={next?'#learn/'+next:'#reading/book/e-momotaro/2'}>
            {next?'下一课 · '+syllabus[next-1][0]:'读绘本《桃太郎》'}<ArrowRight/>
          </a>
        </footer>
      </article>
    </section>
    {art&&<Dialog title={alt} className="fudoki-lightbox" close={()=>show(false)}>
      <Lens src={full} alt={alt}/>
      <div className="plate-label"><div>{by}</div></div>
    </Dialog>}
  </div>;
}

export default function Echo({number}:{number:number}){
  const [origin]=echoes[number-1];
  if(typeof origin==='string')return <Street number={number} source={origin}/>;
  const {scene,line,start,end}=cues[origin-1];
  const {title,picture,parts,art,focus}=chapters[scene];
  const {text,kana,translation}=parts[line];
  const {artist,preview,full,href,credit}=pairing(picture);
  return <Sample number={number} title={title} label="去《手袋を買いに》听上下文" href={alongURL('tebukuro')+'/'+origin}
    line={[text,kana,translation]} audio={{excerpt:tracks[scene].voice,interval:[start,end]}}
    alt={art} preview={preview} full={full} focus={focus}
    by={<a href={href} target="_blank" rel="noreferrer"><span lang="ja">{artist} · {art}</span>　{credit}</a>}/>;
}
