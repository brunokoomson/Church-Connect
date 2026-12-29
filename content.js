// Shared rendering for the editor preview and community reader.
const MSCI = (() => {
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
    if(kind==='News')return String(d.body||'').length>125?d.body.slice(0,122)+'…':d.body||'';
    let date=d.date;
    if (kind==='Activities' && date) return eventSummary(d);
    return [date,d.venue,d.speaker,d.reference,d.series].filter(Boolean).join(' · ') || String(d.body||'').slice(0,110);
  }
  function image(url,alt) {
    const img=node('img',null,'postImage');
    img.alt=alt;img.referrerPolicy='no-referrer';img.src=link(url);
    return img;
  }
  function show(container,item) {
    const d=item.details;
    container.replaceChildren(node('small',item.kind==='News'?newsLabel(item):item.kind),node('h3',d.title));
    if (link(d.image)) container.append(image(d.image,d.title));
    const intro=summary(item);
    if (item.kind!=='News' && intro && intro!==String(d.body||'').slice(0,110)) container.append(node('strong',intro));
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
  function calendar(item){
    const d=item.details;
    const stamp=date=>new Date(date).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
    const escape=value=>String(value||'').replace(/\\/g,'\\\\').replace(/\r\n|\n|\r/g,'\\n').replace(/[,;]/g,'\\$&');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MSCI//Church Events//EN','BEGIN:VEVENT',
      'UID:'+item.id+'-'+(item.index||0)+'@msci.local','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(d.date)];
    if(d.end)lines.push('DTEND:'+stamp(d.end));
    lines.push('SUMMARY:'+escape(d.title),'LOCATION:'+escape([d.venue,d.address].filter(Boolean).join(', ')),
      'DESCRIPTION:'+escape(d.body),'END:VEVENT','END:VCALENDAR');
    const encoder=new TextEncoder();
    return lines.map(line=>{
      let out='',bytes=0;
      for(const ch of line){
        const n=encoder.encode(ch).length;
        if(bytes+n>75){out+='\r\n ';bytes=1}
        out+=ch;bytes+=n;
      }
      return out;
    }).join('\r\n')+'\r\n';
  }
  function eventActions(container,item){
    const d=item.details,actions=node('div',null,'eventActions');
    if(+d.weeks>1)container.append(node('p',item.index==null?'Weekly · '+d.weeks+' dates':'Weekly · '+(item.index+1)+' of '+d.weeks));
    const map=node('a','Get directions ↗');
    map.href='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(d.address||d.venue);
    map.target='_blank';map.rel='noopener noreferrer';actions.append(map);
    if(item.id && item.index!=null){
      const download=node('button','Add to calendar (.ics)');
      download.type='button';
      download.onclick=()=>{
        const a=node('a');
        a.href=URL.createObjectURL(new Blob([calendar(item)],{type:'text/calendar;charset=utf-8'}));
        a.download='MSCI-'+localTime(new Date(d.date)).slice(0,10)+'.ics';
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      };
      actions.append(download);
    }
    container.append(actions);
  }
  return {node,types,summary,show,link,image,newsLabel,sortPosts,localTime,featured,londonISO,occurrences,upcoming,calendar};
})();
