const inboxUI=(()=>{
  const categories={Notifications:'Church messages',News:'News and announcements',Activities:'New events',Sermons:'Sermons',Devotions:'Daily devotions'};
  const defaults={News:true,Activities:true,Devotions:true,Sermons:true,Notifications:true,hours:24};
  const bell=$('#bell'),badge=$('#unread'),panel=$('#alertSettings'),list=$('#alertRows');
  const checks={};
  let owner=null,posts=[],prefs={...defaults},seen=new Set(),generation=0,pending=false,mode='',warning='';
  for(const [kind,label] of Object.entries(categories)){
    const row=ChurchConnect.node('label',label),input=ChurchConnect.node('input');
    input.type='checkbox';checks[kind]=input;row.append(input);$('#categories').append(row);
  }
  const storageKey=id=>'church-connect.alerts.v1.'+id;
  function readLocal(id){
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey(id)));
      if(Array.isArray(saved?.read))return saved;
    }catch{}
    return null;
  }
  function clear(){
    generation++;owner=null;posts=[];prefs={...defaults};seen.clear();pending=false;mode=warning='';
    panel.close();list.replaceChildren();bell.hidden=true;badge.textContent='';
    $('#onlyUnread').setAttribute('aria-pressed','false');
    $('#inboxNote').textContent=$('#preferenceNote').textContent='';
  }
  function paint(){
    if(!owner||!memberAccess){bell.hidden=true;return}
    if(!mode&&!warning){
      bell.hidden=true;
      $('#preferences').disabled=$('#markEverything').disabled=true;
      $('#inboxNote').textContent='Loading notifications…';
      return;
    }
    const rows=ChurchConnect.notifications(posts,prefs);
    const count=rows.filter(r=>!seen.has(r.key)).length;
    bell.hidden=false;badge.hidden=!count;badge.textContent=count>99?'99+':String(count);
    bell.setAttribute('aria-label','Notifications, '+count+' unread');
    if(tab!=='Notifications')return;
    const unreadOnly=$('#onlyUnread').getAttribute('aria-pressed')==='true';
    $('#markEverything').disabled=pending||!count;
    $('#preferences').disabled=pending;
    $('#inboxNote').textContent=warning||count+' unread · Last 30 days and upcoming reminders'+(mode==='local'?' · Saved in this browser only':'');
    list.replaceChildren();
    for(const row of rows){
      const {item,key,reminder,time}=row, fresh=!seen.has(key);
      if(unreadOnly&&!fresh)continue;
      const box=ChurchConnect.node('div',null,'alertItem'+(fresh?' fresh':''));
      const open=button('',()=>{
        openReading(item);
        if(fresh)save([key]);
      });
      open.className='alertOpen';open.disabled=pending;
      const date=new Date(time).toLocaleString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
      const label=reminder?'Event reminder':categories[item.kind];
      open.append(ChurchConnect.node('small',(fresh?'Unread · ':'')+label+' · '+date+' London'),
        ChurchConnect.node('b',item.details.title),ChurchConnect.node('span',ChurchConnect.summary(item)));
      box.append(open);
      if(fresh){
        const mark=button('Mark as read',()=>save([key]));
        mark.className='markOne';mark.disabled=pending;box.append(mark);
      }
      list.append(box);
    }
    if(!list.children.length)list.append(ChurchConnect.node('p',unreadOnly?'You’re all caught up.':'No recent alerts for your selected categories.'));
  }
  async function sync(marks=[],choices=null,writing=false){
    if(!owner||pending)return;
    const id=owner,ticket=++generation;
    const local=readLocal(id);
    if(writing){pending=true;$('#applySettings').disabled=true;paint()}
    try{
      const importing=!!local&&!writing;
      const {data,error}=await client.rpc('church_connect_inbox',{
        account:id,marks:local?[...new Set([...local.read,...marks])]:marks,
        preferences:choices||local?.choices||null,initial_sync:importing
      });
      if(ticket!==generation)return;
      if(error?.code==='PGRST202'){
        mode='local';
        const combined={read:[...new Set([...(readLocal(id)?.read||[]),...marks])].slice(-1000),choices:choices||local?.choices||null};
        if(writing)localStorage.setItem(storageKey(id),JSON.stringify(combined));
        prefs={...defaults,...combined.choices};seen=new Set(combined.read);
      }else{
        if(error||!data)throw Error();
        mode='synced';prefs={...defaults,...data.choices};seen=new Set(data.read);
        if(local)try{localStorage.removeItem(storageKey(id))}catch{}
      }
      warning='';
      if(choices)panel.close();
    }catch{
      if(ticket!==generation)return;
      warning=writing?'Unable to save your changes. Please try again.':'Could not refresh notifications. Please try again.';
      if(panel.open)$('#preferenceNote').textContent=warning;
    }finally{
      if(ticket===generation){
        pending=false;$('#applySettings').disabled=false;paint();
      }
    }
  }
  function save(marks,choices=null){return sync(marks,choices,true)}
  function update(id,items){
    if(owner!==id){clear();owner=id}
    posts=items;
    if(mode)paint();
    sync();
  }
  bell.onclick=()=>{openSection('Notifications');$('#heading').scrollIntoView({block:'start'})};
  $('#onlyUnread').onclick=e=>{
    const el=e.currentTarget;
    el.setAttribute('aria-pressed',String(el.getAttribute('aria-pressed')!=='true'));paint();
  };
  $('#markEverything').onclick=()=>save(ChurchConnect.notifications(posts,prefs).filter(r=>!seen.has(r.key)).map(r=>r.key));
  $('#preferences').onclick=()=>{
    for(const [kind,input] of Object.entries(checks))input.checked=prefs[kind];
    $('#leadTime').value=String(prefs.hours);
    $('#preferenceNote').textContent=mode==='local'?'These settings currently apply only in this browser.':'';
    panel.showModal();
  };
  $('#dismissSettings').onclick=()=>panel.close();
  $('#alertForm').onsubmit=e=>{
    e.preventDefault();
    const choices={hours:Number($('#leadTime').value)};
    for(const [kind,input] of Object.entries(checks))choices[kind]=input.checked;
    save([],choices);
  };
  return {update,paint,clear};
})();

(() => {
  const badge=$('.membership'),admin=$('#administration'),alerts=$('nav').lastChild;
  const brand=$('header strong'),original=brand.textContent;
  let account=null,sequence=0,cache='';
  let opened='';
  function openShared(items){
    const key=ChurchConnect.shareKey(location.search);
    if(!key||opened===key)return;
    const item=ChurchConnect.sharedItem(items,key);
    opened=key;
    if(item){openReading(item);return}
    const message=account?'This item is unavailable or your account does not have access.':'Sign in to view members-only content. This link may also have expired.';
    $('#reading').replaceChildren(ChurchConnect.node('h3','Shared Church Connect link'),ChurchConnect.node('p',message));
    if(!account)$('#reading').append(button('Log in',()=>location.assign('index.html?account=login&share='+key)));
    $('#reader').showModal();
  }
  function setPosts(posts){
    const choice=newsCategory.value;
    const categories=new Set(posts.filter(c=>c.kind==='News').map(c=>c.details.category||'General'));
    newsCategory.replaceChildren(new Option('All categories',''));
    for(const name of [...categories].sort())newsCategory.add(new Option(name,name));
    if(categories.has(choice))newsCategory.value=choice;
    entries=posts.length?posts.sort(ChurchConnect.sortPosts).map(c=>[c.kind,c.details.title,ChurchConnect.summary(c),c.details.body,c]):samples;
  }
  function reset(){
    memberAccess=false;readingDay='';
    cache='';badge.hidden=admin.hidden=alerts.hidden=true;
    if(tab==='Notifications')tab='Home';
    $('#shareBox').close();$('#reader').close();$('#reading').replaceChildren();
    entries=samples;brand.textContent=original;
    $('footer').textContent='Church Connect';
    render();
  }
  async function refresh(){
    ChurchConnect.header();
    const request=++sequence;
    const {data,error}=account?await client.rpc('church_connect_feed'):{};
    const approved=data?.status==='approved';
    const [guests,events]=approved?[]:await Promise.all([client.rpc('church_connect_public_news'),client.rpc('church_connect_public_events')]);
    if(sequence!==request)return;
    const key=JSON.stringify([data,guests?.data,guests?.error?.code,events?.data,events?.error?.code,error?.code]);
    if(cache===key){
      if(approved)inboxUI.update(account,data.items);
      if(tab==='Activities'||tab==='Home')render();
      return;
    }
    if(!approved)inboxUI.clear();
    reset();cache=key;
    $('#newsState').textContent=guests?.error&&guests.error.code!=='PGRST202'?'Public news unavailable. Please retry later.':'';
    if(!approved){
      setPosts([...(guests?.data||[]),...(events?.data||[])]);
      if(entries!==samples)$('footer').textContent='Church Connect · Public updates';
      render();
      if(!error&&!events?.error)openShared(events?.data||[]);
    }
    if(!account)return;
    badge.hidden=false;
    if(error||!data){$('#approval').textContent='Member updates unavailable. Please retry later.';return}
    $('#approval').textContent={approved:'Approved member',pending:'Membership pending approval',suspended:'Membership suspended. Contact the church office.'}[data.status];
    if(data.status!=='approved')return;
    memberAccess=true;readingDay=data.devotionDay||'';
    admin.hidden=data.role!=='admin';alerts.hidden=false;
    if(!admin.hidden)$('#approval').textContent='Administrator';
    const posts=data.items.filter(c=>c.kind!=='Settings');
    const settings=data.items.find(c=>c.kind==='Settings')?.details;
    if(settings){
      brand.textContent=settings.title;
      if(ChurchConnect.hasImage(settings.image))brand.prepend(ChurchConnect.image(settings.image,'Church logo'));
      if(settings.body)$('#approval').textContent+=' · '+settings.body;
    }
    setPosts(posts);
    inboxUI.update(account,posts);
    $('footer').textContent=[settings?.title||'Church Connect',settings?.contact].filter(Boolean).join(' · ');
    if(location.hash==='#Notifications')tab='Notifications';
    render();
    openShared(posts);
  }
  auth.onAuthStateChange((event,session)=>{
    const next=session?.user.id;
    if(next===account)return;
    inboxUI.clear();
    sequence++;account=next;opened='';newsFind.value='';sermonFilters.reset();
    readingSearch.value=readingDate.value='';
    $('#preacher').replaceChildren();$('#sermonSeries').replaceChildren();$('#sermonCount').textContent='';
    setPosts([]);reset();
    setTimeout(refresh,0);
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  setInterval(()=>{if(!document.hidden)refresh()},60000);
})();
