const hosted=typeof location!=='undefined'&&location.hostname==='wujikei.github.io';
export function shelf(volume:'books'|'views'|'woodcuts'|'relief'|'streets'|'voice') {
  return hosted?'https://raw.githubusercontent.com/wujikei/wujikei.github.io/v1-'+volume:'';
}
export function onlinePhoto(path:string) {
  return path.startsWith('/atlas/photo/')?shelf('views')+path:path;
}
export { hosted };
