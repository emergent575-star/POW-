// The first screen: sign in, create an account, or look around as a guest.
import {$,html,raw,put,S,auth,byHandle} from './core.js';
import {ic,A,toast,closeSheet} from './ui.js';
const G=$('#gate'),KEY='scoop-guest';let shut=null;
const guest=v=>{try{if(v===undefined)return!!localStorage.getItem(KEY);v?localStorage.setItem(KEY,1):localStorage.removeItem(KEY)}catch{return false}};
export const isGuest=()=>guest(),gateOpen=()=>!G.hidden;
// The name picked while signing up waits here until the new account has loaded.
export const pending=()=>{try{const h=sessionStorage.getItem('scoop-new');sessionStorage.removeItem('scoop-new');return h}catch{return null}};
export function gate(mode='in',why='',onclose){shut=onclose;closeSheet();G.hidden=false;$('#app').inert=true;
  put(G,html`<div class="g-art" aria-hidden="true"><i></i><i></i></div>${why?html`<button class="ib g-x" data-a="gX" aria-label="Keep watching">${ic('x')}</button>`:''}<div class="g-in">
  ${raw(`<svg class="logo" viewBox="50 25 660 187" role="img" aria-label="Scoop">${$('#logo').innerHTML}</svg>`)}
  <p class="g-tag">${why||'Watch, film and share short videos.'}</p>
  <form data-s="gGo"><div class="g-seg" role="tablist" aria-label="Sign in or create an account"><button type="button" role="tab" data-a="gM" data-x="in">Sign in</button><button type="button" role="tab" data-a="gM" data-x="up">Create account</button></div>
   <div class="g-user"><label class="f">Username<span class="g-at"><input id="gu" name="user" minlength="3" maxlength="20" pattern="[A-Za-z0-9_.]{3,20}" title="3 to 20 letters, numbers, dots or underscores" autocomplete="off" autocapitalize="none" spellcheck="false" required></span></label></div>
   <label class="f">Email<input id="ge" name="email" type="email" inputmode="email" required autocomplete="email" autocapitalize="none" spellcheck="false"></label>
   <label class="f">Password<span class="g-pw"><input id="gp" name="pw" type="password" required maxlength="72"><button type="button" data-a="gEye" aria-label="Show password">Show</button></span></label>
   <p class="g-err" id="gerr" role="alert"></p><button class="btn wide" id="gb"></button><button type="button" class="g-fg" data-a="gForgot">Forgot your password?</button></form>
  <div class="g-or">or</div><div class="g-guest"><button class="btn wide" data-a="gGuest" style="color:var(--ink)">${why?'Keep watching as a guest':'Continue as a guest'}</button><span>Guests can watch everything. You need an account to post, like, comment or save.</span></div></div>`);setMode(mode)}
function setMode(m){const up=m=='up';G.classList.toggle('up',up);for(const b of G.querySelectorAll('[data-a=gM]'))b.ariaSelected=''+(b.dataset.x==m);$('#gu').disabled=!up;$('#gp').minLength=up?8:0;$('#gp').autocomplete=up?'new-password':'current-password';$('#gp').placeholder=up?'At least 8 characters':'';$('#gb').textContent=up?'Create account':'Sign in';say('')}
const say=t=>{const e=$('#gerr');e.textContent=t;e.classList.remove('no');if(t){void e.offsetWidth;e.classList.add('no')}};
function leave(){const f=shut;shut=null;$('#app').inert=false;const end=()=>{G.hidden=true;G.innerHTML=''};if(matchMedia('(prefers-reduced-motion:reduce)').matches)end();else{G.inert=true;G.animate([{transform:'none',opacity:1},{transform:'translateY(-12%)',opacity:0}],{duration:280,easing:'cubic-bezier(.4,0,.8,.4)'}).finished.finally(()=>{G.inert=false;end()})}f?.()}
A.gM=el=>setMode(el.dataset.x);A.gEye=el=>{const p=$('#gp'),s=p.type=='password';p.type=s?'text':'password';el.textContent=s?'Hide':'Show';el.ariaLabel=s?'Hide password':'Show password'};
A.gGuest=()=>{guest(true);leave()};A.gX=leave;
A.gGo=async f=>{const up=G.classList.contains('up'),b=$('#gb'),h=f.user.value.trim().toLowerCase();say('');
  if(up&&(['scoop','pow','admin','support','official','unknown'].includes(h)||byHandle(h)))return say('@'+h+' is taken. Try another.');
  b.disabled=true;b.classList.add('busy');try{const e=f.email.value.trim();if(up){await auth.up(e,f.pw.value);try{sessionStorage.setItem('scoop-new',h)}catch{}}else await auth.in(e,f.pw.value);guest(false);location.reload()}
  catch(x){say(x.message);b.disabled=false;b.classList.remove('busy')}};
A.gForgot=async()=>{const e=$('#ge').value.trim();if(!e){$('#ge').focus();return say('Type your email first.')}try{await auth.forgot(e);say('');toast('If that email has an account, a reset link is on its way.')}catch(x){say(x.message)}};
