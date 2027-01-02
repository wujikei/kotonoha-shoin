import { lazy, Suspense, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Check, ChevronLeft, ChevronRight, GripVertical, Volume2 } from 'lucide-react';
import { StudioHeading } from '../components/ui/StudyTools';
import { useStudy } from '../context/StudyContext';
import { sceneCount } from '../grove/theatre/stage';
import { getRoute, practiceOrder, go } from '../data/navigation';
import { trails } from '../atlas/trails';
import { syllabus } from '../data/syllabus';
import { localDate } from '../lib/profile';
import { speakJapanese } from '../lib/audio';
import type { StudyProfile } from '../types';
import '../styles/vault.css';

const stations=new Set(trails.flatMap(t=>t.stops.map(([id])=>id)));
const Settings = lazy(() => import('./StudySettings'));
const tabs = { record:'学习足迹', art:'纪念藏品', settings:'目标与备份' };

function Calendar() {
  const { profile, isStampedToday, stampToday } = useStudy();
  const now = new Date(profile.activityDate + 'T12:00:00');
  const [offset, setOffset] = useState(0);
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const days = new Date(month.getFullYear(), month.getMonth()+1, 0).getDate();
  const start = (month.getDay()+6) % 7;
  const logged = new Set(profile.stampedDates);
  return <section className="calendar">
    <header><h2 aria-live="polite">{month.getFullYear()} 年 {month.getMonth()+1} 月</h2>
      <button className="icon-button" aria-label="上个月" onClick={()=>setOffset(offset-1)}><ChevronLeft/></button>
      <button className="icon-button" aria-label="下个月" disabled={offset===0} onClick={()=>setOffset(offset+1)}><ChevronRight/></button>
    </header>
    <div className="calendar-grid">
      {[...'一二三四五六日'].map(w=><span key={w}>{w}</span>)}
      {Array.from({length:start},(_,i)=><i key={i} />)}
      {Array.from({length:days},(_,i)=>{
        const date = localDate(new Date(month.getFullYear(),month.getMonth(),i+1));
        return <time key={date} dateTime={date} aria-current={date===profile.activityDate?'date':undefined}
          className={logged.has(date)?'logged':''}>{i+1}{logged.has(date) && <span className="sr-only">已打卡</span>}</time>;
      })}
    </div>
    <div><p>累计打卡 {logged.size} 天　·　连续 {profile.streakDays} 天</p>
      {offset ? <button className="text-link" onClick={()=>setOffset(0)}>回到本月</button> :
      <button className="text-link" onClick={stampToday} disabled={isStampedToday}>{isStampedToday && <Check/>}
        {isStampedToday ? '已打卡' : '今日打卡'}</button>}
    </div>
  </section>;
}

function stats(p: StudyProfile) {
  const reviews = Object.values(p.fsrsCards).reduce((n,card)=>n+card.reps,0);
  const pending = Object.values(p.mistakes).filter(m=>!m.mastered).length;
  return {reviews, pending};
}

function Journal() {
  const { profile:p } = useStudy();
  const { reviews, pending } = stats(p);
  const traces=Object.keys(p.traces);
  const studied=traces.filter(k=>k.startsWith('path-')||k.startsWith('read-'));
  const words=traces.filter(k=>k.startsWith('term-')).sort((a,b)=>p.traces[b].at-p.traces[a].at);
  const lastLevel=words[0]?.split('-')[1]?.toUpperCase()??'N2';
  const sections = [
    ['入门课', p.lessons.length + ' / ' + syllabus.length + ' 课', 'learn'],
    ['课外一句',p.echoes.length+' / '+syllabus.length+' 句','learn/echo/'+(syllabus.findIndex((_,i)=>!p.echoes.includes(i+1))+1||1)],
    ['假名掌握',p.kanaMastered.length + ' / 46 个','kana'],
    ['单词复习',reviews + ' 次','fsrs'],
    ['变形答对',p.conjugationSolved + ' 题','morphology/drill'],
    ['听力录音',p.shadowingRecorded + ' 次','shadowing'],
    ['无限词树', Object.keys(p.groves).length+' 棵 · '+Object.values(p.groves).reduce((n,g)=>n+g.nodes.length,0)+' 个节点','tree'],
    ['进阶研习', studied.filter(k=>p.traces[k].answer===1).length+' 节答对','path'],
    ['分级词课', words.filter(k=>p.traces[k].answer===1).length+' 词答对','path/'+lastLevel+'/words'],
    ['情境听说', sceneCount(traces)+' 场','scene'],
    ['我的手记', Object.values(p.traces).filter(t=>t.draft?.trim()).length+' 篇','scene/notes'],
    ['完成阅读',p.passagesRead.length + ' 篇','reading'],
    ['考级练习',traces.filter(k=>k.startsWith('exam-')&&p.traces[k].answer===1).length+' 题答对','jlpt'],
    ['考级错题',pending + ' 题待订正','jlpt/mistakes'],
    ['阅读收藏',p.favorites.length + ' 项','reading/saved'],
    ['行旅听读',p.atlasLines.filter(id=>stations.has(id)).length+' 句读懂','atlas/trail'],
    ['风土日历',p.atlasLines.length+' / 365 处','atlas/day'],
    ['一城一答',p.atlasReplies.length+' / 47 处','atlas/talk'],
    ['同一句话',p.atlasVoices.length+' / 64 句','atlas/voice'],
    ['地方收藏',p.atlasPins.length+' 处','atlas'],
  ];
  return <div className="journal">
    <div>
      <section className="today-sheet">
        <header><h2>今日学习</h2><a className="text-link" href="#vault/settings">调整目标<ArrowRight/></a></header>
        <p><strong>{p.todayMinutes}</strong> / {p.dailyGoalMinutes} 分钟</p>
        <div className="minutes-bar"><i style={{width:Math.min(100,p.todaySeconds / (p.dailyGoalMinutes*60)*100)+'%'}}/></div>
        <div>{p.todayMinutes >= p.dailyGoalMinutes?'今天已达标。':'打开课程、练习或读物，学习时间会自动累计。'}</div>
      </section>
      <div className="log-links">
        {sections.map(([title,count,path])=><a key={path} href={'#'+path}>{title}<span>{count}</span><ArrowRight/></a>)}
      </div>
    </div>
    <Calendar/>
  </div>;
}

export function Arrange() {
  const { profile, setRitualOrder } = useStudy();
  const rows = practiceOrder(profile.ritualOrder);
  const [notice, update] = useState('');
  const [dragging, drag] = useState<number | null>(null);
  function move(from:number, to:number) {
    if (to===from || !rows[from] || !rows[to]) return;
    const next = [...rows];
    next.splice(to,0,...next.splice(from,1));
    setRitualOrder(next.map(s=>s.key));
    update(rows[from].title + '已移到第 ' + (to+1) + ' 位');
  }
  return <section className="order-sheet">
    <h2>首页的今日练习</h2>
    <p>拖动或用箭头调整次序。前三项会出现在首页。</p>
    <ol>{rows.map((s,i)=><li key={s.key} data-shown={i<3} draggable
      onDragStart={e=>{e.dataTransfer.setData('text/plain',s.key);drag(i);}} onDragOver={e=>e.preventDefault()}
      onDrop={e=>{e.preventDefault();if(dragging!==null) move(dragging,i);drag(null);}} onDragEnd={()=>drag(null)}>
      <GripVertical aria-hidden="true" /><span>{i+1}</span><a draggable={false} href={'#'+s.path}>{s.title}</a>
      <button className="icon-button" aria-label={'上移'+s.title} disabled={!i} onClick={()=>move(i,i-1)}><ArrowUp/></button>
      <button className="icon-button" aria-label={'下移'+s.title} disabled={i===rows.length-1} onClick={()=>move(i,i+1)}><ArrowDown/></button>
    </li>)}</ol>
    <span role="status" className="sr-only">{notice}</span>
  </section>;
}

function Artifacts() {
  const { profile:p } = useStudy();
  const [preview,view] = useState(false);
  const { reviews } = stats(p);
  const pieces = [
    ['屏風','びょうぶ','屏风','lit-makura','「屏風を立てる」是把屏风立起来。留意「びょう」占两拍，びょ、う。','打卡一天或积满 100 点',p.stampedDates.length>0 || p.xp>=100],
    ['硯箱','すずりばこ','砚盒','artifact-suzuribako','硯是砚台，箱是盒子。两个词合在一起，はこ的开头变成ば，这种现象叫连浊。','标记掌握 10 个假名',p.kanaMastered.length>=10],
    ['金継ぎ','きんつぎ','金缮','artifact-kintsugi','「継ぐ」可以指把断开的东西接起来。看碗上的金线，猜猜它原先是在哪里裂开的。','答对 5 次变形或复习 5 次单词',p.conjugationSolved>=5||reviews>=5],
    ['檸檬','れもん','柠檬','lit-lemon','日常更常写作「レモン」。梶井基次郎的小说里，主人公把柠檬留在书店的一摞画册上。','完成一次跟读录音',p.shadowingRecorded>0],
    ['足跡','あしあと','脚印','lit-tebukuro','「雪に足跡が残る」是雪地上留下脚印。把这个词拆开，足是脚，跡是痕迹。','读完一篇短文、选段或全本',p.passagesRead.length>0],
    ['夕立','ゆうだち','夏日骤雨','artifact-woodblock','夏日傍晚忽然下起来的阵雨，常用「夕立」形容。「夕立にあう」就是碰上阵雨。','积满 1,200 点并连续打卡 7 天',p.xp>=1200 && p.streakDays>=7],
  ] as const;
  return <>
    <div className="art-intro"><p>已收入 {pieces.filter(row=>row[6]).length} / {pieces.length}　·　学习积分 {p.xp.toLocaleString()}</p>
      <button className="button-outline" aria-pressed={preview} onClick={()=>view(!preview)}>{preview?'只看已收入的图':'预览全部图版'}</button>
    </div>
    <div className="mementos">{pieces.map(([name,reading,zh,src,text,condition,unlocked])=><article key={name}>
      <div className="print-window">{unlocked||preview ? <img loading="lazy" src={'/images/'+src+'.jpg'} alt={zh}/> :
        <span lang="ja">{name}</span>}</div>
      <button aria-label={'听'+name} onClick={()=>speakJapanese(reading)}><b lang="ja">{name}</b>{reading} <Volume2/></button>
      <p><b>{zh}。</b>{text}</p><small>{unlocked?'已收入 · ':''}{condition}</small>
    </article>)}</div>
  </>;
}

export function VaultStudio() {
  const tab = getRoute().rest[0];
  const active = tab==='settings' || tab==='art' ? tab : 'record';
  return <div className="vault">
    <StudioHeading title="学习记录" ja="学びの記録" tabs={tabs} current={active}
      choose={t=>go(t==='record'?'vault':'vault/'+t)}/>
    {active==='record'?<Journal/>:active==='art'?<Artifacts/>:
      <Suspense fallback={<div className="loading-paper">正在打开设置…</div>}><Settings><Arrange/></Settings></Suspense>}
  </div>;
}
