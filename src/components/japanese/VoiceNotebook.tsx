import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Mic, Play, Square, Trash2, Volume2 } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import presets from '../../data/sampleWaves.json';
import { speakJapanese } from '../../lib/audio';
import { pocket } from '../../lib/pocket';
import '../../styles/voice.css';

interface Wave { seconds: number; bars: number[] }
interface Take { url: string; wave?: Wave }
export type Phase = 'idle' | 'request' | 'recording' | 'processing';

async function sample(file: Blob): Promise<Wave> {
  const context = new OfflineAudioContext(1,1,24000);
  const decoded = await context.decodeAudioData(await file.arrayBuffer());
  const data = decoded.getChannelData(0);
  const bars = Array.from({length:100},(_,i) => {
    const a = Math.floor(i * data.length / 100);
    const b = Math.floor((i+1) * data.length / 100);
    let sum = 0;
    for (let k=a; k<b; k++) sum += data[k]*data[k];
    return Math.sqrt(sum / Math.max(1,b-a));
  });
  const peak = Math.max(.002,...bars);
  return { seconds:decoded.duration, bars:bars.map(x => x/peak) };
}

function Waveform({ wave, progress, speed = 1, label }: { wave: Wave; progress: number; speed?: number; label: string }) {
  return <div className="sound-measure">
    <div className="shot-label"><b>{label}</b><span>{(wave.seconds/speed).toFixed(2)} 秒</span></div>
    <svg viewBox="0 0 400 58" role="img" aria-label={label + '音量起伏'}>
      {wave.bars.map((v,i) => <rect key={i} x={1+i*4} width="2.6" rx=".9" y={28-v*27} height={2+v*54}
        fill={i < progress*100 ? 'var(--accent-primary)' : 'currentColor'} />)}
    </svg>
  </div>;
}

type NotebookProps = {
  before?:string; after?:string;
  line: { id:string; plainText:string; wave?:number[] }; progress: number; rate: number;
  play: () => void; stop: () => void; phase: Phase; setPhase: (v: Phase) => void;
};

export function VoiceNotebook(props: NotebookProps) {
  const takes = useRef(new Map<string,Take>());
  useEffect(() => {
    const saved = takes.current;
    return () => saved.forEach(t => URL.revokeObjectURL(t.url));
  }, []);
  return <LineRecorder key={props.line.id} {...props} takes={takes} />;
}

function LineRecorder({line,before,after,progress,rate,play,stop,phase,setPhase,takes}: NotebookProps & {
  takes: React.RefObject<Map<string, Take>>;
}) {
  const { recordShadowingTake } = useStudy();
  const preset = line.wave ?? presets[line.plainText as keyof typeof presets];
  const reference = preset && {seconds:preset[0]/1000,bars:preset.slice(1).map(v=>v/255)};
  const [error, showError] = useState('');
  const [speaking, mark] = useState('');
  const [elapsed, setTime] = useState(0);
  const [position, setPosition] = useState(0);
  const [take, save] = useState(() => takes.current.get(line.id));
  const recorder = useRef<MediaRecorder | null>(null);
  const pending = useRef(0);
  const monitor = useRef<HTMLAudioElement>(null);
  const clock = useRef(0);

  useEffect(() => () => {
    pending.current++;
    clearInterval(clock.current);
    const r = recorder.current;
    if (r?.state === 'recording') r.stop();
    r?.stream.getTracks().forEach(t=>t.stop());
  }, []);

  const sequence = [
    ...(before ? [{label:'上一句',text:before}] : []),
    {label:'我的录音',text:line.plainText},
    ...(after ? [{label:'下一句',text:after}] : []),
  ];
  function playConversation() {
    if (!take) return;
    const recording = take.url;
    monitor.current?.pause();
    stop();
    showError('');
    const done = () => mark('');
    function cue(i:number) {
      const part = sequence[i];
      if (!part) return done();
      const mine = i === (before ? 1 : 0);
      mark(part.label);
      speakJapanese(part.text, {
        recording:mine ? recording : undefined, rate:mine ? 1 : rate,
        onProgress:mine ? setPosition : undefined,
        onCancel:done, onEnd:() => cue(i+1),
        onError:() => {done();showError('对话回放中断，请试试单独播放录音。');},
      });
    }
    setPosition(0);
    cue(0);
  }
  function store(recording?: Take) {
    if (take) {
      stop();
      monitor.current?.pause();
      URL.revokeObjectURL(take.url);
    }
    if (recording) takes.current.set(line.id,recording);
    else takes.current.delete(line.id);
    save(recording);
    setPosition(0);
  }
  function endCapture() {
    clearInterval(clock.current);
    if (recorder.current?.state === 'recording') {
      setPhase('processing');
      recorder.current.stop();
      recorder.current.stream.getTracks().forEach(t=>t.stop());
    }
  }
  const onHide=useEffectEvent(()=>{
    if (!document.hidden) return;
    endCapture();
    stop();
    monitor.current?.pause();
  });
  useEffect(()=>{
    const hide=()=>onHide();
    document.addEventListener('visibilitychange',hide);
    return ()=>document.removeEventListener('visibilitychange',hide);
  },[]);
  async function capture() {
    stop();
    monitor.current?.pause();
    showError('');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      showError(pocket?'当前系统组件无法录音。请更新 Android System WebView。':'当前浏览器不能录音。请用本机地址或 HTTPS 打开，再允许麦克风。');
      return;
    }
    setPhase('request');
    const token = ++pending.current;
    let input: MediaStream | undefined;
    try {
      input = await navigator.mediaDevices.getUserMedia({audio:true});
      if (pending.current !== token) {
        input.getTracks().forEach(t=>t.stop());
        return;
      }
      const chunks: Blob[] = [];
      const r = new MediaRecorder(input);
      recorder.current = r;
      r.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      r.onerror = () => {
        if (token !== pending.current) return;
        pending.current++;
        clearInterval(clock.current);
        r.stream.getTracks().forEach(t=>t.stop());
        showError('录音中断，请检查麦克风后重试。');
        setPhase('idle');
      };
      r.onstop = async () => {
        r.stream.getTracks().forEach(t=>t.stop());
        if (token !== pending.current) return;
        clearInterval(clock.current);
        if (!chunks.length) {
          showError('没有收到录音，试着多读一会儿。');
        } else {
          const blob = new Blob(chunks,{type:r.mimeType || chunks[0].type});
          const wave = await sample(blob).catch(() => undefined);
          if (token !== pending.current) return;
          if (wave && wave.seconds < .25) showError('刚才太短了，再完整读一次吧。');
          else {
            store({url:URL.createObjectURL(blob),wave});
            recordShadowingTake();
          }
        }
        setPhase('idle');
        recorder.current = null;
      };
      r.start();
      setPhase('recording');
      setTime(0);
      const start = performance.now();
      clock.current = window.setInterval(() => {
        const secs = Math.floor((performance.now() - start)/1000);
        setTime(secs);
        if (secs >= 45) endCapture();
      },200);
    } catch (e) {
      input?.getTracks().forEach(t => t.stop());
      if (token !== pending.current) return;
      setPhase('idle');
      showError(e instanceof DOMException && e.name === 'NotAllowedError' ?
        (pocket?'请在系统设置里允许书院使用麦克风，再试一次。':'没能使用麦克风。允许此网站录音后，可以再试。') : '暂时无法录音，请检查麦克风是否已连接或正被其他应用使用。');
    }
  }

  return <section className="voice-notebook" aria-label="我的跟读">
    <h3>录下这一句</h3>
    {reference && <Waveform label="示范" wave={reference} speed={rate} progress={progress}/>}
    {phase === 'recording' && <p className="record-light" role="status">正在录音　{elapsed} / 45 秒</p>}
    {take && phase === 'idle' && <>
      {take.wave && <Waveform label="我的跟读" wave={take.wave} progress={position}/>}
      <div className="my-audio">
        <audio ref={monitor} key={take.url} src={take.url} controls preload="metadata" onPlay={stop}
          onTimeUpdate={e => {
            const audio = e.currentTarget;
            const duration = take.wave?.seconds || audio.duration;
            if (duration) setPosition(Math.min(1,audio.currentTime/duration));
          }} />
        <button className="icon-button" aria-label="删除本句录音" onClick={() => store()}><Trash2 /></button>
      </div>
      {sequence.length > 1 && <div className="voice-splice">
        <button type="button" className="text-link" onClick={speaking ? stop : playConversation}>
          {speaking ? <><Square/>停止合听</> : <><Play/>把我放进对话</>}
        </button>
        <span>{sequence.map(part=><span key={part.label} aria-current={speaking===part.label?'step':undefined}>{part.label}</span>)}</span>
      </div>}
      {take.wave && reference && <p className="text-caption">两条图分别铺满各自的时长。看停顿和起伏，不作发音评分。</p>}
    </>}
    <div className="button-row">
      {phase === 'request' ? <button className="button-outline" onClick={() => { pending.current++; setPhase('idle'); }}>取消等待授权</button> :
        phase === 'recording' ? <button className="primary-action" onClick={endCapture}><Square />停止录音</button> :
          <button className="primary-action" disabled={phase === 'processing'} onClick={capture}>
            <Mic />{phase === 'processing' ? '保存中…' : take ? '重新录音' : '开始录音'}</button>}
      <button className="text-link" disabled={phase !== 'idle'} onClick={() => { monitor.current?.pause(); play(); }}><Volume2 />再听示范</button>
    </div>
    {error && <p className="record-light" role="alert">{error}</p>}
    <p className="text-caption">录音只在这里回放，不上传。关闭跟读、换场景或离开本页会清除。</p>
  </section>;
}
