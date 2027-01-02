import { useState, type ReactNode } from 'react';
import { ArrowDown, Check, ChevronDown, Headphones, PenLine, Square } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { shuffle } from '../lib/quiz';
import { Preview } from './Primers';
import { Listen, Ruby } from './common';
import type { Duet } from './duets';
import { groveRecording } from './speech';
import { plain } from './text';
import './duet.css';

function show(section:string,block:ScrollLogicalPosition='nearest'){
  requestAnimationFrame(()=>document.querySelector('.duet '+section)?.scrollIntoView({block}));
}

export default function Comparison({page,following}:{page:Duet;following:ReactNode}){
  const {profile,practice}=useStudy();
  const key='read-'+page.id;
  const trace=profile.traces[key];
  const draft=trace?.draft??'';
  const [terms,expand]=useState(!trace?.seen && !trace?.answer);
  const [mode,view]=useState(1);
  const [speed,pace]=useState(1);
  const [playing,play]=useState(-1);
  const [evidence,pin]=useState([-1,-1]);
  const [order]=useState(()=>shuffle(page.options.map((_,i)=>i)));
  const [picked,choose]=useState(-1);
  const [model,reveal]=useState(false);
  const resolved=page.sides.map((s,i)=>s.right===evidence[i]);
  const both=resolved.every(Boolean);
  const done=picked!==-1;

  function hear(part:number,i=0){
    stopJapaneseSpeech();
    const rows=page.sides[part].lines;
    const line=plain(rows[i][0]);
    const index=part*10+i;
    const reset=()=>play(-1);
    play(index);
    speakJapanese(line,{rate:speed,recording:groveRecording(line),
      onEnd:()=>{
        practice(key,{seen:1<<index});
        if(i+1<rows.length)hear(part,i+1);
        else reset();
      },onError:reset,onCancel:reset,
    });
  }

  function locate(part:number,i:number){
    stopJapaneseSpeech();
    pin(evidence.map((at,j)=>j===part?i:at));
    practice(key,{seen:1<<(part+20)});
    show('.leaf-'+part+' .duet-feedback');
  }

  function submit(i:number){
    stopJapaneseSpeech();
    choose(i);
    practice(key,{answer:i===0?1:-1});
    show('.duet-result','start');
  }

  return <article className="duet">
    <span className="trail-meta">双文对读　·　原创</span>
    <h1>{page.title}</h1>
    <p className="trail-lead">{page.lead}</p>
    <div className="duet-prep">
      <details open={terms} onToggle={event=>expand(event.currentTarget.open)}>
        <summary>先认词 · {page.words.length}<ChevronDown size={18}/></summary>
        <Preview words={page.words} id={page.id}/>
      </details>
      <button className="grove-link" onClick={()=>{stopJapaneseSpeech();show('.duet-toolbar','start');}}>读两篇原文<ArrowDown/></button>
    </div>
    <div className="duet-toolbar">
      <span>点句子作依据，每篇选一句</span>
      <button aria-label="切换连听语速" onClick={()=>{stopJapaneseSpeech();pace(speed===1?.75:1);}}>{speed}×</button>
      <div className="choices">{['只听','日文','对译'].map((name,i)=>
        <button key={name} aria-pressed={mode===i} onClick={()=>view(i)}>{name}</button>)}</div>
    </div>
    <div className="duet-spread">
      {page.sides.map(({by,prompt,lines},part)=>{
        const active=Math.floor(playing/10)===part;
        const label=part?'乙':'甲';
        const chosen=evidence[part];
        return <section key={by} className={'duet-leaf leaf-'+part}>
          <header>
            <h2>{by}</h2>
            <button className="grove-link" onClick={()=>active?stopJapaneseSpeech():hear(part)}>
              {active?<Square/>:<Headphones/>}{active?'停止':'连听'+label+'篇'}
            </button>
          </header>
          <p className="duet-task">{prompt}</p>
          <ol>{lines.map(([ja,zh],i)=>{
            const current=part*10+i===playing;
            const selected=chosen===i;
            return <li key={ja} className={current?'sounding':''}>
              <Listen compact line={ja} label={'听'+label+'篇第'+(i+1)+'句'} rate={speed}/>
              <button className="duet-pin" aria-pressed={selected} disabled={resolved[part]}
                onClick={()=>locate(part,i)}>
                {mode?<Ruby line={ja}/>:<span>第 {i+1} 句</span>}
                {mode===2 && <span className="duet-zh">{zh}</span>}
                {selected && resolved[part] && <Check size={17}/>}
              </button>
              {selected && !resolved[part] && <div role="status" className="duet-feedback">
                <b>再找一句。</b>{lines[i][2]}
              </div>}
            </li>;
          })}</ol>
          {resolved[part] && <div role="status" className="duet-feedback">
            <b>找到了。</b>{lines[chosen][2]}
            {!both && <button className="grove-link" onClick={()=>show('.leaf-'+(1-part),'start')}>
              接着读{part?'甲':'乙'}篇<ArrowDown/></button>}
          </div>}
        </section>;
      })}
    </div>
    {both && <section className="duet-join">
      <h2>{page.ask}</h2>
      <div className="duet-vote">{order.map((i,position)=>{
        const [ja,zh]=page.options[i];
        return <div key={i}>
          <Listen compact line={ja} label={'听判断'+(position+1)} rate={speed}/>
          <button disabled={done} aria-pressed={picked===i} onClick={()=>submit(i)}
            className={'duet-pin'+(done&&i===0?' supported':'')}>
            <Ruby line={ja}/>
            {(done||mode===2) && <span className="duet-zh">{zh}</span>}
            {done&&i===0&&<Check size={18}/>}
          </button>
        </div>;
      })}</div>
      {done && <div className="duet-result" role="status">
        <h3>{picked===0?'两篇都能支持这句话。':'你的判断多走了一步。'}</h3>
        {picked!==0 && <p>{page.options[picked][2]}</p>}
        <p>{page.options[0][2]}</p>
        <details>
          <summary>其他说法差在哪儿？<ChevronDown size={17}/></summary>
          {page.options.map(([ja,,why],i)=>i!==0&&picked!==i&&<div key={ja}>
            <Ruby line={ja}/><p>{why}</p>
          </div>)}
        </details>
      </div>}
    </section>}
    {(done||draft) && <section className="duet-pen">
      <div>
        <h2><PenLine size={19}/>换你落笔</h2>
        <label htmlFor="duet-draft">{page.pen}</label>
        <small>{draft.trim()?<a className="grove-link" href="#scene/notes">回看我的手记</a>:'手记保存在本机'}</small>
      </div>
      <div>
        <textarea id="duet-draft" value={draft} onChange={event=>practice(key,{draft:event.target.value})}
          maxLength={900} rows={3} spellCheck={false} placeholder="我会这样写……"/>
        {done && (model?<div className="duet-model">
          <Ruby line={page.model[0]}/><p>{page.model[1]}</p>
          <Listen line={page.model[0]} label="听参考写法"/>
          <Listen line={page.model[0]} label="慢听参考写法" rate={.75}/>
        </div>:<button className="grove-link" onClick={()=>{reveal(true);show('.duet-model');}}>
          看一种写法<ChevronDown/>
        </button>)}
      </div>
    </section>}
    {done && following}
  </article>;
}
