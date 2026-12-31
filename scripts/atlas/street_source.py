"""Extract public street geometry and named cultural stops from a pinned Japan OSM snapshot."""
from collections import Counter
from contextlib import ExitStack
import json,math,os,re,struct,sys,time
import osmium
from osm_source import folder,source,date

lanes={
    'motorway':1,'trunk':2,'primary':3,
    'motorway_link':4,'trunk_link':4,'primary_link':4,'secondary':5,
    'secondary_link':6,'tertiary':6,'tertiary_link':6,
    'unclassified':7,'residential':7,'living_street':7,'pedestrian':8,
    'service':8,'track':9,'cycleway':9,'steps':10,'footway':10,'path':10,
}
water={'river':11,'canal':12,'stream':13,'drain':13,'riverbank':20}
rail={'rail':14,'narrow_gauge':15,'light_rail':15,'tram':15,'monorail':15,'subway':16}
areas={
    'water':20,'bay':20,'reservoir':20,'basin':20,'pond':20,
    'park':21,'garden':21,'recreation_ground':21,'common':21,'grass':21,'village_green':21,
    'sports_centre':22,'stadium':22,'pitch':22,'golf_course':22,
    'cemetery':23,'grave_yard':23,'beach':24,'sand':24,
    'wood':25,'forest':25,'meadow':25,
}
building_types={'shrine':32,'temple':32,'church':32,'religious':32,'cathedral':32,'castle':32,
                'train_station':33,'transportation':33,'public':33,'civic':33,'museum':33,'university':33,
                'school':33,'theatre':33,'library':33,'stadium':33}
venues={
    'tourism':{'museum':'museum','zoo':'zoo','gallery':'gallery','artwork':'art','aquarium':'aquarium',
               'viewpoint':'view','theme_park':'theme','attraction':'scenic','information':'info'},
    'historic':{'castle':'castle','ruins':'ruins','monument':'monument','memorial':'monument',
                'archaeological_site':'ruins','building':'heritage','city_gate':'gate','battlefield':'battle',
                'tomb':'tomb','fort':'ruins','shrine':'shrine','wayside_shrine':'shrine','temple':'temple'},
    'amenity':{'library':'library','theatre':'stage','cinema':'cinema','arts_centre':'art',
               'music_venue':'live','university':'campus','place_of_worship':'worship','public_bath':'bath',
               'planetarium':'stars','marketplace':'market','townhall':'hall','ferry_terminal':'ferry'},
    'leisure':{'park':'park','garden':'garden','stadium':'stadium','nature_reserve':'reserve',
               'bird_hide':'view','hot_spring':'spring','amusement_arcade':'arcade'},
    'natural':{'hot_spring':'spring','beach':'beach','waterfall':'waterfall','cape':'cape',
               'cave_entrance':'cave','cliff':'cliff','volcano':'volcano','arch':'arch','spring':'water'},
    'waterway':{'waterfall':'waterfall'},
    'man_made':{'lighthouse':'lighthouse','observatory':'stars'},
    'shop':{'books':'books','musical_instrument':'music','craft':'craft','confectionery':'sweets',
            'music':'music','tea':'tea','pottery':'craft','art':'gallery','fabric':'craft','anime':'anime'},
    'craft':{'pottery':'craft','silversmith':'craft','bookbinder':'craft','weaver':'craft',
             'brewery':'brewery','distillery':'brewery','winery':'brewery','glassblower':'craft'},
    'place':{'islet':'island','island':'island','neighbourhood':'block','quarter':'block','suburb':'district'},
}
wkb=osmium.geom.WKBFactory()
record=struct.Struct('<BhHI')
outfile=folder/'segments'
route=folder/'culture.jsonl'

def metres(value):
    if not value:return 0
    m=re.fullmatch(r'\+?(\d{1,3}(?:\.\d+)?)\s*(?:m|ｍ|米)?',value.strip())
    return min(9500,round(float(m[1])*10)) if m else 0

def height(tags):
    h=metres(tags.get('height'))
    low=metres(tags.get('min_height'))
    if not h:
        levels=metres(tags.get('building:levels'))
        if 0<levels<=1500:h=-levels*3
    if not low:low=metres(tags.get('building:min_level'))*3
    return h,low if low<abs(h) else 0

def named(tags):
    name=tags.get('name:ja') or tags.get('name')
    if not name or len(name)>72 or tags.get('access') in ('no','private'):return
    for tag,table in venues.items():
        item=table.get(tags.get(tag))
        if not item:continue
        if item=='info' and tags.get('information')!='office':continue
        if item=='worship':
            religion=tags.get('religion')
            if religion=='buddhist':item='temple'
            if religion=='shinto':item='shrine'
        kana=tags.get('name:ja-Hira') or tags.get('name:ja_kana') or tags.get('name:ja_kana-Hira') or tags.get('name:kana') or ''
        return item,name,kana

def geometry(tags):
    part=tags.get('building:part')
    building=tags.get('building')
    if (building and building not in ('no','demolished','construction','proposed','ruins')) or part and part!='no':
        return building_types.get(building,31)
    street=tags.get('highway')
    if street in lanes:return lanes[street]
    track=tags.get('railway')
    if track in rail:return rail[track]
    river=tags.get('waterway')
    if river in water:return water[river]
    natural=tags.get('natural')
    if natural=='coastline':return 17
    return areas.get(natural) or areas.get(tags.get('leisure')) or areas.get(tags.get('landuse')) or areas.get(tags.get('amenity'))

def scan(file=source):
    started=time.monotonic()
    processor=osmium.FileProcessor(str(file),osmium.osm.NODE|osmium.osm.WAY)
    processor=processor.with_locations('sparse_file_array').with_filter(osmium.filter.KeyFilter(
        *venues.keys(),'highway','railway','building','building:part','landuse'))
    outfile.mkdir(exist_ok=True)
    counts=Counter()
    bad=0
    with ExitStack()as files:
        catalog=files.enter_context(route.with_suffix('.tmp').open('w',encoding='utf-8',buffering=1024*1024))
        writers=[files.enter_context((outfile/f'{i}.tmp').open('wb',buffering=1024*1024)) for i in range(4)]
        for n,f in enumerate(processor):
            if n and n%500000==0:print(n,sum(counts.values()),round(time.monotonic()-started),'s',flush=True)
            tags=f.tags
            site=named(tags)
            if f.is_node():
                if site and f.location.valid():
                    row=['n'+str(f.id),*site,f.location.x,f.location.y]
                    catalog.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
                continue
            kind=geometry(tags)
            if not kind and not site:continue
            if len(f.nodes)<2:continue
            try:
                data=bytes.fromhex(wkb.create_linestring(f))
            except (RuntimeError,osmium.InvalidLocationError):
                bad+=1
                continue
            if site:
                coords=list(struct.iter_unpack('<dd',memoryview(data)[9:]))
                lon,lat=zip(*coords)
                row=['w'+str(f.id),*site,round((min(lon)+max(lon))*5e6),round((min(lat)+max(lat))*5e6)]
                catalog.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
            if not kind:continue
            h=low=0
            key=kind
            if kind>=31:
                if not f.is_closed() or len(data)<73:continue
                h,low=height(tags)
                group=3
            elif kind>=20:
                if not f.is_closed() or len(data)<73:continue
                group=2
            else:
                if tags.get('area')=='yes':continue
                if tags.get('bridge') not in (None,'no'):key|=64
                elif tags.get('tunnel') not in (None,'no') or kind==16:key|=128
                group=0 if kind<=4 else 1 if kind in (5,6,11,12,14,15,16,17) else 2
            counts[kind]+=1
            writers[group].write(record.pack(key,h,low,len(data))+data)
    for i in range(4):(outfile/f'{i}.tmp').replace(outfile/f'{i}.dat')
    route.with_suffix('.tmp').replace(route)
    (folder/'totals.json').write_text(json.dumps(dict(date=date,counts=counts,bad=bad)))
    print('total',sum(counts.values()),counts,'skipped broken',bad)
if __name__=='__main__':scan()
