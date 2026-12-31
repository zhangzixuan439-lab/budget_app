// 每个用户使用独立缓存。账号标记只用于选择缓存，云端授权由 JWT 和 RLS 决定。
const ForestCloud=(()=>{
 const $=id=>document.getElementById(id), ls=localStorage;
 const local='forest_money_book_v1',active='forest.active',owner='forest.original.owner',authKey='forest.auth';
 const id=ls.getItem(active)||'', cloud=!!id&&id!=='locked';
 const key=cloud?'forest.book.'+id:local, box=$('cloudBox'), status=$('cloudStatus');
 const auth=window.supabase?.createClient('https://sruzzixwlowcuxkieron.supabase.co','sb_publishable_iCwdFgV3B7B1rc3_2Tovag_x07uEnRV',{auth:{storageKey:authKey,detectSessionInUrl:false}});
 const controls=$('cloudChoices'), note=$('cloudMsg'), form=$('cloudForm');
 const parsed=k=>JSON.parse(ls.getItem(k)||'null');
 const valid=cloud&&parsed(authKey)?.user?.id===id&&!!ls.getItem(key);
 const locked=!!id&&!valid;
 let busy=false,timer,paused=false,writing=false,remote=null;
 const fields=['home_active_month','bk_active_month','current_tab','quick_on_return','upgradeNotice'];
 const canonical=o=>JSON.stringify(o,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 function payload(book){
   const x={...book};
   for(const f of fields)delete x[f];
   if(x.annual_plan){x.annual_plan={...x.annual_plan};delete x.annual_plan.m;delete x.annual_plan.y}
   return x
 }
 function localize(input,prior={}){
   const b=JSON.parse(JSON.stringify(input));
   if(!Array.isArray(b.transactions))throw Error('format');
   for(const f of fields){delete b[f];if(Object.hasOwn(prior,f))b[f]=prior[f]}
   if(b.annual_plan){
     const a=b.annual_plan,now=new Date();
     a.y=Number([prior.annual_plan?.y,now.getFullYear(),Object.keys(a.years).sort().at(-1)].find(y=>a.years[y]));
     a.m=prior.annual_plan?.m??now.getMonth()
   }
   return b
 }
 function decode(raw){return valid?JSON.parse(raw).book:JSON.parse(raw)}
 function encode(book,raw){
   if((ls.getItem(active)||'')!==id)throw Error('account changed');
   if(!valid)return JSON.stringify(book);
   const c=JSON.parse(raw);
   if(canonical(payload(c.book))!==canonical(payload(book))){
     c.dirty=true;
     report('本机已保存 · 等待同步');
     schedule()
   }
   c.book=book;
   return JSON.stringify(c)
 }
 function report(msg){status.textContent=msg;if(box.open)note.textContent=msg}
 function schedule(){clearTimeout(timer);timer=setTimeout(sync,1200)}
 function show(title,msg){
   $('cloudTitle').textContent=title;note.textContent=msg;
   controls.replaceChildren();form.hidden=true;
   if(!box.open)box.showModal()
 }
 function button(text,fn,light=false){
   const b=document.createElement('button');b.type='button';b.textContent=text;b.className=light?'quiet':'';
   b.onclick=()=>run(fn);controls.append(b)
 }
 function reason(e){
   if(['PGRST205','42P01','42501'].includes(e?.code))return '账本表或权限尚未就绪，请管理员执行 setup.sql。';
   if(e?.code==='invalid_credentials')return '邮箱或密码有误，请重试。';
   if(e?.code==='email_not_confirmed')return '请先到邮箱确认注册，再回来登录。';
   if(e?.status===429)return '操作太频繁，请稍后再试。';
   if(e?.code==='signup_disabled')return '注册已关闭，请联系账本管理员。';
   if(e?.name==='QuotaExceededError')return '设备空间不足，请先导出备份。';
   if(e?.message==='changed')return '另一窗口已更新，请重新打开后重试。';
   if(e?.message==='session')return '登录已过期，请重新登录同一账号。本机改动已保留。';
   return '连接或操作未完成，请检查网络及登录状态后重试。本机账本已保留。'
 }
 async function run(fn){
   if(busy||writing)return;
   busy=true;box.setAttribute('aria-busy','true');
   try{await fn()}catch(e){note.textContent=reason(e)}
   finally{busy=false;box.removeAttribute('aria-busy')}
 }
 function select(uid){
   ls.setItem(active,uid);document.body.style.visibility='hidden';location.reload()
 }
 function login(){
   show('登录森林账本','主屏幕和 Safari 请用同一个账号。首次登录请从有数据的原图标进入。');
   form.hidden=false;
   if(!locked&&!id)button('继续使用本机账本',()=>box.close(),true);
   if(locked&&!ls.getItem(owner))button('返回原本机账本',async()=>{await leave('')},true)
 }
 async function leave(to='locked'){
   ls.setItem(active,'locked');
   try{await auth.auth.signOut({scope:'local'})}catch{}
   ls.removeItem(authKey);select(to)
 }
 function query(uid){return auth.from('forest_books').select('revision,payload,updated_at').eq('owner',uid).maybeSingle().throwOnError()}
 function stamp(row){return new Date(row.updated_at).toLocaleString('zh-CN',{hour12:false})}
 function assertUser(uid){
   if(parsed(authKey)?.user?.id!==uid||(ls.getItem(active)||'')!==id)throw Error('changed')
 }
 function install(uid,book,row){
   assertUser(uid);
   ls.setItem('forest.book.'+uid,JSON.stringify({book,rev:row?.revision||null,dirty:!row,last:row?stamp(row):''}));
   select(uid)
 }
 async function enter(user){
   const uid=user.id,k='forest.book.'+uid;
   assertUser(uid);
   if(ls.getItem(k)){select(uid);return}
   const {data:row}=await query(uid);
   assertUser(uid);
   if(row){
     const b=localize(row.payload);
     show('打开云端账本',user.email+' · 云端已有 '+b.transactions.length+' 条流水。将打开这份账本，不会合并或覆盖原本机账本。');
     button('打开云端账本',()=>{if(ls.getItem(k))throw Error('changed');install(uid,b,row)})
   }else{
     const raw=ls.getItem(local),old=JSON.parse(raw||'null'),can=old&&(!ls.getItem(owner)||ls.getItem(owner)===uid);
     show('首次使用 · 确认账本',user.email+' 的云端为空。'+(can?'当前入口的本机账本有 '+old.transactions.length+' 条流水。请核对账号、流水和备份。复制后保留本机原件。':'可以创建新账本。')+' 若原数据在另一个入口，请先从那里登录。');
     function create(copy){
       assertUser(uid);
       if(ls.getItem(k)||ls.getItem(local)!==raw)throw Error('changed');
       if(copy){
         if(!confirm('确认把当前本机账本的全部数据同步到 '+user.email+'？'))return;
         ls.setItem(owner,uid)
       }else if(!confirm('确认创建空账本？若要迁移原数据，请取消并先从原图标登录。'))return;
       install(uid,copy?old:{transactions:[],next_id:1},null)
     }
     if(can)button('复制本机账本并开启同步',()=>create(true));
     button('建立独立空账本',()=>create(false),true)
   }
   button('取消，换个账号',async()=>{await auth.auth.signOut({scope:'local'});login()},true)
 }
 form.onsubmit=e=>{
   e.preventDefault();
   run(async()=>{
     const credentials={email:$('cloudEmail').value.trim(),password:$('cloudPass').value};
     note.textContent='正在连接…';
     const signup=e.submitter?.id==='cloudRegister';
     const {data,error}=await (signup?auth.auth.signUp(credentials):auth.auth.signInWithPassword(credentials));
     $('cloudPass').value='';
     if(error)throw error;
     if(!data.session){note.textContent='请查收确认邮件，确认后回到这里登录。已有账号请直接登录。';return}
     await enter(data.user)
   })
 };
 function editing(){
   return document.querySelector('dialog[open]:not(#cloudBox),.modal-overlay.show')||
     document.activeElement?.matches('input,textarea,select,[contenteditable=true]')||
     $('annualFrame')?.contentDocument?.querySelector('dialog[open]')
 }
 function archive(book,tag){
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'有效花钱',schema:1,exportedAt:new Date().toISOString(),data:book})],{type:'application/json'}));
   a.download='森林账本-'+tag+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 function menu(){
   if(!valid){login();return}
   const c=parsed(key);
   show('我的云端账本',status.textContent);
   $('cloudWho').textContent=parsed(authKey)?.user?.email||'';
   if(remote){
     const b=localize(remote.payload,c.book);
     note.textContent=(c.dirty?'两边都有修改，已暂停上传。请先分别导出备份，再选一份保留。不会自动合并。':'云端有更新。')+' 本机 '+c.book.transactions.length+' 条，云端 '+b.transactions.length+' 条，更新于 '+stamp(remote)+'。';
     button('导出本机备份',()=>archive(c.book,'本机'),true);
     button('导出云端备份',()=>archive(b,'云端'),true);
     const rev=remote.revision;
     const check=()=>{
       assertUser(id);
       if(remote?.revision!==rev||canonical(parsed(key))!==canonical(c))throw Error('changed')
     };
     button('使用云端版本',()=>{
       if(editing()){note.textContent='请先完成正在编辑的内容。';return}
       if(c.dirty&&!confirm('确认已备份？本机未同步的修改将被云端版本替换。'))return;
       check();install(id,b,remote)
     });
     if(c.dirty)button('保留本机版本',()=>{
       if(!confirm('确认已备份？将用本机整本替换上面显示的云端版本。'))return;
       check();Storage.meta({rev,attempt:null});remote=null;$('cloudAlert').hidden=true;box.close();schedule()
     },true)
   }else button('立即同步',()=>{box.close();setTimeout(sync,50)});
   if(c.dirty&&!remote)button('导出未同步备份',()=>archive(c.book,'待同步'),true);
   button('退出并切换账号',async()=>{
     if(!confirm((parsed(key).dirty?'仍有未同步改动，下次登录原账号后可继续同步。':'')+'退出后仍保留本机缓存，请仅在私人设备使用。'))return;
     paused=true;await leave()
   },true);
   button('返回账本',()=>box.close(),true)
 }
 async function sync(){
   if(!valid||busy||writing||paused||remote||document.hidden)return;
   writing=true;
   try{
     if(!navigator.onLine){report('离线 · 本机保存，联网后同步');return}
     const {data,error}=await auth.auth.getSession();
     if(error||data.session?.user.id!==id)throw Error('session');
     assertUser(id);
     const before=parsed(key);
     let row;
     if(!before.dirty||before.attempt){
       ({data:row}=await query(id));assertUser(id);
       const c=parsed(key);
       if(row&&row.revision!==c.rev){
         if(row.revision===c.attempt||canonical(row.payload)===canonical(payload(c.book))){
           Storage.meta({rev:row.revision,last:stamp(row),attempt:null,dirty:canonical(row.payload)!==canonical(payload(c.book))})
         }else if(!c.dirty&&!editing()&&!box.open&&!document.hidden){
           install(id,localize(row.payload,c.book),row);return
         }else{
           remote=row;report(c.dirty?'两端修改冲突 · 点此处理':'云端已更新 · 点此查看');
           $('cloudAlert').hidden=false;return
         }
       }else if(!row&&c.rev){report('找不到云端账本，已暂停上传');return}
       else if(c.attempt)Storage.meta({attempt:null})
     }
     const c=parsed(key);
     if(c.dirty){
       const revision=crypto.randomUUID(),body={revision,payload:payload(c.book)};
       Storage.meta({attempt:revision});
       const table=auth.from('forest_books');
       const q=c.rev?table.update(body).eq('owner',id).eq('revision',c.rev):table.insert({...body,owner:id});
       const res=await q.select('revision,updated_at').maybeSingle();
       assertUser(id);
       if(res.error&&res.error.code!=='23505')throw res.error;
       if(!res.data){report('云端有变动，正在核对');schedule();return}
       Storage.meta({rev:revision,last:stamp(res.data),attempt:null,dirty:canonical(payload(parsed(key).book))!==canonical(body.payload)})
     }
     const after=parsed(key);
     if(after.dirty){report('本机已保存 · 等待同步');schedule()}
     else report('已同步 · '+after.last)
   }catch(e){report(reason(e))}
   finally{writing=false}
 }
 function start(){
   $('cloudManage').onclick=menu;$('cloudAlert').onclick=menu;
   box.oncancel=e=>{if(locked||busy)e.preventDefault()};
   if(locked){
     document.body.classList.add('accountLocked');login();return
   }
   if(valid){
     $('cloudName').textContent=parsed(authKey).user.email;
     report(parsed(key).dirty?'本机有待同步记录':'正在核对云端账本…');
     setTimeout(sync,450);setInterval(sync,45000);
     window.addEventListener('online',sync);document.addEventListener('visibilitychange',sync)
   }
   window.addEventListener('storage',e=>{
     if(e.key===active||e.key===key||e.key===null||valid&&e.key===authKey&&parsed(authKey)?.user?.id!==id){
       paused=true;document.body.style.visibility='hidden';location.reload()
     }
   });
   window.addEventListener('pageshow',e=>{if(e.persisted&&((ls.getItem(active)||'')!==id||valid&&parsed(authKey)?.user?.id!==id))location.reload()})
 }
 window.addEventListener('DOMContentLoaded',start);
 return {key,locked,decode,encode,menu}
})();
