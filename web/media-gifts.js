// Media and profile enhancements for the browser client.
(() => {
  const PACK='0.4.0';
  const videos=[];
  const queued=[];
  let recordingAudio=false;

  function audioQueue(audio){
    if(!audio.dataset.queue)audio.dataset.queue='1';
    audio.addEventListener('ended',()=>{const next=queued.find(a=>a!==audio&&!a.ended);if(next){next.play().catch(()=>{});next.scrollIntoView({block:'nearest',behavior:'smooth'});}});
  }

  function voiceRecorderButton(){
    const form=document.getElementById('send-form'); if(!form||document.getElementById('dg-record-voice'))return;
    const button=document.createElement('button');button.type='button';button.id='dg-record-voice';button.className='dg-record-voice';button.textContent='🎙';button.title='Ovozli xabar';
    form.appendChild(button);
    button.onclick=async()=>{
      if(recordingAudio){window.showToast?.('Ovoz yozish to‘xtatildi');recordingAudio=false;return;}
      if(!navigator.mediaDevices?.getUserMedia)return window.showToast?.('Brauzer mikrofonni qo‘llab-quvvatlamaydi');
      try{
        const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
        const recorder=new MediaRecorder(stream);const chunks=[];recordingAudio=true;
        recorder.ondataavailable=e=>chunks.push(e.data);
        recorder.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());const file=new File(chunks,'voice.webm',{type:recorder.mimeType||'audio/webm'});const fd=new FormData();fd.append('file',file);try{const uploaded=await window.request('/upload',{method:'POST',body:fd});await window.request('/send',{method:'POST',body:JSON.stringify({to:window.state?.active?.id,text:'',media_url:uploaded.url})});window.showToast?.('Ovozli xabar yuborildi');}catch(e){window.showToast?.(e.message)}};
        recorder.start();window.showToast?.('Yozish boshlandi — qayta bosib to‘xtating');button.onclick=()=>{if(recorder.state!=='inactive')recorder.stop();recordingAudio=false;};
      }catch(e){window.showToast?.('Mikrofon ruxsatini tekshirib qayta urinib ko‘ring');}
    };
  }

  function giftPanel(){
    let panel=document.getElementById('dg-gifts-panel');if(!panel){panel=document.createElement('section');panel.id='dg-gifts-panel';panel.className='dg-gifts-panel';panel.innerHTML='<div class="dg-gifts-card"><button class="modal-close" data-close>×</button><h2>Sovg‘alar do‘koni</h2><div id="dg-gift-list" class="dg-gift-list"></div><h3>Olgan sovg‘alar</h3><div id="dg-my-gifts" class="dg-gift-list"></div></div>';document.body.appendChild(panel);panel.querySelector('[data-close]').onclick=()=>panel.remove();}
    panel.style.display='flex';
    Promise.all([window.request('/extra/gifts/catalog'),window.request('/extra/gifts')]).then(([catalog,my])=>{panel.querySelector('#dg-gift-list').innerHTML=catalog.gifts.map(g=>`<button data-buy="${g.id}" ${g.remaining<1?'disabled':''}><b>${g.emoji} ${g.name}</b><small>${g.star_cost} ⭐ · ${g.remaining} ta qoldi</small></button>`).join('');panel.querySelector('#dg-my-gifts').innerHTML=(my.gifts||[]).map(g=>`<article><b>${g.emoji} ${g.name}</b><small>@${g.sender_username} · ${g.transaction_id}</small></article>`).join('')||'<p>Hozircha sovg‘a yo‘q</p>';panel.querySelectorAll('[data-buy]').forEach(b=>b.onclick=async()=>{const receiver=window.state?.active?.id;if(!receiver)return window.showToast?.('Avval chatni tanlang');try{await window.request('/extra/gifts',{method:'POST',body:JSON.stringify({receiver_id:receiver,gift_id:Number(b.dataset.buy)})});window.showToast?.('Sovg‘a yuborildi');giftPanel();}catch(e){window.showToast?.(e.message)}});}).catch(e=>window.showToast?.(e.message));
  }

  function bindMedia(){
    document.querySelectorAll('audio').forEach(a=>audioQueue(a));
    document.querySelectorAll('video').forEach(v=>{if(v.dataset.dgReady)return;v.dataset.dgReady='1';v.className += ' dg-video';videos.push(v);let startScale=1,vScale=1;v.addEventListener('touchmove',e=>{if(e.touches.length===2){const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);vScale=Math.max(1,Math.min(3,d/170));v.style.transform=`scale(${vScale})`;}});});
  }

  function addGiftButton(){
    const form=document.getElementById('send-form');if(!form||document.getElementById('dg-gift-button'))return;
    const b=document.createElement('button');b.type='button';b.id='dg-gift-button';b.className='dg-gift-button';b.textContent='🎁';b.title='Sovg‘alar';b.onclick=giftPanel;form.appendChild(b);
  }

  document.addEventListener('DOMContentLoaded',()=>{
    const watcher=new MutationObserver(()=>{bindMedia();voiceRecorderButton();addGiftButton();});watcher.observe(document.body,{childList:true,subtree:true});bindMedia();voiceRecorderButton();addGiftButton();
  });
})();
