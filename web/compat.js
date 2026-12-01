(() => {
  const state={user:null,active:null};
  window.PaxtaState=state;

  function syncUser(){
    let user=null;
    try{user=JSON.parse(localStorage.getItem('dropgram-user')||'null')}catch(_){ }
    state.user=user;
  }

  if(typeof window.openChat==='function'){
    const originalOpenChat=window.openChat;
    window.openChat=function(user){state.active={...user,group:false};syncUser();return originalOpenChat(user)};
  }
  if(typeof window.openGroup==='function'){
    const originalOpenGroup=window.openGroup;
    window.openGroup=function(group){state.active={...group,group:true};syncUser();return originalOpenGroup(group)};
  }
  if(typeof window.showApp==='function'){
    const originalShowApp=window.showApp;
    window.showApp=function(user){syncUser();const result=originalShowApp(user);syncUser();return result};
  }
  if(typeof window.showAuth==='function'){
    const originalShowAuth=window.showAuth;
    window.showAuth=function(){state.user=null;state.active=null;return originalShowAuth()};
  }
  syncUser();
})();
