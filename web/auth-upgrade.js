(() => {
  let mode='login';
  const $=id=>document.getElementById(id);
  function ready(){
    const login=$('dg-login-tab'),register=$('dg-register-tab'),submit=$('auth-submit'),form=$('auth-form'),error=$('auth-error');
    if(!login||!register||!submit||!form)return;
    const setMode=(next)=>{mode=next;login.classList.toggle('active',mode==='login');register.classList.toggle('active',mode==='register');$('auth-title').textContent=mode==='login'?'Kirish':'Ro‘yxatdan o‘tish';$('auth-description').textContent=mode==='login'?'Foydalanuvchi nomi va parolni kiriting.':'Yangi akkaunt uchun ism, foydalanuvchi nomi va parol kiriting.';submit.textContent=mode==='login'?'Davom etish':'Ro‘yxatdan o‘tish';$('first-name').classList.toggle('hidden',mode==='login');$('first-name-label').classList.toggle('hidden',mode==='login');$('password').autocomplete=mode==='login'?'current-password':'new-password';error.textContent='';};
    login.onclick=()=>setMode('login');register.onclick=()=>setMode('register');
    form.addEventListener('submit',async event=>{event.preventDefault();error.textContent='';const username=$('username').value.trim().replace(/^@/,'').toLowerCase();const password=$('password').value;if(!/^[a-z0-9_]{4,20}$/.test(username)){error.textContent='Username 4-20 ta lotin harf, raqam yoki _ bo‘lsin';return;}if(password.length<6){error.textContent='Parol kamida 6 belgidan iborat bo‘lsin';return;}submit.disabled=true;submit.textContent=mode==='login'?'Kirilmoqda...':'Ro‘yxatdan o‘tilmoqda...';try{const result=await window.request(mode==='login'?'/auth/login':'/auth/register',{method:'POST',body:JSON.stringify({username,password,first_name:$('first-name').value.trim()})});if(!result?.user)throw new Error('Server javob bermadi');window.showApp(result.user);}catch(e){error.textContent=e.message||'Xatolik yuz berdi';}finally{submit.disabled=false;submit.textContent=mode==='login'?'Davom etish':'Ro‘yxatdan o‘tish';}});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();
})();
