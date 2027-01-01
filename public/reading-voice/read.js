const origin = 'https://raw.githubusercontent.com/wujikei/wujikei.github.io/6aa597941ac789b0b70c1f924b77ba6e5d72ad80/';
const cacheName = 'shoin-reader-5b70db4';
const piece = 16 * 1024 * 1024;
let runtime, reference, engine;
let active = 0;

async function get(url) {
  const response = await fetch(url, {credentials:'omit', signal:AbortSignal.timeout(180000)});
  if (!response.ok) throw new Error(url + ' ' + response.status);
  return response;
}

async function weights(manifest) {
  const store = await caches.open(cacheName);
  let done = 0;
  const total = manifest.parts.reduce((sum, p)=>sum+p.bytes,0);
  const queue = manifest.parts.entries();
  async function lane() {
    for (const [i, part] of queue) {
      const binary = part.file.startsWith('parts/');
      const urls = Array.from({length:Math.ceil(part.bytes / piece)}, (_,n)=>
        origin + part.file + (binary ? '.' + n : ''));
      let received = 0;
      for (let attempt = 0; attempt < 2; attempt++) {
        for (const url of urls) {
          const cached = await store.match(url);
          const bytes = new Uint8Array(await (cached || await get(url)).arrayBuffer());
          if (bytes.length !== Math.min(piece, part.bytes-received)) {
            await store.delete(url);
            throw new Error('Incomplete model part');
          }
          runtime.write_part(i,bytes);
          if (!cached) await store.put(url,new Response(bytes));
          done += bytes.length;
          received += bytes.length;
          postMessage({type:'progress',done,total});
        }
        try {
          runtime.end_part(i);
          break;
        } catch (error) {
          // A size match isn't enough. The runtime verifies the whole original part with BLAKE3.
          if (!String(error).includes('integrity') || attempt) throw error;
          await Promise.all(urls.map(url=>store.delete(url)));
          done -= received;
          received = 0;
          runtime.restart_part(i);
        }
      }
    }
  }
  await Promise.all([lane(),lane(),lane()]);
}

async function load() {
  const relaxed = WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,19,1,17,0,65,1,253,15,65,2,253,15,65,3,253,15,253,147,2,11]));
  const threads = self.crossOriginIsolated ? Math.min(6, (navigator.hardwareConcurrency ?? 2)-1) : 1;
  let build;
  async function initialize(threaded) {
    build = 'web-' + (threaded ? 'threaded' : 'single') + (relaxed ? '-relaxed' : '');
    engine = await import('./'+build+'/qwen3_tts_runtime.js');
    await engine.default();
    if (threaded) await engine.initThreadPool(threads);
  }
  const [manifest, clip] = await Promise.all([
    get('manifest.json').then(r=>r.text()),get('miao.wav').then(r=>r.arrayBuffer()),
    threads > 1 ? initialize(true).catch(()=>initialize(false)) : initialize(false),
  ]);
  reference = Float32Array.from(new Int16Array(clip,44), x=>x/32768);
  runtime = new engine.Runtime(manifest);
  await weights(JSON.parse(manifest));
  postMessage({type:'ready',limits:JSON.parse(engine.limits()),build});
}

const tick = new MessageChannel();
const waiting = [];
tick.port1.onmessage = ()=>waiting.shift()();
const nextTick = ()=>new Promise(resolve=>{waiting.push(resolve);tick.port2.postMessage(0);});

async function generate(job, text) {
  const parts = [];
  runtime.start(JSON.stringify({
    language:'japanese',reference_text:'哈基米早报，今天照常准时发车喵～',seed:4242,text,
  }),reference);
  for (;;) {
    const {done,frames} = JSON.parse(runtime.step());
    const audio = runtime.speech();
    if (audio.length) parts.push(audio);
    if (frames && !done) postMessage({type:'step',job,frames});
    if (done) break;
    await nextTick();
    if (active !== job) return;
  }
  const samples = new Float32Array(parts.reduce((n, part)=>n+part.length,0));
  let start = 0;
  for (const part of parts) {
    samples.set(part,start);
    start += part.length;
  }
  if (!samples.length) throw new Error('Empty speech');
  const wav = engine.wav(samples);
  postMessage({type:'voice',job,wav},[wav.buffer]);
}

onmessage = async ({data})=>{
  try {
    if (data.type==='load') return await load();
    if (data.type==='cancel') {
      if (data.job===active) {
        runtime.cancel();
        active = 0;
      }
    } else if (data.type==='generate') {
      active = data.job;
      await generate(data.job,data.text);
      if (active===data.job) active = 0;
    }
  } catch (error) {
    postMessage({type:'error',job:data.job,reason:error?.name || 'RuntimeError'});
  }
};
