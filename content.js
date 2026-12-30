// Shared rendering for the editor preview and community reader.
const ChurchConnect = (() => {
  const types = ['News','Activities','Sermons','Devotions','Notifications'];
  function node(tag,text,css) {
    const el=document.createElement(tag);
    if (text != null) el.textContent=text;
    if (css) el.className=css;
    return el;
  }
  function link(value) {
    try { const url=new URL(value); return url.protocol==='https:' ? url.href : ''; }
    catch { return ''; }
  }
  function summary({kind,details:d}) {
    if(kind==='Devotions')return [sermonDate(d.date),d.reference].filter(Boolean).join(' · ');
    if(kind==='Sermons')return [d.speaker,sermonDate(d.date),d.series].filter(Boolean).join(' · ');
    if(kind==='News')return String(d.body||'').length>125?d.body.slice(0,122)+'…':d.body||'';
    let date=d.date;
    if (kind==='Activities' && date) return eventSummary(d);
    return [date,d.venue,d.speaker,d.reference,d.series].filter(Boolean).join(' · ') || String(d.body||'').slice(0,110);
  }
  const stored=value=>/^church-connect:[a-f0-9-]{36}$/.test(value);
  const raster=value=>/^data:image\/(jpeg|png|webp);base64,/.test(value);
  const hasImage=value=>stored(value)||raster(value)||!!link(value);
  async function resolveImage(value){
    if(!stored(value))return raster(value)?value:link(value);
    const {data}=await client.rpc('church_connect_image',{ref:value.slice('church-connect:'.length)});
    return raster(data)?data:'';
  }
  function image(url,alt) {
    const img=node('img',null,'postImage');
    img.alt=alt;img.referrerPolicy='no-referrer';
    if(stored(url))resolveImage(url).then(src=>{if(src)img.src=src;else img.hidden=true});
    else img.src=raster(url)?url:link(url);
    return img;
  }
  let headerRequest=0, shown;
  async function header(){
    const ticket=++headerRequest;
    const hero=document.querySelector('.hero');
    if(!hero)return;
    const {data,error}=await client.rpc('church_connect_header');
    if(error||ticket!==headerRequest||shown===data)return;
    const src=await resolveImage(data);
    if(ticket!==headerRequest)return;
    if(!src){
      hero.style.removeProperty('background');
      if(!data)shown=data;
      return;
    }
    const probe=new Image();
    probe.referrerPolicy='no-referrer';
    probe.onload=()=>{
      if(ticket!==headerRequest)return;
      hero.style.background='linear-gradient(105deg,#0e223be8,#10253e80),url('+JSON.stringify(src)+') center/cover no-repeat';
      shown=data;
    };
    probe.onerror=()=>{if(ticket===headerRequest){shown=null;hero.style.removeProperty('background')}};
    probe.src=src;
  }
  function videoId(value){
    try{
      const url=new URL(value);
      if(url.protocol!=='https:'||url.username||url.password||url.port)return '';
      const host=url.hostname;
      let id='';
      if(host==='youtu.be')id=url.pathname.slice(1);
      else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com'].includes(host)){
        id=url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:embed|live|shorts)\/([\w-]+)\/?$/)?.[1];
      }
      return /^[a-zA-Z0-9_-]{11}$/.test(id||'')?id:'';
    }catch{return ''}
  }
  function sermonDate(value){
    const day=new Date(value+'T12:00Z');
    return Number.isFinite(+day)?dayFormat.format(day):'';
  }
  function external(text,url){
    const a=node('a',text);
    a.target='_blank';a.rel='noopener noreferrer';a.href=url;
    return a;
  }
  function sermon(container,d){
    const id=videoId(d.video);
    container.append(node('p',summary({kind:'Sermons',details:d}),'sermonByline'));
    const media=node('div',null,'sermonMedia');
    if(hasImage(d.image)){
      const img=image(d.image,d.title);
      img.onerror=()=>img.remove();
      media.append(img);
    }
    if(id){
      const play=node('button','▶ Watch sermon');
      play.type='button';
      play.onclick=()=>{
        const frame=node('iframe');
        frame.src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1';
        frame.title=d.title+' — YouTube video';
        frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
        frame.allowFullscreen=true;
        frame.referrerPolicy='strict-origin-when-cross-origin';
        media.replaceChildren(frame);
      };
      media.append(play);
    }
    container.append(media);
    if(id)container.append(external('Open on YouTube ↗','https://www.youtube.com/watch?v='+id));
    else if(d.video)container.append(node('p','Video unavailable. You can still read the sermon below.'));
    if(d.body)container.append(node('p',d.body,'postText'));
    const refs=(d.reference||'').split(/[;\n]/).map(s=>s.trim()).filter(Boolean);
    if(refs.length){
      const box=node('div',null,'scriptureLinks');
      box.append(node('h4','Bible references · KJV'));
      for(const ref of refs)box.append(external(ref+' ↗','https://www.biblegateway.com/passage/?search='+encodeURIComponent(ref)+'&version=KJV'));
      container.append(box);
    }
    if(d.notes)container.append(node('h4','Sermon notes'),node('p',d.notes,'postText'));
  }
  function show(container,item) {
    const d=item.details;
    container.replaceChildren(node('small',item.kind==='News'?newsLabel(item):item.kind==='Activities'?(d.eventType||'Event'):item.kind),node('h3',d.title));
    if(item.kind==='Sermons')return sermon(container,d);
    if(item.kind==='Devotions'){
      container.querySelector('small').textContent=['Daily devotion',sermonDate(d.date)].filter(Boolean).join(' · ');
      const scripture=node('blockquote',d.verse,'devotionVerse postText');
      if(d.reference)scripture.append(node('cite',d.reference));
      container.append(scripture,node('h4','Reflection'),node('p',d.body,'postText'),
        node('h4','Prayer'),node('p',d.prayer,'postText'));
      return;
    }
    if (item.kind==='Settings'&&hasImage(d.background))container.append(image(d.background,'Header background'));
    if (hasImage(d.image)) container.append(image(d.image,d.title));
    const intro=summary(item);
    if (item.kind!=='News' && intro && intro!==String(d.body||'').slice(0,110)) container.append(node('strong',intro));
    if(item.kind==='Activities' && d.body)container.append(node('h4','About this event'));
    for (const text of [d.verse,d.body,d.prayer,d.contact]) if (text) container.append(node('p',text,'postText'));
    if(item.kind==='Activities')eventActions(container,item);
    if (link(d.video)) {
      const a=node('a','Watch sermon ↗');
      a.href=link(d.video);a.target='_blank';a.rel='noopener noreferrer';container.append(a);
    }
  }
  const london=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London',dateStyle:'short',timeStyle:'short',hourCycle:'h23'});
  const localTime=date=>london.format(date).replace(' ','T');
  const newsTime=c=>c.details.publishAt||localTime(new Date(c.changed||Date.now()));
  const featured=c=>c.kind==='News'&&c.details.featured==='yes';
  function newsLabel(c){
    const date=new Date(newsTime(c).slice(0,10)+'T12:00Z').toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',year:'numeric'});
    return [featured(c)?'Featured':'',c.details.category||'General',date].filter(Boolean).join(' · ');
  }
  const sortPosts=(a,b)=>Number(featured(b))-Number(featured(a))||newsTime(b).localeCompare(newsTime(a));
  const dayFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',weekday:'short',day:'numeric',month:'short',year:'numeric'});
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function londonISO(value){
    // Try both London offsets. Reject skipped or ambiguous clock-change minutes.
    const wall=Date.parse(value+'Z');
    const choices=[wall,wall-3600000].filter(t=>Number.isFinite(t)&&localTime(new Date(t))===value);
    if(choices.length!==1)throw Error('Choose a unique London time outside the clock change.');
    return new Date(choices[0]).toISOString();
  }
  function shiftWeek(iso,index){
    if(!index)return iso;
    const wall=localTime(new Date(iso));
    return londonISO(new Date(Date.parse(wall+'Z')+index*604800000).toISOString().slice(0,16));
  }
  function occurrences(item){
    const d=item.details;
    const count=Math.min(52,Math.max(1,Number(d.weeks)||1));
    return Array.from({length:count},(_,index)=>{
      const date=shiftWeek(d.date,index),end=d.end?shiftWeek(d.end,index):'';
      if(end&&Date.parse(end)<=Date.parse(date))throw Error('End must be after the start for every service.');
      return {...item,index,details:{...d,date,end}};
    });
  }
  function upcoming(items,now=Date.now()){
    return items.filter(c=>c.kind==='Activities').flatMap(c=>{
      try{return occurrences(c)}catch{return []}
    }).filter(c=>Date.parse(c.details.end||c.details.date)>now)
      .sort((a,b)=>Date.parse(a.details.date)-Date.parse(b.details.date));
  }
  function eventSummary(d){
    const start=new Date(d.date),end=d.end&&new Date(d.end);
    const until=end?' – '+(dayFormat.format(start)===dayFormat.format(end)?'':dayFormat.format(end)+' ')+clock.format(end):'';
    return [dayFormat.format(start)+' · '+clock.format(start)+until+' London',d.venue,d.address].filter(Boolean).join(' · ');
  }
  function eventActions(container,item){
    const d=item.details,actions=node('div',null,'eventActions');
    if(+d.weeks>1)container.append(node('p',item.index==null?'Weekly · '+d.weeks+' dates':'Weekly · '+(item.index+1)+' of '+d.weeks));
    const map=node('a','Get directions ↗');
    map.href='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(d.address||d.venue);
    map.target='_blank';map.rel='noopener noreferrer';actions.append(map);
    container.append(actions);
  }
  function notifications(posts,prefs,now=Date.now()){
    const alerts=new Map();
    const oldest=now-30*86400000;
    for(const item of posts){
      const {id,kind,details:d}=item;
      if(!types.includes(kind)||item.stage!=='published')continue;
      let time=Date.parse(item.changed);
      if(['Devotions','News'].includes(kind)&&d.publishAt){
        try{time=londonTime(d.publishAt)}catch{continue}
      }
      if(!Number.isFinite(time)||time>now)continue;
      if(kind==='Activities'){
        const dates=upcoming([item],now).filter(event=>Date.parse(event.details.date)>now);
        if(!dates.length)continue;
        const start=Date.parse(dates[0].details.date);
        const due=start-prefs.hours*3600000;
        if(prefs.hours>0&&due<=now&&start>now){
          alerts.set(id,{key:id+':'+start,item:dates[0],time:Math.max(time,due),reminder:true});
          continue;
        }
        if(prefs.Activities&&time>=oldest)alerts.set(id,{key:id,item:dates[0],time});
      }else if(prefs[kind]&&time>=oldest)alerts.set(id,{key:id,item,time});
    }
    return [...alerts.values()].sort((a,b)=>b.time-a.time);
  }
  // A scheduled news post in the repeated autumn hour uses standard time, like PostgreSQL.
  function londonTime(wall){
    const utc=Date.parse(wall+'Z');
    return localTime(new Date(utc))===wall?utc:Date.parse(londonISO(wall));
  }
  const shareKinds={Activities:'event',Devotions:'devotion',Sermons:'sermon'};
  function shareKey(search){
    const key=new URLSearchParams(search).get('share')||'';
    return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}(?:\.(?:[0-9]|[1-4][0-9]|5[01]))?$/.test(key)?key:'';
  }
  function shareData(item){
    const kind=shareKinds[item.kind];
    if(!kind||!item.id)return null;
    const event=item.kind==='Activities';
    const url=new URL('https://brunokoomson.github.io/Church-Connect/community.html');
    url.searchParams.set('share',item.id+(event?'.'+(item.index??0):''));
    const open=event&&item.details.audience==='public';
    const title=open?item.details.title+' · Church Connect':'Church Connect '+kind;
    const text=open?title+'\n'+summary(item):'Open this Church Connect '+kind+' with your approved member account.';
    return {title,text,url:url.href};
  }
  function sharedItem(posts,key){
    const [id,index]=key.split('.');
    const item=posts.find(p=>p.id===id&&shareKinds[p.kind]);
    if(!item)return;
    if(item.kind!=='Activities')return index===undefined?item:undefined;
    try{return occurrences(item)[Number(index||0)]}catch{return}
  }
  return {node,types,summary,show,link,image,hasImage,header,newsLabel,sortPosts,localTime,featured,londonISO,occurrences,upcoming,videoId,notifications,shareKey,shareData,sharedItem};
})();
