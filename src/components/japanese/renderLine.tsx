import type { ReactNode } from 'react';
import { annotation, plain } from '../../lib/reading';

export type ReadNote = (page:number,index:number,label:string)=>void;

export function renderLine(line: string, mode: string, known: Set<string>, match: string, readNote?:ReadNote,
  spoken?:[number,number?]):ReactNode {
  if (spoken) {
    const [from, end=line.length] = spoken;
    const to=from+line.slice(from,end).trimEnd().length;
    return <>{renderLine(line.slice(0,from),mode,known,match,readNote)}
      <span className="reading-phrase">{renderLine(line.slice(from,to),mode,known,match,readNote)}</span>
      {renderLine(line.slice(to),mode,known,match,readNote)}</>;
  }
  let pos = 0;
  let cursor = 0;
  const nodes: ReactNode[] = [];
  const plainLine = plain(line);
  const hits: number[] = [];
  if (match) {
    let start = plainLine.indexOf(match);
    while (start >= 0) {
      hits.push(start);
      start = plainLine.indexOf(match, start + match.length);
    }
  }
  const append = (s: string, reading?: string) => {
    if (!s) return;
    const from = cursor;
    cursor += s.length;
    const cut=reading?.startsWith('@cut:');
    if (cut) reading=reading?.slice(5);
    const visible = reading && mode !== 'none' && !(mode === 'unknown' && known.has(s));
    const body: ReactNode[] = [];
    let offset = 0;
    for (const hit of hits) {
      const a = Math.max(0,hit-from);
      const b = Math.min(s.length, hit + match.length - from);
      if (a >= b) continue;
      body.push(s.slice(offset,a), <mark key={from+':'+hit}>{s.slice(a,b)}</mark>);
      offset = b;
    }
    body.push(s.slice(offset));
    const text = cut ? [<span key={'sort'+from} className="type-sort" title="按底本外字说明重组字形">{body}</span>] : body;
    if (visible) nodes.push(<ruby key={from} className={mode === 'hover' ? 'furigana-hover' : ''}>
      {text}<rt>{reading}</rt>
    </ruby>);
    else nodes.push(...text);
  };
  for (const m of line.matchAll(annotation)) {
    append(line.slice(pos,m.index));
    const [base,rt] = [m[1],m[2]];
    const plate = /^@fig:(fig\d+_\d+\.png):(\d{1,4}):(\d{1,4})$/.exec(rt);
    if (plate) {
      const [,name,w,h]=plate;
      const src='/books/'+name;
      const inline=Number(w)<100 && Number(h)<115;
      const img=<img src={src} width={Number(w)} height={Number(h)} alt={base} decoding="async" />;
      nodes.push(inline
        ? <span className="type-cut" key={m.index} title={base} onClick={e=>e.stopPropagation()}>{img}</span>
        : <a className="woodcut-figure" key={m.index} href={src} target="_blank" rel="noreferrer" onClick={e=>e.stopPropagation()}>{img}</a>);
    } else if (readNote && rt.startsWith('@note:')) {
      const [,p,n] = rt.split(':').map(Number);
      nodes.push(<sup className="note-key" key={'n'+m.index}><button aria-label={'原注 '+base} onClick={e=>{
        e.stopPropagation();
        readNote(p,n,base);
      }}>{base}</button></sup>);
    } else if (rt==='@kaeriten') nodes.push(<sub key={'k'+m.index} className="kanbun">{base}</sub>);
    else if (rt==='@superscript'||rt==='@subscript'||rt==='@okurigana') {
      nodes.push(rt!=='@subscript'?<sup key={cursor}>{base}</sup>:<sub key={cursor}>{base}</sub>);
      cursor+=base.length;
    } else append(base,rt);
    pos=m.index+m[0].length;
  }
  append(line.slice(pos));
  return nodes;
}
