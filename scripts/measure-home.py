"""Repeatable local cold / reload comparison, with off-site requests disabled in both cases."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from statistics import median
import os,json,sys

address=os.environ.get("KOTO_URL","http://127.0.0.1:4173/")
out=Path('.work/qa')
out.mkdir(exist_ok=True,parents=True)
title=sys.argv[1] if len(sys.argv)>1 else 'current'
repeats=int(sys.argv[2]) if len(sys.argv)>2 else 3
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=p.chromium.executable_path)
    data=[]
    for w,h,dpr in [(1440,900,1),(390,844,2)]:
        for n in range(repeats):
            tab=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=dpr)
            session=tab.context.new_cdp_session(tab)
            session.send('Network.enable')
            session.send('Network.setBlockedURLs',{'urls':['https://*']})
            tab.add_init_script("""
                window.metric={largest:0,shift:0,long:0};
                new PerformanceObserver(list=>{for(const x of list.getEntries())
                  metric.largest=x.startTime}).observe({type:'largest-contentful-paint',buffered:true});
                new PerformanceObserver(list=>{for(const x of list.getEntries())
                  if(!x.hadRecentInput) metric.shift+=x.value}).observe({type:'layout-shift',buffered:true});
                new PerformanceObserver(list=>{for(const x of list.getEntries())
                  metric.long+=Math.max(0,x.duration-50)}).observe({type:'longtask',buffered:true});
            """)
            for mode in ('cold','reload'):
                if mode=='cold':tab.goto(address,wait_until='load')
                else:tab.reload(wait_until='load')
                tab.wait_for_timeout(3200)
                sample=tab.evaluate("""()=>{
                  const requests=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')];
                  return {...metric,paint:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
                     transfer:requests.reduce((s,r)=>s+r.transferSize,0),
                     remote:requests.filter(r=>r.name.startsWith('https://')).length,
                     requests:requests.map(r=>[r.name.replace(location.origin,''),r.transferSize,r.decodedBodySize,Math.round(r.responseEnd)])};
                }""")
                data.append(dict(width=w,mode=mode,run=n+1,dpr=dpr,**sample))
                (out/(title+'-performance.json')).write_text(json.dumps(data,ensure_ascii=False),'utf8')
            tab.close()
        for mode in ['cold','reload']:
            group=[row for row in data if row['width']==w and row['mode']==mode]
            print(title,w,mode,{k:round(median(row[k]or 0 for row in group),4) for k in ['paint','largest','long','transfer','shift','remote']},flush=True)
    browser.close()
