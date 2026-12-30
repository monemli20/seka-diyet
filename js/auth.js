/* ==========================================================
   Auth — Oyuncu seçimi ve 4 haneli PIN ekranı
   İlk girişte PIN belirlenir (2 kez girilir), sonra doğrulanır.
   ========================================================== */
const Auth = (() => {
  const $ = (s) => document.querySelector(s);
  let selected = null;     // seçilen oyuncu id
  let entry = '';          // girilen haneler
  let mode = 'verify';     // 'verify' | 'create' | 'confirm'
  let firstPin = '';
  let onSuccess = () => {};

  function renderPick() {
    const wrap = $('#player-pick');
    wrap.innerHTML = '';
    Store.getPlayers().forEach(p => {
      const btn = document.createElement('button');
      btn.className = 'player-card';
      btn.style.setProperty('--pc', p.color);
      btn.innerHTML = `
        <div class="avatar-lg">${p.avatar}</div>
        <div class="pname">${escapeHtml(p.name)}</div>
        <div class="pstatus">${Store.hasPin(p.id) ? '🔒 PIN ile giriş' : '✨ İlk giriş · PIN oluştur'}</div>`;
      btn.onclick = () => openPin(p.id);
      wrap.appendChild(btn);
    });
    $('#login-pick').classList.remove('hidden');
    $('#login-pin').classList.add('hidden');
  }

  function openPin(id) {
    selected = id;
    const p = Store.getPlayer(id);
    mode = Store.hasPin(id) ? 'verify' : 'create';
    entry = ''; firstPin = '';
    $('#login-pin').style.setProperty('--pc', p.color);
    $('#pin-avatar').textContent = p.avatar;
    updatePinTexts();
    updateDots();
    $('#login-pick').classList.add('hidden');
    $('#login-pin').classList.remove('hidden');
  }

  function updatePinTexts() {
    const p = Store.getPlayer(selected);
    const texts = {
      verify:  [`${p.name}, PIN'ini gir`, ''],
      create:  ['Yeni PIN oluştur', 'Arkadaşın senin yerine giriş yapamasın diye 4 haneli bir PIN seç'],
      confirm: ['PIN\'i tekrar gir', 'Doğrulamak için aynı PIN\'i bir kez daha gir'],
    };
    $('#pin-title').textContent = texts[mode][0];
    $('#pin-hint').textContent = texts[mode][1];
    $('#pin-error').textContent = '';
  }

  function updateDots() {
    document.querySelectorAll('#pin-dots span').forEach((d, i) =>
      d.classList.toggle('filled', i < entry.length));
  }

  function fail(msg) {
    $('#pin-error').textContent = msg;
    const dots = $('#pin-dots');
    dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake');
    if (navigator.vibrate) navigator.vibrate(150);
    entry = ''; setTimeout(updateDots, 250);
  }

  function complete() {
    if (mode === 'verify') {
      if (Store.checkPin(selected, entry)) return login();
      return fail('Yanlış PIN, tekrar dene');
    }
    if (mode === 'create') {
      firstPin = entry; entry = ''; mode = 'confirm';
      updatePinTexts(); updateDots();
      return;
    }
    if (mode === 'confirm') {
      if (entry === firstPin) {
        Store.setPin(selected, entry);
        return login('PIN oluşturuldu 🔒');
      }
      mode = 'create'; firstPin = '';
      updatePinTexts();
      return fail('PIN\'ler eşleşmedi, baştan oluştur');
    }
  }

  function login(msg) {
    Store.setSession(selected);
    entry = '';
    onSuccess(selected, msg);
  }

  function press(key) {
    if (key === 'del') { entry = entry.slice(0, -1); updateDots(); return; }
    if (entry.length >= 4) return;
    entry += key; updateDots();
    if (entry.length === 4) setTimeout(complete, 120);
  }

  function buildPad() {
    const keys = ['1','2','3','4','5','6','7','8','9','', '0','del'];
    const pad = $('#pin-pad');
    pad.innerHTML = '';
    keys.forEach(k => {
      const b = document.createElement('button');
      if (k === '') { b.className = 'ghost'; b.disabled = true; }
      else if (k === 'del') { b.className = 'ghost'; b.textContent = '⌫'; b.onclick = () => press('del'); }
      else { b.textContent = k; b.onclick = () => press(k); }
      pad.appendChild(b);
    });
    // Bilgisayardan klavye ile de girilebilsin
    document.addEventListener('keydown', (e) => {
      if ($('#login-pin').classList.contains('hidden') || !$('#screen-login').classList.contains('active')) return;
      if (/^[0-9]$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') press('del');
      if (e.key === 'Escape') renderPick();
    });
    $('#pin-back').onclick = renderPick;
  }

  return {
    init(cb) { onSuccess = cb; buildPad(); renderPick(); },
    show: renderPick,
  };
})();

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
