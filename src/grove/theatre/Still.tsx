const frames:Record<string,[string,number]> = {
  maple:['/screens/maple-261c6e6774.png',71],
  mado:['/screens/mado-d6df4b3678.png',77],
  shavings:['/screens/shavings-3ca96bffe0.png',73],
  streetlight:['/screens/streetlight-6acdb9484f.png',78],
  threecups:['/screens/threecups-f16ad1c80d.png',85],
  commonroom:['/screens/commonroom-4134c4dcd1.png',81],
  landing:['/screens/landing-7d584423b7.png',82],
  soda:['/screens/soda-fa4237a979.png',86],
  waterletter:['/screens/waterletter-f1a54357ec.png',75],
  sora:['/screens/sora-c97ebde8da.png',81],
  tsuki:['/screens/tsuki-ca03f60d9e.png',98],
  eki:['/screens/eki-8c501014e8.png',74],
  desk:['/screens/desk-505630db93.png',74],
  ame:['/screens/ame-6301566e41.png',70],
  engawa:['/screens/engawa-10fb287245.png',70],
  scope:['/screens/scope-27e804a30b.png',76],
  diner:['/screens/diner-a2ea564a26.png',69],
  minato:['/screens/minato-3a7756228e.png',56],
  snow:['/screens/snow-fe09892f6c.png',67],
};

export function Still({name,priority=false}:{name:string;priority?:boolean}){
  const [file,x]=frames[name];
  return <img className="cinema-print" src={file} key={file} alt="" draggable={false}
    style={{objectPosition:x+'% center'}} decoding="async" loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'}/>;
}
