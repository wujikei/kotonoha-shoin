import { pocket } from '../../lib/pocket';
import { useSyncExternalStore } from 'react';
import { ChevronRight, Volume2, VolumeX } from 'lucide-react';
import { chooseReadingVoice, makePagePack, pauseVoiceLoading, readingVoice, watchVoice, type PageVoice } from '../../lib/readingVoice';
import { stopJapaneseSpeech } from '../../lib/audio';
import { useStudy } from '../../context/StudyContext';
import { Dialog } from './Dialog';

const readings = [
  ['all', '显示注音'], ['unknown', '仅生词'], ['hover', '触碰显示'], ['none', '隐藏注音'],
] as const;

export function RubyPicker() {
  const { profile, setFuriganaMode } = useStudy();
  return <div className="choices" aria-label="振假名">
    {readings.map(([key, label]) => <button key={key} aria-pressed={profile.furiganaMode === key}
      onClick={() => setFuriganaMode(key)}>{label}</button>)}
  </div>;
}

export function VoicePicker({page,ready,checking,start,unit='本页'}:{page?:PageVoice;ready?:boolean;checking?:boolean;start?:(device:boolean)=>void;unit?:'本页'|'例句'}) {
  const {phase,choice,done,progress,page:building,problem}=useSyncExternalStore(watchVoice,readingVoice);
  const loading=phase==='loading';
  const select=(device:boolean)=>{
    stopJapaneseSpeech();
    chooseReadingVoice(device?'system':'hachimi');
    start?.(device);
  };
  const total=building?.phrases.length ?? 0;
  return <div className="voice-picker">
    {!start && <h3>全本与自选文字</h3>}
    {checking ? <p role="status">正在检查{unit}录音…</p>
      : ready ? <p>{unit}已录好。哈基米的录音保存在这台设备上，播放无需运行模型。</p>
      : page ? <p>先把{unit}制成哈基米录音，以后就能直接播放。首次制作需下载约 <strong>1.07 GB</strong> 的工具。文字不上传，长文需要一些时间。</p>
      : <p>在书页上点朗读，可单独制作并保存本页的哈基米语音包，也可以选择设备日语。课程和词典不需要制作工具。</p>}
    {building && <>
      <p>{building.title}</p>
      <div className="voice-download" role="status">
        <progress value={loading?progress:done} max={loading?100:total} aria-label={loading?'下载制作工具':'本页录音进度'} />
        {loading?'下载 '+progress+'%':'已录 '+done+' / '+total}
      </div>
      <p>可以继续阅读。请保持网站打开，暂停后已保存的句子不会重做。</p>
    </>}
    <div className="choices">
      {page && ready && <button onClick={()=>select(false)}>播放{unit}录音</button>}
      {building ? <button onClick={pauseVoiceLoading}>暂停制作</button>
        : page && !ready && !checking && <button disabled={!page.phrases.length} onClick={()=>{stopJapaneseSpeech();void makePagePack(page);}}>
          {phase==='error'?'继续制作':'制作'+unit+'语音包'}
        </button>}
      {!page && <button aria-pressed={choice!=='system'} onClick={()=>select(false)}>优先本页录音</button>}
      <button aria-pressed={choice==='system'} onClick={()=>select(true)}>{start?'用设备日语朗读':'设备日语'}</button>
    </div>
    {phase==='error' && <p role="alert">{problem==='space'?'浏览器存储空间不足。':'制作未完成，请检查网络、浏览器支持和内存。'}已保存的句子可以继续使用。</p>}
  </div>;
}

export function Preferences({ close, gallery }: { close: () => void; gallery:()=>void }) {
  const { profile, setSoundEnabled } = useStudy();
  return <Dialog close={close} title="显示与声音">
    <div className="preferences">
      <button className="text-link" style={{marginTop:16}} onClick={gallery}>风格画廊<ChevronRight /></button>
      <h3>汉字上方的读音</h3>
      <RubyPicker />
      <p>仅生词会隐藏已经记牢的词。全本依照底本保留注音，不补猜读音。</p>
      <button className="button-outline" onClick={() => setSoundEnabled(!profile.soundEnabled)}
        aria-pressed={profile.soundEnabled}>
        {profile.soundEnabled ? <Volume2 /> : <VolumeX />}练习提示音 · {profile.soundEnabled ? '开' : '关'}
      </button>
      <p>提示音开关不影响朗读和录音。内置朗读：哈基米 · HachiMic，AI 合成。</p>
      <VoicePicker/>
      <a href="#vault/settings" className="text-link" onClick={close}>{pocket?'离线馆藏与记录备份':'学习目标与记录备份'} →</a>
    </div>
  </Dialog>;
}
