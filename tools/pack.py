# Packs the site into one Cloudflare Pages worker: python3 tools/pack.py out.js
import base64,json,os,sys
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/web'
T={'html':'text/html; charset=utf-8','css':'text/css; charset=utf-8','js':'text/javascript; charset=utf-8','svg':'image/svg+xml','mp3':'audio/mpeg'}
fs=['index.html','app.css','core.js','ui.js','app.js','studio.js','live.js','gate.js','old.js','supa.js','vendor/supabase.js','logo.svg','icon.svg']+['sounds/'+f for f in sorted(os.listdir(R+'/sounds')) if f.endswith('.mp3')]
F={};import hashlib
for f in fs:
    b=open(R+'/'+f,'rb').read();e=f.rsplit('.',1)[1];F['/'+f]=[T[e],hashlib.sha256(b).hexdigest()[:16]]+([1,base64.b64encode(b).decode()] if e=='mp3' else [0,b.decode()])
H=dict(l.strip().split(': ',1) for l in open(R+'/_headers') if ': ' in l)
open(sys.argv[1],'w').write('const F='+json.dumps(F)+',H='+json.dumps(H)+''';
const C={};const body=p=>C[p]??=F[p][2]?Uint8Array.from(atob(F[p][3]),c=>c.charCodeAt(0)):new TextEncoder().encode(F[p][3]);
export default{async fetch(q){if(q.method!='GET'&&q.method!='HEAD')return new Response('Not allowed',{status:405});
let p=new URL(q.url).pathname;if(p=='/')p='/index.html';const f=Object.hasOwn(F,p)&&F[p];if(!f)return new Response('Not found',{status:404,headers:H});
const tag='"'+f[1]+'"',h={...H,'content-type':f[0],etag:tag,'accept-ranges':'bytes','cache-control':f[2]?'public, max-age=604800':'no-cache'};
if((q.headers.get('if-none-match')||'').includes(f[1]))return new Response(null,{status:304,headers:h});
const b=body(p),r=/^bytes=(\\d*)-(\\d*)$/.exec(q.headers.get('range')||'');let out=b,status=200;
if(r&&(r[1]||r[2])){let s=r[1]?+r[1]:Math.max(0,b.length-r[2]),e=r[1]&&r[2]?Math.min(+r[2],b.length-1):b.length-1;if(s>e)return new Response(null,{status:416,headers:{...h,'content-range':'bytes */'+b.length}});
out=b.subarray(s,e+1);status=206;h['content-range']=`bytes ${s}-${e}/${b.length}`}
return new Response(q.method=='HEAD'?null:out,{status,headers:h})}}
''')
