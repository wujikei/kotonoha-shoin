import { lazy, Suspense, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronRight, Plus, RotateCcw, Volume2 } from 'lucide-react';
import { JLPT_QUESTIONS as questions, CONFUSABLE_GRAMMAR_MATRICES as groups } from '../data/jlptData';
import { VOCAB_DECK } from '../data/vocabData';
import { getRoute } from '../data/navigation';
import { spokenToken, textOf } from '../data/lines';
import { useStudy } from '../context/StudyContext';
import { InteractiveText } from '../components/japanese/InteractiveText';
import { StudioHeading } from '../components/ui/StudyTools';
import { playTactileSound, speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { levels, type JLPTLevel, type JLPTQuestion, type MorphemeToken } from '../types';
import { exhibition, plateURL } from '../data/gallery';
import { Still } from '../grove/theatre/Still';
import { studyLinks } from '../grove/studyLinks';
import { examLessons } from '../grove/examLessons';
import { Preview } from '../grove/Primers';
import { Listen, Ruby } from '../grove/common';
import '../styles/exam.css';

const StarOrder = lazy(()=>import('../components/japanese/StarOrder'));
const tabs = { practice:'分级练习', mistakes:'错题本', compare:'近义语法' };
const names = { vocab:'词汇', grammar:'语法', 'star-order':'语序', reading:'阅读' };
type Kind = keyof typeof names;
type Tab = keyof typeof tabs;
type Level = JLPTLevel | 'all';

function GrammarPairs() {
  const { profile,knownBases } = useStudy();
  const [group,select] = useState(0);
  const g = groups[group];
  return <div className="pairs">
    <div className="choices">{groups.map((v,i)=>
      <button key={v.id} aria-pressed={i===group} onClick={()=>select(i)}>{['わけ','随着变化','不得不'][i]}</button>)}</div>
    <h2>{g.title}</h2>
    <p>{g.coreThemeZh}</p>
    <div className="pair-grid" key={g.id}>{g.items.map(o => <section key={o.pattern}>
      <div className="shot-label"><span>{g.jlpt}</span><span>{o.register}</span></div>
      <h3 lang="ja">{o.pattern}</h3>
      <p>{o.coreNuanceZh}</p>
      <p><b>接续　</b>{o.connection}</p>
      <div>
        <button className="icon-button" aria-label={'朗读' + o.pattern + '例句'} onClick={()=>speakJapanese(textOf(o.exampleTokens))}><Volume2/></button>
        <InteractiveText tokens={o.exampleTokens} furiganaMode={profile.furiganaMode} knownBases={knownBases} size="lg"/>
        <p>{o.translationZh}</p>
      </div>
      <p className="text-caption">{o.trapWarning}</p>
    </section>)}</div>
  </div>;
}

function Mistakes({ start }: { start: (id: string) => void }) {
  const { profile } = useStudy();
  const [archive,toggle] = useState(false);
  const wrong = questions.filter(q => {
    const entry=profile.mistakes[q.id];
    return entry && !!entry.mastered===archive;
  }).sort((a,b) => profile.mistakes[b.id].lastMissedAt-profile.mistakes[a.id].lastMissedAt);
  return <>
    <div className="choices">
      <button aria-pressed={!archive} onClick={()=>toggle(false)}>待订正</button>
      <button aria-pressed={archive} onClick={()=>toggle(true)}>已掌握</button>
    </div>
    <p className="text-caption my-5">同一道错题连续答对两次，就移到已掌握。再次答错会自动放回。</p>
    <div className="mistake-list">
      {!wrong.length && <p>{archive?'还没有连续答对两次的错题。':'没有待订正的题。'}</p>}
      {wrong.map(q=>{
        const item = profile.mistakes[q.id];
        return <button key={q.id} onClick={()=>start(q.id)}>
          <span>{q.level}　{names[q.section]}</span>
          <p lang="ja">{q.starBefore ? q.starBefore+' ＿ ＿ ★ ＿ '+q.starAfter:q.prompt.split('：「').at(-1)?.replace(/」$/,'')}</p>
          <small>错 {item.wrongCount} 次 · 连对 {item.rightStreak} 次</small><ChevronRight/>
        </button>;
      })}
    </div>
  </>;
}

function Notice({ data }: { data: NonNullable<JLPTQuestion['notice']> }) {
  return <div className="exam-notice" lang="ja">
    <div className="print-window"><img src={'/prints/'+data.print+'.jpg'} alt="" /></div>
    <div>
      <h3>{data.title}</h3>
      {data.lines.map(([l,r])=><p key={l}><span>{l}</span><b>{r}</b></p>)}
      <small>{data.foot}</small>
    </div>
  </div>;
}

function Question({ item, next, retry, review }: {
  item: JLPTQuestion; next:()=>void; retry:()=>void; review:boolean;
}) {
  const { profile,practice,recordQuestionResult,enqueueCardToFSRS,knownBases } = useStudy();
  const lesson=examLessons[item.id];
  const trace='exam-'+item.id;
  const familiar=!!profile.traces[trace]?.seen || review;
  const [studying,study]=useState(!familiar);
  const sheet=useRef<HTMLDivElement>(null);
  function changePage(showLesson:boolean) {
    stopJapaneseSpeech();
    if(!showLesson&&!familiar)practice(trace,{seen:1});
    study(showLesson);
    sheet.current?.focus({preventScroll:true});
    sheet.current?.scrollIntoView({block:'start'});
  }
  const [outcome,mark] = useState<boolean>();
  const [picked,pick] = useState(-1);
  const [token,inspect] = useState<MorphemeToken>();
  const [help,assist] = useState(false);
  const answered = outcome !== undefined;
  const card = VOCAB_DECK.find(v=>v.id===item.relatedVocabId);
  const text = item.prompt.includes('：「') ? item.prompt.split('：「').at(-1)!.replace(/」$/,'') : item.prompt;
  function submit(ok: boolean) {
    if (answered) return;
    mark(ok);
    playTactileSound(ok?'correct':'soft-error',profile.soundEnabled);
    recordQuestionResult(item.id,ok);
    stopJapaneseSpeech();
    requestAnimationFrame(() => {
      const element=document.querySelector('.exam-result');
      if (element && element.getBoundingClientRect().bottom > innerHeight-84) element.scrollIntoView({block:'center'});
    });
  }
  return <div className="study-sheet exam-question" ref={sheet} tabIndex={-1}>
    {studying&&<div className="exam-lesson">
      <div className="shot-label">
        <span>{item.level}　{names[item.section]}</span>
        <button className="text-link" onClick={()=>changePage(false)}>{answered?'回到解析':familiar?'回到题目':'直接作答'} <ArrowRight/></button>
      </div>
      <h2>{lesson.title}</h2>
      <div className="exam-model">
        <Ruby line={lesson.sample}/>
        <p>{lesson.zh}</p>
        <div>
          <Listen line={lesson.sample} label="听例句"/>
          <Listen line={lesson.sample} label="慢听例句" rate={.75}/>
        </div>
      </div>
      <p className="exam-hint">{lesson.tip}</p>
      <Preview words={lesson.words} id={item.id}/>
      <button className="primary-action" onClick={()=>changePage(false)}>
        {answered?'回到解析':familiar?'继续作答':'合上例句，开始作答'}<ArrowRight/>
      </button>
    </div>}
    {familiar&&<div hidden={studying}>
    <div className="shot-label">
      <span>{item.level}　{names[item.section]}</span>
      <button className="text-link" onClick={()=>changePage(true)}>回看例句和词语</button>
      <span>{item.section === 'vocab' ? text.includes('【')?'选择正确读音':'选择最合适的词' :
        item.section === 'grammar'?'选择填空项':item.section==='reading'?'阅读材料后作答':'排出完整的句子'}</span>
    </div>
    {item.notice && <Notice data={item.notice}/>}
    {item.passage && <div className="exam-reading">
      <InteractiveText tokens={item.passage} furiganaMode={answered ? profile.furiganaMode : help?'all':'none'} knownBases={knownBases}
        size="lg" selectedIndex={token ? item.passage.indexOf(token) : null}
        onSelectToken={help || answered ? t=>{inspect(t);speakJapanese(spokenToken(t));} : undefined}/>
      {token && (help || answered) && <p>{token.reading} · {token.meaning}</p>}
      <div className="button-row">
        {!answered && <button className="text-link" onClick={()=>assist(!help)}>{help?'收起注音':'注音与查词'}</button>}
        {(answered || help) && <button className="text-link" onClick={()=>speakJapanese(textOf(item.passage!))}><Volume2/>读短文</button>}
      </div>
    </div>}
    {item.section === 'star-order' ?
      <Suspense fallback={<p className="mt-6" role="status">正在准备语序练习…</p>}>
        <StarOrder item={item} locked={answered} submit={submit}/>
      </Suspense> : <>
        <h2 className="exam-prompt" lang="ja">{text.split(/(【[^】]+】)/).map((v,i)=>v.startsWith('【')?<u key={i}>{v.slice(1,-1)}</u>:v)}</h2>
        <div className={'exam-options ' + (item.options!.some(o=>o.length>12)?'long':'')}>{item.options!.map((v,i)=>
          <button lang="ja" key={v} disabled={answered} className={!answered?'':i===item.correctIndex?'correct':picked===i?'wrong':''}
            onClick={()=>{pick(i);submit(i===item.correctIndex);}}><small>{i+1}</small>{v}
          </button>)}</div>
      </>}
    {answered && <div role="status" className="exam-result explanation">
      <h3>{outcome ? '答对了' : item.section==='star-order'?'对照上面的正确语序':'答案是「'+item.options![item.correctIndex!]+'」'}</h3>
      {lesson.solution&&<div className="exam-solution">
        <Ruby line={lesson.solution}/>
        <div>
          <Listen line={lesson.solution} label="听完整句"/>
          <Listen line={lesson.solution} label="慢听完整句" rate={.75}/>
        </div>
      </div>}
      <p>{item.explanationZh}</p>
      <p>{item.distractorNotes}</p>
      {card && <button className="text-link" onClick={()=>enqueueCardToFSRS(card.id)} disabled={!!profile.fsrsCards[card.id]}>
        {profile.fsrsCards[card.id]?<Check/>:<Plus/>}「{card.word}」{profile.fsrsCards[card.id]?'已加入复习':'加入复习'}
      </button>}
      {item.id.startsWith('q-lit-') && <a href={'#reading/book/'+item.id.slice(6)} className="text-link">回原著阅读<ArrowRight/></a>}
      <div className="button-row">
        <button className="text-link" onClick={retry}><RotateCcw/>再做一遍</button>
        <button className="primary-action" onClick={next}>{review?'回错题本':'下一题'}<ArrowRight/></button>
      </div>
    </div>}
    </div>}
  </div>;
}

function Companion({item}:{item:JLPTQuestion}){
  const {profile}=useStudy();
  const [to,label,still]=studyLinks[item.id];
  const art=exhibition(profile.theme)[levels.indexOf(item.level)];
  const type=still?'情境听说':to.startsWith('reading/')?'回到书中':to.includes('/words/')?'六词小景':'进阶研习';
  return <a href={'#'+to} className="exam-companion">
    <span>{still?<Still name={still}/>:<img src={plateURL(art)} loading="lazy" alt=""/>}</span>
    <small>{type}</small>
    <b>{label}<ArrowRight size={17}/></b>
  </a>;
}

function examples(level:Level,kind:Kind|'all') {
  return questions.filter(q=>(level==='all'||q.level===level) && (kind==='all'||q.section===kind));
}

export function JLPTStudio() {
  const { profile } = useStudy();
  const [requested,scope,section] = getRoute().rest;
  const direct = questions.find(q=>q.id===requested);
  const [tab,setTab] = useState<Tab>(requested==='mistakes'||requested==='compare'?requested:'practice');
  const [level,setLevel] = useState<Level>(direct&&scope==='all'?'all':direct?.level ?? levels.find(l=>l===requested) ?? 'N5');
  const [kind,filter] = useState<Kind|'all'>(direct&&section===direct.section?section:'all');
  const score=(q:JLPTQuestion)=>profile.traces['exam-'+q.id]?.answer;
  function resume(items:JLPTQuestion[]) {
    const next=items.find(q=>!score(q))??items.find(q=>score(q)===-1);
    return next?items.indexOf(next):0;
  }
  const filtered = examples(level,kind);
  const [index,select] = useState(()=>direct?filtered.indexOf(direct):resume(filtered));
  const [review,reviewItem] = useState<JLPTQuestion>();
  const [attempt,restart] = useState(0);
  const active = review ?? filtered[index];
  const right = filtered.filter(q=>score(q)===1).length;
  const attempted = filtered.filter(score).length;
  function locationFor(item:JLPTQuestion,grade:Level=level,mode:Kind|'all'=kind) {
    const suffix=grade==='all'||mode!=='all'?'/'+grade+'/'+mode:'';
    history.replaceState(history.state,'','#jlpt/'+item.id+suffix);
  }
  function choose(grade:Level,mode:Kind|'all') {
    const group=examples(grade,mode);
    const i=resume(group);
    stopJapaneseSpeech();
    setLevel(grade);filter(mode);select(i);
    locationFor(group[i],grade,mode);
  }
  function switchTab(t:Tab) {
    stopJapaneseSpeech();setTab(t);reviewItem(undefined);
    if(t==='practice')locationFor(filtered[index]);
    else history.replaceState(history.state,'','#jlpt/'+t);
  }
  function jump(i: number) {
    stopJapaneseSpeech();
    if (!review)locationFor(filtered[i]);
    select(i); restart(attempt+1);
    document.querySelector('.exam-work')?.scrollIntoView({block:'start'});
  }
  return <>
    <StudioHeading title="考级练习" ja="日本語能力試験" tabs={tabs} current={tab} choose={switchTab}/>
    <a className="text-link" href={'#path/'+(level==='all'?'':level)}>先学句型对照与整篇听读 <ArrowRight/></a>
    {tab === 'compare' ? <GrammarPairs/> : tab === 'mistakes' && !review ?
      <Mistakes start={id=>{reviewItem(questions.find(q=>q.id===id));window.scrollTo(0,0);}}/> : <>
        {!review ? <div className="study-filters">
          <div className="choices">{[...levels,'all' as const].map(l=>
            <button key={l} aria-pressed={l===level} onClick={()=>choose(l,kind)}>{l==='all'?'全级别':l}</button>)}
          </div>
          <select aria-label="选择题型" value={kind} onChange={e=>choose(level,e.target.value as typeof kind)}>
            <option value="all">全部题型</option>
            {Object.entries(names).map(([key,name])=><option key={key} value={key}>{name}</option>)}
          </select>
          <span className="text-caption">{index+1} / {filtered.length}　·　模拟题</span>
        </div> : <button className="text-link mb-5" onClick={()=>{stopJapaneseSpeech();reviewItem(undefined);}}>← 回错题本</button>}
        <div className="workbench exam-work">
          <Question key={active.id + ':' + attempt} item={active} review={!!review}
            retry={()=>jump(index)}
            next={()=>{ if (review) {stopJapaneseSpeech();reviewItem(undefined);window.scrollTo(0,0);} else jump((index+1)%filtered.length); }}/>
          <aside className="studio-aside">
            {review ? <>
              <h2>订正记录</h2><p>答错 {profile.mistakes[review.id]?.wrongCount ?? 0} 次　连续答对 {profile.mistakes[review.id]?.rightStreak ?? 0} 次</p>
              <p>{profile.mistakes[review.id]?.mastered ? '已放入“已掌握”。' : '连续答对两次，自动移入“已掌握”。'}</p>
            </> : <>
              <h2>本组进度</h2>
              <p>已做 {attempted} / {filtered.length}　答对 {right}</p>
              <div className="question-map">{filtered.map((q,i)=><button aria-label={'第'+(i+1)+'题，'+names[q.section]+
                (score(q)?score(q)===1?'，正确':'，答错':'')} className={score(q)?score(q)===1?'ok':'miss':''}
                aria-current={i===index?'step':undefined} key={q.id} onClick={()=>jump(i)}>{i+1}</button>)}</div>
              <p className="text-caption">保留每题最近的作答。下次进入本组，从未做过的题继续。</p>
              <button className="text-link" onClick={()=>{switchTab('mistakes');window.scrollTo(0,0);}}>查看错题本<ArrowRight/></button>
            </>}
            <Companion item={active}/>
          </aside>
        </div>
      </>}
  </>;
}
