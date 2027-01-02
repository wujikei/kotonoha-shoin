import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Crosshair, Maximize, Minus, Plus, Undo2 } from 'lucide-react';
import { arc, fit, layout, zoom, type Camera, type Position, type XY } from './layout';
import type { Branch } from '../types';

interface Props {
  nodes:Branch[]; focus:number; busy:number; undo?():void; tap:(i:number)=>void;
  inspect:(i:number)=>void; reposition:(i:number,dx:number,dy:number)=>void;
}

const distance=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y);
const midpoint=(a:XY,b:XY)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const pose=({x,y}:XY)=>'translate3d('+x+'px,'+y+'px,0)';

function Overview({points,focus,view,width,height,go}:{
  points:Position[];focus:number;view:Camera;width:number;height:number;go:(view:Camera)=>void;
}){
  const ref=useRef<HTMLCanvasElement>(null);
  const map=useMemo(()=>fit(points,172,106,1,.00001),[points]);
  const x=86+map.x, y=53+map.y;
  const ratio=map.scale/view.scale;
  useLayoutEffect(()=>{
    const el=ref.current!;
    const ctx=el.getContext('2d');
    if(!ctx)return;
    const styles=getComputedStyle(el);
    ctx.setTransform(2,0,0,2,0,0);
    ctx.clearRect(0,0,172,106);
    ctx.fillStyle=styles.color;
    for(const p of points){
      if(p.i===focus)continue;
      const w=Math.max(2,p.width*map.scale*.83),h=Math.max(2,p.height*map.scale*.81);
      ctx.fillRect(x+p.x*map.scale-w/2,y+p.y*map.scale-h/2,w,h);
    }
  },[x,y,map.scale,points,focus]);
  const current=points.find(p=>p.i===focus)??points[0];
  return <button className="tree-map" title="点缩略图移动视野" aria-label="缩略图，回到选中词" onClick={e=>{
    const box=e.currentTarget.getBoundingClientRect();
    const scale=Math.max(.72,view.scale);
    const a=e.detail?((e.clientX-box.left)*172/box.width-x)/map.scale:current.x;
    const b=e.detail?((e.clientY-box.top)*106/box.height-y)/map.scale:current.y;
    go({x:-a*scale,y:-b*scale,scale});
  }}>
    <canvas width={344} height={212} ref={ref}/>
    <span style={{width:width*ratio,height:height*ratio,left:x-(view.x+width/2)*ratio,top:y-(view.y+height/2)*ratio}}/>
    <i style={{left:x+current.x*map.scale,top:y+current.y*map.scale}}/>
  </button>;
}

export default function Canvas({nodes,focus,busy,undo,tap,inspect,reposition}:Props){
  const surface=useRef<HTMLDivElement>(null);
  const [room,size]=useState({width:0,height:0});
  const {width,height}=room;
  const vertical=width>0 && width<660 && width<height*1.35;
  const model=useMemo(()=>layout(nodes,vertical),[nodes,vertical]);
  const {list,visible}=model;
  const automatic=useMemo(()=>{
    if(!width || !height)return {x:0,y:0,scale:1};
    const frame=(points:typeof visible,limit:number,floor=.04)=>{
      const view=fit(points,width,Math.max(96,height-80),limit,floor);
      view.y-=10;
      return view;
    };
    const view=frame(visible,1.04);
    if(view.scale>=(vertical?.74:.69) || visible.length<=5)return view;
    const p=visible.find(p=>p.i===focus)??visible[0];
    const recent=nodes[p.i].closed?[]:p.children.slice(-3);
    const near=recent.length?recent:p.i?[nodes[p.i].parent]:[];
    const around=[p,...near.map(i=>list[i])];
    const next=frame(around,1.06);
    if(next.scale>=.60)return next;
    const end=around.at(-1)!;
    const pair=frame([p,end],1.03);
    return pair.scale>=.52?pair:frame([end],.9);
  },[focus,height,width,nodes,list,vertical,visible]);
  const key=[width,height,focus,nodes.length,nodes[focus].closed].join('-');
  const [manual,frame]=useState<{key:string;value:Camera}>();
  const camera=manual?.key===key?manual.value:automatic;
  function move(action:Camera | ((prev:Camera)=>Camera)) {
    frame(current=>({key,value:typeof action==='function'?action(current?.key===key?current.value:automatic):action}));
  }
  const chain=new Set<number>();
  for(let i=focus;i>=0;i=nodes[i].parent)chain.add(i);
  const suppress=useRef(false);
  const fingers=useRef(new Map<number,XY>());
  const tracking=useRef<{i:number;start:XY;last:XY} | null>(null);
  const [drag,setDrag]=useState<{i:number;x:number;y:number}>();
  const shifted=useMemo(()=>{
    if(!drag)return list;
    const descendants=new Set([drag.i]);
    return list.map(item=>{
      if(descendants.has(nodes[item.i].parent))descendants.add(item.i);
      return descendants.has(item.i)?{...item,x:item.x+drag.x,y:item.y+drag.y}:item;
    });
  },[drag,list,nodes]);
  function center(){
    const p=list[focus], k=Math.max(.86,camera.scale);
    move({x:-p.x*k,y:-p.y*k,scale:k});
  }
  const scrollAt=useEffectEvent((factor:number,pivot:XY)=>move(c=>zoom(c,c.scale*factor,pivot)));
  useLayoutEffect(()=>{
    const el=surface.current!;
    const resize=new ResizeObserver(()=>{
      size(before=>el.clientWidth===before.width && el.clientHeight===before.height?before:
        {width:el.clientWidth,height:el.clientHeight});
    });
    resize.observe(el);
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();
      const box=el.getBoundingClientRect();
      const factor=Math.exp(-e.deltaY*(e.deltaMode===1?.044:.0016));
      scrollAt(factor,{x:e.clientX-box.x-box.width/2,y:e.clientY-box.y-box.height/2});
    };
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>{resize.disconnect();el.removeEventListener('wheel',wheel);};
  },[]);
  function down(e:PointerEvent<HTMLDivElement>){
    if(e.button!==0)return;
    const target=(e.target as Element).closest<HTMLElement>('[data-n]');
    const point={x:e.clientX,y:e.clientY};
    if(!fingers.current.size){
      suppress.current=false;
      tracking.current={i:target?Number(target.dataset.n):-1,start:point,last:point};
    }else{
      tracking.current=null;
      setDrag(undefined);
      suppress.current=true;
    }
    fingers.current.set(e.pointerId,point);
    (target??e.currentTarget).setPointerCapture(e.pointerId);
  }
  function motion(e:PointerEvent<HTMLDivElement>){
    const touches=fingers.current;
    if(!touches.has(e.pointerId))return;
    const before=[...touches.values()];
    const point={x:e.clientX,y:e.clientY};
    touches.set(e.pointerId,point);
    if(touches.size===2){
      const after=[...touches.values()];
      const a=midpoint(before[0],before[1]),b=midpoint(after[0],after[1]);
      const rect=e.currentTarget.getBoundingClientRect();
      const factor=distance(after[0],after[1])/Math.max(1,distance(before[0],before[1]));
      move(c=>{
        const updated=zoom(c,c.scale*factor,{x:a.x-rect.x-width/2,y:a.y-rect.y-height/2});
        return {...updated,x:updated.x+b.x-a.x,y:updated.y+b.y-a.y};
      });
      return;
    }
    const track=tracking.current;
    if(!track || !suppress.current && distance(track.start,point)<5)return;
    suppress.current=true;
    const last=track.last;
    if(track.i>0)setDrag({i:track.i,x:(point.x-track.start.x)/camera.scale,y:(point.y-track.start.y)/camera.scale});
    else move(c=>({...c,x:c.x+point.x-last.x,y:c.y+point.y-last.y}));
    track.last=point;
  }
  function up(e:PointerEvent<HTMLDivElement>){
    if(!fingers.current.delete(e.pointerId))return;
    if(!fingers.current.size){
      if(drag && e.type==='pointerup')reposition(drag.i,drag.x,drag.y);
      if(tracking.current?.i===-1 && !suppress.current && e.type==='pointerup')inspect(-1);
      tracking.current=null;
      setDrag(undefined);
    }else if(fingers.current.size===1){
      const [point]=fingers.current.values();
      tracking.current={i:-1,start:point,last:point};
    }
  }
  return <section className="canopy" aria-label="词树画布" data-vertical={vertical}>
    <div className="canopy-plane" ref={surface} tabIndex={0} role="group" aria-label="拖动平移，双指或滚轮缩放，方向键平移"
      onPointerDown={down} onPointerMove={motion} onPointerUp={up} onPointerCancel={up}
      onClickCapture={e=>{if(e.detail && suppress.current){e.preventDefault();e.stopPropagation();}}}
      onKeyDown={e=>{
        const delta:Record<string,XY>={ArrowLeft:{x:80,y:0},ArrowRight:{x:-80,y:0},ArrowUp:{x:0,y:80},ArrowDown:{x:0,y:-80}};
        if(e.key.startsWith('Arrow')&&delta[e.key]){
          const d=delta[e.key];move(c=>({...c,x:c.x+d.x,y:c.y+d.y}));
        }else if(e.key==='+'||e.key==='=')move(c=>zoom(c,c.scale*1.22));
        else if(e.key==='-')move(c=>zoom(c,c.scale/1.22));
        else if(e.key==='0')move(fit(visible,width,height-90,1.08,.001));
        else return;
        e.preventDefault();
      }}>
      <div className={'grove-world'+(drag?' dragging':'')} style={{transform:pose(camera)+' scale('+camera.scale+')'}}>
        <svg width="1" height="1" aria-hidden="true" className="veins">
          {visible.slice(1).map(({i})=><path key={i+nodes[i].key} className={chain.has(i)?'lit':''}
            pathLength={1} d={arc(shifted[nodes[i].parent],shifted[i],vertical)} />)}
        </svg>
        {visible.map(({i,width:w,height:h,children})=>{
          const n=nodes[i];
          const length=Array.from(n.word).length;
          const short=n.meaning.split(/[；。，]/)[0];
          return <button type="button" key={i+n.key} data-n={i}
            data-kind={n.key[0]} data-direction={shifted[i].direction}
            className={'twig '+(i?'':'heart ')+(chain.has(i)?'lit ':'')+(busy===i?'opening':'')}
            style={{transform:pose(shifted[i])+' translate(-50%,-50%)',width:w,height:h}}
            aria-label={n.word+'，'+n.meaning+'，'+(n.closed?'展开已有分枝':'探索分枝')}
            aria-current={i===focus?'true':undefined} aria-busy={busy===i} onClick={()=>tap(i)}
            onFocus={e=>{
              if(e.currentTarget.matches(':focus-visible') && !fingers.current.size){
                const p=list[i];move(c=>({x:-p.x*Math.max(c.scale,.84),y:-p.y*Math.max(c.scale,.84),scale:Math.max(c.scale,.84)}));
              }
            }}>
            <span className="twig-body">
              {i>0 && <span className="twig-via">{n.via}</span>}
              <b lang="ja" style={{fontSize:(i?Math.min(23,Math.max(13,(w-20)/length)):Math.min(45,Math.max(13,(w-30)/length)))+'px'}}>{n.word}</b>
              {n.reading && n.reading!==n.word && <small lang="ja">{n.reading}</small>}
              <span className="twig-note">{short}</span>
              {n.closed && children.length>0 && <span className="fold-count">+{children.length}</span>}
            </span>
          </button>;
        })}
      </div>
    </div>
    {visible.length>12 && width>=680 && height>=390 && <Overview
      points={visible} focus={focus} view={camera} width={width} height={height} go={move}/>}
    <div className="tree-tools">
      <button title="撤回上一步" aria-label="撤回上一步" disabled={!undo} onClick={undo}><Undo2/></button>
      <button title="缩小" aria-label="缩小" onClick={()=>move(c=>zoom(c,c.scale/1.24))}><Minus/></button>
      <button className="tree-pct" title="还原比例" aria-label="还原比例" onClick={()=>move(c=>zoom(c,1))}>{Math.round(camera.scale*100)}%</button>
      <button title="放大" aria-label="放大" onClick={()=>move(c=>zoom(c,c.scale*1.24))}><Plus/></button>
      <button title="回到选中词" aria-label="回到选中词" onClick={center}><Crosshair/></button>
      <button title="看全树" aria-label="看全树" onClick={()=>move(fit(visible,width,height-90,1.08,.001))}><Maximize/></button>
    </div>
  </section>;
}
