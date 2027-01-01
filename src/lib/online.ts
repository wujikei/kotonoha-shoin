const hosted=globalThis.origin==='https://wujikei.github.io';
export function shelf(volume:'books'|'views'|'exhibits'|'woodcuts'|'relief'|'streets'|'voice', remote=hosted) {
  const version = volume === 'voice' ? 'v2-' : 'v1-';
  return remote?'https://raw.githubusercontent.com/wujikei/wujikei.github.io/'+version+volume:'';
}
export function onlinePhoto(path:string) {
  return path.startsWith('/atlas/photo/')?shelf('views')+path:path;
}
export { hosted };
