import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, Check, Languages, Maximize2, Minimize2, Plus, Square, Volume2, X } from 'lucide-react';
import { CURATED_LITERATURE, type LiteraryParagraph } from '../data/literatureCorpus';
import { READING_PASSAGES } from '../data/immersionData';
import cues from '../data/readingCues.json';
import { pictureStories } from '../data/ehon';
import { stories } from '../data/stories';
import { books, bookURL } from '../data/library';
import { alongURL, isNarrated } from '../data/lantern';
import { InteractiveText } from '../components/japanese/InteractiveText';
import { PitchAccentView } from '../components/japanese/PitchAccentView';
import { useStudy } from '../context/StudyContext';
import { spokenToken } from '../data/lines';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import type { MorphemeToken } from '../types';

const shortTexts = [...stories,...READING_PASSAGES];
const all = [...shortTexts, ...CURATED_LITERATURE];
type Selection = { token: MorphemeToken; p: number; i: number };

function StoryQuestion({ check }: { check: string[] }) {
  const [question, answer, b, c, reason] = check;
  const [picked, setPicked] = useState('');
  const [choices] = useState(() => {
    const items = [b,c];
    items.splice(Math.floor(Math.random()*3), 0, answer);
    return items;
  });
  return <div className="story-quiz">
    <h3>{question}</h3>
    <div className="choices">{choices.map(t => <button key={t} onClick={() => setPicked(t)} aria-pressed={t === picked}>{t}</button>)}</div>
    {picked && <p role="status">{picked === answer ? '答对了。' : '再读一遍。'}{reason}</p>}
  </div>;
}

function TextList({ section }: { section: string }) {
  const { profile } = useStudy();
  const data = section === 'guide' ? CURATED_LITERATURE : section === 'stories' ? shortTexts : all.filter(t => profile.favorites.includes(t.id));
  const [level, choose] = useState('');
  return <div className="study-list">
    {section === 'saved' && <h2>收藏的精读与短文</h2>}
    {section === 'stories' && <div className="choices">{['','N5','N4','N3','N2','N1'].map(l =>
      <button key={l} onClick={() => choose(l)} aria-pressed={level === l}>{l || '全部'}</button>)}</div>}
    {!data.length && <a href="#reading/stories" className="text-link">去挑一篇短文<ArrowRight /></a>}
    <div className="passage-cards">
      {data.filter(item => !level || item.jlpt === level).map(item => <a key={item.id}
        href={'#reading/' + ('authorJa' in item ? 'guide/' : 'stories/') + item.id}>
        <div className="print-window"><img alt="" src={item.image} loading="lazy" decoding="async" /></div>
        <small>{item.jlpt} · {'authorJa' in item ? item.authorJa.split(' ')[0] : item.channelZh} · 约 {item.readMinutes} 分钟{profile.passagesRead.includes(item.id) && ' · 已读'}</small>
        <h2 lang="ja">{item.titleJa}</h2>
        <p>{item.titleZh}</p>
      </a>)}
    </div>
  </div>;
}

export default function StudyText({ section, id }: { section: string; id?: string }) {
  const { profile, knownBases, enqueueCardToFSRS, toggleFavorite, setReaderPrefs, markPassageRead } = useStudy();
  const [translations, translate] = useState(true);
  const [annotations, annotate] = useState(true);
  const [modern, modernize] = useState(true);
  const [quiet, focus] = useState(false);
  const [slow, setSlow] = useState(false);
  const [mark, highlight] = useState(-1);
  const [playing, setPlaying] = useState<number | null>(null);
  const [selected, select] = useState<Selection | null>(null);
  const item = all.find(x => x.id === id);
  const picture = pictureStories.find(s=>s.id===id);
  const guide = CURATED_LITERATURE.find(x => x.id === id);
  const story = stories.find(x => x.id === id);
  const book = books.find(b => b.guide && b.guide === id);
  const index = shortTexts.findIndex(t => t.id === id);
  const next = index >= 0 ? shortTexts[index+1] : null;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        if (selected) select(null);
        else focus(false);
      }
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [selected]);
  if (!item) return <TextList section={section} />;
  const paragraphs: LiteraryParagraph[] = item.paragraphs.map(p => ({ annotations: [], ...p }));
  const done = profile.passagesRead.includes(item.id);
  const saved = profile.favorites.includes(item.id);
  const size = profile.readerSize;
  const token = selected?.token;
  const wordKey = token ? 'read-' + token.surface + '-' + token.reading : '';
  const isWordSaved = Boolean(profile.savedWords[wordKey]);
  const sentence = (n: number) => paragraphs[n].tokens.map(t => t.surface).join('');
  const listen = (n: number) => {
    if (playing === n) { stopJapaneseSpeech(); setPlaying(null); return; }
    stopJapaneseSpeech();
    setPlaying(n);
    const line = sentence(n);
    speakJapanese(line, {
      rate:slow ? 0.75 : 1, onEnd: () => setPlaying(null), onCancel: () => setPlaying(null),
      cues:{starts:cues[line as keyof typeof cues], mark:highlight},
    });
  };
  return <div className={'content-rail annotated ' + (quiet ? 'quiet' : '')}>
    <div className="read-bar">
      <a className="text-link" href={'#reading/' + section}><ArrowLeft />{guide ? '精读选段' : '分级短文'}</a>
      {picture && <a className="text-link" href={'#reading/book/'+picture.original}><BookOpen/>读绘本</a>}
      {book && <a className="text-link" href={bookURL(book)}><BookOpen />读全本</a>}
      <button className="icon-button" aria-label={saved ? '取消收藏' : '收藏本篇'} onClick={() => toggleFavorite(item.id)}>
        <Bookmark fill={saved ? 'currentColor' : 'none'} /></button>
      <button className="icon-button" aria-label={quiet ? '退出专注' : '专注阅读'} onClick={() => { focus(!quiet); select(null); }}>
        {quiet ? <Minimize2 /> : <Maximize2 />}</button>
    </div>
    {!quiet && <header className="annotated-head">
      <img src={item.image} alt="" />
      <div><small>{item.jlpt} · {'authorJa' in item ? item.authorJa : item.channelZh} · 约 {item.readMinutes} 分钟</small>
        <h1 lang="ja">{item.titleJa}</h1><h2>{item.titleZh}</h2>
        <p>{'curatorIntroZh' in item ? item.curatorIntroZh : item.culturalHeader}</p>
        {picture && <span>按明治绘本画面另写的浅白日语，不是原文转录。</span>}
        {book && <span>教学选段含省略或改写。完整原文见全本。</span>}
      </div>
    </header>}
    <div className="reading-options choices">
      {!quiet && <>
        <button aria-pressed={translations} onClick={() => translate(!translations)}><Languages />中文</button>
        {guide && <button aria-pressed={annotations} onClick={() => annotate(!annotations)}>批注</button>}
        {paragraphs.some(p => p.modernJa) && <button aria-pressed={modern} onClick={() => modernize(!modern)}>现代日语</button>}
      </>}
      <button aria-pressed={slow} onClick={() => setSlow(!slow)}>慢速</button>
      <button aria-pressed={profile.vertical} onClick={() => setReaderPrefs({vertical: !profile.vertical})}>竖排</button>
      <button aria-label="缩小字号" disabled={size <= 17} onClick={() => setReaderPrefs({readerSize:size-2})}>字−</button>
      <button aria-label="放大字号" disabled={size >= 31} onClick={() => setReaderPrefs({readerSize:size+2})}>字＋</button>
    </div>
    <div className="annotated-grid">
      <div className="study-lines" style={{ fontSize:size }}>
        {paragraphs.map((p,i) => <section key={i} className={playing === i ? 'speaking' : ''}>
          {picture && !quiet && <a className="text-link go-illustration" href={'#reading/book/'+picture.original+'/'+(i+picture.first)}>
            看绘本第 {i+picture.first} 幅 <ArrowRight /></a>}
          {p.speaker && <span>{p.speaker}　{p.registerNote}</span>}
          <div className="study-sentence">
            <button className="icon-button" aria-label={(playing === i ? '停止第' : '朗读第') + (i+1) + '段'} onClick={() => listen(i)}>
              {playing === i ? <Square /> : <Volume2 />}</button>
            <div lang="ja" className={profile.vertical ? 'vertical-block' : ''}>
              <InteractiveText tokens={p.tokens} furiganaMode={profile.furiganaMode} knownBases={knownBases}
                selectedIndex={playing === i ? mark : selected?.p === i ? selected.i : null} vertical={profile.vertical}
                onSelectToken={(token,j) => {
                  select({token, p:i, i:j}); setPlaying(null);
                  speakJapanese(spokenToken(token), { rate:slow ? 0.75 : 1 });
                }} className="token-text" />
            </div>
          </div>
          {!quiet && translations && <p className="translation">{p.translationZh}</p>}
          {!quiet && modern && p.modernJa && <p lang="ja" className="modern">現代語　{p.modernJa}</p>}
          {!quiet && annotations && p.annotations.length > 0 && <div className="annotation-notes">
            {p.annotations.map((a,j) => <p key={j}><b>{a.term}{a.reading && '（' + a.reading + '）'}</b>{a.note}</p>)}
          </div>}
        </section>)}
        {story && <StoryQuestion check={story.check} />}
      </div>
      {(!quiet || selected) && <aside className={'lexicon ' + (selected ? 'active' : '')}>
        {token && selected ? <>
          <div className="flex items-start justify-between gap-2">
            <h2 lang="ja">{token.surface}</h2><button className="icon-button" aria-label="关闭释义" onClick={() => select(null)}><X /></button>
          </div>
          <button className="text-link" onClick={() => speakJapanese(spokenToken(token))}><Volume2 />{token.reading}</button>
          {token.surface !== token.base && <p>原形　{token.base}</p>}
          <p>{token.meaning}</p>
          {token.pitch && <PitchAccentView pitch={token.pitch} compact />}
          {token.grammarNote && <p>{token.grammarNote}</p>}
          {token.conjugationChain?.map((part,j) => <p key={j}><b>{part.part} · {part.role}</b><br/>{part.detail}</p>)}
          <button className="button-outline" disabled={isWordSaved} onClick={() => enqueueCardToFSRS(wordKey, {
            word:token.surface, reading:token.reading || token.surface, meaning:token.meaning || token.pos,
            example:sentence(selected.p), translation:paragraphs[selected.p].translationZh,
          })}>{isWordSaved ? <><Check />已加入复习</> : <><Plus />加入复习</>}</button>
        </> : <>
          <h3>随文查词</h3><p>点日文中的词，听读音、看释义，也可以连同这句话一起加入复习。</p>
          {book && <a className="text-link" href={bookURL(book)}>打开全本<ArrowRight /></a>}
        </>}
      </aside>}
    </div>
    <div className="read-actions">
      <button disabled={done} className="button-outline" onClick={() => markPassageRead(item.id)}>
        <Check />{done ? '本篇已读' : '标为已读'}</button>
      {book && isNarrated(book.id) && <a href={alongURL(book.id)} className="text-link">逐句听完全本<ArrowRight/></a>}
      {book && <a href={bookURL(book)} className="primary-action">读全本<ArrowRight /></a>}
      {next && <a href={'#reading/stories/' + next.id} className="primary-action">下一篇<ArrowRight /></a>}
    </div>
  </div>;
}
