import { useState } from 'react';
import { ArrowUpRight, BookMarked, PenLine } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { Ruby } from '../common';
import { sources } from './sources';
import type { Episode } from './stage';

const drafts:Record<string,[string,string,string][]> = {
  screen:[
    ['白居易的诗','香炉峰雪撥簾看','把帘子撩起来，望香炉峰上的雪。注意这句里的动作。'],
    ['书中的回答','御簾[みす]を高[たか]く上[あ]げる。','用今天的日语描述她的回答：高高卷起帘子。双方都记得诗句，一个动作就够了。'],
  ],
  sleeve:[
    ['额田王 · 20','野守は見ずや　君が袖振る','你挥着衣袖，守野人不会看见吗？问的是旁人的目光。'],
    ['大海人皇子 · 21','人妻故に　あれ恋ひめやも','若真讨厌你，我又怎会偏偏爱上已有丈夫的你？这里的 めやも 用反问表心意。这是答歌的后半。'],
  ],
  gate:[
    ['清少纳言的下句','よに逢坂の　関は許さじ','「逢坂」是地名，也让人听到「逢ふ」。末尾 じ 在这里表否定意志：休想过这道关。'],
    ['把关口移到今天','今夜[こんや]は、もう閉店[へいてん]です。','今晚，我们已经打烊啦。既接住暗号，又把边界说清。这一句是现代练习。'],
  ],
  letter:[
    ['小式部内侍','まだふみもみず　天の橋立','大江山那边的路太远了。「ふみ」先当作 踏み：还没踏上过天桥立那片土地。'],
    ['再听一层','まだ文[ふみ]も見[み]ず','换成 文：连信也没见过。同一串声音完成了两件事，既入了地名，又当面答了质疑。'],
  ],
  film:[
    ['门还开着','返すの、遅くなりました。','镜头里露出接伞的手。现在可以有人说“没关系”。'],
    ['门已封死','返すの、遅くなりました。','停在门上的拆迁通知。这句道歉说给谁听？'],
  ],
  anime:[
    ['把雪留住','だから今、映しておくんだ。','拉远，录进不断催人上车的声音。'],
    ['让雪融化','じゃあ、春を届けるよ。','从玻璃瓶上一滴水，切到海岛第一场雨。'],
  ],
  lyric:[
    ['亮起','靴がひとつぶん、近づく夜。\nただいまの前に、灯る窓。','不点名屋里的人，留一盏灯作回答。'],
    ['熄灭','靴がひとつぶん、近づく夜。\nただいまの前に、消える窓。','只改一个动词。门外的人，会不会有一瞬间放慢了脚步？'],
  ],
  waka:[
    ['岸上','見送りの　船の汽笛が　遠ざかる\nまだ振る手には　朝の光が','みおくりの／ふねのきてきが／とおざかる／まだふるてには／あさのひかりが'],
    ['船里','見送りの　船の汽笛が　遠ざかる\n君の手紙を　小さくたたむ','みおくりの／ふねのきてきが／とおざかる／きみのてがみを／ちいさくたたむ'],
  ],
  cloud:[
    ['动身前','夏の雲　子を肩にのせ　船を待つ','なつのくも／こをかたにのせ／ふねをまつ'],
    ['分别后','夏の雲　子を肩にのせ　手を振った','なつのくも／こをかたにのせ／てをふった'],
  ],
  glass:[
    ['直接说','夏[なつ]が終[お]わるのが寂[さび]しい。','夏天快结束了，我很舍不得。情绪很清楚，换一个人也说得通。'],
    ['写看得见的','二[ふた]つの輪[わ]が、ひとつずつ乾[かわ]いていく。','两个圆，正一个接一个地干去。用两个圆代替刚才坐在这里的两个人。'],
  ],
};

function Margin({id}:{id:string}){
  const [i,set]=useState(0);
  const list=drafts[id];
  if(!list)return null;
  return <div className="margin-study">
    <div>{list.map(([k],n)=><button key={n} aria-pressed={i===n} onClick={()=>set(n)}>{k}</button>)}</div>
    <div aria-live="polite" key={i}>
      <p lang="ja"><Ruby line={list[i][1]}/></p><small>{list[i][2]}</small>
    </div>
  </div>;
}

function Count({text,waka}:{text:string;waka:boolean}){
  const lines=text.normalize('NFKC').trim().split(/[／/\n]/);
  const metre=waka?(lines.length<=2?[7,7]:[5,7,5,7,7]):[5,7,5];
  const beats=lines.map((s,i)=>{
    const line=s.replace(/[\s、。！？，,.!?「」・]/g,'');
    if(!line)return '…';
    if(!/^[ぁ-ゖァ-ヶー]+$/.test(line))return '用假名计拍';
    const count=(line.match(/[ぁ-ゖァ-ヶ][ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]?|ー/g)??[]).length;
    return count+(metre[i]?' / '+metre[i]:'')+' 拍';
  });
  return <small className="measure">{text.trim()?beats.join('　·　'):'用假名写下句，或用 / 分开整首。'+(waka?'5・7・5・7・7':'5・7・5')}</small>;
}

export function Journal({e}:{e:Episode}) {
  const {profile,practice}=useStudy();
  const key='scene-'+e.id;
  const draft=profile.traces[key]?.draft??'';
  return <section className="playbook" id="scene-pen">
    <div className="margin-essay">
      <h3>{e.note[0]}</h3>
      <p>{e.note[1]}</p>
      {e.echo && <div className="source-rail">{sources[e.echo].map(([text,to])=>
        <a key={to} href={to} target="_blank" rel="noreferrer">{text}<ArrowUpRight size={14}/></a>)}</div>}
      <Margin id={e.id}/>
    </div>
    <div className="margin-pen">
      <h3><PenLine size={20}/>{e.act<4?'换你来说':'试写一笔'}</h3>
      <label htmlFor="my-phrasing">{e.pen}</label>
      <textarea id="my-phrasing" maxLength={900} rows={4} value={draft} spellCheck={false}
        placeholder="写日语，或先用中文理一理思路。"
        onChange={event=>practice(key,{draft:event.target.value})}/>
      {(e.id==='waka'||e.id==='cloud') && <Count text={draft} waka={e.id==='waka'}/>}
      <div><small>{draft.trim()?'已记入本机手记':'仅保存在本机'}</small>
        <a className="grove-link" href="#scene/notes"><BookMarked/>我的手记</a></div>
    </div>
  </section>;
}
