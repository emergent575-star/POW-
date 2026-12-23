// Scoop on Supabase: accounts, data, files and live rooms. Access rules live in the database, not here.
const URL0='https://cusioijoyeogxyudmhkb.supabase.co',KEY='sb_publishable_LsQI9YuJqAgRCOtcOjkx_Q_Fj51RlLe';
export const recovering=/type=recovery/.test(location.hash);
const sb=self.supabase.createClient(URL0,KEY);
let me=null;
const boom=(e,status)=>Object.assign(Error(e.message),{code:!status||status>=500?'unavailable':e.code,pg:e.code});
const ok=r=>{if(r.error)throw boom(r.error,r.status);return r.data};

/* ---------- data: one cached copy per collection, kept fresh by realtime ---------- */
const COLS=['profiles','feed','acts','talk','live'],cache={},subs={},touched=new Set;
const bin=c=>cache[c]??=new Map;
const cOf=t=>t=='private_docs'?'priv':t=='moderation'?'moderation':t;
const asDocs=m=>[...m].map(([id,d])=>({id,exists:true,data:()=>d}));
function mailDocs(){const m=new Map;for(const r of[...bin('mail').values()].sort((a,b)=>(a.data.ts||0)-(b.data.ts||0))){if(!m.has(r.uid))m.set(r.uid,{chats:[],msgs:[],react:{},left:{}});const d=m.get(r.uid);r.kind=='chats'||r.kind=='msgs'?d[r.kind].push(r.data):d[r.kind][r.id]=r.data.v}return m}
const fire=c=>subs[c]?.({docs:c=='mail'?asDocs(mailDocs()):asDocs(new Map([...bin(c)].map(([k,r])=>[k,r.data]))),metadata:{fromCache:false}});
const keyOf=(c,r)=>c=='mail'?r.uid+'|'+r.kind+'|'+r.id:r.id;
const place=(c,r)=>{const k=keyOf(c,r),o=bin(c).get(k);touched.add(c+k);if(o&&o.updated_at>r.updated_at)return;bin(c).set(k,r)};
async function pages(q){const out=[];for(let i=0;;i+=500){const d=ok(await q().range(i,i+499));out.push(...d);if(d.length<500)return out}}
// verified and admin badges: handed out in the database only, so nobody can give themselves one
const badges=new Map;
let loading;
const load=()=>loading??=(async()=>{try{touched.clear();
  const [docs,mod,priv,mail,bd]=await Promise.all([pages(()=>sb.from('docs').select('*').order('col').order('id')),pages(()=>sb.from('moderation').select('*').order('id')),
    me?pages(()=>sb.from('private_docs').select('*').order('id')):[],me?pages(()=>sb.from('mail').select('*').order('uid').order('kind').order('id')):[],sb.from('handles').select('uid,badges').neq('badges','{}')]);
  if(bd.data){badges.clear();for(const r of bd.data)badges.set(r.uid,r.badges)}
  const fresh=(c,l)=>{const m=new Map(l.map(r=>[keyOf(c,r),r]));for(const[k,r]of bin(c))if(touched.has(c+k)&&!(m.get(k)?.updated_at>r.updated_at))m.set(k,r);cache[c]=m;fire(c)};
  for(const c of COLS)fresh(c,docs.filter(r=>r.col==c));fresh('moderation',mod);fresh('priv',priv);fresh('mail',mail)}
  finally{loading=null}})();
const keepLoading=()=>load().catch(e=>{console.warn('load',e.message);setTimeout(keepLoading,3000)});
function listen(){const ch=sb.channel('scoop-data');let up=0;
  const on=(table,filter)=>ch.on('postgres_changes',{event:'*',schema:'public',table,...(filter?{filter}:{})},async p=>{
    const r=p.eventType=='DELETE'?p.old:p.new,c=table=='docs'?r.col:cOf(table);if(!c)return;
    if(p.eventType=='DELETE'){touched.add(c+keyOf(c,r));if(!bin(c).delete(keyOf(c,r)))return}
    else if(r.data===undefined||p.errors?.length)return keepLoading();
    else place(c,r);fire(c)});
  on('docs');on('moderation');if(me){on('private_docs','uid=eq.'+me);on('mail')}
  ch.subscribe(s=>{if(s=='SUBSCRIBED'){if(up++||cache.feed)keepLoading()}else if(s=='CHANNEL_ERROR')console.warn('realtime',s)})}
let started;const start=()=>started??=setTimeout(()=>{listen();keepLoading()});

/* ---------- messages: one row each, readable only by the people in that chat ---------- */
const uniq=a=>[...new Set(a)];
async function saveMail(d){const old=new Map([...bin('mail')].filter(([,r])=>r.uid==me)),rows=[],keep=new Set,all=[...bin('mail').values()];
  const chat=id=>d.chats?.find(c=>c.id==id)?.m||all.find(r=>r.kind=='chats'&&r.id==id)?.members;
  const who=to=>to.startsWith('dm:')?to.split(':').slice(1):chat(to);
  const add=(kind,id,data,members)=>{const k=me+'|'+kind+'|'+id;keep.add(k);const o=old.get(k);if(o&&(kind=='msgs'||JSON.stringify(o.data)==JSON.stringify(data)))return;rows.push({uid:me,kind,id,data,members:uniq([me,...(members||[])])})};
  for(const c of d.chats||[])add('chats',c.id,c,c.m);for(const m of d.msgs||[])add('msgs',m.id,m,who(m.to));
  for(const id in d.react||{})add('react',id,{v:d.react[id]},all.find(r=>r.kind=='msgs'&&r.id==id)?.members);
  for(const id in d.left||{})add('left',id,{v:d.left[id]},who(id));
  if(rows.length)for(const r of ok(await sb.from('mail').upsert(rows).select()))place('mail',r);
  for(const[k,r]of old)if(!keep.has(k)){ok(await sb.from('mail').delete().match({uid:me,kind:r.kind,id:r.id}));bin('mail').delete(k)}}

function doc(p){const a=p.split('/'),id=a.pop(),c=a[0];const T=c=='data'?['private_docs',{uid:me,id},'priv']:c=='reports'?['reports',{uid:id}]:c=='moderation'?['moderation',{id},'moderation']:['docs',{col:c,id},c];
  return{async get(){const d=ok(await sb.from(T[0]).select('data').match(T[1]).maybeSingle());return{exists:!!d,data:()=>d?.data}},
    async set(data){if(c=='mail')return saveMail(data);const r=ok(await sb.from(T[0]).upsert({...T[1],data}).select().single());if(T[2])place(T[2],r)}}}
const db={doc,collection:p=>({onSnapshot(f,err){if(p=='reports'){sb.from('reports').select('*').then(r=>f({docs:asDocs(new Map((r.data||[]).map(x=>[x.uid,x.data]))),metadata:{fromCache:false}}));return()=>{}}
    subs[p.startsWith('data/')?'priv':p]=f;start();return()=>{}}}),
  claim:async h=>ok(await sb.rpc('claim_handle',{h})),badges};

/* ---------- files ---------- */
const EXT={'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
const box=sb.storage.from('media');
export const mediaUrl=id=>URL0+'/storage/v1/object/public/media/'+id;
const assets={async upload(b){const id=me+'/'+crypto.randomUUID()+'.'+(EXT[b.type]||'bin');const{error}=await box.upload(id,b,{contentType:b.type,cacheControl:'31536000'});
    if(error)throw Error(/mime/i.test(error.message)?'Scoop can’t use that kind of file.':/size|large/i.test(error.message)?'That file is too big.':'The upload failed. Check your connection and try again.');return{id}},
  async delete(id){if(id.startsWith(me+'/'))await box.remove([id])}};

/* ---------- live rooms: the database stamps who said what ---------- */
const room={async join(name){const key=crypto.randomUUID(),H={},ch=sb.channel(name,{config:{private:true,presence:{key}}});let pf;
  const peers=()=>pf?.({peers:Object.keys(ch.presenceState()).map(p=>({peer:p,isMe:p==key}))});
  for(const t of['chat','gift','ask'])ch.on('broadcast',{event:t},m=>H[t]?.({data:m.payload.d,by:m.payload.by}));
  ch.on('presence',{event:'sync'},peers);
  await new Promise((r,j)=>ch.subscribe((s,e)=>{if(s=='SUBSCRIBED'){ch.track({});r()}else if(s!='CLOSED')j(e||Error(s))}));
  return{on:(t,f)=>{H[t]=f},emit:async(event,payload)=>{const{error}=await sb.rpc('room_send',{room:name,event,payload:payload||{}});if(error)throw Error(/muted/.test(error.message)?'The host muted you.':/chat off/.test(error.message)?'Chat is off.':'That didn’t send. Try again.')},
    onPeers:f=>{pf=f;peers()},leave:async()=>{await sb.removeChannel(ch)}}}};

export async function use(n){return{db,assets:me?assets:null,room,user:{async id(){const{data:{session}}=await sb.auth.getSession();me=session?.user.id||null;
      if(me)sb.auth.getUser().then(({error})=>{if([401,403].includes(error?.status))sb.auth.signOut({scope:'local'}).then(()=>location.reload())});return me},
    can:async()=>!!me,canEdit:async()=>!!me&&!!(await sb.from('admins').select('uid').maybeSingle()).data}}[n]||null}

/* ---------- accounts ---------- */
const SAY={invalid_credentials:'That email and password don’t match.',user_already_exists:'That email already has an account. Sign in instead.',email_exists:'That email already has an account. Sign in instead.',weak_password:'Use a longer or less common password.',email_not_confirmed:'Open the link in the email we sent you first.',same_password:'That’s already your password.',email_address_invalid:'That email address doesn’t look right.',over_email_send_rate_limit:'Scoop has sent too many emails. Try again in an hour.',email_address_not_authorized:'Scoop can’t send emails to that address yet.',over_request_rate_limit:'Too many tries. Wait a few minutes.',slow_down:'Too many new accounts from here. Try again in an hour.',signup_disabled:'New accounts are closed right now.'};
const au=r=>{if(r.error)throw Error(SAY[r.error.code]||(r.error.status?'That didn’t work. Try again.':'Scoop can’t connect. Check your internet.'));return r.data};
const home=()=>self.Capacitor?.isNativePlatform?.()?'https://scoop-3pv.pages.dev/':location.origin+'/';
export const auth={
  // accounts work straight away: the signup function makes them already confirmed
  async up(email,password){let r;try{r=await fetch(URL0+'/functions/v1/signup',{method:'POST',headers:{'content-type':'application/json',apikey:KEY},body:JSON.stringify({email,password})})}catch{throw Error('Scoop can’t connect. Check your internet.')}
    const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(SAY[d.code]||'That didn’t work. Try again.');await auth.in(email,password)},
  in:async(email,password)=>{au(await sb.auth.signInWithPassword({email,password}))},
  forgot:async email=>{au(await sb.auth.resetPasswordForEmail(email,{redirectTo:home()}))},
  password:async password=>{au(await sb.auth.updateUser({password}))},
  email:async()=>(await sb.auth.getSession()).data.session?.user.email||'',
  out:async everywhere=>{await sb.auth.signOut({scope:everywhere?'global':'local'})},
  async erase(){for(;;){const{data}=await box.list(me,{limit:100});if(!data?.length)break;const r=await box.remove(data.map(f=>me+'/'+f.name));if(r.error||!r.data?.length)break}
    ok(await sb.rpc('delete_me'));await sb.auth.signOut({scope:'local'})}};
