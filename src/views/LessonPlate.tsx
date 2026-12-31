import { onlinePhoto } from '../lib/online';
import { useState } from 'react';
import { ArrowRight, Expand, Volume2 } from 'lucide-react';
import { Dialog } from '../components/ui/Dialog';
import { Lens } from '../atlas/Lens';
import plates from '../data/lessonPlates.json';
import { lessonData } from '../data/lessonData';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';

export function LessonPlate({ number }: { number: number }) {
  const [open, show] = useState(false);
  const plate = plates[number - 1];
  const lesson = lessonData[number - 1];
  const change = (visible: boolean) => {
    stopJapaneseSpeech();
    show(visible);
  };
  return <>
    <button className="lesson-picture" onClick={() => change(true)}
      aria-haspopup="dialog" aria-label={'看图：' + plate.title}>
      <img alt={plate.alt} src={onlinePhoto(plate.picture)} style={{objectPosition:plate.focus}} />
      <Expand />
    </button>
    {open && <Dialog title={plate.title} className="fudoki-lightbox lesson-case" close={() => change(false)}>
      <Lens src={onlinePhoto(plate.full ?? plate.picture)} alt={plate.alt} />
      <div className="plate-label">
        <div>
          <button className="reading-aloud" onClick={() => speakJapanese(lesson.reading)}>
            <Volume2 /><span lang="ja">{lesson.model}</span>
          </button>
          <p>{plate.note}</p>
          <small>
            {plate.source ? <a href={plate.source} target="_blank" rel="noreferrer">{plate.by}</a> : plate.by}
            {plate.license && <> · {plate.rights
              ? <a href={plate.rights} target="_blank" rel="noreferrer">{plate.license}</a>
              : plate.license}</>}
          </small>
        </div>
        {plate.href && <a href={plate.href}>{plate.link}<ArrowRight /></a>}
      </div>
    </Dialog>}
  </>;
}
