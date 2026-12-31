export type Point = [number, number];
export type Place = { name: string; lng: number; lat: number };
export type Camera = { x: number; y: number; scale: number; rotation: number; tilt: number };
export type Viewport = Camera & { w: number; h: number; ratio: number };

const world = 65536;
const radians = Math.PI/180;

export const clamp = (x:number,min:number,max:number) => Math.max(min,Math.min(max,x));

export function xy(lng:number,lat:number):Point {
  return [(lng+180)*world/360,(1-Math.asinh(Math.tan(lat*radians))/Math.PI)*world/2];
}

export function coordinates(x:number,y:number):Point {
  return [x*360/world-180,Math.atan(Math.sinh(Math.PI*(1-2*y/world)))/radians];
}

export function metersAt(y:number) {
  return 611.496/Math.cosh(Math.PI*(1-2*y/world));
}

export function project(view:Viewport,x:number,y:number,altitude=0):Point {
  const dx=x-view.x, dy=y-view.y;
  const c=Math.cos(view.rotation),s=Math.sin(view.rotation);
  return [view.w/2+(dx*c-dy*s)*view.scale,view.h/2+(dx*s+dy*c)*view.scale*Math.cos(view.tilt)-altitude*lift(view)];
}

export function unproject(view:Viewport,sx:number,sy:number):Point {
  const dx=(sx-view.w/2)/view.scale,dy=(sy-view.h/2)/view.scale/Math.cos(view.tilt);
  const c=Math.cos(view.rotation),s=Math.sin(view.rotation);
  return [view.x+dx*c+dy*s,view.y-dx*s+dy*c];
}

export function lift(view:Camera) {
  return Math.sin(view.tilt)*Math.sqrt(Math.min(view.scale,72))*6.4/metersAt(view.y);
}

export function fit(w:number,h:number,places:Point[],rotation:number,tilt:number,gutter:number):Camera {
  const c=Math.cos(rotation),s=Math.sin(rotation);
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  for(const [x,y] of places) {
    const a=x*c-y*s, k=x*s+y*c;
    l=Math.min(l,a); r=Math.max(r,a);
    t=Math.min(t,k); b=Math.max(b,k);
  }
  const cx=(l+r)/2,cy=(t+b)/2;
  const scale=Math.min((w-2*gutter)/Math.max(1,r-l),(h-2*gutter)/Math.max(1,(b-t)*Math.cos(tilt)));
  return {x:cx*c+cy*s,y:-cx*s+cy*c,scale,rotation,tilt};
}

export function initial(w:number,h:number) {
  const ratio = w/h;
  const compact = clamp((620-w)/80,0,1)*clamp((530-h)/70,0,1);
  const center = .06-.095*compact;
  const rotation = -.2+(center+.2)*clamp((ratio-.78)/.24,0,1)+(.31-center)*clamp((ratio-1.12)/.32,0,1);
  return fit(w,h,[
    xy(141.93,45.52),xy(145.8,43.38),xy(144.33,44.08),xy(129.49,33.25),
    xy(130.6,31.02),xy(131,31.42),xy(139.8,34.92),xy(139.4,41.56),xy(130.2,34.5),
  ],rotation,.56,Math.min(w,h)*(.117+.061*compact));
}
