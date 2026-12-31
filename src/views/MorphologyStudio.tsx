import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Play, Square, Volume2 } from 'lucide-react';
import { MORPHOLOGY_SHOWCASES as showcases, CONJUGATION_VERBS as verbs } from '../data/morphologyData';
import { getRoute } from '../data/navigation';
import { StudioHeading } from '../components/ui/StudyTools';
import {
  CONJUGATION_LABELS as forms, availableTargets, targets, conjugateWord, romajiToHiragana,
  type ConjugationTarget as Form, type VerbGroup, type ConjugationVerb as Verb,
} from '../lib/conjugator';
import { shuffle } from '../lib/quiz';
import { useStudy } from '../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech, playTactileSound } from '../lib/audio';
import '../styles/morph.css';

const tabs = { layers:'拆开看', table:'变形表', drill:'动手变形' };
const groups: Record<VerbGroup,string> = {
  godan:'五段动词',ichidan:'一段动词', suru:'する',kuru:'来る','adj-i':'い形容词','adj-na':'な形容词',
};
const focusRules = {
  godan:'先找词尾所在的行，再看要换成哪一段。て形和た形有单独的音便规则。',
  ichidan:'先去掉末尾的「る」，再接所需的词尾。不是所有以「る」结尾的动词都属于这一类。',
  suru:'变化落在「する」上。前面接名词也一样，如「勉強する」和「勉強した」。',
  kuru:'特别留意「来」的读音变化：来る（くる）、来ます（きます）、来ない（こない）。',
  'adj-i':'通常先把词尾的「い」去掉。特例「いい」变化时以「よい」为基础，如「よくない」。',
  'adj-na':'这一类词修饰名词时常接「な」。这里先看词干，例如「静か」「きれい」。',
};

function formName(verb: Verb, target: Form) {
  if (verb.group.startsWith('adj')) {
    if (target === 'masu') return '礼貌体';
    if (target === 'ta') return '过去式';
    if (target === 'nai') return '否定式';
    if (target === 'ba') return '条件式';
  }
  return forms[target].ja.split('（')[0];
}

function LayerStudy({ studyTable }: { studyTable: (verb: Verb) => void }) {
  const [index, pick] = useState(Math.max(0,showcases.findIndex(m=>m.id === getRoute().rest[0])));
  const [pos,select] = useState(0);
  const [run,animate] = useState(false);
  const item = showcases[index];
  const layer = item.layers[pos];
  const verb = verbs.find(v => v.dict === item.baseForm);
  useEffect(() => {
    if (!run) return;
    const t = setTimeout(() => {
      if (pos === item.layers.length-1) animate(false);
      else select(pos+1);
    },1650);
    return () => clearTimeout(t);
  },[run,item,pos]);
  function switchItem(n: number) {
    stopJapaneseSpeech(); animate(false); pick(n); select(0);
  }
  function change(n: number) {
    animate(false); select(n);
  }
  return <div className="layers-work">
    <aside aria-label="例句目录">
      <select aria-label="选择拆解例句" value={index} onChange={e => switchItem(Number(e.target.value))}>
        {showcases.map((m,i) => <option key={m.id} value={i}>{m.jlpt}　{m.surface}</option>)}
      </select>
      <div className="layer-list">{showcases.map((m,i) =>
        <button lang="ja" aria-pressed={index === i} key={m.id} onClick={() => switchItem(i)}>
          <small>{m.jlpt}</small>{m.surface}
        </button>)}</div>
    </aside>
    <div className="layers-board" key={item.id}>
      <div className="shot-label"><span>{item.jlpt}　{item.verbClass}</span>
        <button className="text-link" onClick={() => {
          if (!run) select(0);
          animate(!run);
        }}>{run ? <><Square />暂停拆解</> : <><Play />逐段演示</>}</button></div>
      <button className="form-source" lang="ja" onClick={() => speakJapanese(item.reading)}>
        <b>{item.layers.map(l => <span key={l.segment}>{l.segment}</span>)}</b><Volume2 /></button>
      <p>{item.translationZh}</p>
      <div className="form-layers">
        {item.layers.map((v,i) =>
          <button key={i} aria-pressed={i===pos} onClick={() => change(i)} className={i<=pos?'included':''}
            style={{animationDelay:i*.07 + 's'}}>
            <div lang="ja">{v.segment}</div>
            <span>{v.labelZh}</span>
          </button>)}
      </div>
      <div className="layer-rule">
        <div key={pos}><h2>{layer.labelZh}　<small lang="ja">{layer.labelJa}</small></h2>
          <p>{layer.rule}</p></div>
        <div className="rule-controls">
          <button className="icon-button" aria-label="上一段" disabled={!pos} onClick={() => change(pos-1)}><ChevronLeft /></button>
          <span>{pos + 1} / {item.layers.length}</span>
          <button className="icon-button" aria-label="下一段" disabled={pos === item.layers.length-1}
            onClick={() => change(pos+1)}><ChevronRight /></button>
        </div>
      </div>
      <div className="form-context">
        <button className="text-link" lang="ja" onClick={() => speakJapanese(item.baseReading)}><Volume2 />
          {item.baseForm}（{item.baseReading}） · {item.baseMeaning}
        </button>
        <p>{item.nuance}</p>
        {verb && <button className="text-link" onClick={() => studyTable(verb)}>查「{verb.dict}」的变形<ArrowRight /></button>}
      </div>
    </div>
  </div>;
}

function FormSteps({ word, target }: { word: Verb; target: Form }) {
  const result = conjugateWord(word,target);
  return <div className="form-steps" key={word.id+target}>
    <div>{result.steps.map(({label,value},i) =>
      <div key={i} style={{animationDelay: i*.1+'s'}}>
        <small>{i + 1 === result.steps.length ? formName(word,target) : label}</small><b lang="ja">{value}</b>
      </div>)}</div>
    <p>{result.ruleExplanationZh}</p>
  </div>;
}

function Inflections({ word, setWord, tryWord }: { word: Verb; setWord:(w:Verb)=>void; tryWord:(t:Form)=>void }) {
  const [selected, choose] = useState<Form>('te');
  const list = availableTargets(word);
  const current = list.includes(selected) ? selected : 'te';
  return <div className="workbench">
    <div>
      <div className="verb-choice">
        <select aria-label="选择要变形的词" value={word.id} onChange={e=>setWord(verbs.find(w=>w.id===e.target.value)!)}>
          {Object.entries(groups).map(([key,name]) => <optgroup label={name} key={key}>
            {verbs.filter(w=>w.group===key).map(w=><option value={w.id} key={w.id}>{w.dict}　{w.meaningZh}</option>)}
          </optgroup>)}
        </select>
        <button className="text-link" onClick={() => speakJapanese(word.reading)}><Volume2 />{word.reading}</button>
      </div>
      <div className="form-table">
        {list.map(key => {
          const form = conjugateWord(word,key);
          return <div key={key} className={current===key?'selected':''}>
            <button aria-pressed={current === key} onClick={() => choose(key)}>
              <span>{formName(word,key)}</span>
              <b lang="ja">{form.surface}</b><span>{form.reading}</span>
            </button>
            <button aria-label={'朗读' + form.surface + ' ' + formName(word,key)} className="icon-button"
              onClick={() => { choose(key); speakJapanese(form.reading); }}><Volume2 /></button>
          </div>;
        })}
      </div>
    </div>
    <aside className="studio-aside inflection-guide">
      <h2>{groups[word.group]}</h2>
      <p>{focusRules[word.group]}</p>
      <FormSteps word={word} target={current}/>
      <button className="button-outline" onClick={() => tryWord(current)}>练这个形式<ArrowRight /></button>
    </aside>
  </div>;
}

type Task = { word: Verb; target: Form };

function optionsFor(task: Task) {
  const {word,target} = task;
  const answer = conjugateWord(word,target);
  const options = new Map([[answer.surface,answer]]);
  for (const t of shuffle(availableTargets(word))) {
    const result = conjugateWord(word,t);
    options.set(result.surface,result);
    if (options.size === 4) break;
  }
  return shuffle([...options.values()]);
}

function correctForms({ word,target }: Task) {
  const answer=conjugateWord(word,target);
  const values = [answer.surface,answer.reading];
  if (word.group==='adj-na' && target==='nai') values.push(word.dict+'じゃない',word.reading+'じゃない');
  if (word.group==='godan' && target==='causative-passive' && !word.dict.endsWith('す')) {
    values.push(...values.map(v => v.replace(/される$/, 'せられる')));
  }
  if (word.group==='suru' && target==='imperative') values.push(...values.map(v=>v.slice(0,-2)+'せよ'));
  if (word.group==='ichidan' && target==='imperative') values.push(...values.map(v=>v.slice(0,-1)+'よ'));
  return values;
}

function Drills({ initial }: { initial?: Task }) {
  const { profile,recordConjugationSolve } = useStudy();
  const [group, setGroup] = useState<VerbGroup | 'all'>(initial?.word.group ?? 'all');
  const [enabled,enable] = useState<Form[]>(initial ? [initial.target] : ['masu','te','ta','nai']);
  const [task, setTask] = useState<Task>(initial ?? { word:verbs.find(v=>v.dict==='書く')!,target:'te' });
  const [typing,type] = useState(false);
  const [raw,set] = useState('');
  const [answer,give] = useState<string>();
  const [combo,streak] = useState(0);
  const { word,target } = task;
  const options = useMemo(() => optionsFor(task),[task]);
  const expected = conjugateWord(word,target);
  const correct = answer && correctForms(task).includes(answer);
  const allowed = targets.filter(t => verbs.some(v=>(group==='all'||group===v.group) && availableTargets(v).includes(t)));
  const hiragana = romajiToHiragana(raw.trim());

  function next(g = group, include = enabled) {
    const pool = verbs.filter(v => (g === 'all' || g === v.group) && availableTargets(v).some(t => include.includes(t)));
    const tasks = pool.flatMap(v=>availableTargets(v).filter(t => include.includes(t)).map(t=>({word:v,target:t})));
    const fresh = tasks.filter(t=>t.word !== word || t.target !== target);
    setTask(shuffle(fresh.length ? fresh : tasks)[0]);
    give(undefined); set(''); stopJapaneseSpeech();
  }

  function check(v: string) {
    if (answer || !v) return;
    give(v);
    if (correctForms(task).includes(v)) {
      recordConjugationSolve(); streak(combo+1);
    } else {
      playTactileSound('soft-error',profile.soundEnabled);
      streak(0);
    }
    speakJapanese(expected.reading);
  }
  return <div className="workbench drill-board">
    <div className="study-sheet">
      <div className="button-row justify-between">
        <div className="choices">
          <button aria-pressed={!typing} onClick={()=>type(false)}>选择</button>
          <button aria-pressed={typing} onClick={()=>type(true)}>手打</button>
        </div>
        <span className="text-caption">连续答对 {combo} 题</span>
      </div>
      <div className="drill-question">
        <div>{groups[word.group]} · {word.meaningZh}</div>
        <button lang="ja" onClick={()=>speakJapanese(word.reading)}><b>{word.dict}</b> <Volume2 /></button>
        <h2>变成{formName(word,target)}</h2>
      </div>
      {typing ? <form onSubmit={e=>{ e.preventDefault(); check(hiragana); }}>
        <input placeholder="输入假名、汉字或罗马字" aria-label="输入变形" value={raw} disabled={!!answer}
          autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={e=>set(e.target.value)} />
        <button className="primary-action" disabled={!hiragana || !!answer}>核对</button>
        <p className="text-caption">{hiragana && hiragana!==raw ? hiragana : '例如：kaite → かいて，itta → いった。'}</p>
      </form> :
        <div className="quiz-grid">{options.map(o=><button key={o.surface} lang="ja" disabled={!!answer}
          className={!answer?'':o.surface===expected.surface?'correct':o.surface===answer?'wrong':''}
          onClick={()=>check(o.surface)}>{o.surface}</button>)}</div>}
      {answer && <div className="explanation" role="status">
        <p><b>{correct ? '答对了。' : '这里应当用「' + expected.surface + '」。'}</b> {expected.reading}</p>
        <FormSteps word={word} target={target}/>
        <div className="button-row">
          <button className="text-link" onClick={()=>speakJapanese(expected.reading)}><Volume2 />再听一次</button>
          <button className="primary-action" onClick={()=>next()}>下一题<ArrowRight /></button>
        </div>
      </div>}
    </div>
    <aside className="studio-aside">
      <h2>练习范围</h2>
      <select aria-label="练习词类" value={group} onChange={e => {
        const g = e.target.value as typeof group;
        const valid = enabled.filter(t => verbs.some(v => (g === 'all'||g===v.group) && availableTargets(v).includes(t)));
        const use: Form[] = valid.length ? valid : ['te'];
        setGroup(g); enable(use); next(g,use);
      }}>
        <option value="all">全部词类</option>
        {Object.entries(groups).map(([key,label])=><option value={key} key={key}>{label}</option>)}
      </select>
      <div className="form-filter">
        {allowed.map(t=><label key={t}><input type="checkbox" checked={enabled.includes(t)}
          disabled={enabled.includes(t) && enabled.length === 1} onChange={e=>{
            const updated = e.target.checked ? [...enabled,t] : enabled.filter(v=>v!==t);
            enable(updated);
            if (!updated.includes(target)) next(group,updated);
          }}/>{group.startsWith('adj') ? formName(word,t) : forms[t].ja.split('（')[0]}</label>)}
      </div>
      <p className="text-caption">保留至少一种形式。刚入门时，先练礼貌、接续、过去和否定。形容词只练适用的形式。</p>
    </aside>
  </div>;
}

export function MorphologyStudio() {
  const [tab,change] = useState<keyof typeof tabs>(getRoute().rest[0]==='drill'?'drill':'layers');
  const [verb,setVerb] = useState(verbs[0]);
  const [task,setTask] = useState<Task>();
  function choose(t: keyof typeof tabs) {
    stopJapaneseSpeech(); change(t);
    document.querySelector('.studio-heading')?.scrollIntoView({block:'start'});
  }
  return <>
    <StudioHeading title="语法与变形" ja="活用" tabs={tabs} current={tab} choose={choose}/>
    {tab === 'layers' ? <LayerStudy studyTable={v=>{setVerb(v); choose('table');}} /> :
      tab === 'table' ? <Inflections word={verb} setWord={setVerb} tryWord={target=>{
        setTask({word:verb,target}); choose('drill');
      }}/> : <Drills initial={task}/>}
  </>;
}
