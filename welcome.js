const modal = $('dialog');
const form = $('form');
const submit = $('#submitAccount');
const password = $('#password');
const email = $('#email');
const notice = $('#notice');
const labels = {join:'Join MCCI',login:'Log in',forgot:'Send reset link',reset:'Update password'};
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
  $('#join').textContent = member ? 'My dashboard' : 'Join MCCI';
}
function dashboard() { location.assign('community.html'); }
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
    notice.textContent = 'Open MCCI through a web server to use member accounts.';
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
