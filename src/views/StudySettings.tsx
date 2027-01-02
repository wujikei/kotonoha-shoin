import { pocket, native, snapshot, subscribe, collectVolumes, pauseDownloads, type Volume } from '../lib/pocket';
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Download, Play, RotateCcw, Upload } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { noteCount, sceneCount } from '../grove/theatre/stage';
import { readProfile, localDate } from '../lib/profile';
import { mergeProfile } from '../lib/mergeProfile';
import { BEZIER_PRESETS } from '../lib/easing';
import { Dialog } from '../components/ui/Dialog';
import type { StudyProfile } from '../types';

function MotionSettings() {
  const { profile:p, setBezier } = useStudy();
  const [x1,y1,x2,y2] = p.customBezier;
  const [reverse,move] = useState(false);
  return <details className="timing">
    <summary>自定义页面动效</summary>
    <p>曲线控制内容出现的速度。设备开启“减少动态效果”时，以设备偏好为准。</p>
    <div className="choices">
      {Object.values(BEZIER_PRESETS).map(b=><button key={b.name} aria-pressed={p.bezierPreset===b.name}
        onClick={()=>{setBezier([b.x1,b.y1,b.x2,b.y2],b.name);move(!reverse);}}>{b.labelJa.split('・')[0]}</button>)}
    </div>
    <div className="easing-grid">
      <svg aria-label="时间与位移曲线" role="img" viewBox="-8 -26 116 152">
        <path stroke="var(--border-strong)" fill="none" d="M0 0H100V100H0Z M0 100L100 0"/>
        <path stroke="var(--ink-muted)" fill="none" strokeDasharray="3 3"
          d={'M0 100L'+100*x1+' '+(100-100*y1)+' M100 0L'+100*x2+' '+(100-100*y2)}/>
        <path stroke="var(--accent-primary)" fill="none" strokeWidth="2.3"
          d={'M0 100C'+100*x1+' '+(100-100*y1)+' '+100*x2+' '+(100-100*y2)+' 100 0'}/>
        <circle fill="currentColor" cx={100*x1} cy={100-100*y1} r={3.5}/>
        <circle fill="currentColor" cx={100*x2} cy={100-100*y2} r={3.5}/>
      </svg>
      <div>{['起点 X','起点 Y','终点 X','终点 Y'].map((name,i)=><label key={i}>{name}
        <input type="range" min={i%2 ? -0.2:0} max={i%2 ? 1.2:1} step={.01} value={p.customBezier[i]} onChange={e=>{
          const points:StudyProfile['customBezier']=[...p.customBezier];
          points[i]=Number(e.target.value); setBezier(points,'custom');
        }}/><output>{p.customBezier[i].toFixed(2)}</output>
      </label>)}</div>
    </div>
    <div className="timing-track"><i style={{left:reverse?'100%':'0%'}}/></div>
    <button className="text-link" onClick={()=>move(!reverse)}><Play/>试播</button>
  </details>;
}

function Summary({ p }: { p:StudyProfile }) {
  return <p>{p.lessons.length} 课　·　{Object.keys(p.fsrsCards).length} 个词　·　{p.passagesRead.length} 篇读物　·　{p.stampedDates.length} 天打卡</p>;
}

function counts(p: StudyProfile) {
  return [
    ['完成课程', p.lessons.length],
    ['掌握假名', p.kanaMastered.length],
    ['复习卡', Object.keys(p.fsrsCards).length],
    ['形近字组', p.contrastSets.length],
    ['读完篇目', p.passagesRead.length],
    ['收藏图书', p.favorites.length],
    ['收藏地点', p.atlasPins.length],
    ['书签', Object.values(p.bookmarks).reduce((n, pages) => n + pages.length, 0)],
    ['风土听读', p.atlasLines.length],
    ['城市接话', p.atlasReplies.length],
    ['听后拼句', p.atlasVoices.length],
    ['课外一句', p.echoes.length],
    ['词树', Object.keys(p.groves).length],
    ['进阶研习', Object.keys(p.traces).filter(k=>k.startsWith('path-')||k.startsWith('read-')).length],
    ['考级练习', Object.keys(p.traces).filter(k=>k.startsWith('exam-')&&p.traces[k].answer).length],
    ['分级词课', Object.keys(p.traces).filter(k=>k.startsWith('term-')).length],
    ['情境听说', sceneCount(Object.keys(p.traces))],
    ['手记', noteCount(p.traces)],
    ['打卡天数', p.stampedDates.length],
  ] as const;
}

function Comparison({ current, file, merged, merge }: {
  current:StudyProfile; file:StudyProfile; merged:StudyProfile; merge:boolean;
}) {
  const a = counts(current), b = counts(file), c = counts(merged);
  const losses = c.map(([,n],i)=>n-b[i][1]);
  const result = merge ? merged : file;
  return <>
    <table aria-label="学习记录对照">
      <thead><tr><th scope="col">项目</th><th scope="col">本机</th><th scope="col">备份</th>
        <th scope="col">{merge?'合并后':'替换后'}</th></tr></thead>
      <tbody>{(merge?c:b).map(([name,n], i) => (i<3 || a[i][1] || b[i][1]) ?
        <tr key={name}>
          <th scope="row">{name}</th><td>{a[i][1]}</td><td>{b[i][1]}</td>
          <td data-loss={!merge && losses[i]>0}>{n}{!merge && losses[i]>0 && <small>失去 {losses[i]}</small>}</td>
        </tr>:null)}</tbody>
    </table>
    <p aria-live="polite">接着学第 {result.currentLesson} 课 · {merge?
      '保留本机的装帧与偏好。书签、收藏和学习记录合在一起，重复的只算一次。':
      '备份将替换本机的记录和偏好。'}</p>
    {!merge && losses.some(n=>n>0) && <p>表中另标了仅在本机、替换后会丢失的条目数。</p>}
    {merge && <details><summary>同一条记录，保留哪份？</summary>
      <p>同一课、同一本书取较后的步骤和页码，听辨取最高分。复习卡沿用最后一次复习的安排，错题按最近一次答错及之后的作答保留。积分、练习次数与今日时长取较大值，不相加。同一棵词树采用最近一次保存的版本；同一情境保留较新的作答与手记。此前移除的收藏若仍在备份中，会重新出现。</p>
    </details>}
  </>;
}

function Backup() {
  const { profile, exportProfileJSON, importProfileJSON, resetProfile } = useStudy();
  const [raw,write] = useState('');
  const [preview,prepare] = useState<StudyProfile | 'clear' | null>(null);
  const [message,tell] = useState('');
  const [before,keep] = useState('');
  const [merge, setMerge] = useState(true);
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const merged = preview && preview !== 'clear' ? mergeProfile(profile, preview) : null;
  function download() {
    const filename = '言の葉・学习记录-' + localDate() + '.json';
    if (pocket) return native('backup',{filename,json:exportProfileJSON()});
    const url = URL.createObjectURL(new Blob([exportProfileJSON()],{type:'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function read(value: string) {
    try { prepare(readProfile(value)); setMerge(true); setError(''); tell(''); }
    catch { tell('这份记录的格式不完整，请选择从书院导出的 JSON 文件。当前记录没有改动。'); }
  }
  function apply() {
    const previous = exportProfileJSON();
    if (preview === 'clear') { resetProfile(); tell('已重置本机学习记录。'); }
    else if (merged && importProfileJSON(JSON.stringify(merge ? merged : preview))) {
      write('');
      tell(merge ? '已合并学习记录。' : '已恢复备份。');
    } else {
      setError('无法保存这份记录。本机记录没有改动，请检查可用空间。');
      return;
    }
    keep(previous);
    prepare(null);
  }
  return <section className="backup">
    <h2>备份与迁移</h2>
    <p>{pocket?'记录保存在这部手机。换机、卸载或清除应用数据前，先导出一份。':'记录保存在当前浏览器。更换设备、浏览器或清除网站数据前，先导出一份。'}备份包含进度、词本、书签和偏好，不含录音或导入的电子书。重新导入同一文件可接续书签。</p>
    <div className="button-row">
      <button className="primary-action" onClick={download}><Download/>导出记录</button>
      <button className="button-outline" onClick={()=>picker.current?.click()}><Upload/>导入备份</button>
    </div>
    <input type="file" hidden ref={picker} accept=".json,application/json" aria-label="选择备份文件" onChange={async e=>{
      const file=e.currentTarget.files?.[0];
      e.currentTarget.value='';
      if (file) {
        try { read(await file.text()); }
        catch { tell('无法打开文件，请重新选择。'); }
      }
    }}/>
    <details><summary>粘贴 JSON 恢复</summary>
      <textarea placeholder="粘贴导出的记录" aria-label="备份文本" spellCheck={false} value={raw} onChange={e=>write(e.target.value)}/>
      <button className="text-link" disabled={!raw.trim()} onClick={()=>read(raw)}>预览记录</button>
    </details>
    <button className="text-link clear-record" onClick={()=>prepare('clear')}>重置本机记录</button>
    <div role="status">{message}{before && <button className="text-link" onClick={()=>{
      if (importProfileJSON(before)) {tell('已恢复操作前的记录。');keep('');}
      else tell('本机无法保存，未能撤销。');
    }}><RotateCcw/>撤销</button>}</div>
    {preview && <Dialog title={preview==='clear'?'重置学习记录？':'导入学习记录'} close={()=>prepare(null)}>
      <div className="backup-check">
        {preview==='clear'?<><strong>当前记录</strong><Summary p={profile}/>
          <p>学习进度、词本、词树、手记、收藏、书签与偏好都将清空，导入的电子书保留。可以先导出备份。</p></>:merged && <>
          <div className="choices">
            <button aria-pressed={merge} onClick={()=>setMerge(true)}>合并进度</button>
            <button aria-pressed={!merge} onClick={()=>setMerge(false)}>整份替换</button>
          </div>
          <Comparison current={profile} file={preview} merged={merged} merge={merge}/>
          {error && <p role="alert">{error}</p>}
        </>}
        <div className="button-row"><button className="text-link" onClick={download}>先导出当前记录</button>
          <button className="button-outline" onClick={()=>prepare(null)}>取消</button>
          <button className="primary-action" onClick={apply}>{preview==='clear'?'确认重置':merge?'确认合并':'确认替换'}</button></div>
      </div>
    </Dialog>}
  </section>;
}

function volumeSize(bytes:number) {
  return bytes>=1e9?(bytes/1e9).toFixed(2)+' GB':(bytes/1e6).toFixed(1)+' MB';
}

function Collect({list,title,disabled}:{list:Volume[];title:string;disabled:boolean}){
  const needed=list.filter(v=>!v.ready);
  if (needed.length<2) return null;
  const size=needed.reduce((s,v)=>s+v.bytes-(v.received??0),0);
  return <div className="collect-volumes">
    <div><b>还差 {needed.length} 卷</b><small>{size?'还需下载 '+volumeSize(size):'文件已接收，待校验'}</small></div>
    <button className="text-link" aria-label={'补齐'+title} onClick={()=>collectVolumes(needed)} disabled={disabled}>
      <Download/>补齐{title}
    </button>
  </div>;
}

function PocketLibrary() {
  const {packs,busy,message,active,received,batch}=useSyncExternalStore(subscribe,snapshot);
  const current=packs.find(v=>v.key===active);
  const progress=current && Math.floor(received/current.bytes*100);
  const groups = [
    {title:'词典语音', audio:true, packs:packs.filter(v=>v.key.startsWith('dict-'))},
    {title:'童话原声', audio:true, packs:packs.filter(v=>v.key.startsWith('tales-'))},
    {title:'书房', packs:packs.filter(v=>v.key.startsWith('bunsho'))},
    {title:'地图与图版', packs:packs.filter(v=>!v.key.startsWith('bunsho')&&!v.key.startsWith('dict-')&&!v.key.startsWith('tales-'))},
  ];
  return <section className="pocket-shelf">
    <h2>离线馆藏</h2>
    <p>课程、五十音、情境听说、地图地名和分级词汇已配音。扩展词典可联网点听，断网前按首个假名下载即可。</p>
    <p>《手袋を買いに》《やまなし》《ごん狐》《桃太郎》随书附音。其余童话可联网听，也可按卷装入。</p>
    <p>可以单卷下载，也可以按顺序补齐语音卷。随时暂停，下次会接着未完成的部分。已有 ZIP 可多选，不用解压。</p>
    <button className="button-outline" disabled={busy} onClick={()=>native('volumes')}><Upload/>从文件装入馆藏包</button>
    <output>{message || (current && (progress===100 ? '正在校验「'+current.title+'」…' : '正在下载「'+current.title+'」'))}</output>
    {batch.length>0&&current&&<div className="collect-volumes collecting">
      <div><b>{current.title}</b><small>本卷 {progress}% · 含本卷还剩 {batch.length} 卷</small></div>
      <button className="text-link" onClick={pauseDownloads}>暂停全部</button>
    </div>}
    {groups.map(group=>group.packs.length>0&&<details key={group.title} open={group.title==='词典语音'}>
      <summary>{group.title} <small>已装入 {group.packs.filter(v=>v.ready).length} / {group.packs.length}</small></summary>
      {group.audio && !group.packs.some(v=>v===current) &&
        <Collect list={group.packs} title={group.title} disabled={busy}/>}
      <ul>{group.packs.map(v=><li key={v.key}>
      <div>
        <b>{v.title}</b><span>{v.detail}</span>
        <small>{current===v ? (received/1e6).toFixed(1)+' / ' : v.file+' · '}{(v.bytes/1e6).toFixed(1)} MB</small>
        {current===v && <progress value={received} max={v.bytes} aria-label={'下载'+v.title}/>}
      </div>
      {v.ready?<button className="text-link" disabled={busy} onClick={()=>native('remove',{key:v.key})}
        aria-label={'移除'+v.title}>已装入 · 移除</button>
      :current===v?<button className="text-link" onClick={pauseDownloads} disabled={progress===100}>
        {progress===100?'校验中':progress+'% · 暂停'}</button>
      :<div className="volume-action">
        <button className="text-link" disabled={busy} onClick={()=>collectVolumes([v])}
          aria-label={(v.received?'继续下载':'下载')+v.title}><Download/>{v.received?'继续 '+Math.floor(v.received/v.bytes*100)+'%':'下载'}</button>
        {!!v.received && <button className="text-link" disabled={busy} aria-label={'清除'+v.title+'未完成的下载'}
          onClick={()=>native('discard',{key:v.key})}>清除暂存</button>}
      </div>}
      </li>)}</ul>
    </details>)}
  </section>;
}

export default function StudySettings({children}:{children:ReactNode}) {
  const {profile:p,setDailyGoalMinutes} = useStudy();
  return <div className="settings-rail">
    <div>
      <section className="goal-picker">
        <h2>每天学多久？</h2>
        <p>当前目标 {p.dailyGoalMinutes} 分钟。{pocket?'切到后台':'离开标签页'}，或超过两分钟没有操作，计时暂停。</p>
        <div className="choices">{[5,10,15,20,30,45,60].map(n=><button key={n} aria-pressed={n===p.dailyGoalMinutes}
          onClick={()=>setDailyGoalMinutes(n)}>{n} 分</button>)}</div>
      </section>
      {pocket&&<PocketLibrary/>}
      <Backup/>
      <MotionSettings/>
    </div>
    {children}
  </div>;
}
