// Synthesises POW's original starter sounds. Usage: node sounds.js outDir
const fs=require('fs'),{execFileSync}=require('child_process'),out=process.argv[2],R=44100;
const hz=n=>440*2**((n-69)/12);let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647*2-1;
function track(name,bpm,bars,o){
  const beat=60/bpm,N=Math.round(bars*4*beat*R),b=new Float32Array(N);
  const add=(t,len,f)=>{const s=Math.round(t*R);for(let i=0;i<len*R;i++)b[(s+i)%N]+=f(i/R,len)};
  const kick=t=>add(t,.3,x=>Math.sin(2*Math.PI*(48*x+9*(1-Math.exp(-x*28))))*Math.exp(-x*11)*.8);
  const snare=t=>add(t,.2,x=>(rnd()*.5+Math.sin(x*1150)*.3)*Math.exp(-x*22)*.6);
  const hat=(t,v=.16)=>add(t,.05,x=>rnd()*Math.exp(-x*85)*v);
  const saw=(f,x)=>{let s=0;for(let k=1;k<6;k++)s+=Math.sin(2*Math.PI*f*k*x)/k/k;return s};
  const note=(t,n,l,v,kind)=>{const f=hz(n);add(t,l,(x,L)=>{const e=Math.min(1,x*90)*Math.min(1,(L-x)*24);
    if(kind=='pluck')return saw(f,x)*Math.exp(-x*6)*v*e;if(kind=='bell')return (Math.sin(2*Math.PI*f*x)+.4*Math.sin(2*Math.PI*f*3.01*x)*Math.exp(-x*7))*Math.exp(-x*3)*v*e;
    if(kind=='pad')return (Math.sin(2*Math.PI*f*x)+Math.sin(2*Math.PI*f*1.004*x)+.3*Math.sin(4*Math.PI*f*x))*.4*v*Math.min(1,x*3)*Math.min(1,(L-x)*3);
    return Math.tanh(saw(f,x)*1.6)*v*e})};
  const st=beat/4;
  for(let bar=0;bar<bars;bar++)for(let i=0;i<16;i++){const t=(bar*16+i)*st+(i%2?st*(o.swing||0):0);
    if(o.k?.[i]=='x')kick(t);if(o.s?.[i]=='x')snare(t);if(o.h?.[i]=='x')hat(t);
    const c=o.ch[bar%o.ch.length];if(o.b?.[i]=='x')note(t,c[0]-24,st*1.8,.3,'bass');
    if(i==0)c.forEach(n=>note(t,n,beat*3.9,o.pad??.1,'pad'));
    const m=o.m[bar%o.m.length][i];if(m&&m!='.')note(t,o.root+[0,2,4,7,9,12,14,16,19][+m],o.kind=='bell'?.9:.4,.24,o.kind)}
  let pk=0;for(const x of b)pk=Math.max(pk,Math.abs(x));const w=Buffer.alloc(44+N*2);
  w.write('RIFF',0);w.writeUInt32LE(36+N*2,4);w.write('WAVEfmt ',8);w.writeUInt32LE(16,16);w.writeUInt16LE(1,20);w.writeUInt16LE(1,22);w.writeUInt32LE(R,24);w.writeUInt32LE(R*2,28);w.writeUInt16LE(2,32);w.writeUInt16LE(16,34);w.write('data',36);w.writeUInt32LE(N*2,40);
  for(let i=0;i<N;i++)w.writeInt16LE(Math.round(Math.tanh(b[i]/pk*1.25)*27000),44+i*2);
  fs.writeFileSync(`${out}/${name}.wav`,w);execFileSync('ffmpeg',['-y','-loglevel','error','-i',`${out}/${name}.wav`,'-b:a','96k',`${out}/${name}.mp3`]);fs.unlinkSync(`${out}/${name}.wav`)}
const C=[60,64,67],G=[55,59,62],A=[57,60,64],F=[53,57,60],E=[52,55,59],D=[50,53,57];
const four='x...x...x...x...',back='....x.......x...',e8='x.x.x.x.x.x.x.x.',off='..x...x...x...x.';
track('bounce',120,8,{k:four,s:back,h:off,b:'x..x..x.x..x..x.',ch:[C,A,F,G],root:72,kind:'pluck',m:['0.2.4.2.5...4.2.','4.4.2...0.2.4...','3.3.4.5.4...2...','2.1.2.4.7...5...']});
track('golden-hour',92,8,{k:'x.......x.x.....',s:back,h:e8,b:'x.....x...x.....',swing:.3,ch:[F,G,E,A],root:72,kind:'bell',m:['5...4...2.......','3...2...4.......','2..4..5...7.....','5...4...2...0...'],pad:.16});
track('pan-flip',128,8,{k:four,s:back,h:'x.xxx.xxx.xxx.xx',b:'x.x...x.x.x...x.',ch:[G,C,G,D],root:67,kind:'pluck',m:['0.0.2.0.4.2.0...','5.5.4.2.4...2...','0.0.2.0.4.5.7...','6.5.4.2.0.......']});
track('night-cat',104,8,{k:'x..x..x...x.....',s:back,h:e8,b:'x..x....x.x...x.',swing:.25,ch:[A,F,D,E],root:69,kind:'pluck',m:['0..2..3.....2...','4..3..2.....0...','0..2..3...5...4.','2...1...0.......'],pad:.08});
track('deep-blue',76,6,{k:'x...............',h:'....x.......x...',ch:[D,F,A],root:74,kind:'bell',m:['0.....3.....4...','5.......4.......','2.....1.....0...'],pad:.24});
track('arcade-run',140,8,{k:four,s:back,h:e8,b:'xxx.xxx.xxx.xxx.',ch:[A,A,F,G],root:69,kind:'lead',m:['0.3.4.3.5.4.3.0.','0.3.4.5.7.5.4...','5.5.4.3.4.3.2.0.','2.3.4.5.4.....2.'],pad:.05});
