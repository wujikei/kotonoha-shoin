import type { AtlasIndex } from './streetGrid';

type Arrival={path:string;data:Promise<ArrayBuffer|null>};
declare global {
  interface Window {
    atlasPages?:Promise<AtlasIndex|null>;
    atlasDoor?:Arrival & {city:string};
    atlasLand?:Map<string,Arrival>;
    atlasArrival?:{city:string;street:Arrival};
  }
}

// Preserve an in-flight document fetch across the worker boundary, even with the HTTP cache off.
export function arrival(kind:'street'|'land'|'door',path='') {
  const first=kind==='door'?window.atlasDoor:kind==='land'?window.atlasLand?.get(path):window.atlasArrival?.street;
  if(!first)return;
  const {port1,port2}=new MessageChannel();
  first.data.then(data=>{port1.postMessage(data);port1.close();});
  return {path:first.path,port:port2};
}

export function incoming(port:MessagePort) {
  return new Promise<ArrayBuffer|null>(resolve=>{
    port.onmessage=({data})=>{resolve(data);port.close();};
  });
}
