export const plain = (s:string) => s.replace(/\[[^\]]+]/g,'');
export const phonetics=(s:string)=>s.replace(/[一-龯々]+\[([ぁ-ゖー]+)]/g,'$1');
