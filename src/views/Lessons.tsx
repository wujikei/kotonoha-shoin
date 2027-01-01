import { lazy, useLayoutEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, Headphones, BookOpen } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { chapterOf, modules, syllabus } from '../data/syllabus';
import { scenePath } from '../data/navigation';
import { LessonDesk } from './LessonDesk';
import { ListeningDesk } from './ListeningDesk';
import '../styles/lessons.css';

const Echo = lazy(()=>import('./Echo'));

const covers = {
  anime: ['ao','haru','yuu','ame','kissaten','aki','aoiro','otogi'],
  washi: [154158,154155,154138,154134,154180,154162,154145,154172],
  ukiyo: [111654,111658,103244,152477,126087,120228,118800,125879],
  yozakura: [152491,154136,103356,154132,154144,121618,154182,154189],
  glass: [106968,111643,97307,154149,154147,154183,152497,54518],
};

const goals = [
  '先认 25 个平假名，听出「猫の手」里的四拍。',
  '读完平假名表里剩下的 21 个字。再试着读一小句「本を読む」。',
  '长音、拗音和促音要占几拍？在菜单上找一杯咖啡练手。',
  '从打招呼开始，能介绍自己、问东西、讲清楚猫在哪里。',
  '点心、车次、约定。读懂朋友留下的三句便条。',
  '约人、查时间、坐车、问路。走到美术馆门口，听懂票价。',
  '买票入场，先问能不能拍照。再选一幅喜欢的画，用日语说说看。',
  '认出故事里的人和动作，听懂一句对白。最后翻一翻明治绘本。',
];

export function Lessons({ route }: { route: string[] }) {
  const { profile } = useStudy();
  const [resume]=useState(profile.currentLesson);
  const fromHome=route[0]==='continue';
  const id = fromHome?resume:Number(route[0]);
  useLayoutEffect(()=>{
    if(fromHome)history.replaceState(null,'','#learn/'+id);
  },[fromHome,id]);
  if (syllabus[id - 1]) return <LessonDesk number={id} />;
  const requested = Number(route[1]);
  if (route[0] === 'listen' && modules[requested - 1]) return <ListeningDesk chapter={requested} />;
  if(route[0]==='echo'&&syllabus[requested-1])return <Echo number={requested}/>;
  const current = profile.currentLesson;
  const chapter = route[0] === 'chapter' && modules[requested - 1] ? requested : chapterOf(current);
  const group = modules[chapter - 1];
  const score = profile.listeningBest[chapter];
  const peers = syllabus.slice(group.start-1,modules[chapter]?modules[chapter].start-1:undefined).map((_,i)=>group.start+i);
  const remaining = peers.filter(n=>!profile.echoes.includes(n));
  const started = profile.lessons.length || profile.lessonSteps[current] !== undefined;
  return <div className="content-rail section-pad course-index">
    <header className="section-title">
      <h1>入门课</h1><span>已完成 {profile.lessons.length} / {syllabus.length} 课</span>
      <a className="text-link" href="#kana">五十音表<ArrowUpRight /></a>
    </header>
    <nav className="chapter-index" aria-label="选择章节">
      {modules.map((unit, i) => {
        const done = syllabus.slice(unit.start-1, modules[i+1] ? modules[i+1].start - 1 : undefined).every((_,j) => profile.lessons.includes(j+unit.start));
        return <a key={unit.start} href={'#learn/chapter/'+(i+1)} aria-current={chapter===i+1?'page':undefined}>
          {unit.title}{done && <Check aria-label="已完成" />}</a>;
      })}
    </nav>
    <div className="syllabus">
      <section key={chapter}>
        <div className="chapter-cover">
          <img src={scenePath(covers[profile.theme][chapter-1])} alt=""/>
          <h2>{group.title}</h2><p lang="ja">{group.ja}</p>
          <span>{goals[chapter-1]}</span>
        </div>
        <div>{peers.map(n => {
          const [name, example, summary] = syllabus[n-1];
          const done = profile.lessons.includes(n);
          return <a key={n} href={'#learn/' + n} data-active={n === current}>
            <span>{n.toString().padStart(2,'0')}</span><div><h3>{name}</h3><p>{summary}</p></div>
            <b lang="ja">{example}</b>{done ? <Check aria-label="已完成" /> : <ArrowUpRight />}
          </a>;
        })}
        <a className="chapter-ear" href={'#learn/listen/'+chapter}>
          <span><Headphones /></span><h3>本章听辨</h3><small>{score === undefined ? '5 题' : '最佳 ' + score + ' / 5'}</small><ArrowUpRight/>
        </a>
        <a className="chapter-ear" href={'#learn/echo/'+(remaining[0]??group.start)}>
          <span><BookOpen/></span><h3>课外一句</h3><small>{peers.length-remaining.length} / {peers.length} 句</small><ArrowUpRight/>
        </a>
        </div>
      </section>
    </div>
    <div className="course-outro">
      <a href={'#learn/' + current} className="primary-action">
        {profile.lessons.length===syllabus.length?'重温':started?'继续':'开始'}第 {current} 课<ArrowRight />
      </a>
      {modules[chapter]
        ? <a className="text-link" href={'#learn/chapter/' + (chapter+1)}>下一章 · {modules[chapter].title}<ArrowRight /></a>
        : <a className="text-link" href="#reading/book/e-momotaro/2">读绘本《桃太郎》<ArrowUpRight /></a>}
    </div>
  </div>;
}
