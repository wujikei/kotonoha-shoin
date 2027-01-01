import fs from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { gzip, createGzip } from 'node:zlib';

const compress = promisify(gzip);
const mime = {
  '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.txt':'text/plain; charset=utf-8',
  '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.gif':'image/gif',
  '.webp':'image/webp', '.avif':'image/avif', '.ico':'image/x-icon', '.woff2':'font/woff2', '.woff':'font/woff',
  '.wav':'audio/wav', '.flac':'audio/flac', '.mp3':'audio/mpeg', '.dat':'application/octet-stream', '.pdf':'application/pdf',
  '.wasm':'application/wasm',
};
const text = new Set(['.html','.js','.css','.json','.txt','.svg']);

function range(header,size) {
  const m = header.match(/^bytes=(\d*)-(\d*)$/i);
  if (!m || !(m[1] || m[2])) return;
  const start = m[1] ? Number(m[1]) : Math.max(size-Number(m[2]),0);
  const end = m[1] && m[2] ? Math.min(size-1,Number(m[2])) : size-1;
  if (start <= end) return {start,end};
}

export function site(root) {
  const cache = new Map();
  let bytes = 0;
  async function compressed(key,file) {
    let buffer = cache.get(key);
    if (buffer) {
      cache.delete(key);
      cache.set(key,buffer);
      return buffer;
    }
    buffer = await compress(await readFile(file),{level:4});
    if (!cache.has(key)) {
      cache.set(key,buffer);
      bytes += buffer.length;
      while (bytes > 24*1024*1024 || cache.size > 512) {
        const [id,first] = cache.entries().next().value;
        bytes -= first.length;
        cache.delete(id);
      }
    }
    return buffer;
  }

  async function serve(req,res) {
    const head = req.method==='HEAD';
    res.setHeader('X-Kotonoha','atelier');
    if (!head && req.method!=='GET') return res.writeHead(405,{Allow:'GET, HEAD'}).end();
    let url;
    try { url = decodeURIComponent(req.url.split('?')[0]); }
    catch { return res.writeHead(400).end(); }
    if (!url.startsWith('/') || /[\\:\0]/.test(url) || url.split('/').includes('..')) {
      return res.writeHead(400).end();
    }
    if (url==='/') url='/index.html';
    const file=path.join(root,url);
    const ext=path.extname(file).toLowerCase();
    const meta=await stat(file);
    if (!meta.isFile()) return res.writeHead(404).end();
    const size=meta.size;
    const immutable=/^\/assets\/.+-[\w-]{8,}\.\w+$|^\/voices\/[0-9a-f]{14}\.wav$/.test(url);
    const stamp=size.toString(16)+'-'+Math.round(meta.mtimeMs*1000).toString(16);
    const modified=meta.mtime.toUTCString();
    const rangeTag='"'+stamp+'"';
    const candidate=req.headers.range;
    const validator=req.headers['if-range'];
    const partial=candidate&&(!validator||validator===rangeTag||validator===modified);
    const gzipOK=!partial && size>900 && text.has(ext) &&
      (req.headers['accept-encoding']||'').split(',').some(x=>/^gzip(?:\s*;\s*q=(?!0(?:\.0*)?$)[\d.]+)?$/i.test(x.trim()));
    const etag=gzipOK?'"'+stamp+'-gz"':rangeTag;
    const headers={
      'Content-Type':mime[ext]||'application/octet-stream',
      'Accept-Ranges':'bytes', 'Last-Modified':modified, ETag:etag,
      'Cache-Control':immutable?'public, max-age=31536000, immutable':'no-cache',
    };
    if (ext==='.html'||ext==='.js') {
      headers['Cross-Origin-Embedder-Policy']='credentialless';
      headers['Cross-Origin-Opener-Policy']='same-origin';
    }
    if (text.has(ext)) headers.Vary='Accept-Encoding';
    if (gzipOK) headers['Content-Encoding']='gzip';
    const known=req.headers['if-none-match'];
    if (known ? known==='*'||known.split(/,\s*/).includes(etag) : req.headers['if-modified-since']===modified) {
      return res.writeHead(304,headers).end();
    }
    if (gzipOK && size<=768*1024) {
      const data=await compressed(file+':'+stamp,file);
      res.writeHead(200,{...headers,'Content-Length':data.length});
      return res.end(head?undefined:data);
    }
    let part;
    if (partial) {
      part=range(candidate,size);
      if (!part) return res.writeHead(416,{'Content-Range':'bytes */'+size}).end();
      headers['Content-Range']='bytes '+part.start+'-'+part.end+'/'+size;
    }
    if (!gzipOK) headers['Content-Length']=part?part.end-part.start+1:size;
    if (res.destroyed) return;
    res.writeHead(part?206:200,headers);
    if (head) return res.end();
    const stream=fs.createReadStream(file,part);
    if (gzipOK) await pipeline(stream,createGzip({level:3}),res);
    else await pipeline(stream,res);
  }
  return (req,res)=>serve(req,res).catch(error=>{
    if (res.destroyed) return;
    if (res.headersSent) return res.destroy();
    const missing=error.code==='ENOENT'||error.code==='ENOTDIR';
    res.writeHead(missing?404:500,{'Cache-Control':'no-store'}).end();
  });
}
