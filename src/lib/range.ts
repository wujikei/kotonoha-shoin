export function rangeHeaders(start:number, end:number) {
  // Android WebView slices intercepted Range responses a second time, including in map workers.
  const header=globalThis.origin==='https://appassets.androidplatform.net'?'X-Shoin-Range':'Range';
  return {[header]:'bytes='+start+'-'+end};
}
