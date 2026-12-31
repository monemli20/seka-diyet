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
    streak7:         20,   // 7 günlük temiz seri bonusu
    weeklyChallenge: 25,   // Haftalık bonus meydan okuma
    lightCheat:     -15,   // Hafif kaçamak
    heavyCheat:     -25,   // Ağır kaçamak
  };

  const WEEKLY_CHALLENGES = [
    { title: 'Sıfır Şekerli & Gazlı İçecek', desc: 'Bu hafta kola, meyve suyu, şekerli çay/kahve ve tatlı içecek yok!' },
    { title: '4 Gün Hareket Şartı', desc: 'Hafta içinde en az 4 gün spor yap veya 8.000+ adım at.' },
    { title: 'Beyaz Ekmeksiz Hafta', desc: '7 gün boyunca beyaz ekmek, pide ve hamur işine dokunma.' },
    { title: 'Hafta Sonu Demir İrade', desc: 'Cumartesi ve Pazar günlerini sıfır kaçamakla kapat.' },
    { title: '5 Gün 20:30 Kuralı', desc: 'Bu hafta en az 5 gün akşam 20:30 sonrası mutfağı kilitle.' },
    { title: 'Su Şampiyonu', desc: 'Bu hafta en az 5 gün günlük su hedefini eksiksiz tamamla.' },
    { title: 'Her Gün Yeşillik', desc: 'Hafta boyunca her gün en az 1 öğünde bol salata veya sebze ye.' },
    { title: 'Kızartmasız 7 Gün', desc: 'Patates kızartması, cips ve yağda kızarmış hiçbir şey yeme.' },
    { title: 'Protein Odaklı Hafta', desc: 'Her ana öğünde mutlaka yumurta, tavuk, balık, et veya yoğurt olsun.' },
    { title: 'Gece Atıştırmasına Son', desc: 'Tüm hafta boyunca gece 21:00 sonrası tek lokma bile yeme.' },
    { title: '3 Gün Tempolu Yürüyüş', desc: 'Bu hafta en az 3 gün 40+ dakika tempolu yürüyüş veya kardiyo yap.' },
    { title: 'Paketsiz Beslenme', desc: '7 gün boyunca marketten paketli abur cubur / bisküvi alma.' },
  ];

  function getWeekInfo(d = new Date()) {
    const dt = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = dt.getUTCDay() || 7;
    dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
    const weekKey = `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    const challenge = WEEKLY_CHALLENGES[(dt.getUTCFullYear() * 53 + weekNo) % WEEKLY_CHALLENGES.length];
    return { weekKey, weekNo, monthKey: toMonthKey(d), ...challenge };
  }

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
    const challengeBonus = Object.values(Store.getChallenges ? Store.getChallenges() : {})
      .filter(c => c.month === ym && c.completedBy?.[playerId])
      .length * RULES.weeklyChallenge;

    return {
      total: habitPoints + penaltyPoints + streakBonus + challengeBonus,
      habitPoints,
      penaltyPoints,
      streakBonus,
      challengeBonus,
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

  // Geçmiş bir ayın (ym < currentYm) kazananını puanlara göre otomatik bul
  function getAutoMonthWinner(ym) {
    if (ym >= toMonthKey()) return null;
    const players = Store.getPlayers();
    if (!players.length) return null;
    const scored = players
      .map(p => ({ p, total: getMonthSummary(p.id, ym).total }))
      .sort((a, b) => b.total - a.total);
    if (scored.every(x => x.total === 0)) return null;
    if (scored.length > 1 && scored[0].total === scored[1].total) return { tie: true, scored };
    return {
      tie: false,
      winner: scored[0].p,
      winnerScore: scored[0].total,
      loser: scored[scored.length - 1].p,
      loserScore: scored[scored.length - 1].total,
      diff: scored[0].total - scored[1].total,
      scored,
    };
  }

  // Kazanılan ay sayısı (geçmiş aylardan otomatik hesaplanır)
  function getMonthlyWins(playerId, year = null) {
    const logs = Store.getAllDayLogs();
    const challenges = Object.values(Store.getChallenges ? Store.getChallenges() : {});
    const ymSet = new Set();
    logs.forEach(l => { if (l.date) ymSet.add(l.date.slice(0, 7)); });
    challenges.forEach(c => { if (c.month) ymSet.add(c.month); });

    let wins = 0;
    ymSet.forEach(ym => {
      if (year && !ym.startsWith(`${year}-`)) return;
      const res = getAutoMonthWinner(ym);
      if (res && !res.tie && res.winner.id === playerId) wins++;
    });
    return wins;
  }

  return {
    RULES,
    toDateStr,
    toMonthKey,
    formatMonthLabel,
    monthCountdown,
    getWeekInfo,
    dayPoints,
    isCleanDay,
    getActiveStreak,
    getMonthSummary,
    getYearTotal,
    getAutoMonthWinner,
    getMonthlyWins,
  };
})();
