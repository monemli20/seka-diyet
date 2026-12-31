/* ==========================================================
   Reminders — Akıllı Öğün, Su & Gün Sonu Bildirimleri
   - Tarayıcı / PWA Notification API (zaten tamamlanan öğün/su için rahatsız etmez)
   - iPhone & Android kilit ekranı garantisi için tek tıkla .ics Takvim Alarmı
   ========================================================== */
const Reminders = (() => {
  const CFG_KEY = 'gs_reminders_v1';
  const SENT_KEY = 'gs_reminders_sent';
  let timerId = null;

  const DEFAULT_SLOTS = [
    { id: 'breakfast', label: 'Kahvaltı & Su',     time: '09:30', enabled: true,  body: 'Güne başladın mı? İlk bardağını iç, kahvaltını kaydet.' },
    { id: 'lunch',     label: 'Öğle Öğünü',        time: '13:30', enabled: true,  body: 'Öğle yemeğini eklemeyi unutma, kalori açığın takipte.' },
    { id: 'water',     label: 'Su Hatırlatıcısı',  time: '16:30', enabled: true,  body: 'Günlük su hedefine ne kadar kaldı? Bir bardak su iç.' },
    { id: 'dinner',    label: 'Akşam & 20:30',     time: '19:45', enabled: true,  body: '20:30 kuralına 45 dakika kaldı. Akşam öğününü ekle.' },
    { id: 'closeDay',  label: 'Günü Kapat (+15p)', time: '21:15', enabled: true,  body: 'Bugünkü öğünlerini AI ile onaylayıp +15 puanını al!' },
  ];

  function loadConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (saved && Array.isArray(saved.slots)) return saved;
    } catch {}
    return { enabled: false, slots: DEFAULT_SLOTS.map(s => ({ ...s })) };
  }

  function saveConfig(cfg) {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  }

  function isSupported() {
    return typeof window !== 'undefined' && 'Notification' in window;
  }

  function getPermission() {
    return isSupported() ? Notification.permission : 'unsupported';
  }

  async function requestEnable() {
    if (!isSupported()) throw new Error('Bu tarayıcı bildirimleri desteklemiyor. iPhone\'da önce Ana Ekrana Ekle yapmalısın.');
    const perm = await Notification.requestPermission();
    const cfg = loadConfig();
    if (perm === 'granted') {
      cfg.enabled = true;
      saveConfig(cfg);
      start();
      return true;
    }
    cfg.enabled = false;
    saveConfig(cfg);
    throw new Error('Bildirim izni verilmedi. Tarayıcı ayarlarından açabilirsin.');
  }

  function disable() {
    const cfg = loadConfig();
    cfg.enabled = false;
    saveConfig(cfg);
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  function updateSlot(id, patch) {
    const cfg = loadConfig();
    cfg.slots = cfg.slots.map(s => s.id === id ? { ...s, ...patch } : s);
    saveConfig(cfg);
    return cfg;
  }

  // O gün zaten yapılmışsa gereksiz bildirim atma
  function alreadyDoneToday(slotId, playerId) {
    if (!playerId) return false;
    const today = Scoring.toDateStr();
    const log = Store.getDayLog(playerId, today);
    const meals = Store.getMealsByDate(today).filter(m => m.playerId === playerId);

    if (slotId === 'breakfast') return meals.some(m => m.slot === 'breakfast');
    if (slotId === 'lunch') return meals.some(m => m.slot === 'lunch');
    if (slotId === 'dinner') return meals.some(m => m.slot === 'dinner');
    if (slotId === 'water') return !!log.water;
    if (slotId === 'closeDay') return !!log.aiDayVerified || !!log.cleanMeals;
    return false;
  }

  async function fireNotification(title, body) {
    if (getPermission() !== 'granted') return;
    try {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: './icons/icon-192.png',
          badge: './icons/icon-192.png',
          tag: 'seka-diyet-' + title,
        });
        return;
      }
    } catch {}
    try { new Notification(title, { body, icon: './icons/icon-192.png' }); } catch {}
  }

  function checkDue() {
    const cfg = loadConfig();
    if (!cfg.enabled || getPermission() !== 'granted') return;
    const playerId = Store.getSession();
    const now = new Date();
    const today = Scoring.toDateStr(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();

    let sent = {};
    try { sent = JSON.parse(localStorage.getItem(SENT_KEY) || '{}'); } catch {}
    if (sent.date !== today) sent = { date: today, ids: [] };

    for (const slot of cfg.slots) {
      if (!slot.enabled || sent.ids.includes(slot.id)) continue;
      const [hh, mm] = String(slot.time || '09:00').split(':').map(Number);
      const targetMin = hh * 60 + mm;
      // Saat gelmişse ve üzerinden en fazla 45 dk geçmişse gönder
      if (nowMin >= targetMin && nowMin <= targetMin + 45) {
        sent.ids.push(slot.id);
        localStorage.setItem(SENT_KEY, JSON.stringify(sent));
        if (!alreadyDoneToday(slot.id, playerId)) {
          fireNotification(`Seka Diyet · ${slot.label}`, slot.body);
        }
      }
    }
  }

  function start() {
    if (timerId) clearInterval(timerId);
    const cfg = loadConfig();
    if (!cfg.enabled || getPermission() !== 'granted') return;
    checkDue();
    timerId = setInterval(checkDue, 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkDue();
    });
  }

  async function sendTest() {
    if (getPermission() !== 'granted') await requestEnable();
    await fireNotification('Seka Diyet · Bildirim Testi', 'Hatırlatıcılar aktif! Öğün, su ve gün sonu zamanlarında haber vereceğiz.');
  }

  // Telefon kapalıyken bile kesin çalması için günlük tekrarlayan .ics Takvim Alarmı üret
  function downloadCalendarICS() {
    const cfg = loadConfig();
    const activeSlots = cfg.slots.filter(s => s.enabled);
    const today = new Date();
    const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;

    const events = activeSlots.map(s => {
      const [hh, mm] = String(s.time || '09:00').split(':');
      const start = `${ymd}T${hh.padStart(2, '0')}${mm.padStart(2, '0')}00`;
      const endMin = Number(hh) * 60 + Number(mm) + 10;
      const eh = String(Math.floor(endMin / 60) % 24).padStart(2, '0');
      const em = String(endMin % 60).padStart(2, '0');
      const end = `${ymd}T${eh}${em}00`;
      return [
        'BEGIN:VEVENT',
        `UID:seka-diyet-${s.id}@monemli20`,
        `DTSTART:${start}`,
        `DTEND:${end}`,
        'RRULE:FREQ=DAILY;COUNT=365',
        `SUMMARY:Seka Diyet · ${s.label}`,
        `DESCRIPTION:${s.body}`,
        'BEGIN:VALARM',
        'TRIGGER:PT0M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${s.body}`,
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n');
    }).join('\r\n');

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Seka Diyet//Hatirlaticilar//TR',
      events,
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'seka-diyet-hatirlaticilar.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { loadConfig, isSupported, getPermission, requestEnable, disable, updateSlot, start, sendTest, downloadCalendarICS };
})();
