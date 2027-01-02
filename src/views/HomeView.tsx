import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useReviewTime } from '../lib/useReviewTime';
import { useStudy } from '../context/StudyContext';
import HomeFeature from './HomeFeature';
import { practiceOrder, plate } from '../data/navigation';
import { ArtLesson } from '../components/ui/ArtLesson';

const HomeShelf = lazy(() => import('./HomeShelf'));

export function HomeView() {
  const { profile } = useStudy();
  const now = useReviewTime(profile.fsrsCards);
  const due = Object.values(profile.fsrsCards).filter(c => c.due <= now).length;
  const shelf = useRef<HTMLDivElement>(null);
  const [visible, show] = useState(false);
  useEffect(() => {
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { show(true); obs.disconnect(); }
    }, { rootMargin: '72px 0px' });
    obs.observe(shelf.current!);
    return () => obs.disconnect();
  }, []);

  return <div className="home">
    <section className="feature content-rail">
      <HomeFeature/>
      <ArtLesson key={profile.theme} />
    </section>

    <div className="content-rail home-sections">
    <section className="home-block practice-teaser">
      <div className="block-title">
        <h2>今日练习</h2>
        <p>今日 {profile.todayMinutes} / {profile.dailyGoalMinutes} 分钟</p>
        <a href="#practice" className="text-link">全部练习<ArrowUpRight /></a>
      </div>
      <div className="exercise-row">
        {practiceOrder(profile.ritualOrder).slice(0, 3).map(s => <a className="exercise" key={s.id} href={'#' + s.path}>
          <div className="print-window"><img src={plate(profile.theme,s.id)} loading="lazy" fetchPriority="low" decoding="async" alt="" /></div>
          <span><strong>{s.title}</strong>
            <small>{s.id === 'fsrs' && due ? '有 ' + due + ' 个词等你复习' : s.text}</small>
          </span>
          <ArrowUpRight />
        </a>)}
      </div>
    </section>

    <div className="late-shelf" ref={shelf}>{visible && <Suspense fallback={null}><HomeShelf /></Suspense>}</div>
    </div>
  </div>;
}
