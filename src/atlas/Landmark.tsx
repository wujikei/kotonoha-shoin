import { useEffect, useRef } from 'react';
import { useStudy } from '../context/StudyContext';
import type { Spot } from './gazetteer';

export function Landmark({photo,city}:{photo:Spot;city:string}) {
  const {x,y,lat,lng}=photo;
  const {profile:{theme}}=useStudy();
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current!;
    const ctx=canvas.getContext('2d');
    if (!ctx) return;
    let worker:Worker|undefined;
    const observer=new IntersectionObserver(entries=>{
      if (!entries.some(e=>e.isIntersecting)) return;
      observer.disconnect();
      const w=canvas.width,h=canvas.height;
      const left=Math.round(4*x-w/2),top=Math.round(4*y-h/2);
      const tiles=new Map<string,[number,number]>();
      ctx.clearRect(0,0,w,h);
      for (let tx=Math.floor(left/512);tx<=Math.floor((left+w-1)/512);tx++) {
        for (let ty=Math.floor(top/512);ty<=Math.floor((top+h-1)/512);ty++) {
          tiles.set('10/'+tx+'-'+ty,[512*tx-left,512*ty-top]);
        }
      }
      worker=new Worker(new URL('./paint.worker.ts',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{
        const offset=tiles.get(data.id);
        const pixels=data.pixels as Uint8ClampedArray<ArrayBuffer>|undefined;
        if (offset&&pixels) {
          for (let n=3;n<pixels.length;n+=4) pixels[n]=255;
          ctx.putImageData(new ImageData(pixels,514),offset[0]-1,offset[1]-1,1,1,512,512);
        }
        tiles.delete(data.id);
        if (!tiles.size) worker?.terminate();
      };
      for (const id of tiles.keys()) worker.postMessage({id,theme,mode:theme==='yozakura'?'lights':'terrain'});
    },{rootMargin:'240px'});
    observer.observe(canvas);
    return ()=>{observer.disconnect();worker?.terminate();};
  },[x,y,theme]);
  return <span className="landmark">
    <canvas width="768" height="432" ref={ref} aria-hidden="true"/>
    <i aria-hidden="true"/>
    <strong lang="ja">{city}</strong>
    <small>{lat.toFixed(3)}° N　{lng.toFixed(3)}° E</small>
  </span>;
}
