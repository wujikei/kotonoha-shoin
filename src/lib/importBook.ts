import { unzipSync } from 'fflate';
import type { Book, BookPage, Edition } from '../data/library';
import { plain } from './reading';
import { writeLocalBook } from './localBooks';

interface Section { title: string; lines: string[] }
const maxText = 64 * 1024 * 1024;
const note = (base:string, reading:string) => base && reading ? '￹'+base+'￺'+reading+'￻' : base;
const clean = (s:string) => s.replace(/[￹￺￻]/g,'');
const titleLine = /^(?:第?[〇一二三四五六七八九十百千万零壱弐参\d０-９]+[章节節巻部話篇回夜幕編]|序章|終章|まえがき|あとがき|プロローグ|エピローグ|付録|上巻|下巻|中巻)/u;

function txt(bytes:Uint8Array) {
  let body = '';
  try {
    const encoding = bytes[0]===255 && bytes[1]===254 ? 'utf-16le' : bytes[0]===254 && bytes[1]===255 ? 'utf-16be' : 'utf-8';
    body = new TextDecoder(encoding,{fatal:true}).decode(bytes);
  } catch {
    try { body = new TextDecoder('shift_jis',{fatal:true}).decode(bytes); }
    catch { throw Error('无法识别编码。请把文本另存为 UTF-8 再导入。'); }
  }
  if (body.includes('\0')) throw Error('文件中含有非文本数据，请确认它是纯文本。');
  const sections:Section[] = [];
  for (const raw of clean(body).split(/\r\n?|\n|\f/)) {
    if (!raw.trim()) continue;
    const line = raw.replace(/｜([^｜《》]{1,80})《([^《》]{1,80})》|([\p{Script=Han}々〆ヶ]{1,32})《([ぁ-ゖァ-ヺー・]{1,60})》/gu,
      (_,base,read,kanji,yomi)=>note(base || kanji, read || yomi));
    const heading = plain(line).trim();
    const title = heading.length<=60 && titleLine.test(heading) ? heading : '';
    if (!sections.length || title) sections.push({ title:title || '本文', lines:[] });
    sections.at(-1)!.lines.push(line);
  }
  return { sections, title:'', author:'' };
}

function xml(bytes:Uint8Array, name:string) {
  if (!bytes) throw Error('EPUB 缺少文件：'+name);
  const xml = new TextDecoder().decode(bytes).replace(/&nbsp;/g,'&#160;').replace(/&emsp;/g,'&#8195;');
  const doc = new DOMParser().parseFromString(xml,'application/xml');
  if (doc.querySelector('parsererror')) throw Error('无法解析 EPUB 中的 '+name+'。请使用未加密的标准电子书。');
  return doc;
}

const elements = (parent:Document|Element, name:string) => Array.from(parent.getElementsByTagNameNS('*',name));
const blocks = /^(?:address|article|blockquote|br|caption|dd|div|dl|dt|figcaption|h[1-6]|hr|li|main|p|pre|section|td|th|tr)$/;

function extract(parent:Node):string {
  if (parent.nodeType === Node.TEXT_NODE) return clean(parent.nodeValue ?? '').replace(/[\t\r\n]+/g,'');
  if (!(parent instanceof Element)) return '';
  const tag = parent.localName.toLowerCase();
  if (/^(?:script|style|noscript|svg|iframe|object|rt|rp|rtc|audio|video|template)$/.test(tag) || parent.hasAttribute('hidden')) return '';
  if (tag==='ruby') {
    let text = '', base = '';
    for (const child of parent.childNodes) {
      if (child instanceof Element && child.localName==='rt') {
        text += note(base,clean(child.textContent ?? '').trim());
        base='';
      } else base += extract(child);
    }
    return text+base;
  }
  const text = Array.from(parent.childNodes,extract).join('');
  return blocks.test(tag) ? '\n'+text+'\n' : text;
}

function entryPath(href:string, base='') {
  const url = new URL(href, 'https://epub.local/'+base);
  if (url.origin!=='https://epub.local') throw Error('此书引用了外部章节，无法在本地完整打开。');
  return decodeURIComponent(url.pathname.slice(1));
}

async function epub(bytes:Uint8Array) {
  const read = (names:Set<string>) => {
    let size = 0;
    try {
      return unzipSync(bytes,{ filter: file=>{
        if (!names.has(file.name)) return false;
        size += file.originalSize;
        if (size>maxText) throw Error();
        return true;
      } });
    } catch {
      throw Error(size>maxText?'书中文字超过 64 MiB，建议分卷导入。':'不能解开此 EPUB。请确认文件完整且未加密。');
    }
  };
  const container = 'META-INF/container.xml';
  const root = xml(read(new Set([container]))[container], container);
  const path = elements(root,'rootfile')[0]?.getAttribute('full-path');
  if (!path) throw Error('EPUB 中未找到书籍目录。');
  const opf = xml(read(new Set([path]))[path],path);
  const manifest = new Map(elements(opf,'item').map(el=>[el.id,el]));
  const chapters:string[] = [];
  for (const ref of elements(opf,'itemref')) {
    const item = manifest.get(ref.getAttribute('idref') ?? '');
    const href = item?.getAttribute('href');
    if (!item || !href) throw Error('EPUB 目录中有缺失的章节。');
    if (item.getAttribute('properties')?.split(/\s+/).includes('nav')) continue;
    if (!/^(?:application\/xhtml\+xml|text\/html)$/.test(item.getAttribute('media-type') ?? '')) continue;
    chapters.push(entryPath(href,path));
  }
  const files = read(new Set(chapters));
  const sections:Section[] = [];
  for (const [i,key] of chapters.entries()) {
    if (i%8===0) await new Promise(r=>setTimeout(r,0));
    const doc = xml(files[key],key);
    const body = elements(doc,'body')[0];
    if (!body) throw Error('章节缺少正文：'+key);
    const lines = extract(body).split('\n').filter(s=>s.trim());
    if (!lines.length) continue;
    const heading = Array.from(body.getElementsByTagName('*')).find(el=>/^h[1-6]$/.test(el.localName));
    const title = heading ? plain(extract(heading)).trim() : (elements(doc,'title')[0]?.textContent ?? '').trim();
    sections.push({title:title.slice(0,100) || '第 '+(sections.length+1)+' 节',lines});
  }
  return {sections,title:elements(opf,'title')[0]?.textContent?.trim(),author:elements(opf,'creator')[0]?.textContent?.trim()};
}

function split(long:string) {
  if (long.length<=820) return [long];
  const parts:string[] = [];
  let piece = '';
  for (const m of long.matchAll(/￹[^￺]+￺[^￻]+￻|./gu)) {
    piece+=m[0];
    if (piece.length>=820 || (piece.length>=460 && /[。！？!?」』]/.test(m[0]))) {
      parts.push(piece);
      piece='';
    }
  }
  if (piece) parts.push(piece);
  return parts;
}

export async function importBook(file:File) {
  const type = file.name.split('.').pop()?.toUpperCase();
  if (type!=='TXT' && type!=='EPUB') throw Error('请选择 .txt 或 .epub 文件。');
  if (file.size>(type==='TXT'?maxText:256*1024*1024)) throw Error('文件过大，建议分卷导入（TXT 至多 64 MiB，EPUB 至多 256 MiB）。');
  const data = await file.arrayBuffer();
  const bytes = new Uint8Array(data);
  const {sections,title,author} = type==='TXT' ? txt(bytes) : await epub(bytes);
  // EPUB containers may be re-packed with new timestamps without changing the book.
  const content = new TextEncoder().encode(JSON.stringify([title,author,sections]));
  const hash = await crypto.subtle.digest('SHA-256',content);
  const revision = Array.from(new Uint8Array(hash).slice(0,12),b=>b.toString(16).padStart(2,'0')).join('');
  const pages:BookPage[] = [];
  let chars=0;
  for (const section of sections) {
    let length=0;
    for (const line of section.lines) for (const text of split(line)) {
      const n = plain(text).length;
      if (!length || length+n>800) {
        pages.push({title:section.title, start:!length, lines:[]});
        length=0;
      }
      pages.at(-1)!.lines.push(text);
      length+=n;
      chars+=n;
    }
  }
  if (!chars) throw Error('没有找到可读文字。纯图片、扫描书及加密书暂不支持。');
  const book:Book = {
    id:'local-'+revision, local:true, genre:type, author:author || '本地藏书',
    title:title || file.name.replace(/\.[^.]+$/,''), zh:file.name,
    meta:{chars,pages:pages.length,sections:sections.length,revision},
    print:[154158,111652,143753,121618,152502,118799,106968,106962][new Uint8Array(hash)[0]%8],
    focus:'来自 '+file.name+'。按原文顺序编排，保留文字与注音。'+(type==='EPUB'?'不含图片、样式与音视频。':''),
  };
  const edition:Edition = {sources:[],pages};
  const existing=await writeLocalBook(book,edition);
  return {book: existing ?? book, seen:Boolean(existing)};
}
