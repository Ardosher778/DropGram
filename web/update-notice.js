(() => {
  let waitingWorker=null;
  let banner=null;

  function createBanner(){
    if(banner)return banner;
    banner=document.createElement('div');
    banner.id='paxtagram-update-banner';
    banner.innerHTML='<span>Yangi yangilanish mavjud</span><button type="button">Yangilash</button><button type="button" class="later" aria-label="Yopish">×</button>';
    banner.querySelector('button:not(.later)').onclick=()=>{
      if(waitingWorker)waitingWorker.postMessage({type:'SKIP_WAITING'});
      else location.reload();
    };
    banner.querySelector('.later').onclick=()=>banner.remove();
    document.body.appendChild(banner);
    return banner;
  }

  async function register(){
    if(!('serviceWorker' in navigator))return;
    const registration=await navigator.serviceWorker.register('./sw.js',{scope:'./'});
    const check=()=>registration.update().catch(()=>{});
    registration.addEventListener('updatefound',()=>{
      const worker=registration.installing;
      worker?.addEventListener('statechange',()=>{
        if(worker.state==='installed'&&navigator.serviceWorker.controller){waitingWorker=worker;createBanner();}
      });
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
    window.addEventListener('focus',check);
  }

  navigator.serviceWorker?.addEventListener('controllerchange',()=>{
    if(sessionStorage.getItem('paxtagram-auto-reload')==='1')return;
    sessionStorage.setItem('paxtagram-auto-reload','1');
    location.reload();
  });

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',register);else register();
})();
