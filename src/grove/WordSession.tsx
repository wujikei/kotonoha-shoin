import { useRef, useState } from 'react';
import { ArrowRight, Check, ChevronRight, Eye, Headphones, Plus, RotateCcw, Sprout, Square, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { playTactileSound, speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { Listen, Ruby } from './common';
import { passages } from './passages';
import { groveRecording } from './speech';
import { plain } from './text';
import { listenRound, progress, readWord, result, wordKey, type LessonWord, type WordLesson } from './wordCourse';

function Tools({word:w}:{word:LessonWord}){
  const {profile,enqueueCardToFSRS}=useStudy();
  const id='dict-'+w.id;
  const saved=!!(profile.fsrsCards[id]||profile.fsrsCards['tree:d:'+w.id+':'+w.reading]);
  return <div className="word-tools">
    <button disabled={saved} className="grove-link" onClick={()=>enqueueCardToFSRS(id,{
      word:w.word,level:w.level,meaning:w.meaning,reading:w.reading,
      example:w.line?plain(w.line[2]):'',translation:w.line?.[3]??'',
    })}>{saved?<><Check/>已加入复习</>:<><Plus/>加入复习</>}</button>
    <a className="grove-link" href={'#tree/'+encodeURIComponent(w.word)+'/'+w.id}><Sprout/>在词树里展开</a>
  </div>;
}

function Definition({item}:{item:LessonWord}){
  const {word,reading,meaning,line}=item;
  return <div className="word-definition">
    <div className="word-title" lang="ja"><b>{word}</b>{word!==reading&&<span>{reading}</span>}</div>
    <p>{meaning}</p>
    <div className="word-sound">
      <Listen line={reading} label="听读音"/>
      <Listen line={reading} label="慢放读音" rate={.74}/>
    </div>
    {line&&<div className="word-example">
      <Ruby line={line[2]} highlight={line[4]??word}/>
      <p>{line[3]}</p>
      <div className="word-sound">
        <Listen line={line[2]} label="听例句"/>
        <Listen line={line[2]} label="慢放例句" rate={.74}/>
      </div>
    </div>}
    <Tools word={item}/>
  </div>;
}

function Story({lesson}:{lesson:WordLesson}){
  const [play,set]=useState(-1);
  const [rate,speed]=useState(1);
  const [visible,toggle]=useState(false);
  const [failed,fail]=useState(false);
  const title=passages.find(p=>p.id===lesson.link)?.title;
  function narrate(at:number,chain=false){
    const end=()=>set(-1);
    const text=plain(lesson.words[at].line![2]);
    stopJapaneseSpeech();
    set(at);fail(false);
    speakJapanese(text,{rate,recording:groveRecording(text),onCancel:end,
      onEnd:()=>chain&&at+1<lesson.words.length?narrate(at+1,true):end(),
      onError:()=>{end();fail(true);},
    });
  }
  return <section className="word-story">
    <div className="word-tools">
      {play===-1?<button className="grove-link" onClick={()=>narrate(0,true)}><Headphones/>连听小景</button>:
        <button className="grove-link" onClick={stopJapaneseSpeech}><Square/>停止连听</button>}
      <button className="grove-link" aria-label="切换语速" onClick={()=>{stopJapaneseSpeech();speed(rate===1 ? .75 : 1);}}>{rate}×</button>
      <button className="grove-link" aria-pressed={visible} onClick={()=>toggle(!visible)}>{visible?'收起译文':'显示译文'}</button>
    </div>
    {failed&&<p role="status">这一句暂时没有载入，点句子可以重试。</p>}
    {lesson.words.map(({id,word,line},i)=><button className={'word-story-line'+(i===play?' speaking':'')} key={id}
      onClick={()=>i===play?stopJapaneseSpeech():narrate(i)} aria-label={'听第'+(i+1)+'句'}>
      {i===play?<Square/>:<Volume2/>}
      <span>
        <Ruby line={line![2]} highlight={line![4]??word}/>
        {visible&&<small>{line![3]}</small>}
      </span>
    </button>)}
    <a href={'#path/'+lesson.words[0].level+'/'+lesson.link} className="grove-link">延伸听读 · {title}<ArrowRight/></a>
  </section>;
}

function Quiz({question,advance,last,fill,revisit}:{
  question:ReturnType<typeof listenRound>[number];advance:()=>void;last:boolean;fill:boolean;revisit:()=>void;
}){
  const {practice,profile}=useStudy();
  const [choice,pick]=useState<LessonWord>();
  const [hint,reveal]=useState(false);
  const {item,options}=question;
  const line=fill?item.line:undefined;
  const box=useRef<HTMLDivElement>(null);
  function answer(chosen:LessonWord){
    if(choice)return;
    stopJapaneseSpeech();
    const yes=chosen===item;
    if(fill){
      if(yes)practice(wordKey(item),{seen:3});
      else revisit();
    }else practice(wordKey(item),{seen:1,answer:yes?1:-1});
    playTactileSound(yes?'correct':'soft-error',profile.soundEnabled);
    pick(chosen);
    requestAnimationFrame(()=>{
      const p=box.current;
      if(p&&p.getBoundingClientRect().bottom>innerHeight-85)p.scrollIntoView({block:'start'});
    });
  }
  return <div className="word-quiz">
    {line?<div className="word-gap">
      <h2>按小景的原意，把词放回句中</h2>
      <blockquote lang="ja">{plain(line[2]).replace(line[4]??item.word,'＿＿＿')}</blockquote>
      <p>{line[3]}</p>
      <Listen line={line[2]} label="听原句提示" rate={.83}/>
    </div>:<>
    <h2>刚才听到的是哪个词？</h2>
    <div className="word-sound">
      <Listen line={item.reading} label="再听一次"/>
      <Listen line={item.reading} label="慢放" rate={.74}/>
      {!choice&&(hint?<b lang="ja">{item.reading}</b>:<button className="grove-link" onClick={()=>reveal(true)}><Eye/>看假名</button>)}
    </div></>}
    <div className={'word-options'+(fill?' word-sentences':'')}>{options.map(w=>
      <button key={w.id} disabled={!!choice} onClick={()=>answer(w)} className={choice?item===w?'correct':choice===w?'miss':'':''}>
        <b lang="ja">{fill?w.line?.[4]??w.word:w.word}</b>
        <span lang={fill&&!choice?'ja':undefined}>{fill&&!choice?w.reading:w.meaning}</span>
        {choice&&(item===w?<Check/>:w===choice?<RotateCcw/>:null)}
      </button>)}</div>
    {choice&&<div className="word-answer" ref={box}>
      <div role="status">
        <h3>{choice===item?'答对了':fill?'对照原句，看看用法':'再听听这两个词'}</h3>
        {choice!==item&&<div className="word-contrast">
          <Listen line={choice.reading} compact label={'听对比词 '+choice.word}/>
          <span lang="ja">{choice.word}　{choice.reading}</span><span>{choice.meaning}</span>
        </div>}
      </div>
      <Definition item={item}/>
      <button className="primary-action" onClick={advance}>{last?'看这一组的结果':'下一词'}<ArrowRight/></button>
    </div>}
  </div>;
}

export default function WordSession({lesson,selected,home,next}:{
  lesson:WordLesson;selected?:string;home:string;next?:WordLesson;
}){
  const {profile:{traces},practice}=useStudy();
  const words=lesson.words;
  const first=words.find(w=>w.id===selected)??words.find(w=>!readWord(w,traces))??words.find(w=>result(w,traces)===-1)??words[0];
  const [current,choose]=useState(first);
  const [round,prepare]=useState<ReturnType<typeof listenRound>>([]);
  const [cursor,move]=useState(0);
  const [fill,cloze]=useState(false);
  const [blanks,retry]=useState<LessonWord[]>([]);
  const top=useRef<HTMLDivElement>(null);
  const {known,right,wrong,done}=progress(lesson,traces);
  const target=round[cursor];
  const allRead=known===words.length;
  const summary=round.length>0&&!target;
  const mistakes=fill?blanks:words.filter(w=>result(w,traces)===-1);
  const unfinished=words.filter(w=>!(traces[wordKey(w)]?.seen & 2));
  const questionCount=words.length-right;
  function resetView(){
    stopJapaneseSpeech();
    top.current?.scrollIntoView({block:'start'});
  }
  function select(w:LessonWord){
    resetView();
    history.replaceState(history.state,'',home+'/'+lesson.id+'/'+w.id);
    choose(w);prepare([]);move(0);cloze(false);
  }
  function learn(){
    practice(wordKey(current),{seen:1});
    const next=words.find(w=>w!==current&&!readWord(w,traces));
    if(next)select(next);
    else stopJapaneseSpeech();
  }
  function ask(i:number,list:typeof round,read:boolean){
    resetView();move(i);
    if(read&&list[i])speakJapanese(list[i].item.reading);
  }
  function start(gap=false){
    if(!allRead)return;
    const listen=done?words:words.filter(w=>result(w,traces)!==1);
    const insert=blanks.length?blanks:unfinished.length?unfinished:words;
    const list=listenRound(words,gap?insert:listen);
    cloze(gap);prepare(list);
    if(gap)retry([]);
    ask(0,list,!gap);
  }
  return <div ref={top} className="word-session">
    <div className="word-heading">
      <h1 lang={lesson.link?'zh-CN':'ja'}>{lesson.title}</h1>
      {target?<button className="grove-link" onClick={()=>select(target.item)}>回看本组</button>:
        <span>{known}/{words.length} 已认读　听辨 {right}/{words.length}
          {lesson.link&&unfinished.length!==words.length&&'　填句 '+(words.length-unfinished.length)+'/'+words.length}</span>}
    </div>
    {target?<div className="word-attempt">
      <span className="trail-meta">{fill?'填句':'听辨'}　{cursor+1} / {round.length}</span>
      <Quiz key={target.item.id} question={target} last={cursor===round.length-1} fill={fill}
        advance={()=>ask(cursor+1,round,!fill)} revisit={()=>retry([...blanks,target.item])}/>
    </div>:<div className="word-workshop">
      <div className="word-roll">
        {words.map(w=>{
          const seen=readWord(w,traces);
          const status=result(w,traces);
          return <button onClick={()=>select(w)} key={w.id} aria-pressed={!summary&&w===current}>
            <span lang="ja">{w.word}{words.some(x=>x!==w&&x.word===w.word)&&<small>　{w.reading}</small>}</span>
            <small>{status===1?<Check aria-label="答对"/>:status===-1?<RotateCcw aria-label="待重听"/>:seen?'已读':<ChevronRight aria-label="未读"/>}</small>
          </button>;
        })}
      </div>
      <section className="word-current">
        {!summary?<Definition item={current}/>:<>
          <h2>{mistakes.length?'再看这 '+mistakes.length+' 个词':fill?'这轮都填对了':'这一组都听对了'}</h2>
          {mistakes.map(w=><div className="word-miss" key={w.id}>
            <Listen line={w.reading} compact label={'重听 '+w.word}/>
            <div>
              <b lang="ja">{w.word}</b><small lang="ja">{w.reading}</small>
              <p>{w.meaning}</p>
              {w.line&&<Listen line={w.line[2]} label="听例句"/>}
            </div>
            <button className="grove-link" onClick={()=>select(w)}>回看<ChevronRight/></button>
          </div>)}
        </>}
        <div className="word-actions">
          {!allRead?<button className="primary-action" onClick={learn}>
            {readWord(current,traces)?'去下一个新词':known===words.length-1?'这个词也认过了':'认过了，下一个'}<ArrowRight/>
          </button>:<>
            {blanks.length>0&&<button className="primary-action" onClick={()=>start(true)}>重填错句 · {blanks.length}<ArrowRight/></button>}
            {done&&next&&!blanks.length&&<a className="primary-action" href={home+'/'+next.id}>下一组 · {next.title}<ArrowRight/></a>}
            {done&&!next&&!blanks.length&&<a className="primary-action" href={home}>返回词课目录<ArrowRight/></a>}
            <button className={done||blanks.length?'grove-link':'primary-action'} onClick={()=>start()}>
              <Headphones/>{done?'重听这一组':wrong===questionCount?'只练错词 · '+wrong:right||wrong?'继续听辨 · '+questionCount:'开始听辨'}
            </button>
            {lesson.link&&!blanks.length&&<button className="grove-link" onClick={()=>start(true)}>
              {unfinished.length===words.length?'放回句中':unfinished.length?'继续填句 · '+unfinished.length:'再填一次'}<ChevronRight/>
            </button>}
          </>}
        </div>
        {allRead&&lesson.link&&<Story lesson={lesson}/>}
      </section>
    </div>}
  </div>;
}
