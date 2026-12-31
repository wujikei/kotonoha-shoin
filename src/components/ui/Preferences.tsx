import { pocket } from '../../lib/pocket';
import { ChevronRight, Volume2, VolumeX } from 'lucide-react';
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
      <p>提示音开关不影响朗读和录音。内置朗读：VOICEVOX Nemo。未收录的词句与全本朗读使用设备的日语语音。</p>
      <a href="#vault/settings" className="text-link" onClick={close}>{pocket?'离线馆藏与记录备份':'学习目标与记录备份'} →</a>
    </div>
  </Dialog>;
}
