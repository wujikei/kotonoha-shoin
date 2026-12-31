import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { trace, type Dot, type InkLine } from '../../lib/penGuide';

export function Grid({paths,guide=true}:{paths:string[];guide?:boolean}){
  return <>
    <path d="M54.5 0v109M0 54.5h109" strokeDasharray="2 3" strokeWidth=".55" stroke="var(--border-strong)"/>
    {guide&&paths.map((d,i)=><path key={i} d={d} stroke="var(--border-hairline)"/>)}
  </>;
}

type Props={
  char:string;
  children:ReactNode;
  accept:(line:InkLine)=>void;
  begin?:()=>void;
};
type Pointer={id:number;box:DOMRect;start:number;dots:Dot[]};

function collect(pen:Pointer,event:globalThis.PointerEvent){
  const {width,left,top}=pen.box;
  const unit=(n:number)=>Math.round(Math.max(0,Math.min(109,n/width*109))*10)/10;
  const samples=event.getCoalescedEvents?.();
  for(const e of samples?.length?samples:[event]){
    const x=unit(e.clientX-left),y=unit(e.clientY-top);
    const prev=pen.dots.at(-1);
    if(prev&&Math.hypot(prev[0]-x,prev[1]-y)<.55)continue;
    pen.dots.push([x,y,Math.max(0,e.timeStamp-pen.start)]);
  }
}

export function InkSurface({char,children,accept,begin}:Props){
  const pen=useRef<Pointer|null>(null);
  const [active,draw]=useState('');
  function down(e:PointerEvent<SVGSVGElement>){
    if(e.button!==0||pen.current)return;
    const target=e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const session={id:e.pointerId,start:e.timeStamp,box:target.getBoundingClientRect(),dots:[]};
    pen.current=session;
    begin?.();
    collect(session,e.nativeEvent);
    draw(trace(session.dots));
  }
  function move(e:PointerEvent<SVGSVGElement>){
    const session=pen.current;
    if(session?.id!==e.pointerId)return;
    collect(session,e.nativeEvent);
    draw(trace(session.dots));
  }
  function finish(e:PointerEvent<SVGSVGElement>){
    const session=pen.current;
    if(session?.id!==e.pointerId)return;
    pen.current=null;
    if(e.type==='pointerup'){
      collect(session,e.nativeEvent);
      accept({dots:session.dots,d:trace(session.dots)});
    }
    draw('');
  }
  return <svg className="trace-target" viewBox="0 0 109 109" fill="none" strokeWidth="4" strokeLinecap="round"
    strokeLinejoin="round" aria-label={'手写练习区：'+char} onPointerDown={down} onPointerMove={move}
    onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
    {children}
    {active&&<path d={active} stroke="currentColor"/>}
  </svg>;
}
