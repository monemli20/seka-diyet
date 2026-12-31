/* ==========================================================
   Dashboard — Ana Sayfa & Çok Kişili Aylık Liderlik Panosu
   ========================================================== */
const Dashboard = (() => {
  const $ = (s) => document.querySelector(s);
  const MEDALS = ['🥇', '🥈', '🥉'];
  const COACH_KEY = 'gs_weekly_coach';
  let coachLoading = false;

  function loadCoach(me) {
    try {
      const all = JSON.parse(localStorage.getItem(COACH_KEY) || '{}');
      return all[me] || null;
    } catch { return null; }
  }
  function saveCoach(me, report) {
    try {
      const all = JSON.parse(localStorage.getItem(COACH_KEY) || '{}');
      all[me] = report;
      localStorage.setItem(COACH_KEY, JSON.stringify(all));
    } catch {}
  }

  function cheatDayBanner(ranked) {
    if (ranked.length < 2) {
      return {
        tone: 'tie',
        icon: '🤝',
        title: 'Yarışa arkadaşlarını davet et!',
        sub: 'Giriş ekranındaki "Yeni Oyuncu Katıl" butonuyla herkes katılabilir.',
      };
    }
    const first = ranked[0];
    const last = ranked[ranked.length - 1];
    const diff = first.summary.total - last.summary.total;

    if (diff === 0) {
      return {
        tone: 'tie',
        icon: '🤝',
        title: 'Şu an herkes kafa kafaya berabere!',
        sub: first.summary.total === 0
          ? 'Ay yeni başladı. İlk puanı toplayan liderliği alır!'
          : `Herkes ${first.summary.total} puanda — bu ayın yemeği hâlâ ortada.`,
      };
    }
    return {
      tone: 'lead',
      icon: '🍔',
      title: `Şu an yemeği ${escapeHtml(last.player.name)} ısmarlıyor!`,
      sub: `Lider ${escapeHtml(first.player.name)} (${first.summary.total}p) · Son sıradaki ${escapeHtml(last.player.name)} ile fark ${diff} puan.`,
    };
  }

  function render(me) {
    const players = Store.getPlayers();
    const myPlayer = Store.getPlayer(me);
    const ym = Scoring.toMonthKey();
    const today = Scoring.toDateStr();
    const cd = Scoring.monthCountdown();

    const ranked = players
      .map(player => ({ player, summary: Scoring.getMonthSummary(player.id, ym) }))
      .sort((a, b) => b.summary.total - a.summary.total);

    const maxScore = Math.max(1, ...ranked.map(r => r.summary.total));
    const banner = cheatDayBanner(ranked);

    const todayLog = Store.getDayLog(me, today);
    const todayPts = Scoring.dayPoints(todayLog);
    const myAnalysis = Body.analyze(myPlayer.profile, Store.getCurrentWeight(me));

    const year = new Date().getFullYear();
    const yearRanked = players
      .map(p => ({ p, total: Scoring.getYearTotal(p.id, year), wins: Scoring.getMonthlyWins(p.id) }))
      .sort((a, b) => b.total - a.total);

    const week = Scoring.getWeekInfo();
    const myChalDone = Store.isChallengeDone(week.weekKey, me);
    const myChalReason = Store.getChallengeReason(week.weekKey, me);
    const chalFinishers = players.filter(p => Store.isChallengeDone(week.weekKey, p.id));
    const waterTarget = myAnalysis?.water || 2.5;
    const waterLiters = Math.round((todayLog.waterLiters || (todayLog.water ? waterTarget : 0)) * 100) / 100;
    const coach = loadCoach(me);

    const todayMeals = Store.getMealsByDate(today).filter(m => m.playerId === me);
    const eatenCal = todayMeals.reduce((s, m) => s + (m.calories || 0), 0);
    const burnCal = todayLog.burnCalories || 0;
    const deficit = myAnalysis ? Math.round(myAnalysis.tdee + burnCal - eatenCal) : null;

    const pills = [
      { key: 'cleanMeals',   label: 'Temiz Öğün',   pts: '+15', done: todayLog.cleanMeals },
      { key: 'noLateEating', label: '20:30 Kuralı', pts: '+5',  done: todayLog.noLateEating },
      { key: 'exercise',     label: burnCal ? `Spor (−${burnCal}k)` : 'Hareket', pts: '+10', done: todayLog.exercise },
      { key: 'water',        label: `Su (${waterLiters}/${waterTarget}L)`, pts: '+5', done: todayLog.water },
    ];

    return `
      <div class="row-between" style="margin-bottom:12px">
        <h1 class="section-title" style="margin:0">${Scoring.formatMonthLabel(ym)}</h1>
        <span class="countdown-pill">${cd.daysLeft === 0 ? 'Son gün' : `${cd.daysLeft} gün kaldı`}</span>
      </div>

      <!-- Aylık Liderlik Tablosu -->
      <div class="card vs-card">
        <div class="month-progress">
          <div class="row-between small muted">
            <span>Ayın ${cd.currentDay}. günü / ${cd.totalDays} · ${players.length} yarışmacı</span>
            <span>%${cd.pct}</span>
          </div>
          <div class="progress thin"><div style="width:${cd.pct}%"></div></div>
        </div>

        <div class="lb-list">
          ${ranked.map(({ player: p, summary: s }, i) => {
            const isLeader = i === 0 && s.total > 0 && (ranked.length === 1 || s.total > ranked[1].summary.total);
            const barW = s.total > 0 ? Math.max(8, Math.round((s.total / maxScore) * 100)) : 0;
            return `
              <div class="lb-row ${isLeader ? 'leading' : ''}" style="--pc:${p.color}">
                <div class="lb-rank">${MEDALS[i] || `${i + 1}.`}</div>
                <div class="lb-avatar">${p.avatar}${isLeader ? '<span class="crown-sm">👑</span>' : ''}</div>
                <div class="lb-info">
                  <div class="row-between">
                    <span class="lb-name">${escapeHtml(p.name)}${p.id === me ? ' <small class="muted">(Sen)</small>' : ''} <span class="lb-badges">${Badges.earnedIcons(p.id, 3)}</span></span>
                    <span class="lb-pts">${s.total}<small>p</small></span>
                  </div>
                  <div class="lb-bar-wrap">
                    <div class="lb-bar"><div style="width:${barW}%;background:${p.color}"></div></div>
                    <span class="lb-streak">🔥 ${s.activeStreak}g</span>
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>

        <div class="cheat-banner ${banner.tone}" style="margin-top:14px">
          <span class="cheat-icon">${banner.icon}</span>
          <div>
            <p class="cheat-title">${banner.title}</p>
            <p class="muted small">${banner.sub}</p>
          </div>
        </div>
      </div>

      <!-- Bugünkü Durumum -->
      <div class="card">
        <div class="row-between" style="margin-bottom:10px">
          <h2 style="margin:0">Bugünkü Durum</h2>
          <span class="today-pts ${todayPts > 0 ? 'pos' : todayPts < 0 ? 'neg' : ''}">${todayPts > 0 ? '+' : ''}${todayPts} p</span>
        </div>

        <div class="habit-pills">
          ${pills.map(h => `
            <div class="habit-pill ${h.done ? 'done' : ''}">
              <span>${h.label}</span>
              <b>${h.done ? '✓' : h.pts}</b>
            </div>`).join('')}
        </div>
        ${(myAnalysis && (eatenCal > 0 || burnCal > 0)) ? `
          <div class="dash-cal-strip">
            <span>Alınan <b>${eatenCal}</b> kcal</span>
            ${burnCal ? `<span>Spor <b>−${burnCal}</b> kcal</span>` : ''}
            <span class="${deficit >= 0 ? 'good' : 'bad'}"><b>${deficit >= 0 ? `${deficit} kcal açık` : `+${Math.abs(deficit)} kcal fazla`}</b></span>
          </div>` : ''}
        ${todayLog.cheat ? `<p class="cheat-warn">Bugün ${todayLog.cheat === 'heavy' ? 'ağır (−25p)' : 'hafif (−15p)'} kaçamak işlendi.</p>` : ''}

        <button class="btn-primary" id="dash-go-meals" style="margin-top:12px">Günlük Kayıt Ekle</button>
      </div>

      <!-- Haftalık Bonus Meydan Okuma & AI Değerlendirme (Tek Birleşik Akış) -->
      <div class="card challenge-card ${myChalDone ? 'done' : ''}">
        <div class="row-between" style="margin-bottom:6px">
          <span class="chal-tag">Hafta ${week.weekNo} · Meydan Okuma · AI Onaylı</span>
          <span class="chal-pts">${myChalDone ? '✓ +25p' : `+${Scoring.RULES.weeklyChallenge}p`}</span>
        </div>
        <h2 style="margin-bottom:4px">${week.title}</h2>
        <p class="muted small">${week.desc}</p>
        ${myChalReason ? `<p class="small" style="margin-top:8px;color:${myChalDone ? 'var(--green)' : 'var(--muted)'}">${escapeHtml(myChalReason)}</p>` : ''}
        ${chalFinishers.length ? `
          <p class="small" style="margin-top:8px">
            Tamamlayanlar: ${chalFinishers.map(p => `${p.avatar} <b>${escapeHtml(p.name)}</b>`).join(' · ')}
          </p>` : ''}

        ${coach ? `
          <div class="coach-tips">
            <div>${escapeHtml(coach.summary)}</div>
            <div><b>Güçlü yanın:</b> ${escapeHtml(coach.strength)}</div>
            <div><b>Önümüzdeki hafta:</b> ${escapeHtml(coach.tip)}</div>
          </div>` : ''}

        <button type="button" class="${myChalDone ? 'btn-secondary' : 'btn-primary'}" id="btn-ai-coach" style="margin-top:12px" ${coachLoading ? 'disabled' : ''}>
          ${coachLoading ? 'Hafta değerlendiriliyor...' : (coach ? 'Haftalık Raporu & Görevi Yenile' : 'Haftamı Yorumla & Görevi Onayla (+25p)')}
        </button>
      </div>

      <!-- Kişisel Hedef Göstergesi (Puandan Bağımsız) -->
      <div class="card mini-body-card" id="dash-go-profile">
        <div class="row-between">
          <div>
            <p class="muted small">${myAnalysis?.hasCustomGoal ? 'Hedef Kilo Göstergesi' : 'İdeal Kilo Göstergesi'} (puana etki etmez)</p>
            ${myAnalysis
              ? `<p class="mini-body-val"><b>${myAnalysis.weight} kg</b> → <span class="accent">${myAnalysis.goalWeight} kg</span> · %${myAnalysis.progress}</p>`
              : `<p class="mini-body-val">Yaş ve boyunu gir, hedefini görelim →</p>`}
          </div>
          <span class="chevron">›</span>
        </div>
        ${myAnalysis ? `<div class="progress thin" style="margin-top:8px"><div style="width:${myAnalysis.progress}%"></div></div>` : ''}
      </div>

      <!-- 1 Yıllık Genel Maraton -->
      <div class="card year-card" id="dash-go-champions">
        <div class="row-between" style="margin-bottom:10px">
          <h2 style="margin:0">${year} Genel Toplam</h2>
          <span class="muted small">Detay ›</span>
        </div>
        <div class="year-grid">
          ${yearRanked.map(({ p, total, wins }) => `
            <div class="year-col" style="--pc:${p.color}">
              <span class="dot"></span>
              <b>${p.avatar} ${escapeHtml(p.name)}</b>
              <span>${total} puan · ${wins} ay</span>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function bind(me, { rerender, navigate, toast }) {
    $('#dash-go-meals').onclick = () => navigate('meals');
    $('#dash-go-profile').onclick = () => navigate('profile');
    $('#dash-go-champions').onclick = () => navigate('champions');

    const btnCoach = $('#btn-ai-coach');
    if (btnCoach) {
      btnCoach.onclick = async () => {
        if (!Store.getApiKey()) {
          toast('Önce Profil sekmesinden Gemini anahtarını gir');
          return;
        }
        coachLoading = true;
        rerender();
        try {
          const p = Store.getPlayer(me);
          const week = Scoring.getWeekInfo();
          const dates = [];
          const now = new Date();
          for (let i = 0; i < 7; i++) {
            const d = new Date(now); d.setDate(d.getDate() - i);
            dates.push(Scoring.toDateStr(d));
          }
          const logs = dates.map(d => Store.getDayLog(me, d));
          const allMyMeals = Store.getMeals().filter(m => m.playerId === me && dates.includes(m.date));
          const loggedDays = dates.filter((d, i) =>
            allMyMeals.some(m => m.date === d) || logs[i].cleanMeals || logs[i].exercise || logs[i].water
          ).length;
          const cleanDays = logs.filter(l => Scoring.isCleanDay(l)).length;
          const lateRuleDays = logs.filter(l => l.noLateEating).length;
          const exerciseDays = logs.filter(l => l.exercise).length;
          const waterDays = logs.filter(l => l.water).length;
          const cheats = logs.filter(l => l.cheat).length;
          const mealsSample = allMyMeals.slice(-12).map(m => `${m.date}: ${m.text}`);
          const curW = Store.getCurrentWeight(me);
          const startW = p.profile?.startWeight;
          const weightText = curW && startW ? `Başlangıç ${startW} kg, güncel ${curW} kg` : '';

          const report = await AI.generateWeeklyReport({
            name: p.name, loggedDays, cleanDays, lateRuleDays, exerciseDays, waterDays, cheats,
            mealsSample, weightText, challenge: { title: week.title, desc: week.desc },
          });
          saveCoach(me, report);
          // Haftalık meydan okumayı AI kararına göre otomatik güncelle (+25p)
          Store.setChallengeResult(week.weekKey, week.monthKey, me, report.challengeCompleted, report.challengeReason);
          toast(report.challengeCompleted
            ? 'Rapor hazır · Haftalık meydan okuma AI ile onaylandı (+25p)!'
            : 'Haftalık raporun hazır');
        } catch (err) {
          toast(err.message || 'Haftalık rapor oluşturulamadı');
        } finally {
          coachLoading = false;
          rerender();
        }
      };
    }
  }

  return { render, bind };
})();
