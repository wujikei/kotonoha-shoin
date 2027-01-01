"""Subset the two Noto SC Google Fonts variable faces for the navigation and opening spread."""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
import re

src = Path('.work/research')
out = Path('public/fonts')
ui = '跳到正文首页入门课五十音练习室藏书阁风土志学习记录今日分钟开始第一课程目录看画学词'
ui += '入门练习阅读风土记录言の葉書院与备份语音零基础已完成回顾重温继续有个等你全部分纸和浮世绘硝子夜樱'
ui += '「」、，。？！；：（）《》／　＋～→・·“”‘’–—…'
ui += ''.join(chr(n) for n in range(32, 127))
for name in ['syllabus','navigation']:
    ui += ''.join(re.findall(r'[\u3000-\u30ff\u3400-\u9fff]',Path(f'src/data/{name}.ts').read_text('utf-8')))

heads = '今日练习五十音单词复习听力跟读语法与变形汉字研习考级练习分级短文和纸浮世绘夜樱硝子'
heads += '言の葉書院から読日本語高輪の明月歌川広重東京国立新美術館水辺の夜桜神奈川沖浪裏葛飾北斎・／ /'
heads += '从一篇童话开始接着读风土志入门课练习室藏书阁学习记录展览试题声音手帐文字问答作品收藏我的'
base = set(TTFont(out/'kotonoha.woff2').getBestCmap())
for face,name,glyphs in [('sans-sc','imprint',ui),('serif-sc','titles',heads)]:
    font = TTFont(src/(face+'.ttf'),recalcTimestamp=False)
    glyphs = set(map(ord,glyphs))
    if name=='titles':
        glyphs -= base
    options = subset.Options()
    options.layout_features = ['ccmp','locl','kern','liga','vert','vrt2']
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=glyphs)
    sub.subset(font)
    if name=='titles':
        font = instantiateVariableFont(font,{'wght':600},inplace=True)
    font.flavor = 'woff2'
    path = out/(name+'.woff2')
    font.save(path)
    print(name,len(glyphs),path.stat().st_size)
    assert glyphs <= set(TTFont(path).getBestCmap()), glyphs-set(TTFont(path).getBestCmap())
    lines = (src/(face+'-ofl.txt')).read_text('utf-8').splitlines()
    (out/(name+'-OFL.txt')).write_text('\n'.join(line.rstrip() for line in lines)+'\n','utf-8',newline='\n')

cinema = 'はじめてのきょう日本語。言葉書院二次元夏坂道夕暮一頁雨上がり駅図画海空雲光'
font = TTFont(src/'jp.ttf',recalcTimestamp=False)
sub = subset.Subsetter()
sub.populate(text=cinema)
sub.subset(font)
font = instantiateVariableFont(font,{'wght':440},inplace=True)
font.flavor = 'woff2'
font.save(out/'cinema.woff2')
assert set(map(ord,cinema)) <= set(font.getBestCmap())
lines = (src/'jp-ofl.txt').read_text('utf-8').splitlines()
(out/'cinema-OFL.txt').write_text('\n'.join(line.rstrip() for line in lines)+'\n','utf-8',newline='\n')
