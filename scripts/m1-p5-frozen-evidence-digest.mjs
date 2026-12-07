import {createHash} from 'node:crypto';

// Canonical JSON: preserve array order and sort object keys recursively.
function canonical(value){
  if(value===null||typeof value==='string'||typeof value==='boolean'||
      (typeof value==='number'&&Number.isFinite(value)))
    return JSON.stringify(value);
  if(Array.isArray(value)){
    const items=[];
    for(let i=0;i<value.length;i++)items.push(canonical(value[i]));
    return '['+items.join(',')+']';
  }
  if(value&&typeof value==='object')
    return '{'+Object.keys(value).sort().map(key=>
      JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';
  throw Error('INVALID_FROZEN_EVIDENCE_JSON');
}

export function frozenEvidenceDigest(value){
  return createHash('sha256').update(canonical(value),'utf8').digest('hex');
}
