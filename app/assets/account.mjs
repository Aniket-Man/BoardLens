import {owner} from './archive.mjs';
import {replicate} from './replicate.mjs';
const host='https://qxbjysrfwcaecltmycxc.supabase.co';
const apikey='sb_publishable_veKtwUD50wQDyKAsvbMEng_Y0HyslKx';
const native=globalThis.ChessVisionNative;
const saveLogin=value=>native?.saveLogin?native.saveLogin(value):(sessionStorage.login=value,true);
const readLogin=()=>native?.readLogin?.()??sessionStorage.login??'';
async function request(path,body,bearer,method=body?'POST':'GET',extra={}){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
 try{
  const res=await fetch(host+path,{method,credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal,
   headers:{apikey,'Content-Type':'application/json',...(bearer?{Authorization:'Bearer '+bearer}:{}),...extra},body:body?JSON.stringify(body):undefined});
  const data=await res.json().catch(()=>null);
  if(!res.ok){
   const msg=res.status===429?'Too many requests. Wait before trying again.':
    data?.code==='email_address_not_authorized'?'Email delivery is limited to project members until a sender is configured.':
    path.includes('/verify')?'That code is invalid or expired. Request a new code.':
    data?.code==='email_not_confirmed'?'Verify your email first. Check your inbox.':
    path.includes('grant_type=password')?'Check your email and password.':
    path.includes('refresh_token')?'Session expired. Sign out and sign in again.':
    data?.code==='same_password'?'Choose a different password.':
    path.includes('/rest/')?'Sync interrupted. Your local data is safe.':
    'Could not complete this request. Check your details and email delivery settings.';
   throw Error(msg)
  }
  return data
 }catch(e){if(e instanceof TypeError||e.name==='AbortError')throw Error('Connection failed. Try again when online.');throw e}
 finally{clearTimeout(timeout)}
}
const auth=(path,...args)=>request('/auth/v1/'+path,...args);
const localKey=k=>/^(track7.*|record|previous|chessvision\.practice|resume9|level9|goal9|visual1)$/.test(k);
function change(id,token){
 if(native?.isSharing?.())throw Error('Stop recording before switching accounts.');
 const local=Object.fromEntries(Object.keys(localStorage).filter(localKey).map(k=>[k,localStorage[k]]));
 localStorage['profile:'+owner]=JSON.stringify(local);
 const next=JSON.parse(localStorage['profile:'+id]||'{}');
 if(!saveLogin(token))throw Error('Could not save the session securely.');
 for(const k of Object.keys(local))localStorage.removeItem(k);
 for(const [k,v] of Object.entries(next))if(localKey(k))localStorage[k]=v;
 localStorage.owner9=id;
 location.reload()
}
export function account(root,refresh){
 let email='',busy=false,session=null,task=null;
 const element=(name,text,cls='')=>{const e=document.createElement(name);e.className=cls;e.textContent=text;return e};
 async function sync(){
  if(!owner||localStorage.owner9!==owner)return;
  if(task)return task;
  task=(async()=>{
   if(!session||session.expires_at*1000<Date.now()+60000){
    const token=readLogin();if(!token)throw Error('Sign out and sign in again to resume sync.');
    const s=await auth('token?grant_type=refresh_token',{refresh_token:token});
    if(s.user.id!==owner||!saveLogin(s.refresh_token))throw Error('Sign in again to resume sync.');
    session=s
   }
   await replicate((suffix,...args)=>request('/rest/v1/player_records'+suffix,args[0],session.access_token,...args.slice(1)));
   await refresh();localStorage['synced:'+owner]=Date.now()
  })().finally(()=>task=null);
  return task
 }
 function render(mode='login',message=''){
  const form=element('form',''),status=element('p',message,'sub');status.setAttribute('role','status');
  const title={login:'Sign in',signup:'Create account',recover:'Forgot password',reset:'Reset password',confirm:'Confirm email',profile:'My account'}[mode];
  form.append(element('h2',title));
  const button=(text,run,cls='link')=>{const b=element('button',text,cls);b.type='button';b.onclick=()=>act(run);form.append(b);return b};
  async function act(fn){
   if(busy)return;busy=true;status.textContent='Please wait…';
   const controls=[...form.elements];controls.forEach(c=>c.disabled=true);
   try{await fn()}catch(e){status.textContent=e.message}
   finally{busy=false;controls.forEach(c=>c.disabled=false)}
  }
  const input=(label,type,autocomplete)=>{
   const wrap=element('label',label),i=element('input','');i.type=type;i.required=true;i.autocomplete=autocomplete;wrap.append(i);form.append(wrap);return i
  };
  if(mode==='profile'){
   form.append(element('p',localStorage['mail:'+owner]||'Signed in'));
   const last=localStorage['synced:'+owner];
   form.append(element('p',last?'Last sync · '+new Date(+last).toLocaleString():'Your account has its own library. Guest games stay on this phone.','sub'));
   button('Sync now',async()=>{await sync();render('profile','Games and training synced.')},'primary');
   button('Sign out',async()=>{
    if(native?.isSharing?.())throw Error('Stop recording first.');
    if(task)await task.catch(()=>{});
    if(session)await auth('logout?scope=local',{},session.access_token).catch(()=>{});
    change('','')
   });
  }else{
   const recovery=mode==='reset',verify=recovery||mode==='confirm';
   if(verify)form.append(element('p','Enter the code sent to '+email+'. Check spam too.','sub'));
   if(mode==='recover')form.append(element('p','Enter your account email to request a one-time code.','sub'));
   const mail=verify?null:input('Email','email','email');
   if(mail){mail.value=email;mail.oninput=()=>email=mail.value.trim()}
   const otp=verify?input('Email code','text','one-time-code'):null;
   if(otp){otp.inputMode='numeric';otp.pattern='[0-9]{6,10}';otp.maxLength=10}
   const pass=['login','signup','reset'].includes(mode)?input(recovery?'New password':'Password','password',mode==='login'?'current-password':'new-password'):null;
   const repeat=recovery||mode==='signup'?input('Confirm password','password','new-password'):null;
   if(repeat){pass.minLength=8;pass.placeholder='At least 8 characters'}
   const submit=element('button',({recover:'Email me a code',reset:'Save new password',confirm:'Verify email'})[mode]||title,'primary');
   submit.type='submit';form.append(submit);
   form.onsubmit=e=>{e.preventDefault();act(async()=>{
    if(mail)email=mail.value.trim();
    if(repeat&&pass.value!==repeat.value)throw Error('Passwords do not match.');
    if(native?.isSharing?.())throw Error('Stop recording before signing in.');
    if(mode==='recover'){await auth('recover',{email});return render('reset')}
    if(recovery){
     const grant=await auth('verify',{email,token:otp.value.trim(),type:'recovery'});
     if(!grant?.access_token)throw Error('Request another code.');
     try{await auth('user',{password:pass.value},grant.access_token,'PUT')}
     finally{await auth('logout?scope=global',{},grant.access_token).catch(()=>{})}
     return render('login','Password updated. Sign in again.')
    }
    const s=mode==='confirm'?await auth('verify',{email,token:otp.value.trim(),type:'signup'}):
      await auth(mode==='signup'?'signup':'token?grant_type=password',{email,password:pass.value});
    if(mode==='signup'&&!s?.access_token)return render('confirm');
    if(!s?.user?.id||!s.refresh_token)throw Error('Sign in again.');
    localStorage['mail:'+s.user.id]=s.user.email;change(s.user.id,s.refresh_token)
   })};
   if(mode==='login'){
    button('Forgot password?',()=>render('recover'));
    button('Create account',()=>render('signup'));
    form.append(element('p','You can keep using BoardLens as a guest. Your guest games stay separate.','sub'))
   }else{
    if(mode==='confirm')button('Already confirmed? Sign in',()=>render('login','If you opened the email link, try signing in with your password.'));
    if(verify)button('Resend code',async()=>{
     await auth(recovery?'recover':'resend',recovery?{email}:{type:'signup',email});
     render(mode,'Check your inbox for the latest code.')
    });
    button('Back to sign in',()=>render('login'))
   }
  }
  form.append(status);root.replaceChildren(form)
 }
 if(!owner){render();return}
 render('profile');
 const auto=()=>{if(!document.hidden&&!busy&&!task&&!native?.isSharing?.())sync().then(()=>render('profile')).catch(e=>render('profile',e.message))};
 auto();window.addEventListener('online',auto);document.addEventListener('visibilitychange',auto);setInterval(auto,120000)
}
