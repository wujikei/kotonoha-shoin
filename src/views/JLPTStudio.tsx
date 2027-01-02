import { lazy, Suspense, useState } from 'react';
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

function Question({ item, finish, next, retry, review }: {
  item: JLPTQuestion; finish: (ok:boolean)=>void; next:()=>void; retry:()=>void; review:boolean;
}) {
  const { profile,recordQuestionResult,enqueueCardToFSRS,knownBases } = useStudy();
  const [outcome,mark] = useState<boolean>();
  const [picked,pick] = useState(-1);
  const [token,inspect] = useState<MorphemeToken>();
  const [help,assist] = useState(false);
  const answered = outcome !== undefined;
  const card = VOCAB_DECK.find(v=>v.id===item.relatedVocabId);
  const text = item.prompt.includes('：「') ? item.prompt.split('：「').at(-1)!.replace(/」$/,'') : item.prompt;
  const source = item.id.startsWith('q-lit-') ? item.id.slice(6) : '';
  function submit(ok: boolean) {
    if (answered) return;
    mark(ok);
    playTactileSound(ok?'correct':'soft-error',profile.soundEnabled);
    recordQuestionResult(item.id,ok);
    finish(ok);
    requestAnimationFrame(() => {
      const element=document.querySelector('.exam-result');
      if (element && element.getBoundingClientRect().bottom > innerHeight-84) element.scrollIntoView({block:'center'});
    });
  }
  return <div className="study-sheet exam-question">
    <div className="shot-label">
      <span>{item.level}　{names[item.section]}</span>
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
      <p>{item.explanationZh}</p>
      <p>{item.distractorNotes}</p>
      {card && <button className="text-link" onClick={()=>enqueueCardToFSRS(card.id)} disabled={!!profile.fsrsCards[card.id]}>
        {profile.fsrsCards[card.id]?<Check/>:<Plus/>}「{card.word}」{profile.fsrsCards[card.id]?'已加入复习':'加入复习'}
      </button>}
      {source && <a href={'#reading/book/'+source} className="text-link">回原著阅读<ArrowRight/></a>}
      <div className="button-row">
        <button className="text-link" onClick={retry}><RotateCcw/>再做一遍</button>
        <button className="primary-action" onClick={next}>{review?'回错题本':'下一题'}<ArrowRight/></button>
      </div>
    </div>}
  </div>;
}

export function JLPTStudio() {
  const { profile } = useStudy();
  const requested = getRoute().rest[0];
  const direct = questions.find(q=>q.id===requested);
  const [tab,setTab] = useState<Tab>(requested==='mistakes'?'mistakes':'practice');
  const [level,setLevel] = useState<Level>(direct?.level ?? levels.find(l=>l===requested) ?? 'N5');
  const [kind,filter] = useState<Kind|'all'>('all');
  const [index,select] = useState(direct ? questions.filter(q=>q.level===direct.level).indexOf(direct) : 0);
  const [review,reviewItem] = useState<JLPTQuestion>();
  const [history,update] = useState<Record<string,boolean>>({});
  const [attempt,restart] = useState(0);
  const filtered = questions.filter(q=>(level==='all'||q.level===level) && (kind==='all'||q.section===kind));
  const active = review ?? filtered[index];
  const right = filtered.filter(q=>history[q.id]).length;
  const attempted = filtered.filter(q=>q.id in history).length;
  function jump(i: number) {
    stopJapaneseSpeech();
    select(i); restart(attempt+1);
    document.querySelector('.exam-work')?.scrollIntoView({block:'start'});
  }
  return <>
    <StudioHeading title="考级练习" ja="日本語能力試験" tabs={tabs} current={tab} choose={t=>{
      stopJapaneseSpeech();setTab(t);reviewItem(undefined);
    }}/>
    <a className="text-link" href={'#path/'+(level==='all'?'':level)}>先学句型对照与整篇听读 <ArrowRight/></a>
    {tab === 'compare' ? <GrammarPairs/> : tab === 'mistakes' && !review ?
      <Mistakes start={id=>{reviewItem(questions.find(q=>q.id===id));window.scrollTo(0,0);}}/> : <>
        {!review ? <div className="study-filters">
          <div className="choices">{[...levels,'all' as const].map(l=>
            <button key={l} aria-pressed={l===level} onClick={()=>{setLevel(l); select(0);stopJapaneseSpeech();}}>{l==='all'?'全级别':l}</button>)}
          </div>
          <select aria-label="选择题型" value={kind} onChange={e=>{filter(e.target.value as typeof kind); select(0);stopJapaneseSpeech();}}>
            <option value="all">全部题型</option>
            {Object.entries(names).map(([key,name])=><option key={key} value={key}>{name}</option>)}
          </select>
          <span className="text-caption">{index+1} / {filtered.length}　·　模拟题</span>
        </div> : <button className="text-link mb-5" onClick={()=>reviewItem(undefined)}>← 回错题本</button>}
        <div className="workbench exam-work">
          <Question key={active.id + ':' + attempt} item={active} review={!!review}
            finish={ok=>update({...history,[active.id]:ok})} retry={()=>jump(index)}
            next={()=>{ if (review) {reviewItem(undefined);window.scrollTo(0,0);} else jump((index+1)%filtered.length); }}/>
          <aside className="studio-aside">
            {review ? <>
              <h2>订正记录</h2><p>答错 {profile.mistakes[review.id]?.wrongCount ?? 0} 次　连续答对 {profile.mistakes[review.id]?.rightStreak ?? 0} 次</p>
              <p>{profile.mistakes[review.id]?.mastered ? '已放入“已掌握”。' : '连续答对两次，自动移入“已掌握”。'}</p>
            </> : <>
              <h2>本组进度</h2>
              <p>已做 {attempted} / {filtered.length}　答对 {right}</p>
              <div className="question-map">{filtered.map((q,i)=><button aria-label={'第'+(i+1)+'题，'+names[q.section]+
                (q.id in history?history[q.id]?'，正确':'，答错':'')} className={q.id in history?history[q.id]?'ok':'miss':''}
                aria-current={i===index?'step':undefined} key={q.id} onClick={()=>jump(i)}>{i+1}</button>)}</div>
              <p className="text-caption">按本次练习最后一次作答统计。朱色标出错题，离开后仍可回错题本订正。</p>
              <button className="text-link" onClick={()=>{setTab('mistakes');window.scrollTo(0,0);}}>查看错题本<ArrowRight/></button>
            </>}
          </aside>
        </div>
      </>}
  </>;
}
