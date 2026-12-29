(() => {
  const badge=$('.membership'),admin=$('#administration'),alerts=$('nav').lastChild;
  const brand=$('header strong'),original=brand.textContent;
  let account,sequence=0,cache='';
  function reset(){
    cache='';badge.hidden=admin.hidden=alerts.hidden=true;
    if(tab==='Notifications')tab='Home';
    $('#reader').close();$('#reading').replaceChildren();
    entries=samples;brand.textContent=original;
    $('footer').textContent='MCCI · Sample programme';
    render();
  }
  async function refresh(){
    if(!account)return;
    const request=++sequence;
    const {data,error}=await client.rpc('mcci_feed');
    if(sequence!==request)return;
    if(error||!data){
      reset();
      if(error?.code!=='PGRST202'){
        badge.hidden=false;$('#approval').textContent='Member updates unavailable. Showing samples.';
      }
      return;
    }
    const key=JSON.stringify(data);
    if(cache===key)return;
    reset();cache=key;
    badge.hidden=false;
    $('#approval').textContent={approved:'Approved member',pending:'Membership pending approval',suspended:'Membership suspended. Contact the church office.'}[data.status];
    if(data.status!=='approved')return;
    admin.hidden=data.role!=='admin';alerts.hidden=false;
    if(!admin.hidden)$('#approval').textContent='Administrator';
    const posts=data.items.filter(c=>c.kind!=='Settings');
    const settings=data.items.find(c=>c.kind==='Settings')?.details;
    if(settings){
      brand.textContent=settings.title;
      if(MCCI.link(settings.image))brand.prepend(MCCI.image(settings.image,'Church logo'));
      $('#approval').textContent+=' · '+settings.body;
    }
    if(posts.length)entries=posts.map(c=>[c.kind,c.details.title,MCCI.summary(c),c.details.body,c]);
    $('footer').textContent=[settings?.title||'MCCI',settings?.contact,posts.length?'':'Sample programme'].filter(Boolean).join(' · ');
    if(location.hash==='#Notifications')tab='Notifications';
    render();
  }
  auth.onAuthStateChange((event,session)=>{
    const next=session?.user.id;
    if(next===account)return;
    sequence++;account=next;reset();
    if(account)setTimeout(refresh,0);
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  setInterval(()=>{if(!document.hidden)refresh()},60000);
})();
