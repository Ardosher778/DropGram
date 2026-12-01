(() => {
  const $ = id => document.getElementById(id);
  let mode = 'login';
  function ready() {
    const login=$('dg-login-tab'),register=$('dg-register-tab'),submit=$('auth-submit'),form=$('auth-form'),error=$('auth-error');
    if(!login||!register||!submit||!form)return;
    const setMode=next=>{mode=next;login.classList.toggle('active',mode==='login');register.classList.toggle('active',mode==='register');submit.textContent=mode==='login'?'Kirish':'Akkaunt ochish';$('password').autocomplete=mode==='login'?'current-password':'new-password';error.textContent='';};
    login.addEventListener('click',()=>setMode('login'),{once:false});
    register.addEventListener('click',()=>setMode('register'),{once:false});
    form.addEventListener('submit',async event=>{
      event.preventDefault();error.textContent='';
      const username=$('username').value.trim().replace(/^@/,'').toLowerCase();
      const password=$('password').value;
      if(!/^[a-z0-9_]{4,20}$/.test(username)){error.textContent='Username 4-20 ta lotin harf, raqam yoki _ bo‘lsin';return;}
      if(password.length<6){error.textContent='Parol kamida 6 belgidan iborat bo‘lsin';return;}
      submit.disabled=true;submit.textContent=mode==='login'?'Kirilmoqda...':'Akkaunt ochilmoqda...';
      try{
        const result=await window.request(mode==='login'?'/auth/login':'/auth/register',{method:'POST',body:JSON.stringify({username,password})});
        if(!result?.user)throw new Error('Server foydalanuvchi ma’lumotini qaytarmadi');
        window.showApp(result.user);
      }catch(e){error.textContent=e.message||'Akkauntga kirib bo‘lmadi';}
      finally{submit.disabled=false;submit.textContent=mode==='login'?'Kirish':'Akkaunt ochish';}
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();
})();
