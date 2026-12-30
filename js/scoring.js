/* ==========================================================
   Scoring — Puanlama & Seri (Streak) Motoru
   Tüm sekmeler (Ana Sayfa, Öğünler, Şampiyonlar) burayı kullanır.
   ========================================================== */
const Scoring = (() => {
  const RULES = {
    cleanMeals:   15,   // Temiz beslenme & öğün kaydı
    noLateEating: 5,    // Gece 20:30 sonrası mutfağı kapatma
    exercise:     10,   // 8.000+ adım veya spor
    water:        5,    // Su hedefi (2.5 - 3L)
    streak7:      20,   // 7 günlük temiz seri bonusu
    lightCheat:  -15,   // Hafif kaçamak
    heavyCheat:  -25,   // Ağır kaçamak
  };

  const MONTHS_TR = [
    'Ocak','Şubat','Mart','Nisan','Mayıs','Haziran',
    'Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık',
  ];

  // Yerel saat dilimine göre YYYY-MM-DD
  function toDateStr(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function toMonthKey(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function formatMonthLabel(ym) {
    const [y, m] = ym.split('-').map(Number);
    return `${MONTHS_TR[m - 1]} ${y}`;
  }

  function monthCountdown(now = new Date()) {
    const y = now.getFullYear(), m = now.getMonth();
    const totalDays = new Date(y, m + 1, 0).getDate();
    const currentDay = now.getDate();
    const daysLeft = totalDays - currentDay;
    const pct = Math.round((currentDay / totalDays) * 100);
    return { totalDays, currentDay, daysLeft, pct };
  }

  // Bir günün kabul edilmiş itiraz cezaları toplamı
  function acceptedObjectionPenalty(playerId, date) {
    return Store.getMeals()
      .filter(m => m.playerId === playerId && m.date === date && m.objection?.status === 'accepted')
      .reduce((sum, m) => sum + (m.objection.penalty || RULES.lightCheat), 0);
  }

  function dayPoints(log) {
    if (!log) return 0;
    let pts = 0;
    if (log.cleanMeals) pts += RULES.cleanMeals;
    if (log.noLateEating) pts += RULES.noLateEating;
    if (log.exercise) pts += RULES.exercise;
    if (log.water) pts += RULES.water;
    if (log.cheat === 'light') pts += RULES.lightCheat;
    if (log.cheat === 'heavy') pts += RULES.heavyCheat;
    pts += acceptedObjectionPenalty(log.playerId, log.date);
    return pts;
  }

  function isCleanDay(log) {
    if (!log) return false;
    const hasPenalty = acceptedObjectionPenalty(log.playerId, log.date) < 0;
    return !!log.cleanMeals && !log.cheat && !hasPenalty;
  }

  function prevDateStr(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d - 1);
    return toDateStr(dt);
  }

  // Aktif ardışık temiz gün serisi (bugün henüz girilmemişse dünden geriye sayar)
  function getActiveStreak(playerId, todayStr = toDateStr()) {
    let cursor = todayStr;
    if (!isCleanDay(Store.getDayLog(playerId, cursor))) {
      cursor = prevDateStr(cursor);
    }
    let streak = 0;
    for (let i = 0; i < 366; i++) {
      if (!isCleanDay(Store.getDayLog(playerId, cursor))) break;
      streak++;
      cursor = prevDateStr(cursor);
    }
    return streak;
  }

  // Belirli bir ay (YYYY-MM) için puan özeti
  function getMonthSummary(playerId, ym = toMonthKey()) {
    const logs = Store.getAllDayLogs()
      .filter(l => l.playerId === playerId && l.date.startsWith(ym))
      .sort((a, b) => a.date.localeCompare(b.date));

    let habitPoints = 0;
    let penaltyPoints = 0;
    let cleanDays = 0;
    let run = 0;
    let prevDate = null;
    let streakBonusesCount = 0;

    logs.forEach(l => {
      if (l.cleanMeals) habitPoints += RULES.cleanMeals;
      if (l.noLateEating) habitPoints += RULES.noLateEating;
      if (l.exercise) habitPoints += RULES.exercise;
      if (l.water) habitPoints += RULES.water;
      if (l.cheat === 'light') penaltyPoints += RULES.lightCheat;
      if (l.cheat === 'heavy') penaltyPoints += RULES.heavyCheat;
      penaltyPoints += acceptedObjectionPenalty(playerId, l.date);

      if (isCleanDay(l)) {
        cleanDays++;
        const consecutive = prevDate && prevDateStr(l.date) === prevDate;
        run = consecutive ? run + 1 : 1;
        prevDate = l.date;
        if (run % 7 === 0) streakBonusesCount++;
      } else {
        run = 0;
        prevDate = null;
      }
    });

    const streakBonus = streakBonusesCount * RULES.streak7;
    return {
      total: habitPoints + penaltyPoints + streakBonus,
      habitPoints,
      penaltyPoints,
      streakBonus,
      streakBonusesCount,
      cleanDays,
      activeStreak: getActiveStreak(playerId),
    };
  }

  // 1 Yıllık (tüm aylar) genel toplam
  function getYearTotal(playerId, year = new Date().getFullYear()) {
    const players = Store.getPlayers();
    let total = 0;
    for (let m = 1; m <= 12; m++) {
      const ym = `${year}-${String(m).padStart(2, '0')}`;
      const live = getMonthSummary(playerId, ym).total;
      const rec = Store.getMonthRecord ? Store.getMonthRecord(ym) : null;
      let saved = null;
      if (rec?.scores && rec.scores[playerId] != null) saved = rec.scores[playerId];
      else if (rec && players[0]?.id === playerId) saved = rec.score1;
      else if (rec && players[1]?.id === playerId) saved = rec.score2;
      total += live !== 0 ? live : (saved || 0);
    }
    return total;
  }

  // Kazanılan ay sayısı (kapanmış aylar)
  function getMonthlyWins(playerId) {
    return Object.values(Store.getMonths()).filter(m => m.winnerId === playerId).length;
  }

  return {
    RULES,
    toDateStr,
    toMonthKey,
    formatMonthLabel,
    monthCountdown,
    dayPoints,
    isCleanDay,
    getActiveStreak,
    getMonthSummary,
    getYearTotal,
    getMonthlyWins,
  };
})();
