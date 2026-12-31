/* ==========================================================
   Store — Çift Modlu Veri Katmanı (Demo localStorage + Canlı Firebase)
   js/firebase-config.js doldurulduğunda otomatik olarak
   Firebase Firestore ile gerçek zamanlı senkronizasyona geçer.
   - meta/state : players, days, weights, months
   - meals/{id} : her öğün (fotoğraf + AI yorum + itiraz) ayrı döküman
   ========================================================== */
const Store = (() => {
  const DB_KEY = 'gs_db_v1';          // Yerel önbellek / Demo verisi
  const SESSION_KEY = 'gs_session';   // Bu cihazda kim giriş yaptı (cihaza özel)
  const API_KEY = 'gs_gemini_key';    // Gemini API anahtarı — SADECE bu cihazda

  let fs = null;                      // Firestore örneği
  let mode = 'demo';                  // 'demo' | 'connecting' | 'live' | 'error'
  let syncCallback = () => {};

  const PALETTE = ['#ff6b35', '#22d3ee', '#a855f7', '#22c55e', '#f43f5e', '#facc15', '#3b82f6', '#ec4899'];

  const defaultDB = () => ({
    players: {
      p1: { id: 'p1', name: 'Oyuncu 1', avatar: '🦁', color: '#ff6b35', pinHash: null, profile: {} },
      p2: { id: 'p2', name: 'Oyuncu 2', avatar: '🐺', color: '#22d3ee', pinHash: null, profile: {} },
    },
    days: {},
    meals: [],
    weights: [],
    months: {},
    challenges: {},
    createdAt: new Date().toISOString(),
  });

  function load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) return { ...defaultDB(), ...JSON.parse(raw) };
    } catch (e) { console.warn('Veri okunamadı, sıfırdan başlıyor', e); }
    const fresh = defaultDB();
    saveLocal(fresh);
    return fresh;
  }

  function saveLocal(data) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(data)); }
    catch (e) { console.warn('localStorage yazılamadı:', e); }
  }

  let db = load();

  // Firestore'a meta/state yaz (players, days, weights, months)
  function pushState() {
    saveLocal(db);
    if (!fs) return;
    fs.collection('meta').doc('state').set({
      players: db.players,
      days: db.days || {},
      weights: db.weights || [],
      months: db.months || {},
      challenges: db.challenges || {},
      updatedAt: new Date().toISOString(),
    }).catch(err => console.error('Firestore state yazma hatası:', err));
  }

  // Firestore'a tek bir öğün dökümanı yaz
  function pushMeal(meal) {
    saveLocal(db);
    if (!fs || !meal?.id) return;
    fs.collection('meals').doc(meal.id).set(meal)
      .catch(err => console.error('Firestore meal yazma hatası:', err));
  }

  function removeMealCloud(mealId) {
    saveLocal(db);
    if (!fs) return;
    fs.collection('meals').doc(mealId).delete()
      .catch(err => console.error('Firestore meal silme hatası:', err));
  }

  // Firebase başlat ve canlı dinleyicileri (onSnapshot) aç
  function initCloud(onSync) {
    syncCallback = onSync || (() => {});
    const cfg = window.FIREBASE_CONFIG;
    if (!cfg || !cfg.apiKey || !cfg.projectId || typeof window.firebase === 'undefined') {
      mode = 'demo';
      syncCallback(mode);
      return;
    }

    try {
      mode = 'connecting';
      syncCallback(mode);
      if (!firebase.apps.length) firebase.initializeApp(cfg);
      fs = firebase.firestore();

      // 1) meta/state canlı dinle
      fs.collection('meta').doc('state').onSnapshot((snap) => {
        if (snap.exists) {
          const data = snap.data();
          if (data.players) db.players = data.players;
          if (data.days) db.days = data.days;
          if (Array.isArray(data.weights)) db.weights = data.weights;
          if (data.months) db.months = data.months;
          if (data.challenges) db.challenges = data.challenges;
          saveLocal(db);
        } else {
          // Bulutta henüz döküman yoksa başlangıç verisini yükle
          pushState();
        }
        mode = 'live';
        syncCallback(mode, true);
      }, (err) => {
        console.error('Firestore state dinleme hatası:', err);
        mode = 'error';
        syncCallback(mode);
      });

      // 2) meals koleksiyonunu canlı dinle
      fs.collection('meals').onSnapshot((snap) => {
        const list = [];
        snap.forEach(doc => list.push(doc.data()));
        db.meals = list;
        saveLocal(db);
        mode = 'live';
        syncCallback(mode, true);
      }, (err) => {
        console.error('Firestore meals dinleme hatası:', err);
        mode = 'error';
        syncCallback(mode);
      });
    } catch (err) {
      console.error('Firebase başlatma hatası:', err);
      fs = null;
      mode = 'error';
      syncCallback(mode);
    }
  }

  // Basit PIN özeti (aynı PIN'i düz metin saklamamak için)
  function hashPin(pin, playerId) {
    const str = `gobek-savaslari:${playerId}:${pin}`;
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }

  return {
    initCloud,
    getMode: () => mode,

    getPlayers: () => Object.values(db.players),
    getPlayer: (id) => db.players[id],
    getOpponents: (id) => Object.values(db.players).filter(p => p.id !== id),
    getOpponent: (id) => Object.values(db.players).find(p => p.id !== id),

    addPlayer({ name, avatar, pin }) {
      const count = Object.keys(db.players).length;
      const id = 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
      const color = PALETTE[count % PALETTE.length];
      db.players[id] = {
        id,
        name: String(name || `Oyuncu ${count + 1}`).trim(),
        avatar: avatar || '🔥',
        color,
        pinHash: hashPin(pin, id),
        profile: {},
        createdAt: new Date().toISOString(),
      };
      pushState();
      return db.players[id];
    },

    updatePlayer(id, patch) {
      db.players[id] = { ...db.players[id], ...patch };
      pushState();
      return db.players[id];
    },

    updateProfile(id, patch) {
      const profile = { ...(db.players[id].profile || {}), ...patch };
      return this.updatePlayer(id, { profile });
    },

    // Tartı & vücut ölçümleri
    getWeights(playerId) {
      const list = (db.weights || []).slice().sort((a, b) => a.date.localeCompare(b.date));
      return playerId ? list.filter(w => w.playerId === playerId) : list;
    },
    addWeight(entry) {
      db.weights = db.weights || [];
      const item = {
        id: 'w_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        createdAt: new Date().toISOString(),
        ...entry,
      };
      db.weights = db.weights.filter(w => !(w.playerId === item.playerId && w.date === item.date));
      db.weights.push(item);
      pushState();
      return item;
    },
    deleteWeight(id) {
      db.weights = (db.weights || []).filter(w => w.id !== id);
      pushState();
    },

    // Güncel kilo: son tartı kaydı, yoksa başlangıç kilosu
    getCurrentWeight(id) {
      const list = (db.weights || []).filter(w => w.playerId === id && w.weight)
        .sort((a, b) => a.date.localeCompare(b.date));
      return list.length ? list[list.length - 1].weight : db.players[id]?.profile?.startWeight || null;
    },

    // Günlük alışkanlık kayıtları
    getDayLog(playerId, date) {
      db.days = db.days || {};
      return db.days[`${playerId}_${date}`] || {
        playerId, date, cleanMeals: false, noLateEating: false, exercise: false,
        water: false, waterLiters: 0, workouts: [], burnCalories: 0, steps: 0, cheat: null,
      };
    },
    addWorkout(playerId, date, workout) {
      const cur = this.getDayLog(playerId, date);
      const list = Array.isArray(cur.workouts) ? cur.workouts.slice() : [];
      const item = {
        id: 'ex_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
        createdAt: new Date().toISOString(),
        ...workout,
      };
      // Apple Fitness Kestirmesi aynı gün tekrar gelirse eskisini güncelle (çift yazmasın)
      const filtered = item.source === 'apple_shortcut'
        ? list.filter(w => w.source !== 'apple_shortcut')
        : list;
      filtered.push(item);

      const totalBurn = filtered.reduce((s, w) => s + (w.burn || 0), 0);
      const totalSteps = filtered.reduce((s, w) => s + (w.steps || 0), 0);
      const totalMin = filtered.reduce((s, w) => s + (w.minutes || 0), 0);
      const qualified = totalSteps >= 8000 || totalMin >= 30 || totalBurn >= 200;

      return this.setDayLog(playerId, date, {
        workouts: filtered,
        burnCalories: totalBurn,
        steps: totalSteps,
        exercise: cur.exercise || qualified,
      });
    },
    deleteWorkout(playerId, date, workoutId) {
      const cur = this.getDayLog(playerId, date);
      const list = (cur.workouts || []).filter(w => w.id !== workoutId);
      const totalBurn = list.reduce((s, w) => s + (w.burn || 0), 0);
      const totalSteps = list.reduce((s, w) => s + (w.steps || 0), 0);
      return this.setDayLog(playerId, date, {
        workouts: list,
        burnCalories: totalBurn,
        steps: totalSteps,
      });
    },
    setDayLog(playerId, date, patch) {
      db.days = db.days || {};
      const key = `${playerId}_${date}`;
      db.days[key] = { ...this.getDayLog(playerId, date), ...patch, playerId, date };
      pushState();
      return db.days[key];
    },
    getAllDayLogs: () => Object.values(db.days || {}),

    // Öğünler
    getMeals: () => db.meals || [],
    getMealsByDate(date) {
      return (db.meals || [])
        .filter(m => m.date === date)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    },
    addMeal(meal) {
      db.meals = db.meals || [];
      const item = {
        id: 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        createdAt: new Date().toISOString(),
        reactions: {},
        objection: null,
        ...meal,
      };
      db.meals.push(item);
      pushMeal(item);
      return item;
    },
    deleteMeal(mealId) {
      db.meals = (db.meals || []).filter(m => m.id !== mealId);
      removeMealCloud(mealId);
    },
    toggleMealReaction(mealId, playerId, emoji) {
      const m = (db.meals || []).find(x => x.id === mealId);
      if (!m) return;
      m.reactions = m.reactions || {};
      const list = m.reactions[emoji] || [];
      m.reactions[emoji] = list.includes(playerId)
        ? list.filter(id => id !== playerId)
        : [...list, playerId];
      pushMeal(m);
    },
    addMealObjection(mealId, { by, reason, penalty }) {
      const m = (db.meals || []).find(x => x.id === mealId);
      if (!m) return;
      m.objection = { by, reason, penalty, status: 'pending', createdAt: new Date().toISOString() };
      pushMeal(m);
    },
    resolveMealObjection(mealId, status) {
      const m = (db.meals || []).find(x => x.id === mealId);
      if (!m || !m.objection) return;
      m.objection.status = status;
      m.objection.resolvedAt = new Date().toISOString();
      pushMeal(m);
    },

    // Haftalık meydan okumalar: { "2026-W53": { month: "2026-12", completedBy: { p1: true }, reasons: { p1: "..." } } }
    getChallenges: () => db.challenges || {},
    isChallengeDone(weekKey, playerId) {
      return !!db.challenges?.[weekKey]?.completedBy?.[playerId];
    },
    getChallengeReason(weekKey, playerId) {
      return db.challenges?.[weekKey]?.reasons?.[playerId] || '';
    },
    setChallengeResult(weekKey, monthKey, playerId, done, reason = '') {
      db.challenges = db.challenges || {};
      const entry = db.challenges[weekKey] || { month: monthKey, completedBy: {}, reasons: {} };
      entry.month = entry.month || monthKey;
      entry.completedBy = entry.completedBy || {};
      entry.reasons = entry.reasons || {};
      entry.completedBy[playerId] = !!done;
      if (reason) entry.reasons[playerId] = reason;
      db.challenges[weekKey] = entry;
      pushState();
      return !!entry.completedBy[playerId];
    },
    toggleChallenge(weekKey, monthKey, playerId) {
      const next = !this.isChallengeDone(weekKey, playerId);
      return this.setChallengeResult(weekKey, monthKey, playerId, next);
    },

    // Aylık şampiyonluklar
    getMonths: () => db.months || {},
    getMonthRecord: (ym) => (db.months || {})[ym] || null,
    setMonthRecord(ym, data) {
      db.months = db.months || {};
      db.months[ym] = { ...(db.months[ym] || {}), ...data, updatedAt: new Date().toISOString() };
      pushState();
      return db.months[ym];
    },

    // Gemini API anahtarı (cihaza özel)
    getApiKey: () => localStorage.getItem(API_KEY) || '',
    setApiKey: (k) => k ? localStorage.setItem(API_KEY, k.trim()) : localStorage.removeItem(API_KEY),

    hasPin: (id) => !!db.players[id]?.pinHash,
    setPin(id, pin) { this.updatePlayer(id, { pinHash: hashPin(pin, id) }); },
    checkPin: (id, pin) => db.players[id]?.pinHash === hashPin(pin, id),

    // Oturum (bu cihaza özel)
    getSession: () => localStorage.getItem(SESSION_KEY),
    setSession: (id) => localStorage.setItem(SESSION_KEY, id),
    clearSession: () => localStorage.removeItem(SESSION_KEY),

    // Tüm veriyi sıfırla
    async resetAll() {
      const oldMeals = (db.meals || []).map(m => m.id);
      db = defaultDB();
      saveLocal(db);
      localStorage.removeItem(SESSION_KEY);
      if (fs) {
        pushState();
        oldMeals.forEach(id => removeMealCloud(id));
      }
    },
  };
})();
