import types from '../data/venueTypes.json';

export const venueTypes=types as unknown as Record<string,[string,string,string,string,number]>;
export const districts=Array.from(new Set(Object.values(venueTypes).map(t=>t[3])));

export function streetTag(segment?:string) {
  if(segment&&/^g\d$/.test(segment)&&districts[+segment[1]])return segment;
}

export function inGroup(tag:string,filter?:string) {
  return !filter||venueTypes[tag]?.[3]===districts[+filter[1]];
}

export function matchStop(tag:string,q:string) {
  return venueTypes[tag]?.some(t=>String(t).includes(q));
}
