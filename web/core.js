// Scoop data layer: storage, people, posts, encryption. Every person writes only their own documents.
export const NATIVE=!!self.Capacitor?.isNativePlatform?.();
export const LINK=NATIVE?'https://scoop-3pv.pages.dev/':/^(localhost|127\.)/.test(location.hostname)?'':location.origin+'/';
export let auth=null,recovering=false;let mediaUrl;
export const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
class Raw{constructor(s){this.s=s}toString(){return this.s}}
export const raw=s=>new Raw(s);
const one=v=>v==null||v===false||v===true?'':v instanceof Raw?v.s:Array.isArray(v)?v.map(one).join(''):esc(v);
export const html=(t,...v)=>new Raw(t.reduce((a,s,i)=>a+one(v[i-1])+s));
export const put=(el,h)=>{if(el)el.innerHTML=one(h);return el};
export const uidgen=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
export const clone=o=>JSON.parse(JSON.stringify(o??{}));
export const num=n=>n<1000?''+n:n<1e6?(n/1e3).toFixed(n<1e4?1:0).replace('.0','')+'K':(n/1e6).toFixed(1).replace('.0','')+'M';
export const ago=t=>{const s=(Date.now()-t)/1e3;return s<60?'now':s<3600?(s/60|0)+'m':s<86400?(s/3600|0)+'h':s<604800?(s/86400|0)+'d':new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'})};
export const pl=(n,w)=>num(n)+' '+w+(n==1?'':'s');
export const mmss=s=>(s/60|0)+':'+String(Math.floor(s%60)).padStart(2,'0');

export const SOUNDS=[['bounce','Bounce House',16],['golden-hour','Golden Hour',20.9],['pan-flip','Pan Flip',15],['night-cat','Night Cat',18.5],['deep-blue','Deep Blue',19],['arcade-run','Arcade Run',13.7]].map(([f,title,dur])=>({id:'pow-'+f /* kept: posts already use these ids */,title,by:'scoop',url:'sounds/'+f+'.mp3',dur}));
const BRAND={handle:'scoop',name:'Scoop',bio:'',builtin:1};

export const S={uid:null,ready:false,mode:'loading',canWrite:false,admin:false,badges:new Map,me:null,posts:new Map,comments:new Map,idx:{},
 profiles:new Map,feed:new Map,acts:new Map,talk:new Map,mail:new Map,live:new Map,mod:new Map,priv:new Map};
const COL=['profiles','feed','acts','talk','mail','live'];
let db,assets,use;const subs=new Set,loaded=new Set,blobs=new Map;
export const onChange=f=>subs.add(f);
let dirty=new Set,tick;
export const changed=k=>{dirty.add(k);tick??=setTimeout(()=>{const d=dirty;dirty=new Set;tick=null;if(d.has('feed')||d.has('priv'))buildPosts();if(d.has('talk')||d.has('feed'))buildTalk();if(d.has('acts')||d.has('profiles')||d.has('talk'))buildIdx();S.me=S.profiles.get(S.uid);for(const f of subs)f(d)},30)};
export const cap=n=>use(n);

/* ---------- local preview store: same calls as the hosted one ---------- */
function localDb(){
  const ls=(()=>{try{localStorage.setItem('_','');return localStorage}catch{const m={};return{getItem:k=>m[k]??null,setItem:(k,v)=>m[k]=v,removeItem:k=>delete m[k]}}})();
  const L=new Map,ch=self.BroadcastChannel?new BroadcastChannel('scoopdb'):{postMessage(){}};
  const rd=c=>JSON.parse(ls.getItem('scoop:'+c)||'{}');
  const snap=c=>({docs:Object.entries(rd(c)).map(([id,d])=>({id,exists:true,data:()=>d})),metadata:{fromCache:false}});
  const fire=c=>L.get(c)?.forEach(f=>f(snap(c)));ch.onmessage=e=>fire(e.data);
  const wr=(c,id,d)=>{const o=rd(c);if(d)o[id]=d;else delete o[id];ls.setItem('scoop:'+c,JSON.stringify(o));fire(c);ch.postMessage(c)};
  const doc=p=>{const i=p.lastIndexOf('/'),c=p.slice(0,i),id=p.slice(i+1);return{get:async()=>{const d=rd(c)[id];return{exists:!!d,data:()=>d,metadata:{fromCache:false}}},set:async d=>wr(c,id,d),delete:async()=>wr(c,id),acquire:async()=>({acquired:true})}};
  return{doc,collection:c=>({onSnapshot(f){L.set(c,[...(L.get(c)||[]),f]);setTimeout(()=>f(snap(c)));return()=>{}}})};
}
const idb=()=>new Promise((r,j)=>{const q=indexedDB.open('scoop',1);q.onupgradeneeded=()=>{q.result.createObjectStore('blobs');q.result.createObjectStore('drafts')};q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
export async function store(name,mode,f){const d=await idb();return new Promise((r,j)=>{const t=d.transaction(name,mode),q=f(t.objectStore(name));t.oncomplete=()=>{r(q?.result);d.close()};t.onerror=()=>j(t.error)})}
async function localUse(n){
  if(n=='db')return localDb();
  if(n=='user'){const u=new URLSearchParams(location.search).get('u')||'local';return{id:async()=>u,can:async()=>true,canEdit:async()=>true}}
  if(n=='assets'){try{const k=await store('blobs','readonly',s=>s.getAllKeys()),v=await store('blobs','readonly',s=>s.getAll());k.forEach((x,i)=>blobs.set(x,URL.createObjectURL(v[i])))}catch{}
    const bc=self.BroadcastChannel&&new BroadcastChannel('scoopblob');if(bc)bc.onmessage=e=>{blobs.set(e.data[0],URL.createObjectURL(e.data[1]));changed('feed')};
    return{async upload(b){const id='b'+uidgen();blobs.set(id,URL.createObjectURL(b));bc?.postMessage([id,b]);try{await store('blobs','readwrite',s=>s.put(b,id))}catch{}return{id}},async delete(id){try{await store('blobs','readwrite',s=>s.delete(id))}catch{}}}}
  if(n=='room')return localRoom();
  return null}
function localRoom(){const me=uidgen();return{async join(name){const c=new BroadcastChannel('scooproom-'+name),H={},ps=new Map([[me,{peer:me,isMe:true,presence:{}}]]);let pf;
  const say=()=>c.postMessage({hi:me});c.onmessage=e=>{const d=e.data;if(d.bye){ps.delete(d.bye);pf?.({peers:[...ps.values()]})}else if(d.hi){if(!ps.has(d.hi)){ps.set(d.hi,{peer:d.hi,presence:{}});say()}pf?.({peers:[...ps.values()]})}else H[d.t]?.({data:d.d,by:d.by,peer:d.p})};say();
  return{on:(t,f)=>{H[t]=f},emit:async(t,d)=>{const m={t,d,by:S.uid,p:me};c.postMessage(m);H[t]?.({data:d,by:S.uid,peer:me})},onPeers:f=>{pf=f;f({peers:[...ps.values()]})},presence:async()=>{},leave:async()=>{c.postMessage({bye:me});c.close()}}}}}

/* ---------- boot ---------- */
export async function boot(){
  // ?u=name on localhost keeps everything in this browser, for tests
  const hosted=!(/^(localhost|127\.)/.test(location.hostname)&&new URLSearchParams(location.search).has('u'));
  if(hosted){const m=await import('./supa.js');({use,auth,mediaUrl,recovering}=m)}else use=(m=>n=>m[n]??=localUse(n))({});
  const [d,u]=await Promise.all([use('db'),use('user')]);
  if(!d){S.mode='offline';buildPosts();buildIdx();changed('profiles');return}
  db=d;S.badges=d.badges||S.badges;S.uid=await u?.id()||null;assets=await use('assets');
  S.canWrite=!!S.uid&&(await u.can('data.write'))!==false;S.admin=!!(await u?.canEdit());S.mode=hosted?'on':'local';
  const slow=setTimeout(()=>{S.slow=true;changed('profiles')},10000);
  const sub=(name,path,map)=>db.collection(path).onSnapshot(s=>{
    const keep=pend.get(name);map.clear();for(const x of s.docs)map.set(x.id,x.data());
    if(keep)for(const[k,v]of keep)map.set(k,v);
    if(!s.metadata.fromCache)loaded.add(name);
    if(!S.ready&&['profiles','feed','acts',...(S.uid?['priv']:[])].every(k=>loaded.has(k))){S.ready=true;clearTimeout(slow);S.slow=false;setTimeout(init)}
    changed(name)},e=>{console.warn(name,e.code);if(e.code=='revoked'){S.canWrite=false;S.mode='offline'}changed(name)});
  for(const c of COL)sub(c,c,S[c]);
  sub('mod','moderation',S.mod);
  if(S.uid)sub('priv','data/users/'+S.uid,S.priv);
}
/* ---------- writing: one write at a time per document, newest wins ---------- */
const pend=new Map,busy=new Map;
const pathOf=(c,id)=>(c=='priv'?'data/users/'+S.uid:c=='mod'?'moderation':c)+'/'+id;
export async function save(c,fn,id=S.uid){
  if(!S.uid)throw Object.assign(Error('Sign in to do that.'),{code:'signin'});
  if(!loaded.has(c))throw Error('Still loading. Try again in a moment.');
  const d=clone(S[c].get(id));fn(d);S[c].set(id,d);
  if(!pend.has(c))pend.set(c,new Map);pend.get(c).set(id,d);changed(c);
  const k=c+'/'+id;if(busy.has(k))return busy.get(k);
  const run=(async()=>{try{let x;do{x=pend.get(c).get(id);
      try{await db.doc(pathOf(c,id)).set(x)}catch(e){if(e.code!='unavailable')throw e;await new Promise(r=>setTimeout(r,500+Math.random()*600));await db.doc(pathOf(c,id)).set(x)}
    }while(pend.get(c).get(id)!==x)}
    catch(e){if(e.code=='invalid_argument'&&c!='priv')S.canWrite=false;throw Error(e.code=='quota_exceeded'?'Scoop is full. Delete something and try again.':e.code=='invalid_argument'?'That didn’t save. Try again.':'That didn’t save. Try again.')}
    finally{pend.get(c).delete(id);if(!pend.get(c).size)pend.delete(c);busy.delete(k)}})();
  busy.set(k,run);return run}
export const prefs=()=>S.priv.get('prefs')||{},favs=()=>S.priv.get('favs')||{},hist=()=>S.priv.get('history')||{};
export async function upload(blob){if(!assets)throw Error('Sign in to do that.');
  const b=new Blob([blob],{type:blob.type.split(';')[0]});if(b.size>32*1048576)throw Error('That file is over 32 MB. Trim it and try again.');
  try{return(await assets.upload(b)).id}catch(e){throw Error(e.message||'The upload failed. Try again.')}}
export const removeAsset=id=>id&&assets?.delete(id).catch(()=>{});
export const url=id=>!id?'':/^(sounds\/|blob:)/.test(id)?id:blobs.get(id)||(S.mode=='on'?mediaUrl(id):'');

/* ---------- encryption: messages and non-public posts ---------- */
const C=self.crypto?.subtle,b64=b=>btoa(Array.from(new Uint8Array(b),c=>String.fromCharCode(c)).join('')),un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt());
const EC={name:'ECDH',namedCurve:'P-256'};let priv;const pairs=new Map;
export async function newKey(){const k=await C.generateKey(EC,true,['deriveKey']);const j=await C.exportKey('jwk',k.privateKey);await save('priv',d=>{d.jwk=j},'keys');priv=k.privateKey;pairs.clear();opened.clear();return{x:j.x,y:j.y}}
async function pair(uid){const pub=S.profiles.get(uid)?.pub;if(!priv||!pub)throw Error('no key');const k=uid+pub.x;
  if(!pairs.has(k))pairs.set(k,C.importKey('jwk',{kty:'EC',crv:'P-256',x:pub.x,y:pub.y},EC,false,[]).then(p=>C.deriveKey({name:'ECDH',public:p},priv,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])));return pairs.get(k)}
const enc=async(k,o)=>{const i=crypto.getRandomValues(new Uint8Array(12));return{i:b64(i),c:b64(await C.encrypt({name:'AES-GCM',iv:i},k,new TextEncoder().encode(JSON.stringify(o))))}};
const dec=async(k,p)=>JSON.parse(new TextDecoder().decode(await C.decrypt({name:'AES-GCM',iv:un(p.i)},k,un(p.c))));
const aes=r=>C.importKey('raw',un(r),'AES-GCM',false,['encrypt','decrypt']);
const wrapFor=async(r,ids)=>{const w={};for(const u of ids)try{w[u]=await enc(await pair(u),r)}catch{}return w};
const opened=new Map,opening=new Set;
// Returns the decrypted value, null if this person can't open it, or undefined while it is being opened.
function open(id,p,key,topic){const k=id+p.i;if(opened.has(k))return opened.get(k);if(!priv){return undefined}
  if(!opening.has(k)){opening.add(k);(async()=>{let v=null;try{v=await dec(await key(),p)}catch{}opened.set(k,v);opening.delete(k);changed(topic)})()}}
const rawKey=async(o,by)=>dec(await pair(by),o.w[S.uid]);

/* ---------- people ---------- */
export const person=u=>u=='scoop'?BRAND:S.profiles.get(u)||{handle:'unknown',name:'Someone',gone:1};
export const byHandle=h=>{h=h.toLowerCase();for(const[u,p]of S.profiles)if(p.handle==h)return u;if(h=='scoop')return'scoop'};
export const follows=(a,b)=>!!S.acts.get(a)?.follows?.[b]&&(!S.profiles.get(b)?.private||!!S.profiles.get(b).ok?.[a]);
export const requested=(a,b)=>!!S.acts.get(a)?.follows?.[b]&&!follows(a,b);
export const friends=(a,b)=>follows(a,b)&&follows(b,a);
export const followers=u=>S.idx.fol?.get(u)||[],following=u=>Object.keys(S.acts.get(u)?.follows||{}).filter(b=>follows(u,b));
export const blocked=u=>!!prefs().blocked?.[u]||!!S.mod.get('removed')?.users?.[u];
export const allowed=(rule,owner)=>owner==S.uid||rule=='everyone'||!rule||(rule=='followers'&&follows(S.uid,owner))||(rule=='friends'&&friends(S.uid,owner));
export const people=()=>[...S.profiles].filter(([u])=>!blocked(u)).map(([u,p])=>({uid:u,...p}));
const audience=(vis,u=S.uid)=>vis=='friends'?followers(u).filter(f=>follows(u,f)):followers(u);

/* ---------- derived views ---------- */
const TAG=/#([\p{L}\p{N}_]+)/gu;
export const tagsOf=t=>[...new Set([...(t||'').matchAll(TAG)].map(m=>m[1].toLowerCase()))];
function buildPosts(){const m=new Map;const add=(p,by)=>m.set(p.id,{...p,by,tags:tagsOf(p.cap)});
  for(const[u,d]of S.feed)for(const p of d.posts||[]){if(p.w){const o=open(p.id,p,()=>rawKey(p,u).then(aes),'feed');if(o)add({...o,id:p.id,ts:p.ts,w:p.w},u)}else add(p,u)}
  for(const p of S.priv.get('onlyme')?.posts||[])add({...p,vis:'me'},S.uid);
  S.posts=m}
function buildTalk(){const m=new Map;for(const[u,d]of S.talk)for(const c of d.c||[]){let t=c.t;if(c.x){const p=S.posts.get(c.p);if(!p?.w)continue;t=open(c.id,c.x,()=>rawKey(p,p.by).then(aes),'talk');if(!t)continue}
    if(!m.has(c.p))m.set(c.p,[]);m.get(c.p).push({...c,t,by:u})}S.comments=m}
function buildIdx(){const x={like:new Map,repost:new Map,clike:new Map,fol:new Map};const inc=(m,k,u)=>{const a=m.get(k);a?a.push(u):m.set(k,[u])};
  for(const[u,a]of S.acts){if(S.mod.get('removed')?.users?.[u])continue;for(const k in a.likes)inc(x.like,k,u);for(const k in a.reposts)inc(x.repost,k,u);for(const k in a.clikes)inc(x.clike,k,u);for(const k in a.follows)if(follows(u,k))inc(x.fol,k,u)}
  S.idx=x}
export const count=(k,id)=>S.idx[k]?.get(id)?.length||0;
export const has=(k,id)=>!!S.acts.get(S.uid)?.[k]?.[id];
const wordHit=t=>{const w=prefs().words;if(!w?.length||!t)return false;t=t.toLowerCase();return w.some(x=>t.includes(x))};
export const visible=p=>p&&!blocked(p.by)&&!S.mod.get('removed')?.posts?.[p.id]&&!(prefs().restricted&&p.mature&&p.by!=S.uid)&&(p.by==S.uid||!wordHit(p.cap))&&!prefs().nope?.[p.id];
export const comments=id=>{const p=S.posts.get(id);return(S.comments.get(id)||[]).filter(c=>!blocked(c.by)&&!p?.hide?.[c.id]&&(c.by==S.uid||!wordHit(c.t)))};
export const all=()=>[...S.posts.values()].filter(visible).sort((a,b)=>b.ts-a.ts);
export const postsBy=u=>all().filter(p=>p.by==u);
export const repostsBy=u=>Object.entries(S.acts.get(u)?.reposts||{}).sort((a,b)=>b[1]-a[1]).map(([id])=>S.posts.get(id)).filter(visible);
export const totalLikes=u=>[...S.posts.values()].filter(p=>p.by==u).reduce((n,p)=>n+count('like',p.id),0);
export function forYou(){const h=hist(),w=h.tags||{},now=Date.now();return all().filter(p=>p.by!=S.uid||now-p.ts<36e5).map(p=>{
    const age=(now-p.ts)/864e5;let s=6/(1+age/3)+Math.log2(1+count('like',p.id)*2+comments(p.id).length*3+count('repost',p.id)*4);
    for(const t of p.tags)s+=Math.max(-4,Math.min(4,w[t]||0));s+=Math.max(-4,Math.min(4,w['@'+p.by]||0));if(follows(S.uid,p.by))s+=2;
    if(count('repost',p.id)&&S.idx.repost.get(p.id).some(u=>friends(S.uid,u)))s+=2;if(h.seen?.[p.id])s-=9;return{p,s}}).sort((a,b)=>b.s-a.s).map(x=>x.p)}
export const trends=()=>{const m=new Map;for(const p of all())for(const t of p.tags){const x=m.get(t)||{tag:t,n:0,s:0,p};x.n++;x.s+=1+count('like',p.id)*.5+Math.max(0,3-(Date.now()-p.ts)/864e5);m.set(t,x)}return[...m.values()].sort((a,b)=>b.s-a.s)};
export const soundOf=p=>p.sound||{id:p.kind=='photos'?'':'orig:'+p.id,title:p.st||'Original sound',by:p.by};
export function sound(id){const b=SOUNDS.find(s=>s.id==id);if(b)return b;const p=S.posts.get(id.replace('orig:',''));return visible(p)&&p.kind=='video'?{id,title:p.st||'Original sound',by:p.by,url:url(p.src),dur:p.dur}:null}
export const sounds=()=>[...SOUNDS,...all().filter(p=>p.kind=='video'&&!p.sound&&p.audio!==false).map(p=>sound('orig:'+p.id))];

/* ---------- actions ---------- */
export const toggle=(k,id)=>{const on=!has(k,id);const pr=save('acts',d=>{d[k]??={};if(on)d[k][id]=Date.now();else delete d[k][id]});const p=S.posts.get(id);if(p&&k=='likes'&&on)learn(p,1);return pr};
let lt,ln=[];
export function learn(p,v,seen){ln.push([p,v,seen]);clearTimeout(lt);lt=setTimeout(()=>{const q=ln;ln=[];if(!S.uid||prefs().nohist)return;save('priv',d=>{d.tags??={};d.seen??={};for(const[p,v,s]of q){for(const t of[...p.tags,'@'+p.by])d.tags[t]=+((d.tags[t]||0)*.97+v).toFixed(2);if(s)d.seen[p.id]=Date.now()}
    const e=Object.entries(d.seen);if(e.length>600)d.seen=Object.fromEntries(e.sort((a,b)=>b[1]-a[1]).slice(0,500))},'history').catch(()=>{})},5000)}
export async function publish(p){
  if(p.vis=='me')return save('priv',d=>{(d.posts??=[]).unshift(p)},'onlyme');
  if(p.vis!='everyone')p=await seal(p);
  return save('feed',d=>{(d.posts??=[]).unshift(p)})}
async function seal(p,r=b64(crypto.getRandomValues(new Uint8Array(32)))){const{id,ts,w,by,tags,...body}=p;return{id,ts,...await enc(await aes(r),body),w:await wrapFor(r,[S.uid,...audience(p.vis)])}}
export async function editPost(id,f){const p=clone(S.posts.get(id)),was=p.vis;delete p.by;delete p.tags;f(p);
  if(was=='me'&&p.vis=='me')return save('priv',d=>{d.posts=d.posts.map(x=>x.id==id?p:x)},'onlyme');
  if(was=='me'||p.vis=='me'){await publish(p);return drop(id,was=='me'?'priv':'feed')}
  let q=p;if(p.vis!='everyone')q=await seal(p,p.w?await rawKey(p,S.uid):undefined);else delete q.w;
  return save('feed',d=>{d.posts=d.posts.map(x=>x.id==id?q:x)})}
const drop=(id,c)=>c=='priv'?save('priv',d=>{d.posts=(d.posts||[]).filter(x=>x.id!=id)},'onlyme'):save('feed',d=>{d.posts=(d.posts||[]).filter(x=>x.id!=id)});
export async function deletePost(id){const p=S.posts.get(id);await drop(id,p.vis=='me'?'priv':'feed');for(const a of[p.src,p.poster,...(p.photos||[])])removeAsset(a)}
// People who gained access since a sealed post was made get its key the next time its author is here.
let share1;async function reshare(){if(share1||!priv||!S.canWrite)return;share1=1;try{for(const p of S.feed.get(S.uid)?.posts||[])if(p.w){const o=S.posts.get(p.id);if(!o)continue;const aud=audience(o.vis),miss=aud.filter(u=>!p.w[u]&&S.profiles.get(u)?.pub),gone=Object.keys(p.w).filter(u=>u!=S.uid&&!aud.includes(u));
    if(miss.length||gone.length){const w=await wrapFor(await rawKey(p,S.uid),miss);await save('feed',d=>{const x=d.posts.find(x=>x.id==p.id);Object.assign(x.w,w);gone.forEach(u=>delete x.w[u])})}}
    for(const c of S.mail.get(S.uid)?.chats||[]){const miss=c.m.filter(u=>!c.w[u]&&S.profiles.get(u)?.pub);if(miss.length){const w=await wrapFor(await rawKey(c,S.uid),miss);if(Object.keys(w).length)await save('mail',d=>{Object.assign(d.chats.find(x=>x.id==c.id).w,w)})}}}catch(e){console.warn(e)}share1=0}
export async function comment(pid,t,r){const p=S.posts.get(pid),c={id:uidgen(),p:pid,ts:Date.now(),...(r?{r}:{})};if(p.w)c.x=await enc(await aes(await rawKey(p,p.by)),t);else c.t=t;learn(p,.6);
  return save('talk',d=>{d.c=[...(d.c||[]),c].slice(-900)})}
export const uncomment=id=>save('talk',d=>{d.c=(d.c||[]).filter(c=>c.id!=id)});
export async function claim(h){h=h.toLowerCase();if(!/^[a-z0-9_.]{3,20}$/.test(h))throw Error('Use 3 to 20 letters, numbers, dots or underscores.');
  if((!S.admin&&(h=='scoop'||h=='pow'))||people().some(p=>p.handle==h&&p.uid!=S.uid))throw Error('@'+h+' is taken. Try another.');
  if(db.claim){if(!await db.claim(h))throw Error('@'+h+' is taken. Try another.');return h}
  const ref=db.doc('handles/'+h);let l;try{l=await ref.acquire({holder:S.uid,ttlMs:8000})}catch{throw Error('You can watch here, but making an account needs permission from the owner.')}
  const g=await ref.get();if(!l.acquired||(g.exists&&g.data().uid&&g.data().uid!=S.uid))throw Error('@'+h+' is taken. Try another.');
  await ref.set({uid:S.uid});const old=S.me?.handle;if(old&&old!=h)db.doc('handles/'+old).set({}).catch(()=>{});return h}
export async function join(p){const handle=await claim(p.handle);const pub=await ensureKey();await save('profiles',d=>Object.assign(d,p,{handle,pub,ts:d.ts||Date.now()}))}
async function ensureKey(){const j=S.priv.get('keys')?.jwk;if(!j)return newKey();priv=await C.importKey('jwk',j,EC,true,['deriveKey']);return{x:j.x,y:j.y}}
async function init(){try{if(S.uid&&S.priv.get('keys')?.jwk){const pub=await ensureKey();if(S.canWrite&&S.me&&S.me.pub?.x!=pub.x)await save('profiles',d=>{d.pub=pub})}}catch(e){console.warn(e)}changed('feed');changed('mail');changed('priv');setTimeout(reshare,1500)}
onChange(d=>{if(S.ready&&(d.has('acts')||d.has('profiles')))reshare()});
export const resetKey=async()=>{const pub=await newKey();await save('profiles',d=>{d.pub=pub})};

/* ---------- messages: each person's sent messages live in their own document, readable only by the chat ---------- */
export const dmId=u=>'dm:'+[S.uid,u].sort().join(':');
export function chats(){const m=new Map,get=(id,x)=>{if(!m.has(id))m.set(id,{id,msgs:[],react:{},...x});return m.get(id)};
  for(const[u,d]of S.mail)for(const c of d.chats||[])if(c.m.includes(S.uid)&&!d.left?.[c.id])get(c.id,{group:1,m:c.m,name:c.name,by:u,w:c.w});
  for(const[u,d]of S.mail){if(blocked(u))continue;for(const x of d.msgs||[]){const dm=x.to.startsWith('dm:');if(dm&&!x.to.split(':').slice(1).includes(S.uid))continue;
      const c=dm?get(x.to,{m:x.to.split(':').slice(1)}):m.get(x.to);if(!c)continue;const o=c.m.filter(a=>a!=S.uid)[0]||S.uid;
      const b=open(x.id,x,()=>c.group?rawKey(c,c.by).then(aes):pair(o),'mail');c.msgs.push({id:x.id,ts:x.ts,by:u,b})}
    for(const id in d.react||{})for(const c of m.values())(c.react[id]??={})[u]=d.react[id]}
  const p=prefs(),left=S.mail.get(S.uid)?.left||{};const out=[];for(const c of m.values()){if(left[c.id])continue;c.msgs.sort((a,b)=>a.ts-b.ts);c.last=c.msgs.at(-1);const del=p.cleared?.[c.id];if(del){c.msgs=c.msgs.filter(x=>x.ts>del);if(!c.msgs.length&&!c.group)continue}
    c.other=c.group?null:c.m.find(a=>a!=S.uid)||S.uid;if(c.other&&blocked(c.other))continue;const from=c.group?c.by:c.other;
    const rule=S.me?.dm||'everyone',mine=c.msgs.some(x=>x.by==S.uid)||from==S.uid||p.okchat?.[c.id];if(!mine&&(rule=='none'||(rule=='friends'&&!friends(S.uid,from))))continue;
    c.request=!mine&&!follows(S.uid,from);c.unread=c.msgs.filter(x=>x.by!=S.uid&&x.ts>(p.read?.[c.id]||0)).length;out.push(c)}
  return out.sort((a,b)=>(b.last?.ts||0)-(a.last?.ts||0))}
export async function send(chat,body){let k;if(chat.group)k=await aes(await rawKey(chat,chat.by));else try{k=await pair(chat.other)}catch{throw Error('This person hasn’t opened Scoop since joining, so they can’t get messages yet.')}
  const m={id:uidgen(),to:chat.id,ts:Date.now(),...await enc(k,body)};opened.set(m.id+m.i,body);
  return save('mail',d=>{d.msgs=[...(d.msgs||[]),m];while(JSON.stringify(d.msgs).length>200000)d.msgs.shift()})}
export const chatWith=u=>chats().find(c=>c.id==dmId(u))||{id:dmId(u),m:[S.uid,u],other:u,msgs:[],react:{}};
export async function newGroup(name,ids){const r=b64(crypto.getRandomValues(new Uint8Array(32))),m=[S.uid,...ids],c={id:'g'+uidgen(),name,m,w:await wrapFor(r,m)};await save('mail',d=>{(d.chats??=[]).push(c)});return c.id}
export const canDM=u=>{const r=S.profiles.get(u)?.dm||'everyone';return u!='scoop'&&(r=='everyone'||(r=='friends'&&friends(S.uid,u))||chatWith(u).msgs.some(m=>m.by==u))};

/* ---------- notifications are worked out from what others did ---------- */
export function notes(){const o=[],me=S.uid,off=prefs().mute||{},h=S.me?.handle;if(!me)return o;const add=(type,by,ts,x)=>{if(by!=me&&!blocked(by)&&!off[type])o.push({type,by,ts,...x})};
  const mine=id=>S.posts.get(id)?.by==me;
  for(const[u,a]of S.acts){if(u==me)continue;for(const k in a.likes)if(mine(k))add('likes',u,a.likes[k],{post:k});for(const k in a.reposts)if(mine(k))add('reposts',u,a.reposts[k],{post:k});
    if(a.follows?.[me])add('followers',u,a.follows[me],{req:requested(u,me)});for(const g of a.gifts||[])if(g.to==me)add('live',u,g.ts,{gift:g.g})}
  const own=new Set((S.talk.get(me)?.c||[]).map(c=>c.id)),at=h&&new RegExp('@'+h.replace(/\./g,'\\.')+'(?![\\w.])','i'),mrule=S.me?.mention;
  for(const[u,a]of S.acts)for(const k in a.clikes)if(own.has(k)){const c=S.talk.get(me).c.find(c=>c.id==k);add('likes',u,a.clikes[k],{post:c.p,c:k})}
  for(const[pid]of S.comments)for(const c of comments(pid)){if(own.has(c.r))add('replies',c.by,c.ts,{post:pid,text:c.t});else if(at?.test(c.t)&&allowed2(mrule,c.by))add('mentions',c.by,c.ts,{post:pid,text:c.t});else if(mine(pid))add('comments',c.by,c.ts,{post:pid,text:c.t})}
  if(at)for(const p of all())if(at.test(p.cap||'')&&allowed2(mrule,p.by))add('mentions',p.by,p.ts,{post:p.id,text:p.cap});
  for(const[u]of S.live)if(isLive(u)&&follows(me,u))add('live',u,S.live.get(u).t0,{live:1});
  for(const[u,l]of S.live)if(isLive(u)&&l.guests?.[me])add('live',u,l.guests[me],{invite:1});
  return o.sort((a,b)=>b.ts-a.ts).slice(0,150)}
const allowed2=(rule,by)=>!rule||rule=='everyone'||(rule=='friends'&&friends(S.uid,by));
export const canMention=u=>{const r=S.profiles.get(u)?.mention;return !r||r=='everyone'||(r=='friends'&&friends(S.uid,u))};
export const isLive=u=>{const l=S.live.get(u);return !!l?.on&&Date.now()-l.ts<40000&&!blocked(u)};
export const GIFTS=[['spark','Spark',1],['balloon','Balloon',5],['crown','Crown',20],['rocket','Rocket',50]].map(([id,n,c])=>({id,n,c}));
export const coins=()=>{const d=new Date().setHours(0,0,0,0);return 100-(S.acts.get(S.uid)?.gifts||[]).filter(g=>g.ts>d).reduce((n,g)=>n+(GIFTS.find(x=>x.id==g.g)?.c||0),0)};
export const giftTotal=u=>[...S.acts.values()].reduce((n,a)=>n+(a.gifts||[]).filter(g=>g.to==u).reduce((m,g)=>m+(GIFTS.find(x=>x.id==g.g)?.c||0),0),0);
export {db as _db};
