import titles from './recitals.json';
import { hosted } from '../lib/online';
import { bundledPages, installed, pocket } from '../lib/pocket';

type ReadingPage = {voice:string; length:number; starts:number[]; lines:number[]; phrases:number[][]};
export type Recital = {volume:string; pages:ReadingPage[]};
const collection:Record<string,Recital> = titles;

export function recitalFor(book:string): Recital | undefined {
  return Object.hasOwn(collection, book) ? collection[book] : undefined;
}

export function pageRecording({volume, pages}:Recital, page:number) {
  const pack = 'tales-' + volume;
  const remote = hosted || (pocket && !bundledPages.has(pages[page].voice) && !installed(pack));
  const base = remote ? 'https://raw.githubusercontent.com/wujikei/wujikei.github.io/v1-' + pack : '';
  return base + '/recitals/' + volume + '/' + pages[page].voice + '.flac';
}

export function duration(book:Recital) {
  const seconds = Math.floor(book.pages.reduce((sum,p)=>sum+p.length,0)/1000);
  return Math.floor(seconds/60) + '′' + String(seconds%60).padStart(2,'0') + '″';
}
