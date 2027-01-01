import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Mic, Play, Repeat, Square, Volume2 } from 'lucide-react';
import { SHADOWING_DIALOGUES as scenes } from '../data/immersionData';
import { getRoute } from '../data/navigation';
import { useStudy } from '../context/StudyContext';
import { spokenToken } from '../data/lines';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { VoiceNotebook } from '../components/japanese/VoiceNotebook';
import { InteractiveText } from '../components/japanese/InteractiveText';
import type { MorphemeToken, ShadowingDialogue } from '../types';
import cues from '../data/scenesCues.json';
import '../styles/dialogue.css';

type Mode = 'one' | 'all' | 'repeat';
type Phase = 'idle' | 'request' | 'recording' | 'processing';

function Dialogue({ scene, switchScene }: { scene: ShadowingDialogue; switchScene: (id: string) => void }) {
  const { profile, knownBases } = useStudy();
  const [position,select] = useState(0);
  const [rate,speed] = useState(1);
  const [showTranslation,translate] = useState(true);
  const [hidden,hide] = useState(false);
  const [playing,play] = useState<Mode | null>(null);
  const [mark, highlight] = useState(-1);
  const [progress,advance] = useState(0);
  const [phase,setPhase] = useState<Phase>('idle');
  const [token,inspect] = useState<MorphemeToken>();
  const timeout = useRef(0);
  const line = scene.lines[position];
  const busy = phase !== 'idle';
  const voiceArea = useRef<HTMLDivElement>(null);

  function stop() {
    clearTimeout(timeout.current);
    stopJapaneseSpeech();
    play(null);
    advance(0);
  }
  useEffect(() => {
    const pause = () => {
      if (document.hidden) stop();
    };
    document.addEventListener('visibilitychange',pause);
    return () => {
      clearTimeout(timeout.current);
      stopJapaneseSpeech();
      document.removeEventListener('visibilitychange',pause);
    };
  },[]);
  function choose(i: number) {
    stop();
    voiceArea.current?.querySelector('audio')?.pause();
    select(i); inspect(undefined);
  }
  function cue(mode: Mode, i: number) {
    select(i); inspect(undefined); advance(0);
    play(mode);
    const done = () => { play(null); advance(0); };
    const current = scene.lines[i];
    speakJapanese(current.plainText,{
      rate, onError:done, onCancel:done, onProgress:advance,
      cues:{starts:cues[current.plainText as keyof typeof cues],mark:highlight},
      onEnd:() => {
        if (mode === 'one' || mode === 'all' && i === scene.lines.length-1) return done();
        timeout.current = window.setTimeout(() => cue(mode,mode === 'all' ? i+1 : i),mode === 'all' ? 560 : 1350);
      }
    });
  }
  function start(mode: Mode,i=position) {
    choose(i);
    cue(mode,i);
  }
  return <>
    <header className="studio-heading">
      <div className="section-title"><h1>听力跟读</h1><span lang="ja">声に出す</span></div>
      <div className="scene-picker">
        <label htmlFor="scene">情景</label>
        <select id="scene" value={scene.id} disabled={busy} onChange={e=>switchScene(e.target.value)}>
          {scenes.map(s => <option value={s.id} key={s.id}>{s.jlpt}　{s.titleZh}</option>)}
        </select>
      </div>
    </header>
    <div className="dialogue-layout">
      <div className="scene-intro">
        <div className="print-window"><img key={scene.id} src={scene.image} alt="" /></div>
        <div>
          <div className="text-caption">{scene.jlpt}　·　{scene.sceneTag}</div>
          <h2 lang="ja">{scene.titleJa}</h2>
          <p>{scene.contextZh}</p>
        </div>
      </div>
      <div className="scene-actions">
        <div className="button-row">
          <button className="text-link" onClick={() => playing === 'all' ? stop() : start('all',0)} disabled={busy}>
            {playing === 'all' ? <><Square />停止连播</> : <><Play />整段播放</>}
          </button>
          <label><input type="checkbox" checked={hidden} onChange={() => hide(!hidden)}/>只听</label>
          <label><input type="checkbox" checked={showTranslation && !hidden} disabled={hidden} onChange={() => translate(!showTranslation)}/>中文</label>
        </div>
        <div className="choices" aria-label="语速">
          {[.75,1,1.2].map(v => <button key={v} aria-pressed={rate === v} onClick={() => { stop(); speed(v); }}>{v}×</button>)}
        </div>
      </div>
      <div className="spoken-lines">
        {scene.lines.map((s,i) => <section key={s.id} className={position === i ? 'active' : ''}>
          <div className="scene-line-controls">
            <button disabled={busy} className="speaker" onClick={() => choose(i)}>
              <span>{String(i+1).padStart(2,'0')}</span>{s.speaker}
            </button>
            <button className="icon-button" disabled={busy} aria-label={position === i && playing ? '停止播放' : '播放第' + (i+1) + '句'}
              onClick={() => position === i && playing ? stop() : start('one',i)}>
              {position === i && playing ? <Square /> : <Volume2 />}
            </button>
            <button disabled={busy} className="text-link to-mic" onClick={() => {
              choose(i); voiceArea.current?.scrollIntoView({block:'start'});
            }}><Mic />跟读</button>
          </div>
          {hidden ? <button className="text-link" onClick={() => hide(false)}>看原文</button> :
            <div className="transcript">
              <InteractiveText tokens={s.tokens} size="lg" furiganaMode={profile.furiganaMode} knownBases={knownBases}
                onSelectToken={busy ? undefined : t => {
                  choose(i); inspect(t);
                  speakJapanese(spokenToken(t));
                }} selectedIndex={position === i && playing ? mark : token ? s.tokens.indexOf(token) : null} />
              {showTranslation && <p>{s.translationZh}</p>}
              {position === i && token && <p className="token-note">{token.reading}　{token.meaning}</p>}
            </div>}
        </section>)}
      </div>
      <div className="dialogue-practice study-sheet" ref={voiceArea}>
        <div className="shot-label">
          <button className="icon-button" aria-label="上一句" disabled={busy || !position} onClick={() => choose(position-1)}><ChevronLeft /></button>
          <span>{position+1} / {scene.lines.length}　{line.speaker}</span>
          <button className="icon-button" aria-label="下一句" disabled={busy || position === scene.lines.length-1} onClick={() => choose(position+1)}><ChevronRight /></button>
        </div>
        {!hidden && <div key={line.id} className="chosen-utterance">
          <p lang="ja">{line.plainText}</p>
          <p>{line.keyNote}</p>
        </div>}
        <div className="button-row">
          <button className="text-link" onClick={() => playing === 'repeat' ? stop() : start('repeat')} disabled={busy}>
            {playing === 'repeat' ? <><Square />停止循环</> : <><Repeat />单句循环</>}
          </button>
          <a className="text-link" href="#fsrs/saved">我的词本</a>
        </div>
        <VoiceNotebook line={line} rate={rate} progress={progress} play={() => start('one')} stop={stop}
          before={scene.lines[position-1]?.plainText} after={scene.lines[position+1]?.plainText}
          phase={phase} setPhase={setPhase}/>
      </div>
    </div>
    <p className="text-caption voice-credit">示范朗读：哈基米 · HachiMic（AI 合成）</p>
  </>;
}

export function ShadowingStudio() {
  const scene = scenes.find(d => d.id === getRoute().rest[0]) ?? scenes[0];
  return <Dialogue scene={scene} switchScene={id => { window.location.hash = 'shadowing/' + id; }} />;
}
