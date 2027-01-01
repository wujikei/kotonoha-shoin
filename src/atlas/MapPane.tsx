import { Dialog } from '../components/ui/Dialog';
import { installed } from '../lib/pocket';
import { hosted } from '../lib/online';
import { coverNames,inks,swatch,type BaseMap } from './cover';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Columns2, Crosshair, Focus, Info, Layers3, MapPinned, MapPinOff, MapPin, Minus, Plus, Search, Check } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { navigate, type Navigator } from './gesture';
import { eraTitle, layers, link, spotLink, years, type City, type Gazetteer, type Layer, type Spot, type Era } from './gazetteer';
import { collection, type Scene } from './lines';
import { closest, paintLabels, scaleBar, type Hit, type Rect } from './labels';
import { terrain } from './relief';
import { metersAt, type Camera, type Point } from './space';
import { EraCurtain } from './EraCurtain';
import { isPost } from './postRoads';
import { detailAt } from './streetGrid';

function sheet(canvas:HTMLCanvasElement,base:HTMLCanvasElement,ratio:number,options?:CanvasRenderingContext2DSettings){
  if(canvas.width!==base.width)canvas.width=base.width;
  if(canvas.height!==base.height)canvas.height=base.height;
  const ctx=canvas.getContext('2d',options)!;
  ctx.resetTransform();
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  return ctx;
}

function streetZoom(anchor: City | Spot, db:Gazetteer) {
  if (installed('streets')) return 450;
  const limit=400/metersAt(anchor.y);
  return db.cities.some(c=>Math.abs(c.x-anchor.x)<limit && Math.abs(c.y-anchor.y)<limit) ? 520 : 105;
}

export function MapPane({db,selected,path,roadLines,spread,lessons,spot,group,layer,era,select,reveal,directory,info,base,changeBase}:{
  lessons?:Scene['lessons'];roadLines?:Point[][];group?:string;base?:BaseMap;changeBase:(map:BaseMap)=>void;
  db:Gazetteer;selected?:City;path?:(City|Spot)[];spread?:Map<string,number>;spot?:Spot;layer:Layer;era:Era;select:(city?:City)=>void;directory:()=>void;reveal:()=>void;info:()=>void;
}) {
  const {profile}=useStudy();
  const historic=layer==='period'&&era!==2026;
  const mode=historic?'terrain':base??(profile.theme==='yozakura'?'lights':'terrain');
  const lit=mode==='lights';
  const theme=lit?'yozakura':profile.theme;
  const map=useRef<HTMLElement>(null);
  const ground=useRef<HTMLCanvasElement>(null);
  const labels=useRef<HTMLCanvasElement>(null);
  const old=useRef<HTMLCanvasElement>(null);
  const now=useRef<HTMLCanvasElement>(null);
  const caption=useRef<HTMLDivElement>(null);
  const compass=useRef<HTMLElement>(null);
  const probe=useRef<HTMLOutputElement>(null);
  const incline=useRef<HTMLButtonElement>(null);
  const ruler=useRef<HTMLElement>(null);
  const navigator=useRef<Navigator>(null);
  const stored=useRef<Camera>(undefined);
  const current=useRef('');
  const [error,warn]=useState(false);
  const [attempt,retry]=useState(0);
  const [ready,confirm]=useState(false);
  const canWalk=mode!=='cover'&&!['period','old','rivers','nature'].includes(layer)&&!path;
  const streetLayer=useEffectEvent(()=>canWalk);
  const motion=useEffectEvent(()=>profile.ambient);
  const [cluster,choose]=useState<City[]>();
  const [choosing,open]=useState(false);
  const [street,streetMode]=useState(false);
  const [close,closeMode]=useState(false);
  const [detailed,detail]=useState(false);
  const [compare,compareToNow]=useState(false);
  const comparing=compare&&historic&&detailed;
  const wards=useMemo(()=>selected?.name.endsWith('市')?new Set(db.cities.filter(c=>c.name.startsWith(selected.name+' ')).map(c=>c.id)):undefined,[db,selected]);
  const [muted,mute]=useState(false);
  const toggleNames=canWalk&&close&&(layer==='venues'||layer==='places');
  const position=useEffectEvent(():Scene=>({selected,path,roadLines,spread,lessons,spot,era,layer,wards,group,muted:toggleNames&&muted}));
  const showCard=useEffectEvent(reveal);
  useEffect(()=>{
    if(!choosing) return;
    const close=(e:Event)=>{if(!(e.target as HTMLElement).closest('.map-chooser'))open(false);};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')open(false);};
    document.addEventListener('pointerdown',close);
    document.addEventListener('keydown',key);
    return ()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key);};
  },[choosing]);
  useEffect(()=>{
    if(!cluster)return;
    const clear=()=>choose(undefined);
    window.addEventListener('hashchange',clear);
    return ()=>window.removeEventListener('hashchange',clear);
  },[cluster]);
  const pick=useEffectEvent(select);

  useEffect(()=>{
    const surface=ground.current!,overlay=labels.current!,land=map.current!;
    const tip=probe.current!;
    let hits:Hit[]=[];
    let hover='',drawn=false,painted='';
    let exclude:Rect[]=[];
    let previous=false,level=-1;
    let dwell=0,lastHint=0,settling=0;
    let hint:Point|undefined;
    const layout=()=>{
      const rect=overlay.getBoundingClientRect();
      exclude=Array.from(land.querySelectorAll('.cartouche')).map(el=>{
        const b=el.getBoundingClientRect();
        return [b.left-rect.left-1,b.top-rect.top-1,b.right-rect.left+1,b.bottom-rect.top+1];
      });
    };
    const actual=terrain(surface,overlay,theme,mode,()=>orbit.redraw(),()=>warn(true));
    const ctx=actual.overlay;
    const features=collection(()=>orbit.redraw(),()=>warn(true));
    const orbit=navigate(overlay,{
      motion:()=>motion(),
      paint(view,destination,zoomAnchor) {
        // Suspense can detach refs while the last paint is still queued.
        if(labels.current!==overlay)return;
        const scene=position();
        const roads=streetLayer();
        const key=[view.x,view.y,view.scale,view.tilt,view.rotation,scene.layer,scene.era,scene.group,scene.muted].join();
        if(key!==painted) {
          tip.hidden=true;
          clearTimeout(dwell);
          hint=undefined;
          clearTimeout(settling);
          settling=hosted && roads && view.scale>=5 ? window.setTimeout(()=>{
            settling=0;
            orbit.redraw();
          },185) : 0;
        }
        painted=key;
        scene.street=roads&&scene.layer==='places'&&view.scale>=85;
        const next=roads&&view.scale>=detailAt[0]?view.scale>=82?2:1:0;
        if(level!==next){streetMode(next>0);closeMode(next>1);level=next;}
        ctx.resetTransform();
        ctx.clearRect(0,0,overlay.width,overlay.height);
        if(actual.draw(view,roads,destination,scene.spot??scene.selected,zoomAnchor,hint,!!settling)&&!drawn){drawn=true;confirm(true);}
        ctx.setTransform(view.ratio,0,0,view.ratio,0,0);
        scene.split=!!old.current;
        const ink=old.current?sheet(old.current,overlay,view.ratio,actual.inkOptions):ctx;
        const today=now.current?sheet(now.current,overlay,view.ratio,actual.inkOptions):undefined;
        const {spots,history,periodTarget,modern,modernTarget}=features.render(ink,view,theme,scene,actual.altitude,today,!!settling);
        hits=paintLabels(ink,view,theme,actual.altitude,db,scene,hover,exclude,spots,history,periodTarget);
        if(today){
          paintLabels(today,view,theme,actual.altitude,db,scene,hover,exclude,[],modern,modernTarget);
          caption.current!.querySelectorAll('b').forEach((node,index)=>{
            const label=(index?modernTarget:periodTarget)?.name??(scene.selected?'—':'');
            if(node.textContent!==label)node.textContent=label;
          });
        }
        const isDetailed=view.scale>=1.48;
        if(isDetailed!==previous)detail(isDetailed);
        previous=isDetailed;
        const angle='rotate('+view.rotation+'rad)';
        const label=view.tilt===0?'平面':view.tilt<.72?'立体':'斜观';
        if(compass.current!.style.transform!==angle) compass.current!.style.transform=angle;
        if(incline.current!.textContent!==label) incline.current!.textContent=label;
        const bar=scaleBar(view);
        if(ruler.current!.textContent!==bar.label) ruler.current!.textContent=bar.label;
        ruler.current!.style.width=bar.width+'px';
      },
      resize(view) {
        const w=Math.round(view.w*view.ratio), h=Math.round(view.h*view.ratio);
        for(const c of [surface,overlay]) {
          if(c.width!==w)c.width=w;
          if(c.height!==h)c.height=h;
        }
        layout();
      },
      target(p,touch) {
        const hit=closest(hits,p,touch?24:9);
        const scene=position();
        if(hit?.cluster){
          tip.hidden=true;
          choose(hit.cluster);
          return;
        }
        if(hit) {
          const object=hit.target;
          if('topic' in object) {
            window.location.hash=spotLink(object)+(scene.group?'/'+scene.group:'');
            showCard();
          }
          else if(object===scene.selected&&!scene.spot) orbit.focus(object.x,object.y,Math.max(orbit.view.scale,12));
          else pick(object);
          return;
        }
        const {point,current,river,province,historical}=features.pick(p,touch?14:6);
        if(river){window.location.hash=spotLink(river);showCard();}
        else if(current&&db.byId.has(current.id)) pick(db.byId.get(current.id));
        else if(province||historical) orbit.focus(point[0],point[1],Math.max(3.4,orbit.view.scale*2));
        else if(orbit.view.scale<2) {
          const candidates=db.cities.filter(c=>Math.hypot(c.x-point[0],c.y-point[1])*orbit.view.scale<11);
          if(candidates.length)orbit.focus(point[0],point[1],3.4);
        }
      },
      hover(p) {
        clearTimeout(dwell);
        if(!p){tip.hidden=true;if(hover){hover='';orbit.redraw();}return false;}
        const {point,current,province,historical,river}=features.pick(p);
        if(hosted&&streetLayer()&&orbit.view.scale>=5&&orbit.view.scale<80) {
          dwell=window.setTimeout(()=>{
            if(document.hidden||performance.now()-lastHint<1100)return;
            lastHint=performance.now();
            hint=point;
            orbit.redraw();
          },215);
        }
        const marker=closest(hits,p,6);
        const target=marker?.target||river;
        const id=target?.id||'';
        if(id!==hover) {hover=id;orbit.redraw();}
        const now=current&&db.byId.get(current.id);
        const name=target?.name||now?.name||province?.name;
        const kana=target?('pref'in target||target.topic!=='pictures'?target.kana:''):now?.kana;
        const scene=position();
        let text=name||'';
        if(marker?.cluster)text=marker.cluster.slice(0,3).map(c=>c.name).join(' · ')+(marker.cluster.length>3?'…':'');
        else if(historical&&scene.era!==2026) {
          const past=scene.era==='kuni'?historical.name:historical.id;
          text=eraTitle(scene.era)+'  '+past+(now?'\n今　'+now.name:'');
        } else if(text){
          if(kana)text+='　'+kana;
          if(target===river&&river&&now)text+='\n'+now.name;
          if(current&&mode==='cover') {
            const name=coverNames[actual.landClass(...point)];
            if(name)text+='\n地表　'+name;
          }
          if(scene.lessons?.[id])text+='\n'+scene.lessons[id].title;
          const entries=scene.spread?.get(id);
          if(entries)text+='\n检索命中　'+entries+' 条';
          if(current&&!target)text+='\n约 '+Math.round(actual.elevation(...point))+' m';
        }
        if(tip.textContent!==text)tip.textContent=text;
        tip.hidden=!text;
        if(text){
          const right=p[0]>orbit.view.w*.58;
          const bottom=p[1]>orbit.view.h-88;
          tip.style.left=p[0]+(right?-12:12)+'px';
          tip.style.top=p[1]+(bottom?-14:16)+'px';
          tip.style.transform='translate('+(right?'-100%':'0')+','+(bottom?'-100%':'0')+')';
        }
        return !!(id||current||historical||province);
      },
    },stored.current);
    const controls=new MutationObserver(()=>{layout();orbit.redraw();});
    controls.observe(land,{childList:true});
    const buttons=new ResizeObserver(()=>{layout();orbit.redraw();});
    land.querySelectorAll('.cartouche').forEach(el=>buttons.observe(el));
    navigator.current=orbit;
    return ()=>{
      if (orbit.view) stored.current=orbit.overview?undefined:{...orbit.view};
      clearTimeout(dwell);
      clearTimeout(settling);
      buttons.disconnect();controls.disconnect();orbit.dispose();actual.dispose();features.dispose();
    };
  },[theme,mode,db,attempt]);

  useEffect(()=>{
    const orbit=navigator.current!;
    orbit.redraw();
    const anchor=spot??selected;
    const id=path?'trail:'+path.map(p=>p.id).join('-')+':'+(selected?.id||''):spot?spot.topic+spot.id+spot.cid+':'+spot.lng+','+spot.lat:selected?selected.id+(layer==='venues'?':streets':''):'';
    if(!orbit.view||current.current===id) return;
    if(path&&!anchor) {
      const points=path.length?path.map((c):Point=>[c.x,c.y]):roadLines?.flat();
      if(!points?.length)return;
      orbit.follow(points,!current.current&&!ready);
    }
    else if(anchor) {
      const scale=roadLines?10:path?2.95:spot?.topic==='venues'?streetZoom(spot,db):spot?(spot.topic==='rivers'?5.2:spot.topic==='nature'?8:16):layer==='venues'?45:Math.min(10,Math.min(orbit.view.h,orbit.view.w)/84);
      const near=Math.hypot(anchor.x-orbit.view.x,anchor.y-orbit.view.y)*orbit.view.scale<orbit.view.w;
      orbit.focus(anchor.x,anchor.y,near?Math.max(scale,orbit.view.scale):scale,!current.current&&orbit.overview&&!ready);
    } else orbit.reset();
    current.current=id;
  },[selected,ready,spot,layer,era,path,roadLines,spread,lessons,group,toggleNames,muted,db,comparing]);

  return <section ref={map} className="atlas-map" data-lessons={!!lessons||undefined} data-street={street?'true':undefined} data-palette={theme} aria-label="立体地图">
    <canvas ref={ground} className="atlas-ground" aria-hidden/>
    <canvas ref={labels} className="atlas-ink" tabIndex={0} aria-label="日本地图。方向键平移，加减号缩放，方括号旋转，Home 回到全国。也可以从地名索引选择。"/>
    {comparing&&<EraCurtain era={era} old={old} now={now} caption={caption}/>}
    <output lang="ja" ref={probe} className="map-probe" hidden aria-hidden/>
    {!ready&&!error&&<div className="atlas-loading" role="status">正在展开地形…</div>}
    {error&&<button type="button" className="atlas-loading" onClick={()=>{warn(false);retry(n=>n+1);}}>部分图层未加载 · 重试</button>}
    <button className="map-lookup cartouche" onClick={directory} aria-label="搜索地名与地区索引"><Search/>地名与风物志</button>
    <div className="map-chooser cartouche">
      <button onClick={()=>open(!choosing)} aria-label="地图图层" aria-expanded={choosing}><Layers3/>{layer==='places'?'图层':layers[layer]}</button>
      {choosing&&<div className="layer-list">
        {!historic&&<div className="base-picker">
          <button aria-pressed={mode==='terrain'} onClick={()=>{changeBase('terrain');open(false);}}>地势图</button>
          <button aria-pressed={mode==='cover'} onClick={()=>{changeBase('cover');open(false);}}>地表分布</button>
          <button aria-pressed={lit} onClick={()=>{changeBase('lights');open(false);}}>夜间灯光</button>
        </div>}
        <div className="layer-options">{(Object.entries(layers) as [Layer,string][]).map(([key,text])=><a key={key}
          href={link(isPost(selected)?selected.town.id:selected?.id,key,key==='period'?1920:undefined)} aria-current={key===layer?'true':undefined} onClick={()=>open(false)}>
          <span>{text}</span>{layer===key&&<Check/>}
        </a>)}</div>
        {(!installed('streets')||!installed('ground'))&&<a className="map-volumes" href="#vault/settings">管理离线地图 →</a>}
      </div>}
    </div>
    {layer==='period'&&detailed&&<button type="button" className="era-toggle cartouche" aria-label="今昔区划对照"
      aria-pressed={comparing} onClick={()=>{
        if(era===2026)window.location.hash=link(isPost(selected)?selected.town.id:selected?.id,'period',1920);
        compareToNow(!comparing);
      }}><Columns2/><span>{comparing?'收起对照':'今昔对照'}</span></button>}
    {layer==='period'&&<div className="year-strip cartouche">
      {years.map(year=><a href={link(isPost(selected)?selected.town.id:selected?.id,layer,year)} key={year} onClick={()=>{if(year===2026)compareToNow(false);}} aria-current={era===year?'date':undefined}>{eraTitle(year)}</a>)}
      {!detailed&&era!=='kuni'&&<span>放大或选择城市，查看当年区划</span>}
    </div>}
    {mode==='cover'&&<details className="cover-key cartouche">
      <summary>地表图例 <span>ESA · 2021</span></summary>
      <div>{coverNames.map((title,i)=>i?<span key={i}><i style={{background:swatch(inks[theme],i)}}/>{title}</span>:null)}
        <button onClick={info}>数据说明</button></div>
    </details>}
    {lit&&<button onClick={info} title="NASA Earth Observatory · 2016 年卫星夜光" className="night-legend">{canWalk&&close?'街灯示意':'NASA · 2016 夜光'}</button>}
    {layer==='nature'&&<a className="gsi-note" target="_blank" rel="noreferrer" href="https://maps.gsi.go.jp/3d/mountain/mountain.html">山岳：国土地理院（加工）</a>}
    <div className="map-nav cartouche">
      <button className="map-north" onClick={()=>navigator.current?.turn(0)} title="正北向上" aria-label="正北向上"><i ref={compass}>N</i></button>
      <button title="切换视角：立体、斜观、平面" aria-label="切换地形视角" ref={incline} onClick={()=>navigator.current?.tilt()}>立体</button>
    </div>
    <div className="map-zoom cartouche">
      {selected&&<button title="定位当前城市" aria-label="定位当前城市" onClick={()=>navigator.current?.focus(spot?.x??selected.x,spot?.y??selected.y,10)}><MapPinned/></button>}
      <button onClick={()=>navigator.current?.zoomBy(1.85)} aria-label="放大"><Plus/></button>
      <button onClick={()=>navigator.current?.zoomBy(1/1.85)} aria-label="缩小"><Minus/></button>
      <button title="回到全国" aria-label="回到全国" onClick={()=>{navigator.current?.reset();select();}}><Focus/></button>
    </div>
    {street&&canWalk&&close&&!installed('streets')&&<a className="street-expand cartouche" href="#vault/settings">中心街区 · 扩展地图</a>}
    {street&&canWalk&&<a className="street-rights cartouche" lang="en" target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>}
    {lessons&&cluster?.every(c=>path?.includes(c))&&<Dialog className="map-neighbors" title="这一带的练习" close={()=>choose(undefined)}>
      <div>
        {cluster.map(town=><button key={town.id} onClick={()=>{choose(undefined);select(town);}}>
          <span lang="ja"><b>{town.name}</b><small>{town.kana}</small></span>
          <span>{lessons[town.id].title}</span>
        </button>)}
        <button onClick={()=>{
          navigator.current?.follow(cluster.map(c=>[c.x,c.y]));
          choose(undefined);
        }}><Plus/>在地图上拉近</button>
      </div>
    </Dialog>}
    {!lessons&&<div className="map-islands cartouche">
      {selected&&canWalk?<button className="street-shortcut" disabled={!ready} onClick={()=>{
        const anchor=spot??selected;
        navigator.current?.focus(anchor.x,anchor.y,close?9:streetZoom(anchor,db));
      }}><MapPinned/>{close?'看全城':'到街上'}</button>:toggleNames?null:<><Crosshair/>
      <button onClick={()=>navigator.current?.islands('south')}>南西诸岛</button>
      <button onClick={()=>navigator.current?.islands('east')}>小笠原</button></>}
      {toggleNames&&<button className="street-names" title={muted?'显示街巷标注':'隐藏街巷标注'} aria-label={muted?'显示街巷标注':'隐藏街巷标注'} onClick={()=>mute(!muted)}>{muted?<MapPin/>:<MapPinOff/>}</button>}
    </div>}
    <div className="map-attribution cartouche">
      <span ref={ruler}/><button title="地图图例与资料来源" aria-label="图例与资料来源" onClick={info}><Info/></button>
    </div>
  </section>;
}
