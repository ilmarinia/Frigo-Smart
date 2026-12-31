(function(g){
'use strict';
const kinds={item:'items',profile:'productLibrary',receipt:'receipts',history:'history',product:'products'};
const clone=x=>JSON.parse(JSON.stringify(x));
function canonical(x){if(x===undefined)return 'null';if(x===null||typeof x!=='object')return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}'}
function sig(x){if(!x)return '-';const s=canonical(x);let a=2166136261,b=0x9e3779b9;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),2246822519)}return [s.length,a>>>0,b>>>0].join(':')}
const key=(kind,id)=>kind+'_'+id;
function records(state){
 const out={};
 for(const [kind,field] of Object.entries(kinds)){
   if(kind==='product'){for(const [id,payload] of Object.entries(state[field]||{}))out[key(kind,id)]={kind,id,payload:clone(payload)}}
   else for(const payload of state[field]||[]){if(payload.id)out[key(kind,payload.id)]={kind,id:payload.id,payload:clone(payload)}}
 }
 return out
}
function stateWith(state, local){
 const out={...state,items:[],products:{},productLibrary:[],receipts:[],history:[]};
 for(const rec of Object.values(local)){if(!rec||!kinds[rec.kind]||!rec.payload)continue;if(rec.kind==='product')out.products[rec.id]=rec.payload;else out[kinds[rec.kind]].push(rec.payload)}
 out.history.sort((a,b)=>(b.created||b.date).localeCompare(a.created||a.date));
 out.productLibrary.sort((a,b)=>String(b.lastUsed).localeCompare(String(a.lastUsed)));
 out.receipts.sort((a,b)=>String(b.created).localeCompare(String(a.created)));
 return out
}
const version=r=>r?{rev:r.rev,sig:r.deleted?'-':sig(r.payload),kind:r.kind,id:r.id}:{rev:0,sig:'-'};
function localSig(r){return r?sig(r.payload):'-'}
function plan(local,base,remote){
 const result={pull:[],push:[],conflicts:[],ack:[]};
 const keys=new Set([...Object.keys(local),...Object.keys(base),...Object.keys(remote)]);
 for(const k of keys){
   const l=local[k],b=base[k]||{rev:0,sig:'-'},r=remote[k],v=version(r),s=localSig(l),changed=s!==b.sig;
   if(!changed){if(v.rev!==b.rev||v.sig!==b.sig)result.pull.push(k);continue}
   if(s===v.sig){result.ack.push(k);continue}
   if(b.rev!==v.rev||b.sig!==v.sig){result.conflicts.push(k);continue}
   result.push.push(k)
 }
 return result
}
function pending(local,base){return [...new Set([...Object.keys(local),...Object.keys(base)])].filter(k=>localSig(local[k])!==(base[k]?.sig||'-'))}
g.FrigoFamilyCore={records,stateWith,version,localSig,plan,pending,key,clone,sig};
})(globalThis);
