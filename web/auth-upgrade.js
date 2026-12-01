(() => {
  const el = id => document.getElementById(id);

  async function callApi(path, options = {}) {
    if (typeof window.request === 'function') return window.request(path, options);
    const base = window.DROPGRAM_API_URL || 'https://dropgram.onrender.com';
    const response = await fetch(new URL(path.replace(/^\//, ''), base.replace(/\/$/, '') + '/'), {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || `Xatolik (${response.status})`);
    return data;
  }

  function ready() {
    const login = el('dg-login-tab');
    const register = el('dg-register-tab');
    const submit = el('auth-submit');
    const form = el('auth-form');
    const error = el('auth-error');
    if (!login || !register || !submit || !form) return;

    let mode = 'login';
    const setMode = next => {
      mode = next;
      login.classList.toggle('active', mode === 'login');
      register.classList.toggle('active', mode === 'register');
      submit.textContent = mode === 'login' ? 'Kirish' : 'Akkaunt ochish';
      el('password').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
      if (error) error.textContent = '';
    };

    login.addEventListener('click', () => setMode('login'));
    register.addEventListener('click', () => setMode('register'));

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      if (error) error.textContent = '';

      const username = el('username').value.trim().replace(/^@/, '').toLowerCase();
      const password = el('password').value;
      if (!/^[a-z0-9_]{4,20}$/.test(username)) {
        if (error) error.textContent = 'Username 4-20 ta lotin harf, raqam yoki _ bo‘lsin';
        return;
      }
      if (password.length < 6) {
        if (error) error.textContent = 'Parol kamida 6 belgidan iborat bo‘lsin';
        return;
      }

      submit.disabled = true;
      submit.textContent = mode === 'login' ? 'Kirilmoqda...' : 'Akkaunt ochilmoqda...';
      try {
        const result = await callApi(mode === 'login' ? '/auth/login' : '/auth/register', {
          method: 'POST',
          body: JSON.stringify({ username, password })
        });
        if (!result?.user) throw new Error('Server foydalanuvchi ma’lumotini qaytarmadi');
        if (typeof window.showApp === 'function') {
          window.showApp(result.user);
        } else {
          localStorage.setItem('dropgram-user', JSON.stringify(result.user));
          el('auth')?.classList.add('hidden');
          el('messenger')?.classList.remove('hidden');
        }
      } catch (e) {
        if (error) error.textContent = e.message || 'Akkauntga kirib bo‘lmadi';
      } finally {
        submit.disabled = false;
        submit.textContent = mode === 'login' ? 'Kirish' : 'Akkaunt ochish';
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
