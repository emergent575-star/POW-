// Fills in browser features that iOS 15 doesn't have yet. Newer phones skip all of it.
(()=>{const add=(o,k,v)=>{if(o&&!(k in o))Object.defineProperty(o,k,{value:v,writable:true,configurable:true})};
const at=function(i){i=Math.trunc(i)||0;return this[i<0?this.length+i:i]};add(Array.prototype,'at',at);add(String.prototype,'at',at);
add(Object,'hasOwn',(o,k)=>Object.prototype.hasOwnProperty.call(o,k));
// files and other special objects are shared, not copied: they never change
const copy=v=>Array.isArray(v)?v.map(copy):v&&typeof v=='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copy(x)])):v;add(self,'structuredClone',copy);
add(self.crypto,'randomUUID',()=>'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16)));
add(self,'BroadcastChannel',class extends EventTarget{constructor(n){super();this.name=n;this.onmessage=null}postMessage(){}close(){}});
if(!('inert'in HTMLElement.prototype))Object.defineProperty(HTMLElement.prototype,'inert',{configurable:true,get(){return this.hasAttribute('inert')},set(v){this.toggleAttribute('inert',!!v)}});
add(self.CanvasRenderingContext2D?.prototype,'roundRect',function(x,y,w,h,r){r=Math.min(r,w/2,h/2);this.moveTo(x+r,y);this.arcTo(x+w,y,x+w,y+h,r);this.arcTo(x+w,y+h,x,y+h,r);this.arcTo(x,y+h,x,y,r);this.arcTo(x,y,x+w,y,r);this.closePath()});
})();
// If the page opens in the seconds while an update is being published, its files may not match. Try again instead of getting stuck.
addEventListener('error',e=>{if(self.scoopUp||!/SyntaxError|import|export/i.test(e.message||'')&&e.target?.tagName!='SCRIPT')return;let n=9;try{n=+sessionStorage.getItem('scoop-try')||0;sessionStorage.setItem('scoop-try',n+1)}catch{}if(n<4)setTimeout(()=>location.reload(),1500*(n+1))},true);
