/* ==========================================================
   Dashboard — Ana Sayfa & Çok Kişili Aylık Liderlik Panosu
   ========================================================== */
const Dashboard = (() => {
  const $ = (s) => document.querySelector(s);
  const MEDALS = ['🥇', '🥈', '🥉'];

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

    const pills = [
      { key: 'cleanMeals',   label: '🥗 Temiz Öğün',   pts: '+15', done: todayLog.cleanMeals },
      { key: 'noLateEating', label: '🌙 20:30 Kuralı', pts: '+5',  done: todayLog.noLateEating },
      { key: 'exercise',     label: '🏃 Hareket',      pts: '+10', done: todayLog.exercise },
      { key: 'water',        label: '💧 Su Hedefi',    pts: '+5',  done: todayLog.water },
    ];

    return `
      <div class="row-between" style="margin-bottom:12px">
        <h1 class="section-title" style="margin:0">${Scoring.formatMonthLabel(ym)}</h1>
        <span class="countdown-pill">⏳ ${cd.daysLeft === 0 ? 'Son gün!' : `${cd.daysLeft} gün kaldı`}</span>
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
                    <span class="lb-name">${escapeHtml(p.name)}${p.id === me ? ' <small class="muted">(Sen)</small>' : ''}</span>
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
          <h2 style="margin:0">⚡ Bugünkü Durumun</h2>
          <span class="today-pts ${todayPts > 0 ? 'pos' : todayPts < 0 ? 'neg' : ''}">${todayPts > 0 ? '+' : ''}${todayPts} puan</span>
        </div>

        <div class="habit-pills">
          ${pills.map(h => `
            <div class="habit-pill ${h.done ? 'done' : ''}">
              <span>${h.label}</span>
              <b>${h.done ? '✓' : h.pts}</b>
            </div>`).join('')}
        </div>
        ${todayLog.cheat ? `<p class="cheat-warn">⚠️ Bugün ${todayLog.cheat === 'heavy' ? 'ağır (-25p)' : 'hafif (-15p)'} kaçamak işlendi.</p>` : ''}

        <button class="btn-primary" id="dash-go-meals" style="margin-top:12px">🍽️ Öğün & Alışkanlık Gir</button>
      </div>

      <!-- Kişisel Hedef Göstergesi (Puandan Bağımsız) -->
      <div class="card mini-body-card" id="dash-go-profile">
        <div class="row-between">
          <div>
            <p class="muted small">Kişisel İdeal Kilo Göstergesi (Puana etki etmez)</p>
            ${myAnalysis
              ? `<p class="mini-body-val"><b>${myAnalysis.weight} kg</b> ➜ <span class="accent">${myAnalysis.idealWeight} kg</span> · %${myAnalysis.progress}</p>`
              : `<p class="mini-body-val">Yaş ve boyunu gir, hedefini görelim →</p>`}
          </div>
          <span class="chevron">›</span>
        </div>
        ${myAnalysis ? `<div class="progress thin" style="margin-top:8px"><div style="width:${myAnalysis.progress}%"></div></div>` : ''}
      </div>

      <!-- 1 Yıllık Genel Maraton -->
      <div class="card year-card" id="dash-go-champions">
        <div class="row-between" style="margin-bottom:10px">
          <h2 style="margin:0">🏆 ${year} Genel Maraton</h2>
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

  function bind(me, { navigate }) {
    $('#dash-go-meals').onclick = () => navigate('meals');
    $('#dash-go-profile').onclick = () => navigate('profile');
    $('#dash-go-champions').onclick = () => navigate('champions');
  }

  return { render, bind };
})();
