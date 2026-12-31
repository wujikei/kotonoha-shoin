import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Mail, RotateCcw, Search, Volume2 } from 'lucide-react';
import { gallery, plateURL } from '../data/gallery';
import { speakJapanese } from '../lib/audio';
import { useData, normalize, type City } from './gazetteer';
import { letters } from './letters';
import type { Pair } from './field';
import './postcard.css';

type District=[string,string,string,string?];
type Booklet=Record<string,{parts:Pair[];records:District[]}>;
type Line={id:string;parts:Pair[];entry:District};
type Script='kanji'|'kana'|'test';
const safe=(name:string)=>!/[、〜～]|番地.*以[上下降]/.test(name);
const resultLabel=([,name,,note]:District)=>name||note;

function Back({stamp}:{stamp:number}) {
  const [version,choose]=useState(stamp);
  const [answer,mark]=useState('');
  const [more,reveal]=useState(false);
  const [id,text,kana,translation,word,wrong,note]=letters[version];
  const card=gallery.find(a=>a.id===id)!;
  const index=text.indexOf(word);
  const ok=answer===word;
  const turn=(by:number)=>{
    choose(i=>(i+by+letters.length)%letters.length);
    mark('');
    reveal(false);
  };
  return <>
    <div className="letter-art" key={id}>
      <img lang="ja" alt={card.alt} src={plateURL(card)}/>
      <p className="letter-hand" lang="ja">{text.slice(0,index)}<b>{ok?word:'　'}</b>{text.slice(index+word.length)}</p>
    </div>
    <div className="letter-switch">
      <button onClick={()=>turn(-1)} aria-label="上一张画笺"><ChevronLeft/></button>
      <a lang="ja" target="_blank" rel="noreferrer" href={'https://www.clevelandart.org/art/'+card.accession}>{card.artist} ・ {card.name}</a>
      <button onClick={()=>turn(1)} aria-label="下一张画笺"><ChevronRight/></button>
    </div>
    <section className="post-answer">
      <h3>补上缺的助词</h3>
      <p>{translation}</p>
      <div className="letter-options" lang="ja">
        {(version%3===0||version%5===0?[word,wrong]:[wrong,word]).map(v=><button key={v} disabled={ok} aria-pressed={answer===v} onClick={()=>mark(v)}>{v}{ok&&answer===v&&<Check/>}</button>)}
        <button onClick={()=>speakJapanese(text)} lang="zh-CN"><Volume2/>听整句</button>
        <button aria-pressed={more} onClick={()=>reveal(!more)} lang="zh-CN">读音</button>
      </div>
      {more&&<p lang="ja">{kana}</p>}
      <p role="status">{answer&&(ok?'答对了。'+note:'换个助词，再听一遍。')}</p>
    </section>
  </>;
}

function Address({line,stamp}:{line:Line;stamp:number}) {
  const [mode,show]=useState<Script>('kanji');
  const [filled,fill]=useState(0);
  const [miss,wrong]=useState(-1);
  const {parts,entry:[code,name,reading,limit]}=line;
  const heading=parts.at(-1)![0];
  const partsAll:Pair[]=name&&safe(name)?[...parts,[name,reading]]:parts;
  const quiz=mode==='test';
  const done=filled===partsAll.length;
  const offset=1+Number(code.slice(-3))%(partsAll.length-1);
  const card=gallery.find(a=>a.id===letters[stamp][0])!;
  const choose=(value:Script)=>{show(value);fill(0);wrong(-1);};
  return <>
    <div className="address-sheet" lang="ja">
      <div className="address-top">
        <div aria-hidden="true" className="ticket-stamp"><img alt="" src={plateURL(card)}/></div>
        <div className="address-code" aria-label={'〒'+code}>{[...code].map((n,i)=><span key={i}>{n}</span>)}</div>
      </div>
      <div className="address-target">
        {partsAll.map(([part,kana],i)=><span key={i} data-empty={quiz&&i>=filled} data-active={quiz&&i===filled}>{quiz&&i>=filled?'　　':mode==='kana'?kana:part}</span>)}
      </div>
      <footer>
        <span>郵便はがき</span>
        <span>{heading}</span>
      </footer>
    </div>
    <div className="letter-options">
      <button aria-pressed={mode==='kanji'} onClick={()=>choose('kanji')}>汉字</button>
      <button aria-pressed={mode==='kana'} onClick={()=>choose('kana')}>平假名</button>
      <button aria-pressed={quiz} onClick={event=>{choose('test');event.currentTarget.closest('.letter-face')?.scrollIntoView({block:'start'});}}>{quiz?<><RotateCcw/>重排</>:'试着排列'}</button>
    </div>
    {quiz?<section className="post-answer">
      <h3>从大到小，点选地名</h3>
      <div className="letter-options address-scraps" lang="ja">
        {partsAll.map((_,n)=>{
          const i=(n+offset)%partsAll.length;
          return <button key={i} disabled={i<filled} aria-pressed={i===miss} onClick={()=>{
            if(filled===i){fill(i+1);wrong(-1);}
            else wrong(i);
          }}>{partsAll[i][0]}{i<filled&&<Check/>}</button>;
        })}
      </div>
      <p role="status">{done?'地址顺序正确。现在把明信片翻过来，写一句问候。':miss>=0?'先写「'+partsAll[filled][1]+'」。':'还差 '+(partsAll.length-filled)+' 段。'}</p>
    </section>:<p className="letter-yomi" lang="ja">{partsAll.map((p,i)=><span key={i}>{p[mode==='kana'?0:1]}</span>)}</p>}
    {(!safe(name)||limit)&&<div className="district-note">
      <span>邮编适用范围</span>
      <p lang="ja">{[name,limit].filter(Boolean).join(' ・ ')}</p>
      {limit?.endsWith('一円')&&<p>这里的「一円」是“整个地区”，与钱无关，不写进地址。</p>}
    </div>}
  </>;
}

function LetterBook({items,target}:{items:Line[];target?:string}) {
  const [term,type]=useState('');
  const [open,search]=useState(false);
  const [side,flip]=useState(false);
  const [opened,view]=useState(false);
  const [limit,extend]=useState(15);
  const [index,pick]=useState(()=>{
    const n=target?items.findIndex(x=>x.id===target):-1;
    return n>=0?n:Math.max(0,items.findIndex(x=>x.entry[1]&&!x.entry[3]&&safe(x.entry[1])));
  });
  const line=items[index];
  const zip=line.entry[0];
  const stamp=Number(zip)%letters.length;
  const select=(n:number)=>{view(false);pick((n+items.length)%items.length);search(false);type('');extend(15);};
  const query=normalize(term.replace(/[〒−–]/g,''));
  const results=open?items.map((row,i)=>({row,i})).filter(({row})=>!query||normalize(row.parts.map(p=>p[0]).join('')+row.entry.join(' ')).includes(query)):[];
  return <div className="atlas-pad">
    <div className="letter-title">
      <h2>{side?'画笺上的一句话':'收信地址'}</h2>
      <button onClick={()=>{flip(!side);view(true);search(false);}}>{side?<><ArrowLeft/>看正面</>:<>翻到背面<ArrowRight/></>}</button>
    </div>
    {opened&&<div className="letter-face" hidden={!side}><Back stamp={stamp}/></div>}
    <div className="letter-face" hidden={side}>
        <Address key={line.id} line={line} stamp={stamp}/>
        {items.length>1&&<div className="letter-switch">
          <button onClick={()=>select(index-1)} aria-label="上一个町域"><ChevronLeft/></button>
          <button aria-expanded={open} onClick={()=>search(!open)}><Search/>找町域 · {items.length} 条</button>
          <button onClick={()=>select(index+1)} aria-label="下一个町域"><ChevronRight/></button>
        </div>}
        {open&&<div className="area-index">
          <input type="search" autoFocus placeholder="输入地名、假名或邮编" aria-label="搜索这里的町域" value={term} onChange={e=>{type(e.target.value);extend(15);}}/>
          <div>
            {results.slice(0,limit).map(({row:{entry,parts,id},i})=>
              <button key={id} onClick={e=>{e.currentTarget.closest('.letter-face')?.scrollIntoView({block:'start'});select(i);}} aria-current={index===i?'true':undefined}>
                <span lang="ja"><small>{parts.at(-1)![0]} ・ {entry[2]}</small>{resultLabel(entry)}</span>
                <span>〒{entry[0].slice(0,3)}-{entry[0].slice(3)}</span>
              </button>)}
            {!results.length&&<p>本地没有这个町域。请试试另外的写法。</p>}
            {limit<results.length&&<button onClick={()=>extend(limit+25)}>再看一些 <ArrowRight/></button>}
          </div>
        </div>}
        <p className="atlas-prose">日本的地址通常从都道府县写起，逐级缩小到町域。寄信前问一句「ご住所は？」（ごじゅうしょは，地址是？）。如果没听清那七位数字，再问「郵便番号は？」（ゆうびんばんごうは）。</p>
        <p className="source-note"><Mail/> 据<a href="https://www.post.japanpost.jp/service/search/zipcode/download/utf-readme.html" rel="noreferrer" target="_blank">日本邮便</a>町域数据编排，保留适用范围，省略未列地区的兜底邮编。练习不含门牌、姓名，不能直接投递。</p>
    </div>
  </div>;
}

export function Postcard({city,wards,target}:{city:City;wards:string[];target?:string}) {
  const {data,failed,retry}=useData<Booklet>('postal/'+city.pref);
  const items=useMemo(()=>data?[city.id,...wards].flatMap(k=>data[k]?.records.map((entry,i)=>({id:k+'-'+i,parts:data[k].parts,entry}))||[]):[],[city,wards,data]);
  if(!items.length)return <div className="atlas-pad">{failed?<button onClick={retry}>重新载入邮编</button>:'正在查阅町域…'}</div>;
  return <LetterBook items={items} target={target}/>;
}
