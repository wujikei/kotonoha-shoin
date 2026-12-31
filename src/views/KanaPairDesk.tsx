import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Pause, PenLine, Play, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { SEION_KANA } from '../data/kanaData';
import { kanaPairs, pairName, pairVoice, type Contrast } from '../data/kanaPairs';
import { getRoute } from '../data/navigation';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { sample, type InkLine } from '../lib/penGuide';
import { shuffle } from '../lib/quiz';
import { BrushRoom } from '../components/japanese/BrushRoom';
import { Grid } from '../components/japanese/InkSurface';
import { Dialog } from '../components/ui/Dialog';
import '../styles/pairs.css';

type Letter = Contrast['letters'][number];
const styles = { pen:'手写', mincho:'明朝体', gothic:'黑体', brush:'毛笔' };
const faces = { mincho:'しっぽり明朝', gothic:'Zen 角ゴシック New', brush:'Yuji Syuku' };
type Style = keyof typeof styles;
function lookup(char:string) {
  const k = SEION_KANA.find(k=>k.katakana===char||k.hiragana===char)!;
  return { phone:k.hiragana, roman:k.romaji, paths:char===k.katakana?k.strokesKata:k.strokesHira };
}

function LetterForm({ item, ratio, mode, pause }: { item:Letter; ratio:number; mode:Style; pause:()=>void }) {
  const [char,cue,at,,,from=0,to=1] = item;
  const { phone, roman, paths } = lookup(char);
  const [open,show] = useState(false);
  const [ink,change] = useState<InkLine[]>([]);
  const focus = at-1;
  const [x,y,angle] = useMemo(()=>{
    const { points } = sample(paths[focus]);
    const i = Math.round(from*24);
    const [x,y] = points[i], [a,b] = points[Math.min(i+3,24)];
    return [x,y,Math.atan2(b-y,a-x)*180/Math.PI];
  },[paths,focus,from]);
  const amount = (n:number) => Math.min(1,Math.max(0,ratio*paths.length-n));
  const highlight = Math.max(0,Math.min(amount(focus),to)-from);
  function write(){
    stopJapaneseSpeech();
    pause();
    show(true);
  }
  return <figure>
    <button className="type-specimen" onClick={write} aria-label={'放大练写'+char}>
      {mode==='pen' ? <svg viewBox="0 0 109 109" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <Grid paths={paths}/>
        {paths.map((d,i)=>amount(i)>0 && <path d={d} key={i} stroke="currentColor" pathLength="1" strokeDasharray={amount(i)+' 2'} />)}
        <g className="pair-accent">
          {highlight>0 && <path d={paths[focus]} stroke="currentColor" pathLength="1"
            strokeDasharray={highlight+' 2'} strokeDashoffset={-from} />}
          <g transform={'translate('+x+' '+y+') rotate('+angle+')'}>
            <circle fill="currentColor" stroke="var(--bg-surface)" strokeWidth=".9" r="2.9"/>
            {ratio===1&&<path d="M4 0H10L7.8-1.5M10 0L7.8 1.5" stroke="var(--bg-surface)" strokeWidth=".8"/>}
          </g>
        </g>
      </svg> : <span data-font={mode} lang="ja">{char}</span>}
      <PenLine aria-hidden />
    </button>
    <figcaption>
      <button className="pair-voice" onClick={()=>speakJapanese(phone,{rate:.88})} aria-label={'听'+char}>
        <b lang="ja">{char}</b>{roman} <Volume2/>
      </button>
      <p>{cue}</p>
    </figcaption>
    {open && <BrushRoom char={char} paths={paths} guide lines={ink} change={change} close={()=>show(false)} />}
  </figure>;
}

function PairHearing({ pair, queue, close, next }: { pair:Contrast; queue:Letter[]; close:()=>void; next:()=>void }) {
  const { profile, enqueueCardToFSRS, markContrast } = useStudy();
  const [turn,select] = useState(0);
  const [choice,pick] = useState<Letter>();
  const [target,,,word,gloss] = queue[turn];
  const [before,after] = word.split(target);
  const read = pairVoice(word);
  const answer = choice?.[0]===target;
  const last = turn===queue.length-1;
  const key = 'contrast-'+word;
  const saved = !!profile.fsrsCards[key];
  const listen = useRef<HTMLButtonElement>(null);
  useEffect(()=>stopJapaneseSpeech,[]);
  function check(item:Letter) {
    pick(item);
    if(item[0]===target) {
      speakJapanese(read,{rate:.85});
      if(last)markContrast(pairName(pair));
    } else speakJapanese(lookup(item[0]).phone);
  }
  function advance(){
    if(last) { next(); return; }
    pick(undefined);
    select(turn+1);
    listen.current?.focus();
    speakJapanese(pairVoice(queue[turn+1][3]));
  }
  return <Dialog title="听词补字" close={close} className="pair-hearing">
    <div className="pair-paper">
      <div className="shot-label"><span>听这个词，补上空缺的假名</span><span>{turn+1} / {queue.length}</span></div>
      <p className="fill-word" lang="ja">{before}<b>{answer?target:'　'}</b>{after}</p>
      <div className="button-row">
        <button ref={listen} className="text-link" onClick={()=>speakJapanese(read)}><Volume2/>再听一次</button>
        <button className="text-link" onClick={()=>speakJapanese(read,{rate:.72})}>慢速</button>
      </div>
      <div className="pair-options">
        {pair.letters.map(item=><button key={item[0]} lang="ja" disabled={answer} onClick={()=>check(item)}
          aria-pressed={choice===item} data-right={choice===item&&answer}>{item[0]}</button>)}
      </div>
      <div role="status" className="pair-result">
        {choice && (answer?<><p>{gloss}</p>
          <button className="text-link" disabled={saved} onClick={()=>enqueueCardToFSRS(key,{
            word, reading:read, meaning:gloss, example:'', translation:'',
          })}>{saved?'已加入复习':'把这个词加入复习'}</button></>:
          <p>刚选的是「{choice[0]}」{lookup(choice[0]).roman}。{choice[1]}再听一次试试。</p>)}
      </div>
      {answer && <div className="pair-finish">
        {last && <span><Check/>这组听完了</span>}
        <button className="primary-action" onClick={advance}>{last?'比较下一组':'听下一个词'}<ArrowRight/></button>
      </div>}
    </div>
  </Dialog>;
}

function Spread({ pair, next }:{ pair:Contrast; next:()=>void }) {
  const [mode,setMode] = useState<Style>('pen');
  const [ratio,setRatio] = useState(1);
  const [running,play] = useState(false);
  const [queue,test] = useState<Letter[]>();
  const start = useRef(0);
  useEffect(()=>{
    if(!running)return;
    let frame=0;
    function tick(now:number){
      const progress=Math.min(1,(now-start.current)/2650);
      setRatio(Math.max(0,progress));
      if(progress<1)frame=requestAnimationFrame(tick);
      else play(false);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[running]);
  function toggle(){
    if(!running){
      const offset=ratio===1?0:ratio;
      start.current=performance.now()-offset*2650;
      setRatio(offset);
    }
    play(!running);
  }
  function exercise() {
    play(false);
    const words = shuffle(pair.letters);
    speakJapanese(pairVoice(words[0][3]));
    test(words);
  }
  const stylesList=Object.keys(styles) as Style[];
  return <article className="pair-spread">
    <header>
      <h2>{pair.question}</h2>
      <div className="choices">{stylesList.map(key=><button key={key} aria-pressed={mode===key}
        onClick={()=>{play(false);setMode(key);}}>{styles[key]}</button>)}</div>
    </header>
    <p>{pair.focus}</p>
    <div className="pair-letters">
      {pair.letters.map(item=><LetterForm key={item[0]} item={item} ratio={ratio} mode={mode} pause={()=>play(false)}/>)}
    </div>
    <div className="pair-control">
      {mode==='pen'?<>
        <button className="text-link" onClick={toggle}>
          {running?<Pause/>:<Play/>}{running?'暂停':ratio<1?'继续':'同步笔顺'}
        </button>
        <input type="range" min="0" max="1000" value={Math.round(1000*ratio)} aria-label="同步笔顺进度"
          aria-valuetext={Math.round(ratio*100)+'%'} onChange={e=>{play(false);setRatio(+e.target.value/1000);}}/>
      </>:<span><b lang="ja">{faces[mode]}</b>　切回手写看笔顺</span>}
      <button className="primary-action" onClick={exercise}><Volume2/>听词补字</button>
    </div>
    {queue && <PairHearing pair={pair} queue={queue} close={()=>test(undefined)} next={next}/>}
  </article>;
}

export function KanaPairDesk() {
  const { profile } = useStudy();
  const [index,setIndex] = useState(()=>Math.max(0,kanaPairs.findIndex(p=>pairName(p)===getRoute().rest[1])));
  const current = kanaPairs[index];
  const completed = profile.contrastSets;
  const count = kanaPairs.filter(p=>completed.includes(pairName(p))).length;
  const category = (pair:Contrast) => pair.letters[0][0]<'ァ'?'平假名':'片假名';
  function choose(n:number) {
    stopJapaneseSpeech();
    const i=(n+kanaPairs.length)%kanaPairs.length;
    setIndex(i);
    history.replaceState(history.state,'','#kana/pairs/'+pairName(kanaPairs[i]));
  }
  return <section className="pair-desk">
    <aside>
      <header>
        <button aria-label="上一组" className="icon-button" onClick={()=>choose(index-1)}><ChevronLeft/></button>
        <label className="pair-selector">
          <span>{category(current)}　<b lang="ja">{pairName(current)}</b> <ChevronDown/></span>
          <select aria-label="选择字组" value={index} onChange={e=>choose(+e.target.value)}>
            {kanaPairs.map((p,i)=><option key={i} value={i}>{category(p)}　{pairName(p)}{completed.includes(pairName(p))?' ✓':''}</option>)}
          </select>
        </label>
        <span className="pair-total">已听辨 {count} / {kanaPairs.length} 组</span>
        <button aria-label="下一组" className="icon-button" onClick={()=>choose(index+1)}><ChevronRight/></button>
      </header>
      {['片假名','平假名'].map(script=><div className="pair-index" key={script}>
        <h3>{script}</h3>
        <div>{kanaPairs.map((p,i)=>category(p)===script&&<button key={i} onClick={()=>choose(i)} lang="ja" aria-pressed={index===i}>
          {pairName(p)}{completed.includes(pairName(p))&&<Check aria-label="听辨完成"/>}
        </button>)}</div>
      </div>)}
    </aside>
    <div>
      <Spread key={index} pair={current} next={()=>choose(index+1)}/>
      <div className="pair-colophon">
        <span>点大字放大练写</span>
        <a href="https://kanjivg.tagaini.net/" target="_blank" rel="noreferrer">笔顺 · KanjiVG / Ulrich Apel · CC BY-SA 3.0</a>
      </div>
    </div>
  </section>;
}
