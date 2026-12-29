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
    if (kind==='Activities' && date) date=new Date(date).toLocaleString([], {dateStyle:'medium',timeStyle:'short'});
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
  return {node,types,summary,show,link,image,newsLabel,sortPosts,localTime,featured};
})();
