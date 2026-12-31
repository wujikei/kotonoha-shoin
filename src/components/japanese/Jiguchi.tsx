import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Check, Eye, Plus, Volume2 } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { useStudy } from '../../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../../lib/audio';
import frames from '../../data/jiguchi.json';
import { riddles, type Pun } from '../../data/riddles';
import '../../styles/facsimile.css';
import '../../styles/jiguchi.css';

type Letter = [char:string,x:number,y:number,w:number,h:number];
const panels = (frames as {page:number;box:number[];letters:Letter[]}[]).map((p,i)=>({...p,i,pun:riddles[i]}));
type Panel = typeof panels[number];
const index = ['一','二','三','四'];
const source = (n:number) => '/facsimile/jiguchi/00'+n+'.jpg';

function Crop({frame,rect}:{frame:number;rect:number[]}) {
  const [x,y,w,h] = rect;
  return <img src={source(frame)} decoding="async" draggable={false} alt="" width="6048" height="4032"
    style={{width:(6048/w*100)+'%',left:(-x/w*100)+'%',top:(-y/h*100)+'%'}}/>;
}

function Lens({frame,letter}:{frame:number;letter:Letter}) {
  const [,x,y,w,h]=letter;
  const size=Math.max(w,h)*1.42;
  return <span className="ji-lens"><Crop frame={frame} rect={[x+(w-size)/2,y+(h-size)/2,size,size]}/></span>;
}

function PanelImage({panel,active,pick}:{panel:Panel;active?:number;pick:(letter:number)=>void}) {
  const {page,letters,box,pun}=panel;
  const [x,y,w,h]=box;
  const mark=active===undefined?null:letters[active];
  function touch(event:MouseEvent<HTMLButtonElement>) {
    const bounds=event.currentTarget.getBoundingClientRect();
    const u=x+(event.clientX-bounds.left)*w/bounds.width, v=y+(event.clientY-bounds.top)*h/bounds.height;
    let best=0, distance=95;
    letters.forEach(([,a,b,c,d],i)=>{
      const delta=Math.hypot(Math.max(0,Math.abs(u-a-c/2)-c/2),Math.max(0,Math.abs(v-b-d/2)-d/2));
      if(delta<distance) {distance=delta;best=i;}
    });
    pick(best);
  }
  return <button className="ji-frame" aria-label={pun.cue+' · 点题字放大'} aria-pressed={!!mark}
    style={{aspectRatio:w+'/'+h,flexGrow:w*10/h}} onClick={touch}>
    <Crop frame={page} rect={box}/>
    {mark && <i aria-hidden style={{left:((mark[1]-x)/w*100)+'%',top:((mark[2]-y)/h*100)+'%',
      width:(mark[3]/w*100)+'%',height:(mark[4]/h*100)+'%'}}/>}
  </button>;
}

const confusions=['しつい','ふぶぷ','ばはぱ','入人八','つしう','るろそ','はほま','仙仏仁','人入八','水木永','のめぬ','鍋鋼鎧','笛笠筆','よりま','りいこ','まほは','さきち',
  '酒洒油','にたこ','どとゞ','らうろ','乳乱札','ぼほば','たなに','んえそ','弁井升','慶応喜','あおぬ','ゝゞく','関門開','やせゆ','いりこ',
  'こにい','なはみ','布有市','袋裳衣','ぱばは','めぬの','ごこに','もまし','だたな','鎧鍋銀','かやわ','きさち','納約内','豆互百','ぎきさ',
  'すむあ','時持詩','宜宣官','ぐくん','朝輪潮','湯場陽','三二王','郎郷良','蟹解魚','書画毎','出生山','五王三','烏鳥馬','賊財則','みめぬ',
  'ろるそ','くしゝ','鬼免兎','花草華','棒機林','夜衣変','番香留','ゞゝど','ぶふぷ','ゑえん','びひぴ','廻回迫','国因図','大太犬','音意立','げけは'];

function Quiz({frames,close,locate}:{frames:Panel[];close:()=>void;locate:(panel:number,letter:number)=>void}) {
  const [deck] = useState(()=>{
    const cards=frames.flatMap(p=>p.letters.map((letter,i)=>{
      const answer=letter[0];
      const choices=Array.from(confusions.find(s=>s.startsWith(answer))!);
      const pos=Math.floor(Math.random()*3);
      choices.unshift(...choices.splice(3-pos));
      return {panel:p.i,frame:p.page,letter,i,answer,choices};
    }));
    for(let i=cards.length-1;i>0;i--){
      const k=Math.floor(Math.random()*(i+1));
      [cards[k],cards[i]]=[cards[i],cards[k]];
    }
    return cards;
  });
  const [n,next]=useState(0);
  const [pick,choose]=useState('');
  const [hits,score]=useState(0);
  const card=deck[n];
  return <Dialog title="认一字" close={close} className="ji-drill">
    <div>
      {!card ? <>
        <p role="status">本幅 {deck.length} 个字，认对了 {hits} 个。</p>
        <button className="button-outline" onClick={close}>回到画页</button>
      </> : <>
        <small>本幅题字　{n+1} / {deck.length}</small>
        <Lens frame={card.frame} letter={card.letter}/>
        <p>这处墨迹对应今天的哪个字？</p>
        <div className="ji-letters" lang="ja">
          {card.choices.map(c=><button key={c} disabled={!!pick} data-hit={!!pick&&card.answer===c}
            data-miss={pick===c && card.answer!==c}
            onClick={()=>{choose(c);if(c===card.answer)score(hits+1);}}>{c}</button>)}
        </div>
        <p role="status">{pick && (pick===card.answer?'认对了。':'这里写的是「'+card.answer+'」。')}</p>
        <div className="ji-actions">
          <button className="text-link" onClick={()=>{locate(card.panel,card.i);close();}}>回画中看</button>
          <button className="button-outline" disabled={!pick} onClick={()=>{next(n+1);choose('');}}>{n+1<deck.length?'下一字':'看结果'}<ArrowRight/></button>
        </div>
      </>}
    </div>
  </Dialog>;
}

function WordLine({word}:{word:Pun['word']}) {
  const {profile,enqueueCardToFSRS}=useStudy();
  const [name,kana,meaning,example,translation]=word;
  const id='read-'+name+'-'+kana;
  const saved=!!profile.savedWords[id];
  return <div className="ji-word">
    <button onClick={()=>speakJapanese(name)} aria-label={'听单词：'+name}><Volume2/><b lang="ja">{name}</b>{name!==kana&&<span lang="ja">{kana}</span>}</button>
    <span>{meaning}</span>
    <button className="text-link" disabled={saved} onClick={()=>enqueueCardToFSRS(id,{word:name,reading:kana,meaning,example,translation})}>
      {saved?<><Check/>已加入</>:<><Plus/>加入复习</>}</button>
  </div>;
}

function Echoes({pun}:{pun:Pun}) {
  const [playing,play]=useState('');
  useEffect(()=>stopJapaneseSpeech,[]);
  const pair=[pun.print,pun.echo];
  return <>
    <div className="ji-hear">
      {pair.map(([label,kana],i)=>{
        const other=pair[1-i][1];
        const contrast=pun.basis!=='看图' && kana.length===other.length;
        const stop=()=>play('');
        return <button key={label} aria-pressed={playing===kana} aria-label={'听：'+label} onClick={()=>{
          if(playing===kana)stopJapaneseSpeech();
          else speakJapanese(label,{onStart:()=>play(kana),onEnd:stop,onCancel:stop,onError:stop});
        }}>
          <Volume2/><span lang="ja"><b>{label}</b><span>{Array.from(kana,(c,j)=>
            contrast && other[j]!==c?<em key={j}>{c}</em>:c)}</span></span>
        </button>;
      })}
    </div>
    <p>{pun.gloss}</p>
    <WordLine word={pun.word}/>
    {pun.walk && <a className="text-link ji-walk" href={'#atlas/'+pun.walk[0]}>去地图看{pun.walk[1]}<ArrowUpRight/></a>}
  </>;
}

function Leaf({frame,panels,go}:{frame:number;panels:Panel[];go:(n:number)=>void}) {
  const [which,set]=useState(0);
  const [letter,point]=useState(0);
  const [open,reveal]=useState(false);
  const [quiz,test]=useState(false);
  const head=useRef<HTMLDivElement>(null);
  const info=useRef<HTMLDivElement>(null);
  const current=panels[which];
  const {pun,letters}=current;
  const twin=panels.slice(which-which%2,which-which%2+2);
  const jump=(i:number,k=0)=>{
    if (i!==which) reveal(false);
    set(i);point(k);
  };
  useEffect(()=>{
    if (open && matchMedia('(max-width:800px)').matches) info.current?.scrollIntoView({block:'nearest'});
  },[open]);
  return <>
    <div className="ji-locator" ref={head}>
      <div>{panels.map((p,i)=><button key={p.i} aria-pressed={which===i} onClick={()=>jump(i)}>
        <small aria-hidden>{index[i]}</small><span>{p.pun.cue}</span></button>)}</div>
      <button className="text-link" onClick={()=>{stopJapaneseSpeech();test(true);}}><Eye/>认一字</button>
    </div>
    <div className="ji-study">
      <div className="ji-diptych">
        {twin.map(p=><PanelImage key={p.i} panel={p} active={p.i===current.i?letter:undefined}
          pick={k=>jump(p.i-panels[0].i,k)}/>)}
      </div>
      <section className="ji-slip" aria-label="题字对照">
        <div className="ji-letters" lang="ja">
          {letters.map(([c],i)=><button key={i} aria-label={'第'+(i+1)+'字：'+c} aria-pressed={letter===i} onClick={()=>point(i)}>{c}</button>)}
        </div>
        <div className="ji-detail" aria-live="polite">
          <Lens frame={frame} letter={letters[letter]}/>
          <b lang="ja">{letters[letter][0]}</b>
          <small>点画中字迹<br/>或释字对看</small>
        </div>
      </section>
      <div className="ji-reading" key={current.i}>
        <p className="ji-question">{pun.question}</p>
        <button className="text-link ji-open" aria-expanded={open} onClick={()=>reveal(!open)}>
          {open?'收起':pun.basis==='看图'?'看画中线索':pun.basis==='试读'?'试着对读':'听谐音典故'}<Plus/></button>
        {open && <div ref={info} className="ji-answer">
          <Echoes pun={pun}/>
        </div>}
        <button className="text-link ji-next" onClick={()=>{
          if(which+1===panels.length)go(frame+1);
          else {jump(which+1);head.current?.scrollIntoView({block:'nearest'});}
        }}>{which+1<panels.length?'下一格':frame===7?'看封底':'翻到下一幅'}<ArrowRight/></button>
      </div>
    </div>
    {quiz && <Quiz frames={panels} close={()=>test(false)} locate={(i,k)=>jump(i-panels[0].i,k)}/>}
  </>;
}

export default function Jiguchi({frame,go,sources,children}:{frame:number;go:(n:number)=>void;sources:()=>void;children:ReactNode}) {
  const [whole,show]=useState(false);
  const start=frame===1;
  const pages=panels.filter(p=>p.page===frame);
  return <section className="jiguchi" aria-label="江户谐音画">
    <div className="ji-mode choices">
      <button aria-pressed={!whole} onClick={()=>show(false)}>读画</button>
      <button aria-pressed={whole} onClick={()=>show(true)}>原幅</button>
    </div>
    {whole ? children : <>
      {pages.length ? <Leaf key={frame} frame={frame} panels={pages} go={go}/> :
        <div className="ji-jacket">
          <div><Crop frame={frame} rect={start?[907,541,2065,2895]:[2950,548,2071,2895]}/></div>
          <div>
            <small>江户黑本　·　富川房信 画</small>
            <h2 lang="ja">ぢぐち</h2>
            <button className="text-link" lang="ja" onClick={()=>speakJapanese('じぐち')}><Volume2/>じぐち</button>
            <p>{start?'花开在鬼的铁棒上，螃蟹来理发。江户人把一句耳熟的话换掉一两个音，再照着错话画出来，叫作「絵地口」。':'末页那声哈欠，是把武士脚下的马镫念错了。翻回开头，试试不看提示，找出鹤身边的「仙」字。'}</p>
            <p>{start?'全册八幅，二十格。先读右边。点字放大墨迹，或切到「原幅」连同封面、藏印和色标一起看。':'想换一套书体再认一次？去五十音，看看今天的手写假名还有哪些相似的地方。'}</p>
            {start ? <button className="button-outline" onClick={()=>go(2)}>翻开第一格<ArrowRight/></button> :
              <a className="text-link" href="#kana/pairs">练习形近假名<ArrowRight/></a>}
          </div>
        </div>}
      <button className="ji-source" onClick={sources}>国文研藏 · CODH 图版与释字　CC BY-SA 4.0　查看出处</button>
    </>}
  </section>;
}
