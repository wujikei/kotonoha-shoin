import http from 'node:http';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { site } from './static-site.mjs';

const root=await mkdtemp(path.join(tmpdir(),'kotonoha-'));
const page='言の葉'.repeat(257);
await writeFile(path.join(root,'index.html'),page);
await writeFile(path.join(root,'地図.dat'),'0123456789');
await writeFile(path.join(root,'novel.json'),page.repeat(360));
const server=http.createServer(site(root));
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port+'/';
const get=(file,headers,method='GET')=>fetch(base+file,{method,headers});
try {
  const main=await get('',{'Accept-Encoding':'gzip'});
  const etag=main.headers.get('etag');
  assert.equal(main.headers.get('content-encoding'),'gzip');
  assert.equal(await main.text(),page);
  assert.equal((await get('',{'If-None-Match':etag,'Accept-Encoding':'gzip'})).status,304);
  assert.equal((await get('',{'Accept-Encoding':'gzip;q=0'})).headers.get('content-encoding'),null);
  const map='地図.dat';
  const meta=await get(map,{},'HEAD');
  assert.equal(meta.headers.get('content-length'),'10');
  assert.equal(await meta.text(),'');
  for(const [range,expected] of [['2-4','234'],['8-','89'],['-3','789'],['9-20','9']]) {
    const part=await get(map,{Range:'bytes='+range});
    assert.equal(part.status,206);
    assert.equal(await part.text(),expected);
  }
  for(const invalid of ['bytes=-','bytes=5-3','bytes=10-','bytes=-0'])assert.equal((await get(map,{Range:invalid})).status,416);
  assert.equal(await (await get(map,{Range:'bytes=0-2','If-Range':'"old"'})).text(),'0123456789');
  assert.equal((await get('not-a-book.json')).status,404);
  assert.equal((await get('%FF')).status,400);
  const full=await get('novel.json',{'Accept-Encoding':'gzip'});
  assert.equal(full.headers.get('content-encoding'),'gzip');
  assert.equal(await full.text(),page.repeat(360));
  const chunk=await get('novel.json?v=1',{Range:'bytes=0-8'});
  assert.equal(chunk.status,206);
  assert.equal(chunk.headers.get('content-encoding'),null);
  assert.equal(await chunk.text(),'言の葉');
  await writeFile(path.join(root,'index.html'),'新装版'+page);
  assert.equal(await (await get('',{'If-None-Match':etag})).text(),'新装版'+page);
  console.log('OK: UTF-8, gzip, headers, byte ranges, misses and rebuilds');
} finally {
  await new Promise(resolve=>server.close(resolve));
  for(const file of ['index.html','地図.dat','novel.json'])await rm(path.join(root,file));
  const { rmdir }=await import('node:fs/promises');
  await rmdir(root);
}
