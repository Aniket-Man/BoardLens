export const names={who:'Turn',ask:'Hint',mp:'Pause',open:'Controls',fold:'Minimize',engine:'Engine',visibility:'Arrows',locate:'Find board',quit:'Close'};
export const defaults={items:['who','ask','mp','open','fold'],axis:'Auto',hand:'Right',touch:44,idle:0,haptic:true,eco:false,captions:false};
const key='boardlens.layout';
export function settings(){
 let v={...defaults,...JSON.parse(localStorage.getItem(key)||'{}')};
 return {...v,items:[...v.items]};
}
export function editLayout(root,refresh=()=>{}){
 const row=(title)=>{const r=document.createElement('div');r.className='option';const b=document.createElement('span');b.textContent=title;r.append(b);root.append(r);return r};
 function render(){
  const v=settings();root.replaceChildren();
  function save(p,undo=false){
   if(!undo)localStorage.setItem(key+'.undo',JSON.stringify(v));
   localStorage.setItem(key,JSON.stringify({...v,...p}));render();refresh()
  }
  function action(r,text,fn,disabled=false,aria=text){
   const b=document.createElement('button');b.type='button';b.textContent=text;b.disabled=disabled;b.setAttribute('aria-label',aria);b.onclick=fn;r.append(b);return b;
  }
  const actions=row('');
  action(actions,'Undo',()=>{const prev=JSON.parse(localStorage.getItem(key+'.undo'));localStorage.removeItem(key+'.undo');save(prev,true)},!localStorage.getItem(key+'.undo'));
  action(actions,'Reset',()=>save(defaults));
  for(const [k,label,opts] of [['axis','Direction',['Auto','Vertical','Horizontal']],['hand','Dock side',['Left','Right']],['touch','Touch size',[44,48,54]],['idle','Collapse',[0,10,20,45]]]){
   const r=row(label);const s=document.createElement('select');s.setAttribute('aria-label',label);
   for(const o of opts)s.add(new Option(k==='idle'?(o?o+' sec':'Never'):k==='touch'?({44:'Small',48:'Medium',54:'Large'})[o]:o,o,false,v[k]===o));
   s.onchange=()=>save({[k]:typeof opts[0]==='number'?+s.value:s.value});r.append(s);
  }
  for(const [k,label] of [['captions','Icon labels'],['haptic','Haptics'],['eco','Battery saver']]){
   const b=action(row(label),v[k]?'On':'Off',()=>save({[k]:!v[k]}),false,label);b.setAttribute('aria-pressed',v[k]);
  }
  const p=document.createElement('p');p.textContent='Choose 3–7 shortcuts. Controls stays available. Use ↑ and ↓ to reorder.';root.append(p);
  for(const [i,id] of v.items.entries()){
   const r=row(names[id]);
   for(const delta of [-1,1]){
    const j=i+delta;action(r,delta<0?'↑':'↓',()=>{const a=[...v.items];[a[i],a[j]]=[a[j],a[i]];save({items:a})},j<0||j>=v.items.length,'Move '+names[id]+(delta<0?' up':' down'))
   }
   action(r,'−',()=>save({items:v.items.filter(x=>x!==id)}),id==='open'||v.items.length<=3,'Remove '+names[id]);
  }
  for(const id of Object.keys(names).filter(x=>!v.items.includes(x)))action(row(names[id]),'+',()=>save({items:[...v.items,id]}),v.items.length>=7,'Add '+names[id]);
 }
 render();
}
