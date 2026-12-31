import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Pause, Play, RotateCcw, Undo2 } from 'lucide-react';
import '../../styles/writing.css';

type Point = [number, number];
function pathString(points: Point[]) {
  const [first, ...rest] = points;
  if (!rest.length) return 'M' + first + 'l.1 .1';
  const last = rest[rest.length - 1];
  let d = 'M' + first;
  for (let i = 1; i < rest.length; i++) {
    const [x,y] = rest[i-1];
    d += 'Q' + rest[i-1] + ' ' + (x+rest[i][0])/2 + ',' + (y+rest[i][1])/2;
  }
  return d + 'L' + last;
}

function Grid({ paths, guide = true }: { paths: string[]; guide?: boolean }) {
  return <>
    <path d="M54.5 0v109M0 54.5h109" strokeDasharray="2 3" strokeWidth=".55" stroke="var(--border-strong)" />
    {guide && paths.map((d,i) => <path key={i} d={d} stroke="var(--border-hairline)" />)}
  </>;
}

function WritingPadBody({ char, paths }: { char: string; paths: string[] }) {
  const [guide,setGuide] = useState(true);
  const [lines, change] = useState<string[]>([]);
  const [frame, setFrame] = useState(paths.length);
  const [playing, play] = useState(false);
  const [active,setActive] = useState('');
  const pointer = useRef<number | null>(null);
  const points = useRef<Point[]>([]);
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
  function push(e: PointerEvent<SVGSVGElement>) {
    if (pointer.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.round((e.clientX - box.left) / box.width * 1090) / 10;
    const y = Math.round((e.clientY - box.top) / box.height * 1090) / 10;
    const prev = points.current.at(-1);
    if (prev && Math.hypot(prev[0]-x,prev[1]-y)<0.65) return;
    points.current.push([x,y]);
    setActive(pathString(points.current));
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    if (points.current.length) change(prev => [...prev,pathString(points.current)]);
    points.current = [];
    setActive('');
  }
  const coords = paths[frame-1]?.match(/M\s*([\d.]+)[,\s]+([\d.]+)/i);
  return <div className="writing-pad">
    <div>
      <div className="shot-label"><span>笔顺</span><span>{frame} / {paths.length} 画</span></div>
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
      <div className="shot-label"><span>{guide ? '临写' : '默写'}</span><span>{lines.length} 笔</span></div>
      <svg className="trace-target" viewBox="0 0 109 109" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
        aria-label={'手写练习区：' + char}
        onPointerDown={e => {
          if (e.button !== 0 || pointer.current !== null) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pointer.current = e.pointerId;
          push(e);
        }}
        onPointerMove={push} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
        <Grid paths={paths} guide={guide}/>
        {lines.map((d,i) => <path key={i} d={d} stroke="currentColor" />)}
        {active && <path d={active} stroke="currentColor" />}
      </svg>
      <div className="pen-controls">
        <button className="icon-button" aria-label="撤销一笔" title="撤销一笔" onClick={() => change(lines.slice(0,-1))} disabled={!lines.length}><Undo2 /></button>
        <button className="text-link" onClick={() => setGuide(!guide)}>{guide ? <><EyeOff />默写</> : <><Eye />临写</>}</button>
        <button className="icon-button" aria-label="清空手写" title="清空手写" onClick={() => change([])} disabled={!lines.length}><RotateCcw /></button>
      </div>
    </div>
  </div>;
}

export function WritingPad(props: { char: string; paths: string[] }) {
  return <WritingPadBody key={props.char} {...props} />;
}
