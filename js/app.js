/* ==========================================================
   App — Ekran yönetimi, alt menü ve sayfa (view) yönlendirme
   ========================================================== */
const App = (() => {
  const $ = (s) => document.querySelector(s);
  let me = null;
  let currentView = 'home';

  // Her sekme ileride kendi modülüyle dolacak. Şimdilik yer tutucular.
  const views = {
    home: () => Dashboard.render(me),
    meals: () => Meals.render(me),
    weight: () => Weight.render(me),
    champions: () => Champions.render(me),
    profile: () => Profile.render(me),
  };

  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  }

  function navigate(name, keepScroll) {
    if (!views[name]) name = 'home';
    currentView = name;
    document.querySelectorAll('#bottom-nav button').forEach(b =>
      b.classList.toggle('active', b.dataset.view === name));
    const view = $('#view');
    const y = window.scrollY;
    if (!keepScroll) { view.style.animation = 'none'; void view.offsetWidth; view.style.animation = ''; }
    view.innerHTML = views[name]();
    window.scrollTo(0, keepScroll ? y : 0);
    location.hash = name;
    bindViewEvents(name);
  }

  function bindViewEvents(name) {
    const ctx = { rerender: () => navigate(name, true), navigate, toast, refreshUser, logout };
    if (name === 'home') Dashboard.bind(me, ctx);
    if (name === 'meals') Meals.bind(me, ctx);
    if (name === 'weight') Weight.bind(me, ctx);
    if (name === 'champions') Champions.bind(me, ctx);
    if (name === 'profile') Profile.bind(me, ctx);
  }

  function refreshUser() {
    const p = Store.getPlayer(me);
    document.documentElement.style.setProperty('--pc', p.color);
    $('#top-avatar').textContent = p.avatar;
    $('#top-name').textContent = p.name;
  }

  function parseHashView() {
    const raw = (location.hash || '#home').slice(1);
    return raw.split('?')[0] || 'home';
  }

  // iPhone Kestirmeler (Apple Fitness) URL parametrelerini oku:
  // Örn: .../#meals?steps=9450&burn=420&min=45  veya  ...?steps=9450&burn=420
  function checkFitnessImport(playerId) {
    const hashQuery = (location.hash.split('?')[1]) || '';
    const searchQuery = location.search ? location.search.slice(1) : '';
    const params = new URLSearchParams(hashQuery || searchQuery);
    const steps = parseInt(params.get('steps') || '0', 10) || 0;
    const burn = parseInt(params.get('burn') || '0', 10) || 0;
    const minutes = parseInt(params.get('min') || '0', 10) || 0;
    if (!steps && !burn && !minutes) return null;

    const p = Store.getPlayer(playerId);
    const w = Store.getCurrentWeight(playerId) || p?.profile?.startWeight || 80;
    const calcBurn = burn || Math.round(steps * 0.045 * (w / 75)) || Math.round(minutes * 6);
    const label = params.get('name') || '🍎 Apple Fitness';
    const today = Scoring.toDateStr();

    Store.addWorkout(playerId, today, {
      type: 'apple',
      label,
      steps,
      minutes,
      burn: calcBurn,
      source: 'apple_shortcut',
    });

    // URL'yi temizle ki sayfa yenilenince tekrar işlemesin
    history.replaceState(null, '', location.pathname + '#meals');
    const parts = [];
    if (steps) parts.push(`${steps.toLocaleString('tr-TR')} adım`);
    if (calcBurn) parts.push(`${calcBurn} kcal`);
    if (minutes) parts.push(`${minutes} dk`);
    return `🍎 Apple Fitness aktarıldı: ${parts.join(' · ')} 🔥`;
  }

  function enterApp(id, msg) {
    me = id;
    const p = Store.getPlayer(id);
    refreshUser();
    showScreen('screen-app');
    const importedMsg = checkFitnessImport(id);
    // Profil eksikse ilk girişte profile yönlendir
    const incomplete = !p.profile || !p.profile.height || !p.profile.age;
    const targetView = importedMsg ? 'meals' : (incomplete ? 'profile' : parseHashView());
    navigate(targetView);
    toast(importedMsg || msg || (incomplete ? 'Önce profilini doldur, ideal kilonu hesaplayalım 📊' : `Hadi ${p.name}, bugün de yak o göbeği! 🔥`));
  }

  function logout() {
    Store.clearSession();
    me = null;
    history.replaceState(null, '', location.pathname);
    showScreen('screen-login');
    Auth.show();
  }

  let toastTimer;
  function toast(text) {
    const t = $('#toast');
    t.textContent = text; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function updateSyncBadge(mode) {
    const el = $('#sync-pill');
    if (!el) return;
    const map = {
      live:       ['Canlı', 'live'],
      connecting: ['Bağlanıyor', 'connecting'],
      error:      ['Bağlantı Yok', 'error'],
      demo:       ['Demo', 'demo'],
    };
    const [text, cls] = map[mode] || map.demo;
    el.textContent = text;
    el.className = `sync-pill ${cls}`;
  }

  function onCloudSync(mode, hasData) {
    updateSyncBadge(mode);
    if (!hasData) return;
    // Giriş ekranındaysak oyuncu isim/PIN durumunu güncelle
    if (!me && $('#screen-login').classList.contains('active') && !$('#login-pick').classList.contains('hidden')) {
      Auth.show();
      return;
    }
    // Uygulama içindeysek ve kullanıcı aktif olarak bir formda yazmıyorsa canlı yenile
    const activeTag = document.activeElement?.tagName;
    if (me && activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
      refreshUser();
      navigate(currentView, true);
    }
  }

  function init() {
    Auth.init(enterApp);
    Store.initCloud(onCloudSync);
    document.querySelectorAll('#bottom-nav button').forEach(b =>
      b.addEventListener('click', () => navigate(b.dataset.view)));
    $('#btn-logout').onclick = () => { if (confirm('Çıkış yapılsın mı?')) logout(); };

    const session = Store.getSession();
    if (session && Store.getPlayer(session)) enterApp(session);

    // Akıllı öğün/su/gün sonu hatırlatıcılarını başlat
    if (typeof Reminders !== 'undefined') Reminders.start();

    // PWA Service Worker kaydı (GitHub Pages / HTTPS üzerinde)
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  return { init, navigate, toast, get me() { return me; } };
})();

document.addEventListener('DOMContentLoaded', App.init);
