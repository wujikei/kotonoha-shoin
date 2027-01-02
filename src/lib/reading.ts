import { useEffect, useState, type MouseEvent } from 'react';
import { textIndex } from './textIndex';
import type { Book } from '../data/library';

type Span = number | [width:number, base:string];
type Page = Span[][];
export const annotation = /￹([^￺]+)￺([^￻]+)￻/gu;
const marginal = (rt:string) => rt.startsWith('@note:') || rt==='@kaeriten' || rt.startsWith('@fig:');
export const plain = (text:string) => text.replace(annotation,(_,base,rt)=>marginal(rt)?'':base);
export const voiced = (text:string) => text.replace(annotation,(_,base,rt)=>marginal(rt)?'':rt.startsWith('@cut:')?rt.slice(5)||base:rt.startsWith('@')?base:rt);

export function useBoundaries(book:Book,page:number) {
  const [part,load] = useState<{index:number;pages:Page[]}>();
  const chunk = Math.floor(page / 24);
  useEffect(()=>{
    if (book.local || !book.meta.chars) return;
    const abort = new AbortController();
    textIndex<Page[]>('/books/boundaries/'+book.id+'-'+chunk,book.meta.revision,abort.signal)
      .then(pages=>{
        if (!abort.signal.aborted) load({index:chunk,pages});
      }).catch(()=>{ /* Browser segmentation is available when no local map is installed. */ });
    return ()=>abort.abort();
  },[chunk,book]);
  return part?.index===chunk ? part.pages[page % 24] : undefined;
}

function withoutRuby(range: Range) {
  const copy = range.cloneContents();
  copy.querySelectorAll('rt,.kanbun,.note-key').forEach(n=>n.remove());
  return copy.textContent ?? '';
}

function offsetAt(e:MouseEvent<HTMLParagraphElement>) {
  const el = e.currentTarget;
  const position = document.caretPositionFromPoint?.(e.clientX,e.clientY);
  const hit = position ? document.createRange() : document.caretRangeFromPoint?.(e.clientX,e.clientY);
  if (!hit) return -1;
  if (position) hit.setStart(position.offsetNode,position.offset);
  const node = hit.startContainer;
  if (!el.contains(node)) return -1;
  const ruby = (e.target as HTMLElement).closest('rt')?.parentElement;
  const n = hit.startOffset;
  if (ruby) hit.setStartBefore(ruby);
  else if (node.nodeType===Node.TEXT_NODE && n>0) {
    const previous = hit.cloneRange();
    previous.setStart(node,n-1);
    previous.setEnd(node,n);
    const box = previous.getBoundingClientRect();
    if (e.clientX>=box.left && e.clientX<box.right && e.clientY>=box.top && e.clientY<box.bottom) hit.setStart(node,n-1);
  }
  const preceding = document.createRange();
  preceding.selectNodeContents(el);
  preceding.setEnd(hit.startContainer,hit.startOffset);
  return withoutRuby(preceding).length;
}

const segmenter = typeof Intl.Segmenter==='function' ? new Intl.Segmenter('ja',{granularity:'word'}) : null;

function match(line:string, pos:number, spans:Span[] | undefined) {
  if (spans) {
    let from=0;
    for (const span of spans) {
      const end=from+(typeof span==='number'?span:span[0]);
      if (pos<end) {
        const original=line.slice(from,end);
        return { original, text:typeof span==='number'?original:span[1] };
      }
      from=end;
    }
  }
  const part=segmenter?.segment(line).containing(pos);
  if (part?.isWordLike) return { original:part.segment,text:part.segment };
  const text=line.slice(pos).match(/^[\p{Script=Han}ぁ-ゖァ-ヺ々ー]{1,9}/u)?.[0];
  return text ? { original:text,text } : null;
}

export type Picked = { text:string; scan:boolean; sentence:string; original?:string };
export function probe(e:MouseEvent<HTMLParagraphElement>, raw:string, spans?:Span[]):Picked | null {
  const selection = window.getSelection();
  const line = plain(raw);
  if (selection?.rangeCount && !selection.isCollapsed) {
    const text = withoutRuby(selection.getRangeAt(0)).trim();
    return text && text.length<=40 ? {text,scan:false,sentence:line.slice(0,260)} : null;
  }
  const pos = offsetAt(e);
  if (pos<0 || !/[\p{Script=Han}ぁ-ゖァ-ヺ々ーＡ-Ｚａ-ｚa-zA-Z]/u.test(line.slice(pos,pos+2).match(/^./u)?.[0] ?? '')) return null;
  const picked = match(line,pos,spans);
  if (!picked) return null;
  const before = line.slice(Math.max(0,pos-95),pos).split(/[。！？]/).pop();
  const after = line.slice(pos,pos+105).match(/^[^。！？]*[。！？]?/)?.[0] ?? '';
  return {...picked,scan:true,sentence:(before??'')+after};
}
