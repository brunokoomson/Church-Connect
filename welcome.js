const modal = $('dialog');
// The public page never requests the private member feed.
(() => {
  const note=$('#newsNote'), cards=$('#newsCards'), dialog=$('#story');
  let previous, request=0;
  $('#closeStory').onclick=()=>dialog.close();
  async function refresh(){
    ChurchConnect.header();
    const ticket=++request;
    const [{data,error},events]=await Promise.all([client.rpc('church_connect_public_news'),client.rpc('church_connect_public_events')]);
    if(ticket!==request)return;
    const items=(data||[]).sort(ChurchConnect.sortPosts).slice(0,3);
    const dates=ChurchConnect.upcoming(events.data||[]).slice(0,3);
    if(!error&&!events.error)try{
      const rows=[...items,...dates].map(item=>{
        const d=item.details, event=item.kind==='Activities';
        return {kind:event?'Event':'Announcement',title:d.title,summary:event?ChurchConnect.summary(item):ChurchConnect.newsLabel(item),body:d.body,end:event?d.end||d.date:null};
      });
      localStorage.setItem('church-connect.public.v1',JSON.stringify({time:Date.now(),rows}));
    }catch{}
    const key=JSON.stringify([items,dates,error?.code,error?.message]);
    if(previous===key)return;
    previous=key;
    dialog.close();cards.replaceChildren();
    note.textContent=error&&error.code!=='PGRST202'?'Unable to load church news. Please try again later.':
      items.length?'':'No public announcements yet. Approved members can find church updates in the community.';
    $('#eventsWeek').hidden=!dates.length;$('#eventCards').replaceChildren();
    for(const item of [...items,...dates]){
      const event=item.kind==='Activities';
      const card=ChurchConnect.node('article'),d=item.details;
      if(ChurchConnect.hasImage(d.image))card.append(ChurchConnect.image(d.image,d.title));
      const read=ChurchConnect.node('button',event?'View details →':'Read announcement →','link');
      read.onclick=()=>{dialog.setAttribute('aria-label',event?'Event details':'Church announcement');ChurchConnect.show($('#storyBody'),item);dialog.showModal()};
      card.append(ChurchConnect.node('small',event?d.eventType||'Event':ChurchConnect.newsLabel(item)),ChurchConnect.node('h3',d.title),ChurchConnect.node('p',ChurchConnect.summary(item)),read);
      (event?$('#eventCards'):cards).append(card);
    }
  }
  refresh();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  setInterval(()=>{if(!document.hidden)refresh()},60000);
})();
const form = $('form');
const submit = $('#submitAccount');
const password = $('#password');
const email = $('#email');
const notice = $('#notice');
const labels = {join:'Join Church Connect',login:'Log in',forgot:'Send reset link',reset:'Update password'};
let mode, member, busy = false;

function show(next, message = '') {
  if (busy) return;
  mode = next;
  $('#title').textContent = next === 'forgot' ? 'Reset your password' : labels[next];
  notice.textContent = message || (next === 'join' ? 'Use at least 8 characters for your password.' : '');
  $('#nameRow').hidden = $('#fullName').disabled = next !== 'join';
  $('#emailRow').hidden = email.disabled = next === 'reset';
  $('#passwordRow').hidden = password.disabled = next === 'forgot';
  password.value = '';
  password.autocomplete = next === 'login' ? 'current-password' : 'new-password';
  password.minLength = next === 'login' ? 1 : 8;
  submit.textContent = labels[next];
  submit.disabled = false;
  $('#forgot').hidden = next !== 'login';
  $('#switchMode').hidden = next === 'reset';
  $('#switchMode').textContent = next === 'login' ? 'Create an account' : 'Back to log in';
  if (!modal.open) modal.showModal();
  form.querySelector('input:enabled').focus();
}
function updateHeader(session) {
  member = session?.user;
  $('#login').textContent = member ? 'Log out' : 'Log in';
  $('#join').textContent = member ? 'My dashboard' : 'Join Church Connect';
}
const shareTarget=ChurchConnect.shareKey(location.search);
function dashboard() { location.assign('community.html'+(shareTarget?'?share='+shareTarget:'')); }
$('#join').onclick = () => member ? dashboard() : show('join');
$('#login').onclick = async () => {
  if (!member) return show('login');
  const {error} = await auth.signOut({scope:'local'});
  if (error) alert('Unable to log out. Please retry.');
};
$('#forgot').onclick = () => show('forgot');
$('#switchMode').onclick = () => show(mode === 'login' ? 'join' : 'login');
$('.close').onclick = () => { if (!busy) modal.close(); };
modal.oncancel = event => { if (busy) event.preventDefault(); };
modal.onclose = () => { form.reset(); };
form.onsubmit = async event => {
  event.preventDefault();
  if (busy) return;
  if (location.protocol === 'file:') {
    notice.textContent = 'Open Church Connect through a web server to use member accounts.';
    return;
  }
  busy = submit.disabled = true;
  notice.textContent = 'Please wait…';
  const address = email.value.trim();
  try {
    let result;
    if (mode === 'join') {
      result = await auth.signUp({email:address, password:password.value,
        options:{emailRedirectTo:returnUrl, data:{full_name:$('#fullName').value.trim()}}});
    } else if (mode === 'login') {
      result = await auth.signInWithPassword({email:address,password:password.value});
    } else if (mode === 'forgot') {
      result = await auth.resetPasswordForEmail(address,{redirectTo:returnUrl});
    } else {
      result = await auth.updateUser({password:password.value});
    }
    if (result.error) throw result.error;
    if (mode === 'forgot' || (mode === 'join' && !result.data.session)) {
      busy = false;
      show('login',mode === 'forgot' ? 'If you have an account, check your email for a reset link.' :
        'Check your email to confirm your account. If already registered, log in below.');
    } else dashboard();
  } catch (error) {
    notice.textContent = error.message || 'Could not connect. Please try again.';
  } finally { busy = submit.disabled = false; }
};
auth.onAuthStateChange((event, session) => updateHeader(session));
auth.getSession().then(({data:{session}}) => {
  updateHeader(session);
  const action = new URLSearchParams(location.search).get('account');
  if (authError || recovering || callback.has('access_token') || action)
    history.replaceState(null,'',location.pathname);
  if (authError || ((recovering || callback.has('access_token')) && !session))
    show('login','This link is invalid or expired. Please request a fresh link.');
  else if (recovering) show('reset','Choose a new password of at least 8 characters.');
  else if (session && (callback.has('access_token') || action)) dashboard();
  else if (action === 'join' || action === 'login') show(action);
});
