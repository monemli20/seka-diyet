/* ==========================================================
   Champions — Çok Kişili 12 Aylık Şampiyonlar Takvimi,
               Cheat Day Yemek Kaydı ve 1 Yıllık Genel Liderlik
   ========================================================== */
const Champions = (() => {
  const $ = (s) => document.querySelector(s);

  const MONTHS_TR = [
    'Ocak','Şubat','Mart','Nisan','Mayıs','Haziran',
    'Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık',
  ];
  const MEDALS = ['🥇', '🥈', '🥉'];

  let selectedYear = new Date().getFullYear();
  let editingMonth = null;

  function monthScoreFor(player, ym, rec, allPlayers) {
    const live = Scoring.getMonthSummary(player.id, ym).total;
    if (live !== 0) return live;
    if (rec?.scores && rec.scores[player.id] != null) return rec.scores[player.id];
    if (rec && allPlayers[0]?.id === player.id && rec.score1 != null) return rec.score1;
    if (rec && allPlayers[1]?.id === player.id && rec.score2 != null) return rec.score2;
    return 0;
  }

  function renderMonthCard(ym, idx, players, currentYm) {
    const rec = Store.getMonthRecord(ym);
    const scored = players
      .map(p => ({ p, score: monthScoreFor(p, ym, rec, players) }))
      .sort((a, b) => b.score - a.score);

    const isCurrent = ym === currentYm;
    const isFuture = ym > currentYm;
    const isEditing = editingMonth === ym;
    const anyScore = scored.some(x => x.score !== 0);

    const allEqual = scored.length > 1 && scored[0].score === scored[scored.length - 1].score;
    const autoWinner = allEqual ? 'tie' : scored[0]?.p.id;
    const autoLoser = allEqual ? '' : scored[scored.length - 1]?.p.id;

    let badge = '<span class="m-badge future">⏳ Bekliyor</span>';
    if (rec?.winnerId) badge = '<span class="m-badge done">🏆 Kapanmış</span>';
    else if (isCurrent) badge = '<span class="m-badge live">🔴 Devam Ediyor</span>';
    else if (!isFuture && anyScore) badge = '<span class="m-badge pending">⚡ Hesaplaşma</span>';
    else if (!isFuture) badge = '<span class="m-badge empty">Kayıt Yok</span>';

    const winner = rec?.winnerId && rec.winnerId !== 'tie' ? Store.getPlayer(rec.winnerId) : null;
    const loser = rec?.loserId ? Store.getPlayer(rec.loserId)
      : (winner && players.length === 2 ? Store.getOpponent(winner.id) : null);

    const formHtml = isEditing ? `
      <form class="m-form" data-mform="${ym}">
        <p class="small" style="font-weight:700;margin-bottom:8px">🍽️ ${MONTHS_TR[idx]} ${selectedYear} — Hesaplaşma & Cheat Day</p>
        <label class="field" style="margin-bottom:10px">
          <span>Ayın Kazananı (1.)</span>
          <select name="winnerId">
            ${scored.map(x => `<option value="${x.p.id}" ${(rec?.winnerId || autoWinner) === x.p.id ? 'selected' : ''}>${x.p.avatar} ${escapeHtml(x.p.name)} (${x.score}p)</option>`).join('')}
            <option value="tie" ${(rec?.winnerId || autoWinner) === 'tie' ? 'selected' : ''}>🤝 Berabere</option>
          </select>
        </label>
        <label class="field" style="margin-bottom:10px">
          <span>Yemeği Ismarlayan (Sonuncu)</span>
          <select name="loserId">
            <option value="">— Seçilmedi —</option>
            ${scored.slice().reverse().map(x => `<option value="${x.p.id}" ${(rec?.loserId || autoLoser) === x.p.id ? 'selected' : ''}>${x.p.avatar} ${escapeHtml(x.p.name)} (${x.score}p)</option>`).join('')}
          </select>
        </label>
        <label class="field" style="margin-bottom:10px">
          <span>Ismarlanan Cheat Day Yemeği</span>
          <input name="cheatMeal" maxlength="100" value="${escapeHtml(rec?.cheatMeal || '')}" placeholder="Örn: İskender + Künefe / Burger Menü" />
        </label>
        <label class="ai-apply-check" style="margin:0 0 10px;padding:0;border:0">
          <input type="checkbox" name="paid" ${rec?.paid ? 'checked' : ''} />
          <span>Yemek ısmarlandı / hesap ödendi ✅</span>
        </label>
        <div class="btn-row" style="margin-bottom:0">
          <button type="submit" class="btn-primary" style="padding:10px">Kaydet</button>
          <button type="button" class="btn-secondary" style="padding:10px" data-mcancel>Vazgeç</button>
        </div>
      </form>` : '';

    return `
      <article class="card month-card ${isCurrent ? 'current' : ''} ${rec?.winnerId ? 'settled' : ''}">
        <div class="row-between">
          <div class="m-title">
            <span class="m-num">${String(idx + 1).padStart(2, '0')}</span>
            <b>${MONTHS_TR[idx]}</b>
          </div>
          ${badge}
        </div>

        <div class="m-scores-wrap">
          ${scored.map((x, i) => `
            <span class="m-score-chip" style="color:${x.p.color}">
              ${anyScore ? (MEDALS[i] || `${i + 1}.`) : ''} ${x.p.avatar} ${escapeHtml(x.p.name)}: <b>${x.score}p</b>
            </span>`).join('')}
        </div>

        ${rec?.winnerId ? `
          <div class="m-result">
            <p class="small">
              ${winner
                ? `👑 <b>${escapeHtml(winner.name)}</b> kazandı${loser ? ` · Hesap <b>${escapeHtml(loser.name)}</b>'da` : ''}`
                : '🤝 Ay berabere bitti!'}
            </p>
            ${rec.cheatMeal ? `
              <div class="row-between" style="margin-top:6px">
                <span class="small">🍔 <b>${escapeHtml(rec.cheatMeal)}</b></span>
                <button type="button" class="paid-pill ${rec.paid ? 'paid' : ''}" data-toggle-paid="${ym}">
                  ${rec.paid ? '✅ Ödendi' : '⏳ Borçlu'}
                </button>
              </div>` : ''}
          </div>` : ''}

        ${!isFuture && !isEditing ? `
          <button type="button" class="m-edit-btn" data-medit="${ym}">
            ${rec?.winnerId ? '✏️ Kaydı Düzenle' : '🍽️ Ayı Kapat & Cheat Day Kaydet'}
          </button>` : ''}

        ${formHtml}
      </article>`;
  }

  function render(me) {
    const players = Store.getPlayers();
    const currentYm = Scoring.toMonthKey();
    const months = Store.getMonths();
    const yearPrefix = `${selectedYear}-`;
    const yearRecs = Object.entries(months).filter(([k]) => k.startsWith(yearPrefix)).map(([, v]) => v);
    const unpaid = yearRecs.filter(r => r.winnerId && r.winnerId !== 'tie' && !r.paid).length;

    const yearRanked = players
      .map(p => ({
        p,
        total: Scoring.getYearTotal(p.id, selectedYear),
        wins: yearRecs.filter(r => r.winnerId === p.id).length,
      }))
      .sort((a, b) => b.total - a.total);

    const maxY = Math.max(1, ...yearRanked.map(x => x.total));
    const hasLeader = yearRanked.length > 1 && yearRanked[0].total > yearRanked[1].total;

    return `
      <div class="date-bar">
        <button type="button" class="icon-btn" id="year-prev" title="Önceki yıl">‹</button>
        <div class="date-center">
          <h1>🏆 ${selectedYear} Maratonu</h1>
          <p class="muted small">12 Aylık Şampiyonlar & Cheat Day Arşivi</p>
        </div>
        <button type="button" class="icon-btn" id="year-next" title="Sonraki yıl">›</button>
      </div>

      <!-- Yıllık Genel Liderlik Kartı -->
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
                    <span class="lb-streak">🏆 ${wins} ay</span>
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>

        <p class="muted small center" style="margin-top:12px">
          ${hasLeader
            ? `🔥 ${selectedYear} genel toplamda <b>${escapeHtml(yearRanked[0].p.name)}</b> ${yearRanked[0].total - yearRanked[1].total} puan önde!`
            : '🤝 Yıllık genel liderlik şu an eşit!'}
          ${unpaid ? ` · 🍔 ${unpaid} ödenmemiş yemek borcu var` : ''}
        </p>
      </div>

      <!-- 12 Aylık Takvim -->
      <div class="months-list">
        ${MONTHS_TR.map((_, i) => {
          const ym = `${selectedYear}-${String(i + 1).padStart(2, '0')}`;
          return renderMonthCard(ym, i, players, currentYm);
        }).join('')}
      </div>`;
  }

  function bind(me, { rerender, toast }) {
    $('#year-prev').onclick = () => { selectedYear--; editingMonth = null; rerender(); };
    $('#year-next').onclick = () => { selectedYear++; editingMonth = null; rerender(); };

    document.querySelectorAll('[data-medit]').forEach(b => {
      b.onclick = () => { editingMonth = b.dataset.medit; rerender(); };
    });
    document.querySelectorAll('[data-mcancel]').forEach(b => {
      b.onclick = () => { editingMonth = null; rerender(); };
    });

    document.querySelectorAll('[data-toggle-paid]').forEach(b => {
      b.onclick = () => {
        const ym = b.dataset.togglePaid;
        const cur = Store.getMonthRecord(ym);
        if (!cur) return;
        Store.setMonthRecord(ym, { paid: !cur.paid });
        toast(!cur.paid ? 'Afiyet olsun! Hesap ödendi işaretlendi 🍔' : 'Borçlu olarak güncellendi');
        rerender();
      };
    });

    document.querySelectorAll('[data-mform]').forEach(form => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const ym = form.dataset.mform;
        const players = Store.getPlayers();
        const f = new FormData(form);
        const winnerId = String(f.get('winnerId'));
        const loserId = String(f.get('loserId') || '');
        const cheatMeal = String(f.get('cheatMeal') || '').trim();
        const paid = !!f.get('paid');
        const scores = {};
        players.forEach(p => { scores[p.id] = Scoring.getMonthSummary(p.id, ym).total; });

        Store.setMonthRecord(ym, { winnerId, loserId, cheatMeal, paid, scores });
        editingMonth = null;
        toast('Ay sonucu & Cheat Day kaydedildi 🏆');
        rerender();
      });
    });
  }

  return { render, bind };
})();
