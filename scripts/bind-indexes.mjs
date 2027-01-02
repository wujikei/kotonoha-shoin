import { execFileSync } from 'node:child_process';
import { deepStrictEqual } from 'node:assert';
import { existsSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { atlasTables } from '../src/lib/atlasTables.ts';

let before=0, after=0, count=0;

function bind(file, inputs=[readFileSync(file)]) {
  const parts=inputs.map(bytes=>gzipSync(bytes,{level:7}));
  writeFileSync(file+'.tmp',Buffer.concat(parts));
  const archive=readFileSync(file+'.tmp');
  let next=0;
  const blocks=parts.map((part,i)=>{
    const start=next;
    next+=part.length;
    if(!inputs[i].equals(gunzipSync(archive.subarray(start,next))))throw Error(file+' block '+i);
    return [start,next-1];
  });
  renameSync(file+'.tmp',file.slice(0,-5)+'.idx');
  unlinkSync(file);
  before+=inputs.reduce((n,input)=>n+input.length,0);
  after+=archive.length;
  count++;
  return blocks;
}

function books(){
  for(const name of readdirSync('dist/books').filter(name=>name.endsWith('.json'))){
    const file='dist/books/'+name;
    const index='dist/books/outline/'+name;
    if(!existsSync(index)){
      bind(file);
      continue;
    }
    // Each 24-page unit must remain independently seekable, even from the middle of a novel.
    const input=readFileSync(file);
    const outline=JSON.parse(readFileSync(index));
    const units=outline.chunks.map(([lo,hi])=>Buffer.concat([Buffer.from('['),input.subarray(lo,hi+1),Buffer.from(']')]));
    const pages=units.flatMap((bytes,i)=>{
      const group=JSON.parse(bytes);
      if(group.length!==24 && i!==units.length-1)throw Error('Unexpected page count: '+file);
      return group;
    });
    deepStrictEqual({sources:outline.sources,pages},JSON.parse(input));
    outline.blocks=bind(file,units);
    bind(index,[Buffer.from(JSON.stringify(outline))]);
  }
}

if (process.env.GITHUB_REPOSITORY==='wujikei/wujikei.github.io' || process.env.KOTO_PAGES==='1') {
  const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const html=readFileSync('dist/index.html','utf8');
  if (!/^[a-f0-9]{40}$/.test(revision) || !html.includes('<head>')) throw Error('Expected a built edition');
  const tables=['lexicon','books/boundaries','word-audio','relations','weave',...atlasTables.map(key=>'atlas/'+key)];
  if(existsSync('dist/atlas/venue-cells'))tables.push('atlas/venue-cells');
  for(const dir of tables) {
    const root='dist/'+dir+'/';
    const files=readdirSync(root,{recursive:true}).filter(name=>name.endsWith('.json'));
    if (!files.length) throw Error('Missing index: '+dir);
    for(const name of files)bind(root+name);
  }
  books();
  writeFileSync('dist/index.html',html.replace('<head>','<head><meta name="shoin-index" content="'+revision+'">'));
  console.log('Verified',count,'text indexes:',before,'->',after,'bytes');
}
