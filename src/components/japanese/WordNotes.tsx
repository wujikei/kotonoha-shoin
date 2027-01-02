import { useEffect, useState } from 'react';
import { Check, Plus, Volume2 } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { speakJapanese } from '../../lib/audio';
import { loadIndex, wordBucket } from '../../lib/lookup';

type Notes = {
  variant?: [string, [string, string][]];
  related?: [string, [string,string,string][]];
  pair?: [string,string,string][];
};
type Contrast = [string, [string,string,string,string,string][], string | null];

export function License() {
  return <a href="/lexicon/NOTICE.txt" target="_blank" rel="noreferrer" className="lexicon-credit">
    JMdict · EDRDG / 中文释义 Tomoshi (Y1Z)，含机器辅助译文 · CC BY-SA 4.0
  </a>;
}

export function WordNotes({ id }: { id: string }) {
  const [open, toggle] = useState(false);
  const [notes, update] = useState<Notes>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!open || notes) return;
    const abort = new AbortController();
    loadIndex<Record<string,Notes>>('notes-' + Number(id)%256,abort.signal).then(data => {
      if (!abort.signal.aborted) update(data[id]??{});
    }).catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => abort.abort();
  }, [id,open,notes]);
  if (notes && !Object.keys(notes).length)return <p className="lexicon-credit">这条词义暂时没有补充批注。</p>;
  return <details className="word-notes" onToggle={e => { setError(false); toggle(e.currentTarget.open); }}>
    <summary>展开用法与辨析</summary>
    {!notes && <p role="status">{error ? '没有打开批注，请收起后重试。' : '读取中…'}</p>}
    {notes?.variant && <>
      <h4>不同写法</h4><p>{notes.variant[0]}</p>
      {notes.variant[1].map(([word,note],i) => <p key={i}><b lang="ja">{word}</b>　{note}</p>)}
    </>}
    {notes?.pair && <>
      <h4>自动词和他动词</h4>
      {notes.pair.map(([vi,vt,note],i) => <p key={i}><b lang="ja">{vi} ／ {vt}</b><br />{note}</p>)}
    </>}
    {notes?.related && <>
      <h4>相近表达</h4><p>{notes.related[0]}</p>
      {notes.related[1].map(([word,reading,note],i) => <p key={i}>
        <b lang="ja">{word}（{reading}）</b>　{note}
      </p>)}
    </>}
  </details>;
}

export function ChineseIndex({ input, choose }: { input: string; choose: (s: string) => void }) {
  const { profile, enqueueCardToFSRS } = useStudy();
  const [keys,setKeys] = useState<string[]>([]);
  const [match, setMatch] = useState<{term:string; value?: Contrast}>();
  const [status, setStatus] = useState('');
  const term = input.trim();
  useEffect(() => {
    const controller = new AbortController();
    loadIndex<string[]>('cn',controller.signal).then(setKeys).catch(() => {
      if (!controller.signal.aborted) setStatus('中文索引未能打开。');
    });
    return () => controller.abort();
  },[]);
  const options = term ? keys.filter(k => k !== term && k.includes(term)).slice(0,10) :
    ['我','喜欢','今天','看','借','知道','开','下雨','先生','没关系','方便','学习'];
  useEffect(() => {
    if (!keys.includes(term)) return;
    const controller = new AbortController();
    loadIndex<Record<string,Contrast>>('cn-' + wordBucket(term)%128,controller.signal).then(data => {
      if (!controller.signal.aborted) setMatch({term,value:data[term]});
    }).catch(() => { if (!controller.signal.aborted) setMatch({term}); });
    return () => controller.abort();
  }, [keys,term]);
  const result = term === match?.term ? match.value : undefined;
  const notice = status || (keys.length && term && !keys.includes(term) ? '没有完全一致的词条，试试其他说法。' :
    term === match?.term && !result ? '辨析未能载入，请重试。' : '');
  return <div className="definitions">
    {!term && <p>想说「方便」，是交通便利，还是时间合适？输入一个中文词，比较日语说法。</p>}
    {notice && <p role="status">{notice}</p>}
    {result && <>
      <p className="compare-lead">{result[0]}</p>
      {result[1].map(([word,reading,note,register,example],i) => {
        const key = 'compare-' + term + '-' + word;
        const saved = !!profile.savedWords[key];
        return <div key={i} className="definition">
          <div><button lang="ja" onClick={() => speakJapanese(reading)}><b>{word}</b>{reading}<Volume2 /></button>
            <small>{register}</small>
            <button className="icon-button" aria-label={(saved ? '已加入复习 ' : '加入复习 ') + word} disabled={saved}
              onClick={() => enqueueCardToFSRS(key,{ word, reading, meaning:term + ' · ' + note, example:example || '', translation:'' })}>
              {saved ? <Check /> : <Plus />}
            </button>
          </div>
          <p>{note}</p>
          {example && <button lang="ja" className="text-link" onClick={() => speakJapanese(example)}>{example}<Volume2 /></button>}
        </div>;
      })}
      {result[2] && <p className="compare-pitfall">这种意思下不宜说「{result[2]}」。</p>}
    </>}
    <div className="choices">{options.map(k => <button key={k} onClick={() => choose(k)}>{k}</button>)}</div>
    <License />
  </div>;
}
