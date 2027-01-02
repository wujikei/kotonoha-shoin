import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Volume2, BookOpen, Bookmark, Check, LayoutGrid, List, Search, Headphones, Trash2, Upload, X } from 'lucide-react';
import { type Book, bookById, books, bookURL } from '../data/library';
import { alongURL, listeningBook, isNarrated } from '../data/lantern';
import { recitalFor } from '../data/recitals';
import { matchesBook, titleKana } from '../lib/bookSearch';
import { speakJapanese } from '../lib/audio';
import { useStudy } from '../context/StudyContext';
import { Dialog } from '../components/ui/Dialog';
import { useLocalCatalog, writeLocalBook } from '../lib/localBooks';
import '../styles/reading.css';

const ListeningShelf = lazy(() => import('./ListeningShelf'));
const Lantern = lazy(() => import('./Lantern'));
const Reader = lazy(() => import('./BookReader'));
const StudyText = lazy(() => import('./StudyText'));
const Sources = lazy(() => import('./Sources'));

const categories = [
  ['all', '全本书架'], ['listen','听书室'], ['stories','分级短文'], ['guide','精读选段'], ['saved','我的收藏'], ['local','本地藏书'],
];
const tones = ['#ebe4d1','#273c47','#d7bc76','#f4efe4','#963d2b','#bcc6b7'];

function BookJacket({ book, remove, suffix='' }: { book: Book; remove?: () => void; suffix?:string }) {
  const { profile, toggleFavorite } = useStudy();
  const saved = profile.favorites.includes(book.id);
  const entry = book.meta;
  const page = profile.bookPages[book.id];
  const read = profile.passagesRead.includes('book:' + book.id);
  const color = (book.local ? book.print : books.indexOf(book)) % tones.length;
  const reading=titleKana(book.id);
  const imprint = ['风土','古典','纪行','诗歌'].includes(book.genre) && book.title.length<10 ? 'slip'
    : ['中篇','随笔','戏剧'].includes(book.genre) ? 'band' : '';
  return <article className={book.local ? "book-entry owned" : "book-entry"}>
    <a href={bookURL(book)+suffix} className="book-main">
      {book.genre==='绘本' ? <div className="jacket block-print" aria-hidden="true" data-cover={book.id}>
        <img src={'/facsimile/'+book.id+'/001.jpg'} loading="lazy" decoding="async" alt="" />
      </div> : <div aria-hidden="true" className={'jacket '+imprint} style={{ backgroundColor: tones[color], color: [1,4].includes(color) ? '#fff9ee' : '#23211e' }}>
        <div><span lang="ja">{book.author.split(/[／・]/)[0]}</span><strong lang="ja">{book.title}</strong></div>
        <img alt="" src={'/prints/' + book.print + '.jpg'} loading="lazy" decoding="async" />
      </div>}
      <div className="book-details">
        <h2 lang="ja">{book.title}</h2>
        <p lang="ja">{book.author}</p>
        <span>{book.genre}　{entry.chars ? entry.chars.toLocaleString() + ' 字' : (book.scan?.year ? book.scan.year + ' 年' : '江户') + ' · ' + entry.pages + ' 幅'}</span>
        <p className="book-focus">{book.focus}</p>
      </div>
    </a>
    <button className="save-book icon-button" aria-label={(saved ? '取消收藏' : '收藏') + book.title}
      aria-pressed={saved} onClick={() => toggleFavorite(book.id)}>
      <Bookmark fill={saved ? 'currentColor' : 'none'} />
    </button>
    <div className="book-tools">
      {reading && <button className="title-sound" aria-label={'读书名：'+book.title+'，'+reading} onClick={()=>speakJapanese(reading)}>
        <Volume2/><span lang="ja">{reading}</span></button>}
      {remove && <button className="remove-local text-link" aria-label={'移除《'+book.title+'》'} onClick={remove}><Trash2 />移除</button>}
      {isNarrated(book.id) && <a href={alongURL(book.id)}><Headphones/>全本伴读</a>}
      {!book.local && recitalFor(book.id) && <a href={bookURL(book)+suffix}><Headphones/>全本朗读</a>}
      {book.guide && <a href={'#reading/guide/' + book.guide}>精读选段</a>}
      {(page !== undefined || read) && <a href={bookURL(book)+suffix}>{read ? <><Check />已读完</> : '第 ' + (page + 1) + ' 页'}</a>}
    </div>
  </article>;
}

function LocalShelf({catalog}:{catalog:ReturnType<typeof useLocalCatalog>}) {
  const {forgetLocalBook} = useStudy();
  const input = useRef<HTMLInputElement>(null);
  const [pending,setPending] = useState<Book>();
  const [busy,setBusy] = useState(false);
  const [message,tell] = useState('');
  const [recent,setRecent] = useState<Book>();
  const [drag,hover] = useState(false);
  async function add(file?:File) {
    if (!file || busy) return;
    setBusy(true);
    tell('正在编排书页…');
    setRecent(undefined);
    try {
      const {importBook} = await import('../lib/importBook');
      const {book,seen} = await importBook(file);
      tell((seen?'书架上已有':'已加入')+'《'+book.title+'》');
      setRecent(book);
    } catch (error) {
      tell(error instanceof DOMException ? '写入失败，请检查本机存储权限和可用空间。'
        : error instanceof Error ? error.message : '导入失败，请检查文件。');
    } finally { setBusy(false); }
  }
  return <>
    <div className={'import-book'+(drag?' dragging':'')} onDragOver={e=>{e.preventDefault();hover(true);}}
      onDragLeave={()=>hover(false)} onDrop={e=>{e.preventDefault();hover(false);add(e.dataTransfer.files[0]);}}>
      <div>
        <h2>把自己的书放上书架</h2>
        <p>拖入一本有文字的 EPUB 或 TXT。保留正文与注音，不导入插图和原排版。</p>
        <p>只保存在本机，学习备份不含电子书。请保留原文件。</p>
      </div>
      <input ref={input} aria-label="本地书文件" hidden type="file" accept=".epub,.txt" onChange={e=>{
        add(e.target.files?.[0]); e.target.value='';
      }}/>
      <button className="primary-action" onClick={()=>input.current?.click()} disabled={busy||catalog.status!=='ready'}><Upload/>选择文件</button>
    </div>
    {catalog.status === 'error' ? <p role="alert">暂时不能在本机存储书籍。仍可阅读站内全本。</p>
      : <p className="import-notice" role="status">{message}{recent && <a className="text-link" href={bookURL(recent)}>打开阅读<ArrowRight /></a>}</p>}
    <div className="shelf-books">
      {catalog.books.map(book=><BookJacket key={book.id} book={book} remove={()=>setPending(book)} />)}
    </div>
    {pending && <Dialog title="移除本地藏书？" close={()=>setPending(undefined)}>
      <div className="reader-panel">
        <p>将移除本机书架上的《{pending.title}》、阅读进度和书签。原文件与摘录的词卡保留。</p>
        <div className="button-row">
          <button className="button-outline" onClick={()=>setPending(undefined)}>取消</button>
          <button className="primary-action" disabled={busy} onClick={async ()=>{
            setBusy(true);
            try {
              await writeLocalBook(pending);
              forgetLocalBook(pending.id);
              setRecent(undefined);
              tell('已移除《'+pending.title+'》。');
            } catch { tell('移除失败，未能保存更改。'); }
            finally { setPending(undefined); setBusy(false); }
          }}>确认移除</button>
        </div>
      </div>
    </Dialog>}
  </>;
}

const genres=['全部','童话','绘本','短篇','中篇','长篇','诗歌','随笔','古典','纪行','风土','连作','戏剧'];
const batchSize=20;
function Shelf({ saved, local, route }: { saved:boolean; local:Book[]; route:string[] }) {
  const { profile } = useStudy();
  const [query, search] = useState(route[4]??'');
  const [genre, choose] = useState(route[0]==='prints'?'绘本':genres.includes(route[1])?route[1]:'全部');
  const [list, setList] = useState(route[3]==='list');
  const [shelf,turn]=useState(Number(route[2])||1);
  const filters=useRef<HTMLDivElement>(null);
  const listening = listeningBook(profile.lastBook);
  const resume = bookById(listening??profile.lastBook) ?? local.find(b=>b.id===profile.lastBook);
  const catalog = saved ? [...books,...local] : books;
  const selected = catalog.filter(b => (!saved || profile.favorites.includes(b.id)) &&
    (genre === '全部' || b.genre === genre) && matchesBook(b,query));
  const total=Math.ceil(selected.length/batchSize);
  const n=Number.isInteger(shelf)?Math.max(1,Math.min(total,shelf)):1;
  const first=(n-1)*batchSize;
  const visible=selected.slice(first,first+batchSize);
  const tab=saved?'saved':'all';
  const path= n===1 && !query && !list && genre==='全部' ? (saved?'saved':'')
    : !saved && n===1 && !query && !list && genre==='绘本'?'prints'
    : [tab,genre,n,list?'list':'covers',query].map(x=>encodeURIComponent(x)).join('/');
  const suffix=path?'/shelf/'+path:'';
  useEffect(()=>{
    history.replaceState(history.state,'',path?'#reading/'+path:'#reading');
  },[path]);
  const flip=(to:number)=>{
    turn(to);
    filters.current?.scrollIntoView({block:'start'});
    filters.current?.focus({preventScroll:true});
  };
  return <>
    {!saved && resume && <a className="resume-book" href={listening?alongURL(listening):bookURL(resume)+suffix}>
      <BookOpen /><span>上次读到</span><strong lang="ja">{resume.title}</strong>
      <span>{listening?'伴读 · 第 '+((profile.bookPages[profile.lastBook]??0)+1)+' 句':'第 '+((profile.bookPages[resume.id]??0)+1)+' / '+resume.meta.pages+' 页'}</span>
      <b>继续阅读<ArrowRight /></b>
    </a>}
    <div className="shelf-filter" ref={filters} tabIndex={-1}>
      <div className="choices">{genres.map(g =>
        <button key={g} aria-pressed={g === genre} onClick={() => {choose(g);turn(1);}}>{g}</button>)}</div>
      <div className="filter-controls">
        <label className="search-field"><Search /><input type="search" placeholder="书名、作者、假名或中文"
          aria-label="搜索书架" value={query} onChange={e => {search(e.target.value);turn(1);}} /></label>
        <button className="icon-button" aria-label="书封视图" aria-pressed={!list} onClick={() => setList(false)}><LayoutGrid /></button>
        <button className="icon-button" aria-label="列表视图" aria-pressed={list} onClick={() => setList(true)}><List /></button>
      </div>
    </div>
    {genre==='绘本' && <p className="woodcut-note">从江户的 <a className="text-link" href={'#reading/book/jiguchi'+suffix}>《ぢぐち》</a> 认草字，或选一本明治绘本看图读句。原册从右向左翻。<br/>街道版画另见 <a className="text-link" href="#atlas/road/R001">东海道五十三次</a> 和 <a className="text-link" href="#atlas/road/R002">木曾街道六十九次</a>。</p>}
    {!!selected.length && <div className="stock-count">
      <span role="status">{total>1 ? (first+1)+'–'+(first+visible.length)+' / ' : ''}{selected.length} 册</span>
      {total>1 && <div>
        <button aria-label="上一排书架" disabled={n<=1} onClick={()=>flip(n-1)}><ArrowLeft/></button>
        <button aria-label="下一排书架" disabled={n>=total} onClick={()=>flip(n+1)}><ArrowRight/></button>
      </div>}
    </div>}
    {selected.length ? <>
      <div className={'shelf-books ' + (list ? 'as-list' : '')}>
        {visible.map(book => <BookJacket key={book.id} book={book} suffix={suffix} />)}
      </div>
      {total>1 && <nav className="shelf-pages" aria-label="书架分页">
        <button disabled={n<=1} onClick={()=>flip(n-1)} aria-label="书架上一页"><ArrowLeft/></button>
        {Array.from({length:total},(_,i)=><button aria-current={i+1===n?'page':undefined}
          onClick={()=>flip(i+1)} key={i}>{i+1}</button>)}
        <button disabled={n>=total} onClick={()=>flip(n+1)} aria-label="书架下一页"><ArrowRight/></button>
      </nav>}
    </> : <div className="empty-shelf">
      {saved && !catalog.some(b => profile.favorites.includes(b.id))
        ? <><p>点书名旁的书签就能收藏全本。精读与短文可在下方单独收藏。</p><a className="button-outline" href="#reading">去全本书架</a></>
        : <><p>没有符合的书。</p><button className="button-outline" onClick={() => { choose('全部'); search('');turn(1); }}><X />清除筛选</button></>}
    </div>}
  </>;
}

export function ReadingSalon({ route }: { route: string[] }) {
  const {profile} = useStudy();
  const [resume]=useState(profile.lastBook);
  const fromHome=route[0]==='continue';
  const along=resume?listeningBook(resume):'tebukuro';
  const [section,id]=fromHome?(along?['along',along]:['book',resume]):route;
  useLayoutEffect(()=>{
    if(fromHome)history.replaceState(null,'',along?alongURL(along):'#reading/book/'+encodeURIComponent(resume));
  },[fromHome,along,resume]);
  const active = section==='sources'||categories.some(([key]) => key === section) ? section : 'all';
  const isLocal = section === 'book' && id?.startsWith('local-');
  const local = useLocalCatalog(isLocal || active==='local' || active==='saved' || profile.lastBook.startsWith('local-'));
  const book = bookById(id) ?? local.books.find(b=>b.id===id);
  if (isLocal && !book) return local.status==='loading' ? <p className="loading-paper">正在打开本地书籍…</p> :
    <div className="empty-shelf"><p>本机书架没有这本书。可重新导入原文件来接续进度。</p>
      <a className="button-outline" href="#reading/local">打开本地藏书</a></div>;
  if (section==='along' && isNarrated(id)) return <Lantern key={id} id={id} target={Number(route[2])} fromTree={route[3]==='tree'}/>;
  if (section === 'book' && book) return <Reader key={book.id} book={book} targetPage={Number(route[2])}
    back={route[2]==='shelf'?'#reading/'+route.slice(3).map(encodeURIComponent).join('/'):undefined}
    fromTree={route[3]==='tree'?Number(route[4]):undefined}
    fromAlong={route[3]==='along'?Number(route[4]):undefined}
    origin={route[3]==='atlas' && /^\d{5}$/.test(route[4]) ? {city:route[4],trail:/^[a-z-]+$/.test(route[5]??'')?route[5]:undefined} : undefined} />;
  if (id && (active === 'guide' || active === 'stories')) return <StudyText section={active} id={id} />;
  return <div className="content-rail section-pad library">
    <header className="section-title"><h1>藏书阁</h1><span lang="ja">文庫</span>
      <div className="library-shortcuts">
        <a className="text-link" href="#reading/stories/window"><span>初次阅读 · </span>从三句开始<ArrowRight /></a>
        <a className="text-link" aria-current={active==='sources'?'page':undefined} href="#reading/sources">书单与资源<ArrowRight /></a>
      </div>
    </header>
    <nav className="library-tabs" aria-label="阅读栏目">
      {categories.map(([key,title]) => <a key={key} aria-current={active === key ? 'page' : undefined}
        href={key === 'all' ? '#reading' : '#reading/' + key}>{title}{key === 'all' && <span>{books.length}</span>}</a>)}
    </nav>
    {(active === 'all' || active === 'saved') && <Shelf saved={active === 'saved'} local={local.books} route={route} />}
    {active==='local' && <LocalShelf catalog={local}/>}
    <Suspense fallback={<div className="loading-paper">正在取书…</div>}>
      {active === 'listen' && <ListeningShelf />}
      {active === 'sources' && <Sources />}
      {['guide','stories','saved'].includes(active) && <StudyText section={active} />}
    </Suspense>
  </div>;
}
