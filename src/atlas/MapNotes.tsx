import { Dialog } from '../components/ui/Dialog';

const sources=[
  ['地势与水域',[
    ['ESA WorldCover 10 m 2021 v200 · Zanaga 等，CC BY 4.0','https://doi.org/10.5281/zenodo.7254221'],
    ['NASA Earth Observatory · Black Marble 2016，VIIRS 夜间灯光','https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/'],
    ['Terrain Tiles on AWS · Terrarium 地势、海深与 Skadi 高程','https://registry.opendata.aws/terrain-tiles/'],
    ['Natural Earth · 周边陆地','https://www.naturalearthdata.com/'],
    ['国土地理院 · 日本の主な山岳（标高资料加工）','https://maps.gsi.go.jp/3d/mountain/mountain.html'],
    ['国土地理院 · 航照、地形图（仅在打开航照时联网读取原始图幅）','https://maps.gsi.go.jp/development/ichiran.html'],
    ['国土交通省 · 河川 W05（2006—2009，非商用）','https://nlftp.mlit.go.jp/ksj/jpgis/datalist/KsjTmplt-W05.html'],
    ['国土交通省 · 湖沼 W09（2005）','https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-W09-2005.html'],
  ]],
  ['街巷与建筑',[
    ['© OpenStreetMap contributors · 地物几何与名称（ODbL 1.0）','https://www.openstreetmap.org/copyright'],
    ['Geofabrik · 日本地区数据（2026-12-29）','https://download.geofabrik.de/asia/japan/'],
    ['街区派生数据、分块格式与使用说明','/atlas/streets/NOTICE.txt'],
  ]],
  ['行政、铁道与旧地名',[
    ['国土交通省 · 行政区域 N03（2026-01-01）','https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2026.html'],
    ['日本邮便 · 町域、假名、邮编（2026-12，按地区重编）','https://www.post.japanpost.jp/service/search/zipcode/download/utf-zip.html'],
    ['Code for FUKUI · localgovjp（CC0）','https://github.com/code4fukui/localgovjp'],
    ['滨松市 · 行政区重编','https://www.city.hamamatsu.shizuoka.jp/ksh/imf/tkdk.html'],
    ['国土交通省 · 铁道 N02（2025）','https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html'],
    ['EDRDG · JMnedict 站名读法（CC BY-SA 4.0）','https://www.edrdg.org/enamdict/enamdict_doc.html'],
    ['Wikidata · P1814 站名读音与坐标校对（CC0）','https://www.wikidata.org/wiki/Property:P1814'],
    ['日文维基百科各车站条目贡献者 · 站名读音转平假名，站点内提供版本链接（CC BY-SA 4.0）','https://ja.wikipedia.org/wiki/Wikipedia:著作権'],
    ['CODH · 江戸宿場データセット v1.1（坐标关联现代区划，CC BY 4.0）','https://doi.org/10.20676/00000477'],
    ['CODH · 江戸主要街道データセット v4（重投影、分段，CC BY 4.0）','https://doi.org/10.20676/00000452'],
    ['CODH · 旧国・旧郡境界データセット（旧国郡衍生数据 CC BY-NC 4.0）','https://geoshape.ex.nii.ac.jp/kg/'],
    ['国土交通省 · 平年値メッシュ G02（气象厅 1991—2020，非商用）','https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-G02-v3_0.html'],
    ['CODH · 歴史的行政区域データセットβ版（区划衍生数据 CC BY-SA 4.0）','https://geoshape.ex.nii.ac.jp/city/'],
    ['CODH ·『日本歴史地名大系』施設・地点項目（CC BY 4.0）','https://geoshape.ex.nii.ac.jp/nrct-poi/'],
    ['CODH ·『日本歴史地名大系』地名項目（CC BY 4.0）','https://geoshape.ex.nii.ac.jp/nrct/'],
  ]],
  ['文化、人物与摄影',[
    ['总务省统计局 · 統計でみる市区町村のすがた 2026','https://www.e-stat.go.jp/stat-search/files?layout=datalist&lid=000001484933'],
    ['日文史料摘读 · 取材、节编和共享许可','/atlas/local/NOTICE.txt'],
    ['文化厅 · 国指定文化財等データベース（条目整理）','https://kunishitei.bunka.go.jp/bsys/searchlist'],
    ['文化厅 · 日本遗产','https://japan-heritage.bunka.go.jp/ja/stories/'],
    ['国立国会图书馆 · 近代日本人の肖像','https://www.ndl.go.jp/portrait/'],
    ['农林水产省 · うちの郷土料理','https://www.maff.go.jp/j/keikaku/syokubunka/k_ryouri/search_menu/area/index.html'],
    ['Wikidata · 出生地 P19／故事背景 P840／拍摄地 P915／场馆所在 P131（CC0）','https://www.wikidata.org/wiki/Wikidata:Licensing'],
    ['日本动画旅游协会 · 2026 年版','https://animetourism88.com/88navi/'],
    ['传统工艺产业振兴协会 · 青山スクエア','https://kougeihin.jp/craft/'],
    ['传统工艺品目表（2026-10-22）','https://kyokai.kougeihin.jp/wp/wp-content/uploads/2026/10/shitei-area_20261022.pdf'],
    ['Wikimedia Commons · 关联图版的原件、作者与许可逐图标注','https://commons.wikimedia.org/'],
    ['FIND/47 · 作品、作者及 CC BY 4.0 逐图标明','https://find47.jp/ja/credit/'],
    ['Code for FUKUI · FIND/47 资料整理','https://github.com/code4fukui/find47'],
    ['风土日历 · 日期读法｜国際交流基金「いろどり」入門 12 課','https://www.irodori.jpf.go.jp/assets/data/starter/pdf/X_L12_au.pdf#page=3'],
    ['语音：哈基米 · HachiMic（AI 合成）','https://github.com/Hajimi0721owo/HachiMic'],
  ]],
] as const;

export function MapNotes({close}:{close:()=>void}) {
  return <Dialog close={close} title="读图与来源" className="map-notes"><div className="atlas-pad">
    <p>拖动平移，滚轮、双击或双指缩放，双指旋转。点指南针恢复上北，点「立体」在斜观、平面与立体之间切换。</p>
    <p>键盘：方向键平移，＋／－缩放，方括号旋转，Home 回到全国。也可从地名索引找每个市区町村。</p>
    <p>地貌为分层设色、坡面晕渲和垂直夸张的数字高程模型。比例尺以画面中心的横向距离计算。剖面沿纬线向东、西各取约 32 km，纵轴随地势缩放。</p>
    <p>在现行地名图点「到街上」，可从干道走近小巷。© OpenStreetMap contributors。地物由志愿者绘制，地区间详略不同；只画已收录的轮廓，未建模的街区不代表空地。场所点按节点或轮廓中心归入附近的行政区，并不表示入口或营业状态。</p>
    <p>斜观下楼高优先用标注高度，其次按每层约 3 米估算；都缺时仅给低矮体量。屋顶颜色、窗光与投影是示意，红色标出带宗教建筑、城郭等标签的轮廓，蓝色强调文化、交通等公共建筑。不支持立体绘制的设备改铺平面街图。</p>
    <p>夜光源自 NASA Earth Observatory 的 Black Marble 2016 灰度合成图（Suomi NPP / VIIRS，约 500 米），重投影后配色叠加。金色为当年灯光强度的视觉参考，不是实时灯光、人口或历史复原。夜樱默认显示，可在「图层」切回地势图。</p>
    <p>地表图把 2021 年的 11 类卫星识别结果合并为 7 色，按比例混合主、次色并叠加地形明暗。海岸以行政界为准；灰色表示未覆盖。地名卡把原网格按现行区界裁分、按纬度校正面积。适合看分布，不作为土地利用统计。</p>
    <p className="source-note">© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium</p>
    <p>圆点为现行地名，三角为山峰，方框为车站，强调色铁道为新干线。地名点取行政机关附近；三岛村、十岛村、竹富町和双叶町另以当地代表点标示。按地名点对照旧辖区，不推断行政继承关系。</p>
    <p>摄影图层按 FIND/47 所录参考点归入地方，部分照片共用市区坐标；《塔のへつり》按下乡町景点位置标注。「关联图版」按 Wikidata 的行政区与景物关联，不推定相机位置；点作者可查看原图信息。图版使用原始文件，页内会随版式取景。</p>
    <p>日文摘读、当地年表和人物风物检索由日语维基百科 2026 年 12 月 1 日数据集的市区町村条目节编，去除部分标记、注释及上下文，按日期与主题整理。节编和衍生索引按 CC BY-SA 4.0 发布。点页内署名可查原版与贡献者。列表不是名人出生地或庆典日历，活动和历史叙述请回原条目核实。</p>
    <p>「旧国」是幕末至明治初的地名参照，含明治初年行政变动后的名称，不能直接视为古代某一年或各藩的领地。旧图中的海岸可能不合今天的地形。</p>
    <p className="source-note" lang="ja">『旧国・旧郡境界データセット』（CODH作成）「幕末明治地勢地図境界データ」（人間文化研究機構作成）を加工 doi:10.20676/00000454。<a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noreferrer">CC BY-NC 4.0</a></p>
    <p>历史图层的时点依次是 1920 年 1 月 1 日，1950、1980、2000 年 10 月 1 日及 2026 年 1 月 1 日。区划经变换、简化，底图始终是今日地形。国土交通省「国土数値情報（行政区域データ）」をもとにNIIが加工。</p>
    {sources.map(([title,items])=><details key={title} className="atlas-references"><summary>{title}</summary>
      {items.map(([label,url])=><a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>)}
    </details>)}
    <p className="source-note">Global ETOPO1 terrain data: U.S. National Oceanic and Atmospheric Administration. Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.</p>
    <p><a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> ・ <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></p>
  </div></Dialog>;
}
