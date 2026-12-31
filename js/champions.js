/* ==========================================================
   Champions — Tam Otomatik 12 Aylık Şampiyonlar Takvimi
   Elle seçim/form yok: her ayın kazananı ve puan farkı
   puan tablosundan otomatik hesaplanır.
   ========================================================== */
const Champions = (() => {
  const $ = (s) => document.querySelector(s);

  const MONTHS_TR = [
    'Ocak','Şubat','Mart','Nisan','Mayıs','Haziran',
    'Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık',
  ];
  const MEDALS = ['🥇', '🥈', '🥉'];

  let selectedYear = new Date().getFullYear();

  function renderMonthCard(ym, idx, players, currentYm) {
    const scored = players
      .map(p => ({ p, score: Scoring.getMonthSummary(p.id, ym).total }))
      .sort((a, b) => b.score - a.score);

    const isCurrent = ym === currentYm;
    const isFuture = ym > currentYm;
    const anyScore = scored.some(x => x.score !== 0);
    const auto = !isCurrent && !isFuture ? Scoring.getAutoMonthWinner(ym) : null;

    let badge = '<span class="m-badge">Bekliyor</span>';
    if (auto) badge = '<span class="m-badge done">Tamamlandı</span>';
    else if (isCurrent) badge = '<span class="m-badge live">Devam Ediyor</span>';
    else if (!isFuture) badge = '<span class="m-badge">Kayıt Yok</span>';

    let resultHtml = '';
    if (auto) {
      resultHtml = `
        <div class="m-result">
          <p class="small">
            ${auto.tie
              ? `Berabere (${auto.scored[0].score}p)`
              : `👑 <b>${escapeHtml(auto.winner.name)}</b> kazandı (${auto.winnerScore}p · +${auto.diff}p fark)${players.length > 1 ? ` · Hesap <b>${escapeHtml(auto.loser.name)}</b>'da` : ''}`}
          </p>
        </div>`;
    } else if (isCurrent && anyScore && scored.length > 1) {
      const tied = scored[0].score === scored[1].score;
      resultHtml = `
        <div class="m-result" style="border-color:var(--border)">
          <p class="small muted">
            ${tied
              ? `Şu an berabere (${scored[0].score}p)`
              : `Şu an önde: <b>${escapeHtml(scored[0].p.name)}</b> (+${scored[0].score - scored[1].score}p fark)`}
          </p>
        </div>`;
    }

    return `
      <article class="card month-card ${isCurrent ? 'current' : ''} ${auto ? 'settled' : ''}">
        <div class="row-between">
          <div class="m-title">
            <span class="m-num">${String(idx + 1).padStart(2, '0')}</span>
            <b>${MONTHS_TR[idx]}</b>
          </div>
          ${badge}
        </div>

        ${(anyScore || isCurrent) ? `
          <div class="m-scores-wrap">
            ${scored.map((x, i) => `
              <span class="m-score-chip" style="color:${x.p.color}">
                ${anyScore ? (MEDALS[i] || `${i + 1}.`) : ''} ${x.p.avatar} ${escapeHtml(x.p.name)}: <b>${x.score}p</b>
              </span>`).join('')}
          </div>` : ''}

        ${resultHtml}
      </article>`;
  }

  function render(me) {
    const players = Store.getPlayers();
    const currentYm = Scoring.toMonthKey();

    const yearRanked = players
      .map(p => ({
        p,
        total: Scoring.getYearTotal(p.id, selectedYear),
        wins: Scoring.getMonthlyWins(p.id, selectedYear),
      }))
      .sort((a, b) => b.total - a.total);

    const maxY = Math.max(1, ...yearRanked.map(x => x.total));
    const hasLeader = yearRanked.length > 1 && yearRanked[0].total > yearRanked[1].total;

    return `
      <div class="date-bar">
        <button type="button" class="icon-btn" id="year-prev" title="Önceki yıl">‹</button>
        <div class="date-center">
          <h1>${selectedYear} Takvimi</h1>
          <p class="muted small">Otomatik aylık sonuçlar ve genel toplam</p>
        </div>
        <button type="button" class="icon-btn" id="year-next" title="Sonraki yıl">›</button>
      </div>

      <!-- Yıllık Genel Liderlik -->
      <div class="card vs-card">
        <div class="lb-list">
          ${yearRanked.map(({ p, total, wins }, i) => {
            const isTop = i === 0 && hasLeader;
            const barW = total > 0 ? Math.max(8, Math.round((total / maxY) * 100)) : 0;
            return `
              <div class="lb-row ${isTop ? 'leading' : ''}" style="--pc:${p.color}">
                <div class="lb-rank">${MEDALS[i] || `${i + 1}.`}</div>
                <div class="lb-avatar">${p.avatar}${isTop ? '<span class="crown-sm">👑</span>' : ''}</div>
                <div class="lb-info">
                  <div class="row-between">
                    <span class="lb-name">${escapeHtml(p.name)}${p.id === me ? ' <small class="muted">(Sen)</small>' : ''}</span>
                    <span class="lb-pts">${total}<small>p</small></span>
                  </div>
                  <div class="lb-bar-wrap">
                    <div class="lb-bar"><div style="width:${barW}%;background:${p.color}"></div></div>
                    <span class="lb-streak">${wins} ay</span>
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>

        <p class="muted small center" style="margin-top:12px">
          ${hasLeader
            ? `${selectedYear} genel toplamda <b>${escapeHtml(yearRanked[0].p.name)}</b> ${yearRanked[0].total - yearRanked[1].total} puan önde.`
            : 'Yıllık genel liderlik şu an eşit.'}
        </p>
      </div>

      <!-- 12 Aylık Otomatik Takvim -->
      <div class="months-list">
        ${MONTHS_TR.map((_, i) => {
          const ym = `${selectedYear}-${String(i + 1).padStart(2, '0')}`;
          return renderMonthCard(ym, i, players, currentYm);
        }).join('')}
      </div>`;
  }

  function bind(me, { rerender }) {
    $('#year-prev').onclick = () => { selectedYear--; rerender(); };
    $('#year-next').onclick = () => { selectedYear++; rerender(); };
  }

  return { render, bind };
})();
