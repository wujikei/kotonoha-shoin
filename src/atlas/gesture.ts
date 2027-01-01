import { clamp, fit, initial, unproject, xy, type Camera, type Point, type Viewport } from './space';

type Inputs={
  resize:(v:Viewport)=>void;
  paint:(v:Viewport,destination?:Camera,zoomAnchor?:Point)=>void;
  target:(point:Point,touch:boolean)=>void;
  hover:(pt?:Point)=>boolean;
  motion:()=>boolean;
};

const dist=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const angle=(a:Point,b:Point)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const middle=(a:Point,b:Point):Point=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
const wrap=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n));

export function navigate(canvas:HTMLCanvasElement,events:Inputs,stored?:Camera) {
  const motionLimit=matchMedia('(prefers-reduced-motion: reduce)');
  const abort=new AbortController();
  const {signal}=abort;
  const left=xy(121.5,46.6)[0],right=xy(154.4,46.6)[0],north=xy(145,46.6)[1],south=xy(136,20.1)[1];
  const pointers=new Map<number,Point>();
  let view:Viewport;
  let active=false;
  let frame=0;
  let animation:{start:number;from:Camera;to:Camera;duration:number}|undefined;
  let zoomAnchor:Point|undefined;
  let pressed:Point|undefined,dragged=false,overview=!stored;
  let lastTap:Point|undefined,tapTime=0;
  let tap:{point:Point;touch:boolean}|undefined;
  let min=.05;
  let fitted:Point[]|undefined;
  const trim=(a:Camera)=>({
    x:clamp(a.x,left,right),y:clamp(a.y,north,south),scale:clamp(a.scale,min,1080),
    rotation:wrap(a.rotation),tilt:clamp(a.tilt,0,1.05),
  });

  function render(now:number) {
    frame=0;
    if(animation) {
      const {from,to,start,duration}=animation;
      const t=clamp((now-start)/duration,0,1);
      const f=t*t*(3-2*t);
      const r=(a:number,b:number)=>a+(b-a)*f;
      const travel=dist([from.x,from.y],[to.x,to.y]);
      const base=Math.exp(r(Math.log(from.scale),Math.log(to.scale)));
      const reach=travel*base/Math.max(view.w,view.h);
      const scale=base/(1+Math.max(0,reach-.86)*Math.sin(f*Math.PI));
      Object.assign(view,trim({
        x:r(from.x,to.x),y:r(from.y,to.y),scale,
        rotation:from.rotation+f*wrap(to.rotation-from.rotation),tilt:r(from.tilt,to.tilt),
      }));
      if (t<1) redraw();
      else animation=undefined;
    }
    if(view)events.paint(view,animation?.to,zoomAnchor);
  }
  function redraw() {
    if(active&&!frame&&!signal.aborted) frame=requestAnimationFrame(render);
  }
  function resize() {
    const ratio=Math.min(window.devicePixelRatio||1,3);
    const visible=canvas.clientWidth>=2&&canvas.clientHeight>=2&&getComputedStyle(canvas).visibility!=='hidden';
    if(!visible){
      active=false;
      cancelAnimationFrame(frame);
      frame=0;
      if(animation) Object.assign(view,animation.to);
      animation=undefined;
      if(view)return;
    }
    // A theme change can recreate the camera while the reading pane covers the map.
    const w=visible?canvas.clientWidth:canvas.width/ratio;
    const h=visible?canvas.clientHeight:canvas.height/ratio;
    if(active&&w===view?.w&&h===view.h&&ratio===view.ratio)return;
    active=visible;
    const home=initial(w,h);
    min=Math.min(home.scale,Math.max(.06,Math.min(w,h)/5500));
    const camera=view||stored||home;
    view={...trim(overview?home:camera),w,h,ratio};
    if (fitted) follow(fitted,true);
    else if (overview) animation=undefined;
    if(active)events.resize(view);
    redraw();
  }
  function move(camera:Camera,transition=0) {
    animation=undefined;
    zoomAnchor=undefined;
    overview=false;
    fitted=undefined;
    const to=trim(camera);
    if(active&&transition>0&&!motionLimit.matches&&events.motion()) {
      animation={from:{...view},to,start:performance.now(),duration:transition};
    } else Object.assign(view,to);
    redraw();
  }
  function focus(x:number,y:number,scale:number,instant=false) {
    move({...view,x,y,scale,rotation:0},instant?0:750);
  }
  function zoomBy(k:number,at:Point=[view.w/2,view.h/2],duration=255) {
    const anchor=unproject(view,...at);
    const z=clamp((animation?.to.scale??view.scale)*k,min,1080);
    const ratio=1-view.scale/z;
    move({...view,scale:z,x:view.x+(anchor[0]-view.x)*ratio,y:view.y+(anchor[1]-view.y)*ratio},duration);
    if (k>1) zoomAnchor=anchor;
  }
  function reset() {
    const target=initial(view.w,view.h);
    move(target,720);
    overview=true;
  }
  function follow(points:Point[],instant=false) {
    const gutter=Math.min(Math.min(view.w,view.h)*.295,Math.max(86,Math.min(view.w,view.h)*.19));
    const camera=fit(view.w,view.h,points,0,.52,gutter);
    move({...camera,scale:Math.min(camera.scale,16)},instant?0:750);
    fitted=points;
  }
  function islands(which:'south'|'east') {
    const points=which==='south'?[xy(122.92,24.48),xy(131.4,30.67)]:[xy(139.25,34.89),xy(142.33,26.58)];
    move(fit(view.w,view.h,points,0,.44,Math.min(view.w,view.h)*.2),760);
  }
  function tilt() {
    const next=animation?.to??view;
    move({...next,tilt:next.tilt===0?.52:next.tilt<.72?.9:0},420);
  }
  function turn(angle:number) {
    move({...view,rotation:angle===0?0:view.rotation+angle},330);
  }
  function position(e:MouseEvent):Point {
    const b=canvas.getBoundingClientRect();
    return [e.clientX-b.left,e.clientY-b.top];
  }
  function slide(from:Point,to:Point,twist=0,ratio=1) {
    const a=unproject(view,...from);
    const changed={...view,rotation:view.rotation+twist,scale:clamp(view.scale*ratio,min,1080)};
    const b=unproject(changed,...to);
    move({...changed,x:view.x+a[0]-b[0],y:view.y+a[1]-b[1]});
    if (ratio>1) zoomAnchor=a;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0) return;
    tap=undefined;
    canvas.setPointerCapture(e.pointerId);
    const p=position(e);
    pointers.set(e.pointerId,p);
    pressed=p;
    events.hover();
    dragged=pointers.size>1;
    animation=undefined;
    canvas.style.cursor='grabbing';
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    const p=position(e);
    if(!pressed||!pointers.has(e.pointerId)) {
      if(e.pointerType!=='touch') canvas.style.cursor=events.hover(p)?'pointer':'grab';
      return;
    }
    if(!dragged&&dist(pressed,p)<4) return;
    events.hover();
    dragged=true;
    const [a,b]=[...pointers.values()];
    pointers.set(e.pointerId,p);
    if (b) {
      const [u,v]=[...pointers.values()];
      slide(middle(a,b),middle(u,v),wrap(angle(u,v)-angle(a,b)),dist(u,v)/Math.max(1,dist(a,b)));
    } else slide(a,p);
  },{signal});
  canvas.addEventListener('pointerleave',()=>events.hover(),{signal});
  canvas.addEventListener('lostpointercapture',e=>{
    pointers.delete(e.pointerId);
    if(!pointers.size) {pressed=undefined;canvas.style.cursor='grab';}
  },{signal});
  // A touch may dispatch its compatibility click onto a dialog opened on pointerup.
  canvas.addEventListener('click',()=>{
    if(!tap)return;
    events.target(tap.point,tap.touch);
    tap=undefined;
  },{signal});
  canvas.addEventListener('pointerup',e=>{
    pointers.delete(e.pointerId);
    if (pressed&&!dragged) {
      const p=position(e);
      if(lastTap&&performance.now()-tapTime<315&&dist(p,lastTap)<23) {
        zoomBy(2,p);
        lastTap=undefined;
      } else {
        tap={point:p,touch:e.pointerType==='touch'};
        lastTap=p; tapTime=performance.now();
      }
    }
    if (!pointers.size) pressed=undefined;
    canvas.style.cursor='grab';
  },{signal});
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const d=e.deltaY*(e.deltaMode===1?22:e.deltaMode===2?view.h:1);
    events.hover();
    zoomBy(Math.exp(-clamp(d*(e.ctrlKey?.012:.0027),-.66,.66)),position(e),Math.abs(d)>30?138:0);
  },{signal,passive:false});
  canvas.addEventListener('keydown',e=>{
    if (e.ctrlKey||e.metaKey||e.altKey) return;
    events.hover();
    switch(e.key) {
      case '+':case '=':zoomBy(1.7);break;
      case '-':zoomBy(1/1.7);break;
      case 'Home':case '0':reset();break;
      case 'ArrowLeft':slide([0,0],[72,0]);break;
      case 'ArrowRight':slide([72,0],[0,0]);break;
      case 'ArrowUp':slide([0,0],[0,72]);break;
      case 'ArrowDown':slide([0,72],[0,0]);break;
      case 'Enter':events.target([view.w/2,view.h/2],true);break;
      case '[':turn(-.22);break;
      case ']':turn(.22);break;
      default:return;
    }
    e.preventDefault();
  },{signal});
  const observer=new ResizeObserver(resize);
  resize();
  observer.observe(canvas);
  window.addEventListener('resize',resize,{signal});
  return {
    get view(){return view;},get overview(){return overview;},
    zoomBy,reset,focus,turn,tilt,islands,redraw,follow,
    dispose(){ abort.abort();observer.disconnect();cancelAnimationFrame(frame); },
  };
}

export type Navigator = ReturnType<typeof navigate>;
