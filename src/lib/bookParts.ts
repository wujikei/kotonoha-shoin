import { rangeHeaders } from './range';
import { useEffect, useState } from 'react';
import type { Book, BookPage, Edition } from '../data/library';
import { getLocalEdition } from './localBooks';

type Chunk = [number,number];
type Outline = Pick<Edition,'sources'> & { heads:[number,string][]; chunks:Chunk[] };
type Binding = Edition & { chunks?:Chunk[] };

function volume(book:Book, outline=false) {
  return '/books/'+(outline?'outline/':'')+book.id+'.json?v='+book.meta.revision;
}

async function getEdition(book:Book, signal:AbortSignal):Promise<Edition> {
  const data = book.local ? await getLocalEdition(book.id) : await fetch(volume(book),{signal}).then(r=>r.json());
  if (data?.pages?.length!==book.meta.pages) throw Error('底本不完整');
  return data;
}

export async function binding(book:Book, signal:AbortSignal):Promise<Binding> {
  if (!book.meta.parts) return getEdition(book,signal);
  const {sources,heads,chunks}:Outline=await fetch(volume(book,true),{signal}).then(r=>r.json());
  if (chunks.length!==Math.ceil(book.meta.pages/24)) throw Error('卷册不全');
  let index=0;
  const pages=Array.from({length:book.meta.pages},(_,n)=>{
    const start=heads[index]?.[0]===n;
    if (start) index++;
    return {start,title:heads[index-1][1],lines:[]};
  });
  return {sources,pages,chunks};
}

async function readChunk(book:Book, chunk:Chunk, start:number, signal:AbortSignal) {
  const r=await fetch(volume(book),{headers:rangeHeaders(...chunk),signal});
  if (r.status===200) {
    const data:Edition=await r.json();
    if (data.pages.length===book.meta.pages) return {start:0,pages:data.pages};
  }
  if (r.status!==206) throw Error('书页缺失');
  const pages:BookPage[]=JSON.parse('['+await r.text()+']');
  if (pages.length!==Math.min(24,book.meta.pages-start)) throw Error('书页不完整');
  return {start,pages};
}

export function useBookPages(book:Book, edition:Binding, page:number, searching:boolean) {
  const [pages,setPages]=useState(edition.pages);
  const [failed,fail]=useState(false);
  const [attempt,retry]=useState(0);
  const pending=!!edition.chunks && !pages[page].lines.length;
  const needsText=searching && !!edition.chunks && pages.some(p=>!p.lines.length);
  const index=Math.floor(page/24);
  useEffect(()=>{
    if ((!pending && !needsText) || !edition.chunks) return;
    const controller=new AbortController();
    const {signal}=controller;
    const job=needsText ? getEdition(book,signal).then(data=>({start:0,pages:data.pages}))
      : readChunk(book,edition.chunks[index],index*24,signal);
    job.then(data=>{
      if (signal.aborted) return;
      setPages(existing=>{
        if (data.pages.length===existing.length) return data.pages;
        const copy=existing.slice();
        copy.splice(data.start,data.pages.length,...data.pages);
        return copy;
      });
      fail(false);
    }).catch(()=>{ if (!signal.aborted) fail(true); });
    return ()=>controller.abort();
  },[book,edition,needsText,pending,index,attempt]);
  return {pages,pending,needsText,failed,reload:()=>{ fail(false); retry(n=>n+1); }};
}
