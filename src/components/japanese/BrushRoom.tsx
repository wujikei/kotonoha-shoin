import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Undo2, Volume2 } from 'lucide-react';
import { speakJapanese } from '../../lib/audio';
import { compareStroke, direction, sample, trace, type InkLine, type Reading, type Stroke } from '../../lib/penGuide';
import { writingHints } from '../../data/writingHints';
import { Dialog } from '../ui/Dialog';
import { Grid, InkSurface } from './InkSurface';
import '../../styles/brush.css';

const modes={trace:'临写',memory:'默写',compare:'叠看'};
type Mode=keyof typeof modes;
type Run='one'|'model'|'own';

function StartingPoint({stroke}:{stroke:Stroke}){
  const [x,y]=stroke.points[0];
  const len=Math.min(12,stroke.length*.65);
  return <g className="brush-start" transform={'translate('+x+' '+y+') rotate('+stroke.angle+')'}>
    <circle r="2.2" stroke="var(--bg-elevated)" strokeWidth=".6" fill="currentColor"/>
    {len>5&&<path d={'M3.5 0H'+len+'m-2.5 -1.6l2.5 1.6l-2.5 1.6'} stroke="currentColor" strokeWidth=".85"/>}
  </g>;
}

function Playback({paths,lines,done}:{paths:string[];lines?:InkLine[];done:()=>void}){
  const group=useRef<SVGGElement>(null);
  const end=useEffectEvent(done);
  useEffect(()=>{
    const strokes=Array.from(group.current!.children);
    const step=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gap=paths.length>10?88:155;
    let index=0,frame=0,start=0;
    function tick(now:number){
      if(!start)start=now;
      const node=strokes[index] as SVGPathElement;
      const dots=lines?.[index].dots;
      const source=dots?.at(-1)?.[2]??0;
      const duration=lines?Math.min(2400,Math.max(310,source)):paths.length>10?420:680;
      const progress=step?1:Math.min((now-start)/duration,1);
      node.style.visibility='visible';
      if(dots){
        const count=dots.findIndex(dot=>dot[2]>progress*source);
        node.setAttribute('d',count===-1?paths[index]:trace(dots,Math.max(1,count)));
      }else node.setAttribute('stroke-dashoffset',String(1-progress));
      if(now-start>=duration+gap){
        index++;
        if(index===strokes.length){end();return;}
        start=now;
      }
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[paths,lines]);
  return <g ref={group} className="brush-replay" stroke={lines?'currentColor':'var(--accent-primary)'}>
    {paths.map((d,i)=><path key={i} d={d} pathLength="1" strokeDasharray={lines?undefined:'1'} visibility="hidden"/>)}
  </g>;
}

function comment(result:Reading,n:number){
  switch(result.kind){
    case 'tap':return '这一笔只留下一个点。按住格子，写到收笔再松手。';
    case 'backward':return '路线相近，方向像是反的。试着从圆点这一端开始。';
    case 'order':return '这笔更像字帖的第 '+(result.other!+1)+' 笔。点下面的小字，比较先后顺序。';
    case 'start':return '起笔离字帖有些远。看圆点在格子里的位置，再从那里试一次。';
    case 'end':return '收笔的位置不太一样。留心线条最后停在哪里。';
    case 'curve':return '两头差不多，中间的走向有些不同。看一遍第 '+n+' 笔怎么转。';
    case 'close':return '起收和走向都很接近。可以换到默写，试着不看底稿写一次。';
  }
}

type Props={
  char:string;paths:string[];lines:InkLine[];guide:boolean;change:(lines:InkLine[])=>void;close:()=>void;
};
export function BrushRoom({char,paths,lines,guide,change,close}:Props){
  const [mode,choose]=useState<Mode>(guide?'trace':'memory');
  const [focus,select]=useState<number>();
  const [run,play]=useState<Run>();
  const strip=useRef<HTMLDivElement>(null);
  const copy=useMemo(()=>paths.map(sample),[paths]);
  const results=useMemo(()=>lines.slice(0,paths.length).map((line,i)=>compareStroke(sample(line.d),copy,i)),[lines,paths,copy]);
  const last=results.length-1;
  const repeat=last>=0&&results[last].kind!=='close';
  const compare=mode==='compare';
  const hidden=mode==='memory';
  const firstMiss=results.findIndex(r=>r.kind!=='close');
  const whole=lines.length===paths.length;
  const auto=(compare||whole)&&firstMiss>=0?firstMiss:Math.min(paths.length-1,repeat?last:lines.length);
  const index=focus??auto;
  const n=index+1;
  const current=results[index];
  const cue=writingHints[char];
  const sound=char.replace(/[ァ-ン]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
  const model=useMemo(()=>run==='one'?[paths[index]]:run==='own'?lines.map(l=>l.d):paths,[index,paths,run,lines]);
  useEffect(()=>{
    const list=strip.current;
    if(!list)return;
    const node=list.children[index] as HTMLElement;
    const x=node.getBoundingClientRect().left-list.getBoundingClientRect().left;
    if(x<0||x+node.offsetWidth>list.clientWidth)list.scrollLeft+=x-(list.clientWidth-node.offsetWidth)/2;
    const y=node.getBoundingClientRect().top-list.getBoundingClientRect().top;
    if(y<0||y+node.offsetHeight>list.clientHeight)list.scrollTop+=y-(list.clientHeight-node.offsetHeight)/2;
  },[index,mode]);
  function show(m:Mode){
    play(undefined);
    select(undefined);
    choose(m);
  }
  function revise(keep:InkLine[]){
    show(!keep.length&&compare?'trace':mode);
    change(keep);
  }
  function demonstrate(which:Run){
    play(which===run?undefined:which);
  }
  function step(i:number){
    select(i);
    play('one');
  }
  function tip(){
    if(hidden)return '写好后点「叠看」，把笔迹和字帖放在同一格。';
    if(lines.length>paths.length)return '比字帖多了 '+(lines.length-paths.length)+' 笔。留意有没有在转弯时提笔。';
    if(current)return comment(current,n);
    return '从圆点起笔，先向'+direction(copy[index])+'写。'+(cue??(paths.length===1?'这一字一笔写完。':'点下方的小字，单独看这一笔。'));
  }
  return <Dialog title={hidden?'写字帖 · 默写':'写字帖 · '+char} className="ink-room" close={close}
    tools={<span className="pen-count">已写 {lines.length} 笔</span>}>
    <div className="ink-desk">
      <div className="ink-sheet">
        <div className="ink-tools">
          <div>{(Object.keys(modes) as Mode[]).map(m=><button key={m} disabled={m==='compare'&&!lines.length}
            onClick={()=>show(m)} aria-pressed={m===mode}>{modes[m]}</button>)}</div>
          {hidden&&cue&&<button className="text-link" onClick={()=>speakJapanese(sound,{rate:.85})}><Volume2/>听读音</button>}
          {!hidden&&<button onClick={()=>demonstrate('model')} className="text-link">
            {run==='model'?<><Pause/>停止</>:<><Play/>全字笔顺</>}
          </button>}
        </div>
        <InkSurface char={char} begin={()=>show(compare?'trace':mode)} accept={line=>revise([...lines,line])}>
          <Grid paths={paths} guide={!hidden}/>
          {!run&&lines.map(({d},i)=><path key={i} d={d} stroke="currentColor" opacity={compare&&i!==index ? .43 : 1}/>)}
          {run?<Playback key={run+index} paths={model} lines={run==='own'?lines:undefined} done={()=>play(undefined)}/>:
            !hidden&&<>
              <path d={paths[index]} stroke="var(--accent-primary)" strokeWidth={compare?1.1:1.35}
                strokeDasharray={compare?'2 1.8':undefined} opacity={compare?1:.38}/>
              <StartingPoint stroke={copy[index]}/>
            </>}
        </InkSurface>
        <div className="ink-bar">
          <button disabled={!lines.length} onClick={()=>revise(lines.slice(0,-1))}><Undo2/>撤销</button>
          <button disabled={!lines.length} onClick={()=>demonstrate('own')}>{run==='own'?<><Pause/>停止</>:<><Play/>回放笔迹</>}</button>
          <button disabled={!lines.length} onClick={()=>revise([])}><RotateCcw/>清空</button>
        </div>
      </div>
      <div className="ink-notes">
        <div className="ink-instruction">
          <div aria-live="polite" aria-atomic>
            <p>{hidden?'凭记忆写':compare?'虚线是字帖':whole&&firstMiss<0?'写完 '+paths.length+' 笔':(current&&current.kind!=='close'&&focus===undefined?'再看':'')+'第 '+n+' 笔'}</p>
            <span>{tip()}</span>
          </div>
          {!hidden&&<button className="ink-sample" onClick={()=>demonstrate('one')} aria-label={'演示第'+n+'笔'}>
            <svg viewBox="0 0 109 109" aria-hidden fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
              {paths.map((d,i)=><path key={i} d={d} stroke={i===index?'var(--accent-primary)':'currentColor'}/>)}
            </svg>
            {run==='one'?'停止':'演示这一笔'}
          </button>}
        </div>
        {!hidden&&<>
          <div className="ink-index">
            <button aria-label="前一笔" disabled={index===0} onClick={()=>step(index-1)}><ChevronLeft/></button>
            <span>第 {n} 笔 / 共 {paths.length} 笔</span>
            <button aria-label="后一笔" disabled={n===paths.length} onClick={()=>step(index+1)}><ChevronRight/></button>
            {focus!==undefined&&focus!==auto&&<button onClick={()=>show(mode)}>回到当前笔</button>}
          </div>
          <div className="ink-sequence" ref={strip}>
            {paths.map((_,i)=><button key={i} aria-pressed={i===index} onClick={()=>step(i)} aria-label={'看第'+(i+1)+'笔'}>
              <svg viewBox="0 0 109 109" aria-hidden fill="none" strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round">
                {paths.slice(0,i+1).map((d,k)=><path key={k} d={d} stroke={i===k?'var(--accent-primary)':'currentColor'}/>)}
              </svg>
              <span>{i+1}</span>
            </button>)}
          </div>
          {cue&&current&&<p className="ink-note">{cue}</p>}
          {compare&&<p className="ink-note">按落笔顺序对照位置和方向，只作临帖参考，不评字的好坏。</p>}
        </>}
      </div>
    </div>
  </Dialog>;
}
