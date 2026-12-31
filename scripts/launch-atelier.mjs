import http from 'node:http';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { site } from './static-site.mjs';

const root=path.resolve(import.meta.dirname,'..','dist');
const port=4173;
const address='http://127.0.0.1:'+port+'/';

function openBrowser() {
  if (process.argv.includes('--no-open')) return;
  const [tool,...args]=process.platform==='win32'?['rundll32.exe','url.dll,FileProtocolHandler']:
    [process.platform==='darwin'?'open':'xdg-open'];
  const child=spawn(tool,[...args,address],{windowsHide:true,stdio:'ignore',detached:true});
  child.on('error',()=>console.error('浏览器未打开，请访问 '+address));
  child.unref();
}

await access(path.join(root,'index.html')).catch(()=>{
  console.error('找不到 dist/index.html。请先运行 npm run build。');
  process.exit(1);
});

const server=http.createServer(site(root));
server.on('error',async error=>{
  if(error.code==='EADDRINUSE') {
    const test=await fetch(address,{method:'HEAD',signal:AbortSignal.timeout(2000)}).catch(()=>null);
    if(test?.ok && test.headers.get('X-Kotonoha')==='atelier') return openBrowser();
  }
  console.error('书院启动失败：',error.message);
  process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>{
  console.log('言の葉・書院　'+address);
  openBrowser();
});
