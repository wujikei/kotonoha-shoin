import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CornerUpLeft, Headphones, LoaderCircle, Play, Repeat2, Square, Volume2 } from 'lucide-react';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { normalize } from '../lib/lookup';
import { shuffle } from '../lib/quiz';
import type { Branch } from '../types';
import { Ruby } from './common';
import { grammar } from './garden';
import { groveRecording } from './speech';
import { plain } from './text';
import './ear.css';

type Piece={
  id:number; word:string; reading:string; meaning:string; sound:string; line?:string;
};

function nearby(nodes:Branch[],focus:number){
  const family=nodes.map(()=>[] as number[]);
  nodes.forEach(({parent},i)=>{
    if(parent>=0){family[i].push(parent);family[parent].push(i);}
  });
  const choices:Piece[]=[];
  const seen=new Set<number>([focus]);
  const queue=[focus];
  const sounds=new Set<string>();
  for(const id of queue){
    for(const relative of shuffle(family[id])){
      if(!seen.has(relative)){seen.add(relative);queue.push(relative);}
    }
    const {key,word,reading,meaning}=nodes[id];
    const form=grammar.get(key)?.example;
    if(key.startsWith('x:')||(!reading&&!form))continue;
    const sound=form?plain(form[2]):key.startsWith('k:')||key.startsWith('w:')?word:reading;
    const gloss=form?.[1]??meaning;
    const mark=normalize(form?sound:reading)
      .replace(/[・、。\s]/g,'').replace(/を/g,'お').replace(/ぢ/g,'じ').replace(/づ/g,'ず')
      .replace(/([こごそぞとどのほぼぽもよろおょ])う/g,'$1ー').replace(/([えけげせぜてでねへべぺめれ])い/g,'$1ー');
    if(!mark||sounds.has(mark)||choices.some(c=>c.word===word||c.meaning===gloss))continue;
    sounds.add(mark);
    choices.push({id,word,reading,meaning:gloss,sound,line:form?.[2]});
    if(choices.length===6)break;
  }
  return choices;
}

type Question={piece:Piece; options:Piece[]};
type Playing={id:number; batch:boolean; ready:boolean; rate:number};

export default function BranchEar({nodes,focus,jump}:{nodes:Branch[];focus:number;jump:(i:number)=>void}){
  const [picks]=useState(()=>nearby(nodes,focus));
  const [known,mark]=useState<number[]>([]);
  const [unheard,missing]=useState<number[]>([]);
  const [playing,show]=useState<Playing>();
  const [round,start]=useState<Question[]>([]);
  const [i,advance]=useState(0);
  const [tried,answer]=useState<number[]>([]);
  const [audible,listen]=useState(false);
  const box=useRef<HTMLDivElement>(null);
  const eligible=picks.filter(p=>known.includes(p.id)&&!unheard.includes(p.id));
  const current=round[i];
  const response=tried[i];
  const finished=round.length>0&&!current;
  const mistakes=round.filter(({piece},k)=>tried[k]!==undefined&&piece.id!==tried[k]).map(q=>q.piece);
  const total=round.length;
  useEffect(()=>()=>stopJapaneseSpeech(),[]);
  useEffect(()=>{
    box.current?.closest('dialog')?.scrollTo(0,0);
  },[i,round]);

  useEffect(()=>{
    if(playing?.batch)box.current?.querySelector('.ear-active')?.scrollIntoView({block:'nearest'});
  },[playing]);

  function play(piece:Piece,rate=1,batch?:Piece[]){
    stopJapaneseSpeech();
    const track={id:piece.id,ready:false,batch:!!batch,rate};
    show(track);
    function next(){
      show(undefined);
      if(batch?.length)play(batch[0],rate,batch.slice(1));
    }
    speakJapanese(piece.sound,{
      rate,recording:groveRecording(piece.sound),
      onStart:()=>{
        show({...track,ready:true});
        listen(true);
        missing(prev=>prev.filter(n=>n!==piece.id));
      },
      onCancel:()=>show(undefined),
      onError:()=>{
        missing(prev=>prev.includes(piece.id)?prev:[...prev,piece.id]);
        next();
      },
      onEnd:()=>{
        mark(prev=>prev.includes(piece.id)?prev:[...prev,piece.id]);
        next();
      },
    });
  }

  function begin(group:Piece[]){
    const list=shuffle(group).map(piece=>{
      const others=shuffle(eligible.filter(p=>p!==piece)).slice(0,2);
      return {piece,options:shuffle([piece,...others])};
    });
    start(list);answer([]);advance(0);listen(false);
    play(list[0].piece);
  }

  function step(){
    stopJapaneseSpeech();
    advance(i+1);listen(false);
    if(round[i+1])play(round[i+1].piece);
  }

  function hear(p:Piece,rate=1){
    if(playing?.id===p.id&&playing.rate===rate)stopJapaneseSpeech();
    else play(p,rate);
  }

  function icon(p:Piece,rate=1){
    if(playing?.id!==p.id||playing.rate!==rate)return <Volume2/>;
    return playing.ready?<Square/>:<LoaderCircle className="ear-load"/>;
  }

  function row(p:Piece){
    const active=playing?.id===p.id;
    const failed=unheard.includes(p.id);
    return <li key={p.id} className={active?'ear-active':''}>
      <button aria-label={active?'停止播放':'听读「'+p.word+'」'} onClick={()=>hear(p)}>
        {icon(p)}
        <span>
          <b lang="ja">{p.word}</b>{p.reading&&p.reading!==p.word&&<small lang="ja">{p.reading}</small>}
          <span>{p.meaning}</span>
          {p.line&&<Ruby line={p.line}/>}
        </span>
        {!total&&!failed&&known.includes(p.id)&&<Check aria-label="听过"/>}
        {current&&response!==undefined&&<small className="ear-role">{current.piece===p?'原声':'你选的'}</small>}
        {failed&&<Repeat2 aria-label="重试"/>}
      </button>
      {finished&&<button onClick={()=>jump(p.id)} aria-label={'回到「'+p.word+'」'} title="回到词树"><CornerUpLeft/></button>}
    </li>;
  }

  if(picks.length<2)return <div className="branch-ear">
    <p>再展开几枝，找两个读音不同的词来听。</p>
    <button className="grove-link" onClick={()=>jump(focus)}>回到画布<ArrowRight/></button>
  </div>;

  return <div ref={box} className="branch-ear">
    {!total?<><header>
      <h3>从「<span lang="ja">{nodes[focus].word}</span>」往外听</h3>
      <p>听完两项就能开始。只用听过的内容出题。</p>
    </header>
      <ul>{picks.map(row)}</ul>
      {unheard.length>0&&<p role="status">带回转箭头的录音未载入，点它可重试。没听完的不出题。</p>}
      <footer>
        <button className="grove-link" onClick={()=>playing?.batch?stopJapaneseSpeech():play(picks[0],1,picks.slice(1))}>
          {playing?.batch?<><Square/>停止连听</>:<><Headphones/>沿枝连听</>}
        </button>
        <button className="primary-action" disabled={eligible.length<2} onClick={()=>begin(eligible)}>
          {eligible.length<2?'开始听辨':'开始听辨 · '+eligible.length}<ArrowRight/>
        </button>
      </footer></>:finished?<><header>
        <h3>{total} 项里，听对了 {total-mistakes.length} 项</h3>
        <p>{mistakes.length?'再听一遍没分清的词，或顺着箭头回到原枝。':'点音量重听，或顺着箭头回树上接着探索。'}</p>
      </header>
      <ul>{(mistakes.length?mistakes:round.map(q=>q.piece)).map(row)}</ul>
      <footer>
        <button className="grove-link" onClick={()=>{stopJapaneseSpeech();start([]);}}><CornerUpLeft/>回到词单</button>
        <button className="primary-action" onClick={()=>begin(mistakes.length?mistakes:eligible)}>
          <Repeat2/>{mistakes.length?'再练没听准的':'再听一轮'}
        </button>
      </footer></>:<>
        <header>
          <span className="trail-meta">听辨　{i+1} / {total}</span>
          <h3>{current.piece.line?'这句话里用的是哪种表达？':'听到的是哪一项？'}</h3>
        </header>
        <div className="ear-players">
          {[1,.72].map((rate,k)=><button key={rate} onClick={()=>hear(current.piece,rate)}>
            {icon(current.piece,rate)}{playing?.id===current.piece.id&&playing.rate===rate?'停止播放':k?'慢听':'再听一次'}
          </button>)}
        </div>
        {unheard.includes(current.piece.id)&&<p role="status">录音没能载入，请重试或回到词单。</p>}
        <div className="ear-options">{current.options.map(p=><button key={p.id}
          data-tone={response===undefined?'':p===current.piece?'right':response===p.id?'miss':'other'}
          aria-pressed={response===p.id}
          disabled={!audible||response!==undefined} onClick={()=>{stopJapaneseSpeech();answer([...tried,p.id]);}}>
          {p.meaning}{response!==undefined&&p===current.piece&&<Check/>}
        </button>)}</div>
        {response!==undefined&&<div className="ear-proof">
          <p role="status">{response===current.piece.id?'听对了':'再听一次，比较这两项'}</p>
          <ul>{row(current.piece)}{response!==current.piece.id&&row(picks.find(p=>p.id===response)!)}</ul>
        </div>}
        <footer>
          <button className="grove-link" onClick={()=>{stopJapaneseSpeech();start([]);}}><CornerUpLeft/>回到词单</button>
          {response!==undefined&&<button className="primary-action" onClick={step}>
            {i+1===total?'回看这一轮':'下一项'}<Play/>
          </button>}
        </footer>
      </>}
  </div>;
}
