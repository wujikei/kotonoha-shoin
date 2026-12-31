import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { Dialog } from '../components/ui/Dialog';
import { layers, regions, searchCity, type City, type Gazetteer } from './gazetteer';
import { archiveKeys, ledgers, categories, findLink, type Ledger, type Catalog } from './lookup';
import { resultLink, useIndex } from './useIndex';

type Section='cities'|'venues'|'field'|'points'|'postal'|'archive';
type ArchiveFilter=Ledger|'archive';
export type FindState={query:string;category:ArchiveFilter};
const tabs:{id:Section;name:string;label:string}[]=[
  {id:'cities',name:'市区町村',label:'京都、きょうと、Kyoto…'},
  {id:'field',name:'地方特写',label:'搜地名、人物、作家或文章内容'},
  {id:'archive',name:'人物风物',label:'作家、作品、祭礼、年份…'},
  {id:'postal',name:'町与邮编',label:'町名、假名、七位邮编…'},
  {id:'points',name:'地图地点',label:'富士山、京都駅、鸭川…'},
  {id:'venues',name:'街巷',label:'神楽坂、奈良 書店、札幌 电影院…'},
];

export function Directory({db,initial,select,close,recent,follow}:{db:Gazetteer;initial:Section;recent?:FindState;follow:(state:FindState)=>void;select:(city:City)=>void;close:()=>void}) {
  const [section,pick]=useState(initial);
  const [topic,filter]=useState<Catalog>('all');
  const [query,ask]=useState(initial==='archive'||initial==='field'?recent?.query??'':'');
  const [archive,search]=useState<ArchiveFilter>(recent?.category??'archive');
  const local=section==='archive';
  const finish=()=>local?follow({query,category:archive}):close();
  const [pref,open]=useState('');
  const [limit,more]=useState(48);
  const [attempt,repeat]=useState(0);
  const input=useRef<HTMLInputElement>(null);
  const term=query.trim();
  const towns=section==='cities';
  const stories=section==='field';
  const results=useMemo(()=>!towns?[]:term?searchCity(db,term):db.cities.filter(c=>c.pref===pref),[db,term,pref,towns]);
  const postal=section==='postal';
  const group=local?(term?archive:undefined):section==='venues'||postal?(term?section:undefined):
    stories?'field':!towns&&(term||topic!=='all')?topic:undefined;
  const answer=useIndex(db,group,term,limit,attempt);
  const count=towns?results.length:answer?.total;
  const change=(text:string)=>{ask(text);open('');more(48);};
  return <Dialog close={close} title="地名与风物志" className="place-directory">
    <div className="directory-tabs">{tabs.map(tab=><button type="button" key={tab.id}
      aria-pressed={section===tab.id} onClick={()=>{pick(tab.id);open('');more(48);input.current?.focus();}}>{tab.name}</button>)}</div>
    <div className="atlas-search"><Search/><input value={query} ref={input} type="search" aria-label="搜索地名" placeholder={tabs.find(t=>t.id===section)!.label}
      onChange={e=>change(e.target.value)} onKeyDown={e=>{
        if(e.key!=='Enter'||e.nativeEvent.isComposing)return;
        if(results.length)select(results[0]);
        else if(answer?.items.length){finish();window.location.hash=resultLink(answer.items[0]);}
      }}/></div>
    {section==='points'&&<div className="directory-categories">
      <button aria-pressed={topic==='all'} onClick={()=>{filter('all');more(48);}}>全部</button>
      {categories.map(k=><button key={k} aria-pressed={topic===k} onClick={()=>{filter(k);more(48);}}>{layers[k]}</button>)}
    </div>}
    {local&&<div className="directory-categories">
      <button aria-pressed={archive==='archive'} onClick={()=>{search('archive');more(48);}}>全部</button>
      {archiveKeys.map(k=><button key={k} aria-pressed={archive===k} onClick={()=>{search(k);more(48);}}>{ledgers[k]}</button>)}
    </div>}
    {towns&&!pref&&!term?<div className="atlas-regions">
      {regions.map(([name,l,h])=><div key={name}><h3>{name}</h3><div>{Object.values(db.prefs)
        .filter(p=>+p.id>=l&&+p.id<=h).sort((a,b)=>+a.id-+b.id)
        .map(p=><button onClick={()=>open(p.id)} key={p.id} lang="ja">{p.name}</button>)}</div></div>)}
    </div>:local&&!term?<div className="atlas-matches lookup-examples">
      <p>查找日文地方资料。地名和关键词之间留一个空格。</p>
      {({archive:['夏目漱石','東京 1923','ねぶた','ロケ地','花火大会','漫画家'],people:['俳優','歌手','松尾芭蕉','小説家','沖縄 作曲家'],
        works:['映画','アニメ','ヒロイン','大河ドラマ','ロケ地'],produce:['うどん','新潟 米','味噌','そば','漬物'],
        festivals:['七夕','神楽','盆踊り','パレード','雪まつり'],years:['1923','奈良 平安','大阪 鉄道','明治 学校','東海道新幹線']})[archive]
        .map(t=><button key={t} onClick={()=>change(t)}><Search/>{t}</button>)}
    </div>:postal&&!term?<div className="atlas-matches lookup-examples">
      <p>找一个町域，练习按日本的顺序写地址。可查居民区的邮编，不含企业专用号。</p>
      {['京都 中京区 相生町','〒907-1542','渋谷 神宮前','あさくさ','金沢 ひがし'].map(t=><button key={t} onClick={()=>change(t)}><Search/>{t}</button>)}
    </div>:section==='venues'&&!term?<div className="atlas-matches lookup-examples">
      <p>把地名和想去的地方分开写。也能用假名搜有读音的街区。</p>
      {['神楽坂','京都 菓子屋','大阪 ゲームセンター','札幌 电影院','鎌倉 書店','今治 灯台'].map(t=><button key={t} onClick={()=>change(t)}><Search/>{t}</button>)}
    </div>:section==='points'&&!group?<div className="atlas-matches lookup-examples">
      <p>跨地区查找收录的地点，也可以把县名和地名分开输入。</p>
      {['京都 鴨川','日本橋駅','富士山','松島','大坂城'].map(text=><button key={text} onClick={()=>change(text)}><Search/>{text}</button>)}
    </div>:<>
      <div className="directory-count">
        {pref||term?<button onClick={()=>change('')}><ArrowLeft/> {towns?'地区':'全部'}</button>:<span>{stories?'按都道府县排列':'全国'}</span>}
        {(local||stories)&&!!count&&<a className="plot-link" href={findLink(stories?'field':archive,term)} onClick={close}>在地图看分布 <ArrowRight/></a>}
        <span role="status">{pref?db.prefs[pref].name+' · ':''}{count===undefined?'正在查找…':count+(stories?' 篇':local?' 条':' 处')}</span>
      </div>
      <div className="atlas-matches" key={[term,pref,group].join('/')}>
        {section==='venues'&&<small className="source-note"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors · ODbL</a></small>}
        {local&&<small className="source-note">日语维基百科 · 关联索引 · CC BY-SA 4.0，点开查看版本与贡献者</small>}
        {answer?.failed&&<button onClick={()=>repeat(x=>x+1)}>部分索引未能加载，重试 <ArrowRight/></button>}
        {results.slice(0,limit).map(c=><button key={c.id} onClick={()=>select(c)}>
          <span lang="ja">{c.name}</span><small lang="ja">{c.kana}</small><em lang="ja">{db.prefs[c.pref].name}</em>
        </button>)}
        {answer?.items.map(item=>{
          const [layer,id,cid,title,reading,zip]=item;
          const city=db.byId.get(cid)!;
          return <a key={layer+cid+'-'+id} href={resultLink(item)} onClick={finish}>
            <span><b lang={stories?'zh-CN':'ja'}>{title}</b>
              {reading&&<small className={local?'lookup-context':undefined} lang="ja">{reading}</small>}
              <small lang="ja">{db.prefs[city.pref].name} ・ {city.name}</small>
            </span>
            {layer==='postal'?<em>〒{zip?.slice(0,3)}-{zip?.slice(3)}</em>:layer!=='field'&&<em>{{...layers,...ledgers}[layer]}</em>}<ArrowRight/>
          </a>;
        })}
        {count===0&&!answer?.failed&&<p>没有找到。试试地名的另一种写法，或换到{towns?'「地图地点」查车站和山河':'「市区町村」查现行地名'}。</p>}
        {count!==undefined&&count>limit&&<button type="button" className="atlas-switch" onClick={()=>more(n=>n+60)}>再看 {Math.min(count-limit,60)} 条</button>}
      </div>
    </>}
  </Dialog>;
}
