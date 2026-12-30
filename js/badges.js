/* ==========================================================
   Badges — Kalıcı Rozet / Başarım Sistemi
   Mevcut kayıtlardan anlık hesaplanır (ekstra veri şişirmez).
   ========================================================== */
const Badges = (() => {
  function bestCleanStreak(playerId) {
    const logs = Store.getAllDayLogs()
      .filter(l => l.playerId === playerId && Scoring.isCleanDay(l))
      .sort((a, b) => a.date.localeCompare(b.date));
    let best = 0, run = 0, prev = null;
    for (const l of logs) {
      if (prev) {
        const [y, m, d] = l.date.split('-').map(Number);
        const expected = Scoring.toDateStr(new Date(y, m - 1, d - 1));
        run = expected === prev ? run + 1 : 1;
      } else {
        run = 1;
      }
      prev = l.date;
      if (run > best) best = run;
    }
    return best;
  }

  function evaluate(playerId) {
    const p = Store.getPlayer(playerId);
    const days = Store.getAllDayLogs().filter(l => l.playerId === playerId);
    const meals = Store.getMeals().filter(m => m.playerId === playerId);
    const weights = Store.getWeights(playerId);
    const challenges = Object.values(Store.getChallenges ? Store.getChallenges() : {})
      .filter(c => c.completedBy?.[playerId]).length;
    const wins = Scoring.getMonthlyWins(playerId);

    const waterDays = days.filter(d => d.water).length;
    const bestStreak = bestCleanStreak(playerId);
    const aiCleanCount = meals.filter(m => m.aiVerdict === 'clean').length;

    const startW = p?.profile?.startWeight || weights[0]?.weight || null;
    const curW = Store.getCurrentWeight(playerId);
    const lostKg = (startW && curW) ? Math.max(0, startW - curW) : 0;

    const waists = weights.filter(w => w.waist != null);
    const lostWaist = waists.length >= 2 ? Math.max(0, waists[0].waist - waists[waists.length - 1].waist) : 0;

    return [
      { id: 'first_meal', icon: '🚀', name: 'İlk Adım',      desc: 'İlk öğününü kaydet',               unlocked: meals.length >= 1 },
      { id: 'water_7',    icon: '💧', name: 'Su Canavarı',   desc: '7 gün su hedefini tamamla',        unlocked: waterDays >= 7 },
      { id: 'streak_7',   icon: '🔥', name: 'Demir İrade',   desc: '7 gün üst üste temiz seri',        unlocked: bestStreak >= 7 },
      { id: 'streak_14',  icon: '⚡', name: 'Durdurulamaz',  desc: '14 gün üst üste temiz seri',       unlocked: bestStreak >= 14 },
      { id: 'ai_5',       icon: '🤖', name: 'Hakem Onaylı',  desc: 'AI Hakemden 5 temiz onay al',      unlocked: aiCleanCount >= 5 },
      { id: 'lost_2',     icon: '⚖️', name: 'İlk 2 Kilo',    desc: 'Başlangıçtan en az 2 kg ver',      unlocked: lostKg >= 2 },
      { id: 'lost_5',     icon: '🏅', name: 'İlk 5 Kilo',    desc: 'Başlangıçtan en az 5 kg ver',      unlocked: lostKg >= 5 },
      { id: 'waist_4',    icon: '📏', name: 'Göbek Avcısı',  desc: 'Bel çevresinden en az 4 cm incel', unlocked: lostWaist >= 4 },
      { id: 'chal_2',     icon: '🎯', name: 'Görev Ustası',  desc: '2 haftalık meydan okuma bitir',    unlocked: challenges >= 2 },
      { id: 'champ_1',    icon: '👑', name: 'Ay Şampiyonu',  desc: 'En az 1 ay şampiyonu ol',          unlocked: wins >= 1 },
    ];
  }

  function earnedIcons(playerId, max = 4) {
    return evaluate(playerId).filter(b => b.unlocked).slice(0, max).map(b => b.icon).join('');
  }

  return { evaluate, earnedIcons };
})();
