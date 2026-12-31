import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Play, Square } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { bookById, bookURL } from '../data/library';
import { alongURL, pairing, type StoryId } from '../data/lantern';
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

export default function ListeningShelf(){
  const {profile}=useStudy();
  const [playing,play]=useState<StoryId>();
  useEffect(()=>stopJapaneseSpeech,[]);
  return <div className="listening-shelf">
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
  </div>;
}
