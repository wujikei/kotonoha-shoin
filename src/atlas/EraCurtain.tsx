import { useRef, useState, type CSSProperties, type PointerEvent, type Ref } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { eraTitle, type Era } from './gazetteer';
import './curtain.css';

export function EraCurtain({era,old,now,caption}:{
  era:Era; old:Ref<HTMLCanvasElement>; now:Ref<HTMLCanvasElement>; caption:Ref<HTMLDivElement>;
}){
  const [split,set]=useState(50);
  const sheet=useRef<HTMLDivElement>(null);
  const pointer=useRef<{id:number;start:number;offset:number}>(null);
  const slide=(value:number)=>set(Math.max(7,Math.min(93,Math.round(value))));
  const drag=(e:PointerEvent<HTMLDivElement>)=>{
    const press=pointer.current;
    if(press?.id===e.pointerId)slide(press.offset+100*(e.clientX-press.start)/sheet.current!.clientWidth);
  };
  return <div className="era-curtain" ref={sheet} style={{'--veil':split+'%'} as CSSProperties}>
    <canvas ref={old} aria-hidden="true"/>
    <canvas ref={now} aria-hidden="true"/>
    <div className="era-seam">
      <div role="slider" aria-label="拖动分界线对照今昔区划" tabIndex={0}
        aria-valuemin={7} aria-valuemax={93} aria-valuenow={split}
        aria-valuetext={'左侧 '+eraTitle(era)+' 占 '+split+'%，右侧 2026 占 '+(100-split)+'%'}
        title="拖动对比，双击居中"
        onKeyDown={e=>{
          const step=e.shiftKey?10:2;
          const next:Record<string,number>={ArrowLeft:split-step,ArrowDown:split-step,ArrowRight:split+step,
            ArrowUp:split+step,Home:7,End:93,Enter:50};
          if(!Object.hasOwn(next,e.key))return;
          e.preventDefault();
          slide(next[e.key]);
        }}
        onDoubleClick={()=>set(50)}
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0)return;
          pointer.current={id:e.pointerId,start:e.clientX,offset:split};
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={drag}
        onPointerUp={drag}
        onLostPointerCapture={e=>{if(pointer.current?.id===e.pointerId)pointer.current=null;}}>
        <ArrowLeftRight/>
      </div>
    </div>
    <div ref={caption} className="era-caption cartouche">
      <div><small>{eraTitle(era)}</small><b lang="ja"/></div>
      <div><small>2026</small><b lang="ja"/></div>
    </div>
  </div>;
}
