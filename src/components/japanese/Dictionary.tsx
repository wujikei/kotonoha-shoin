import { useEffect, useState } from 'react';
import { Check, Plus, Sprout, Volume2 } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { speakJapanese } from '../../lib/audio';
import { License, WordNotes } from './WordNotes';
import { type Definition, lookUp } from '../../lib/lookup';

type DictionaryProps = {
  query: string; scan?: boolean; sentence?: string; compact?: boolean; quiet?:boolean;
};

export function Dictionary(props: DictionaryProps) {
  return <Results key={[props.scan, props.quiet, props.query].join(':')} {...props} />;
}

function Results({ query, scan = false, sentence = '', compact = false, quiet = false }: DictionaryProps) {
  const { profile, enqueueCardToFSRS } = useStudy();
  const [items, update] = useState<Definition[]>([]);
  const [status, setStatus] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if(!quiet)setStatus('正在查词…');
      lookUp(query,scan,controller.signal).then(matches => {
        if (controller.signal.aborted) return;
        update(matches);
        setStatus(matches.length || quiet ? '' : '未找到。试试更短的片段或词典原形。');
      }).catch(() => { if (!controller.signal.aborted) setStatus('本地词典未能载入，请重新查询。'); });
    }, scan ? 0 : 140);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, scan, quiet]);
  return <div className="definitions">
    {status && <p role="status">{status}</p>}
    {items.slice(0,compact ? 3 : items.length).map(([id,word,reading,meaning,level,hasNotes]) => {
      const key = 'dict-' + id;
      const saved = !!profile.savedWords[key];
      return <div className="definition" key={id}>
        <div>
          <button onClick={() => speakJapanese(reading)} aria-label={'朗读' + word} lang="ja">
            <b>{word}</b>{reading !== word && <span>{reading}</span>}<Volume2 />
          </button>{level && <small>{level}</small>}
          <a className="icon-button definition-tree" href={'#tree/'+encodeURIComponent(word)+'/'+id}
            aria-label={'从'+word+'种词树'} title="以这个词为种子"><Sprout/></a>
          <button className="icon-button" title={saved ? '已加入复习' : '加入复习'}
            aria-label={(saved ? '已加入复习 ' : '加入复习 ') + word} disabled={saved}
            onClick={() => enqueueCardToFSRS(key, { word, reading, meaning, level: level || undefined, example:sentence, translation:'' })}>
            {saved ? <Check /> : <Plus />}
          </button>
        </div>
        <p>{meaning}</p>
        {!!hasNotes && !compact && <WordNotes id={id} />}
      </div>;
    })}
    {!!items.length && <License />}
  </div>;
}
