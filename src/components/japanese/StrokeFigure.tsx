import { useState } from 'react';
import { RotateCcw } from 'lucide-react';

export function StrokeFigure({ paths, char }: { paths: string[]; char: string }) {
  const [take, replay] = useState(0);
  return <button className="stroke-figure" aria-label={'重播' + char + '的笔顺'} onClick={() => replay(take + 1)}>
    <svg viewBox="0 0 109 109" key={char + take} fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path stroke="var(--border-hairline)" strokeWidth=".6" strokeDasharray="2 3" d="M54.5 0v109M0 54.5h109"/>
      {paths.map((d,i) => <path key={'base' + i} d={d} stroke="var(--border-hairline)" />)}
      {paths.map((d,i) => <path key={i} d={d} stroke="currentColor" className="stroke-run" pathLength="1"
        style={{ animationDelay: (paths.length > 8 ? 0.36 : 0.55) * i + 's' }} />)}
    </svg>
    <span><RotateCcw size={14} />重播笔顺</span>
  </button>;
}
