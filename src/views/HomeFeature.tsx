import { ArrowRight, ChevronRight } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { levels, tracks, type JLPTLevel, type StudyProfile, type Track } from '../types';
import index from '../data/coverIndex.json';
import { syllabus } from '../data/syllabus';
import { continuation } from '../lib/continuation';

const headings:Record<JLPTLevel,[string,string]>={
  N5:['はじめの','一歩'], N4:['だれかに','伝える'], N3:['見えた','景色'],
  N2:['ひと言の','違い'], N1:['行間を','読む'],
};

type Cover={
  title:[string,string];
  label:string;
  detail:string;
  main:[string,string];
  more:[string,string];
};

function course(profile:StudyProfile,level:JLPTLevel):Cover{
  const path='#path/'+level;
  const list=index.levels[level];
  const next=continuation(list,profile.traces);
  const score=list.filter(s=>profile.traces[s.key]?.answer===1).length;
  const tried=list.some(s=>profile.traces[s.key]);
  return {
    title:headings[level],
    label:tried?'已答对 '+score+' / '+list.length+' 节':'共 '+list.length+' 节 · 从这里开始',
    detail:next?.name??'本级研习完成，试试新的题目。',
    main:next?[path+'/'+next.key.slice(next.key.indexOf('-')+1),tried?'继续研习':'开始研习']:['#jlpt/'+level,'分级练习'],
    more:[path,'分级目录'],
  };
}

function scene({traces}:StudyProfile):Cover{
  const links:Record<string,[string,string,string]>={};
  for(const [id,title] of Object.entries(index.plays)){
    links['scene-'+id]=['#scene/'+id,'第一幕',title];
    for(const n of [1,2,3])links['scene-after-'+id+'-'+n]=['#scene/'+id+'/after/'+n,'第二幕',title];
  }
  for(const [id,title] of Object.entries(index.letters)){
    links['scene-post-'+id]=links['scene-post-'+id+'-revision']=['#scene/letters/'+id,'回信室',title];
  }
  for(const [id,title] of Object.entries(index.tones))links['scene-tone-'+id]=['#scene/tone/'+id,'听语气',title];
  for(const [id,title] of Object.entries(index.facets))links['read-facet-'+id]=['#scene/facets/'+id,'一字多面',title];
  const key=Object.keys(links).filter(k=>traces[k]).sort((a,b)=>traces[b].at-traces[a].at)[0];
  const last=links[key];
  return {
    title:['あなたの','返事'],
    label:last?.[1]??'鸭川边',
    detail:last?.[2]??'听见「月色真美」，你会怎么接？',
    main:last?[last[0],'接着上次']:['#scene/moon','听一句'],
    more:['#scene','全部场景'],
  };
}

function tree({groves}:StudyProfile):Cover{
  const recent=Object.values(groves).sort((a,b)=>b.at-a.at)[0];
  return {
    title:['ことばの','森へ'],
    label:recent?recent.nodes.length+' 个节点':'0 → ∞',
    detail:recent?'接着探索「'+recent.nodes[recent.focus].word+'」':'从一个词、一个音或一句话出发。',
    main:['#tree',recent?'回到词树':'种下种子'],
    more:['#tree/き','从「き」起'],
  };
}

function intro(profile:StudyProfile):Cover{
  const lesson=syllabus[profile.currentLesson-1]?profile.currentLesson:1;
  const started=Boolean(profile.lessons.length||profile.lessonSteps[lesson]!==undefined);
  const done=profile.lessons.length===syllabus.length;
  return {
    title:[started?'きょうの':'はじめての','日本語'],
    label:done?'回顾入门课':'第 '+lesson+' 课 · '+syllabus[lesson-1][0],
    detail:syllabus[lesson-1][2],
    main:['#learn/'+lesson,done?'重温课程':started?'继续学习':'开始第一课'],
    more:['#learn','课程目录'],
  };
}

function lastLevel({traces}:StudyProfile){
  let level:JLPTLevel='N2',at=0;
  for(const l of levels)for(const {key} of index.levels[l]){
    if(traces[key]?.at>at){at=traces[key].at;level=l;}
  }
  return level;
}

export default function HomeFeature(){
  const {profile,setTrack}=useStudy();
  const track=profile.homeTrack;
  const level=profile.homeLevel??(track==='path'?lastLevel(profile):'N2');
  const {title,label,detail,main,more}=track==='intro'?intro(profile):track==='tree'?tree(profile):
    track==='scene'?scene(profile):course(profile,level);
  return <div className="feature-copy">
    <div className="cover-choices" role="group" aria-label="首页学习方向">
      {(Object.keys(tracks) as Track[]).map(id=>
        <button key={id} aria-pressed={track===id} onClick={()=>setTrack(id)}>{tracks[id]}</button>)}
    </div>
    <h1 lang="ja" key={track+level}><span>{title[0]}</span><span>{title[1]}<b>。</b></span></h1>
    {track==='path'&&<div className="cover-levels" role="group" aria-label="研习级别">
      {levels.map(l=><button key={l} aria-pressed={level===l} onClick={()=>setTrack(track,l)}>{l}</button>)}
    </div>}
    <p aria-live="polite"><strong>{label}</strong><span>{detail}</span></p>
    <div className="feature-buttons">
      <a className="primary-action" href={main[0]}>{main[1]}<ArrowRight/></a>
      <a className="text-link" href={more[0]}>{more[1]}<ChevronRight/></a>
    </div>
  </div>;
}
