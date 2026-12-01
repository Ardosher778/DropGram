const $ = (id) => document.getElementById(id);
const state = { user: null, chats: [], results: [], active: null, messages: [], timer: null, query: '', deferredInstall: null };
const auth = $('auth'), app = $('messenger');

function apiUrl(path) { return new URL(path, location.origin).toString(); }
async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.user?.token) headers.set('Authorization', `Bearer ${state.user.token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(apiUrl(path), { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || `Xatolik (${response.status})`);
  return data;
}
function escapeHtml(value = '') { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function fullName(user) { return `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username || 'Foydalanuvchi'; }
function avatar(user, size = '') { const name = escapeHtml(fullName(user).slice(0,1).toUpperCase()); return user.avatar_url ? `<img class="avatar ${size}" src="${escapeHtml(apiUrl(user.avatar_url))}" alt="">` : `<span class="avatar ${size}">${name}</span>`; }
function showToast(message) { const el=$('toast'); el.textContent=message; el.classList.remove('hidden'); setTimeout(()=>el.classList.add('hidden'),2800); }
function showApp(user) { state.user=user; localStorage.setItem('dropgram-user', JSON.stringify(user)); auth.classList.add('hidden'); app.classList.remove('hidden'); $('me-label').textContent='@'+user.username; renderChats(); refreshChats(); clearInterval(state.timer); state.timer=setInterval(()=>{refreshChats(); if(state.active) loadMessages(state.active.id);},4000); }
function showAuth() { state.user=null; localStorage.removeItem('dropgram-user'); app.classList.add('hidden'); auth.classList.remove('hidden'); }

$('auth-form').addEventListener('submit', async (event) => {
  event.preventDefault(); const error=$('auth-error'); error.textContent='';
  const phone=$('phone').value.replace(/\D/g,'');
  try {
    const result=await request('/check',{method:'POST',body:JSON.stringify({phone})});
    if(result.exists) { showApp(result.user); return; }
    $('register-fields').classList.remove('hidden'); $('auth-note').textContent='Bu raqam uchun akkaunt yo‘q. Ism, familya va username kiriting.';
    if(!$('first').value.trim() || !$('last').value.trim() || !$('username').value.trim()) { $('auth-submit').textContent='Akkaunt ochish'; return; }
    const created=await request('/register',{method:'POST',body:JSON.stringify({phone,first_name:$('first').value.trim(),last_name:$('last').value.trim(),username:$('username').value.trim()})});
    showApp(created.user);
  } catch(e) { error.textContent=e.message; }
});

async function refreshChats() {
  if(!state.user) return;
  try { const data=await request('/chats'); state.chats=data.chats||[]; if(!state.query) renderChats(); } catch(e) { if(e.message.includes('401')) showAuth(); }
}
function renderChats() {
  const items=state.query ? state.results.map(u=>({user:u,text:'@'+u.username,ts:0,search:true})) : state.chats;
  $('list-title').textContent=state.query?'Qidiruv natijalari':'Chatlar';
  $('chat-list').innerHTML=items.map(c=>`<button class="chat-item ${state.active?.id===c.user.id?'selected':''}" data-id="${c.user.id}">${avatar(c.user)}<span class="chat-copy"><strong>${escapeHtml(fullName(c.user))}</strong><small>${escapeHtml(c.user.status || c.text || '@'+c.user.username)}</small></span></button>`).join('') || `<div class="list-empty">${state.query?'Hech kim topilmadi':'Hozircha chat yo‘q'}</div>`;
  $('chat-list').querySelectorAll('[data-id]').forEach(button=>button.addEventListener('click',()=>{const id=Number(button.dataset.id);const c=[...state.chats,...state.results.map(user=>({user}))].find(x=>x.user.id===id);if(c)openChat(c.user);}));
}
let searchTimeout;
$('search').addEventListener('input',()=>{clearTimeout(searchTimeout);searchTimeout=setTimeout(async()=>{state.query=$('search').value.trim();if(!state.query){state.results=[];renderChats();return;}try{const d=await request('/search?q='+encodeURIComponent(state.query));state.results=d.users||[];renderChats();}catch(e){showToast(e.message);}},250);});

async function openChat(user) { state.active=user; state.messages=[]; renderChats(); renderConversation(); await loadMessages(user.id); }
async function loadMessages(id) {
  if(!state.user || state.active?.id!==id) return;
  try { const d=await request(`/messages/${id}`); state.messages=d.messages||[]; renderConversation();
    for(const m of state.messages) if(m.receiver_id===state.user.id && !m.read_at) request(`/messages/${m.id}/read`,{method:'POST'}).catch(()=>{});
  } catch(e) { showToast(e.message); }
}
function renderConversation() {
  const panel=$('conversation'); if(!state.active){panel.className='conversation empty-state';panel.innerHTML='<div class="welcome"><div class="brand-mark large">D</div><h2>DropGram’ga xush kelibsiz</h2><p>Chap tomondan suhbat tanlang yoki odam qidiring.</p></div>';return;}
  panel.className='conversation';
  panel.innerHTML=`<header class="conversation-head">${avatar(state.active)}<div><strong>${escapeHtml(fullName(state.active))}</strong><small>${escapeHtml(state.active.status||'@'+state.active.username)}</small></div><button id="chat-menu" class="icon-btn" title="Amallar">⋮</button></header>
  <div id="messages" class="messages">${state.messages.map(m=>messageHtml(m)).join('')}</div>
  <form id="send-form" class="composer"><label class="attach-btn" title="Rasm, video yoki fayl">＋<input id="attachment" type="file" accept="image/*,video/mp4,audio/*,.pdf" hidden></label><textarea id="message-text" rows="1" placeholder="Xabar yozing…"></textarea><button class="send-btn" type="submit" aria-label="Yuborish">➤</button></form>`;
  const messages=$('messages'); if(messages) messages.scrollTop=messages.scrollHeight;
  $('send-form').addEventListener('submit',sendMessage);
  $('attachment').addEventListener('change',uploadAttachment);
  $('chat-menu').addEventListener('click',chatActions);
  messages.querySelectorAll('[data-msg-actions]').forEach(el=>el.addEventListener('click',()=>messageActions(Number(el.dataset.msgActions))));
}
function messageHtml(m) {
  const mine=m.sender_id===state.user.id; const media=m.media_url?`<a target="_blank" rel="noopener" href="${escapeHtml(apiUrl(m.media_url))}">📎 Media faylni ochish</a>`:'';
  const read=mine?(m.read_at?' · ✓✓':' · ✓'):'';
  return `<article class="bubble ${mine?'mine':''}"><div>${m.deleted?'Xabar o‘chirildi':escapeHtml(m.text||'')}${media}</div><small>${new Date(m.ts*1000).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}${m.edited_at?' · tahrirlangan':''}${read}</small>${mine&&!m.deleted?`<button class="msg-more" data-msg-actions="${m.id}" aria-label="Xabar amallari">···</button>`:''}</article>`;
}
async function sendMessage(event) {
  event.preventDefault(); const input=$('message-text'), text=input.value.trim(); if(!text)return;
  try { const d=await request('/send',{method:'POST',body:JSON.stringify({to:state.active.id,text})}); state.messages.push(d.message); renderConversation(); refreshChats(); } catch(e){showToast(e.message);}
}
async function uploadAttachment(event) {
  const file=event.target.files?.[0]; if(!file)return;
  try { const form=new FormData();form.append('file',file);const uploaded=await request('/upload',{method:'POST',body:form});await request('/send',{method:'POST',body:JSON.stringify({to:state.active.id,text:'',media_url:uploaded.url})});await loadMessages(state.active.id);showToast('Fayl yuborildi'); } catch(e){showToast(e.message);} event.target.value='';
}
async function messageActions(id) {
  const choice=prompt('Amalni tanlang: edit — tahrirlash, delete — o‘chirish, forward — yo‘naltirish'); if(!choice)return;
  try {
    if(choice==='edit'){const m=state.messages.find(x=>x.id===id);const text=prompt('Yangi matn',m?.text||'');if(text)await request(`/messages/${id}`,{method:'PATCH',body:JSON.stringify({text})});}
    else if(choice==='delete') await request(`/messages/${id}`,{method:'DELETE'});
    else if(choice==='forward'){const to=Number(prompt('Qabul qiluvchining DropGram ID raqami'));if(to)await request(`/messages/${id}/forward/${to}`,{method:'POST'});}
    await loadMessages(state.active.id);
  }catch(e){showToast(e.message);}
}
async function chatActions() { const action=prompt('Amal: block — bloklash, report — shikoyat');if(!action)return;try{if(action==='block')await request(`/blocks/${state.active.id}`,{method:'POST'});else if(action==='report'){const reason=prompt('Shikoyat sababi');if(reason)await request('/reports',{method:'POST',body:JSON.stringify({user_id:state.active.id,reason})});}showToast('Bajarildi');}catch(e){showToast(e.message);} }

$('new-group').addEventListener('click',async()=>{const title=prompt('Guruh yoki kanal nomi');if(!title)return;const kind=confirm('Kanal yaratilsinmi? OK — kanal, Cancel — guruh')?'channel':'group';try{const g=await request('/groups',{method:'POST',body:JSON.stringify({title,kind})});showToast(`${kind==='channel'?'Kanal':'Guruh'} yaratildi (ID: ${g.id})`);}catch(e){showToast(e.message);}});
$('profile-button').addEventListener('click',()=>{const p=$('profile-panel');p.classList.remove('hidden');$('profile-first').value=state.user.first_name||'';$('profile-last').value=state.user.last_name||'';$('profile-status').value=state.user.status||'';$('profile-private').checked=!!state.user.is_private;});
$('profile-close').addEventListener('click',()=>$('profile-panel').classList.add('hidden'));
$('profile-save').addEventListener('click',async()=>{const error=$('profile-error');error.textContent='';try{let avatar_url=state.user.avatar_url;const file=$('profile-avatar').files[0];if(file){const form=new FormData();form.append('file',file);avatar_url=(await request('/upload',{method:'POST',body:form})).url;}const d=await request('/profile',{method:'PATCH',body:JSON.stringify({first_name:$('profile-first').value,last_name:$('profile-last').value,status:$('profile-status').value,is_private:$('profile-private').checked,avatar_url})});state.user=d.user;localStorage.setItem('dropgram-user',JSON.stringify(state.user));$('me-label').textContent='@'+state.user.username;$('profile-panel').classList.add('hidden');showToast('Profil saqlandi');}catch(e){error.textContent=e.message;}});
$('logout').addEventListener('click',showAuth);

window.addEventListener('beforeinstallprompt',(event)=>{event.preventDefault();state.deferredInstall=event;$('install-button').classList.remove('hidden');$('web-install').classList.remove('hidden');});
async function installApp(){if(state.deferredInstall){state.deferredInstall.prompt();await state.deferredInstall.userChoice;state.deferredInstall=null;}else showToast('iPhone’da Safari → Share → Add to Home Screen orqali qo‘shing.');}
$('install-button').addEventListener('click',installApp);$('web-install').addEventListener('click',installApp);
if('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
try {const saved=JSON.parse(localStorage.getItem('dropgram-user')||'null');if(saved?.token)showApp(saved);}catch(_){localStorage.removeItem('dropgram-user');}
