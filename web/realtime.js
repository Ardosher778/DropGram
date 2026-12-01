(() => {
  let socket=null;
  let reconnectTimer=null;
  let pollTimer=null;

  function wsUrl(){
    const user=window.PaxtaState?.user;
    if(!user?.token)return null;
    const base=(window.DROPGRAM_API_URL||window.location.origin).replace(/^http/,'ws').replace(/\/$/,'');
    return `${base}/ws?token=${encodeURIComponent(user.token)}`;
  }

  function refreshIncoming(){
    if(!window.PaxtaState?.user)return;
    if(typeof window.refreshChats==='function')window.refreshChats().catch?.(()=>{});
    if(window.PaxtaState.active?.group&&typeof window.openGroup==='function'){
      window.openGroup(window.PaxtaState.active).catch?.(()=>{});
    } else if(window.PaxtaState.active&&!window.PaxtaState.active.group&&typeof window.loadMessages==='function'){
      window.loadMessages(window.PaxtaState.active.id).catch?.(()=>{});
    }
  }

  function connect(){
    const url=wsUrl();
    if(!url)return;
    if(socket&&(socket.readyState===0||socket.readyState===1))return;
    try{socket=new WebSocket(url)}catch(_){schedule();return}
    socket.onmessage=event=>{try{const p=JSON.parse(event.data);if(['msg','group_msg','msg_edit','msg_delete','read'].includes(p.type))refreshIncoming()}catch(_){}};
    socket.onclose=()=>schedule();
  }
  function schedule(){clearTimeout(reconnectTimer);reconnectTimer=setTimeout(connect,2000)}
  function start(){connect();clearInterval(pollTimer);pollTimer=setInterval(()=>{if(!document.hidden)refreshIncoming()},2000)}

  window.addEventListener('focus',()=>{start();refreshIncoming()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)start()});
  setInterval(()=>{const saved=localStorage.getItem('dropgram-user');if(saved)start();},1000);
})();
