import { shelf } from '../lib/online';
import { useState, type CSSProperties } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Expand, Headphones, MapPin, Volume2 } from 'lucide-react';
import { Dialog } from '../components/ui/Dialog';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { shuffle } from '../lib/quiz';
import type { Term } from './field';
import { useData } from './gazetteer';
import { Lens } from './Lens';
import { postLink, type Road } from './postRoads';
import { Word } from './StudyPlace';
import './prints.css';

type Pin=[...Term,number,number];
type Print={
  title:string;artist:string;credit:string;url:string;file:string;w:number;h:number;
  frame:[number,number,number,number];guide:string;sentence:Term;words:Pin[];
};
type Album=Record<number,Print>;
type Point=[number,number];

const series:Record<string,string>={R002:'木曽街道六十九次',R001:'東海道五拾三次'};
const source=(p:Print)=>shelf('woodcuts')+'/atlas/prints/'+p.file;
function area(p:Print,index:number):Point{
  const [x,y,w,h]=p.frame;
  const [,,,a,b]=p.words[index];
  return [(x*100+w*a)/p.w,(y*100+h*b)/p.h];
}

function Credit({print:p}:{print:Print}){
  return <span className="plate-credit">
    <a href={p.url} lang="ja" target="_blank" rel="noreferrer">{p.artist}　{p.title}</a> · {p.credit}
    {' · '}<a href="https://creativecommons.org/publicdomain/mark/1.0/" target="_blank" rel="noreferrer">公版</a>
  </span>;
}

function AlbumView({album,road,start,detail,close}:{
  album:Album;road:Road;start:number;detail?:Point;close:()=>void;
}){
  const orders=Object.keys(album).map(Number);
  const [slot,move]=useState({order:start,detail});
  const {order}=slot;
  const i=orders.indexOf(order);
  const p=album[order];
  const name=road.posts[order-1][1];
  const step=(n:number)=>move({order:orders[(i+n+orders.length)%orders.length],detail:undefined});
  return <Dialog title={series[road.id]} className="fudoki-lightbox road-lightbox" close={close} tools={<div className="plate-turn">
    <button className="icon-button" aria-label="前一幅" onClick={()=>step(-1)}><ChevronLeft/></button>
    <span>{i+1} / {orders.length}</span>
    <button className="icon-button" aria-label="后一幅" onClick={()=>step(1)}><ChevronRight/></button>
  </div>}>
    <Lens key={p.file} src={source(p)} alt={p.title} turn={step} detail={slot.detail}/>
    <div className="plate-label">
      <div><Credit print={p}/><p>{p.guide}</p></div>
      <a href={postLink(road.id,order)} onClick={close} lang="ja"><MapPin/>{name}</a>
    </div>
  </Dialog>;
}

function Impression({print:p}:{print:Print}){
  const [x,y,w,h]=p.frame;
  const rect:CSSProperties={width:p.w*100/w+'%',height:p.h*100/h+'%',left:-x*100/w+'%',top:-y*100/h+'%'};
  return <img style={rect} src={source(p)} alt={p.title} draggable={false} decoding="async"/>;
}

function Observation({print:p,open}:{print:Print;open:(target?:Point)=>void}){
  const [line,kana,zh]=p.sentence;
  const [help,toggle]=useState(false);
  const [selected,mark]=useState(-1);
  const [deck,ask]=useState<number[]>([]);
  const [miss,rethink]=useState(false);
  const guess=deck.length>0&&selected===-1;
  const target=deck[0];

  function choose(i:number){
    if(guess&&target!==i){rethink(true);return;}
    rethink(false);mark(i);speakJapanese(p.words[i][1]);
  }
  function hunt(cards:number[]){
    toggle(false);rethink(false);mark(-1);ask(cards);
    if(cards.length)speakJapanese(p.words[cards[0]][1],{rate:.84});
    else stopJapaneseSpeech();
  }
  return <div className="original-sheet">
    <div className="sheet-paper" style={{aspectRatio:p.frame[2]+'/'+p.frame[3]}}>
      <button className="sheet-art" onClick={()=>open()} aria-label="整张原版"><Impression print={p}/></button>
      {p.words.map(([word,,,x,y],i)=>(guess||selected===i)&&<button key={i} className="woodcut-pin"
        style={{left:x+'%',top:y+'%'}} aria-label={guess?'图中位置 '+'AB'[i]:'细看'+word}
        onClick={()=>guess?choose(i):open(area(p,i))} data-flip={y<23} data-wrong={guess&&miss&&i!==target}>
        <span>{guess?'AB'[i]:<Expand/>}</span></button>)}
    </div>
    <div className="atlas-pad">
      <div className="atlas-shelfmark">
        <button onClick={()=>open()}><Expand/>看整张原版</button>
        {deck.length?<button onClick={()=>hunt([])}>退出找词</button>:
          <button onClick={()=>hunt(shuffle([0,1]))}><Headphones/>听音找词</button>}
      </div>
      {guess?<div className="sheet-hunt">
        <h2>听到的是哪一处？</h2>
        <div className="atlas-tools">
          <button onClick={()=>speakJapanese(p.words[target][1],{rate:.8})}><Volume2/>再听一次</button>
          <button onClick={()=>toggle(!help)}>{help?'收起':'看假名'}</button>
        </div>
        <p role="status">{help&&p.words[target][1]}{miss?'　你点到的是「'+p.words[1-target][2]+'」，再试一次。':''}</p>
      </div>:<>
        {deck.length>0&&<div className="atlas-shelfmark">
          <span role="status">找到了 · {p.words[selected][0]}　{p.words[selected][2]}</span>
          <button onClick={()=>hunt(deck.slice(1))}>{deck.length>1?'再找一处':'读这幅画'}<ArrowRight/></button>
        </div>}
        <p className="atlas-prose">{p.guide}</p>
        <div className="sheet-points">
          {p.words.map(([word],i)=><button key={word} lang="ja" onClick={()=>choose(i)} aria-pressed={i===selected}>{word}</button>)}
          {selected>=0&&<button onClick={()=>open(area(p,selected))}><Expand/>细看</button>}
        </div>
        {selected>=0&&<Word id={'fudoki:'+p.words[selected][0]+':'+p.words[selected][1]}
          entry={[p.words[selected][0],p.words[selected][1],p.words[selected][2]]} example={[line,zh]}/>}
        <div className="walk-listen">
          <button lang="ja" onClick={()=>speakJapanese(line)}><Volume2/>{line}</button>
          <div className="atlas-tools"><button onClick={()=>speakJapanese(line,{rate:.75})}>慢速</button>
            <button aria-expanded={help} onClick={()=>toggle(!help)}>{help?'收起':'读音与句意'}</button></div>
          {help&&<><p lang="ja">{kana}</p><p>{zh}</p></>}
        </div>
      </>}
      <div className="source-note"><Credit print={p}/></div>
    </div>
  </div>;
}

function Sheet({album,road,order}:{album:Album;road:Road;order?:number}){
  const [view,display]=useState<{at:number;detail?:Point}>();
  const items=Object.keys(album).map(Number);
  const at=order??(road.id==='R002'?40:16);
  const p=album[at]??(!order&&album[items[0]]);
  if(!p)return null;
  const index=album[at]?at:items[0];
  return <>
    {order?<Observation print={p} open={detail=>display({at:order,detail})}/>:
    <figure className="sheet-cover">
      <button className="sheet-paper" style={{aspectRatio:p.frame[2]+'/'+p.frame[3]}} onClick={()=>display({at:index})} aria-label={'展开画册：'+series[road.id]}>
        <Impression print={p}/><span><Expand/></span>
      </button>
      <figcaption><button className="atlas-switch" onClick={()=>display({at:items[0]})}><span lang="ja">{series[road.id]}</span> · {items.length} 幅<ArrowRight/></button>
        <p className="source-note"><Credit print={p}/></p>
      </figcaption>
    </figure>}
    {view&&<AlbumView album={album} road={road} start={view.at} detail={view.detail} close={()=>display(undefined)}/>}
  </>;
}

export function PrintStand({road,order}:{road:Road;order?:number}){
  const show=Object.hasOwn(series,road.id)&&!(road.id==='R002'&&order===71);
  const {data,failed,retry}=useData<Album>(show?'print-'+road.id:'');
  if(!show)return null;
  if(!data)return failed?<button className="atlas-switch" onClick={retry}>重新加载街道画册</button>:<div className="blank-mount"/>;
  return <Sheet key={order} album={data} road={road} order={order}/>;
}
