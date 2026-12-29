const callback = new URLSearchParams(location.hash.slice(1));
const authError = callback.has('error') || new URLSearchParams(location.search).has('error');
const recovering = callback.get('type') === 'recovery';
const client = supabase.createClient(msciConfig.url, msciConfig.publishableKey);
const auth = client.auth;
const returnUrl = new URL('index.html', location.href).href;
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
