import { Component, lazy, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { BookOpen, Bookmark, Map as AtlasIcon, CheckCheck, House, Layers3, Sprout, Search, SlidersHorizontal } from 'lucide-react';
import { StudyProvider } from './context/StudyProvider';
import { useStudy } from './context/StudyContext';
import { VOCAB_DECK } from './data/vocabData';
import { getRoute, sections, studios, plate } from './data/navigation';
import { stopJapaneseSpeech } from './lib/audio';
import { Preferences } from './components/ui/Preferences';
import { GalleryTrigger, ThemeGallery } from './components/ui/ThemeGallery';
import { HomeView } from './views/HomeView';
import type { NavSection } from './types';

const loaders = {
  tree: () => import('./grove/Tree'),
  path: () => import('./grove/Path'),
  scene: () => import('./grove/Scene'),
  learn: () => import('./views/Lessons').then(m => ({ default: m.Lessons })),
  kana: () => import('./views/KanaStudio').then(m => ({ default: m.KanaStudio })),
  fsrs: () => import('./views/FSRSStudio').then(m => ({ default: m.FSRSStudio })),
  morphology: () => import('./views/MorphologyStudio').then(m => ({ default: m.MorphologyStudio })),
  kanji: () => import('./views/KanjiStudio').then(m => ({ default: m.KanjiStudio })),
  jlpt: () => import('./views/JLPTStudio').then(m => ({ default: m.JLPTStudio })),
  season: () => import('./views/Season'),
  atlas: () => import('./atlas/Atlas').then(m => ({ default: m.Atlas })),
  reading: () => import('./views/ReadingSalon').then(m => ({ default: m.ReadingSalon })),
  shadowing: () => import('./views/ShadowingStudio').then(m => ({ default: m.ShadowingStudio })),
  vault: () => import('./views/VaultStudio').then(m => ({ default: m.VaultStudio })),
  search: () => import('./components/ui/CommandPalette').then(m => ({ default: m.CommandPalette })),
};
const Tree = lazy(loaders.tree);
const Path = lazy(loaders.path);
const Scene = lazy(loaders.scene);
const Lessons = lazy(loaders.learn);
const Kana = lazy(loaders.kana);
const Review = lazy(loaders.fsrs);
const Morphology = lazy(loaders.morphology);
const Kanji = lazy(loaders.kanji);
const JLPT = lazy(loaders.jlpt);
const Season = lazy(loaders.season);
const Atlas = lazy(loaders.atlas);
const ReadingSalon = lazy(loaders.reading);
const Shadowing = lazy(loaders.shadowing);
const Vault = lazy(loaders.vault);
const SearchPanel = lazy(loaders.search);
const vocab = Object.fromEntries(VOCAB_DECK.map(v => [v.id, v.word]));
const mainLinks = ['home', 'learn', 'kana', 'practice', 'tree', 'reading', 'atlas', 'vault'] as const;
const mobile = [
  ['home', '首页', House], ['learn', '入门', Layers3], ['practice', '练习', CheckCheck], ['tree', '词树', Sprout],
  ['reading', '阅读', BookOpen], ['atlas', '风土', AtlasIcon], ['vault', '记录', Bookmark],
] as const;

declare function checkEdition(): Promise<void>;

class PageBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = {failed: false};

  static getDerivedStateFromError() { return {failed: true}; }

  componentDidCatch(error: Error) {
    if (/import|module|preload/i.test(error?.message)) void checkEdition();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="loading-paper" role="alert">
      <p>这一页暂时没能打开。</p>
      <button className="button-outline" onClick={()=>location.reload()}>重新打开这一页</button>
    </div>;
  }
}

function prefetch(section: NavSection | 'search') {
  if (section in loaders) loaders[section as keyof typeof loaders]().catch(() => {});
}

export function PracticeIndex() {
  const {profile} = useStudy();
  return <div className="content-rail section-pad">
    <header className="section-title"><h1>练习室</h1><span lang="ja">練習帳</span></header>
    <div className="studio-posters">
      {studios.map(s => <a key={s.id} href={'#' + s.id} onMouseEnter={() => prefetch(s.id)}>
        <div className="print-window"><img src={plate(profile.theme,s.id)} alt="" /></div>
        <div><h2>{s.title}</h2><p>{s.text}</p></div>
      </a>)}
    </div>
  </div>;
}

function View({ section, rest }: ReturnType<typeof getRoute>) {
  switch (section) {
    case 'home': return <HomeView />;
    case 'tree': return <Tree route={rest} />;
    case 'path': return <Path route={rest} />;
    case 'scene': return <Scene route={rest} />;
    case 'learn': return <Lessons route={rest} />;
    case 'practice': return <PracticeIndex />;
    case 'kana': return <Kana />;
    case 'fsrs': return <Review />;
    case 'morphology': return <Morphology />;
    case 'kanji': return <Kanji />;
    case 'jlpt': return <JLPT />;
    case 'season': return <Season route={rest} />;
    case 'atlas': return <Atlas route={rest} />;
    case 'reading': return <ReadingSalon route={rest} />;
    case 'shadowing': return <Shadowing />;
    case 'vault': return <Vault />;
  }
}

function SpeechNotice() {
  const [alert, show] = useState('');
  useEffect(() => {
    let timer = 0;
    const notify = (event:Event) => {
      show((event as CustomEvent<string>).detail || '未能播放录音，请检查网络或音频权限。');
      clearTimeout(timer);
      timer = window.setTimeout(() => show(''), 4000);
    };
    const clear = () => { clearTimeout(timer); show(''); };
    window.addEventListener('speech-unavailable', notify);
    window.addEventListener('speech-playing', clear);
    return () => {
      window.removeEventListener('speech-unavailable', notify);
      window.removeEventListener('speech-playing', clear);
      clearTimeout(timer);
    };
  }, []);
  return alert ? <div className="audio-alert" role="alert">{alert}</div> : null;
}

function Shell() {
  const [route, setRoute] = useState(()=>({...getRoute(),visit:0}));
  const { section, path } = route;
  const [panel, setPanel] = useState<'search' | 'settings' | 'gallery' | null>(null);
  const inStudio = studios.some(s => s.id === section);
  const current = section==='path' || section==='scene' ? 'tree' : section === 'season' ? 'atlas' : inStudio && section !== 'kana' ? 'practice' : section;
  const close = () => setPanel(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!document.querySelector('dialog[open]') || panel) setPanel(panel === 'search' ? null : 'search');
      }
    };
    const hash = () => { close(); const next=getRoute(); setRoute(prev=>({...next,visit:prev.visit+1})); };
    window.addEventListener('hashchange', hash);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('hashchange', hash);
      window.removeEventListener('keydown', onKey);
    };
  }, [panel]);

  const navigated = route.visit > 0;
  const page = section === 'atlas' || section === 'season' ? section : path+':'+route.visit;
  useLayoutEffect(() => {
    document.title = sections[section] + ' · 言の葉書院';
    if (navigated) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.querySelector('main')?.focus({ preventScroll: true });
    }
  }, [page, section, navigated]);
  useLayoutEffect(() => stopJapaneseSpeech, [route]);

  return <div className={'app-shell page-' + section}>
    <a href="#main" className="skip-nav" onClick={e => {
      e.preventDefault(); document.querySelector('main')?.focus();
    }}>跳到正文</a>
    <header className="masthead">
      <div className="content-rail top-row">
        <a className="wordmark" href="#home" aria-label="言の葉書院 · 首页">
          <span className="mark" lang="ja">言</span>
          <span lang="ja">言の葉<span className="dot">・</span>書院</span>
        </a>
        <nav className="main-nav" aria-label="主导航">
          {mainLinks.map(s => <a key={s} href={'#'+s} aria-current={current === s ? 'page' : undefined}
            onFocus={() => prefetch(s)} onMouseEnter={() => prefetch(s)}>{sections[s]}</a>)}
        </nav>
        <div className="top-actions">
          <GalleryTrigger open={()=>setPanel('gallery')} />
          <button className="icon-button" title="搜索（Ctrl + K）" aria-label="搜索"
            onMouseEnter={() => prefetch('search')} onClick={() => setPanel('search')}><Search /></button>
          <button className="icon-button" title="主题、注音与声音" aria-label="显示与声音"
            onClick={() => setPanel('settings')}><SlidersHorizontal /></button>
        </div>
      </div>
    </header>
    <main tabIndex={-1} id="main" key={page}>
      <PageBoundary><Suspense fallback={<div className="loading-paper" role="status">正在打开{sections[section]}…</div>}>
        <div className={inStudio || section === 'vault' ? 'content-rail studio-view section-pad' : 'route-body'}>
          {inStudio && <nav className="studio-nav" aria-label="练习室">
            {studios.map(s => <a key={s.id} href={'#' + s.id} aria-current={section === s.id ? 'page' : undefined}
              onMouseEnter={() => prefetch(s.id)}>{s.title}</a>)}
          </nav>}
          <View {...route} />
        </div>
      </Suspense></PageBoundary>
    </main>
    <footer className="content-rail site-foot">
      <a href="#home" lang="ja">言の葉・書院</a>
      <a href="#learn">课程目录</a><a href="#reading">阅读</a><a href="#vault/settings">记录与备份</a>
      <a href="https://github.com/Hajimi0721owo/HachiMic" target="_blank" rel="noreferrer">日语朗读：哈基米 · HachiMic（AI 合成）</a>
    </footer>
    <nav className="mobile-nav" aria-label="手机导航">
      {mobile.map(([s, label, Icon]) => <a key={s} href={'#'+s} onPointerDown={() => prefetch(s)}
        aria-current={(inStudio ? 'practice' : current) === s ? 'page' : undefined}>
        <Icon />{label}
      </a>)}
    </nav>
    <SpeechNotice />
    {panel === 'settings' && <Preferences close={close} gallery={()=>setPanel('gallery')} />}
    {panel === 'gallery' && <ThemeGallery close={close} />}
    {panel === 'search' && <PageBoundary><Suspense fallback={null}><SearchPanel close={close} /></Suspense></PageBoundary>}
  </div>;
}

export default function App() {
  return <StudyProvider vocabBaseMap={vocab}><Shell /></StudyProvider>;
}
