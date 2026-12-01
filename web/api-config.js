// DropGram API for both GitHub Pages and Render.
// Set window.DROPGRAM_API_URL in Settings; otherwise Render is used.
window.DROPGRAM_API_URL = window.DROPGRAM_API_URL || 'https://dropgram.onrender.com';

window.apiUrl = function(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(path.replace(/^\//, ''), window.DROPGRAM_API_URL.replace(/\/$/, '') + '/').toString();
};

window.request = async function(path, options = {}) {
  const headers = new Headers(options.headers || {});
  try {
    const saved = JSON.parse(localStorage.getItem('dropgram-user') || 'null');
    if (saved?.token) headers.set('Authorization', `Bearer ${saved.token}`);
  } catch (_) {}
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(window.apiUrl(path), { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || `Xatolik (${response.status})`);
  return data;
};

window.applyDropGramPreferences = async function() {
  try {
    const result = await window.request('/extra/state');
    const preferences = result.preferences || {};
    const theme = preferences.theme || 'light';
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = preferences.language || 'uz';
  } catch (_) {}
};

window.DropGramSettings = {
  open: function() {
    let panel = document.getElementById('dropgram-settings');
    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'dropgram-settings';
      panel.className = 'dg-settings modal hidden';
      panel.innerHTML = `
        <div class="modal-card dg-settings-card">
          <button class="modal-close" data-close-settings>×</button>
          <h2>DropGram sozlamalari</h2>
          <label>Til
            <select id="dg-language"><option value="uz">O‘zbekcha</option><option value="ru">Русский</option><option value="en">English</option></select>
          </label>
          <label>Mavzu
            <select id="dg-theme"><option value="light">Yorug‘</option><option value="dark">Qorong‘i</option><option value="auto">Avto</option></select>
          </label>
          <label class="dg-check"><input id="dg-memory" type="checkbox"> «Xotira» rejimini yoqish</label>
          <button id="dg-save" class="primary wide">Saqlash</button>
          <div class="dg-feature-grid">
            <button data-dg-feature="private">Shaxsiy chatlar</button>
            <button data-dg-feature="poll">So‘rovnoma / viktorina</button>
            <button data-dg-feature="invite">Taklif havolasi</button>
            <button data-dg-feature="premium">Premium / yulduzlar</button>
            <button data-dg-feature="bot">Botlar</button>
          </div>
        </div>`;
      document.body.appendChild(panel);
      panel.querySelector('[data-close-settings]').onclick = () => panel.classList.add('hidden');
      panel.querySelector('#dg-save').onclick = async () => {
        const language = panel.querySelector('#dg-language').value;
        const theme = panel.querySelector('#dg-theme').value;
        const private_memory = panel.querySelector('#dg-memory').checked;
        try {
          await window.request('/extra/preferences', {method:'POST', body:JSON.stringify({language,theme,private_memory})});
          await window.applyDropGramPreferences();
          window.showToast?.('Sozlamalar saqlandi');
        } catch (error) { alert(error.message); }
      };
      panel.querySelectorAll('[data-dg-feature]').forEach(button => button.onclick = () => {
        window.showToast?.(`${button.textContent}: beta API tayyor`);
      });
    }
    panel.classList.remove('hidden');
  }
};

window.addEventListener('DOMContentLoaded', () => {
  window.applyDropGramPreferences();
  const profileButton = document.getElementById('profile-button');
  if (profileButton) {
    profileButton.addEventListener('contextmenu', event => { event.preventDefault(); window.DropGramSettings.open(); });
  }
});
