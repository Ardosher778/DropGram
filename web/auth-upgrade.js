(() => {
  let mode='login';
  const loginTab=document.getElementById('dg-login-tab'), registerTab=document.getElementById('dg-register-tab');
  const fields=document.getElementById('register-fields'), submit=document.getElementById('auth-submit'), form=document.getElementById('auth-form'), error=document.getElementById('auth-error');
  function setMode(next){mode=next;loginTab.classList.toggle('active',mode==='login');registerTab.classList.toggle('active',mode==='register');fields.classList.toggle('hidden',mode!=='register');submit.textContent=mode==='login'?'Kirish':'Akkaunt ochish';error.textContent='';}
  loginTab.onclick=()=>setMode('login'); registerTab.onclick=()=>setMode('register');
  form.addEventListener('submit',async event=>{
    event.preventDefault(); event.stopImmediatePropagation(); error.textContent='';
    const username=document.getElementById('username').value.trim().replace(/^@/,'').toLowerCase(); const password=document.getElementById('password').value;
    try{
      let result;
      if(mode==='login') result=await window.request('/auth/login',{method:'POST',body:JSON.stringify({username,password})});
      else result=await window.request('/auth/register',{method:'POST',body:JSON.stringify({phone:document.getElementById('phone').value,first_name:document.getElementById('first').value.trim(),last_name:document.getElementById('last').value.trim(),username,password})});
      localStorage.setItem('dropgram-user',JSON.stringify(result.user));
      if(typeof window.showApp==='function')window.showApp(result.user);else location.reload();
    }catch(e){error.textContent=e.message;}
  },true);
})();
