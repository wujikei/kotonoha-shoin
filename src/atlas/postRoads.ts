import { useMemo } from 'react';
import { normalize, useData, type City, type Gazetteer } from './gazetteer';
import { xy, type Point } from './space';

export type Waypoint = [string,string,string,string,string,number,number,string];
export type Post = City & {
  town:City;
  roadId:string;
  sid:string;
  order:number;
  old:string;
  code:string;
};
export type Road = {
  id:string;
  name:string;
  alt:string;
  origin:string;
  dest:string;
  posts:Waypoint[];
  tracks:number;
};

export function postLink(id?:string,order?:number){
  return '#atlas/road'+(id?'/'+id+(order?'/'+order:''):'');
}

export function postAt(db:Gazetteer,road:Road,i:number):Post{
  const [sid,name,kana,old,townId,lng,lat,code]=road.posts[i];
  const [x,y]=xy(lng,lat);
  const town=db.byId.get(townId)!;
  return { ...town,x,y,lng,lat,name,kana,label:name,town,old,code,sid,id:road.id+'-'+(i+1),roadId:road.id,order:i+1 };
}

export const isPost=(c?:City):c is Post=>!!c&&'roadId' in c;

function decode(numbers:number[]):Point[]{
  const points:Point[]=[];
  let x=0,y=0;
  for(let i=0;i<numbers.length;i+=2){
    x+=numbers[i];
    y+=numbers[i+1];
    points.push([x/10000,y/10000]);
  }
  return points;
}

export function useRoad(db:Gazetteer,route:string[],kiso:boolean){
  const active=route[0]==='road';
  const {data,failed,retry}=useData<Road[]>(active||kiso?'postroads':'');
  const road=active||kiso?data?.find(r=>r.id===(kiso?'R002':route[1])):undefined;
  const posts=useMemo(()=>{
    if(!road)return;
    const all=road.posts.map((_,i)=>postAt(db,road,i));
    return kiso?all.slice(33,44).reverse():all;
  },[db,road,kiso]);
  const track=kiso?'kiso':road?.tracks?road.id:'';
  const line=useData<number[][]>(track?'routes/'+track:'');
  const paths=useMemo(()=>road?line.data?.map(decode)??[]:undefined,[road,line.data]);
  const post=kiso?posts?.find(p=>p.town.id===route[2]&&p.order===Number(route[3]))??
    posts?.find(p=>p.town.id===route[2]):posts?.[Number(route[2])-1];
  return {active,data,road,posts,post,paths,failed,retry,line};
}

export const roadTerm=(s:string)=>normalize(s).replaceAll('东','東').replaceAll('驿','駅').replaceAll('马','馬')
  .replaceAll('笼','籠').replaceAll('户','戸').replaceAll('曾','曽').replaceAll('岛','島').replaceAll('桥','橋')
  .replaceAll('贽','贄').replaceAll('泽','沢').replaceAll('冈','岡').replaceAll('县','県')
  .replaceAll('关','関').replaceAll('广','広').replaceAll('鸟','鳥').replaceAll('汤','湯').replaceAll('间','間');
