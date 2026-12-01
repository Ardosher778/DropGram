(() => {
  window.addEventListener('DOMContentLoaded',()=>{
    const saved=JSON.parse(localStorage.getItem('dropgram-user')||'null');
    const auth=document.getElementById('auth');
    const messenger=document.getElementById('messenger');
    if(!saved?.token){
      auth?.classList.remove('hidden');
      messenger?.classList.add('hidden');
      return;
    }
    Promise.resolve(window.request('/extra/state'))
      .then(()=>{auth?.classList.add('hidden');messenger?.classList.remove('hidden');})
      .catch(()=>{
        localStorage.removeItem('dropgram-user');
        auth?.classList.remove('hidden');
        messenger?.classList.add('hidden');
      });
  });
})();
