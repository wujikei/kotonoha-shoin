import { originalIndex, textIndex, unpackIndex } from './textIndex';
import { rangeHeaders } from './range';
import { useEffect, useState } from 'react';
import type { Book, BookPage, Edition } from '../data/library';
import { getLocalEdition } from './localBooks';

type Chunk = [number,number];
type Outline = Pick<Edition,'sources'> & { heads:[number,string][]; chunks:Chunk[]; blocks?:Chunk[] };
type Binding = Edition & { chunks?:Chunk[]; blocks?:Chunk[] };

export async function binding(book:Book, signal:AbortSignal):Promise<Binding> {
  if (!book.meta.parts) {
    const data = book.local ? await getLocalEdition(book.id) :
      await textIndex<Edition>('/books/'+book.id,book.meta.revision,signal);
    if (data?.pages?.length!==book.meta.pages) throw Error('底本不完整');
    return data;
  }
  const {sources,heads,chunks,blocks}=await textIndex<Outline>('/books/outline/'+book.id,book.meta.revision,signal);
  if (chunks.length!==Math.ceil(book.meta.pages/24) || (blocks && blocks.length!==chunks.length)) throw Error('卷册不全');
  let index=0;
  const pages=Array.from({length:book.meta.pages},(_,n)=>{
    const start=heads[index]?.[0]===n;
    if (start) index++;
    return {start,title:heads[index-1][1],lines:[]};
  });
  return {sources,pages,chunks,blocks};
}

async function readBlocks(url:string, ranges:Chunk[], index:number|undefined, signal:AbortSignal, packed:boolean) {
  const headers=index===undefined?undefined:rangeHeaders(...ranges[index]);
  const file=await fetch(url,{headers,signal});
  if(file.status===206 && index!==undefined){
    const pages:BookPage[]=packed?await unpackIndex(file):JSON.parse('['+await file.text()+']');
    return {start:index*24,pages,partial:true};
  }
  if(file.status!==200)throw Error('书页缺失');
  if(!packed)return {start:0,pages:(await file.json() as Edition).pages,partial:false};
  // Search and servers that ignore Range both deliver the complete set of independent blocks.
  const bytes=await file.blob();
  const groups=await Promise.all(ranges.map(([lo,hi])=>unpackIndex<BookPage[]>(new Response(bytes.slice(lo,hi+1)))));
  return {start:0,pages:groups.flat(),partial:false};
}

async function readPages(book:Book, chunks:Chunk[], blocks:Chunk[]|undefined, index:number|undefined, signal:AbortSignal) {
  const path='/books/'+book.id;
  const version='?v='+book.meta.revision;
  const check=({start,pages,partial}:Awaited<ReturnType<typeof readBlocks>>)=>{
    const total=book.meta.pages;
    if(pages.length!==(partial?Math.min(24,total-start):total))throw Error('书页不完整');
    return {start,pages};
  };
  if(blocks) {
    try {
      return check(await readBlocks(path+'.idx'+version,blocks,index,signal,true));
    } catch(error) {
      if(signal.aborted)throw error;
    }
  }
  return check(await readBlocks(originalIndex(path)+'.json'+version,chunks,index,signal,false));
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
    const job=readPages(book,edition.chunks,edition.blocks,needsText?undefined:index,signal);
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
