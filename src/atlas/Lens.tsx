import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import './lens.css';

type Point=[number,number];
type Camera={x:number;y:number;k:number};
type Contact={from:Point;at:Point};
type Frame={width:number;height:number;w:number;h:number;fit:number};
const clamp=(n:number,max:number)=>Math.min(max,Math.max(-max,n));
const distance=(a:Point,b:Point)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const middle=(a:Point,b:Point):Point=>[(a[0]+b[0])/2,(a[1]+b[1])/2];

export function Lens({src,alt,turn,detail}:{
  src:string;alt:string;turn?:(n:number)=>void;detail?:Point;
}){
  const box=useRef<HTMLDivElement>(null);
  const photo=useRef<HTMLImageElement>(null);
  const frame=useRef<Frame|null>(null);
  const camera=useRef<Camera>({x:0,y:0,k:0});
  const pointers=useRef(new Map<number,Contact>());
  const intent=useRef<'pinch'|'tap'|'pan'>('tap');
  const [level,show]=useState({ratio:0,fit:true});
  const [failed,fail]=useState(false);
  const [attempt,retry]=useState(0);

  function position(x:number,y:number,k:number){
    const m=frame.current!;
    k=Math.max(m.fit,Math.min(1,k));
    x=clamp(x,Math.max(0,(m.w*k-m.width)/2));
    y=clamp(y,Math.max(0,(m.h*k-m.height)/2));
    camera.current={x,y,k};
    photo.current!.style.transform='translate(-50%, -50%) translate('+x+'px,'+y+'px) scale('+k+')';
    const ratio=Math.round(k*100),fit=k===m.fit;
    show(v=>v.ratio===ratio&&v.fit===fit?v:{ratio,fit});
  }
  function measure(){
    const img=photo.current!,el=box.current!;
    const w=img.naturalWidth,h=img.naturalHeight;
    const width=el.clientWidth,height=el.clientHeight;
    if(!w||!h||!width||!height)return;
    const fit=Math.min(1,width/w,height/h);
    const old=frame.current;
    frame.current={width,height,w,h,fit};
    const {x,y,k}=camera.current;
    if(old)return position(x,y,old.fit===k?fit:k);
    if(!detail)return position(0,0,fit);
    const zoom=Math.min(1,fit*3.2);
    position((.5-detail[0]/100)*w*zoom,(.5-detail[1]/100)*h*zoom,zoom);
  }
  function resize(factor:number,before:Point=[0,0],after=before){
    const m=frame.current;
    if(!m)return;
    const {x,y,k}=camera.current;
    const z=Math.max(m.fit,Math.min(1,k*factor));
    position(after[0]-(before[0]-x)*z/k,after[1]-(before[1]-y)*z/k,z);
  }
  function local(x:number,y:number):Point{
    const rect=box.current!.getBoundingClientRect();
    return [x-rect.left-rect.width/2,y-rect.top-rect.height/2];
  }
  const updateBounds=useEffectEvent(measure);
  useLayoutEffect(()=>{
    const el=box.current!;
    const observer=new ResizeObserver(updateBounds);
    observer.observe(el);
    const wheel=(e:WheelEvent)=>{
      if(!frame.current)return;
      e.preventDefault();
      resize(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?.06:.002),.42)),local(e.clientX,e.clientY));
    };
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>{observer.disconnect();el.removeEventListener('wheel',wheel);};
  },[]);
  useEffect(()=>{
    const navigate=(e:globalThis.KeyboardEvent)=>{
      if(!turn||!level.fit||e.defaultPrevented)return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();turn(e.key==='ArrowRight'?1:-1);
      }
    };
    document.addEventListener('keydown',navigate);
    return ()=>document.removeEventListener('keydown',navigate);
  },[turn,level.fit]);

  function grab(e:PointerEvent<HTMLDivElement>){
    if(e.button!==0||!frame.current)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const point=local(e.clientX,e.clientY);
    pointers.current.set(e.pointerId,{from:point,at:point});
    intent.current=pointers.current.size>1?'pinch':'tap';
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const finger=pointers.current.get(e.pointerId);
    if(!finger)return;
    const a=finger.at,b=local(e.clientX,e.clientY);
    const mate=[...pointers.current.values()].find(f=>f!==finger);
    if(mate){
      const gap=distance(a,mate.at);
      if(gap>=3)resize(distance(b,mate.at)/gap,middle(a,mate.at),middle(b,mate.at));
    }else{
      if(intent.current==='tap'&&distance(finger.from,b)>5)intent.current='pan';
      if(intent.current!=='tap')resize(1,a,b);
    }
    finger.at=b;
  }
  function release(e:PointerEvent<HTMLDivElement>){
    const finger=pointers.current.get(e.pointerId);
    if(!finger)return;
    pointers.current.delete(e.pointerId);
    const dx=finger.at[0]-finger.from[0],dy=finger.at[1]-finger.from[1];
    if(intent.current==='tap'&&distance(finger.from,local(e.clientX,e.clientY))<=6){
      resize(level.fit?3:0,finger.from,[0,0]);
    }else if(intent.current==='pan'&&level.fit&&Math.abs(dx)>Math.max(58,Math.abs(dy)*1.4)){
      turn?.(dx<0?1:-1);
    }
  }
  function key(e:KeyboardEvent){
    if(!frame.current)return;
    const {x,y,k}=camera.current;
    const shift:Record<string,Point>={ArrowLeft:[68,0],ArrowUp:[0,68],ArrowRight:[-68,0],ArrowDown:[0,-68]};
    if(e.key==='Enter'||e.key===' ')resize(level.fit?3:0);
    else if(e.key==='+'||e.key==='=')resize(1.5);
    else if(e.key==='-')resize(1/1.5);
    else if(e.key==='0')resize(0);
    else if(e.key==='1')resize(1/k);
    else if(!level.fit&&Object.hasOwn(shift,e.key)){
      const [a,b]=shift[e.key];
      position(x+a,y+b,k);
    }else return;
    e.preventDefault();
  }
  return <div className="print-lens">
    <div className="zoom-window" ref={box} tabIndex={0} data-fit={level.fit} data-ready={!!level.ratio}
      role="group" aria-label="点按或滚轮缩放，拖动画面。键盘加减号缩放，方向键移动，0 复原。" onKeyDown={key}
      onPointerDown={grab} onPointerMove={move} onPointerUp={release} onLostPointerCapture={e=>pointers.current.delete(e.pointerId)}>
      <img key={attempt} src={src} ref={photo} alt={alt} onLoad={measure} onError={()=>fail(true)} draggable={false}/>
      {failed?<button onClick={()=>{fail(false);retry(n=>n+1);}}>重新加载原图</button>:!level.ratio&&<p role="status">正在展开原图…</p>}
    </div>
    <div className="lens-tools">
      <button className="icon-button" aria-label="缩小原图" disabled={level.fit} onClick={()=>resize(1/1.6)}><Minus/></button>
      <output>{level.ratio?level.ratio+'%':'—'}</output>
      <button className="icon-button" aria-label="放大原图" disabled={!level.ratio||level.ratio>=100} onClick={()=>resize(1.6)}><Plus/></button>
      <button aria-label="查看原始尺寸" aria-pressed={level.ratio===100} onClick={()=>resize(Infinity)}>1:1</button>
      <button aria-label="适合窗口" aria-pressed={level.fit} onClick={()=>resize(0)}><Maximize/></button>
    </div>
  </div>;
}
