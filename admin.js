'use strict';
const $=selector=>document.querySelector(selector);
const {node,types}=ChurchConnect;
const sections=['Overview','Members',...types,'Settings','Audit log'];
const labels={Activities:'Events',Devotions:'Devotionals',News:'Announcements'};
const titleOf=key=>labels[key]||key;
let current='Overview', data, uid, version=0, busy=false, editing;
const list=$('#list'), filter=$('#filter'), search=$('#search'), editor=$('#editor');
function action(title,fn,css){
  const el=node('button',title,css);
  el.type='button';el.onclick=fn;return el;
}
function clearAccess(message){
  version++;data=null;editing=null;
  editor.close();
  for(const id of ['inputs','preview','list','stats']) $('#'+id).replaceChildren();
  $('#workspace').hidden=true;$('#gate').hidden=false;$('#access').textContent=message;
  search.value='';
}
function go(key,choice='All'){
  $('#notice').textContent='';
  current=key;
  const choices=key==='Members'?['pending','approved','suspended','admin']:['News','Devotions'].includes(key)?['draft','scheduled','published','archived']:types.includes(key)?['draft','published','archived']:[];
  filter.replaceChildren(...['All',...choices].map(value=>new Option(value,value)));
  filter.value=choice;filter.hidden=!choices.length;
  search.value='';search.hidden=['Settings','Overview'].includes(key);
  search.placeholder=key==='Members'?'Search name or email':'Search';
  draw();window.scrollTo(0,0);
}
for(const key of sections) $('nav').append(action(titleOf(key),()=>go(key)));
$('#today').textContent=new Date().toLocaleDateString([], {dateStyle:'full'});
async function load(message=''){
  const ticket=++version;
  $('#refresh').disabled=true;
  try{
    const result=await client.rpc('church_connect_overview');
    if(!result.error){
      const [news,events,feed]=await Promise.all([client.rpc('church_connect_public_news'),client.rpc('church_connect_public_events'),client.rpc('church_connect_feed')]);
      devotionDay=feed.data?.devotionDay;
      newsReady=!news.error;eventsReady=!events.error;
    }
    if(ticket!==version)return;
    if(result.error) throw result.error;
    data=result.data;
    $('#gate').hidden=true;$('#workspace').hidden=false;
    $('#notice').textContent=message;
    draw();
  }catch(e){
    if(ticket===version) clearAccess(e.code==='42501'?'Administrator access required':
      e.code==='PGRST202'?'Administration setup is pending':'Unable to load administration. Reload to retry.');
  }finally{if(ticket===version) $('#refresh').disabled=false}
}
async function change(name,args,message){
  if(busy||!data)return;
  const ticket=version;busy=true;
  $('#workspace').inert=true;$('#post').inert=true;
  try{
    const {error}=await client.rpc(name,args);
    if(ticket!==version)return;
    if(error)throw error;
    editor.close();await load(message);
  }catch(e){
    if(ticket!==version)return;
    if(e.code==='42501') return clearAccess('Administrator access required');
    $(editor.open?'#error':'#notice').textContent=e.code==='P0001'?e.message:'Change not confirmed. Check your connection and refresh before retrying.';
  }finally{
    busy=false;$('#workspace').inert=false;$('#post').inert=false;
  }
}
function row(title,sub,status,actions=[]){
  const entry=node('div',null,'entry'), info=node('div');
  info.append(node('b',title),node('p',sub));entry.append(info);
  if(status)entry.append(node('span',status,'badge '+status));
  if(actions.length){const group=node('div',null,'actions');group.append(...actions);entry.append(group)}
  list.append(entry);
}
function person(m){
  const buttons=[];
  if(m.id!==uid && m.verified){
    const ops=m.role==='admin'?['Demote']:m.status==='approved'?['Promote','Suspend']:['Approve'];
    const verbs={Promote:'Make admin',Demote:'Change to member',Suspend:'Suspend',Approve:'Approve'};
    for (const op of ops) buttons.push(action(verbs[op],()=>{
      const note={Promote:'They will be able to publish, edit church settings, manage members and appoint other admins.',Demote:'They will keep member access and lose all administrator permissions.',Suspend:'They will lose access to member content.',Approve:'They will gain access to member content.'};
      const result={Promote:'Administrator access granted. Refresh the community page to see Administration.',Demote:'Role changed to member. Administrator access removed.',Approve:'Member approved. You can now select Make admin.'};
      if(confirm(verbs[op]+' — '+m.email+'?\n\n'+note[op])) change('church_connect_manage',{person:m.id,operation:op},result[op]||'Membership updated.');
    },op==='Approve'||op==='Promote'?'primary':''));
  }
  row((m.name||'Member')+(m.id===uid?' (you)':''),[m.email,m.role==='admin'?'Administrator':'Member',m.verified?'Joined '+new Date(m.joined).toLocaleDateString():'Awaiting email verification'].join(' · '),m.status,buttons);
}
function write(item,stage){
  return change('church_connect_write',{item_id:item.id||null,category:item.kind,publication:stage,payload:item.details,previous:item.changed||null},'Saved · '+stageOf({...item,stage}));
}
let newsReady=false,eventsReady=false,devotionDay;
const stageOf=c=>['News','Devotions'].includes(c.kind)&&c.stage==='published'&&c.details.publishAt>ChurchConnect.localTime(new Date())?'scheduled':c.stage;
function contentRow(c){
  const next=c.stage==='archived'?'draft':'archived';
  const label=next==='draft'?'Restore draft':'Archive';
  const sub=c.kind==='News'?[ChurchConnect.newsLabel(c),c.details.audience==='public'?'Public':'Members only',c.details.publishAt?c.details.publishAt.slice(11)+' London':'',ChurchConnect.summary(c)].filter(Boolean).join(' · '):ChurchConnect.summary(c);
  const extra=c.kind==='Activities'?' · '+(c.details.audience==='public'?'Public':'Members only')+(+c.details.weeks>1?' · Weekly × '+c.details.weeks:''):'';
  const release=c.kind==='Devotions'&&c.details.publishAt?' · '+c.details.publishAt.slice(11)+' London':'';
  row(c.details.title,sub+extra+release,stageOf(c),[action('Edit',()=>compose(c.kind,c)),action(label,()=>{
    const warning=c.kind==='Devotions'&&next==='archived'?' This hides the reading from members. Leave past readings published to keep them in the devotional archive.':'';
    if(confirm(label+' “'+c.details.title+'”?'+warning)) write(c,next);
  })]);
}
function draw(){
  if(!data)return;
  const {members,items,audit}=data;
  const matches=text=>text.toLowerCase().includes(search.value.trim().toLowerCase());
  const overview=current==='Overview';
  [...$('nav').children].forEach((b,i)=>b.setAttribute('aria-current',sections[i]===current?'page':'false'));
  $('#heading').textContent=titleOf(current);
  $('#create').hidden=!overview&&!types.includes(current);
  $('#create').textContent=overview?'+ Announcement':current==='Notifications'?'+ Church message':'+ Create';
  $('#create').onclick=()=>compose(overview?'News':current);
  const stats=$('#stats');stats.replaceChildren();list.replaceChildren();
  $('#section').textContent=overview?'Awaiting approval':current==='Members'?'Member directory':current==='Settings'?'Community header':current==='Audit log'?'Recent changes':'All entries';
  if(overview){
    const published=items.filter(c=>stageOf(c)==='published');
    for(const [name,count,key,choice] of [
      ['Registered',members.length,'Members'],
      ['Pending',members.filter(m=>m.status==='pending').length,'Members','pending'],
      ['Announcements',published.filter(c=>c.kind==='News').length,'News','published'],
      ['Sermons',published.filter(c=>c.kind==='Sermons').length,'Sermons','published'],
      ['Devotions',published.filter(c=>c.kind==='Devotions').length,'Devotions','published'],
      ['Upcoming events',ChurchConnect.upcoming(published).length,'Activities','published']
    ]){
      const card=action(name,()=>go(key,choice));card.prepend(node('b',count));stats.append(card);
    }
  }
  if(overview||current==='Members'){
    members.filter(m=>overview?m.status==='pending':(filter.value==='All'||[m.role,m.status].includes(filter.value))&&matches(m.name+' '+m.email)).forEach(person);
  }else if(current==='Audit log'){
    const names=new Map(members.map(m=>[m.id,m.email]));
    for(const log of audit){
      const detail=[new Date(log.happened).toLocaleString(),names.get(log.actor)||log.actor||'Database owner',log.label||names.get(log.target)||log.target].join(' · ');
      if(matches(log.action+detail))row(log.action,detail);
    }
  }else if(current==='Settings'){
    const item=items.find(c=>c.kind==='Settings');
    row(item?.details.title||'Church Connect','Manage the logo, header background, welcome message and contact information.',null,[action('Edit settings',()=>compose('Settings',item))]);
  }else items.filter(c=>c.kind===current&&(filter.value==='All'||stageOf(c)===filter.value)&&matches(Object.values(c.details).join(' '))).forEach(contentRow);
  if(!list.children.length)row(overview?'No pending applications':'No entries found',overview?'New registrations will appear here.':'');
}
const schemas={
 News:['category','body','image','audience','featured','publishAt'],Notifications:['body'],Activities:['eventType','date','end','weeks','venue','address','body','image','audience'],
 Sermons:['speaker','date','series','video','image','reference','body','notes'],
  Devotions:['date','releaseTime','reference','verse','body','prayer'],Settings:['image','background','contact','body']
};
const captions={title:'Title',body:'Description',speaker:'Speaker',venue:'Venue',date:'Date',reference:'Bible reference',series:'Series (optional)',video:'YouTube link (optional)',image:'Thumbnail URL (optional)',verse:'Bible verse',prayer:'Prayer',contact:'Contact information'};
const newsOptions={
  eventType:['Service','Bible study','Prayer meeting','Outreach','Youth','Other event'],
  category:['General','Worship','Outreach','Youth','Prayer','Community'],
  audience:['members','public'],featured:['no','yes']
};
Object.assign(captions,{category:'Category',audience:'Who can read this?',featured:'Feature at the top of News',publishAt:'Publication time in London (leave blank for immediate release)'});
async function optimisePhoto(file,logo){
  if(file.size>25*1024*1024)throw Error('Choose a photo smaller than 25 MB.');
  const img=new Image(),src=URL.createObjectURL(file);
  try{
    img.src=src;
    await img.decode();
    const canvas=document.createElement('canvas');
    let scale=Math.min(1,(logo?640:1920)/Math.max(img.naturalWidth,img.naturalHeight));
    for(let n=0;n<5;n++){
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext('2d');
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const result=canvas.toDataURL('image/webp',0.86);
      if(result.startsWith('data:image/')&&result.length<=1400000)return result;
      scale*=0.75;
    }
    throw Error();
  }catch{throw Error('Unable to read this image. Try a JPEG, PNG or WebP file.')}
  finally{URL.revokeObjectURL(src)}
}
let photos=[];
function photoField(kind,key,value){
  const background=key==='background',logo=kind==='Settings'&&!background;
  const title=background?'Header background':logo?'Church logo':kind==='Sermons'?'Sermon thumbnail':kind==='Activities'?'Event image':'Announcement image';
  const box=node('fieldset',null,'photoField'),file=node('input'),url=node('input');
  const hint=node('p'),sample=node('div',null,'photoSample'),status=node('p');
  const controls=node('div',null,'actions');
  status.setAttribute('role','status');
  hint.textContent=background?'Public homepage and community banner. Choose a wide photo with the subject near the centre. Clear to restore the default.':'Optional · JPEG, PNG or WebP. Photos are resized before saving.';
  file.type='file';file.accept='image/jpeg,image/png,image/webp,image/heic,image/heif';file.hidden=true;
  file.setAttribute('aria-label',title+' file');
  url.type='url';url.placeholder='https://…';url.maxLength=2000;url.hidden=true;
  url.setAttribute('aria-label',title+' URL');
  const state={key,value,pending:false,error:''};
  photos.push(state);
  let generation=0;
  function update(next){
    generation++;state.pending=false;state.error='';state.value=next;
    status.textContent='';sample.replaceChildren();clear.hidden=!next;
    $('#preview').hidden=true;
    if(!next)return;
    if(!ChurchConnect.hasImage(next)){status.textContent=state.error='Enter an HTTPS image URL.';return}
    const img=ChurchConnect.image(next,title+' preview');
    img.onerror=()=>{status.textContent='Preview unavailable. Check the image link.'};
    if(background)img.className='bannerSample';
    sample.append(img);
  }
  const choose=action('Choose from device',()=>file.click());
  const paste=action('Use image URL',()=>{url.hidden=false;url.focus()});
  const clear=action('Clear image',()=>{url.value='';url.hidden=true;update('')});
  file.onchange=async()=>{
    const selected=file.files[0];if(!selected)return;
    file.value='';
    const ticket=++generation;
    state.pending=true;status.textContent='Preparing photo…';
    try{
      const result=await optimisePhoto(selected,logo);
      if(ticket!==generation||!box.isConnected)return;
      url.hidden=true;url.value='';update(result);
      status.textContent='Ready to save · '+Math.ceil(result.length*0.75/1024)+' KB';
    }catch(e){if(ticket===generation){state.pending=false;status.textContent=e.message+' Previous selection retained.'}}
  };
  url.oninput=()=>{
    const text=url.value.trim();
    update(text);
    if(text&&!ChurchConnect.link(text)){sample.replaceChildren();status.textContent=state.error='Enter an HTTPS image URL.'}
  };
  if(ChurchConnect.link(value)){url.value=value;url.hidden=false}
  controls.append(choose,paste,clear);
  box.append(node('legend',title),hint,controls,file,url,sample,status);
  $('#inputs').append(box);update(value);
}
function compose(kind,item){
  photos=[];
  editing=item||{kind};$('#editTitle').textContent=titleOf(kind);
  $('#inputs').replaceChildren();$('#error').textContent='';$('#preview').hidden=true;
  $('#draft').hidden=kind==='Settings';$('#publish').textContent=kind==='Settings'?'Save settings':'Publish';
  for(const key of ['title',...schemas[kind]]){
    if(key==='image'||key==='background'){photoField(kind,key,item?.details[key]||'');continue}
    if(key==='weeks' && !(+item?.details.weeks>1))continue;
    const label=node('label',({News:{body:'Announcement',image:'Image URL (optional)'},Settings:{title:'Church name',image:'Logo URL (optional)',body:'Welcome message'},Activities:{body:'Brief event description',eventType:'Event type',date:'Starts · London time',end:'Ends · London time',weeks:'Number of weekly dates (1 for a one-off event, up to 52)',address:'Street address and postcode (optional)',image:'Event image URL (optional)'},Devotions:{body:'Reflection'}}[kind]||{})[key]||captions[key]);
    if(kind==='Devotions')label.textContent=({date:'Devotional date',releaseTime:'Release time · London',verse:'Scripture text',reference:'Bible reference and translation',body:'Reflection',prayer:'Closing prayer'})[key]||captions[key];
    if(kind==='Notifications'&&key==='body')label.textContent='Message to approved members';
    if(kind==='Sermons')label.textContent=({speaker:'Preacher',date:'Sermon date',reference:'Bible references · separate passages with a semicolon',body:'Short description',notes:'Sermon notes (optional)'})[key]||captions[key];
    if(newsOptions[key]){
      const select=node('select');select.name=key;
      for(const value of newsOptions[key])select.add(new Option(({members:'Approved members only',public:'Public · visible to everyone',yes:'Yes',no:'No'})[value]||value,value));
      if(newsOptions[key].includes(item?.details[key]))select.value=item.details[key];
      label.append(select);$('#inputs').append(label);
      continue;
    }
    const input=node(['body','prayer','verse','notes'].includes(key)?'textarea':'input');
    input.name=key;input.required=!['image','video','series','notes'].includes(key);
    if(kind==='Sermons')input.placeholder=({reference:'John 3:16–17; Romans 5:8',notes:'Key points, application and questions for reflection',video:'https://www.youtube.com/watch?v=…'})[key]||'';
    if(['image','video'].includes(key))input.type='url';
    if(key==='publishAt'){input.type='datetime-local';input.required=false}
    let value=item?.details[key]||'';
    if(kind==='Settings'){
      if(key==='title')value=value||'Church Connect';
      else{input.required=false;label.textContent+=' (optional)'}
    }
    if(kind==='Devotions'){
      if(key==='date'&&!value)value=ChurchConnect.localTime(new Date()).slice(0,10);
      if(key==='releaseTime'){input.type='time';value=item?.details.publishAt?.slice(11)||'00:00'}
      if(key==='reference')input.placeholder='Psalm 23:1 · KJV';
    }
    if(key==='address')input.required=false;
    if(key==='weeks'){input.type='number';input.min=1;input.max=52;value=value||1}
    if(key==='date'||key==='end'){
      input.type=kind==='Activities'?'datetime-local':'date';
      if(kind==='Activities'&&value)value=ChurchConnect.localTime(new Date(value));
    }
    input.maxLength=key==='title'?150:key==='body'?16000:key==='notes'?22000:2000;
    input.value=value;label.append(input);$('#inputs').append(label);
    if(key==='video')$('#inputs').append(node('p','Use a public or unlisted recording with embedding enabled. Test it in Preview before publishing. Anyone with an unlisted link can share it.'));
  }
  if(kind==='News'&&!newsReady)$('#error').textContent='Public posts and scheduling need church-connect-news.sql in Supabase. You can still save drafts and publish immediately to members.';
  if(kind==='News'&&item?.details.publishAt>ChurchConnect.localTime(new Date()))$('#publish').textContent='Schedule';
  if(kind==='Notifications')$('#inputs').append(node('p','This in-app message appears for approved members who have church messages enabled. Other posts already create alerts automatically.'));
  if(kind==='Activities'&&!eventsReady)$('#error').textContent='Member events are ready. Run church-connect-events.sql in Supabase to enable public events.';
  if(kind==='Devotions'){
    $('#inputs').append(node('p','One reading per London day. Past dates go straight into the member archive. Leave older readings published to keep them available.'));
    if(!devotionDay)$('#error').textContent='Save drafts now. Run church-connect-devotions.sql in Supabase and refresh before publishing.';
    updateRelease();
  }
  editor.showModal();editor.scrollTop=0;
}
function collect(stage){
  const d=Object.fromEntries([...new FormData($('#post'))].map(([k,v])=>[k,v.trim()]));
  if(!d.title)throw Error('Enter a title.');
  if(editing.kind==='Devotions'){
    if(stage==='published'&&!devotionDay)throw Error('Run church-connect-devotions.sql and refresh before publishing daily readings.');
    d.publishAt=d.date+'T'+d.releaseTime;
    if(stage==='published')ChurchConnect.londonISO(d.publishAt);
  }
  if(stage==='published'&&editing.kind==='News'&&!newsReady&&(d.audience==='public'||d.publishAt))
    throw Error('Apply church-connect-news.sql in Supabase, then refresh the dashboard to enable public or scheduled posts.');
  if(stage==='published'&&[...$('#inputs').querySelectorAll('[required]')].some(el=>!d[el.name]))throw Error('Complete all required fields.');
  delete d.releaseTime;
  if(editing.kind==='Activities'){
    if(!d.venue||!d.date||!d.end)throw Error('Enter the venue, start and end.');
    d.weeks=d.weeks||'1';
    if(!Number.isInteger(+d.weeks)||+d.weeks<1||+d.weeks>52)throw Error('Choose 1 to 52 dates.');
    d.date=ChurchConnect.londonISO(d.date);d.end=ChurchConnect.londonISO(d.end);
    if(+d.weeks>1&&Date.parse(d.end)-Date.parse(d.date)>=7*86400000)throw Error('Weekly events must end before the next date.');
    ChurchConnect.occurrences({details:d});
    if(stage==='published'&&d.audience==='public'&&!eventsReady)throw Error('Run church-connect-events.sql in Supabase and refresh before publishing publicly.');
  }
  for(const photo of photos){
    if(photo.pending)throw Error('Wait for the photo to finish preparing.');
    if(photo.error)throw Error(photo.error);
    d[photo.key]=photo.value;
  }
  if(d.video&&!ChurchConnect.videoId(d.video))throw Error('Paste an HTTPS YouTube video or live recording link, rather than a channel or playlist.');
  if(editing.kind==='Sermons'&&JSON.stringify({...d,image:''}).length>48000)throw Error('Shorten the sermon notes or description before saving.');
  return {...editing,details:d};
}
$('#review').onclick=()=>{
  try{
    ChurchConnect.show($('#preview'),collect('draft'));$('#error').textContent='';
    $('#preview').hidden=false;$('#preview').scrollIntoView({block:'nearest'});
  }catch(e){$('#error').textContent=e.message}
};
function updateRelease(){
  const inputs=$('#post').elements;
  const release=editing.kind==='Devotions'?inputs.date.value+'T'+inputs.releaseTime.value:inputs.publishAt.value;
  $('#publish').textContent=release>ChurchConnect.localTime(new Date())?'Schedule':'Publish';
}
editor.addEventListener('close',()=>$('#preview').replaceChildren());
$('#post').oninput=()=>{
  $('#preview').replaceChildren();
  $('#preview').hidden=true;
  if(['News','Devotions'].includes(editing.kind))updateRelease();
};
$('#draft').formNoValidate=true;
$('#post').onsubmit=event=>{
  event.preventDefault();
  const stage=event.submitter?.value;
  if(!stage)return;
  try{
    const item=collect(stage);
    const audience=item.details.audience==='public'?'everyone, including visitors':'approved members';
    const when=item.details.publishAt>ChurchConnect.localTime(new Date())?' on '+item.details.publishAt.replace('T',' ')+' London time':' now';
    if(stage==='published'&&!confirm(item.kind==='Settings'?'Save church settings? The header background is visible to everyone.':'Publish to '+audience+when+'?'))return;
    if(stage==='draft'&&editing.stage==='published'&&!confirm('Move this published item back to drafts?'))return;
    write(item,stage);
  }catch(e){$('#error').textContent=e.message}
};
$('#close').onclick=()=>editor.close();
editor.oncancel=e=>{if(busy)e.preventDefault()};
$('#refresh').onclick=()=>load('Dashboard refreshed.');
filter.onchange=search.oninput=draw;
go('Overview');
auth.onAuthStateChange((event,session)=>{
  const id=session?.user.id;
  if(!id){uid=null;clearAccess('Sign in to continue');return}
  if(uid!==id){
    clearAccess('Checking access…');uid=id;
    go('Overview');
    setTimeout(()=>{if(uid===id)load()},0);
  }
});
