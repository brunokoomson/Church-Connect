let currentUser, saving = false;
const statusLine = $('#status');
function displayUser(user) {
  currentUser = user;
  const metadata = user?.user_metadata;
  state.name = user ? metadata?.full_name || 'member' : '';
  state.saved = Array.isArray(metadata?.activities) ? metadata.activities : [];
  render();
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
