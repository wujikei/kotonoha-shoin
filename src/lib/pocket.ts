export type Volume = {
  key:string; title:string; bytes:number; count:number; file:string; detail:string; ready:boolean; received?:number; scanStart?:number;
};
type Pocket = { packs:Volume[]; photos:string[]; field?:string[]; recitals?:string[] };
type Speech = { id:number; start:()=>void; done:()=>void; error:()=>void };

declare global {
  interface Window {
    shoinEdition?:Pocket;
    shoinBack?:()=>boolean;
  }
}

const edition = typeof window !== 'undefined' ? window.shoinEdition : undefined;
export const pocket = !!edition;
const photos = new Set(edition?.photos);
export const bundledPages = new Set(edition?.recitals);
const anthology = new Set(edition?.field?.map(name=>'c'+name.split('.')[0]));
let channel:MessagePort|undefined;
let speech:Speech|undefined;
let state = { packs:edition?.packs ?? [], busy:false, message:'', active:'', received:0, batch:[] as string[] };
const queue:string[] = [];
const updates = new EventTarget();
export const snapshot = () => state;
export function subscribe(fn:()=>void) {
  updates.addEventListener('change',fn);
  return () => updates.removeEventListener('change',fn);
}

export function installed(key:string) {
  return !pocket || state.packs.some(v=>v.key===key&&v.ready);
}

export function photographPack(id:string, region:string, local:boolean) {
  if (!pocket) return undefined;
  if (!local) return photos.has(id) ? undefined : 'scenery';
  const code = Number(region.slice(0,2));
  const pack = code<=7?'north':code<=14?'east':code<=23?'central':code<=30?'kinki':code<=39?'west':'south';
  return anthology.has(id)&&!installed(pack)?'field':pack;
}

export function native(type:string, data:object = {}) {
  if (!pocket) return;
  const entry = JSON.stringify({type,...data});
  if (channel) channel.postMessage(entry);
  else queue.push(entry);
}

function download(batch:string[], grouped=true) {
  const first = state.packs.find(pack=>pack.key===batch[0])!;
  state = {...state, busy:true, message:'正在连接…', active:first.key, received:first.received??0, batch:grouped?batch:[]};
  native('download',{key:first.key});
}

export function collectVolumes(packs:Volume[]) {
  if (!pocket || state.busy) return;
  const needed=packs.filter(v=>!v.ready).sort((a,b)=>
    Number(!!b.received)-Number(!!a.received) || a.bytes-b.bytes);
  if (!needed.length) return;
  download(needed.map(v=>v.key),needed.length>1);
  updates.dispatchEvent(new Event('change'));
}

export function pauseDownloads() {
  state = {...state, batch:[], message:'正在暂停…'};
  native('pauseDownload');
  updates.dispatchEvent(new Event('change'));
}

export function say(lines:string[], rate:number, pitch:number, events:Speech) {
  speech = events;
  native('speak',{lines,rate,pitch,id:events.id});
}

export function stopNarration() {
  if (!speech) return;
  speech = undefined;
  native('stop');
}

if (pocket) {
  window.shoinBack = () => {
    const top = Array.from(document.querySelectorAll('dialog[open]')).at(-1);
    if (top) { top.dispatchEvent(new Event('cancel',{cancelable:true})); return true; }
    if (document.querySelector('.reader.quiet, .map-chooser .layer-list')) {
      window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
      return true;
    }
    return false;
  };
  window.addEventListener('message', e=>{
    if (e.data!=='shoin'||!e.ports.length||location.origin!=='https://appassets.androidplatform.net') return;
    channel = e.ports[0];
    channel.onmessage = ({data})=>{
      const event = JSON.parse(data);
      if (event.type==='speech') {
        if (speech && String(speech.id)===event.id) {
          const {start,done,error} = speech;
          if (event.message==='start') start();
          else {
            speech = undefined;
            if (event.message==='done') done(); else error();
          }
        }
      } else if (event.type==='progress'||event.type==='shelf') {
        const {batch,active}=state;
        const busy=event.type==='progress';
        state = {packs:event.state?.packs??state.packs, busy, message:event.message,
          active:event.id??'', received:event.received??0, batch:busy?batch:[]};
        if (!busy && batch.length && active===batch[0] && installed(active)) {
          const rest=batch.filter(k=>!installed(k));
          if (rest.length) download(rest);
          else state.message='所选语音卷均已校验装入。';
        }
        updates.dispatchEvent(new Event('change'));
      }
    };
    queue.splice(0).forEach(item=>channel!.postMessage(item));
  });
}
