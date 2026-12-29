(() => {
  const badge=$('.membership'),admin=$('#administration'),alerts=$('nav').lastChild;
  const brand=$('header strong'),original=brand.textContent;
  let account=null,sequence=0,cache='';
  function setPosts(posts){
    const choice=newsCategory.value;
    const categories=new Set(posts.filter(c=>c.kind==='News').map(c=>c.details.category||'General'));
    newsCategory.replaceChildren(new Option('All categories',''));
    for(const name of [...categories].sort())newsCategory.add(new Option(name,name));
    if(categories.has(choice))newsCategory.value=choice;
    entries=posts.length?posts.sort(MSCI.sortPosts).map(c=>[c.kind,c.details.title,MSCI.summary(c),c.details.body,c]):samples;
  }
  function reset(){
    memberAccess=false;readingDay='';
    cache='';badge.hidden=admin.hidden=alerts.hidden=true;
    if(tab==='Notifications')tab='Home';
    $('#reader').close();$('#reading').replaceChildren();
    entries=samples;brand.textContent=original;
    $('footer').textContent='MSCI';
    render();
  }
  async function refresh(){
    const request=++sequence;
    const {data,error}=account?await client.rpc('mcci_feed'):{};
    const approved=data?.status==='approved';
    const [guests,events]=approved?[]:await Promise.all([client.rpc('msci_public_news'),client.rpc('msci_public_events')]);
    if(sequence!==request)return;
    const key=JSON.stringify([data,guests?.data,guests?.error?.code,events?.data,events?.error?.code,error?.code]);
    if(cache===key){if(tab==='Activities'||tab==='Home')render();return}
    reset();cache=key;
    $('#newsState').textContent=guests?.error&&guests.error.code!=='PGRST202'?'Public news unavailable. Please retry later.':'';
    if(!approved){
      setPosts([...(guests?.data||[]),...(events?.data||[])]);
      if(entries!==samples)$('footer').textContent='MSCI · Public updates';
      render();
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
      if(MSCI.link(settings.image))brand.prepend(MSCI.image(settings.image,'Church logo'));
      $('#approval').textContent+=' · '+settings.body;
    }
    setPosts(posts);
    $('footer').textContent=[settings?.title||'MSCI',settings?.contact].filter(Boolean).join(' · ');
    if(location.hash==='#Notifications')tab='Notifications';
    render();
  }
  auth.onAuthStateChange((event,session)=>{
    const next=session?.user.id;
    if(next===account)return;
    sequence++;account=next;newsFind.value='';sermonFilters.reset();
    readingSearch.value=readingDate.value='';
    $('#preacher').replaceChildren();$('#sermonSeries').replaceChildren();$('#sermonCount').textContent='';
    setPosts([]);reset();
    setTimeout(refresh,0);
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  setInterval(()=>{if(!document.hidden)refresh()},60000);
})();
