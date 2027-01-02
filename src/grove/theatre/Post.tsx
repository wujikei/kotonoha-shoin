import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookMarked, Check, ChevronRight, Eye, EyeOff, Headphones, Mail, MailOpen, Mic, PenLine, Sprout, Square } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { Rehearsal } from '../../components/japanese/Rehearsal';
import { speakJapanese, stopJapaneseSpeech } from '../../lib/audio';
import waveforms from '../../data/postWaves.json';
import { Listen, Ruby } from '../common';
import { groveRecording } from '../speech';
import { phonetics, plain } from '../text';
import { episodes } from './episodes';
import { letters, letterKey, letterURL, type Letter } from './letters';
import { Still } from './Still';
import './post.css';

const waves:Record<string,number[]>=waveforms;
const themes=[...new Set(letters.map(l=>l.theme))];

function Box(){
  const {profile:{traces}}=useStudy();
  const [topic,pick]=useState('');
  const [mostRecent]=letters.map(l=>({l,at:Math.max(traces[letterKey(l)]?.at??0,traces[letterKey(l)+'-revision']?.at??0)}))
    .filter(row=>row.at).sort((a,b)=>b.at-a.at);
  const list=topic?letters.filter(l=>l.theme===topic):letters;
  return <section className="post-index">
    <header className="post-cover">
      <Still name="maple" priority/>
      <div>
        <h1>回信室</h1>
        <p>先听今天的难题，写下你的第一反应。<br/>再拆开作家、诗人与亲历者的回答。</p>
        <a href={letterURL(mostRecent?.l??letters[0])}>
          {mostRecent?'接着读 · '+mostRecent.l.title:'拆第一封信'}<ArrowRight size={18}/>
        </a>
      </div>
    </header>
    <div className="post-sorting">
      <nav aria-label="来信主题">{['',...themes].map(t=><button key={t} aria-pressed={topic===t} onClick={()=>pick(t)}>{t||'全部'}</button>)}</nav>
      <ol>
        {list.map(l=>{
          const key=letterKey(l),read=!!((traces[key]?.seen??0)&1);
          const written=!!(traces[key]?.draft?.trim()||traces[key+'-revision']?.draft?.trim());
          const Icon=written?PenLine:read?MailOpen:Mail;
          return <li key={l.id}>
            <a href={letterURL(l)}>
              <span aria-label={written?'已动笔':read?'已拆信':'未拆信'}><Icon size={18}/></span>
              <div><b>{l.title}</b><small>{l.author}　·　{l.theme}</small></div><ChevronRight size={17}/>
            </a>
          </li>;
        })}
      </ol>
    </div>
  </section>;
}

function Draft({letter:l,revision=false}:{letter:Letter;revision?:boolean}){
  const {profile:{traces},practice}=useStudy();
  const key=letterKey(l)+(revision?'-revision':'');
  const draft=traces[key]?.draft??'';
  return <div className="post-draft">
    <h3><PenLine size={17}/>{revision?'回看之后':'我的第一句话'}</h3>
    <label htmlFor={key}>{revision?l.rewrite:l.prompt}</label>
    <textarea id={key} value={draft} onChange={e=>practice(key,{draft:e.target.value})}
      rows={3} maxLength={900} spellCheck={false} placeholder={revision?'写下第二稿。第一稿会保留。':'可以先用中文，也可以直接写日语。'}/>
    <span>{draft.trim()?'已存入本机手记':'仅保存在本机'}</span>
  </div>;
}

function Exchange({letter:l}:{letter:Letter}){
  const {profile,practice}=useStudy();
  const progress=profile.traces[letterKey(l)]?.seen??0;
  const [which,choose]=useState(progress&4 && !(progress&2)?1:0);
  const [,line,echo,why]=l.replies[which];
  const [voice,setVoice]=useState<number>();
  const [failed,fail]=useState(false);
  const [record,open]=useState(false);
  useEffect(()=>stopJapaneseSpeech,[]);
  const lines=[l.incoming,line,echo];
  function reply(i:number){
    stopJapaneseSpeech();
    fail(false);
    choose(i);
  }
  function hear(){
    if(voice!==undefined){stopJapaneseSpeech();return;}
    fail(false);
    function next(i:number){
      const text=plain(lines[i][0]);
      setVoice(i);
      speakJapanese(text,{
        recording:groveRecording(text),onCancel:()=>setVoice(undefined),
        onError:()=>{fail(true);setVoice(undefined);},
        onEnd:()=>{
          if(i+1<lines.length)next(i+1);
          else {
            setVoice(undefined);
            practice(letterKey(l),{seen:2<<which});
          }
        },
      });
    }
    next(0);
  }
  return <section className="post-replies">
    <div className="post-subtitle"><h2>换到今天，怎么回？</h2><span>原创对话 · 非人物原话</span></div>
    <div className="post-choices" role="group" aria-label="对照两种回法">
      {l.replies.map(([style],i)=><button key={style} onClick={()=>reply(i)} aria-pressed={i===which}>
        {!!(progress&(2<<i))&&<Check aria-label="听过" size={15}/>}{style}
      </button>)}
    </div>
    <div className="post-dialogue" key={which} aria-live="polite">
      {lines.map(([jp,zh],i)=><div key={i} data-active={voice===i}>
        <small>{i===1?'你':'对方'}</small>
        <div><Ruby line={jp}/><p>{zh}</p></div>
        <Listen line={jp} compact label={['听开场','听这句回答','听对方接话'][i]}/>
      </div>)}
    </div>
    <div className="post-play">
      <button className="primary-action" onClick={hear}>
        {voice===undefined?<><Headphones/>听完整来回</>:<><Square/>停止连听</>}
      </button>
      <button className="grove-link" onClick={()=>{stopJapaneseSpeech();open(true);}}><Mic/>换我说中间这句</button>
    </div>
    {failed&&<p role="status">这句录音没有载入，请重试。</p>}
    <p className="post-reason">{why}</p>
    {record&&<Rehearsal prompt={plain(l.incoming[0])} answer={plain(echo[0])} wave={waves[plain(line[0])]}
      line={[plain(line[0]),phonetics(line[0]),line[1]]} close={()=>open(false)}/>}
  </section>;
}

function Passage({letter:l}:{letter:Letter}){
  const [page,select]=useState(0);
  const sequence=l.exchange?[l.exchange[0],l,l.exchange[1]]:[l];
  const quote=sequence[page];
  const parts=quote.excerpt.split('　');
  const labels=['来信 · 衣袖','回歌 · 疾风','又答 · 树下'];
  return <>
    {l.exchange&&<div className="post-turns" role="group" aria-label="三首往复歌">
      {labels.map((label,i)=><button key={label} aria-pressed={page===i} onClick={()=>select(i)}>{label}</button>)}
    </div>}
    <div className="post-original" aria-live="polite" key={page}>
      <blockquote lang="ja">{parts.map(s=><span key={s}>{s}</span>)}</blockquote>
      <div className="post-voice">
        {groveRecording(plain(quote.now))&&<Listen line={quote.now} label={parts.length===5?'听全诗':'听摘句'}/>}
        <small>今音示读 · 哈基米合成</small>
      </div>
      <p lang="ja">{phonetics(quote.now)}</p>
      <p>{quote.gloss}</p>
    </div>
    {page<sequence.length-1?<button className="grove-link post-follow" onClick={()=>select(page+1)}>
      读下一首 · {labels[page+1].slice(0,2)}<ArrowRight/>
    </button>:<p className="post-margin">{l.reading}</p>}
  </>;
}

function Reading({letter:l}:{letter:Letter}){
  const {profile:{traces},practice}=useStudy();
  const key=letterKey(l);
  const draft=traces[key]?.draft?.trim();
  const [opened,unfold]=useState(!!((traces[key]?.seen??0)&1));
  const [caption,show]=useState(opened||!!draft);
  const page=useRef<HTMLElement>(null);
  const scene=episodes.find(e=>e.id===l.scene)!;
  const next=letters[letters.indexOf(l)+1];
  function open(){
    stopJapaneseSpeech();
    show(true);
    unfold(true);
    practice(key,{seen:1});
    requestAnimationFrame(()=>{
      const node=page.current;
      if(!node)return;
      node.focus({preventScroll:true});
      if(node.getBoundingClientRect().top>innerHeight*.44)node.scrollIntoView({block:'start'});
    });
  }
  return <article className="post-reading">
    <header>
      <a href="#scene/letters" className="grove-link"><ArrowLeft/>回信室</a>
      <h1>{l.title}</h1>
      <a href="#scene/notes" className="grove-link"><BookMarked/>我的手记</a>
    </header>
    <div className="post-spread">
      <div className="post-first">
        <div className="post-picture"><Still name={scene.image} priority/></div>
        <p>{l.place}</p>
        <div className="post-play">
          <Listen line={l.incoming[0]} label="听来信"/>
          <Listen line={l.incoming[0]} label="慢听" rate={.72}/>
          <button className="grove-link" aria-expanded={caption} onClick={()=>show(!caption)}>
            {caption?<><EyeOff/>收起原句</>:<><Eye/>原句与提示</>}
          </button>
        </div>
        {caption&&<div className="post-cue">
          <Ruby line={l.incoming[0]}/><p>{l.incoming[1]}</p>
          <p>{l.hint}</p>
        </div>}
        <Draft letter={l}/>
      </div>
      {!opened?<button className="post-fold" onClick={open}>
        <Still name="maple" priority/>
        <span>{l.author}<small>{l.archive}</small></span>
        <b><MailOpen size={19}/>拆开回信</b>
      </button>:<section className="post-leaf" tabIndex={-1} ref={page} aria-label="原典与解读">
        <small>{l.archive}</small>
        <h2>{l.author}</h2>
        <p>{l.account}</p>
        <Passage letter={l}/>
        <nav aria-label="核对出处" className="source-rail">{l.sources.map(([title,url])=>
          <a key={url} href={url} target="_blank" rel="noreferrer">{title}<ArrowUpRight size={14}/></a>)}</nav>
        <button className="grove-link" onClick={()=>{unfold(false);stopJapaneseSpeech();}}>暂时合上</button>
      </section>}
    </div>
    {opened&&<>
      <div className="post-spread post-after">
        <Exchange letter={l}/>
        <div className="post-edit">
          {draft&&<div><small>第一稿</small><p>{draft}</p></div>}
          <Draft letter={l} revision/>
          <a className="grove-link" href="#scene/notes"><BookMarked/>在手记里对照两稿</a>
        </div>
      </div>
      <footer className="footlights">
        <div>
          <a href={'#tree/'+encodeURIComponent('w:'+l.seed)}><Sprout size={18}/>展开「{l.seed}」</a>
          <a href={'#scene/'+scene.id}>情境听说 · {scene.title}<ArrowRight size={17}/></a>
        </div>
        <a className="primary-action" href={next?letterURL(next):'#scene/letters'}>
          {next?'下一封 · '+next.title:'回到回信室'}<ArrowRight/>
        </a>
      </footer>
    </>}
  </article>;
}

export default function Post({id}:{id?:string}){
  const letter=letters.find(l=>l.id===id);
  return letter?<Reading key={letter.id} letter={letter}/>:<Box/>;
}
