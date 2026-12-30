(() => {
  const byId=id=>document.getElementById(id);
  const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const box=byId('installBox'), install=byId('installApp'), hint=byId('installHint');
  if(!isSecureContext||!('serviceWorker' in navigator))return;
  let promptEvent;
  if(box&&!standalone){
    box.hidden=false;
    const instructions=apple?'In Safari, tap Share → Add to Home Screen. Turn on Open as Web App if shown, then tap Add.':'Open the browser menu and choose Install app or Add to Home screen. On iPhone use Safari → Share → Add to Home Screen.';
    if(apple){hint.textContent=instructions;install.hidden=true}
    window.addEventListener('beforeinstallprompt',event=>{
      event.preventDefault();promptEvent=event;install.hidden=false;
    });
    install.onclick=async()=>{
      if(!promptEvent){hint.textContent=instructions;install.hidden=true;return}
      const event=promptEvent;promptEvent=null;
      await event.prompt();
      if((await event.userChoice).outcome==='accepted')box.hidden=true;
    };
    window.addEventListener('appinstalled',()=>box.hidden=true);
  }
  const ready=navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
    .then(()=>navigator.serviceWorker.ready).catch(()=>{
      if(hint)hint.textContent='Offline reading is unavailable. Reload when connected.';
      return null;
    });
  const pane=byId('pushBox'),note=byId('pushNote'),toggle=byId('pushToggle'),test=byId('pushTest');
  let account,reg,sub,key;
  async function rpc(action,device){
    const {data,error}=await client.rpc('church_connect_device',{action,device:device?.toJSON()||null});
    if(error)throw Error(error.code);
    return data;
  }
  auth.onAuthStateChange((event,session)=>{
    account=session?.user.id;
    if(pane){pane.open=false;pane.hidden=!account}
    if(event==='SIGNED_OUT')ready.then(async r=>{
      const device=await r?.pushManager?.getSubscription();
      if(device)await device.unsubscribe();
    }).catch(()=>{});
  });
  if(!pane)return;
  function status(text,action='',enabled=false){
    note.textContent=text;toggle.hidden=!action;toggle.textContent=action;
    test.hidden=!enabled;
  }
  async function inspect(){
    status('Checking this device…');
    if(apple&&!standalone)return status('Add Church Connect to your Home Screen in Safari and open it from the icon to enable push.');
    if(!('PushManager' in window)||!('Notification' in window))return status('This browser does not support push here. Try Chrome on Android or the installed app on iPhone.');
    if(Notification.permission==='denied')return status('Notifications are blocked. Allow Church Connect notifications in your device or browser settings and reopen this panel.');
    try{
      reg=await ready;
      if(!reg?.pushManager)throw Error();
      sub=await reg.pushManager.getSubscription();
      const result=await rpc('status',sub);
      if(!result?.key)return status('Push setup is pending. In-app notifications are still available.');
      key=Uint8Array.from(atob(result.key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
      if(result.enabled)status('Push is on. Your saved categories and reminder time apply. Signing out turns push off here.','Turn off push',true);
      else status('Get alerts for your saved preferences even when Church Connect is closed. Your device may show alerts on the lock screen.','Enable push');
    }catch(e){status(e.message==='PGRST202'?'Push setup is pending. In-app notifications are still available.':'Unable to check push. Close this panel and retry when connected.')}
  }
  pane.ontoggle=()=>{if(pane.open)inspect()};
  toggle.onclick=async()=>{
    toggle.disabled=true;
    const owner=account;
    try{
      if(!test.hidden){
        await rpc('remove',sub);
        await sub.unsubscribe();
      }else{
        if(await Notification.requestPermission()!=='granted')return inspect();
        if(sub)await sub.unsubscribe();
        sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
        if(account!==owner){await sub.unsubscribe();return}
        await rpc('enable',sub);
      }
      await inspect();
    }catch{note.textContent='Could not change push settings. Check permissions and your connection, then retry.'}
    finally{toggle.disabled=false}
  };
  test.onclick=async()=>{
    test.disabled=true;
    try{await rpc('test',sub);note.textContent='Test requested. Allow up to two minutes for delivery.'}
    catch{note.textContent='Could not request a test. Wait a minute and try again.'}
    finally{test.disabled=false}
  };
})();
