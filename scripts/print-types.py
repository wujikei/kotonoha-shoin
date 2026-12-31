"""Make the six reconstructed sorts used for Aozora gaiji."""
from pathlib import Path
import shutil
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen

src=Path('.work/research')
out=Path('public/fonts')
ship=TTFont(src/'ship.ttf')
builder=FontBuilder(1000,isTTF=True)
glyphs={'.notdef':TTGlyphPen(None).glyph()}
cmap={}

def fragment(ch,box,parts=None):
    name=ship.getBestCmap()[ord(ch)]
    coords,ends,flags=ship['glyf'][name].getCoordinates(ship['glyf'])
    ids=[list(range(a,b+1)) for a,b in zip([0]+[e+1 for e in ends],ends)]
    contours=[ids[i]for i in parts]if parts is not None else ids
    x,y=zip(*(coords[i]for row in contours for i in row))
    x0,x1,y0,y1=min(x),max(x),min(y),max(y)
    left,bottom,right,top=box
    for row in contours:
        j=next(k for k,i in enumerate(row) if flags[i]&1)
        row=row[j:]+row[:j]
        def at(i):
            x,y=coords[i]
            return round(left+(right-left)*(x-x0)/(x1-x0)),round(bottom+(top-bottom)*(y-y0)/(y1-y0))
        pen.moveTo(at(row[0]))
        curve=[]
        for i in row[1:]+row[:1]:
            if not flags[i]&1:curve.append(at(i))
            elif curve:
                pen.qCurveTo(*curve,at(i))
                curve=[]
            else:pen.lineTo(at(i))
        pen.closePath()

def polygon(points):
    pen.moveTo(points[0])
    for pt in points[1:]:pen.lineTo(pt)
    pen.closePath()

def put(c):
    name='uni%04X'%ord(c)
    glyphs[name]=pen.glyph()
    cmap[ord(c)]=name

pen=TTGlyphPen(None)
polygon([(70,120),(70,652),(930,652),(930,120)])
polygon([(116,166),(477,166),(477,606),(116,606)])
polygon([(523,166),(884,166),(884,606),(523,606)])
put('◫')
pen=TTGlyphPen(None)
fragment('木',(110,499,890,848))
fragment('喬',(50,-81,950,509))
put('橋')
pen=TTGlyphPen(None)
fragment('亻',(80,-83,449,850))
fragment('竹',(403,-82,941,833),[0])
put('竹')
pen=TTGlyphPen(None)
fragment('万',(162,67,836,686))
polygon([(66,-67),(66,830),(934,830),(934,-67)])
polygon([(121,-12),(879,-12),(879,775),(121,775)])
put('万')
pen=TTGlyphPen(None)
fragment('サ',(190,-27,810,522))
polygon([(33,522),(498,827),(967,522),(937,477),(498,723),(61,477)])
put('サ')
pen=TTGlyphPen(None)
fragment('革',(35,-78,382,841))
fragment('萬',(400,623,966,846),[0])
fragment('冂',(436,372,930,632))
fragment('人',(523,421,843,567))
fragment('韈',(378,-84,963,374),[8])
put('韈')
builder.setupGlyphOrder(list(glyphs))
builder.setupCharacterMap(cmap)
builder.setupGlyf(glyphs)
builder.setupHorizontalMetrics({k:(1000,getattr(g,'xMin',0)) for k,g in glyphs.items()})
builder.setupHorizontalHeader(ascent=880,descent=-120)
builder.setupVerticalMetrics({k:(1000,880-getattr(g,'yMax',0)) for k,g in glyphs.items()})
builder.setupVerticalHeader(ascent=500,descent=-500)
builder.setupNameTable({'familyName':'Atelier Composite Sorts','styleName':'Regular','psName':'AtelierCompositeSorts','version':'Version 1.0',
    'copyright':'Derived from Shippori Mincho. Copyright 2021 The Shippori Mincho Project Authors.',
    'licenseDescription':'SIL Open Font License, Version 1.1','licenseInfoURL':'https://openfontlicense.org/'})
builder.setupOS2(sTypoAscender=880,sTypoDescender=-120,usWinAscent=880,usWinDescent=120)
builder.setupPost()
builder.setupMaxp()
builder.font.flavor='woff2'
builder.save(out/'cuts.woff2')
shutil.copyfile(src/'ship-ofl.txt',out/'cuts-OFL.txt')
