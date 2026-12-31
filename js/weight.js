/* ==========================================================
   Weight — Haftalık Tartı, Yağ Oranı (%) ve Göbek Çevresi (cm)
            Karşılaştırmalı SVG Gelişim Grafikleri
   ========================================================== */
const Weight = (() => {
  const $ = (s) => document.querySelector(s);

  const METRICS = [
    { id: 'pct',    label: '% Fark', unit: '%',  desc: 'Başlangıca göre kilo değişimi' },
    { id: 'weight', label: 'Kilo',   unit: 'kg', desc: 'Haftalık tartı geçmişi (kg)' },
    { id: 'waist',  label: 'Bel',    unit: 'cm', desc: 'Bel çevresi ölçümü (cm)' },
    { id: 'fat',    label: 'Yağ %',  unit: '%',  desc: 'Vücut yağ oranı (%)' },
  ];

  let activeMetric = 'pct';
  let listFilter = 'all'; // 'all' | 'me'
  let calDate = new Date(); // Kalori açığı takvim ayı
  let selectedCalDay = null;

  const round1 = (n) => Math.round(n * 10) / 10;
  const fmtSigned = (n, unit = '') => (n > 0 ? `+${n}` : `${n}`) + unit;

  function playerStats(p) {
    const list = Store.getWeights(p.id);
    const startW = p.profile?.startWeight || list[0]?.weight || null;
    const latestW = list.length ? list[list.length - 1].weight : startW;
    const diffW = (startW && latestW) ? round1(latestW - startW) : null;
    const diffPct = (startW && latestW) ? round1(((latestW - startW) / startW) * 100) : null;

    const fats = list.filter(x => x.fat != null);
    const latestFat = fats.length ? fats[fats.length - 1].fat : null;
    const diffFat = fats.length >= 2 ? round1(latestFat - fats[0].fat) : null;

    const waists = list.filter(x => x.waist != null);
    const latestWaist = waists.length ? waists[waists.length - 1].waist : null;
    const diffWaist = waists.length >= 2 ? round1(latestWaist - waists[0].waist) : null;

    return { startW, latestW, diffW, diffPct, latestFat, diffFat, latestWaist, diffWaist, count: list.length };
  }

  // Belirli bir metrik için oyuncunun (date, value) serisini çıkar
  function seriesFor(p, metric) {
    const list = Store.getWeights(p.id);
    const startW = p.profile?.startWeight || list[0]?.weight || null;

    if (metric === 'pct') {
      if (!startW) return [];
      return list
        .filter(x => x.weight != null)
        .map(x => ({ date: x.date, val: round1(((x.weight - startW) / startW) * 100) }));
    }
    return list
      .filter(x => x[metric] != null)
      .map(x => ({ date: x.date, val: x[metric] }));
  }

  function shortDate(dateStr) {
    const [, m, d] = dateStr.split('-');
    return `${d}.${m}`;
  }

  function formatCompactKcal(n) {
    const abs = Math.abs(n);
    const sign = n > 0 ? '−' : '+';
    if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(1)}k`;
    return `${sign}${abs}`;
  }

  // Aylık Kalori Açığı Takvimi (Yeşil = açık var, Kırmızı = açık yok / fazla)
  function renderDeficitCalendar(me) {
    const p = Store.getPlayer(me);
    const analysis = Body.analyze(p.profile, Store.getCurrentWeight(me));
    const y = calDate.getFullYear();
    const m = calDate.getMonth();
    const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    // Pazartesi = 0 ... Pazar = 6
    const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;
    const todayStr = Scoring.toDateStr();

    if (!analysis) {
      return `
        <div class="card">
          <h2>Kalori Açığı Takvimi</h2>
          <p class="muted small">Günlük kalori açığını takvimde görmek için Profil'den yaş, boy ve kilonu gir.</p>
        </div>`;
    }

    const mealsByDate = {};
    Store.getMeals()
      .filter(x => x.playerId === me && x.date && x.date.startsWith(ym))
      .forEach(x => {
        mealsByDate[x.date] = (mealsByDate[x.date] || 0) + (x.calories || 0);
      });

    let totalDeficit = 0;
    let loggedDays = 0;
    let greenDays = 0;
    let selectedDetail = null;

    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push('<div class="dcal-cell empty"></div>');

    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${ym}-${String(d).padStart(2, '0')}`;
      const eaten = mealsByDate[ds];
      const hasMeal = eaten !== undefined;
      const log = Store.getDayLog(me, ds);
      const burn = log.burnCalories || 0;
      const isToday = ds === todayStr;

      if (hasMeal) {
        const deficit = Math.round(analysis.tdee + burn - eaten);
        totalDeficit += deficit;
        loggedDays++;
        if (deficit > 0) greenDays++;
        const tone = deficit > 0 ? 'good' : 'bad';
        const isSel = selectedCalDay === ds;
        if (isSel) selectedDetail = { ds, eaten, burn, deficit };
        cells.push(`
          <button type="button" class="dcal-cell ${tone} ${isToday ? 'today' : ''} ${isSel ? 'sel' : ''}" data-calday="${ds}">
            <span class="dcal-num">${d}</span>
            <span class="dcal-val">${formatCompactKcal(deficit)}</span>
          </button>`);
      } else {
        cells.push(`
          <div class="dcal-cell none ${isToday ? 'today' : ''}">
            <span class="dcal-num">${d}</span>
          </div>`);
      }
    }

    const estKg = Math.round((totalDeficit / 7700) * 100) / 100;

    return `
      <div class="card">
        <div class="row-between" style="margin-bottom:10px">
          <h2 style="margin:0">Kalori Açığı Takvimi</h2>
          <div class="dcal-nav">
            <button type="button" class="dcal-arrow" id="dcal-prev">‹</button>
            <span>${Scoring.formatMonthLabel(ym)}</span>
            <button type="button" class="dcal-arrow" id="dcal-next">›</button>
          </div>
        </div>

        <div class="dcal-summary">
          <span>${loggedDays ? `${loggedDays} gün kayıt · ${greenDays} yeşil` : 'Henüz bu ay öğün kaydı yok'}</span>
          ${loggedDays ? `<b class="${totalDeficit >= 0 ? 'good' : 'bad'}">
            ${totalDeficit >= 0 ? `−${totalDeficit.toLocaleString('tr-TR')} kcal (~${estKg} kg)` : `+${Math.abs(totalDeficit).toLocaleString('tr-TR')} kcal`}
          </b>` : ''}
        </div>

        <div class="dcal-weekdays">
          <span>Pzt</span><span>Sal</span><span>Çar</span><span>Per</span><span>Cum</span><span>Cmt</span><span>Paz</span>
        </div>
        <div class="dcal-grid">${cells.join('')}</div>

        ${selectedDetail ? `
          <div class="dcal-detail">
            <b>${selectedDetail.ds}</b> · Alınan ${selectedDetail.eaten} kcal
            ${selectedDetail.burn ? ` · Spor −${selectedDetail.burn} kcal` : ''} ·
            <b style="color:${selectedDetail.deficit > 0 ? 'var(--green)' : 'var(--red)'}">
              ${selectedDetail.deficit > 0 ? `−${selectedDetail.deficit} kcal açık` : `+${Math.abs(selectedDetail.deficit)} kcal fazla`}
            </b>
          </div>` : ''}
      </div>`;
  }

  // Bağımsız, hafif, koyu temalı SVG çizgi grafik
  function renderChart(players, metricId) {
    const meta = METRICS.find(m => m.id === metricId);
    const allSeries = players.map(p => ({ p, pts: seriesFor(p, metricId) }));
    const dates = Array.from(new Set(allSeries.flatMap(s => s.pts.map(pt => pt.date)))).sort();

    if (dates.length === 0) {
      return `
        <div class="chart-empty">
          <p class="muted">Bu metrik için henüz ölçüm girilmemiş.</p>
          <p class="muted small">Aşağıdan ilk ölçümünü eklediğinde grafik anında oluşacak 📈</p>
        </div>`;
    }

    const vals = allSeries.flatMap(s => s.pts.map(pt => pt.val));
    let minV = Math.min(...vals);
    let maxV = Math.max(...vals);
    if (metricId === 'pct') { minV = Math.min(minV, 0); maxV = Math.max(maxV, 0); }
    const pad = maxV === minV ? 2 : (maxV - minV) * 0.18;
    minV = round1(minV - pad);
    maxV = round1(maxV + pad);

    const W = 340, H = 190;
    const PL = 42, PR = 16, PT = 18, PB = 28;
    const cw = W - PL - PR, ch = H - PT - PB;

    const xOf = (date) => {
      if (dates.length === 1) return PL + cw / 2;
      return PL + (dates.indexOf(date) / (dates.length - 1)) * cw;
    };
    const yOf = (v) => PT + ((maxV - v) / (maxV - minV)) * ch;

    // 4 yatay kılavuz çizgisi
    const gridLines = [0, 1, 2, 3].map(i => {
      const v = round1(maxV - (i / 3) * (maxV - minV));
      const y = yOf(v);
      return `
        <line x1="${PL}" y1="${y}" x2="${W - PR}" y2="${y}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3,3" />
        <text x="${PL - 6}" y="${y + 4}" text-anchor="end" fill="#8b95b5" font-size="10">${v}</text>`;
    }).join('');

    // %0 referans çizgisi (Değişim % sekmesinde)
    const zeroLine = metricId === 'pct'
      ? `<line x1="${PL}" y1="${yOf(0)}" x2="${W - PR}" y2="${yOf(0)}" stroke="rgba(255,255,255,0.28)" stroke-width="1.2" />`
      : '';

    // X ekseni tarih etiketleri (en fazla 5 etiket)
    const step = Math.max(1, Math.ceil(dates.length / 5));
    const xLabels = dates.filter((_, i) => i % step === 0 || i === dates.length - 1).map(d =>
      `<text x="${xOf(d)}" y="${H - 6}" text-anchor="middle" fill="#8b95b5" font-size="10">${shortDate(d)}</text>`
    ).join('');

    // Oyuncu çizgileri ve noktaları
    const lines = allSeries.map(({ p, pts }, idx) => {
      if (!pts.length) return '';
      const pathD = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.date).toFixed(1)} ${yOf(pt.val).toFixed(1)}`).join(' ');
      const dots = pts.map((pt, i) => {
        const cx = xOf(pt.date).toFixed(1), cy = yOf(pt.val).toFixed(1);
        const isLast = i === pts.length - 1;
        const labelY = idx % 2 === 0 ? Number(cy) - 8 : Number(cy) + 14;
        return `
          <circle cx="${cx}" cy="${cy}" r="${isLast ? 4.5 : 3}" fill="${p.color}" stroke="#0b0f17" stroke-width="1.5" />
          ${isLast ? `<text x="${cx}" y="${labelY}" text-anchor="middle" fill="${p.color}" font-size="10" font-weight="700">${pt.val}${meta.unit}</text>` : ''}`;
      }).join('');
      return `
        ${pts.length > 1 ? `<path d="${pathD}" fill="none" stroke="${p.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${dots}`;
    }).join('');

    return `
      <p class="muted small" style="margin-bottom:8px">${meta.desc}</p>
      <div class="svg-chart-wrap">
        <svg viewBox="0 0 ${W} ${H}" width="100%" height="auto" role="img" aria-label="${meta.label} grafiği">
          ${gridLines}
          ${zeroLine}
          ${xLabels}
          ${lines}
        </svg>
      </div>
      <div class="chart-legend">
        ${players.map(p => `<span><i style="background:${p.color}"></i>${escapeHtml(p.name)}</span>`).join('')}
      </div>`;
  }

  function render(me) {
    const players = Store.getPlayers();
    const today = Scoring.toDateStr();
    const allWeights = Store.getWeights().slice().reverse();
    const visibleWeights = listFilter === 'me' ? allWeights.filter(w => w.playerId === me) : allWeights;

    return `
      <h1 class="section-title">Tartı & Ölçüm</h1>

      <!-- Karşılaştırmalı Özet -->
      <div class="weight-compare">
        ${players.map(p => {
          const st = playerStats(p);
          const pctTone = st.diffPct < 0 ? 'good' : st.diffPct > 0 ? 'bad' : '';
          return `
            <div class="card wc-card" style="--pc:${p.color}">
              <div class="wc-head">
                <span class="avatar-xs">${p.avatar}</span>
                <b>${escapeHtml(p.name)}${p.id === me ? ' <small class="muted">(Sen)</small>' : ''}</b>
              </div>
              <div class="wc-main">
                <span class="wc-kg">${st.latestW != null ? st.latestW : '—'}<small> kg</small></span>
                ${st.diffPct != null ? `<span class="wc-delta ${pctTone}">${fmtSigned(st.diffPct, '%')}</span>` : ''}
              </div>
              <div class="wc-sub">
                <span>📏 Bel: <b>${st.latestWaist != null ? `${st.latestWaist} cm` : '—'}</b>${st.diffWaist != null ? ` (${fmtSigned(st.diffWaist)})` : ''}</span>
                <span>🔥 Yağ: <b>${st.latestFat != null ? `%${st.latestFat}` : '—'}</b>${st.diffFat != null ? ` (${fmtSigned(st.diffFat)})` : ''}</span>
              </div>
            </div>`;
        }).join('')}
      </div>

      <!-- Gelişim Grafiği -->
      <div class="card">
        <div class="metric-tabs">
          ${METRICS.map(m => `
            <button type="button" class="${activeMetric === m.id ? 'sel' : ''}" data-metric="${m.id}">${m.label}</button>
          `).join('')}
        </div>
        ${renderChart(players, activeMetric)}
      </div>

      ${renderDeficitCalendar(me)}

      <!-- Haftalık Ölçüm Giriş Formu -->
      <form class="card" id="form-weight" autocomplete="off">
        <h2>Yeni Ölçüm</h2>
        <p class="muted small" style="margin-bottom:12px">Kilonu girdiğinde Profil'deki İdeal Kilo göstergen de otomatik güncellenir. Yağ ve bel çevresi opsiyoneldir.</p>

        <div class="grid-2">
          <label class="field"><span>Tarih</span>
            <input name="date" type="date" max="${today}" value="${today}" required /></label>
          <label class="field"><span>Kilo (kg) *</span>
            <input name="weight" type="number" inputmode="decimal" step="0.1" min="35" max="300" placeholder="94.5" required /></label>
        </div>

        <div class="grid-2">
          <label class="field"><span>Bel / Göbek (cm)</span>
            <input name="waist" type="number" inputmode="decimal" step="0.5" min="50" max="200" placeholder="102 (opsiyonel)" /></label>
          <label class="field"><span>Yağ Oranı (%)</span>
            <input name="fat" type="number" inputmode="decimal" step="0.1" min="3" max="65" placeholder="26.4 (diyetisyen)" /></label>
        </div>

        <label class="field"><span>Not (opsiyonel)</span>
          <input name="note" maxlength="100" placeholder="Örn: Diyetisyen ölçümü / sabah aç karnına" /></label>

        <button type="submit" class="btn-primary">Ölçümü Kaydet</button>
      </form>

      <!-- Ölçüm Geçmişi -->
      <div class="row-between" style="margin:18px 0 10px">
        <h2 style="font-size:1rem">Ölçüm Geçmişi (${visibleWeights.length})</h2>
        <div class="filter-pills">
          <button type="button" class="${listFilter === 'all' ? 'sel' : ''}" data-wfilter="all">Tümü</button>
          <button type="button" class="${listFilter === 'me' ? 'sel' : ''}" data-wfilter="me">Ben</button>
        </div>
      </div>

      <div class="weight-list">
        ${visibleWeights.length ? visibleWeights.map(w => {
          const p = Store.getPlayer(w.playerId);
          const isMine = w.playerId === me;
          return `
            <div class="weight-item" style="--pc:${p.color}">
              <div class="row-between">
                <div class="meal-author">
                  <span class="avatar-xs">${p.avatar}</span>
                  <div>
                    <b>${escapeHtml(p.name)}</b>
                    <span class="muted small"> · ${w.date}</span>
                  </div>
                </div>
                ${isMine ? `<button type="button" class="meal-del" data-wdel="${w.id}" title="Sil">🗑️</button>` : ''}
              </div>
              <div class="weight-tags">
                <span class="wtag main">⚖️ ${w.weight} kg</span>
                ${w.waist != null ? `<span class="wtag">📏 ${w.waist} cm</span>` : ''}
                ${w.fat != null ? `<span class="wtag">🔥 %${w.fat} yağ</span>` : ''}
              </div>
              ${w.note ? `<p class="muted small" style="margin-top:6px">📝 ${escapeHtml(w.note)}</p>` : ''}
            </div>`;
        }).join('') : `
          <div class="card placeholder" style="padding:24px 16px">
            <p class="muted">Henüz tartı kaydı yok. İlk haftalık ölçümünü yukarıdan gir! ⚖️</p>
          </div>`}
      </div>`;
  }

  function bind(me, { rerender, toast }) {
    document.querySelectorAll('[data-metric]').forEach(b => {
      b.onclick = () => { activeMetric = b.dataset.metric; rerender(); };
    });
    const prevBtn = $('#dcal-prev');
    if (prevBtn) prevBtn.onclick = () => { calDate = new Date(calDate.getFullYear(), calDate.getMonth() - 1, 1); selectedCalDay = null; rerender(); };
    const nextBtn = $('#dcal-next');
    if (nextBtn) nextBtn.onclick = () => { calDate = new Date(calDate.getFullYear(), calDate.getMonth() + 1, 1); selectedCalDay = null; rerender(); };
    document.querySelectorAll('[data-calday]').forEach(b => {
      b.onclick = () => { selectedCalDay = selectedCalDay === b.dataset.calday ? null : b.dataset.calday; rerender(); };
    });
    document.querySelectorAll('[data-wfilter]').forEach(b => {
      b.onclick = () => { listFilter = b.dataset.wfilter; rerender(); };
    });

    $('#form-weight').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const num = (k) => { const v = parseFloat(String(f.get(k) || '').replace(',', '.')); return isNaN(v) ? null : v; };
      const date = String(f.get('date') || Scoring.toDateStr());
      const weight = num('weight');
      const waist = num('waist');
      const fat = num('fat');
      const note = String(f.get('note') || '').trim();

      if (!weight || weight < 35 || weight > 300) return toast('Geçerli bir kilo gir (35-300 kg)');
      if (waist !== null && (waist < 50 || waist > 200)) return toast('Bel çevresi 50-200 cm arası olmalı');
      if (fat !== null && (fat < 3 || fat > 65)) return toast('Yağ oranı %3-65 arası olmalı');

      Store.addWeight({ playerId: me, date, weight, waist, fat, note });
      toast('Ölçüm kaydedildi · Göstergeler güncellendi ⚖️');
      rerender();
    });

    document.querySelectorAll('[data-wdel]').forEach(b => {
      b.onclick = () => {
        if (confirm('Bu ölçümü silmek istiyor musun?')) {
          Store.deleteWeight(b.dataset.wdel);
          toast('Ölçüm silindi');
          rerender();
        }
      };
    });
  }

  return { render, bind };
})();
