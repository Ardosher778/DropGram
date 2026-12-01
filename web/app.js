const $=(id)=>document.getElementById(id);
const state={user:null,chats:[],results:[],active:null,messages:[],query:'',socket:null,reconnectTimer:null};

async function request(path,options={}){
  const headers=new Headers(options.headers||{});
  if(state.user?.token)headers.set('Authorization',`Bearer ${state.user.token}`);
  if(options.body&&!(options.body instanceof FormData))headers.set('Content-Type','application/json');
  const response=await fetch(apiUrl(path),{...options,headers});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.detail||`Xatolik (${response.status})`);
  return data;
}
function apiUrl(path){
  if(/^https?:\/\//i.test(path))return path;
  const base=window.DROPGRAM_API_URL||window.location.origin;
  return new URL(String(path).replace(/^\//,''),base.replace(/\/$/, '')+'/').toString();
}
function wsUrl(){
  const base=(window.DROPGRAM_API_URL||window.location.origin).replace(/^http/, 'ws');
  return `${base.replace(/\/$/, '')}/ws?token=${encodeURIComponent(state.user?.token||'')}`;
}
function connectRealtime(){
  if(!state.user?.token)return;
  if(state.socket&&state.socket.readyState<=1)return;
  try{
    state.socket=new WebSocket(wsUrl());
    state.socket.onmessage=(event)=>{
      let payload;
      try{payload=JSON.parse(event.data);}catch(_){return;}
      if(payload.type==='msg'&&payload.message){
        if(state.active&&((payload.message.sender_id===state.active.id)||(payload.message.receiver_id===state.active.id))){
          const exists=state.messages.some(m=>m.id===payload.message.id);
          if(!exists)state.messages.push(payload.message);
          renderConversation();
          if(payload.message.receiver_id===state.user.id)request(`/messages/${payload.message.id}/read`,{method:'POST'}).catch(()=>{});
        }
        refreshChats();
      }else if(payload.type==='msg_edit'||payload.type==='msg_delete'||payload.type==='read'){
        if(state.active)loadMessages(state.active.id);
      }
    };
    state.socket.onclose=()=>{if(state.user)state.reconnectTimer=setTimeout(connectRealtime,2000);};
  }catch(_){state.reconnectTimer=setTimeout(connectRealtime,2000);}
}
function escapeHtml(value=''){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function fullName(user){return `${user.first_name||''} ${user.last_name||''}`.trim()||user.username||'Foydalanuvchi';}
function avatar(user,size=''){const name=escapeHtml(fullName(user).slice(0,1).toUpperCase());return user.avatar_url?`<img class="avatar ${size}" src="${escapeHtml(apiUrl(user.avatar_url))}" alt="">`:`<span class="avatar ${size}">${name}</span>`;}
function showToast(message){const el=$('toast');if(!el)return;el.textContent=message;el.classList.remove('hidden');setTimeout(()=>el.classList.add('hidden'),2800);}

function showApp(user){state.user=user;localStorage.setItem('dropgram-user',JSON.stringify(user));$('auth')?.classList.add('hidden');$('messenger')?.classList.remove('hidden');$('me-label').textContent='@'+(user.username||'');connectRealtime();refreshChats();}
function showAuth(){if(state.reconnectTimer)clearTimeout(state.reconnectTimer);state.reconnectTimer=null;try{state.socket?.close();}catch(_){ }state.socket=null;state.user=null;localStorage.removeItem('dropgram-user');$('messenger')?.classList.add('hidden');$('auth')?.classList.remove('hidden');}

async function refreshChats(){if(!state.user)return;try{const data=await request('/chats');state.chats=data.chats||[];renderChats();}catch(error){if(error.message.includes('401')||error.message.includes('Sessiya'))showAuth();}}
function renderChats(){const items=state.query?state.results.map(user=>({user,text:'@'+user.username,ts:0,search:true})):state.chats;$('chat-list').innerHTML=items.map(item=>`<button class="chat-item" data-id="${item.user.id}">${avatar(item.user)}<span class="chat-copy"><strong>${escapeHtml(fullName(item.user))}</strong><small>${escapeHtml(item.text||'@'+item.user.username)}</small></span></button>`).join('');$('chat-list').querySelectorAll('[data-id]').forEach(button=>button.onclick=()=>openChat([...state.chats.map(c=>c.user),...state.results].find(u=>u.id===Number(button.dataset.id))));}

let searchTimeout;$('search')?.addEventListener('input',()=>{clearTimeout(searchTimeout);searchTimeout=setTimeout(async()=>{state.query=$('search').value.trim();if(!state.query){state.results=[];renderChats();return;}try{const data=await request(`/search?q=${encodeURIComponent(state.query)}`);state.results=data.users||[];renderChats();}catch(error){showToast(error.message);}},180);});

function openChat(user){if(!user)return;state.active=user;state.messages=[];renderChats();loadMessages(user.id);}
async function loadMessages(id){try{const data=await request(`/messages/${id}`);state.messages=data.messages||[];renderConversation();for(const message of state.messages){if(message.receiver_id===state.user.id&&!message.read_at)request(`/messages/${message.id}/read`,{method:'POST'}).catch(()=>{});} }catch(error){showToast(error.message);}}
function renderConversation(){if(!state.active)return;const panel=$('conversation');panel.className='conversation';panel.innerHTML=`<header class="conversation-head">${avatar(state.active)}<div><strong>${escapeHtml(fullName(state.active))}</strong><small>@${escapeHtml(state.active.username||'')}</small></div></header><div id="messages" class="messages">${state.messages.map(messageHtml).join('')}</div><form id="send-form" class="composer"><textarea id="message-text" placeholder="Xabar..."></textarea><button class="primary" type="submit">Yuborish</button></form>`;$('send-form').onsubmit=sendMessage;$('messages').scrollTop=$('messages').scrollHeight;}
function messageHtml(message){const mine=message.sender_id===state.user.id;const text=message.deleted?'Xabar o‘chirildi':escapeHtml(message.text||'');const read=mine?(message.read_at?' · ✓✓':' · ✓'):'';return `<article class="bubble ${mine?'mine':''}"><div>${text}</div><small>${new Date(message.ts*1000).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}${read}</small></article>`;}
async function sendMessage(event){event.preventDefault();const text=$('message-text').value.trim();if(!text)return;try{await request('/send',{method:'POST',body:JSON.stringify({to:state.active.id,text})});$('message-text').value='';await loadMessages(state.active.id);await refreshChats();}catch(error){showToast(error.message);}}

$('logout')?.addEventListener('click',showAuth);
$('profile-button')?.addEventListener('click',()=>$('profile-panel')?.classList.remove('hidden'));
$('profile-close')?.addEventListener('click',()=>$('profile-panel')?.classList.add('hidden'));

const saved=JSON.parse(localStorage.getItem('dropgram-user')||'null');if(saved?.token)showApp(saved);
