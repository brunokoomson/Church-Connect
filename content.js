// Shared rendering for the editor preview and community reader.
const MCCI = (() => {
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
    container.replaceChildren(node('small',item.kind),node('h3',d.title));
    if (link(d.image)) container.append(image(d.image,d.title));
    const intro=summary(item);
    if (intro && intro!==String(d.body||'').slice(0,110)) container.append(node('strong',intro));
    for (const text of [d.verse,d.body,d.prayer,d.contact]) if (text) container.append(node('p',text,'postText'));
    if (link(d.video)) {
      const a=node('a','Watch sermon ↗');
      a.href=link(d.video);a.target='_blank';a.rel='noopener noreferrer';container.append(a);
    }
  }
  return {node,types,summary,show,link,image};
})();
