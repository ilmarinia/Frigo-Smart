(function(g){
'use strict';
const F=g.FrigoFamilyCore, storage='frigo-smart.family.v1';
let cfg=g.FRIGO_FIREBASE_CONFIG,auth=null,db=null,user=null,env=null,remote={},ready=false,stop=null,timer=null,busy=false,retry=false,bridge=null,problem='',conflicts=[],lastSync=0,memberInfo=null,initialized=false,activated=false,connection='local';
const clone=F.clone;
function safeRead(){try{const e=JSON.parse(localStorage.getItem(storage)||'null');return e&&e.uid&&e.fid&&e.state&&e.base?e:null}catch{return null}}
env=safeRead();
function save(){try{if(env)localStorage.setItem(storage,JSON.stringify(env));else localStorage.removeItem(storage);return true}catch(e){problem='Spazio locale insufficiente. Esporta un backup; modifiche da preservare.';notify();return false}}
function notify(){bridge?.status?.(snapshot())}
function snapshot(){return {configured:!!cfg,initialized,account:user?{email:user.email,verified:user.emailVerified}:null,active:activated,fid:activated?env.fid:null,isOwner:!!user&&memberInfo?.ownerUid===user.uid,members:memberInfo?.members||[],pending:activated?F.pending(F.records(env.state),env.base).length:0,conflicts:conflicts.map(k=>({key:k,local:F.records(env.state)[k]?.payload||null,cloud:remote[k]?.deleted?null:remote[k]?.payload||null})),problem,connection,lastSync,savedWorkspace:!!env}}
function schedule(ms=120){clearTimeout(timer);timer=setTimeout(sync,ms)}
function fail(e){problem=String(e?.code||'').includes('permission-denied')?'Accesso alla famiglia non autorizzato o revocato. Dati locali mantenuti.':String(e?.message||e);connection=navigator.onLine?'error':'offline';notify()}
function unlisten(){stop?.();stop=null;ready=false;remote={};conflicts=[]}
function listen(){unlisten();if(!activated)return;const fid=env.fid,uid=env.uid;
 stop=db.collection('families').doc(fid).collection('records').onSnapshot({includeMetadataChanges:true},snap=>{
  if(!activated||env.fid!==fid||env.uid!==uid)return;
  if(snap.metadata.fromCache){connection=navigator.onLine?'connecting':'offline';notify();return}
  remote={};snap.forEach(doc=>{remote[doc.id]=doc.data()});ready=true;connection='connected';problem='';schedule();notify()
 },fail)
}
async function initialize(b){bridge=b;if(!cfg){initialized=true;notify();return}try{
 firebase.initializeApp(cfg);auth=firebase.auth();db=firebase.firestore();
 await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
 auth.onAuthStateChanged(async u=>{
  user=u;initialized=true;
  if(activated&&(!u||u.uid!==env.uid||!u.emailVerified)){unlisten();activated=false;bridge.local();connection='local'}
  if(u&&u.emailVerified&&env&&u.uid===env.uid&&!activated){activated=true;bridge.apply(clone(env.state));connection='connecting';listen();refreshMembers().catch(fail)}
  notify()
 });
 window.addEventListener('online',()=>{if(activated){connection='connecting';if(!stop)listen();schedule()}notify()});
 window.addEventListener('offline',()=>{if(activated)connection='offline';notify()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&activated){schedule();refreshMembers().catch(()=>{})}});
 }catch(e){initialized=true;fail(e)}}
async function refreshUser(){if(!auth?.currentUser)throw Error('Accedi prima.');await auth.currentUser.reload();user=auth.currentUser;await user.getIdToken(true);notify();return user.emailVerified}
async function signUp(email,pass){const r=await auth.createUserWithEmailAndPassword(email.trim(),pass);user=r.user;await r.user.sendEmailVerification();notify()}
async function login(email,pass){const r=await auth.signInWithEmailAndPassword(email.trim(),pass);user=r.user;notify()}
async function google(){await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());notify()}
async function resend(){await auth.currentUser.sendEmailVerification()}
async function reset(email){await auth.sendPasswordResetEmail(email.trim())}
function requireUser(){if(!auth?.currentUser?.emailVerified)throw Error('Verifica prima il tuo indirizzo email.');return auth.currentUser}
async function ensureNotActive(){if(activated||env)throw Error('Disconnetti prima l’archivio famiglia salvato su questo dispositivo.')}
async function create(importLocal,localState){const u=requireUser();await ensureNotActive();const fid=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');await db.collection('families').doc(fid).set({ownerUid:u.uid,ownerEmail:u.email,createdAt:firebase.firestore.FieldValue.serverTimestamp()});await activate(fid,importLocal,localState)}
async function join(fid,importLocal,localState){requireUser();await ensureNotActive();fid=fid.trim().toLowerCase();if(!/^[a-f0-9]{32}$/.test(fid))throw Error('Controlla il codice famiglia (32 caratteri).');await activate(fid,importLocal,localState)}
async function activate(fid,importLocal,localState){const u=requireUser(),ref=db.collection('families').doc(fid),doc=await ref.get({source:'server'});if(!doc.exists)throw Error('Famiglia non trovata.');const docs=await ref.collection('records').get({source:'server'});const cloud={};docs.forEach(d=>cloud[d.id]=d.data());const base={},local={};for(const [k,r] of Object.entries(cloud)){base[k]=F.version(r);if(!r.deleted)local[k]={kind:r.kind,id:r.id,payload:r.payload}}
 if(importLocal){for(const [k,r] of Object.entries(F.records(localState))){if(local[k]&&F.localSig(local[k])!==F.localSig(r))throw Error('Alcuni dati locali hanno ID già presenti. Unisci tramite backup separato per evitare sovrascritture.');if(!cloud[k])local[k]=r}}
 const state=F.stateWith(localState,local);
 env={fid,uid:u.uid,state,base};if(!save()){env=null;throw Error('Spazio insufficiente per salvare una copia privata.')}
 activated=true;bridge.apply(clone(env.state));memberInfo=doc.data();connection='connecting';listen();await refreshMembers();notify()
}
async function refreshMembers(){if(!activated||!user)return;const ref=db.collection('families').doc(env.fid),d=await ref.get({source:'server'});if(!d.exists)throw Error('Famiglia non trovata.');memberInfo=d.data();if(memberInfo.ownerUid===user.uid){const m=await ref.collection('members').get({source:'server'});memberInfo.members=m.docs.map(x=>x.id)}notify()}
async function invite(email){requireUser();if(!activated||memberInfo?.ownerUid!==user.uid)throw Error('Solo il proprietario può invitare.');email=email.trim();if(!/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(email)||email.length>254)throw Error('Indirizzo email non valido.');const ref=db.collection('families').doc(env.fid).collection('members').doc(email);if((await ref.get({source:'server'})).exists)return;await ref.set({email,addedAt:firebase.firestore.FieldValue.serverTimestamp()});await refreshMembers()}
async function revoke(email){requireUser();if(!activated||memberInfo?.ownerUid!==user.uid)throw Error('Solo il proprietario può rimuovere un membro.');await db.collection('families').doc(env.fid).collection('members').doc(email).delete();await refreshMembers()}
function change(state){if(!activated)return false;const prev=env.state;env.state=clone(state);if(!save()){env.state=prev;return false}notify();schedule();return true}
async function disconnect(afterBackup=false){if(!afterBackup&&activated&&F.pending(F.records(env.state),env.base).length)throw Error('Ci sono modifiche non sincronizzate: risolvi i conflitti e sincronizza prima, oppure esporta un backup.');if(env&&!activated)throw Error('Accedi con l’account salvato per recuperare prima le modifiche locali.');unlisten();activated=false;env=null;save();bridge.local();memberInfo=null;connection='local';notify()}
async function logout(){if(activated)await disconnect();await auth.signOut();notify()}
async function sync(){
 if(!activated||!ready||!navigator.onLine||!user?.emailVerified)return;
 if(bridge.editing?.()){schedule(700);return}
 if(busy){retry=true;return}busy=true;const fid=env.fid,uid=env.uid;
 try{
  let local=F.records(env.state),p=F.plan(local,env.base,remote),changed=false;
  for(const k of [...p.pull,...p.ack]){const r=remote[k];env.base[k]=F.version(r);if(p.pull.includes(k)){if(!r||r.deleted)delete local[k];else local[k]={kind:r.kind,id:r.id,payload:clone(r.payload)};changed=true}}
  if(changed)env.state=F.stateWith(env.state,local);
  if(!save())return;if(changed)bridge.apply(clone(env.state));
  conflicts=p.conflicts;notify();
  for(const k of p.push){
   if(!activated||env.fid!==fid||env.uid!==uid||bridge.editing?.())break;
   const l=F.records(env.state)[k],b=env.base[k]||{rev:0,sig:'-'},r=remote[k],rec=l||b||r;
   if(!rec.kind||!rec.id)continue;
   const ref=db.collection('families').doc(fid).collection('records').doc(k);
   try{const written=await db.runTransaction(async tx=>{const current=await tx.get(ref),v=F.version(current.exists?current.data():null);if(v.rev!==b.rev||v.sig!==b.sig)throw Error('CONFLITTO');const data={kind:rec.kind,id:rec.id,rev:b.rev+1,deleted:!l,payload:l?.payload||{},updatedBy:uid,updatedAt:firebase.firestore.FieldValue.serverTimestamp()};tx.set(ref,data);return data});if(!activated||env.fid!==fid||env.uid!==uid)return;env.base[k]=F.version(written);remote[k]=written;save();lastSync=Date.now();problem='';notify()}
   catch(e){if(e.message==='CONFLITTO'){const fresh=await ref.get({source:'server'});if(fresh.exists)remote[k]=fresh.data();else delete remote[k];retry=true}else{fail(e);break}}
  }
  if(!conflicts.length&&!F.pending(F.records(env.state),env.base).length){lastSync=Date.now();connection='connected';notify()}
 }catch(e){fail(e)}finally{busy=false;if(retry){retry=false;schedule()}}
}
function resolve(k,useLocal){if(!activated||!conflicts.includes(k))return;const r=remote[k],l=F.records(env.state);if(!useLocal){if(r&&!r.deleted)l[k]={id:r.id,kind:r.kind,payload:clone(r.payload)};else delete l[k];env.state=F.stateWith(env.state,l);bridge.apply(clone(env.state))}env.base[k]=F.version(r);conflicts=conflicts.filter(x=>x!==k);save();notify();schedule()}
g.FrigoFamily={initialize,snapshot,create,join,invite,revoke,signUp,login,google,resend,reset,refreshUser,logout,disconnect,change,resolve,sync};
})(globalThis);
