import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ArrowLeftRight, Crosshair, Minus, Plus, ScanLine, Volume2 } from 'lucide-react';
import { Dialog } from '../components/ui/Dialog';
import { speakJapanese } from '../lib/audio';
import { clamp, coordinates, metersAt, type Point } from './space';
import { questions } from './phrases';
import type { City, Spot } from './gazetteer';
import './aerial.css';

const periods=[
  ['ort_USA10','1945–50','png'],['ort_old10','1961–69','png'],
  ['gazo1','1974–78','jpg'],['gazo4','1987–90','jpg'],['std','地形图','png'],
  ['seamlessphoto','较新航照','jpg'],
] as const;
type Position={x:number;y:number;z:number};
type Shape={w:number;h:number};

function sheets(place:Position,{w,h}:Shape) {
  const density=window.devicePixelRatio>1.45&&place.z<17?2:1;
  const size=256/density;
  const k=2**(place.z-8);
  const left=Math.round(place.x*k-w/2),top=Math.round(place.y*k-h/2);
  const items:{path:string;style:CSSProperties}[]=[];
  for(let i=Math.floor(left/size);i*size<left+w;i++){
    for(let j=Math.floor(top/size);j*size<top+h;j++){
      const path=[place.z+(density-1),i,j].join('/');
      items.push({path,style:{left:i*size-left,top:j*size-top,width:size,height:size}});
    }
  }
  return items;
}

function Mosaic({period,tiles,clip}:{period:number;tiles:ReturnType<typeof sheets>;clip?:number}){
  const [source,title,ext]=periods[period];
  const [lost,mark]=useState<Set<string>>(()=>new Set());
  const [loaded,done]=useState<Set<string>>(()=>new Set());
  const count=tiles.filter(t=>loaded.has(t.path)).length;
  const missing=tiles.filter(t=>lost.has(t.path)).length;
  return <div className="air-mosaic" aria-label={title} style={clip===undefined?undefined:{clipPath:'inset(0 '+(100-clip)+'% 0 0)'}}>
    {tiles.map(({path,style})=>lost.has(path)?
      <div className="air-missing" key={path} style={style}>图幅缺失</div>:
      <img alt="" aria-hidden key={path} draggable={false} style={style} decoding="async" referrerPolicy="no-referrer"
        src={'https://cyberjapandata.gsi.go.jp/xyz/'+source+'/'+path+'.'+ext}
        onLoad={()=>done(old=>new Set(old).add(path))}
        onError={()=>mark(old=>new Set(old).add(path))}/>)}
    <output>{missing===tiles.length?'此处暂无图片':missing+count<tiles.length?'取图中…':title}</output>
  </div>;
}

const pos=(p:PointerEvent<HTMLElement>)=>[p.clientX,p.clientY] as Point;

function Compare({anchor}:{anchor:Spot|City}){
  const [old,choose]=useState(2);
  const [attempt,retry]=useState(0);
  const [split,slide]=useState(50);
  const [shape,measure]=useState<Shape>();
  const origin={x:anchor.x,y:anchor.y,z:15};
  const [place,move]=useState<Position>(origin);
  const [hint,read]=useState(false);
  const grip=useRef<{x:number;y:number;from:Position;divider:boolean;id:number}>(null);
  const plane=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const frame=plane.current!;
    const observer=new ResizeObserver(()=>{
      measure({w:frame.clientWidth,h:frame.clientHeight});
    });
    observer.observe(frame);
    return ()=>observer.disconnect();
  },[]);
  const tiles=shape?sheets(place,shape):[];
  const [lng,lat]=coordinates(place.x,place.y);
  const scale=2**(place.z-8);
  const meter=metersAt(place.y)/scale;
  const distance=meter>=5?500:meter>=2.35?250:meter>=1.45?150:meter>=.8?80:50;
  const zoom=(val:number)=>move(p=>({...p,z:clamp(p.z+val,14,17)}));
  const drift=(x:number,y:number,from:Position)=>move({
    x:clamp(from.x+x/scale,anchor.x-220,anchor.x+220),
    y:clamp(from.y+y/scale,anchor.y-220,anchor.y+220),z:from.z,
  });
  const question=questions[5];
  return <>
    <div className="air-years" aria-label="左侧图层">
      {periods.slice(0,-1).map(([,name],i)=><button type="button" key={name} onClick={()=>choose(i)} aria-pressed={i===old}>{name}</button>)}
    </div>
    <div className="air-frame" ref={plane} tabIndex={0} aria-label="航照对照，方向键移动，加减号缩放"
      onDoubleClick={()=>zoom(1)}
      onKeyDown={e=>{
        if(e.key==='ArrowUp')drift(0,-66,place);
        else if(e.key==='ArrowDown')drift(0,66,place);
        else if(e.key==='ArrowRight')drift(66,0,place);
        else if(e.key==='ArrowLeft')drift(-66,0,place);
        else if(e.key==='+'||e.key==='=')zoom(1);
        else if(e.key==='-')zoom(-1);
        else return;
        e.preventDefault();
      }}
      onPointerDown={e=>{
        if(e.button!==0||grip.current||!shape)return;
        const [x,y]=pos(e);
        e.currentTarget.setPointerCapture(e.pointerId);
        const cursor=x-e.currentTarget.getBoundingClientRect().left;
        grip.current={x,y,from:place,id:e.pointerId,divider:Math.abs(cursor-shape.w*split/100)<25};
      }}
      onPointerMove={e=>{
        const active=grip.current;
        if(!active||active.id!==e.pointerId||!shape)return;
        if(active.divider){
          const x=e.clientX-e.currentTarget.getBoundingClientRect().left;
          slide(clamp(Math.round(100*x/shape.w),0,100));
        }else drift(active.x-e.clientX,active.y-e.clientY,active.from);
      }}
      onLostPointerCapture={e=>{if(e.pointerId===grip.current?.id)grip.current=null;}}>
      {!!tiles.length&&<>
        <Mosaic period={5} tiles={tiles} key={'latest'+attempt}/>
        <Mosaic period={old} tiles={tiles} clip={split} key={old+':'+attempt}/>
      </>}
      <b className="air-cross" style={{left:'calc(50% + '+(anchor.x-place.x)*scale+'px)',top:'calc(50% + '+(anchor.y-place.y)*scale+'px)'}}/>
      <i className="air-wipe" style={{left:split+'%'}}><ArrowLeftRight/></i>
      <div className="air-scale" style={{width:distance/meter}}>{distance} m</div>
      <div className="air-actions" onPointerDown={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
        <button title="回到地名点" aria-label="回到地名点" onClick={()=>move(origin)}><Crosshair/></button>
        <button disabled={place.z===17} onClick={()=>zoom(1)} aria-label="放大航照"><Plus/></button>
        <button disabled={place.z===14} onClick={()=>zoom(-1)} aria-label="缩小航照"><Minus/></button>
      </div>
    </div>
    <label className="air-slider">{periods[old][1]}<input min="0" max="100" aria-label="调节左侧图像占比" value={split} type="range"
      onChange={e=>slide(Number(e.currentTarget.value))}/>较新航照</label>
    <div className="air-notes">
      <div>
        <button lang="ja" className="place-call" onClick={()=>{speakJapanese(question[0]);read(true);}}><Volume2/>{question[0]}</button>
        {hint&&<p>{question[1]}　{question[2]}</p>}
      </div>
      <span>{lat.toFixed(4)}°N　{lng.toFixed(4)}°E</span>
      <p>拖动分界线比较两侧，拖动图面平移。航照按批次拼接，年份及覆盖范围因地而异；斜纹表示未覆盖或网络未能读入。<button onClick={()=>retry(n=>n+1)}>重新取图</button></p>
      <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noreferrer">出典：国土地理院 · 地理院タイル</a>
    </div>
  </>;
}

export function Aerial({anchor}:{anchor:City|Spot}) {
  const [open,set]=useState(false);
  return <>
    <button onClick={()=>set(true)} className="air-open"><ScanLine/>航照今昔对比<small>联网</small></button>
    {open&&<Dialog title={anchor.name+' · 航照对读'} close={()=>set(false)} className="air-viewer"><Compare anchor={anchor}/></Dialog>}
  </>;
}
