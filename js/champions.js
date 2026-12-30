/* ==========================================================
   Champions — 12 Aylık Şampiyonlar Takvimi, Cheat Day Yemek
               Kaydı ve 1 Yıllık Genel Liderlik Panosu
   ========================================================== */
const Champions = (() => {
  const $ = (s) => document.querySelector(s);

  const MONTHS_TR = [
    'Ocak','Şubat','Mart','Nisan','Mayıs','Haziran',
    'Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık',
  ];

  let selectedYear = new Date().getFullYear();
  let editingMonth = null; // "YYYY-MM" formu açık olan ay

  function renderMonthCard(ym, idx, p1, p2, currentYm) {
    const rec = Store.getMonthRecord(ym);
    const s1 = Scoring.getMonthSummary(p1.id, ym).total;
    const s2 = Scoring.getMonthSummary(p2.id, ym).total;
    const isCurrent = ym === currentYm;
    const isFuture = ym > currentYm;
    const isEditing = editingMonth === ym;

    const score1 = rec?.score1 ?? s1;
    const score2 = rec?.score2 ?? s2;
    const autoWinner = score1 > score2 ? p1.id : score2 > score1 ? p2.id : 'tie';

    let badge = '<span class="m-badge future">⏳ Bekliyor</span>';
    if (rec?.winnerId) badge = '<span class="m-badge done">🏆 Kapanmış</span>';
    else if (isCurrent) badge = '<span class="m-badge live">🔴 Devam Ediyor</span>';
    else if (!isFuture && (s1 !== 0 || s2 !== 0)) badge = '<span class="m-badge pending">⚡ Hesaplaşma</span>';
    else if (!isFuture) badge = '<span class="m-badge empty">Kayıt Yok</span>';

    const winner = rec?.winnerId && rec.winnerId !== 'tie' ? Store.getPlayer(rec.winnerId) : null;
    const loser = winner ? Store.getOpponent(winner.id) : null;

    const formHtml = isEditing ? `
      <form class="m-form" data-mform="${ym}">
        <p class="small" style="font-weight:700;margin-bottom:8px">🍽️ ${MONTHS_TR[idx]} ${selectedYear} — Hesaplaşma & Cheat Day</p>
        <label class="field" style="margin-bottom:10px">
          <span>Ayın Kazananı</span>
          <select name="winnerId">
            <option value="${p1.id}" ${(rec?.winnerId || autoWinner) === p1.id ? 'selected' : ''}>${p1.avatar} ${escapeHtml(p1.name)} (${s1}p)</option>
            <option value="${p2.id}" ${(rec?.winnerId || autoWinner) === p2.id ? 'selected' : ''}>${p2.avatar} ${escapeHtml(p2.name)} (${s2}p)</option>
            <option value="tie" ${(rec?.winnerId || autoWinner) === 'tie' ? 'selected' : ''}>🤝 Berabere (Herkes kendi öder)</option>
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

        <div class="m-scores">
          <span style="color:${p1.color}">${p1.avatar} ${escapeHtml(p1.name)}: <b>${score1}p</b></span>
          <span class="muted">vs</span>
          <span style="color:${p2.color}">${p2.avatar} ${escapeHtml(p2.name)}: <b>${score2}p</b></span>
        </div>

        ${rec?.winnerId ? `
          <div class="m-result">
            <p class="small">
              ${winner
                ? `👑 <b>${escapeHtml(winner.name)}</b> kazandı · Hesap <b>${escapeHtml(loser.name)}</b>'da`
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
    const [p1, p2] = Store.getPlayers();
    const currentYm = Scoring.toMonthKey();
    const y1 = Scoring.getYearTotal(p1.id, selectedYear);
    const y2 = Scoring.getYearTotal(p2.id, selectedYear);

    const months = Store.getMonths();
    const yearPrefix = `${selectedYear}-`;
    const yearRecs = Object.entries(months).filter(([k]) => k.startsWith(yearPrefix)).map(([, v]) => v);
    const wins1 = yearRecs.filter(r => r.winnerId === p1.id).length;
    const wins2 = yearRecs.filter(r => r.winnerId === p2.id).length;
    const unpaid = yearRecs.filter(r => r.winnerId && r.winnerId !== 'tie' && !r.paid).length;

    const leader = y1 > y2 ? p1 : y2 > y1 ? p2 : null;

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
        <div class="vs-grid">
          <div class="vs-player ${y1 > y2 ? 'leading' : ''}" style="--pc:${p1.color}">
            <div class="vs-avatar">${p1.avatar}${y1 > y2 ? '<span class="crown">👑</span>' : ''}</div>
            <div class="vs-name">${escapeHtml(p1.name)}${p1.id === me ? ' <small>(Sen)</small>' : ''}</div>
            <div class="vs-score">${y1}<span>p</span></div>
            <div class="streak-tag">🏆 ${wins1} ay şampiyon</div>
          </div>

          <div class="vs-badge">${selectedYear}</div>

          <div class="vs-player ${y2 > y1 ? 'leading' : ''}" style="--pc:${p2.color}">
            <div class="vs-avatar">${p2.avatar}${y2 > y1 ? '<span class="crown">👑</span>' : ''}</div>
            <div class="vs-name">${escapeHtml(p2.name)}${p2.id === me ? ' <small>(Sen)</small>' : ''}</div>
            <div class="vs-score">${y2}<span>p</span></div>
            <div class="streak-tag">🏆 ${wins2} ay şampiyon</div>
          </div>
        </div>

        <p class="muted small center" style="margin-top:12px">
          ${leader
            ? `🔥 ${selectedYear} genel toplamda <b>${escapeHtml(leader.name)}</b> ${Math.abs(y1 - y2)} puan önde!`
            : '🤝 Yıllık genel toplam şu an eşit!'}
          ${unpaid ? ` · 🍔 ${unpaid} ödenmemiş yemek borcu var` : ''}
        </p>
      </div>

      <!-- 12 Aylık Takvim -->
      <div class="months-list">
        ${MONTHS_TR.map((_, i) => {
          const ym = `${selectedYear}-${String(i + 1).padStart(2, '0')}`;
          return renderMonthCard(ym, i, p1, p2, currentYm);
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
        const [p1, p2] = Store.getPlayers();
        const f = new FormData(form);
        const winnerId = String(f.get('winnerId'));
        const cheatMeal = String(f.get('cheatMeal') || '').trim();
        const paid = !!f.get('paid');
        const score1 = Scoring.getMonthSummary(p1.id, ym).total;
        const score2 = Scoring.getMonthSummary(p2.id, ym).total;

        Store.setMonthRecord(ym, { winnerId, cheatMeal, paid, score1, score2 });
        editingMonth = null;
        toast('Ay sonucu & Cheat Day kaydedildi 🏆');
        rerender();
      });
    });
  }

  return { render, bind };
})();
