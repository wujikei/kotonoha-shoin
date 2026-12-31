const { registerHooks } = require('node:module');
const { readFileSync, readdirSync } = require('node:fs');
const assert = require('node:assert/strict');
registerHooks({resolve(specifier,ctx,next){
  return next(specifier.startsWith('.') && !/\.(ts|json)$/.test(specifier) ? specifier+'.ts':specifier,ctx);
}});

const {trails,shelves}=require('../src/atlas/trails.ts');
const json=name=>JSON.parse(readFileSync('public/'+name+'.json','utf8'));
const unique=(values,context)=>assert.equal(new Set(values).size,values.length,context);
const fields=Object.assign({},...readdirSync('public/atlas/field').filter(name=>/^\d\d\.json$/.test(name)).map(name=>json('atlas/field/'+name.slice(0,2))));
unique(trails.map(t=>t.key),'trail keys');
unique(trails.map(t=>t.title),'trail titles');
for(const {key,stops,cover:[pid,id],shelf,book} of trails){
  assert(shelves.includes(shelf),key);
  assert(json('atlas/pictures/'+pid).some(p=>p[0]===id),key+' cover');
  assert(stops.length>=3,key);
  const entries=stops.map(([city,title,question,part])=>{
    assert(title&&question&&fields[city],key+': '+city);
    assert(part==='past'||fields[city][part],key+': '+part);
    return fields[city];
  });
  unique(entries.map(row=>row.id),key+' cities');
  for(let i=0;i<3;i++)unique(entries.map(row=>row.sentence[i]),key+' sentences '+i);
  if(book)assert(json('books/'+book).pages.length>0,key+' book');
}
console.log('OK',trails.length,'trails,',trails.flatMap(t=>t.stops).length,'stations,',Object.keys(fields).length,'features');
