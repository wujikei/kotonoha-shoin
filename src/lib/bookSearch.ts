import readings from '../data/bookKeys.json';
import { books, type Book } from '../data/library';

const index:Record<string,string[]>=readings;

export function titleKana(id:string) {
  return index[id]?.[0];
}

function fold(s:string) {
  return s.normalize('NFKC').toLowerCase().replace(/[・. '’　ー-]/g,'')
    .replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
}

function keywords(b:Book) {
  return fold([b.title,b.zh,b.author,b.genre,b.focus,...(index[b.id]??[])].join('\n'));
}

const labels=new Map(books.map(b=>[b.id,keywords(b)]));
export function matchesBook(b:Book,q:string) {
  const test=labels.get(b.id)??keywords(b);
  return q.trim().split(/\s+/).every(t=>test.includes(fold(t)));
}
