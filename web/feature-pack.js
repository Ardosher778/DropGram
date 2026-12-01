(() => {
  const VERSION='0.3.0';
  const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function decorate(html){
    return html.replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/(^|\s)\*([^*\n]+)\*(?=\s|$)/g,'$1<em>$2</em>').replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  }
  const oldMessage=window.messageHtml;
  if(typeof oldMessage==='function')window.messageHtml=function(m){return decorate(oldMessage(m));};
  function addComposerTools(){
    const form=document.getElementById('send-form'); if(!form||form.dataset.dgTools)return;
    form.dataset.dgTools='1';
    const input=form.querySelector('#message-text'); if(!input)return;
    const bar=document.createElement('div');bar.className='dg-compose-tools';bar.innerHTML='<button type="button" data-wrap="**">B</button><button type="button" data-wrap="*"><i>I</i></button><button type="button" data-wrap="`">{ }</button><button type="button" data-emoji>😊</button><button type="button" data-save-note>Saqlanganlarga</button>';
    form.insertBefore(bar,form.firstChild);
    bar.querySelectorAll('[data-wrap]').forEach(btn=>btn.onclick=()=>{const mark=btn.dataset.wrap,a=input.selectionStart,b=input.selectionEnd,text=input.value.slice(a,b)||'matn';input.setRangeText(mark+text+mark,a,b,'select');input.focus();});
    bar.querySelector('[data-emoji]').onclick=()=>{let picker=form.querySelector('.dg-emoji-picker');if(picker){picker.remove();return;}picker=document.createElement('div');picker.className='dg-emoji-picker';picker.innerHTML='😀 😃 😄 😁 😍 🥰 😂 🙂 😉 😊 👍 ❤️ 🔥 🎉'.split(' ').map(e=>`<button type="button">${e}</button>`).join('');picker.querySelectorAll('button').forEach(b=>b.onclick=()=>{input.setRangeText(b.textContent,input.selectionStart,input.selectionEnd,'end');input.focus();picker.remove();});bar.after(picker);};
    bar.querySelector('[data-save-note]').onclick=async()=>{const text=input.value.trim();if(!text)return window.showToast?.('Avval matn yozing');try{await window.request('/extra/saved',{method:'POST',body:JSON.stringify({text})});window.showToast?.('Saqlangan xabarlarga qo‘shildi');}catch(e){window.showToast?.(e.message)}};
  }
  const watcher=new MutationObserver(addComposerTools);watcher.observe(document.body,{childList:true,subtree:true});addComposerTools();
  document.addEventListener('DOMContentLoaded',()=>{
    const target=document.getElementById('messenger');if(!target)return;
    if(!localStorage.getItem('dg-version')||localStorage.getItem('dg-version')!==VERSION){const banner=document.createElement('button');banner.className='dg-update';banner.innerHTML='Yangi versiya mavjud · Yangilash';banner.onclick=()=>{localStorage.setItem('dg-version',VERSION);location.reload();};target.prepend(banner);}
    document.getElementById('dg-saved-button')?.addEventListener('click',async()=>{try{const {notes=[]}=await window.request('/extra/saved');const panel=document.getElementById('dg-saved-panel');panel.innerHTML='<h3>Saqlangan xabarlar</h3>'+notes.map(n=>`<article>${esc(n.text)}<small>${new Date(n.created_at*1000).toLocaleString()}</small></article>`).join('')+'<button data-close>Yopish</button>';panel.classList.add('open');panel.querySelector('[data-close]').onclick=()=>panel.classList.remove('open');}catch(e){window.showToast?.(e.message)}});
  });
})();
