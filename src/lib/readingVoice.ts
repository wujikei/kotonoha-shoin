import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { hosted } from './online';

type Choice = 'hachimi' | 'system';
type Phrase = {line:number; text:string};
export type PageVoice = {title:string; phrases:Phrase[]};
type Take = {line:number; recording:Blob};
type State = {
  choice?: Choice;
  phase:'idle'|'checking'|'loading'|'making'|'error';
  page?:PageVoice;
  done:number;
  progress:number;
  revision:number;
  problem?:'space'|'voice';
};

const voiceCache = 'kotonoha-pages-miao-1';
const key = 'kotonoha_reading_voice_v1';
let state:State = {phase:'idle',done:0,progress:0,revision:0};
try {
  const choice = localStorage.getItem(key);
  if (choice === 'hachimi' || choice === 'system') state.choice = choice;
} catch { /* Settings may be temporary. */ }

const updates = new EventTarget();
export function readingVoice() { return state; }
export function watchVoice(change:()=>void) {
  updates.addEventListener('change',change);
  return ()=>updates.removeEventListener('change',change);
}
function set(next:Partial<State>) {
  state={...state,...next};
  updates.dispatchEvent(new Event('change'));
}
export function chooseReadingVoice(choice:Choice) {
  try { localStorage.setItem(key,choice); } catch { /* Stay in this tab. */ }
  set({choice});
}

function phrasesFor(lines:string[]) {
  return lines.flatMap((text,line) => (text.match(/[^。！？!?、，\n]{1,42}[。！？!?、，]?[」』]?/gu) ?? [])
    .filter(s=>/[\p{L}\d]/u.test(s)).map(text=>({text,line})));
}
async function address(text:string) {
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return '/page-recordings/' + Array.from(new Uint8Array(hash),c=>c.toString(16).padStart(2,'0')).join('');
}

async function stored(page:PageVoice) {
  if (!page.phrases.length || !('caches' in window) || !await caches.has(voiceCache)) return;
  const cache = await caches.open(voiceCache);
  const takes:Take[] = [];
  for (const {line,text} of page.phrases) {
    const response = await cache.match(await address(text));
    if (!response) return;
    takes.push({line,recording:await response.blob()});
  }
  return takes;
}

export function usePageVoice(title:string, lines:string[]) {
  const page = useMemo(()=>({title,phrases:phrasesFor(lines)}),[title,lines]);
  const {revision,choice} = useSyncExternalStore(watchVoice,readingVoice);
  const [ready,save] = useState<{ page:PageVoice; revision:number; clips:Take[] | undefined }>();
  useEffect(()=>{
    let current=true;
    stored(page).catch(()=>undefined).then(clips=>{ if (current) save({page,clips,revision}); });
    return ()=>{ current=false; };
  },[page,revision]);
  const checking=ready?.page!==page || ready.revision!==revision;
  return {page,clips:checking ? undefined : ready?.clips,checking,choice};
}

let worker:Worker|undefined;
let job=0;
let waiting:{resolve:(data:Blob|undefined)=>void; reject:()=>void}|undefined;
const threads = new Set<Worker>();

type Pool = {
  url:string;count:number;port:MessagePort;module:WebAssembly.Module;
  mainJS:string;memory:WebAssembly.Memory;receiver:number;
};
function releaseThreads() {
  threads.forEach(thread=>thread.terminate());
  threads.clear();
}
function startPool({url,count,port,module,mainJS,memory,receiver}:Pool,current:Worker) {
  let waiting=count;
  function failed() {
    if (worker!==current) return;
    if (waiting===0) return rejectRequest();
    releaseThreads();
    port.postMessage({error:'Cannot start audio threads'});
  }
  try {
    for (let i=0;i<count;i++) {
      const thread=new Worker(url,{type:'module'});
      threads.add(thread);
      thread.onerror=failed;
      thread.onmessage=({data})=>{
        if (!threads.has(thread)) return;
        if (data.type==='fusor-ai-rayon-error') return failed();
        if (data.type==='fusor-ai-rayon-ready' && --waiting===0) port.postMessage({ready:true});
      };
      thread.postMessage({type:'fusor-ai-rayon-init',memory,module,mainJS,receiver});
    }
  } catch { failed(); }
}

function unload() {
  worker?.terminate();
  releaseThreads();
  worker=undefined;
}

function rejectRequest() {
  waiting?.reject();
  waiting=undefined;
}
function request(data:{type:'load'}|{type:'generate';job:number;text:string}) {
  return new Promise<Blob|undefined>((resolve,reject)=>{
    waiting={resolve,reject};
    worker!.postMessage(data);
  });
}

function load() {
  if (hosted && !window.crossOriginIsolated && 'serviceWorker' in navigator) {
    // Enable multicore on a later visit without interrupting the current reading session.
    void navigator.serviceWorker.register('/reader-host.js').catch(()=>{});
  }
  const current=new Worker('/reading-voice/read.js',{type:'module'});
  worker=current;
  current.onerror=()=>{ if (worker===current) rejectRequest(); };
  current.onmessage=({data})=>{
    if (worker!==current) return;
    if (data.type==='fusor-ai-spawn-compute') startPool(data,current);
    else if (data.type==='progress') set({progress:Math.floor(data.done*100/data.total)});
    else if (data.type==='error') rejectRequest();
    else if (data.type==='ready' || data.type==='voice' && data.job===job) {
      waiting?.resolve(data.wav ? new Blob([data.wav],{type:'audio/wav'}) : undefined);
      waiting=undefined;
    }
  };
  return request({type:'load'});
}

export function pauseVoiceLoading() {
  job++;
  rejectRequest();
  unload();
  set({phase:'idle',page:undefined,progress:0,revision:state.revision+1});
}

export async function makePagePack(page:PageVoice) {
  if (state.page || !page.phrases.length) return;
  const id=++job;
  chooseReadingVoice('hachimi');
  set({phase:'checking',page,done:0,progress:0});
  try {
    const cache=await caches.open(voiceCache);
    for (const [i,phrase] of page.phrases.entries()) {
      const url=await address(phrase.text);
      const saved=await cache.match(url);
      if (id!==job) return;
      if (!saved) {
        if (!worker) {
          set({phase:'loading'});
          await load();
          if (id!==job) return;
        }
        set({phase:'making'});
        const audio=await request({type:'generate',job:id,text:phrase.text});
        if (id!==job) return;
        if (!audio || audio.size<2048) throw Error('Missing page recording');
        await cache.put(url,new Response(audio));
        if (id!==job) return;
      }
      set({done:i+1});
    }
    if (id===job) set({phase:'idle',page:undefined,revision:state.revision+1});
  } catch (error) {
    if (id===job) {
      const space=error instanceof DOMException && error.name==='QuotaExceededError';
      set({phase:'error',page:undefined,problem:space?'space':'voice'});
    }
  } finally {
    if (id===job) {
      waiting=undefined;
      unload();
    }
  }
}
