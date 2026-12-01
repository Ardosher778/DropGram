// Overrides the same-origin helpers from app.js so GitHub Pages can use the Render API.
window.DROPGRAM_API_URL = window.DROPGRAM_API_URL || 'https://dropgram.onrender.com';
window.apiUrl = function(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(String(path).replace(/^\//, ''), window.DROPGRAM_API_URL.replace(/\/$/, '') + '/').toString();
};
window.request = async function(path, options = {}) {
  const headers = new Headers(options.headers || {});
  try { const saved = JSON.parse(localStorage.getItem('dropgram-user') || 'null'); if (saved?.token) headers.set('Authorization', `Bearer ${saved.token}`); } catch (_) {}
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type','application/json');
  const response = await fetch(window.apiUrl(path), {...options,headers});
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(data.detail || `Xatolik (${response.status})`);
  return data;
};
window.DropGramSettings = {
  open() {
    let panel=document.getElementById('dropgram-settings');
    if(!panel){
      panel=document.createElement('section'); panel.id='dropgram-settings'; panel.className='dg-settings modal';
      panel.innerHTML=`<div class="modal-card dg-settings-card"><button class="modal-close" data-close>×</button><h2>Sozlamalar</h2><label>Til<select id="dg-language"><option value="uz">O‘zbekcha</option><option value="ru">Русский</option><option value="en">English</option></select></label><label>Mavzu<select id="dg-theme"><option value="light">Yorug‘</option><option value="dark">Qorong‘i</option><option value="auto">Avto</option></select></label><button id="dg-save" class="primary">Saqlash</button><p>Versiya 0.3 · <a href="https://github.com/Ardosher778/DropGram/commits/main" target="_blank" rel="noopener">Nima yangi</a></p><p class="hint">Yulduz/Premium xaridlari, Telegram bot bog‘lash va to‘lovlar hozircha qo‘llab-quvvatlanmaydi.</p></div>`;
      document.body.appendChild(panel);
      panel.querySelector('[data-close]').onclick=()=>panel.remove();
      panel.querySelector('#dg-save').onclick=async()=>{try{const language=panel.querySelector('#dg-language').value,theme=panel.querySelector('#dg-theme').value;await window.request('/extra/preferences',{method:'POST',body:JSON.stringify({language,theme})});localStorage.setItem('dg-theme',theme);document.documentElement.dataset.theme=theme==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):theme;document.documentElement.lang=language;window.showToast?.('Saqlandi');}catch(e){window.showToast?.(e.message)}};
    } else panel.classList.add('open');
  }
};
window.addEventListener('DOMContentLoaded',()=>{
  const savedTheme=localStorage.getItem('dg-theme'); if(savedTheme)document.documentElement.dataset.theme=savedTheme==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):savedTheme;
  const button=document.getElementById('dg-settings-button'); if(button)button.onclick=()=>window.DropGramSettings.open();
});
