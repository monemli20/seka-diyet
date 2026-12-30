/* ==========================================================
   Dashboard — Ana Sayfa & Aylık Cheat Day Rekabet Panosu
   ========================================================== */
const Dashboard = (() => {
  const $ = (s) => document.querySelector(s);

  function cheatDayBanner(p1, s1, p2, s2) {
    const diff = Math.abs(s1.total - s2.total);
    if (diff === 0) {
      return {
        tone: 'tie',
        icon: '🤝',
        title: 'Şu an kafa kafaya berabere!',
        sub: s1.total === 0
          ? 'Ay yeni başladı. İlk puanı toplayan liderliği alır!'
          : `İkiniz de ${s1.total} puandasınız — bu ayın yemeği hâlâ ortada.`,
      };
    }
    const leader = s1.total > s2.total ? p1 : p2;
    const loser = s1.total > s2.total ? p2 : p1;
    return {
      tone: 'lead',
      icon: '🍔',
      title: `Şu an yemeği ${escapeHtml(loser.name)} ısmarlıyor!`,
      sub: `${escapeHtml(leader.name)} ${diff} puan önde · Ay sonu böyle biterse hesap ${escapeHtml(loser.name)}'da.`,
    };
  }

  function barShares(a, b) {
    const va = Math.max(0, a), vb = Math.max(0, b);
    if (va === 0 && vb === 0) return [50, 50];
    const pctA = Math.round((va / (va + vb)) * 100);
    return [Math.max(12, Math.min(88, pctA)), 100 - Math.max(12, Math.min(88, pctA))];
  }

  function render(me) {
    const [p1, p2] = Store.getPlayers();
    const myPlayer = Store.getPlayer(me);
    const ym = Scoring.toMonthKey();
    const today = Scoring.toDateStr();
    const cd = Scoring.monthCountdown();

    const s1 = Scoring.getMonthSummary(p1.id, ym);
    const s2 = Scoring.getMonthSummary(p2.id, ym);
    const banner = cheatDayBanner(p1, s1, p2, s2);
    const [w1, w2] = barShares(s1.total, s2.total);

    const todayLog = Store.getDayLog(me, today);
    const todayPts = Scoring.dayPoints(todayLog);
    const myAnalysis = Body.analyze(myPlayer.profile, Store.getCurrentWeight(me));

    const year = new Date().getFullYear();
    const y1 = Scoring.getYearTotal(p1.id, year);
    const y2 = Scoring.getYearTotal(p2.id, year);
    const wins1 = Scoring.getMonthlyWins(p1.id);
    const wins2 = Scoring.getMonthlyWins(p2.id);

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

      <!-- Kafa Kafaya Aylık Skor Kartı -->
      <div class="card vs-card">
        <div class="month-progress">
          <div class="row-between small muted">
            <span>Ayın ${cd.currentDay}. günü / ${cd.totalDays}</span>
            <span>%${cd.pct}</span>
          </div>
          <div class="progress thin"><div style="width:${cd.pct}%"></div></div>
        </div>

        <div class="vs-grid">
          <div class="vs-player ${s1.total > s2.total ? 'leading' : ''}" style="--pc:${p1.color}">
            <div class="vs-avatar">${p1.avatar}${s1.total > s2.total ? '<span class="crown">👑</span>' : ''}</div>
            <div class="vs-name">${escapeHtml(p1.name)}${p1.id === me ? ' <small>(Sen)</small>' : ''}</div>
            <div class="vs-score">${s1.total}<span>p</span></div>
            <div class="streak-tag">🔥 ${s1.activeStreak} gün seri</div>
          </div>

          <div class="vs-badge">VS</div>

          <div class="vs-player ${s2.total > s1.total ? 'leading' : ''}" style="--pc:${p2.color}">
            <div class="vs-avatar">${p2.avatar}${s2.total > s1.total ? '<span class="crown">👑</span>' : ''}</div>
            <div class="vs-name">${escapeHtml(p2.name)}${p2.id === me ? ' <small>(Sen)</small>' : ''}</div>
            <div class="vs-score">${s2.total}<span>p</span></div>
            <div class="streak-tag">🔥 ${s2.activeStreak} gün seri</div>
          </div>
        </div>

        <div class="tug-bar" title="Aylık puan dağılımı">
          <div style="width:${w1}%;background:${p1.color}"></div>
          <div style="width:${w2}%;background:${p2.color}"></div>
        </div>

        <div class="cheat-banner ${banner.tone}">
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
          <div class="year-col" style="--pc:${p1.color}">
            <span class="dot"></span>
            <b>${escapeHtml(p1.name)}</b>
            <span>${y1} puan · ${wins1} ay</span>
          </div>
          <div class="year-col" style="--pc:${p2.color}">
            <span class="dot"></span>
            <b>${escapeHtml(p2.name)}</b>
            <span>${y2} puan · ${wins2} ay</span>
          </div>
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
