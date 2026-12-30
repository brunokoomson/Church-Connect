let currentUser, saving = false;
const statusLine = $('#status');
const panel = $('#member'), fields = $('#fields'), feedback = $('#feedback');
const edit = $('#editMember'), save = $('#saveMember'), cancel = $('#cancelEdit');
const columns = ['full_name','phone','birth_date','branch','ministry','membership_date'];
const field = key => fields.querySelector('[name="'+key+'"]');
let record, draftPhoto, generation = 0, writing = false;

function clearProfile() {
  generation++;
  panel.close();
  record = draftPhoto = null;
  $('#memberForm').reset();
  $('#portrait').replaceChildren();
  writing = false;
  $('#closeMember').disabled = false;
}
async function loadProfile(id) {
  const request = ++generation;
  feedback.textContent = 'Loading profile…';
  edit.disabled = true;
  try {
    const {data,error} = await client.from('church_connect_profiles').select('*').eq('user_id',id).maybeSingle();
    if (request !== generation) return;
    if (error) throw error;
    record = data || {full_name:currentUser.user_metadata?.full_name || ''};
    state.name = record.full_name || 'member';
    render();
    showRecord();
  } catch {
    if (request !== generation) return;
    feedback.textContent = 'Your profile could not be loaded. Please retry.';
    edit.textContent = 'Retry';
  } finally {
    if (request === generation) edit.disabled = false;
  }
}
function portrait(photo) {
  draftPhoto = photo;
  const box = $('#portrait');
  box.textContent = (field('full_name').value.trim()[0] || 'M').toUpperCase();
  if (photo?.startsWith('data:image/jpeg;base64,')) {
    const image = new Image();
    image.alt = 'Profile photo';
    image.src = photo;
    box.replaceChildren(image);
  }
  $('#removePhoto').hidden = !photo;
}
function showRecord(editing = false) {
  for (const key of columns) field(key).value = record?.[key] || '';
  $('#accountEmail').value = currentUser.email;
  $('#photoFile').value = '';
  portrait(record?.photo);
  fields.disabled = $('#photoTools').hidden = save.hidden = cancel.hidden = !editing;
  save.disabled = cancel.disabled = false;
  edit.hidden = editing;
  edit.textContent = 'Edit profile';
  feedback.textContent = editing ? 'Your email is managed through sign-in. Other details are optional except your name.' : '';
  if (editing) {
    const now = new Date();
    const today = new Date(now - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
    field('birth_date').max = field('membership_date').max = today;
    field('full_name').focus();
  }
}
$('#myProfile').onclick = () => {
  if (!currentUser) return;
  showRecord();
  panel.showModal();
  if (!record) loadProfile(currentUser.id);
};
edit.onclick = () => record ? showRecord(true) : loadProfile(currentUser.id);
cancel.onclick = () => showRecord();
$('#closeMember').onclick = () => panel.close();
panel.oncancel = event => { if (writing) event.preventDefault(); };
panel.onclose = () => { if (record && !panel.open) showRecord(); };
$('#removePhoto').onclick = () => { $('#photoFile').value = ''; portrait(null); };
$('#photoFile').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  const active = () => panel.open && $('#photoFile').files[0] === file;
  save.disabled = true;
  feedback.textContent = 'Preparing photo…';
  try {
    if (file.size > 5242880 || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error();
    const bitmap = await createImageBitmap(file);
    const size = Math.min(bitmap.width,bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(size,320);
    canvas.getContext('2d').drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,canvas.width,canvas.height);
    bitmap.close();
    if (!active()) return;
    portrait(canvas.toDataURL('image/jpeg',0.8));
    feedback.textContent = '';
  } catch {
    if (active()) feedback.textContent = 'Choose a valid JPEG, PNG or WebP file up to 5 MB.';
  } finally {
    if (active()) { save.disabled = false; $('#photoFile').value = ''; }
  }
};
$('#memberForm').onsubmit = async event => {
  event.preventDefault();
  if (!currentUser || writing || fields.disabled || save.disabled) return;
  const row = {user_id:currentUser.id,photo:draftPhoto || null};
  for (const key of columns) row[key] = field(key).value.trim() || null;
  if (row.birth_date && row.membership_date && row.membership_date < row.birth_date) {
    feedback.textContent = 'Membership date cannot be before birth.';
    return;
  }
  const request = ++generation;
  writing = fields.disabled = save.disabled = cancel.disabled = $('#closeMember').disabled = true;
  feedback.textContent = 'Saving…';
  try {
    const {data,error} = await client.from('church_connect_profiles').upsert(row).select().single();
    if (request !== generation) return;
    if (error) throw error;
    record = data;
    state.name = data.full_name;
    render();
    showRecord();
    feedback.textContent = 'Profile saved.';
  } catch {
    if (request !== generation) return;
    fields.disabled = false;
    feedback.textContent = 'Could not save. Check your details and connection, then try again.';
  } finally {
    if (request === generation) writing = save.disabled = cancel.disabled = $('#closeMember').disabled = false;
  }
};
function displayUser(user) {
  const changed = currentUser?.id !== user?.id;
  if (changed) clearProfile();
  currentUser = user;
  $('#myProfile').hidden = !user;
  const metadata = user?.user_metadata;
  state.name = user ? record?.full_name || metadata?.full_name || 'member' : '';
  state.saved = Array.isArray(metadata?.activities) ? metadata.activities : [];
  render();
  if (changed && user) setTimeout(() => {
    if (currentUser?.id === user.id && !record && !panel.open) loadProfile(user.id);
  },0);
}
async function toggleActivity(title) {
  if (!currentUser) return location.assign('index.html?account=login');
  if (saving) return;
  saving = true;
  statusLine.textContent = 'Saving…';
  try {
    const activities = state.saved.includes(title)
      ? state.saved.filter(item => item !== title) : [...state.saved,title];
    const {error} = await auth.updateUser({data:{activities}});
    if (error) throw error;
    statusLine.textContent = '';
  } catch {
    statusLine.textContent = 'Unable to save your activities. Please try again.';
  } finally { saving = false; }
}
$('#profile').onclick = async () => {
  if (!currentUser) return location.assign('index.html?account=join');
  const {error} = await auth.signOut({scope:'local'});
  if (error) statusLine.textContent = 'Unable to log out. Please try again.';
  else location.replace('index.html');
};
render();
auth.onAuthStateChange((event,session) => displayUser(session?.user));
// Refresh preferences changed on another device.
auth.getSession().then(async ({data:{session}}) => {
  if (!session) return;
  const {data:{user}} = await auth.getUser();
  if (user && currentUser?.id === user.id) displayUser(user);
});
