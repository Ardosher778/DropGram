(() => {
  const originalRenderChats = window.renderChats;
  const originalRenderConversation = window.renderConversation;
  const originalMessageHtml = window.messageHtml;
  const originalShowApp = window.showApp;
  const reactions = new Map();
  const reactionChoices = ['👍','❤️','😂','😮','😢','🔥','👏','🎉'];
  state.archivedIds = new Set();
  state.archivedMode = false;
  state.stories = [];

  function renderReactionControls(message) {
    const list = reactions.get(message.id) || [];
    const chips = list.map(group => {
      const users = group.users || [];
      const faces = users.slice(0,3).map(user => user.avatar_url
        ? `<img class="reaction-avatar" src="${escapeHtml(apiUrl(user.avatar_url))}" alt="">`
        : `<span class="reaction-avatar fallback">${escapeHtml(fullName(user).slice(0,1).toUpperCase())}</span>`).join('');
      const names = users.map(user => fullName(user)).join(', ');
      return `<button class="reaction-chip ${users.some(user=>user.id===state.user.id)?'mine':''}" data-reaction-message="${message.id}" data-reaction-emoji="${escapeHtml(group.emoji)}" title="${escapeHtml(names)}">${escapeHtml(group.emoji)} ${group.count}<span class="reaction-faces">${faces}</span></button>`;
    }).join('');
    const picker = `<button class="reaction-add" data-reaction-picker="${message.id}" title="Reaksiya">☺</button>`;
    return `<div class="reaction-row">${chips}${picker}</div>`;
  }

  window.messageHtml = function(message) {
    const html = originalMessageHtml(message);
    return html.replace('</article>', `${renderReactionControls(message)}</article>`);
  };

  window.renderConversation = function() {
    originalRenderConversation();
    const box = document.getElementById('messages');
    if (!box || box.dataset.featuresBound) return;
    box.dataset.featuresBound = '1';
    box.addEventListener('click', async (event) => {
      const chip = event.target.closest('[data-reaction-message]');
      const picker = event.target.closest('[data-reaction-picker]');
      if (chip) { await toggleReaction(Number(chip.dataset.reactionMessage), chip.dataset.reactionEmoji); return; }
      if (picker) {
        const choice = prompt(`Reaksiya tanlang: ${reactionChoices.join(' ')}`);
        if (choice && reactionChoices.includes(choice.trim())) await toggleReaction(Number(picker.dataset.reactionPicker), choice.trim());
      }
    });
  };

  async function toggleReaction(messageId, emoji) {
    const before = reactions.get(messageId) || [];
    const existing = before.find(group=>group.emoji===emoji);
    const mine = existing?.users?.some(user=>user.id===state.user.id);
    const optimistic = before.map(group=>({...group,users:[...(group.users||[])]}));
    if (mine) {
      const group=optimistic.find(item=>item.emoji===emoji);
      group.users=group.users.filter(user=>user.id!==state.user.id); group.count--;
      if(group.count<=0) optimistic.splice(optimistic.indexOf(group),1);
    } else {
      let group=optimistic.find(item=>item.emoji===emoji);
      if(!group){group={emoji,count:0,users:[]};optimistic.push(group);}
      group.count++; group.users.push(state.user);
    }
    reactions.set(messageId,optimistic); renderConversation();
    try { const result=await request(`/messages/${messageId}/reactions`,{method:'POST',body:JSON.stringify({emoji})}); reactions.set(messageId,result.reactions||[]); renderConversation(); }
    catch(error){reactions.set(messageId,before);renderConversation();showToast(error.message);}
  }

  async function refreshReactions() {
    if(!state.active)return;
    const ids=state.messages.map(message=>message.id);
    await Promise.all(ids.map(async id=>{try{const result=await request(`/messages/${id}/reactions`);reactions.set(id,result.reactions||[]);}catch(_){}}));
    renderConversation();
  }
  const originalLoadMessages=window.loadMessages;
  window.loadMessages=async function(id){await originalLoadMessages(id);await refreshReactions();};

  function renderStories() {
    let strip=document.getElementById('story-strip');
    const topbar=document.querySelector('.topbar');
    if(!topbar)return;
    if(!strip){strip=document.createElement('div');strip.id='story-strip';strip.className='story-strip';topbar.insertAdjacentElement('afterend',strip);}
    strip.innerHTML=`<button class="story-create" id="create-story"><span class="story-ring add">＋</span><small>Mening hikoyam</small></button>`+state.stories.map(story=>`<button class="story-item ${story.viewed?'seen':''}" data-story-id="${story.id}" title="${escapeHtml(fullName(story.user))}">${avatar(story.user,'story-avatar')}<small>${escapeHtml(fullName(story.user).split(' ')[0])}</small></button>`).join('');
    strip.querySelector('#create-story').addEventListener('click',createStory);
    strip.querySelectorAll('[data-story-id]').forEach(button=>button.addEventListener('click',()=>openStory(Number(button.dataset.storyId))));
  }
  async function loadStories(){try{const result=await request('/stories');state.stories=result.stories||[];renderStories();}catch(_){}}
  async function createStory(){
    const text=prompt('Hikoya matni (yoki bo‘sh qoldirib rasm tanlang)'); if(text===null)return;
    let media_url=null;
    if(!text.trim()){
      const input=document.createElement('input');input.type='file';input.accept='image/*,video/mp4';
      input.onchange=async()=>{const file=input.files[0];if(!file)return;try{const form=new FormData();form.append('file',file);media_url=(await request('/upload',{method:'POST',body:form})).url;await publishStory('',media_url);}catch(e){showToast(e.message);}};input.click();return;
    }
    await publishStory(text,media_url);
  }
  async function publishStory(text,media_url){try{await request('/stories',{method:'POST',body:JSON.stringify({text,media_url,hours:24})});await loadStories();showToast('Hikoya 24 soatga joylandi');}catch(e){showToast(e.message);}}
  async function openStory(id){
    const story=state.stories.find(item=>item.id===id);if(!story)return;
    try{await request(`/stories/${id}/view`,{method:'POST'});}catch(_){}
    const overlay=document.createElement('div');overlay.className='story-viewer';
    const media=story.media_url?`<img src="${escapeHtml(apiUrl(story.media_url))}" alt="Hikoya">`:'';
    overlay.innerHTML=`<button class="story-close" aria-label="Yopish">×</button><div class="story-progress"><i></i></div><div class="story-author">${avatar(story.user)}<b>${escapeHtml(fullName(story.user))}</b></div>${media}<p>${escapeHtml(story.text)}</p><small>${story.views||0} ko‘rish</small>`;
    document.body.appendChild(overlay);overlay.querySelector('.story-close').onclick=()=>overlay.remove();overlay.onclick=(event)=>{if(event.target===overlay)overlay.remove();};
    setTimeout(()=>{if(overlay.isConnected)overlay.remove();},8000);await loadStories();
  }

  window.renderChats=function(){
    const chats=state.chats;
    if(state.archivedMode) state.chats=chats.filter(chat=>state.archivedIds.has(chat.user.id));
    else state.chats=chats.filter(chat=>!state.archivedIds.has(chat.user.id));
    originalRenderChats();
    state.chats=chats;
    const title=document.getElementById('list-title');
    if(title){title.textContent=state.archivedMode?'Arxivlangan chatlar':(state.query?'Qidiruv natijalari':'Chatlar');title.title='Tepaga qaytish';title.onclick=()=>document.getElementById('chat-list')?.scrollTo({top:0,behavior:'smooth'});}
    const button=document.getElementById('archive-view-toggle');
    if(button)button.textContent=state.archivedMode?'← Chatlar':'Arxiv';
  };
  async function loadArchives(){try{const result=await request('/chats/archived');state.archivedIds=new Set(result.user_ids||[]);window.renderChats();}catch(_){}}
  const originalChatActions=window.chatActions;
  window.chatActions=async function(){
    const action=prompt('Amal: archive — arxivlash/qaytarish, block — bloklash, report — shikoyat');
    if(!action)return;
    try{
      if(action==='archive'){
        const archived=state.archivedIds.has(state.active.id);
        await request(`/chats/${state.active.id}/archive`,{method:archived?'DELETE':'POST'});
        if(archived)state.archivedIds.delete(state.active.id);else state.archivedIds.add(state.active.id);
        state.archivedMode=false;window.renderChats();showToast(archived?'Chat arxivdan olindi':'Chat arxivlandi');
      } else if(originalChatActions) {
        const nativePrompt=window.prompt;window.prompt=()=>action;await originalChatActions();window.prompt=nativePrompt;
      }
    }catch(error){showToast(error.message);}
  };
  const originalShowAppBinding=window.showApp;
  window.showApp=function(user){originalShowAppBinding(user);loadArchives();loadStories();};

  const groupButton=document.getElementById('new-group');
  if(groupButton){const archiveButton=document.createElement('button');archiveButton.id='archive-view-toggle';archiveButton.className='text-btn';archiveButton.textContent='Arxiv';groupButton.insertAdjacentElement('afterend',archiveButton);archiveButton.addEventListener('click',()=>{state.archivedMode=!state.archivedMode;state.query='';document.getElementById('search').value='';window.renderChats();document.getElementById('chat-list').scrollTo({top:0,behavior:'smooth'});});}
  window.addEventListener('dropgram:refresh',()=>{loadArchives();loadStories();});
  if(state.user){loadArchives();loadStories();}
})();
