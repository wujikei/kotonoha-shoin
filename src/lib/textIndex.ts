const commit=typeof document==='undefined'?undefined:document.querySelector<HTMLMetaElement>('meta[name="shoin-index"]')?.content;
const edition=commit && /^[a-f0-9]{40}$/.test(commit)?commit:undefined;

export const boundEdition=!!edition;

export function originalIndex(path:string) {
  return edition?'https://raw.githubusercontent.com/wujikei/kotonoha-shoin/'+edition+'/public'+path:path;
}

export async function unpackIndex<T>(file:Response):Promise<T> {
  if(!file.ok || !file.body)throw Error('索引未能载入 '+file.status);
  const stream=file.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

export async function textIndex<T>(path:string,revision?:string|number,signal?:AbortSignal,priority:RequestPriority='auto'):Promise<T> {
  const query=revision===undefined?'':'?v='+revision;
  if (edition && typeof DecompressionStream==='function') {
    try {
      return await unpackIndex<T>(await fetch(path+'.idx'+query,{signal,priority}));
    } catch(error) {
      if (signal?.aborted) throw error;
    }
  }
  // A browser without streaming inflate must read the very same revision as the referring page.
  const file=await fetch(originalIndex(path)+'.json'+query,{signal,priority});
  if (!file.ok)throw Error('索引未能载入 '+file.status);
  return file.json();
}
