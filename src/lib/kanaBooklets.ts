import { localSpeech, speakJapanese } from './audio';
import { hosted } from './online';

const shelves = new Set<string>();
const sounds = new Map<string, Blob>();

export function warmKana(title: string) {
  const connection = (navigator as Navigator & {connection?: {saveData?: boolean}}).connection;
  if (!hosted || connection?.saveData || shelves.has(title)) return;
  const url = localSpeech(title);
  if (!url?.endsWith('.flac')) return;
  shelves.add(title);
  Promise.all([fetch(url.replace(/\.flac$/,'.zip'), {priority:'low'}), import('fflate')])
    .then(async ([res, {unzipSync}]) => {
      if (!res.ok) throw Error('Missing booklet');
      const parts = unzipSync(new Uint8Array(await res.arrayBuffer()));
      for (const [name,data] of Object.entries(parts)) {
        if (/^[\da-f]{14}\.flac$/.test(name))
          sounds.set('/voices/'+name, new Blob([data.slice()], {type:'audio/flac'}));
      }
    })
    .catch(()=>shelves.delete(title));
}

export function readKana(letter: string, options?: Parameters<typeof speakJapanese>[1]) {
  const path = localSpeech(letter);
  speakJapanese(letter, {...options, recording:path && sounds.get(path)});
}
