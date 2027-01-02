import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { atlasTables } from '../src/lib/atlasTables.ts';

if (process.env.GITHUB_REPOSITORY==='wujikei/wujikei.github.io' || process.env.KOTO_PAGES==='1') {
  const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const html=readFileSync('dist/index.html','utf8');
  if (!/^[a-f0-9]{40}$/.test(revision) || !html.includes('<head>')) throw Error('Expected a built edition');
  let before=0, after=0, count=0;
  const tables=['lexicon','books/boundaries','word-audio','relations','weave',...atlasTables.map(key=>'atlas/'+key)];
  for(const dir of tables) {
    const root='dist/'+dir+'/';
    const files=readdirSync(root,{recursive:true}).filter(name=>name.endsWith('.json'));
    if (!files.length) throw Error('Missing index: '+dir);
    for(const name of files) {
      const file=root+name;
      const input=readFileSync(file);
      const payload=gzipSync(input,{level:7});
      writeFileSync(file+'.tmp',payload);
      if(!input.equals(gunzipSync(readFileSync(file+'.tmp'))))throw Error(file);
      renameSync(file+'.tmp',file.slice(0,-5)+'.idx');
      unlinkSync(file);
      before+=input.length;
      after+=payload.length;
      count++;
    }
  }
  writeFileSync('dist/index.html',html.replace('<head>','<head><meta name="shoin-index" content="'+revision+'">'));
  console.log('Verified',count,'text indexes:',before,'->',after,'bytes');
}
