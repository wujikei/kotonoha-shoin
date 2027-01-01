import { useEffect, useRef, useState } from 'react';
import { useStudy } from '../context/StudyContext';
import { useData, type City } from './gazetteer';

function Graph({profile,city}:{profile:number[];city:City}) {
  const [pos,set]=useState(128);
  const {profile:preferences}=useStudy();
  const ref=useRef<HTMLCanvasElement>(null);
  const max=Math.max(30,...profile),min=Math.min(0,...profile);
  useEffect(()=>{
    const canvas=ref.current!;
    const ctx=canvas.getContext('2d')!;
    const style=getComputedStyle(canvas);
    const get=(name:string)=>style.getPropertyValue('--'+name).trim();
    function paint() {
      const ratio=window.devicePixelRatio||1;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      canvas.width=w*ratio;canvas.height=h*ratio;
      ctx.scale(ratio,ratio);
      const x=(i:number)=>2+i*(w-4)/256,y=(a:number)=>h-6-(a-min)/(max-min)*(h-22);
      ctx.beginPath();
      ctx.moveTo(x(0),y(0));
      profile.forEach((n,i)=>ctx.lineTo(x(i),y(n)));
      ctx.lineTo(x(256),y(0));
      ctx.closePath();
      const fills=ctx.createLinearGradient(0,0,0,h);
      fills.addColorStop(0,get('accent-secondary'));
      fills.addColorStop(y(0)/h,get('accent-cool'));
      fills.addColorStop(Math.min(1,y(0)/h+.01),'#729eae');
      fills.addColorStop(1,'#355d80');
      ctx.globalAlpha=.85;
      ctx.fillStyle=fills;
      ctx.fill();
      ctx.globalAlpha=1;
      const line=(a:number,b:number,c:number,d:number,paint:string)=>{
        ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.strokeStyle=paint;ctx.lineWidth=1;ctx.stroke();
      };
      line(0,y(0),w,y(0),get('border-strong'));
      line(x(128),6,x(128),h-3,get('border-strong'));
      line(x(pos),2,x(pos),h-4,get('accent-primary'));
      ctx.beginPath();ctx.arc(x(pos),y(profile[pos]),4,0,Math.PI*2);
      ctx.fillStyle=get('accent-primary');ctx.fill();
      ctx.lineWidth=1.5;ctx.strokeStyle=get('bg-canvas');ctx.stroke();
    }
    const observer=new ResizeObserver(paint);
    observer.observe(canvas);paint();
    return ()=>observer.disconnect();
  },[max,min,pos,profile,preferences.theme]);
  const distance=Math.abs(pos-128)*.25;
  const name=pos===128?city.name:(pos>128?'东':'西')+' '+distance+' km';
  return <figure className="transect">
    <figcaption><span>东西地形剖面</span><output>{name} · 约 {profile[pos]} m</output></figcaption>
    <div>
      <canvas ref={ref} aria-hidden/>
      <input aria-label="沿纬线查看海拔" type="range" min="0" max="256" step="1" value={pos}
        onChange={e=>set(+e.target.value)} aria-valuetext={name+'，约 '+profile[pos]+' 米'}/>
    </div>
    <div className="transect-axis"><span>西 32 km</span><button onClick={()=>set(128)}>回到地名点</button><span>东 32 km</span></div>
  </figure>;
}

export function Transect({city}:{city:City}) {
  const {data}=useData<Record<string,number[]>>('section/'+city.pref);
  return data?.[city.id]?<Graph city={city} profile={data[city.id]}/>:null;
}
