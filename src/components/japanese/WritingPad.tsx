import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Maximize2, Pause, Play, RotateCcw, Undo2 } from 'lucide-react';
import type { InkLine } from '../../lib/penGuide';
import { Grid, InkSurface } from './InkSurface';
import { BrushRoom } from './BrushRoom';
import '../../styles/writing.css';

function WritingPadBody({ char, paths }: { char: string; paths: string[] }) {
  const [guide,setGuide] = useState(true);
  const [lines, change] = useState<InkLine[]>([]);
  const [large,expand] = useState(false);
  const [frame, setFrame] = useState(paths.length);
  const [playing, play] = useState(false);
  const duration = paths.length > 12 ? 480 : 760;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (frame >= paths.length) play(false);
      else setFrame(frame + 1);
    }, duration);
    return () => clearTimeout(timer);
  },[playing,frame,paths.length,duration]);

  function jump(amount: number) { play(false); setFrame(frame + amount); }
  const coords = paths[frame-1]?.match(/M\s*([\d.]+)[,\s]+([\d.]+)/i);
  return <div className="writing-pad">
    <div>
      <div className="shot-label"><span>笔顺</span><span>{frame} / {paths.length} 笔</span></div>
      <svg viewBox="0 0 109 109" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" role="img"
        aria-label={char+'，显示至第'+frame+'笔'}>
        <Grid paths={paths} />
        {paths.slice(0,frame).map((d,i) => <path key={i} d={d} stroke={i === frame-1 && (playing || frame !== paths.length) ? 'var(--accent-primary)' : 'currentColor'}
          className={playing && i === frame-1 ? 'stroke-run' : ''} style={{animationDuration:duration * .85 + 'ms'}} pathLength="1" />)}
        {coords && (playing || frame !== paths.length) && <circle cx={coords[1]} cy={coords[2]} r="2.6" fill="var(--accent-primary)" />}
      </svg>
      <div className="pen-controls">
        <button className="icon-button" aria-label="上一笔" disabled={frame < 1} onClick={() => jump(-1)}><ChevronLeft /></button>
        <button className="text-link" onClick={() => {
          if (!playing && (frame === paths.length || frame === 0)) setFrame(1);
          play(!playing);
        }}>{playing ? <><Pause />暂停</> : <><Play />{frame === paths.length || !frame ? '演示' : '继续'}</>}</button>
        <button className="icon-button" aria-label="下一笔" disabled={frame === paths.length} onClick={() => jump(1)}><ChevronRight /></button>
      </div>
    </div>
    <div>
      <div className="shot-label"><span>{guide?'临写':'默写'}{lines.length?' '+lines.length:''}</span><button className="brush-open" onClick={()=>{play(false);expand(true);}}><Maximize2/>放大练字</button></div>
      <InkSurface char={char} accept={line=>change(prev=>[...prev,line])}>
        <Grid paths={paths} guide={guide}/>
        {lines.map(({d},i)=><path key={i} d={d} stroke="currentColor"/>)}
      </InkSurface>
      <div className="pen-controls">
        <button className="icon-button" aria-label="撤销一笔" title="撤销一笔" onClick={() => change(lines.slice(0,-1))} disabled={!lines.length}><Undo2 /></button>
        <button className="text-link" onClick={() => setGuide(!guide)}>{guide ? <><EyeOff />默写</> : <><Eye />临写</>}</button>
        <button className="icon-button" aria-label="清空手写" title="清空手写" onClick={() => change([])} disabled={!lines.length}><RotateCcw /></button>
      </div>
    </div>
    {large&&<BrushRoom char={char} paths={paths} lines={lines} guide={guide} change={change} close={()=>expand(false)}/>}
  </div>;
}

export function WritingPad(props: { char: string; paths: string[] }) {
  return <WritingPadBody key={props.char} {...props} />;
}
