"""Match public cultural-property records to present-day localities by explicit place name."""
from collections import defaultdict,Counter
from coordinates import readcsv,save
from cities import municipal
import re
from sources import stash

def build():
    codes={p['pref']:p['pid'].zfill(2) for p in readcsv('prefectures.csv')}
    local={pid:{'season':[],'places':defaultdict(list)} for pid in codes.values()}
    offices=defaultdict(list)
    for c in municipal():offices[c['pref']].append((c['city'].replace(' ',''),c['cid']))
    matches=Counter()
    for pref,values in offices.items():
        values.sort(key=lambda pair:-len(pair[0]))
    used=set()
    transitions={'302':'302','312':'302','322':'302','311':'301','412':'401','411':'401'}
    for cat in ['302','322','312','901','103','412','401','411','102','301','311','101']:
        for source in sorted(stash.glob('bunka-'+cat+'*.csv')):
            for item in readcsv(source.name):
                name=item['名称']
                if not item.get('管理対象ID') or not name:continue
                pref=item.get('都道府県') or item.get('都道府県、地域') or ''
                title=' '.join(name.split())
                fname=item['棟名'] if '棟名' in item else ''
                if fname and fname not in title:title+='　'+fname
                tag=item['種別1'].strip()
                kind=item.get('文化財種類') or tag
                if cat in ['302','312','322']:kind=tag
                if cat in ['401','102']:kind=tag or kind
                note=(item.get('時代') or item.get('種別2') or '').strip()
                date=(item.get('重文指定年月日') or item.get('国宝指定年月日') or '').strip()
                sid=str(int(item['管理対象ID']))
                row=[item['台帳ID'] or transitions.get(cat,cat),sid,title,kind,note,date,cat]
                for prefix,pid in codes.items():
                    if prefix not in pref:continue
                    if cat in ['302','312','322']:
                        key=('season',pid,row[0],sid)
                        if key not in used:local[pid]['season'].append(row);matches[cat]+=1
                        used.add(key)
                        continue
                    address=item['所在地'].replace('　','').replace(' ','')
                    parts=re.split(r'[、,，／・\n]',address)
                    for s in parts:
                        if not s:continue
                        if s.startswith(prefix):s=s[len(prefix):]
                        for office,cid in offices[prefix]:
                            if s.startswith(office)or (office[-1] in '町村' and '郡'+office in s):
                                key=(cid,row[0],sid)
                                if key not in used:local[pid]['places'][cid].append(row);matches[cat]+=1
                                used.add(key)
                                break
    for k,entries in local.items():save('collection/'+k+'.json',entries)
    print('properties',matches,'total',sum(matches.values()),'towns',sum(len(e['places'])for e in local.values()))
    print('examples',local['26']['season'][:2],local['26']['places']['26105'][:1])
if __name__=='__main__':build()
