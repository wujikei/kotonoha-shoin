export async function textIndex<T>(path:string,revision?:string|number,signal?:AbortSignal,priority:RequestPriority='auto'):Promise<T> {
  const commit=document.querySelector<HTMLMetaElement>('meta[name="shoin-index"]')?.content;
  const edition=commit && /^[a-f0-9]{40}$/.test(commit)?commit:undefined;
  const query=revision===undefined?'':'?v='+revision;
  if (edition && typeof DecompressionStream==='function') {
    try {
      const file=await fetch(path+'.idx'+query,{signal,priority});
      if (file.ok && file.body) {
        const stream=file.body.pipeThrough(new DecompressionStream('gzip'));
        return await new Response(stream).json();
      }
    } catch(error) {
      if (signal?.aborted) throw error;
    }
  }
  // A browser without streaming inflate must read the very same revision as the referring page.
  const root=edition?'https://raw.githubusercontent.com/wujikei/kotonoha-shoin/'+edition+'/public':'';
  const file=await fetch(root+path+'.json'+query,{signal,priority});
  if (!file.ok)throw Error('索引未能载入 '+file.status);
  return file.json();
}
