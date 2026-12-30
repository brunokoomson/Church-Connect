const callback = new URLSearchParams(location.hash.slice(1));
const authError = callback.has('error') || new URLSearchParams(location.search).has('error');
const recovering = callback.get('type') === 'recovery';
const client = supabase.createClient(churchConnectConfig.url, churchConnectConfig.publishableKey);
const auth = client.auth;
// Preserve device-only inbox choices across the rename on the same origin.
try {
  for(const key of Object.keys(localStorage)){
    if(!/^msci\.alerts\.v1\.[0-9a-f-]{36}$/.test(key))continue;
    const next=key.replace(/^msci\./,'church-connect.');
    if(localStorage.getItem(next)===null)localStorage.setItem(next,localStorage.getItem(key));
    localStorage.removeItem(key);
  }
}catch{}
const returnUrl = new URL('index.html', location.href).href;
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
