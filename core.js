/* Frigo Smart: pure date, validation and calendar helpers, no user data. */
(function(g){
'use strict';
const locations=['Frigo','Freezer','Dispensa'], categories=['Carne','Pesce','Frutta','Verdura','Latticini e uova','Salumi e gastronomia','Pasta e cereali','Pane e dolci','Conserve e condimenti','Bevande','Surgelati','Altro','Da classificare'];
const months=['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
const pad=x=>String(x).padStart(2,'0');
const dateKey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
function validDate(key){if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key))return false;const [y,m,d]=key.split('-').map(Number);if(y<2000||y>2100||m<1||m>12||d<1||d>31)return false;return dateKey(new Date(y,m-1,d,12))===key}
function dateObj(key){const [y,m,d]=key.split('-').map(Number);return new Date(y,m-1,d,12)}
function addDays(key,d){const t=dateObj(key);t.setDate(t.getDate()+Number(d));return dateKey(t)}
function dayDiff(a,b){if(!validDate(a)||!validDate(b))return null;const p=k=>Date.UTC(...k.split('-').map((x,i)=>Number(x)-(i===1?1:0)));return Math.round((p(a)-p(b))/86400000)}
function formatDate(key){return validDate(key)?new Intl.DateTimeFormat('it-IT',{day:'numeric',month:'short',year:'numeric'}).format(dateObj(key)):''}
function daysText(days){if(days===null)return 'Senza data';if(days<0)return 'Da '+Math.abs(days)+' g';if(days===0)return 'Oggi';if(days===1)return 'Domani';return 'Tra '+days+' g'}
function bucket(expiry,today,soon=3){let n=dayDiff(expiry,today);return n===null?'none':n<0?'expired':n===0?'today':n<=soon?'soon':'later'}
// The circle visualizes time since registration, never shelf life or food safety.
function expiryProgress(item,today,soon=3){
 const remaining=dayDiff(item?.expiry,today);if(remaining===null)return null;
 const stage=remaining<=0?'red':remaining<=soon?'amber':'white';let start='';
 const value=item?.created;if(validDate(value))start=value;
 else if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&validDate(value.slice(0,10))&&Number.isFinite(Date.parse(value))){const d=new Date(value);if(!isNaN(d.getTime()))start=dateKey(d)}
 const total=dayDiff(item.expiry,start),age=dayDiff(today,start);
 const ratio=total!==null&&total>0&&age!==null&&age>=0?Math.max(0,Math.min(1,remaining/total)):null;
 return {remaining,ratio,stage};
}
function normalizeBarcode(s){return String(s||'').trim().replace(/[\s-]/g,'')}
function validBarcode(s){s=normalizeBarcode(s);if(!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(s))return false;let total=0;for(let i=s.length-2,j=0;i>=0;i--,j++)total+=Number(s[i])*(j%2?1:3);return(10-total%10)%10===Number(s.at(-1))}
function dateCandidates(raw,today=dateKey(new Date()),expiryMode=false){
 const text=String(raw||'').toLowerCase().replace(/\r/g,'').replace(/[０-９]/g,x=>String(x.charCodeAt(0)-65296)).replace(/[–—−]/g,'-').replace(/[,·•]/g,'.');
 const out=new Map, positive=/\b(?:scad(?:enza|ere)?|exp(?:iry|iration)?|ddm|dlc|mhd|bb(?:e)?|best\s*before|use\s*by|entro|preferibilmente|t\s*\.?\s*m\s*\.?\s*c|da\s*consumarsi)\b/g,negative=/\b(?:prodott[oa](?:\s*il)?|produz(?:ione)?|mfg|manufactur(?:ed|ing)|pack(?:ed)?|confezionat[oa]|lotto|lot)\b/g;
 function add(y,m,d,index,whole,implicit=false,corrected=false){
   y=Number(y);m=Number(m);d=Number(d);if(y<100)y+=2000;const key=y+'-'+pad(m)+'-'+pad(d);if(!validDate(key))return;
   const lineStart=text.lastIndexOf('\n',index-1)+1, before=text.slice(Math.max(lineStart,index-65),index), prior=text.slice(Math.max(0,lineStart-45),lineStart);
   const p=[...before.matchAll(positive)].at(-1),n=[...before.matchAll(negative)].at(-1);
   const context= p&&(!n||p.index>n.index)?'expiry':n?'other':(!before.trim()&&[...prior.matchAll(positive)].length&&!([...prior.matchAll(negative)].length))?'expiry':'unknown';
   let score=context==='expiry'?8:context==='other'?-4:1;
   if(implicit)score-=3;if(corrected)score-=2;
   const days=dayDiff(key,today);if(days!=null&&Math.abs(days)>3650)score-=2;
   const item={date:key,score,implicit,corrected,context,source:whole};
   if(!out.has(key)||out.get(key).score<score)out.set(key,item)
 }
 // Correct common dot-matrix OCR ambiguities only inside date-like tokens, never prose.
 const fixed=text.replace(/(?<![a-z0-9])[0-9oil|]{1,4}(?:\s*[./-]\s*[0-9oil|]{1,4}){2}(?![a-z0-9])/g,x=>x.replace(/[o]/g,'0').replace(/[il|]/g,'1'));
 for(const m of fixed.matchAll(/(?<!\d)(20\d{2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})(?!\d)/g))add(m[1],m[2],m[3],m.index,m[0],false,text.slice(m.index,m.index+m[0].length)!==m[0]);
 for(const m of fixed.matchAll(/(?<!\d)(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(20\d{2}|\d{2})(?!\d)/g))add(m[3],m[2],m[1],m.index,m[0],false,text.slice(m.index,m.index+m[0].length)!==m[0]);
 // Some printers separate digits using spaces only.
 for(const m of fixed.matchAll(/(?<!\d)(\d{1,2})[ \t]+(\d{1,2})[ \t]+(20\d{2}|\d{2})(?!\d)/g))add(m[3],m[2],m[1],m.index,m[0],true);
 const eng=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
 for(const m of fixed.matchAll(/(?<!\d)(\d{1,2})[ .\/-]*([a-z]{3,9})[ .\/-]*(20\d{2}|\d{2})(?!\d)/g)){const mon=months.findIndex(n=>n===m[2]||n.slice(0,3)===m[2]);const idx=mon>=0?mon:eng.indexOf(m[2].slice(0,3));if(idx>=0)add(m[3],idx+1,m[1],m.index,m[0])}
 {
 // Compact dates may be batch numbers: suggest only on an expiry-labelled line or isolated crop.
 for(const m of fixed.matchAll(/(?<![a-z0-9])(\d{6}|\d{8})(?![a-z0-9])/g)){
   const line=text.slice(text.lastIndexOf('\n',m.index-1)+1,text.indexOf('\n',m.index)<0?text.length:text.indexOf('\n',m.index));
   const labelled=[...line.matchAll(positive)].length>0, isolated=line.trim()===m[0];if(!labelled&&(!expiryMode||!isolated))continue;
   const n=m[0];if(n.length===8&&n.startsWith('20'))add(n.slice(0,4),n.slice(4,6),n.slice(6),m.index,n,true);
   add(n.slice(4),n.slice(2,4),n.slice(0,2),m.index,n,true)
 }
 }
 // A month-only date must explicitly say "fine" / "end"; otherwise no invented day.
 if(expiryMode)for(const m of fixed.matchAll(/\b(?:fine|end(?: of)?)\s*(\d{1,2})\s*[./-]\s*(20\d{2}|\d{2})(?!\d)/g)){const year=Number(m[2])<100?2000+Number(m[2]):Number(m[2]),month=Number(m[1]);if(month>=1&&month<=12)add(year,month,new Date(year,month,0).getDate(),m.index,m[0],true)}
 return [...out.values()].sort((a,b)=>b.score-a.score||a.date.localeCompare(b.date)).slice(0,12)
}
// Expiry-only parser: partial dates remain partial; never turn a lot or production time into expiry.
function expiryCandidates(raw,today=dateKey(new Date())){
 const text=String(raw||'').replace(/\r/g,'').replace(/[‐–—−]/g,'-').replace(/\bB\s*\.\s*B\s*\.?/gi,' BBE ').replace(/\bB\s*B\s*E\b/gi,'BBE').replace(/\bT\s*\.\s*M\s*\.\s*C\s*\.?/gi,' TMC ');
 const lines=text.split('\n'),out=new Map;
 const eLabel=/\b(?:scad(?:enza)?|exp(?:iry)?|ddm|mhd|dlc|bbe|bb|tmc|entro|preferib\w*|best\s*before|use\s*by)\b/i;
 const pLabel=/\b(?:conf(?:ezionato|ezionamento)?\.?|prodott[oa](?:\s*il)?|produz\w*|mfg|pack(?:ed)?|manufactur\w*)\s*[:.]?\s*/i;
 const lot=/\b(?:lotto|lot|batch|l\.)\s*[:.]?\s*/i;
 const set=(k,v)=>{if(!out.has(k)||out.get(k).score<v.score)out.set(k,v)};
 const mon=months.map(a=>a+'|'+a.slice(0,3)+'\\.?').join('|')+'|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
 for(let i=0;i<lines.length;i++){
   const prior=lines[i-1]||'';let line=lines[i];const standaloneOther=/^\s*(?:lotto|lot|batch|l\.|conf(?:ezionato|ezionamento)?\.?|mfg|produzione|prodotto(?: il)?)\s*[:.]?\s*$/i.test(prior);if(standaloneOther&&!eLabel.test(line)&&/^\s*[0-9oOIl|]/.test(line))continue;const standaloneExpiry=/^\s*(?:bbe|bb|ddm|mhd|tmc|exp(?:iry)?|scad(?:enza)?)\s*[:.]?\s*$/i.test(prior);if(standaloneExpiry&&/^\s*[0-9]/.test(line))line=prior.trim()+' '+line;
   const full=dateCandidates(line,today,true), label=eLabel.test(line)||(!pLabel.test(line)&&eLabel.test(prior));
   for(const c of full){
     const idx=line.toLowerCase().indexOf(c.source.toLowerCase());const before=idx<0?line:line.slice(0,idx);
     if(pLabel.test(before)&&(!eLabel.test(before)||before.search(pLabel)>before.search(eLabel)))continue;
     // Lot with no explicit separators is not a date. A separated full date following a distinct lot may still be expiry.
     if(c.implicit&&!label&&lot.test(line))continue;
     if(c.context==='other'&&!/[./-]/.test(c.source)&&!label)continue;
     if(!label&&Math.abs(dayDiff(c.date,today))>3650)continue;let score=c.score+(label?6:0);
     if(pLabel.test(line)&&idx>=0&&line.search(pLabel)>idx)score+=4;
     if(c.context==='other'&&/[./-]/.test(c.source))score=Math.max(2,score);
     set(c.date,{...c,score,precision:'day'});
   }
   if(full.length||pLabel.test(line))continue;
   const cleaned=line.trim();
   // Month/year: explicit four-digit year with slash/dot or expiry label + two-digit year.
   for(const m of cleaned.matchAll(/(?<![\d/.-])(\d{1,2})\s*[/.-]\s*(20\d{2})(?![\d/.-])/g)){
      const mo=+m[1],y=+m[2];if(mo<1||mo>12||lot.test(cleaned)&&!label)continue;
      const key=y+'-'+pad(mo);set('month:'+key,{precision:'month',partial:key,month:mo,year:y,source:m[0],score:label?10:4})
   }
   if(label){for(const m of cleaned.matchAll(/\b(?:bbe|bb|ddm|mhd|tmc|exp(?:iry)?)\s*[:.]*\s*(\d{1,2})\s+[ .-]*(\d{2})(?!\d)/gi)){const mo=+m[1],y=2000+ +m[2];if(mo<1||mo>12)continue;const key=y+'-'+pad(mo);set('month:'+key,{precision:'month',partial:key,month:mo,year:y,source:m[0],score:10})}}
   for(const m of cleaned.toLowerCase().matchAll(new RegExp('(?<!\\d)(\\d{1,2})\\s*('+mon+')(?![a-z0-9])','g'))){
     const d=+m[1], eng=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];let mi=months.findIndex(n=>n===m[2]||n.slice(0,3)===m[2].replace('.',''));if(mi<0)mi=eng.indexOf(m[2].replace('.',''));if(mi<0||d<1||d>new Date(2024,mi+1,0).getDate())continue;
     const key=pad(mi+1)+'-'+pad(d);set('year:'+key,{precision:'year-missing',partial:key,month:mi+1,day:d,source:m[0],score:label?10:3})
   }
 }
 // Native text scanners may put printed day and month on successive lines.
 for(let i=0;i<lines.length-1;i++){const a=lines[i].trim(),b=lines[i+1].trim().toLowerCase();if(!/^\d{1,2}$/.test(a)||!new RegExp('^(?:'+mon+')$').test(b))continue;const d=+a,eng=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];let mi=months.findIndex(n=>n===b||n.slice(0,3)===b.replace('.',''));if(mi<0)mi=eng.indexOf(b.replace('.',''));if(mi>=0&&d>=1&&d<=new Date(2024,mi+1,0).getDate()){const key=pad(mi+1)+'-'+pad(d);set('year:'+key,{precision:'year-missing',partial:key,month:mi+1,day:d,source:a+' '+b,score:3})}}
 return [...out.values()].sort((a,b)=>b.score-a.score).slice(0,12)
}
function categoryFromTags(tags){const s=String(tags||'').toLowerCase().replace(/(?:[a-z]+-)*based-foods-and-beverages/g,'').replace(/plant-based-foods-and-beverages/g,'');
 // Prefer specific taxonomy leaves; umbrella "plant-based-foods-and-beverages" is not a drink.
 if(/(?:tomato[- ](?:pulps?|passatas?|purees?|paste|sauces?)|canned[- ]tomatoes|passata|polpa di pomodoro|polpa pomodoro|pelati|concentrato di pomodoro)/i.test(s))return 'Conserve e condimenti';
 // Suggest a food category from product metadata only, never from storage.
 if(/(?:^|[\s:,-])(?:fish|seafood|salmon|tuna|shellfish|pesce|salmone|tonno)(?:s)?(?:$|[\s,;-])/.test(s))return 'Pesce';
 if(/(?:^|[\s:,-])(?:cold-cuts|charcuterie|ham|salami|prosciutto|salumi|deli|ready-meals|prepared-meals)(?:$|[\s,;-])/.test(s))return 'Salumi e gastronomia';
 if(/(?:^|[\s:,-])(?:pork|beef|chicken|meat|veal|lamb|turkey|carne)(?:s)?(?:$|[\s,;-])/.test(s))return 'Carne';
 if(/(?:^|[\s:,-])(?:milk|yogurts?|dairies|dairy|cheese|eggs?|latte|latticini|formaggio|uova)(?:$|[\s,;-])/.test(s))return 'Latticini e uova';
 if(/(?:^|[\s:,-])(?:beverages?|drinks?|juices?|water|bevande|succhi)(?:$|[\s,;-])/.test(s))return 'Bevande';
 if(/(?:^|[\s:,-])(?:pasta|cereals?|rice|grains|riso|cereali|flour|farina)(?:$|[\s,;-])/.test(s))return 'Pasta e cereali';
 if(/(?:^|[\s:,-])(?:bread|biscuits?|cookies?|pastr(?:y|ies)|cakes?|sweets?|pane|dolci|biscotti|confectioneries)(?:$|[\s,;-])/.test(s))return 'Pane e dolci';
 if(/(?:^|[\s:,-])(?:canned-foods|canned-products|sauces?|spreads?|condiments?|oils?|conserve|salse|condimenti)(?:$|[\s,;-])/.test(s))return 'Conserve e condimenti';
 const fruit=/(?:^|[\s:,-])(?:fruits?|frutta)(?:$|[\s,;])/.test(s),veg=/(?:^|[\s:,-])(?:vegetables?|verdura|vegetali)(?:$|[\s,;])/.test(s);
 if(fruit&&!veg)return 'Frutta';if(veg&&!fruit)return 'Verdura';
 if(/(?:^|[\s:,-])(?:frozen-foods|surgelati)(?:$|[\s,;])/.test(s))return 'Surgelati';
 return 'Da classificare'
}
const inventorySorts=['category','expiry','name','recent'];
function normalizeCategory(cat,legacy){if(categories.includes(cat))return {category:cat,categoryLegacy:cat==='Da classificare'?String(legacy||'').slice(0,100):''};if(cat==='Latticini')return {category:'Latticini e uova',categoryLegacy:''};
 return {category:'Da classificare',categoryLegacy:typeof cat==='string'&&cat?cat.slice(0,100):String(legacy||'').slice(0,100)}}
function sortInventory(items,mode){
 const cmpName=(a,b)=>a.name.localeCompare(b.name,'it',{sensitivity:'base'}),cmpDate=(a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999')||cmpName(a,b);
 return [...items].sort(mode==='name'?cmpName:mode==='recent'?(a,b)=>String(b.created||'').localeCompare(String(a.created||''))||cmpName(a,b):mode==='category'?(a,b)=>categories.indexOf(a.category)-categories.indexOf(b.category)||cmpDate(a,b):cmpDate)
}
function uid(){return typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2)}
const str=(v,n=250)=>typeof v==='string'?v.trim().slice(0,n):'';
const units=['pz','g','kg','ml','l','confezioni'], packUnits=['g','kg','ml','l'];
const quantity=v=>Math.round(Number(v)*1000)/1000;
function normalizeUnit(u,fallback='pz'){u=typeof u==='string'?u.trim().toLowerCase():'';return units.includes(u)?u:fallback}
function unitLabel(u){return u==='l'?'L':u}
function qtyLabel(q,u){return new Intl.NumberFormat('it-IT',{maximumFractionDigits:3}).format(q)+' '+(u==='confezioni'&&Number(q)===1?'confezione':unitLabel(u))}
function cleanPack(v,unit){const n=quantity(v.packSize),pu=normalizeUnit(v.packUnit,'g');return ['pz','confezioni'].includes(unit)&&Number.isFinite(n)&&n>=.001&&n<=99999&&packUnits.includes(pu)?{packSize:n,packUnit:pu}:{packSize:0,packUnit:'g'}}
function adjustDefault(item){let n=(item.unit==='g'||item.unit==='ml')?100:(item.unit==='kg'||item.unit==='l') ? 0.1 : 1;return quantity(Math.min(item.qty,n))}
function normalizedName(v){return str(v,180).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
function cleanProfile(v){if(!v||typeof v!=='object')return null;const name=str(v.name,100);if(!name)return null;const unit=normalizeUnit(v.unit),q=quantity(v.qty),qty=Number.isFinite(q)&&q>=.001&&q<=99999?q:1;return{id:typeof v.id==='string'&&/^[\w-]{1,100}$/.test(v.id)?v.id:uid(),name,brand:str(v.brand,80),barcode:validBarcode(v.barcode)?normalizeBarcode(v.barcode):'',...normalizeCategory(v.category,v.categoryLegacy),location:locations.includes(v.location)?v.location:'Frigo',qty,unit,...cleanPack(v,unit),lastUsed:typeof v.lastUsed==='string'&&Number.isFinite(Date.parse(v.lastUsed))?new Date(v.lastUsed).toISOString():new Date().toISOString()}}
function sameProfile(a,b){if(a.barcode&&b.barcode)return a.barcode===b.barcode;return normalizedName(a.name)===normalizedName(b.name)&&normalizedName(a.brand)===normalizedName(b.brand)}
function rememberProduct(list,item,lastUsed=new Date().toISOString()){const next=cleanProfile({...item,id:undefined,lastUsed});if(!next)return list;const old=list.find(x=>sameProfile(x,next));if(old){next.id=old.id;if(!next.barcode)next.barcode=old.barcode}return [next,...list.filter(x=>!sameProfile(x,next)&&x.id!==next.id)].slice(0,2000)}
function searchProfiles(list,q='',limit=100){const words=normalizedName(q).split(' ').filter(Boolean);return list.filter(p=>words.every(w=>normalizedName(p.name+' '+p.brand+' '+p.barcode+' '+p.category).includes(w))).sort((a,b)=>{if(words.length){const ap=normalizedName(a.name).startsWith(words.join(' ')),bp=normalizedName(b.name).startsWith(words.join(' '));if(ap!==bp)return ap?-1:1}return b.lastUsed.localeCompare(a.lastUsed)||a.name.localeCompare(b.name,'it')}).slice(0,limit)}
function reusableProduct(list,code){return list.find(p=>p.barcode&&p.barcode===normalizeBarcode(code))||null}
function cleanItem(v,keepId=false){if(!v||typeof v!=='object')return null;const name=str(v.name,100);if(!name)return null;const expiry=validDate(v.expiry)?v.expiry:'';const count=Number(v.qty);if(!Number.isFinite(count)||count<.001||count>99999)return null;const unit=normalizeUnit(v.unit);const lim=Number(v.remindDays);return {id:keepId&&typeof v.id==='string'&&/^[\w-]{1,100}$/.test(v.id)?v.id:uid(),name,brand:str(v.brand,80),barcode:validBarcode(v.barcode)?normalizeBarcode(v.barcode):'',...normalizeCategory(v.category,v.categoryLegacy),location:locations.includes(v.location)?v.location:'Frigo',expiry,expiryType:v.expiryType==='best-before'?'best-before':'use-by',qty:quantity(count),unit,...cleanPack(v,unit),remindDays:Number.isFinite(lim)?Math.max(0,Math.min(30,Math.floor(lim))):2,note:str(v.note,500),created:typeof v.created==='string'&&v.created.length<60?v.created:new Date().toISOString(),calendarExported: v.calendarExported===true};}
const defaults={soonDays:3,remindDays:2,remindTime:'09:00',inventorySort:'category'};
function cleanSettings(x){x=x||{};return{soonDays:[1,2,3,5,7].includes(Number(x.soonDays))?Number(x.soonDays):3,remindDays:Number.isInteger(Number(x.remindDays))&&Number(x.remindDays)>=0&&Number(x.remindDays)<=30?Number(x.remindDays):2,remindTime:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.remindTime||'')?x.remindTime:'09:00',inventorySort:inventorySorts.includes(x.inventorySort)?x.inventorySort:'category'}}
function offSuggestion(p){
 const name=String(p?.product_name_it||p?.product_name||''),tags=Array.isArray(p?.categories_tags)?p.categories_tags.map(x=>String(x).toLowerCase()):[],taxonomy=tags.join(' '),combined=taxonomy+' '+name.toLowerCase();
 const category=categoryFromTags(combined);let location='',reason='';
 if(/\b(?:frozen|surgelat\w*|congelat\w*)\b/.test(combined)){location='Freezer';reason='Prodotto indicato come congelato.'}
 else if(/tomato-(?:pulps?|passatas?|purees?|paste)|(?:canned|tinned)-|polpa(?: di)? pomodoro|pelati|passata di pomodoro|concentrato di pomodoro|\buht\b|long-life-milks|dried-pastas?|dry-pastas?|pasta secca|canned-foods|canned-products|shelf-stable/.test(combined)){location='Dispensa';reason='Confezione chiusa; dopo l’apertura controlla le istruzioni.'}
 else if(/\b(?:fresh-milks|fresh-yogurts|yogurts?|kefirs?|fresh-meats?|fresh-fishes?|fresh-fish|refrigerated|chilled|latte fresco|yogurt|kefir)\b/.test(combined)){location='Frigo';reason='Da verificare sulla confezione.'}
 const qtext=String(p?.quantity||'').toLowerCase().replace(/,/g,'.').replace(/[×✕]/g,'x');
 const normalize=(v,u)=>{const unit=u==='gr'?'g':u==='cl'?'ml':u;const amount=Number(v)*(u==='cl'?10:1);return Number.isFinite(amount)&&amount>0&&amount<=99999&&['g','kg','ml','l'].includes(unit)?{packSize:quantity(amount),packUnit:unit}:null};
 let pack=null,qty=1,match;
 if((match=qtext.match(/(\d+(?:\.\d+)?)\s*(kg|gr|g|ml|cl|l)\s*x\s*(\d{1,3})\b/i))){pack=normalize(match[1],match[2]);qty=+match[3]}
 else if((match=qtext.match(/\b(\d{1,3})\s*x\s*(\d+(?:\.\d+)?)\s*(kg|gr|g|ml|cl|l)\b/i))){qty=+match[1];pack=normalize(match[2],match[3])}
 else if((match=qtext.match(/\b(\d+(?:\.\d+)?)\s*(kg|gr|g|ml|cl|l)\b/i)))pack=normalize(match[1],match[2]);
 else if(p?.product_quantity!=null&&p?.product_quantity_unit)pack=normalize(p.product_quantity,String(p.product_quantity_unit).toLowerCase());
 if(!pack||qty<1||qty>999){pack=null;qty=1}
 return {name,brand:String(p?.brands||''),category,location,reason,qty,unit:'pz',...(pack||{packSize:0,packUnit:'g'}),quantitySource:pack?'Quantità da catalogo pubblico: verifica la confezione.':''}
}
function cleanProduct(p){const name=str(p&&p.name,100);return name?{name,brand:str(p.brand,80),...normalizeCategory(p.category,p.categoryLegacy),source:p.source==='Open Food Facts'?'Open Food Facts':'locale'}:null}
const money=v=>new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(Number(v)/100);
function parseMoney(v){let raw=String(v??'').trim().replace(/€|EUR|\s/gi,'');if(!raw)return null;if(/^\d{1,3}(?:\.\d{3})+,\d{2}$/.test(raw))raw=raw.replace(/\./g,'');if(!/^\d+(?:[,.]\d{1,2})?$/.test(raw))return null;const n=Math.round(Number(raw.replace(',','.'))*100);return Number.isSafeInteger(n)&&n>=0&&n<=100000000?n:null}
function parseReceiptText(raw){
 let lines=String(raw||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),out=[],merchant='',totalCents=null;
 const moneyEnd=/(?:€\s*)?(\d{1,5}[,.]\d{2})(?:\s*[A-D])?\s*$/i;
 for(const line of lines){
  const m=line.match(moneyEnd),label=m?line.slice(0,m.index).replace(/[.\s:]+$/,'').trim():line;
  const excluded=/^\s*(?:sub.?totale|tot\.?\s*parziale|iva\b|imponibile|imposta|sconto|resto|contanti|carta|pagamento|pagato|codice\s+fiscale|p\.?\s*iva|partita\s+iva|documento|transazione|numero|nr\.?|operatore|cassa|cambio|risparmio|fidelity|punti|saldo|visita|avviso|grazie|scontrino|negozio\s+n\.?|data\b|ora\b)/i;
  if(m&&/^\s*(?:totale(?:\s+(?:complessivo|da pagare|euro|eur|documento))?|importo totale|tot\.)\s*$/i.test(label)){totalCents=parseMoney(m[1]);continue}
  if(!m&&!merchant&&!excluded.test(line)&&/[a-zà-ÿ]{3}/i.test(line)&&!/[0-9]{2}[\/.\-][0-9]{2}/.test(line)&&!/^via\b|^viale\b|^piazza\b|^tel\b/i.test(line))merchant=str(line,100);
  if(!m||excluded.test(label)||!/[a-zà-ÿ]{2}/i.test(label)||/^(?:totale|tot\.|euro|eur|credito|debito|reparto|quantità)\b/i.test(label))continue;
  const amountCents=parseMoney(m[1]);if(amountCents===null||amountCents===0)continue;
  let name=label.replace(/^\d{8,14}\s+/,'').replace(/\s{2,}/g,' ').trim(),qty=null,unit='pz';
  // A printed weight/count is accepted only when the unit is explicitly next to the amount.
  let q=name.match(/\b(\d+(?:[,.]\d{1,3})?)\s*(kg|g|ml|l|pz|pezzi|confezioni)\b/i);
  if(q){const v=Number(q[1].replace(',','.'));if(v>=.001&&v<=99999){qty=quantity(v);unit=normalizeUnit(q[2].toLowerCase()==='pezzi'?'pz':q[2])}}
  if(name.length>=2)out.push({name:str(name,100),qty,unit,amountCents,proposed:true})
 }
 const dates=dateCandidates(raw).map(x=>x.date);
 return {merchant,dates,totalCents,lines:out.slice(0,60)}
}
function cleanReceiptLine(x){if(!x||typeof x!=='object')return null;const name=str(x.name,100),n=Number(x.amountCents);if(!name||x.amountCents===null||x.amountCents===''||!Number.isSafeInteger(n)||n<0||n>100000000)return null;
 const q=Number(x.qty),qty=x.qty!==null&&x.qty!==''&&Number.isFinite(q)&&q>=.001&&q<=99999?quantity(q):null,unit=normalizeUnit(x.unit);return {id:typeof x.id==='string'&&/^[\w-]{1,100}$/.test(x.id)?x.id:uid(),name,productId:typeof x.productId==='string'&&/^[\w-]{1,100}$/.test(x.productId)?x.productId:'',qty,unit,...cleanPack(x,unit),amountCents:n}
}
function receiptSum(r){return r.lines.reduce((a,x)=>a+x.amountCents,0)}
function cleanReceipt(x){if(!x||typeof x!=='object')return null;const store=str(x.store,100);if(!store||!validDate(x.date))return null;const lines=Array.isArray(x.lines)?x.lines.slice(0,100).map(cleanReceiptLine).filter(Boolean):[],n=Number(x.totalCents),totalCents=x.totalCents!==null&&x.totalCents!==''&&Number.isSafeInteger(n)&&n>=0&&n<=100000000?n:null;if(!lines.length&&totalCents===null)return null;
 const photo=typeof x.photo==='string'&&x.photo.length<=180000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.photo)?x.photo:'';
 return{id:typeof x.id==='string'&&/^[\w-]{1,100}$/.test(x.id)?x.id:uid(),store,date:x.date,totalCents,lines,photo,created:typeof x.created==='string'&&Number.isFinite(Date.parse(x.created))?x.created:new Date().toISOString()}
}
function unitCost(line){if(!line.qty||!Number.isFinite(line.qty)||line.qty<=0)return null;let amount=line.qty,u=line.unit;if(['pz','confezioni'].includes(u)&&line.packSize){amount*=line.packSize;u=line.packUnit}
 if(u==='g'){amount/=1000;u='kg'}else if(u==='ml'){amount/=1000;u='l'}else if(u==='confezioni'){u='conf.'}
 if(amount<=0||!Number.isFinite(amount))return null;
 return{cents:line.amountCents/amount,unit:unitLabel(u)}
}
function priceGroups(receipts,library){const groups=new Map;for(const r of receipts){for(const line of r.lines){const p=library.find(x=>x.id===line.productId);const name=p?p.name+(p.brand?' · '+p.brand:''):line.name;const key=p?'p:'+p.id:'n:'+normalizedName(line.name);if(!groups.has(key))groups.set(key,{key,name,entries:[]});groups.get(key).entries.push({receiptId:r.id,lineId:line.id,store:r.store,date:r.date,amountCents:line.amountCents,qty:line.qty,unit:line.unit,packSize:line.packSize,packUnit:line.packUnit,unitCost:unitCost(line)})}}
 return [...groups.values()].map(g=>({...g,entries:g.entries.sort((a,b)=>b.date.localeCompare(a.date)||a.store.localeCompare(b.store,'it'))})).sort((a,b)=>a.name.localeCompare(b.name,'it'))
}
function cleanState(s){
 if(!s||typeof s!=='object'||!Array.isArray(s.items))throw new Error('Backup non valido.');
 let ids=new Set;const items=s.items.slice(0,2000).map(x=>cleanItem(x&&typeof x==='object'&&typeof x.created!=='string'?{...x,created:''}:x,true)).filter(x=>{if(!x||ids.has(x.id))return false;ids.add(x.id);return true});
 const products={};for(const [k,v] of Object.entries(s.products||{}).slice(0,2000)){const p=cleanProduct(v);if(validBarcode(k)&&p)products[k]=p}
 const history=Array.isArray(s.history)?s.history.slice(0,500).map(h=>({id:typeof h.id==='string'&&/^[\w-]{1,100}$/.test(h.id)?h.id:uid(),created:typeof h.created==='string'&&Number.isFinite(Date.parse(h.created))?h.created:h.date+'T12:00:00Z',date:validDate(h.date)?h.date:'',name:str(h.name,100),qty:Number(h.qty)>0?Number(h.qty):0,unit:normalizeUnit(h.unit),action:h.action==='discarded'?'discarded':'consumed'})).filter(h=>h.date&&h.name&&h.qty):[];
 let productLibrary=[];
 if(Array.isArray(s.productLibrary)){
  for(const p of s.productLibrary.slice(0,2000).map(cleanProfile).filter(Boolean).sort((a,b)=>a.lastUsed.localeCompare(b.lastUsed))){const old=productLibrary.find(x=>sameProfile(x,p));productLibrary=[p,...productLibrary.filter(x=>x.id!==p.id&&!sameProfile(x,p))]}
 }else{
  // Existing versions kept barcode hints and inventory, but not a whole product library.
  // Import actual active items first; use historical names only when absent.
  for(const item of [...items].sort((a,b)=>a.created.localeCompare(b.created)))productLibrary=rememberProduct(productLibrary,item,item.created);
  for(const entry of history){if(productLibrary.some(p=>normalizedName(p.name)===normalizedName(entry.name)))continue;
   const cached=Object.entries(products).filter(([b,p])=>normalizedName(p.name)===normalizedName(entry.name));
   const hint=cached.length===1?{...cached[0][1],barcode:cached[0][0]}:{name:entry.name,category:'Da classificare'};
   productLibrary=rememberProduct(productLibrary,{...hint,name:entry.name,qty:entry.unit==='g'||entry.unit==='ml'?100:(entry.unit==='kg'||entry.unit==='l'?0.1:1),unit:entry.unit,location:'Frigo'},entry.date+'T12:00:00Z')
  }
 }
 const receipts=Array.isArray(s.receipts)?s.receipts.slice(0,500).map(cleanReceipt).filter(Boolean):[];return{schema:3,items,products,productLibrary,receipts,settings:cleanSettings(s.settings),history}
}
// A compatible note marker deliberately leaves expiry empty on older clients.
const estimatePattern=/Consumo consigliato \(stima, non scadenza\): (\d{4}-\d{2}-\d{2}) · carote intere in frigo · data confermata (\d{4}-\d{2}-\d{2})/;
function carrotEligible(item){return !item.expiry&&item.location==='Frigo'&&item.category==='Verdura'&&/^(?:carota|carote)(?:\s+(?:fresche|fresca|intere|intera|bio|biologiche|biologica|italiane|italiana))*$/i.test(String(item.name||'').trim())}
function suggestedConsumption(item){if(!carrotEligible(item))return null;const m=String(item.note||'').match(estimatePattern);if(!m||!validDate(m[1])||!validDate(m[2])||addDays(m[2],7)!==m[1])return null;return m[1]}
function clearEstimate(note){return String(note||'').replace(estimatePattern,'').replace(/^\s*·\s*|\s*·\s*$/g,'').trim()}
function carrotEstimate(item,date,today=dateKey(new Date())){if(!carrotEligible(item)||!validDate(date)||dayDiff(date,today)>0)return null;return {date:addDays(date,7),note:'Consumo consigliato (stima, non scadenza): '+addDays(date,7)+' · carote intere in frigo · data confermata '+date}}
function reminderDate(item,today=dateKey(new Date())){const estimated=suggestedConsumption(item),date=item.expiry||estimated;if(!validDate(date)||dayDiff(date,today)<0)return null;let target=estimated?date:addDays(date,-item.remindDays);return dayDiff(target,today)<0?today:target}
function escICS(v){return String(v||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,')}
function utcStamp(d){return d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')}
function foldICS(s){const enc=new TextEncoder;let lines=[],line='';for(const ch of s){if(enc.encode(line+ch).length>75){lines.push(line);line=' '+ch}else line+=ch}lines.push(line);return lines.join('\r\n')}
function calendarICS(items,today=dateKey(new Date()),settings=defaults){const now=new Date;let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Frigo Smart//Promemoria alimenti//IT','CALSCALE:GREGORIAN','METHOD:PUBLISH'];for(const item of items){const key=reminderDate(item,today);if(!key)continue;const dt=dateObj(key);let [h,m]=settings.remindTime.split(':').map(Number);dt.setHours(h,m,0,0);if(key===today&&dt<=now)dt.setTime(now.getTime()+5*60000);const end=new Date(dt.getTime()+15*60000);lines.push('BEGIN:VEVENT','UID:'+item.id+'-'+(item.expiry||suggestedConsumption(item))+'@frigosmart.local','DTSTAMP:'+utcStamp(now),'DTSTART:'+utcStamp(dt),'DTEND:'+utcStamp(end),'SUMMARY:'+escICS('Frigo Smart · '+item.name),'DESCRIPTION:'+escICS('Controlla '+item.name+' ('+item.qty+' '+item.unit+') · '+item.location+(suggestedConsumption(item)?' · consumo consigliato '+formatDate(suggestedConsumption(item))+' (stima, non scadenza né garanzia di sicurezza).':' · data in etichetta '+formatDate(item.expiry)+'.')+' Verifica lo stato del prodotto.'),'BEGIN:VALARM','TRIGGER:-PT0M','ACTION:DISPLAY','DESCRIPTION:'+escICS('Da controllare: '+item.name),'END:VALARM','END:VEVENT')}lines.push('END:VCALENDAR');return lines.map(foldICS).join('\r\n')+'\r\n'}
g.FrigoCore={locations,categories,defaults,dateKey,validDate,dateObj,addDays,dayDiff,formatDate,daysText,bucket,expiryProgress,normalizeBarcode,validBarcode,dateCandidates,expiryCandidates,categoryFromTags,offSuggestion,cleanItem,cleanState,cleanSettings,cleanProduct,reminderDate,calendarICS,carrotEligible,suggestedConsumption,clearEstimate,carrotEstimate,uid,normalizeCategory,sortInventory,inventorySorts,units,packUnits,quantity,unitLabel,qtyLabel,cleanPack,adjustDefault,normalizedName,cleanProfile,rememberProduct,searchProfiles,reusableProduct,money,parseMoney,parseReceiptText,cleanReceiptLine,cleanReceipt,receiptSum,unitCost,priceGroups};
})(typeof globalThis!=='undefined'?globalThis:window);
