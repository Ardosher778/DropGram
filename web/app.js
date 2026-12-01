(() => {
  const $ = id => document.getElementById(id);
  const state = window.PaxtaState = { user:null, chats:[], results:[], active:null, messages:[], query:'' };

  async function request(path, options={}) {
    const headers = new Headers(options.headers || {});
    if (state.user?.token) headers.set('Authorization', `Bearer ${state.user.token}`);
    if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type','application/json');
    const response = await fetch(apiUrl(path), {...options, headers});
    const data = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(data.detail || `Xatolik (${response.status})`);
    return data;
  }

  function apiUrl(path) {
    if (/^https?:\/\//i.test(path)) return path;
    const base = window.DROPGRAM_API_URL || window.location.origin;
    return new URL(String(path).replace(/^\//,''), base.replace(/\/$/, '') + '/').toString();
  }

  function escapeHtml(value='') { return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function fullName(user) { return `${user?.first_name||''} ${user?.last_name||''}`.trim() || user?.username || 'Foydalanuvchi'; }
  function avatar(user,size='') {
    const name=escapeHtml(fullName(user).slice(0,1).toUpperCase());
    return user?.avatar_url ? `<img class="avatar ${size}" src="${escapeHtml(apiUrl(user.avatar_url))}" alt="">` : `<span class="avatar ${size}">${name}</span>`;
  }
  function showToast(message) { const el=$('toast'); if(!el)return; el.textContent=message; el.classList.remove('hidden'); clearTimeout(window.__toastTimer); window.__toastTimer=setTimeout(()=>el.classList.add('hidden'),2600); }

  function showApp(user) {
    state.user=user; localStorage.setItem('dropgram-user',JSON.stringify(user));
    $('auth')?.classList.add('hidden'); $('messenger')?.classList.remove('hidden');
    $('settings-name').textContent=fullName(user); $('settings-username').textContent='@'+(user.username||'');
    const sa=$('settings-avatar'); if(sa){if(user.avatar_url){sa.innerHTML=`<img src="${escapeHtml(apiUrl(user.avatar_url))}" alt="">`;}else sa.textContent=fullName(user).slice(0,1).toUpperCase();}
    refreshChats(); refreshGroups(); window.dispatchEvent(new Event('dropgram:refresh'));
  }
  function showAuth() { state.user=null; localStorage.removeItem('dropgram-user'); $('messenger')?.classList.add('hidden'); $('auth')?.classList.remove('hidden'); }

  async function refreshChats() { if(!state.user)return; try{const data=await request('/chats');state.chats=data.chats||[];renderChats();}catch(e){if(e.message.includes('401')||e.message.includes('Sessiya'))showAuth();} }
  async function refreshGroups() { if(!state.user)return; try{const data=await request('/groups');state.groups=data.groups||[];renderChats();}catch(_){ } }

  function renderChats() {
    const direct=state.query ? state.results.map(user=>({user,text:'@'+user.username,ts:0,search:true,direct:true})) : (state.chats||[]).map(c=>({...c,direct:true}));
    const groups=(state.groups||[]).map(g=>({group:g,title:g.title,text:g.kind==='channel'?'Kanal':'Guruh',ts:0,direct:false}));
    const list=[...direct,...groups];
    const box=$('chat-list'); if(!box)return;
    box.innerHTML=list.map(item=>item.direct?`<button class="chat-item" data-chat="${item.user.id}">${avatar(item.user)}<span class="chat-copy"><strong>${escapeHtml(fullName(item.user))}</strong><small>${escapeHtml(item.text||'@'+item.user.username)}</small></span></button>`:`<button class="chat-item" data-group="${item.group.id}"><span class="avatar">${escapeHtml(item.title.slice(0,1).toUpper())}</span><span class="chat-copy"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.text)}</small></span></button>`).join('');
    box.querySelectorAll('[data-chat]').forEach(b=>b.onclick=()=>{const u=direct.find(x=>x.direct&&x.user.id===Number(b.dataset.chat))?.user||state.chats.find(x=>x.user.id===Number(b.dataset.chat))?.user;if(u)openChat(u);});
    box.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>openGroup(groups.find(x=>x.group.id===Number(b.dataset.group)).group));
  }

  let searchTimer; $('search')?.addEventListener('input',()=>{clearTimeout(searchTimer);state.query=$('search').value.trim();searchTimer=setTimeout(async()=>{if(!state.query){state.results=[];renderChats();return;}try{const data=await request(`/search?q=${encodeURIComponent(state.query)}`);state.results=data.users||[];renderChats();}catch(e){showToast(e.message);} },220);});

  function openChat(user) { if(!user)return; state.active={...user,group:false}; state.messages=[]; renderChats(); loadMessages(user.id); }
  async function loadMessages(id) { try{const data=await request(`/messages/${id}`);state.messages=data.messages||[];renderConversation();}catch(e){showToast(e.message);} }

  async function openGroup(group) { if(!group)return; state.active={id:group.id,title:group.title,kind:group.kind,role:group.role,group:true};try{const data=await request(`/groups/${group.id}/messages`);state.messages=data.messages||[];renderConversation();}catch(e){showToast(e.message);} }

  function renderConversation() {
    if(!state.active)return;
    const panel=$('conversation');panel.className='conversation';
    const head=state.active.group?`<span class="avatar">${escapeHtml(state.active.title.slice(0,1).toUpperCase())}</span><div><strong>${escapeHtml(state.active.title)}</strong><small>${state.active.kind==='channel'?'Kanal':'Guruh'}</small></div>`:`${avatar(state.active)}<div><strong>${escapeHtml(fullName(state.active))}</strong><small>@${escapeHtml(state.active.username||'')}</small></div>`;
    panel.innerHTML=`<header class="conversation-head">${head}<button id="chat-more" class="icon-btn" type="button">⋮</button></header><div id="messages" class="messages">${state.messages.map(messageHtml).join('')}</div><form id="send-form" class="composer"><textarea id="message-text" placeholder="Xabar..."></textarea><button class="primary" type="submit">Yuborish</button></form>`;
    $('send-form').onsubmit=sendMessage; $('messages').scrollTop=$('messages').scrollHeight;
    $('chat-more')?.addEventListener('click',()=>showToast('Chat sozlamalari')); document.querySelector('.app')?.classList.add('chat-open');
  }
  function messageHtml(message) { const mine=message.sender_id===state.user?.id;const text=message.deleted?'Xabar o‘chirildi':escapeHtml(message.text||'');return `<article class="bubble ${mine?'mine':''}"><div>${text}</div><small>${new Date(message.ts*1000).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</small></article>`; }
  async function sendMessage(event) { event.preventDefault();const text=$('message-text')?.value.trim();if(!text)return;try{if(state.active.group){await request(`/groups/${state.active.id}/messages`,{method:'POST',body:JSON.stringify({text})});await openGroup(state.active);}else{await request('/send',{method:'POST',body:JSON.stringify({to:state.active.id,text})});await loadMessages(state.active.id);}await refreshChats();}catch(e){showToast(e.message);} }

  $('logout')?.addEventListener('click',showAuth);
  $('settings-open')?.addEventListener('click',()=>$('settings-panel')?.classList.add('open'));
  $('settings-close')?.addEventListener('click',()=>$('settings-panel')?.classList.remove('open'));
  $('profile-open-settings')?.addEventListener('click',()=>window.openProfile?.());
  $('profile-open')?.addEventListener('click',()=>window.openProfile?.());
  document.querySelectorAll('[data-setting]').forEach(b=>b.onclick=()=>showToast(`${b.innerText.trim()} bo‘limi ochiladi`));
  $('new-group')?.addEventListener('click',async()=>{const title=prompt('Guruh yoki kanal nomi');if(!title)return;const kind=confirm('OK — Guruh, Bekor — Kanal')?'group':'channel';try{await request('/groups',{method:'POST',body:JSON.stringify({title,kind})});await refreshGroups();showToast(`${kind==='channel'?'Kanal':'Guruh'} yaratildi`);}catch(e){showToast(e.message);} });

  window.request=request;window.apiUrl=apiUrl;window.escapeHtml=escapeHtml;window.fullName=fullName;window.avatar=avatar;window.showToast=showToast;window.showApp=showApp;window.showAuth=showAuth;window.renderChats=renderChats;window.renderConversation=renderConversation;window.loadMessages=loadMessages;window.openChat=openChat;window.openGroup=openGroup;window.state=state;

  let saved=null;try{saved=JSON.parse(localStorage.getItem('dropgram-user')||'null')}catch(_){ }if(saved?.token)showApp(saved);
})();
