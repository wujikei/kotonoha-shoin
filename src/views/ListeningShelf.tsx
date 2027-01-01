import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Play, Square } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { books, bookById, bookURL } from '../data/library';
import { duration, pageRecording, recitalFor } from '../data/recitals';
import { alongURL, pairing } from '../data/lantern';
import gloves from '../data/lanternAudio.json';
import water from '../data/yamanashiAudio.json';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import '../styles/listening-shelf.css';

const selections = [
  {id:'yamanashi', picture:154147, tracks:water, scene:0, line:3, quote:['クラムボンは','かぷかぷわらったよ。'],
    prompt:'五月和十二月，溪水里来了什么？先听两只小蟹怎么说。'},
  {id:'tebukuro', picture:154138, tracks:gloves, scene:9, line:6, quote:['このお手々に','ちょうどいい手袋下さい'],
    prompt:'小狐狸伸错了一只手。对照妈妈教的那句话，听他在门前换了哪两个词。'},
] as const;

const recitals = books.flatMap(book=>{
  const voice=recitalFor(book.id);
  if (!voice) return [];
  return [{book,voice,time:voice.pages.reduce((sum,p)=>sum+p.length,0)}];
}).sort((a,b)=>a.time-b.time);

export default function ListeningShelf(){
  const {profile}=useStudy();
  const [playing,play]=useState<string>();
  useEffect(()=>stopJapaneseSpeech,[]);
  return <>
  <div className="listening-shelf">
    {selections.map(({id,picture,tracks,scene,line,quote,prompt})=>{
      const book=bookById(id)!;
      const art=pairing(picture);
      const count=tracks.reduce((sum,x)=>sum+x.starts.length,0);
      const seconds=Math.floor(tracks.reduce((sum,x)=>sum+x.length,0)/1000);
      const clip=tracks[scene];
      const pos=profile.bookPages['audio:'+id];
      const active=playing===id;
      return <article key={id}>
        <a className="listening-front" href={alongURL(id)} aria-label={'听读《'+book.title+'》'}>
          <img src={art.preview} srcSet={art.preview+' 1x, '+art.full+' 2x'} alt=""/>
          <div lang="ja"><h2>{book.title}</h2><span>{book.author}</span></div>
        </a>
        <div className="listening-caption">
          <div><h3>{book.zh}</h3><span>{tracks.length} 幕　{count} 句　{Math.floor(seconds/60)}′{String(seconds%60).padStart(2,'0')}″</span></div>
          <button aria-label={(active?'停止':'试听')+' · '+book.title} aria-pressed={active} onClick={()=>{
            if(active){stopJapaneseSpeech();return;}
            speakJapanese(quote.join(''),{
              excerpt:clip.voice,interval:[clip.starts[line],clip.starts[line+1]??clip.length],
              onEnd:()=>play(undefined),onCancel:()=>play(undefined),
            });
            play(id);
          }}>
            {active?<Square fill="currentColor"/>:<Play fill="currentColor"/>}
            <span lang="ja">{quote.map(part=><span key={part}>{part}</span>)}</span>
          </button>
          <p>{prompt}</p>
          <footer>
            <a href={alongURL(id)} className="primary-action">{pos?'续听第 '+(Math.min(pos+1,count))+' 句':'从头听'}<ArrowRight/></a>
            <a href={bookURL(book)} className="text-link"><BookOpen/>读原书</a>
          </footer>
        </div>
      </article>;
    })}
  </div>
  {recitals.length>0 && <section className="recital-shelf">
    <h2>全本朗读</h2>
    <div className="recital-list">
      {recitals.map(({book,voice,time})=>{
        const pos = profile.bookPages[book.id];
        const active = playing===book.id;
        return <article key={book.id}>
          <a href={bookURL(book)}>
            <img src={'/prints/'+book.print+'.jpg'} alt="" loading="lazy"/>
            <div>
              <h3 lang="ja">{book.title}</h3>
              <p>{book.zh}</p>
              <small lang="ja">{book.author}</small>
              {pos>0 && <span>第 {pos+1} 页</span>}
            </div>
          </a>
          <div>
            <time dateTime={'PT'+Math.floor(time/1000)+'S'}>{duration(voice)}</time>
            <button className="text-link" aria-label={(active?'停止':'听第一页')+' · '+book.title}
              aria-pressed={active} onClick={()=>{
                if (active) return stopJapaneseSpeech();
                const finish=()=>play(undefined);
                speakJapanese('', {recording:pageRecording(voice,0),onEnd:finish,onError:finish,onCancel:finish});
                play(book.id);
              }}>
              {active ? <><Square/>停止</> : <><Play/>听开篇</>}
            </button>
          </div>
        </article>;
      })}
    </div>
  </section>}
  </>;
}
