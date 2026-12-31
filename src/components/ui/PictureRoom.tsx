import { useCallback, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { ArrowRight, Check, ExternalLink, Headphones, Image, Plus, RotateCcw, Volume2, ZoomIn, ZoomOut } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { type Picture, fullPlateURL, plateURL } from '../../data/gallery';
import { playTactileSound, speakJapanese, stopJapaneseSpeech } from '../../lib/audio';
import { shuffle } from '../../lib/quiz';
import { Dialog } from './Dialog';

type Props = {
  gallery: Picture[]; index: number; change: (index:number)=>void;
  zoom: boolean; setZoom:(v:boolean)=>void; controls:ReactNode;
  view:'study'|'index'; show:(next?:'study'|'index')=>void;
  swipe:HTMLAttributes<HTMLDivElement>;
};

function Board({item, selected, zoom, setZoom, test, wrong, pick, swipe}: Pick<Props,'zoom'|'setZoom'|'swipe'> & {
  item: Picture; selected:number; test:boolean; wrong:number|null; pick:(i:number)=>void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<[number,number,number,number] | null>(null);
  const source = item.credit ?? (item.accession ? 'https://www.clevelandart.org/art/' + item.accession : null);
  const credit = item.artist + ' · ' + item.name + ' · ' + item.date;
  const [, , ,x,y] = item.words[selected];
  const pan = useCallback(() => {
    const node = viewport.current;
    if (!node || !zoom) return;
    node.scrollLeft = node.scrollWidth * x / 100 - node.clientWidth/2;
    node.scrollTop = node.scrollHeight * y / 100 - node.clientHeight/2;
  },[zoom,x,y]);
  useLayoutEffect(pan,[pan]);
  return <div className="art-board">
    <div ref={viewport} className={zoom ? 'art-viewport magnify' : 'art-viewport'} {...!zoom ? swipe : {}}
      onPointerDown={e=>{
        if (!zoom || e.pointerType!=='mouse' || e.button!==0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current=[e.clientX,e.clientY,e.currentTarget.scrollLeft,e.currentTarget.scrollTop];
      }} onPointerMove={e=>{
        if(!zoom || !drag.current) return;
        const [x0,y0,left,top] = drag.current;
        e.currentTarget.scrollLeft=left+x0-e.clientX;
        e.currentTarget.scrollTop=top+y0-e.clientY;
      }} onLostPointerCapture={()=>{drag.current=null;}}>
      <div className="art-full">
        <img src={fullPlateURL(item)} alt={item.alt} onLoad={pan} draggable={false} />
        {!zoom && item.words.map(([w,,, a,b],i) => <button key={w} className="pin"
          aria-label={test?'位置 '+'ABC'[i]:w} style={{left:a+'%',top:b+'%'}}
          aria-pressed={!test && selected===i} data-miss={test && wrong===i} onClick={()=>pick(i)}>
            {test && <span>{'ABC'[i]}</span>}
        </button>)}
      </div>
    </div>
    <div className="art-credit">
      {source ? <a href={source} target="_blank" rel="noreferrer">{credit}<ExternalLink size={13}/></a> : <span>{credit}</span>}
      {!test && <button onClick={()=>setZoom(!zoom)}>{zoom ? <ZoomOut/> : <ZoomIn/>}{zoom?'适应画面':'放大细看'}</button>}
    </div>
  </div>;
}

function Study({item,zoom,setZoom,controls,swipe,change,index}: Pick<Props,'zoom'|'setZoom'|'controls'|'swipe'|'change'|'index'> & {item:Picture}) {
  const {profile,enqueueCardToFSRS} = useStudy();
  const [selected, select] = useState(0);
  const [queue, prepare] = useState<number[]>([]);
  const [miss, setMiss] = useState<number|null>(null);
  const [solved, pass] = useState(false);
  const [hint, reveal] = useState(false);
  const testing = queue.length>0;
  const guessing = testing && !solved;
  const [word, reading, meaning] = item.words[selected];
  const [sentence, translation] = item.examples[selected];
  const key = 'picture-'+word;
  const saved = !!profile.savedWords[key];

  function ask(list:number[]) {
    setZoom(false);
    pass(false);
    setMiss(null);
    reveal(false);
    prepare(list);
    if (list.length) speakJapanese(item.words[list[0]][0],{rate:.88});
    else stopJapaneseSpeech();
  }
  function pick(i:number) {
    if (guessing) {
      if (i!==queue[0]) {
        setMiss(i);
        playTactileSound('soft-error',profile.soundEnabled);
        return;
      }
      pass(true);
    }
    select(i);
    speakJapanese(item.words[i][0],{rate:.85});
  }
  const target = item.words[queue[0]];
  return <div className="art-study">
    <Board item={item} selected={selected} zoom={zoom} setZoom={setZoom} test={guessing} wrong={miss} pick={pick} swipe={swipe}/>
    <div className={'picture-lexicon'+(testing?' finding':'')}>
      {!testing
        ? <div className="choices">{item.words.map(([w],i)=><button lang="ja" key={w} aria-pressed={i===selected} onClick={()=>pick(i)}>{w}</button>)}</div>
        : <div className="hunt-mode">
          <span>{4-queue.length} / 3　{solved?'找到了':'听音找物'}</span>
          <button className="text-link" onClick={()=>ask([])}>回到看画</button>
        </div>}
      {guessing ? <div className="listen-find">
        <h3>听一听，点出画里的位置</h3>
        <div>
          <button className="button-outline" onClick={()=>speakJapanese(target[0],{rate:.8})}><Volume2/>再听一次</button>
          <button className="text-link" onClick={()=>reveal(!hint)}>{hint?'收起提示':'给点提示'}</button>
        </div>
        <p role="status">{hint ? target[1]+' · '+target[2] : miss!==null && '那里是“'+item.words[miss][2]+'”，再找找看。'}</p>
      </div> : <>
        <div className="picture-word" key={word}>
          <strong lang="ja" data-size={word.length}>{word}</strong><div>{reading}<br/>{meaning}</div>
          <button className="icon-button" aria-label={'朗读'+word} onClick={()=>pick(selected)}><Volume2/></button>
        </div>
        <button className="button-outline" disabled={saved} onClick={()=>enqueueCardToFSRS(key,{word,reading,meaning,example:sentence,translation})}>
          {saved ? <Check/> : <Plus/>}{saved?'已加入复习':'加入复习'}
        </button>
        <button className="example-line" onClick={()=>speakJapanese(sentence)} lang="ja">{sentence}<Volume2/></button>
        <p>{translation}</p>
        {testing ? <button className="text-link hunt-link" onClick={()=>queue.length===1?change(index+1):ask(queue.slice(1))}>
          {queue.length===1?'看下一幅':'听下一个词'}<ArrowRight/></button>
          : <button className="text-link hunt-link" onClick={()=>ask(shuffle([0,1,2]))}><Headphones/>听音找物</button>}
      </>}
      {!testing && controls}
    </div>
  </div>;
}

export default function PictureRoom(props: Props) {
  const {profile,setCover} = useStudy();
  const {gallery,index,show,view,change} = props;
  const item = gallery[index];
  const active = profile.covers[profile.theme] ?? String(gallery[0].id);
  const pinned = String(item.id)===active;
  const browsing = view==='index';
  const tools = <div className="picture-tools">
    {browsing ? <button className="text-link" onClick={()=>show('study')}>返回画面</button> :
      <button className="text-link" disabled={pinned} aria-pressed={pinned}
        onClick={()=>setCover(index===0?undefined:String(item.id))}>
        {pinned?<Check/>:<Image/>}{pinned?'当前封面':'设为封面'}
      </button>}
    {profile.covers[profile.theme] && <button className="text-link" onClick={()=>{ setCover(undefined); change(0); show('study'); }}>
      <RotateCcw/>默认封面</button>}
  </div>;
  return <Dialog key={view} className="art-dialog" title={browsing?'图版目录':'看画学词'} close={()=>show()} tools={tools}>
    {browsing ? <div className="picture-index">
      {gallery.map((p,i)=><button key={p.id} aria-current={i===index?'true':undefined} aria-label={p.name} onClick={()=>{change(i);show('study');}}>
        <div className="print-window"><img src={plateURL(p)} loading="lazy" decoding="async" alt="" style={{objectPosition:'50% '+(p.focus??50)+'%'}}/></div>
        <div><span lang="ja">{p.name}</span>{active===String(p.id) && <Image aria-label="当前封面"/>}</div>
        <small lang="ja">{p.artist}</small>
      </button>)}
    </div> : <Study key={item.id} item={item} {...props}/>}
  </Dialog>;
}
