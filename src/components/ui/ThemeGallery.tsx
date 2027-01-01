import { Check, ChevronDown } from 'lucide-react';
import { flushSync } from 'react-dom';
import { useStudy } from '../../context/StudyContext';
import { Dialog } from './Dialog';
import type { ThemeId } from '../../types';

const rooms = {
  washi: { name:'和紙', note:'棉白纸面，墨字与朱印', image:'/prints/111652.jpg' },
  ukiyo: { name:'浮世絵', note:'深蓝套色，江户木版画', image:'/images/hero-ukiyo.jpg' },
  yozakura: { name:'夜桜', note:'水岸灯影，夜间阅读', image:'/themes/yozakura.png' },
  glass: { name:'硝子', note:'透光玻璃，东京建筑', image:'/images/hero-glass.jpg' },
  anime: { name:'二次元', note:'夏日海风、窗边夕照与雨夜列车', image:'/themes/ao.png' },
};
export function GalleryTrigger({ open }: { open:()=>void }) {
  const { profile } = useStudy();
  return <button className="gallery-switch" aria-label="风格画廊" title="切换艺术风格" onClick={open} aria-haspopup="dialog">
    <span className="leaves" aria-hidden="true"><i/><i/><i/></span>
    <b lang="ja">{rooms[profile.theme].name}</b><ChevronDown/>
  </button>;
}

export function ThemeGallery({ close }: { close:()=>void }) {
  const { profile, setTheme, setAmbient } = useStudy();
  function show(theme:ThemeId) {
    if (theme === profile.theme) return close();
    const apply = ()=>flushSync(()=>{setTheme(theme); close();});
    if (document.startViewTransition && profile.ambient && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(apply);
    } else apply();
  }
  return <Dialog className="theme-gallery" title="风格画廊" close={close}>
    <div className="room-samples">
      {(Object.keys(rooms) as ThemeId[]).map(id=>{
        const room = rooms[id];
        return <button key={id} aria-pressed={profile.theme===id} data-swatch={id}
          onClick={()=>show(id)} aria-label={room.name}>
          <span className="room-art"><img src={room.image} alt="" decoding="async"/>
            <strong lang="ja">{room.name}</strong>
          </span>
          <span className="room-detail"><span>{room.note}</span>{profile.theme===id && <Check/>}</span>
        </button>;
      })}
    </div>
    <div className="room-controls">
      <label><input type="checkbox" checked={profile.ambient} onChange={e=>setAmbient(e.target.checked)}/>
        氛围动效</label>
      <span>切换风格不会改变学习进度</span>
    </div>
  </Dialog>;
}
