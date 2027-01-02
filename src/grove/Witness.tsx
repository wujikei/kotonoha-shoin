import { useEffect, type ReactNode } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { bookById, bookURL } from '../data/library';
import { alongURL, isNarrated } from '../data/lantern';
import { pageRecording, recitalFor } from '../data/recitals';
import { stories } from '../data/recordedStories';
import { recordingURL } from '../lib/audio';
import type { Citation } from './evidence';
import { useStudy } from '../context/StudyContext';
import { renderLine } from '../components/japanese/renderLine';
import { plain } from '../lib/reading';
import { Listen } from './common';

function locate(book:string,page:number,i:number) {
  if(isNarrated(book)) {
    const {cues,tracks}=stories[book];
    const {scene,start,end}=cues[i];
    return {
      recording:recordingURL(tracks[scene].voice),start,end,
      href:alongURL(book)+'/'+(i+1)+'/tree',at:'第 '+(i+1)+' 句',
    };
  }
  const text=bookById(book)!;
  const reading=recitalFor(book)!;
  const track=reading.pages[page];
  return {
    recording:pageRecording(reading,page),start:track.phrases[i][0],end:track.phrases[i+1]?.[0]??track.length,
    href:bookURL(text)+'/'+(page+1)+'/tree/'+(i+1),at:'第 '+(page+1)+' 页',
  };
}

export default function Witness({quotes,index,pick,children}:{
  quotes:Citation[];index:number;pick:(i:number)=>void;children:ReactNode;
}){
  return <>
    <header>书中同句
      {quotes.length>3 && <label className="quote-shelf">选书<ChevronDown size={13}/>
        <select aria-label="选择原文出处" value={index} onChange={e=>pick(Number(e.target.value))}>
          {quotes.map(([,id,page],i)=>{
            const book=bookById(id)!;
            return <option key={id} value={i}>{page<0?'精读 · ':''}{book.title}　{book.author}</option>;
          })}
        </select>
      </label>}
      {children}
    </header>
    <Excerpt key={index} quote={quotes[index]}/>
  </>;
}

function Excerpt({quote}:{quote:Citation}){
  const {profile,knownBases}=useStudy();
  const [,id,page,i,text,form]=quote;
  const line=plain(text);
  const {recording,start,end,href,at}=locate(id,page,i);
  const book=bookById(id)!;
  useEffect(()=>{
    const network=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
    if(network?.saveData)return;
    void Promise.allSettled([
      import('../views/ReadingSalon'),
      page<0 ? import('../views/Lantern') : import('../views/BookReader'),
    ]);
  },[page]);
  return <div className="witness">
    <a href={href} className="excerpt-source">{book.author}《{book.title}》<span>{at} <ArrowRight size={14}/></span></a>
    <span className="grove-line" lang="ja">{renderLine(text,profile.furiganaMode,knownBases,form)}</span>
    <div>
      <Listen line={line} label="听这一段" recording={recording} interval={[start,end]}/>
      <Listen line={line} label="慢放" rate={.75} recording={recording} interval={[start,end]}/>
    </div>
  </div>;
}
