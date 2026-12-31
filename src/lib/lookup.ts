import metadata from '../data/lexicon.json';
import type { JLPTLevel } from '../types';

export type Definition = [id: string, head: string, kana: string, gloss: string, level: JLPTLevel | '', hasNotes?: number];
export type Character = [on: string[], kun: string[], gloss: string, strokes: number, level: string, related: Definition[]];

export async function loadIndex<T>(name: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/lexicon/' + name + '.json?v=' + metadata.revision, { signal });
  if (!response.ok) throw Error('词典未能载入');
  return response.json();
}

export function normalize(input: string) {
  return input.trim().normalize('NFKC').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0)-96));
}

const forms: [RegExp,string[]][] = [
  [/でした$|です$/, ['']],
  [/し(?:た|て|ている|ました|ます|ません)$/, ['する','す']],
  [/き(?:ました|ます|ません)$/, ['く','る']],
  [/み(?:ました|ます|ません)$/, ['む','る']],
  [/り(?:ました|ます|ません)$/, ['る']],
  [/いました$|います$|いません$/, ['う']],
  [/きませんでした$/, ['く']],
  [/ませんでした$|ました$|ます$|ません$|なかった$|ない$/, ['る']],
  [/くなかった$|くない$|かった$/, ['い']],
  [/った$|って(?:いる|いた|います|いません)?$/, ['う','つ','る','く']],
  [/いた$|いて(?:いる|いた|います)?$/, ['く']],
  [/いだ$|いで(?:いる|いた|います)?$/, ['ぐ']],
  [/んだ$|んで(?:いる|いた|います)?$/, ['む','ぶ','ぬ']],
  [/た$|て(?:いる|いた|います)?$/, ['る']],
];

export function wordBucket(q: string) {
  const [first,second] = Array.from(q);
  return (first.codePointAt(0)! * 31 + (second?.codePointAt(0) ?? 0)) % 512;
}

export async function lookUp(input: string, scan: boolean, signal: AbortSignal) {
  const term = normalize(input);
  const chars = Array.from(term);
  if (!chars.length) return [];
  const queries = new Set<string>([term]);
  if (scan) for (let n = chars.length-1; n > 0; n--) queries.add(chars.slice(0,n).join(''));
  const guesses: string[] = [];
  for (const q of queries) {
    if (q.length < 2) continue;
    for (const [end, formsToTry] of forms) {
      const root = q.replace(end, '');
      if (!root || root === q || root.length === 1 && !/\p{Script=Han}/u.test(root)) continue;
      for (const suffix of formsToTry) guesses.push(root+suffix);
    }
  }
  const candidates = Array.from(new Set([term,...[...queries, ...guesses].sort((a,b) => b.length - a.length)]));
  const groups = [...new Set(candidates.map(wordBucket))];
  const dictionaries = new Map(await Promise.all(groups.map(async n => {
    const data = await loadIndex<Record<string,Definition[]>>('words-' + n, signal);
    return [n, data] as const;
  })));
  const found = new Map<string,Definition>();
  for (const q of candidates) {
    const group = dictionaries.get(wordBucket(q))!;
    if (!Object.hasOwn(group,q)) continue;
    for (const d of group[q]) if (!found.has(d[0])) found.set(d[0],d);
    if (found.size && (q === term || !scan)) break;
  }
  return Array.from(found.values()).slice(0, 18);
}

export function characterInfo(c: string, signal?: AbortSignal) {
  const n = c.codePointAt(0)! % 128;
  return Promise.all([
    loadIndex<Record<string,Character>>('chars-' + n, signal),
    loadIndex<Record<string,string[]>>('pen-' + n, signal),
  ]).then(([dict, pen]) => ({ info: dict[c], paths: pen[c] }));
}
