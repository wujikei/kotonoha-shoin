import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { unzipSync, zipSync } from 'fflate';

process.chdir(resolve(import.meta.dirname,'..'));
const origin='wujikei/kotonoha-shoin';
const tag='media-v1';
const cache='.work/packs';
const catalog='media-lock.json';
const groups={
  books:['facsimile'],
  exhibits:['prints','atlas/people'],
  relief:['atlas/terrain','atlas/cover','atlas/lights'],
  streets:['atlas/streets/0','atlas/streets/1','atlas/streets/2','atlas/streets/3'],
  views:['atlas/photo'],
  local:['atlas/album'],
  woodcuts:['atlas/prints'],
  voice:['voices'],
  ...Object.fromEntries(['first','folk','fairy','train'].map(id=>['tales-'+id,['recitals/'+id]])),
  ...Object.fromEntries(Array.from('akstnhmrx',id=>['dict-'+id,['diction/'+id]])),
};
const [mode,...options]=process.argv.slice(2);
const direct=mode==='restore' && options.includes('--no-cache');
const selected=direct?options.filter(id=>id!=='--no-cache'):options;
const retired='scripts/retired-media.json';
const earlier=JSON.parse(readFileSync(retired,'utf8'));
const sha=data=>createHash('sha256').update(data).digest('hex');
const index=existsSync(catalog)?JSON.parse(readFileSync(catalog,'utf8')):{};
const ids=selected.length?[...new Set(selected)]:Object.keys(groups).filter(id=>
  !/^(dict|tales)-/.test(id)||index[id]||(mode==='pack'&&existsSync('public/'+groups[id][0]))
);
if(!['pack','verify','restore'].includes(mode)||ids.some(id=>!Object.hasOwn(groups,id)))throw Error('Usage: node scripts/media.mjs pack|restore|verify [group ...] (restore: --no-cache)');
mkdirSync(cache,{recursive:true});

function writeAtomically(path,bytes){
  mkdirSync(dirname(path),{recursive:true});
  const tmp=path+'.'+randomUUID()+'.tmp';
  writeFileSync(tmp,bytes,{flag:'wx'});
  renameSync(tmp,path);
}

function valid(path,size,hash){
  return statSync(path,{throwIfNoEntry:false})?.size===size&&sha(readFileSync(path))===hash;
}
function files(group){
  return groups[group].flatMap(root=>readdirSync('public/'+root,{recursive:true,withFileTypes:true})
    .filter(f=>f.isFile()).map(f=>join(f.parentPath,f.name).replaceAll('\\','/').slice(7))).sort();
}
function listed(group) {
  return (index[group]??[]).flatMap(pack=>pack.files);
}

function checkRelative(path){
  if(path.split('/').some(part=>!part||part==='.'||part==='..')||/[:\\\0]/.test(path))throw Error(path);
}

function archivePrevious(group){
  const active=new Set(listed(group).map(row=>row[0]));
  for(const [path,size,hash] of earlier){
    if(active.has(path)||!groups[group].some(root=>path.startsWith(root+'/')))continue;
    checkRelative(path);
    if(!valid('public/'+path,size,hash))continue;
    const backup=join('.work','retired-media',randomUUID(),path);
    mkdirSync(dirname(backup),{recursive:true});
    renameSync('public/'+path,backup);
    console.log('旧版原件移至',backup);
  }
}

function pack(group){
  const before=listed(group);
  let batch={},members=[],size=0;
  const list=[];
  function close(){
    if(!members.length)return;
    const zip=zipSync(batch,{level:group==='voice'?2:0,mtime:new Date(2000,0,1)});
    const hash=sha(zip);
    const name=group+'-'+hash.slice(0,20)+'.zip';
    const path=join(cache,name);
    if(!valid(path,zip.length,hash))writeAtomically(path,zip);
    list.push({name,size:zip.length,sha256:hash,files:members});
    batch={};members=[];size=0;
  }
  const pending=new Set(files(group));
  for(const item of index[group]??[]){
    if(!valid(join(cache,item.name),item.size,item.sha256))continue;
    if(!item.files.every(([path,bytes,hash])=>pending.has(path)&&valid('public/'+path,bytes,hash)))continue;
    list.push(item);
    for(const [path] of item.files)pending.delete(path);
  }
  for(const relative of pending){
    const bytes=readFileSync('public/'+relative);
    if(size+bytes.length>72*1024*1024)close();
    batch[relative]=bytes;size+=bytes.length;
    members.push([relative,bytes.length,sha(bytes)]);
  }
  close();
  if(!list.length)throw Error('没有找到媒体：'+group);
  console.log(group,list.length+' packs, '+list.reduce((sum,p)=>sum+p.files.length,0)+' files');
  index[group]=list;
  const current=new Set(listed(group).map(row=>row[0]));
  for(const row of before){
    if(!current.has(row[0])&&!earlier.some(([path,,hash])=>path===row[0]&&hash===row[2]))earlier.push(row);
  }
}
async function download({name,size},dir){
  const gh=process.env.GH_PATH;
  if(!gh){
    const path=join(dir,name);
    const offset=statSync(path,{throwIfNoEntry:false})?.size??0;
    const resume=offset>0&&offset<size;
    const headers={'Accept-Encoding':'identity'};
    if(resume)headers.Range='bytes='+offset+'-';
    const url='https://github.com/'+origin+'/releases/download/'+tag+'/'+name;
    const res=await fetch(url,{headers});
    const partial=resume&&res.status===206&&res.headers.get('content-range')==='bytes '+offset+'-'+(size-1)+'/'+size;
    if(!partial&&res.status!==200){
      await res.body?.cancel();
      throw Error(name+'：下载失败，HTTP '+res.status);
    }
    await pipeline(res.body,createWriteStream(path,{flags:partial?'a':'w'}));
    return;
  }
  return new Promise((ok,fail)=>{
    const child=spawn(gh,['release','download',tag,'--repo',origin,'--pattern',name,'--dir',dir,'--clobber'],
      {stdio:'inherit',windowsHide:true});
    child.on('error',err=>fail(err.code==='ENOENT'?Object.assign(Error('未找到 GitHub CLI。请先安装 gh，或设置 GH_PATH。'),{code:err.code}):err));
    child.on('exit',code=>code===0?ok():fail(Error('下载失败，请检查网络和 gh auth status 显示的仓库权限，重跑 npm run restore：'+name)));
  });
}
async function readPack(group,item,number){
  if(!new RegExp('^'+group+'-[0-9a-f]{20}\\.zip$').test(item.name))throw Error(item.name);
  const path=join(cache,item.name);
  const checked=p=>{
    if(statSync(p,{throwIfNoEntry:false})?.size!==item.size)return;
    const data=readFileSync(p);
    if(sha(data)===item.sha256)return data;
  };
  const bytes=checked(path);
  if(bytes)return bytes;
  console.log('↓',group,number+'/'+index[group].length,item.name,(item.size/1048576).toFixed(1)+' MiB');
  const dir=join(cache,randomUUID());
  mkdirSync(dir);
  const temp=join(dir,item.name);
  try{
    for(let n=1;;n++){
      try{
        await download(item,dir);
        const data=checked(temp);
        if(!data)throw Error(item.name+' 文件校验不符');
        if(!direct)renameSync(temp,path);
        return data;
      }catch(err){
        if(n===4||err.code==='ENOENT')throw err;
        console.log(item.name,'等待重试',n+'/3');
        await delay(n*3500);
      }
    }
  }finally{
    if(existsSync(temp))unlinkSync(temp);
    rmdirSync(dir);
  }
}
async function restore(group,item,missing,number){
  const bytes=await readPack(group,item,number);
  const wanted=new Set(missing.map(row=>row[0]));
  const contents=unzipSync(bytes,{filter:f=>wanted.has(f.name)});
  for(const [f,size,hash] of missing){
    if(!groups[group].some(prefix=>f.startsWith(prefix+'/')))throw Error(f);
    checkRelative(f);
    if(contents[f]?.length!==size||sha(contents[f])!==hash)throw Error(f+' 不是清单中的原件');
  }
  for(const [f] of missing)writeAtomically('public/'+f,contents[f]);
}

if(mode==='pack'){
  for(const id of ids)pack(id);
  const history='[\n '+earlier.map(row=>JSON.stringify(row)).join(',\n ')+'\n]\n';
  if(history!==readFileSync(retired,'utf8'))writeAtomically(retired,history);
  const data=Object.fromEntries(Object.keys(groups).filter(k=>index[k]).map(k=>[k,index[k]]));
  writeAtomically(catalog,JSON.stringify(data,null,1).replace(/\[\n\s+("[^"]+"),\n\s+(\d+),\n\s+("[a-f0-9]+")\n\s+\]/g,'[$1,$2,$3]')+'\n');
}else{
  let total=0;
  for(const group of ids){
    if(!index[group]?.length)throw Error('未找到媒体清单：'+group);
    let count=0;
    let next=0;
    let failure;
    async function worker(){
      while(next<index[group].length&&!failure){
        const number=++next;
        const item=index[group][number-1];
        const missing=item.files.filter(([path,size,hash])=>!valid('public/'+path,size,hash));
        if(missing.length){
          if(mode==='verify')throw Error(item.name+': '+missing[0][0]+' 缺失或有改动');
          await restore(group,item,missing,number);
        }
        count+=item.files.length;
      }
    }
    const run=()=>worker().catch(err=>{failure??=err;});
    await Promise.all([run(),run()]);
    if(failure)throw failure;
    if(mode==='restore')archivePrevious(group);
    console.log(group,count,'OK');
    total+=count;
  }
  console.log(total+' 份原件已核对');
}
