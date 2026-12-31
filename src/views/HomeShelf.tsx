import { ArrowRight, ArrowUpRight, Check } from 'lucide-react';
import { getTodaySaijiki, useTokyoDay } from '../lib/saijiki';
import { SeasonalWindow } from '../components/ui/SeasonalWindow';
import { useStudy } from '../context/StudyContext';
import { useLocalCatalog } from '../lib/localBooks';
import { bookById, books, bookURL } from '../data/library';
import { alongURL, listeningBook } from '../data/lantern';

export default function HomeShelf() {
  const today = useTokyoDay();
  const date = getTodaySaijiki(new Date(today * 86400000));
  const { profile, stampToday, isStampedToday } = useStudy();
  const local = useLocalCatalog(profile.lastBook.startsWith('local-'));
  const listening = listeningBook(profile.lastBook);
  const last = bookById(listening??profile.lastBook) ?? local.books.find(b=>b.id===profile.lastBook);
  const book = last ?? books[0];
  const other = book.id==='yamanashi'?'tebukuro':'yamanashi';
  const suggestions = [bookById(other)!, ...books.filter(b => b.id !== book.id && b.id !== other).slice(0, 2)];
  return <><section className="home-block">
    <div className="block-title"><h2>{last ? '接着读' : '从一篇童话开始'}</h2>
      <a className="text-link" href="#reading">进入藏书阁<ArrowUpRight /></a>
    </div>
    <div className="shelf-spread">
      <a className="featured-book" href={!last||listening?alongURL(listening??'tebukuro'):bookURL(book)}>
        <div className="print-window"><img alt="" src={last ? '/prints/' + book.print + '.jpg' : '/images/lit-tebukuro.jpg'} loading="lazy" /></div>
        <div>
          <small>{book.author}　/　{book.genre}</small>
          <h3 lang="ja">{book.title}</h3>
          <p>{!last||listening==='tebukuro'?'跟着小狐狸走过雪夜。逐句听日语，点词查义，再回到原文。':book.focus}</p>
          <span>{listening?'伴读 · 继续第 '+((profile.bookPages[profile.lastBook]??0)+1)+' 句':last ? '继续第 ' + ((profile.bookPages[book.id] ?? 0) + 1) + ' / ' + book.meta.pages + ' 页' : '听读全本'}<ArrowRight /></span>
        </div>
      </a>
      <div className="more-books">
        {suggestions.map(b => <a key={b.id} href={b.id===other?alongURL(other):bookURL(b)}>
          <img src={'/prints/' + b.print + '.jpg'} alt="" loading="lazy" />
          <div><h3 lang="ja">{b.title}</h3><small>{b.author}{b.id===other?' · 全本伴读':''}</small></div>
          <ArrowUpRight />
        </a>)}
      </div>
    </div>
  </section>
    <SeasonalWindow today={today} />
    <section className="stamp-row">
      <div><b lang="ja">{date.dateLabelJa}</b><span>{date.wafuuReading} · {date.sekki}</span></div>
      <div><span>连续学习 {profile.streakDays} 天</span>
        <button className="button-outline" onClick={stampToday} disabled={isStampedToday}>
          {isStampedToday && <Check />}{isStampedToday ? '今天已打卡' : '今日打卡'}
        </button></div>
    </section>
  </>;
}
