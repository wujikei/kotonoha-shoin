import { textIndex } from './textIndex';
import revisions from '../data/wordAudio.json';
import pronunciation from '../data/pronunciation.json';
import { hosted } from './online';
import { installed, pocket } from './pocket';
import { rangeHeaders } from './range';

type Cut = [block:string, start:number, length:number];
type Table = Record<string, Cut | string>;
const indices = new Map<number, Promise<Table>>();
const recordings = new Map<string, Blob>();

function reading(text:string) {
  if (text === '〜') return 'なみだっしゅ';
  return text.normalize('NFKC')
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
    .replace(/[・、〜～＝=。.\s-]/g, '');
}

const corrections: Record<string, string> = pronunciation;

export function correctedPronunciation(text:string) {
  const key = reading(text);
  if (Object.hasOwn(corrections, key)) return '/pronunciation/' + corrections[key] + '.flac';
}

async function find(key:string) {
  let bucket = 0;
  for (const c of key) bucket = (bucket * 31 + c.codePointAt(0)!) & 255;
  let table = indices.get(bucket);
  if (!table) {
    const load = textIndex<Table>('/word-audio/'+bucket,revisions[bucket]);
    table = load.catch(error => {
      if (indices.get(bucket) === table) indices.delete(bucket);
      throw error;
    });
    if (indices.size >= 32) indices.delete(indices.keys().next().value!);
    indices.set(bucket, table);
  }
  return (await table)[key];
}

async function recording([block, start, length]:Cut, signal:AbortSignal) {
  const group = block[0];
  const remote = hosted || (pocket && !installed('dict-' + group));
  const base = remote ? 'https://raw.githubusercontent.com/wujikei/wujikei.github.io/v1-dict-' + group : '';
  const file = base + '/diction/' + group + '/' + block.slice(1) + '.dat';
  const end = start + length - 1;
  const headers = remote ? {Range:'bytes=' + start + '-' + end} : rangeHeaders(start, end);
  const r = await fetch(file, {headers, signal});
  if (!r.ok) throw Error('Dictionary recording ' + r.status);
  const data = await r.arrayBuffer();
  const clip = r.status === 206 ? data : data.slice(start, start + length);
  if (clip.byteLength !== length || new DataView(clip).getUint32(0) !== 0x664c6143) {
    throw Error('Incomplete FLAC');
  }
  return new Blob([clip], {type:'audio/flac'});
}

export async function hasReading(text:string) {
  const key=reading(text);
  return !!key && (Object.hasOwn(corrections, key) || !!await find(key));
}

export async function dictionaryClip(text:string, signal:AbortSignal) {
  const key = reading(text);
  if (!key) return;
  const prior = recordings.get(key);
  if (prior) return prior;
  const cut = await find(key);
  if (signal.aborted) return;
  if (!cut || typeof cut === 'string') return cut;
  const clip = await recording(cut, signal);
  if (recordings.size >= 96) recordings.delete(recordings.keys().next().value!);
  recordings.set(key, clip);
  return clip;
}
