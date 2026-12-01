(() => {
  const loginTab=document.getElementById('dg-login-tab');
  const registerTab=document.getElementById('dg-register-tab');
  const fields=document.getElementById('register-fields');
  const submit=document.getElementById('auth-submit');
  const form=document.getElementById('auth-form');
  const error=document.getElementById('auth-error');

  if(!loginTab||!registerTab||!fields||!submit||!form||!error)return;

  let mode='login';
  function setMode(next){
    mode=next;
    loginTab.classList.toggle('active',mode==='login');
    registerTab.classList.toggle('active',mode==='register');
    fields.classList.toggle('hidden',mode!=='register');
    submit.textContent=mode==='login'?'Kirish':'Akkaunt ochish';
    error.textContent='';
  }
  loginTab.onclick=()=>setMode('login');
  registerTab.onclick=()=>setMode('register');

  form.addEventListener('submit',async event=>{
    event.preventDefault();
    event.stopImmediatePropagation();
    error.textContent='';
    const username=document.getElementByById('username').value.trim().replace(/^@/,'').toLowerCase();
    const password=document.getElementById('password').value;
    if(!username||password.length<6){error.textContent='Username va kamida 6 belgili parol kiriting';return;}

    try{
      const result=mode==='login'
        ? await window.request('/auth/login',{method:'POST',body:JSON.stringify({username,password})})
        : await window.request('/auth/register',{method:'POST',body:JSON.stringify({phone:document.getElementById('phone').value,first_name:document.getElementById('first').value.trim(),last_name:document.getElementById('last').value.trim(),username,password})});
      localStorage.setItem('dropgram-user',JSON.stringify(result.user));
      location.reload();
    }catch(e){error.textContent=e.message||'Akkauntga kirib bo‘lmadi';}
  },true);
})();
