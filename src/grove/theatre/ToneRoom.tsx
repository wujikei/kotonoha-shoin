import { useEffect, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Check, ChevronDown, Headphones, Play, RotateCcw, Sprout, Square } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../../lib/audio';
import inflection from '../../data/inflection.json';
import { Listen, Ruby } from '../common';
import { plain } from '../text';
import { groveRecording } from '../speech';
import { type Tone, tones } from './tones';
import './tones.css';

type Take={id:string;ms:number;offset:number;pitch:number[];tail:number};
const recordings:Record<string,Take[]>=inflection;
const address=(take:Take)=>'/inflection/'+take.id+'.flac';
const key=(item:Tone)=>'scene-tone-'+item.id;
const route=(item:Tone)=>'#scene/tone/'+item.id;
const ab=['A','B'];

function question([a,b]:Take[]){
  const delta=a.tail-b.tail;
  if(Math.abs(delta)>=3 && Math.max(a.tail,b.tail)>=2){
    return {ask:'哪一遍的尾音上扬得更明显？',correct:delta>0?0:1,clue:'末尾有声部分的音高抬得更多。'};
  }
  if(Math.abs(delta)>=3 && Math.min(a.tail,b.tail)<=-2){
    return {ask:'哪一遍的尾音下降得更明显？',correct:delta<0?0:1,clue:'末尾有声部分的音高落得更多。'};
  }
  return {ask:'从开口到收声，哪一遍更长？',correct:a.ms>b.ms?0:1,clue:'这一遍多用了 '+(Math.abs(a.ms-b.ms)/1000).toFixed(2)+' 秒。'};
}

function Trace({take,end}:{take:Take;end:number}){
  const points=take.pitch.map((hz,i)=>{
    if(!hz)return '';
    const x=(take.offset+i*10)*600/end;
    const y=90-78*Math.log(hz/135)/Math.log(620/135);
    return (take.pitch[i-1]?'L':'M')+x.toFixed(1)+' '+y.toFixed(1);
  });
  return <svg aria-hidden="true" viewBox="0 0 600 100" preserveAspectRatio="none">
    <path d={points.join('')} vectorEffect="non-scaling-stroke" fill="none" stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5"/>
  </svg>;
}

function Lab({item}:{item:Tone}){
  const {practice}=useStudy();
  const [order,shuffle]=useState(()=>Math.random()<.5?0:1);
  const pair=recordings[item.id];
  const takes=[pair[order],pair[1-order]];
  const end=Math.max(...takes.map(t=>t.ms));
  const {ask,correct,clue}=question(takes);
  const [heard,mark]=useState(0);
  const [picked,choose]=useState<number>();
  const show=picked!==undefined;
  const [slow,pace]=useState(false);
  const [swapped,change]=useState(false);
  const [busy,wait]=useState('');
  const [playing,play]=useState('');
  const [failed,fail]=useState(false);
  const next=tones[tones.indexOf(item)+1];
  useEffect(()=>stopJapaneseSpeech,[]);
  function reset(){wait('');play('');}
  function speak(id:string,lines:[string,string?][],done:()=>void,tail?:Take){
    if(busy===id){stopJapaneseSpeech();return;}
    stopJapaneseSpeech();
    fail(false);wait(id);
    function one(i:number){
      const [line,url]=lines[i];
      const text=plain(line);
      speakJapanese(text,{
        rate:slow?.74:1,
        recording:url??groveRecording(text),
        interval:tail?[Math.max(0,tail.ms-575),tail.ms]:undefined,
        onStart:()=>play(id+':'+i),
        onError:()=>{reset();fail(true);},
        onCancel:reset,
        onEnd:()=>{
          if(i+1<lines.length)one(i+1);
          else{reset();done();}
        },
      });
    }
    one(0);
  }
  function listen(i:number,tail=false){
    speak((tail?'end':'full')+i,[[item.line,address(takes[i])]],()=>mark(last=>last|1<<i),tail?takes[i]:undefined);
  }
  function answer(i:number){
    stopJapaneseSpeech();
    choose(i);
    practice(key(item),i<0?{seen:1}:{seen:1,answer:i===correct?1:-1});
  }
  function again(){
    stopJapaneseSpeech();mark(0);fail(false);choose(undefined);change(false);shuffle(Math.random()<.5?0:1);
  }
  return <article className="tone-lab">
    <header>
      <div><h1>同一句，两种语气</h1><p>{item.prompt}</p></div>
      <button className="grove-link" aria-pressed={slow} onClick={()=>{stopJapaneseSpeech();pace(!slow);}}>
        {slow?'慢放 · 0.74×':'原速 · 1.0×'}
      </button>
    </header>
    <div className="tone-source"><Ruby line={item.line}/></div>
    <div className={'tone-listen'+(show?' measured':'')}>
      {takes.map((take,i)=><div className="tone-lane" key={take.id}>
        <button className="tone-take" aria-label={(busy==='full'+i?'停止 ':'听 ')+ab[i]} onClick={()=>listen(i)}>
          {busy==='full'+i?<Square/>:<Play/>}<b>{ab[i]}</b>
          {!show&&!!(heard&(1<<i))&&<Check aria-label="已听"/>}
        </button>
        {show&&<>
          <div className="tone-line" style={{width:100*take.ms/end+'%'}}>
            <Trace take={take} end={take.ms}/>
            {playing==='full'+i+':0'&&<i style={{animationDuration:take.ms/(slow?.74:1)+'ms'}}/>}
          </div>
          <div className="tone-tail">
            <span>{(take.ms/1000).toFixed(2)} 秒</span>
            <button className="grove-link" aria-label={'回听 '+ab[i]+' 的尾音'} onClick={()=>listen(i,true)}>
              {busy==='end'+i?<Square/>:<Headphones/>}尾音
            </button>
          </div>
        </>}
      </div>)}
    </div>
    {failed&&<p role="alert">这段没有载入，请重新播放。</p>}
    {!show?<div className="tone-probe">
      <p>{heard===3?ask:'先完整听过 A 和 B，再试着分辨。'}</p>
      <div>
        {heard===3&&ab.map((s,i)=><button key={s} onClick={()=>answer(i)}>选 {s}</button>)}
        <button className="grove-link" onClick={()=>answer(-1)}>直接看对照<ArrowRight/></button>
      </div>
    </div>:<>
      <div className="tone-analysis" aria-live="polite">
        <h2>{ask}</h2>
        <p>{picked>=0&&(picked===correct?'听出来了。':'再对比一次。')}<b>{ab[correct]}。</b>{clue}</p>
        <p>横向看时间，线越高，音调越高。空白处也可能有气声和辅音。</p>
        <details>
          <summary>曲线是怎么来的？</summary>
          <p>两条线使用同一个刻度。每隔 10 毫秒估计一次录音的基频；没有测到稳定音高的部分留空。上扬或下降看最后两组有声音高的中位数，每组最多 8 个点。</p>
          <p>这是两遍哈基米合成示读的实测结果，不能当作标准重音图。不同说话人也可能用不同的语气表达同一种意思。</p>
          <nav className="source-rail" aria-label="读音资料">
            <a href="https://www.fon.hum.uva.nl/praat/manual/Pitch.html" target="_blank" rel="noreferrer">Praat · 音高的测量</a>
            {item.id==='fine'&&<a href="https://pragmatics.gr.jp/content/files/proceedings/Proceedings_20_2025.pdf#page=130" target="_blank" rel="noreferrer">日本语用论学会 · 「大丈夫です」</a>}
          </nav>
        </details>
      </div>
      <div className="tone-contexts">
        <header>
          <h2>{item.title}</h2>
          <button className="grove-link" aria-pressed={swapped} onClick={()=>{stopJapaneseSpeech();change(!swapped);}}>
            <ArrowLeftRight/>{swapped?'换回原来两遍':'把两遍对调'}
          </button>
        </header>
        <p>{swapped?'台词和场合都没变。再听一遍，你还会作同样的判断吗？':'听听前后两句。语气是线索，不能单凭高低断定心意。'}</p>
        <div>
          {item.places.map(([place,a,b,note],j)=>{
            const i=order^Number(swapped)^j;
            const id='play'+j;
            const clip=address(takes[i]);
            return <section key={place}>
              <h3>{place}</h3>
              <ol>
                {[a,[item.line,''],b].map(([jp,zh],n)=><li key={n} data-active={playing===id+':'+n}>
                  <small>{n===1?ab[i]:'对方'}</small>
                  <div><Ruby line={jp}/>{zh&&<p>{zh}</p>}</div>
                  <Listen line={jp} compact label={'听'+place+'第'+(n+1)+'句'} recording={n===1?clip:undefined} rate={slow?.74:1}/>
                </li>)}
              </ol>
              <button className="tone-trio" onClick={()=>speak(id,[[a[0]],[item.line,clip],[b[0]]],
                ()=>practice(key(item),{seen:2<<j}))}>
                {busy===id?<><Square/>停止连听</>:<><Headphones/>连听三句 · {ab[i]}</>}
              </button>
              <p>{note}</p>
            </section>;
          })}
        </div>
      </div>
      <footer>
        <button className="grove-link" onClick={again}><RotateCcw/>重新盲听</button>
        <a className="grove-link" href={'#tree/'+encodeURIComponent(item.seed)}><Sprout/>展开「{item.seed}」</a>
        <a className="primary-action" href={next?route(next):'#scene'}>{next?'下一句':'回到情境听说'}<ArrowRight/></a>
      </footer>
    </>}
  </article>;
}

export default function ToneRoom({id}:{id?:string}){
  const {profile:{traces}}=useStudy();
  const item=tones.find(t=>t.id===id)??tones[0];
  return <div className="tone-room">
    <nav aria-label="换一句听">
      {tones.map(t=><a key={t.id} href={route(t)} aria-current={t===item?'page':undefined}>
        <span lang="ja">{plain(t.line)}</span>
        {traces[key(t)]?.answer===1?<Check aria-label="已听辨"/>:traces[key(t)]?.answer===-1?<RotateCcw aria-label="待复听"/>:null}
      </a>)}
    </nav>
    <div className="tone-select">
      <select value={item.id} aria-label="换一句听" onChange={e=>location.hash='#scene/tone/'+e.target.value}>
        {tones.map(t=><option key={t.id} value={t.id}>{plain(t.line)}　{traces[key(t)]?.answer===1?'✓':''}</option>)}
      </select>
      <ChevronDown size={17}/>
    </div>
    <Lab item={item} key={item.id}/>
  </div>;
}
