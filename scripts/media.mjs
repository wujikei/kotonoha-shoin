import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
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
};
const [mode,...selected]=process.argv.slice(2);
const sha=data=>createHash('sha256').update(data).digest('hex');
const index=existsSync(catalog)?JSON.parse(readFileSync(catalog,'utf8')):{};
const ids=selected.length?selected:Object.keys(groups);
if(!['pack','verify','restore'].includes(mode)||ids.some(id=>!Object.hasOwn(groups,id)))throw Error('Usage: node scripts/media.mjs pack|restore|verify [group ...]');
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
function pack(group){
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
}
function download(name,dir){
  const local=join(process.env.LOCALAPPDATA||homedir(),'GitHubCLI','bin','gh.exe');
  const gh=process.env.GH_PATH||(existsSync(local)?local:'gh');
  return new Promise((ok,fail)=>{
    const child=spawn(gh,['release','download',tag,'--repo',origin,'--pattern',name,'--dir',dir,'--clobber'],
      {stdio:'inherit',windowsHide:true});
    child.on('error',fail);
    child.on('exit',code=>code===0?ok():fail(Error('请用 gh auth login 登录可访问此仓库的 GitHub 账号，然后重试：'+name)));
  });
}
async function restore(group,item,missing){
  if(!new RegExp('^'+group+'-[0-9a-f]{20}\\.zip$').test(item.name))throw Error(item.name);
  const path=join(cache,item.name);
  const local=()=>valid(path,item.size,item.sha256);
  if(!local()){
    console.log('↓',item.name,(item.size/1048576).toFixed(1)+' MiB');
    const dir=join(cache,randomUUID());
    mkdirSync(dir);
    const temp=join(dir,item.name);
    for(let n=0;n<4;n++){
      try{
        await download(item.name,dir);
        if(!valid(temp,item.size,item.sha256))throw Error(item.name+' 文件校验不符');
        renameSync(temp,path);
        break;
      }catch(err){
        if(n===3||err.code==='ENOENT')throw err;
        await delay((n+1)*3500);
      }
    }
  }
  const bytes=readFileSync(path);
  if(sha(bytes)!==item.sha256)throw Error(item.name+' 校验失败');
  const wanted=new Set(missing.map(row=>row[0]));
  const contents=unzipSync(bytes,{filter:f=>wanted.has(f.name)});
  for(const [f,size,hash] of missing){
    if(!groups[group].some(prefix=>f.startsWith(prefix+'/'))||f.split('/').some(part=>!part||part==='..')||/[:\\\0]/.test(f))throw Error(f);
    if(contents[f]?.length!==size||sha(contents[f])!==hash)throw Error(f+' 不是清单中的原件');
  }
  for(const [f] of missing)writeAtomically('public/'+f,contents[f]);
}

if(mode==='pack'){
  for(const id of ids)pack(id);
  const data=Object.fromEntries(Object.keys(groups).filter(k=>index[k]).map(k=>[k,index[k]]));
  writeAtomically(catalog,JSON.stringify(data,null,1).replace(/\[\n\s+("[^"]+"),\n\s+(\d+),\n\s+("[a-f0-9]+")\n\s+\]/g,'[$1,$2,$3]')+'\n');
}else{
  let total=0;
  for(const group of ids){
    if(!index[group]?.length)throw Error('未找到媒体清单：'+group);
    let count=0;
    for(const item of index[group]){
      const missing=item.files.filter(([path,size,hash])=>!valid('public/'+path,size,hash));
      if(missing.length){
        if(mode==='verify')throw Error(item.name+': '+missing[0][0]+' 缺失或有改动');
        await restore(group,item,missing);
      }
      count+=item.files.length;
    }
    console.log(group,count,'OK');
    total+=count;
  }
  console.log(total+' 份原件已核对');
}
