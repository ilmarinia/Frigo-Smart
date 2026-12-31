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
function normalizeBarcode(s){return String(s||'').trim().replace(/[\s-]/g,'')}
function validBarcode(s){s=normalizeBarcode(s);if(!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(s))return false;let total=0;for(let i=s.length-2,j=0;i>=0;i--,j++)total+=Number(s[i])*(j%2?1:3);return(10-total%10)%10===Number(s.at(-1))}
function dateCandidates(raw,today=dateKey(new Date())){const text=String(raw||'').toLowerCase().replace(/(\d)[oO](?=\d)/g,'$10').replace(/\r/g,'');const out=new Map;
 function add(y,m,d,index,whole,implicit=false){y=Number(y);m=Number(m);d=Number(d);if(y<100)y+=2000;let key=y+'-'+pad(m)+'-'+pad(d);if(!validDate(key))return;let context=text.slice(Math.max(0,index-28),index+whole.length+15);let score=0;if(/scad|entro|preferib|exp|best before|use by|t\.m\.c/.test(context))score+=3;if(/prodott[oa] il|produz|mfg|lotto/.test(context))score-=2;if(implicit)score-=1;if(!out.has(key)||out.get(key).score<score)out.set(key,{date:key,score,implicit,source:whole})}
 for(const m of text.matchAll(/\b(20\d{2})[\s\/.\-](\d{1,2})[\s\/.\-](\d{1,2})\b/g))add(m[1],m[2],m[3],m.index,m[0]);
 for(const m of text.matchAll(/\b(\d{1,2})[\s\/.\-](\d{1,2})[\s\/.\-](20\d{2}|\d{2})\b/g))add(m[3],m[2],m[1],m.index,m[0]);
 const mon=months.map(a=>a+'|'+a.slice(0,3)+'\\.?').join('|');
 for(const m of text.matchAll(new RegExp('\\b(\\d{1,2})\\s+('+mon+')\\s+(20\\d{2}|\\d{2})\\b','g'))){const idx=months.findIndex(n=>n.startsWith(m[2].replace('.','')));if(idx>=0)add(m[3],idx+1,m[1],m.index,m[0])}
 // Six digits without separators are too ambiguous unless explicitly labelled as expiry.
 for(const m of text.matchAll(/\b(?:scad(?:enza)?\.?|exp\.?)\s*[:=]?\s*(\d{2})(\d{2})(\d{2})\b/g))add(m[3],m[2],m[1],m.index,m[0]);
 return [...out.values()].sort((a,b)=>b.score-a.score||a.date.localeCompare(b.date)).slice(0,12)
}
function categoryFromTags(tags){const s=String(tags||'').toLowerCase();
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
 let ids=new Set;const items=s.items.slice(0,2000).map(x=>cleanItem(x,true)).filter(x=>{if(!x||ids.has(x.id))return false;ids.add(x.id);return true});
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
function reminderDate(item,today=dateKey(new Date())){if(!validDate(item.expiry)||dayDiff(item.expiry,today)<0)return null;let target=addDays(item.expiry,-item.remindDays);return dayDiff(target,today)<0?today:target}
function escICS(v){return String(v||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,')}
function utcStamp(d){return d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')}
function foldICS(s){const enc=new TextEncoder;let lines=[],line='';for(const ch of s){if(enc.encode(line+ch).length>75){lines.push(line);line=' '+ch}else line+=ch}lines.push(line);return lines.join('\r\n')}
function calendarICS(items,today=dateKey(new Date()),settings=defaults){const now=new Date;let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Frigo Smart//Promemoria alimenti//IT','CALSCALE:GREGORIAN','METHOD:PUBLISH'];for(const item of items){const key=reminderDate(item,today);if(!key)continue;const dt=dateObj(key);let [h,m]=settings.remindTime.split(':').map(Number);dt.setHours(h,m,0,0);if(key===today&&dt<=now)dt.setTime(now.getTime()+5*60000);const end=new Date(dt.getTime()+15*60000);lines.push('BEGIN:VEVENT','UID:'+item.id+'-'+item.expiry+'@frigosmart.local','DTSTAMP:'+utcStamp(now),'DTSTART:'+utcStamp(dt),'DTEND:'+utcStamp(end),'SUMMARY:'+escICS('Frigo Smart · '+item.name),'DESCRIPTION:'+escICS('Controlla '+item.name+' ('+item.qty+' '+item.unit+') · '+item.location+' · data in etichetta '+formatDate(item.expiry)+'. Verifica lo stato del prodotto.'),'BEGIN:VALARM','TRIGGER:-PT0M','ACTION:DISPLAY','DESCRIPTION:'+escICS('Da controllare: '+item.name),'END:VALARM','END:VEVENT')}lines.push('END:VCALENDAR');return lines.map(foldICS).join('\r\n')+'\r\n'}
g.FrigoCore={locations,categories,defaults,dateKey,validDate,dateObj,addDays,dayDiff,formatDate,daysText,bucket,normalizeBarcode,validBarcode,dateCandidates,categoryFromTags,cleanItem,cleanState,cleanSettings,cleanProduct,reminderDate,calendarICS,uid,normalizeCategory,sortInventory,inventorySorts,units,packUnits,quantity,unitLabel,qtyLabel,cleanPack,adjustDefault,normalizedName,cleanProfile,rememberProduct,searchProfiles,reusableProduct,money,parseMoney,parseReceiptText,cleanReceiptLine,cleanReceipt,receiptSum,unitCost,priceGroups};
})(typeof globalThis!=='undefined'?globalThis:window);
