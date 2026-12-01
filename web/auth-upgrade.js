(()=>{
  let mode='login';
  const login=$('dg-login-tab'),register=$('dg-register-tab'),submit=$('auth-submit'),form=$('auth-form'),error=$('auth-error');
  if(!login||!register||!submit||!form)return;
  login.onclick=()=>{mode='login';login.classList.add('active');register.classList.remove('active');submit.textContent='Kirish';error.textContent='';};
  register.onclick=()=>{mode='register';register.classList.add('active');login.classList.remove('active');submit.textContent='Akkaunt ochish';error.textContent='';};
  form.addEventListener('submit',async event=>{
    event.preventDefault();error.textContent='';
    const username=$('username').value.trim().replace(/^@/,'').toLowerCase();
    const password=$('password').value;
    if(!/^[a-z0-9_]{4,20}$/.test(username)){error.textContent='Username 4-20 ta lotin harf, raqam yoki _ bo‘lsin';return;}
    if(password.length<6){error.textContent='Parol kamida 6 belgidan iborat bo‘lsin';return;}
    try{
      const result=await request(mode==='login'?'/auth/login':'/auth/register',{method:'POST',body:JSON.stringify({username,password})});
      showApp(result.user);
    }catch(e){error.textContent=e.message||'Akkauntga kirib bo‘lmadi';}
  },true);
})();
