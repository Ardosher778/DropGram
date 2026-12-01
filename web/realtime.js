(() => {
  let socket=null;
  let reconnectTimer=null;

  function wsUrl(){
    const base=(window.DROPGRAM_API_URL||window.location.origin).replace(/^http/,'ws').replace(/\/$/,'');
    return `${base}/ws?token=${encodeURIComponent(window.PaxtaState?.user?.token||'')}`;
  }

  function refreshIncoming(){
    if(!window.PaxtaState?.user)return;
    if(typeof window.renderChats==='function')window.renderChats();
    if(typeof window.loadMessages==='function'&&window.PaxtaState.active&&!window.PaxtaState.active.group){window.loadMessages(window.PaxtaState.active.id).catch?.(()=>{});}
    if(typeof window.openGroup==='function'&&window.PaxtaState.active?.group){window.openGroup(window.PaxtaState.active).catch?.(()=>{});}
  }

  function connect(){
    const state=window.PaxtaState;
    if(!state?.user?.token)return;
    if(socket&&(socket.readyState===0||socket.readyState===1))return;
    try{socket=new WebSocket(wsUrl());}catch(_){schedule();return;}
    socket.onmessage=event=>{try{const payload=JSON.parse(event.data);if(['msg','group_msg','msg_edit','msg_delete','read'].includes(payload.type))refreshIncoming();}catch(_){}};
    socket.onclose=()=>schedule();
    socket.onerror=()=>{try{socket.close()}catch(_){}};
  }

  function schedule(){clearTimeout(reconnectTimer);reconnectTimer=setTimeout(connect,2500);}

  const originalShowApp=window.showApp;
  if(typeof originalShowApp==='function'){
    window.showApp=function(user){originalShowApp(user);connect();};
  }

  const originalShowAuth=window.showAuth;
  if(typeof originalShowAuth==='function'){
    window.showAuth=function(){clearTimeout(reconnectTimer);try{socket?.close()}catch(_){ }socket=null;originalShowAuth();};
  }

  window.addEventListener('focus',()=>{connect();refreshIncoming();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){connect();refreshIncoming();}});

  if(window.PaxtaState?.user?.token)connect();
})();
