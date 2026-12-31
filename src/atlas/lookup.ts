import type { Topic } from './gazetteer';

export const categories:Topic[]=['stations','nature','rivers','sites','old','pictures'];
export const ledgers={people:'人物',works:'作品',produce:'物产',festivals:'庆典',years:'年表'};
export type Ledger=keyof typeof ledgers;
export const archiveKeys=Object.keys(ledgers) as Ledger[];
export type Catalog=Topic|Ledger|'field'|'postal'|'all'|'archive';
export type Result=[Exclude<Catalog,'all'|'archive'>,string,string,string,string,string?];
export type Query={id:number;group:Catalog;text:string;limit:number;focus?:string;cities?:Record<string,string>};
export type PlaceSummary=[string,number,Result];
export type Answers={locations?:PlaceSummary[];pending?:boolean;id:number;total:number;items:Result[];failed?:boolean};

export const normalize=(s:string)=>s.normalize('NFKC').toLowerCase()
  .replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60))
  .replace(/[-\s'’・_]/g,'').replace(/[ôō]|oo|ou/g,'o').replace(/[ûū]|uu/g,'u');

export type AtlasFilter=Ledger|'archive'|'field';
export function findLink(group:AtlasFilter,term:string,cid?:string) {
  return '#atlas/find/'+group+'/'+encodeURIComponent(term.trim())+(cid?'/'+cid:'');
}
export function findFilter(route:string[]):AtlasFilter|undefined {
  const [head,filter,query]=route;
  if(head==='find'&&(filter==='field'||query?.trim()&&(filter==='archive'||Object.hasOwn(ledgers,filter))))return filter as AtlasFilter;
}
