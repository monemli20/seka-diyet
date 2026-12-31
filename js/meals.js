/* ==========================================================
   Meals — Sadeleştirilmiş & Otomatize "Günlük" Ekranı
   5 dağınık kart yerine sadece 2 kompakt kart + Akış:
     1) Bugün Özeti (Kalori, Açık, Makrolar, 4 otomatik puan çipi)
     2) Hızlı Ekle (Sekmeli: Öğün | Su | Spor)
     3) Günün Akışı
   ========================================================== */
const Meals = (() => {
  const $ = (s) => document.querySelector(s);

  const SLOTS = [
    { id: 'breakfast', label: 'Sabah' },
    { id: 'lunch',     label: 'Öğle' },
    { id: 'dinner',    label: 'Akşam' },
    { id: 'snack',     label: 'Ara' },
  ];
  const EMOJIS = ['🔥', '💪', '👀', '🍔'];

  const SPORTS = [
    { id: 'walk',     label: 'Yürüyüş',  met: 4.3 },
    { id: 'weights',  label: 'Ağırlık',  met: 5.5 },
    { id: 'run',      label: 'Koşu',     met: 9.0 },
    { id: 'cardio',   label: 'Kardiyo',  met: 7.5 },
    { id: 'other',    label: 'Diğer',    met: 5.0 },
  ];

  let selectedDate = null;
  let addTab = 'meal';        // 'meal' | 'water' | 'sport'
  let activeSlot = 'lunch';
  let activeSport = 'walk';
  let feedFilter = 'all';     // 'all' | 'me' | 'others'
  let objectingMealId = null;

  let draftPhoto = null;
  let draftText = '';
  let aiLoading = false;
  let dayEvalLoading = false;
  let sportAiLoading = false;

  function resetDraft() {
    draftPhoto = null;
    draftText = '';
    aiLoading = false;
  }

  function getDate() {
    if (!selectedDate) selectedDate = Scoring.toDateStr();
    return selectedDate;
  }

  function shiftDate(delta) {
    const [y, m, d] = getDate().split('-').map(Number);
    const next = Scoring.toDateStr(new Date(y, m - 1, d + delta));
    if (next > Scoring.toDateStr()) return;
    selectedDate = next;
  }

  function formatDateLabel(dateStr) {
    const today = Scoring.toDateStr();
    if (dateStr === today) return 'Bugün';
    const [y, m, d] = today.split('-').map(Number);
    if (dateStr === Scoring.toDateStr(new Date(y, m - 1, d - 1))) return 'Dün';
    const [yy, mm, dd] = dateStr.split('-').map(Number);
    return new Date(yy, mm - 1, dd).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'short' });
  }

  function slotLabel(id) { return SLOTS.find(s => s.id === id)?.label || 'Öğün'; }
  function formatTime(iso) {
    return iso ? new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '';
  }

  // Son öğün saati 20:30'dan önce mi? (Otomatik 20:30 kuralı kontrolü)
  function isAllBefore2030(meals) {
    if (!meals.length) return false;
    return meals.every(m => {
      if (!m.createdAt) return true;
      const dt = new Date(m.createdAt);
      return (dt.getHours() * 60 + dt.getMinutes()) <= (20 * 60 + 30);
    });
  }

  function renderMealCard(m, me) {
    const author = Store.getPlayer(m.playerId);
    if (!author) return '';
    const isMine = m.playerId === me;
    const obj = m.objection;
    const isObjOpen = objectingMealId === m.id;

    let objectionHtml = '';
    if (obj) {
      const byName = escapeHtml(Store.getPlayer(obj.by)?.name || 'Arkadaşın');
      if (obj.status === 'pending') {
        objectionHtml = `
          <div class="obj-box pending">
            <p class="obj-title">${byName} bu öğüne itiraz etti (${obj.penalty}p)</p>
            <p class="small">"${escapeHtml(obj.reason)}"</p>
            ${isMine ? `
              <div class="btn-row" style="margin-top:8px;margin-bottom:0">
                <button type="button" class="btn-obj-accept" data-obj-resolve="${m.id}:accepted">Kabul Et (${obj.penalty}p)</button>
                <button type="button" class="btn-obj-reject" data-obj-resolve="${m.id}:rejected">Reddet</button>
              </div>` : `<p class="muted small" style="margin-top:4px">${escapeHtml(author.name)} yanıtı bekleniyor...</p>`}
          </div>`;
      } else if (obj.status === 'accepted') {
        objectionHtml = `<div class="obj-box accepted">İtiraz kabul edildi: <b>${obj.penalty}p</b> · "${escapeHtml(obj.reason)}"</div>`;
      } else {
        objectionHtml = `<div class="obj-box rejected">İtiraz reddedildi · "${escapeHtml(obj.reason)}"</div>`;
      }
    } else if (!isMine && isObjOpen) {
      objectionHtml = `
        <form class="obj-form" data-obj-form="${m.id}">
          <p class="small" style="font-weight:600;margin-bottom:6px">Kaçamak İtirazı</p>
          <input name="reason" maxlength="120" required placeholder="Kısa sebep yaz..." />
          <div class="segmented" style="margin:8px 0">
            <label><input type="radio" name="penalty" value="-15" checked /><span>Hafif (−15p)</span></label>
            <label><input type="radio" name="penalty" value="-25" /><span>Ağır (−25p)</span></label>
          </div>
          <div class="btn-row" style="margin-bottom:0">
            <button type="submit" class="btn-danger" style="padding:9px">Gönder</button>
            <button type="button" class="btn-secondary" style="padding:9px" data-obj-cancel>Vazgeç</button>
          </div>
        </form>`;
    }

    return `
      <article class="meal-item" style="--pc:${author.color}">
        <div class="meal-head">
          <div class="meal-author">
            <span class="avatar-xs">${author.avatar}</span>
            <div>
              <b>${escapeHtml(author.name)}${isMine ? ' <small class="muted">(Sen)</small>' : ''}</b>
              <div class="meal-meta">
                <span>${slotLabel(m.slot)}</span>
                <span>· ${formatTime(m.createdAt)}</span>
                ${m.calories ? `<span class="cal-tag">${m.calories} kcal</span>` : ''}
              </div>
            </div>
          </div>
          ${isMine ? `<button type="button" class="meal-del" data-del="${m.id}" title="Sil">✕</button>` : ''}
        </div>

        <p class="meal-text">${escapeHtml(m.text)}</p>
        ${(m.protein != null || m.carbs != null || m.fat != null) ? `
          <div class="macro-mini">
            ${m.protein != null ? `<span>${m.protein}g P</span>` : ''}
            ${m.carbs != null ? `<span>${m.carbs}g K</span>` : ''}
            ${m.fat != null ? `<span>${m.fat}g Y</span>` : ''}
          </div>` : ''}

        ${m.photo ? `<img class="meal-photo" src="${m.photo}" alt="Öğün" loading="lazy" />` : ''}
        ${m.aiComment ? `
          <div class="ai-verdict ${m.aiVerdict || ''}">
            <div class="row-between" style="margin-bottom:3px">
              <b>AI Değerlendirmesi</b>
              ${AI.VERDICTS[m.aiVerdict] ? `<span class="ai-pill" style="--vc:${AI.VERDICTS[m.aiVerdict].color}">${AI.VERDICTS[m.aiVerdict].badge}</span>` : ''}
            </div>
            <p>${escapeHtml(m.aiComment)}</p>
          </div>` : ''}

        ${objectionHtml}

        <div class="meal-foot">
          <div class="react-row">
            ${EMOJIS.map(em => {
              const list = m.reactions?.[em] || [];
              return `<button type="button" class="react-btn ${list.includes(me) ? 'active' : ''}" data-react="${m.id}:${em}">
                ${em}${list.length ? ` <span>${list.length}</span>` : ''}
              </button>`;
            }).join('')}
          </div>
          ${!isMine && !obj && !isObjOpen
            ? `<button type="button" class="btn-object" data-obj-open="${m.id}">İtiraz Et</button>`
            : ''}
        </div>
      </article>`;
  }

  function render(me) {
    const date = getDate();
    const isToday = date === Scoring.toDateStr();
    const log = Store.getDayLog(me, date);
    const pts = Scoring.dayPoints(log);

    const allMeals = Store.getMealsByDate(date);
    const myMealsToday = allMeals.filter(m => m.playerId === me);
    const visibleMeals = allMeals.filter(m =>
      feedFilter === 'me' ? m.playerId === me :
      feedFilter === 'others' ? m.playerId !== me : true
    );

    const myPlayer = Store.getPlayer(me);
    const myAnalysis = Body.analyze(myPlayer.profile, Store.getCurrentWeight(me));
    const waterTarget = myAnalysis?.water || 2.5;
    const waterLiters = Math.round((log.waterLiters || (log.water ? waterTarget : 0)) * 100) / 100;
    const waterPct = Math.min(100, Math.round((waterLiters / waterTarget) * 100));

    const eatenCal = myMealsToday.reduce((s, m) => s + (m.calories || 0), 0);
    const totalP = myMealsToday.reduce((s, m) => s + (m.protein || 0), 0);
    const totalC = myMealsToday.reduce((s, m) => s + (m.carbs || 0), 0);
    const totalF = myMealsToday.reduce((s, m) => s + (m.fat || 0), 0);
    const burnCal = log.burnCalories || 0;
    const workouts = log.workouts || [];
    const totalSteps = log.steps || 0;

    const tdee = myAnalysis?.tdee || null;
    const dietTarget = myAnalysis?.dietCalories || null;
    const effectiveBudget = dietTarget ? dietTarget + burnCal : null;
    const remainingBudget = effectiveBudget != null ? effectiveBudget - eatenCal : null;
    const deficit = tdee != null ? Math.round(tdee + burnCal - eatenCal) : null;
    const proteinTarget = myAnalysis ? Math.round(myAnalysis.idealWeight * 1.6) : 120;
    const carbsTarget = dietTarget ? Math.round((dietTarget * 0.4) / 4) : 180;
    const fatTarget = dietTarget ? Math.round((dietTarget * 0.25) / 9) : 60;

    const pendingObjections = Store.getMeals().filter(
      m => m.playerId === me && m.objection?.status === 'pending' && m.date !== date
    );

    const otherWorkouts = Store.getPlayers()
      .filter(p => p.id !== me)
      .map(p => ({ p, log: Store.getDayLog(p.id, date) }))
      .filter(x => (x.log.workouts?.length || 0) > 0);

    // Sekme içerikleri (Öğün | Su | Spor)
    let tabBody = '';
    if (addTab === 'meal') {
      tabBody = `
        <form id="form-meal" autocomplete="off">
          <div class="slot-row">
            ${SLOTS.map(s => `<button type="button" class="slot-chip ${activeSlot === s.id ? 'sel' : ''}" data-slot="${s.id}">${s.label}</button>`).join('')}
          </div>

          ${draftPhoto ? `
            <div class="photo-preview" style="margin-top:10px">
              <img src="${draftPhoto.dataUrl}" alt="Önizleme" />
              <span class="photo-size">${draftPhoto.sizeKB} KB</span>
              <button type="button" class="photo-remove" id="btn-photo-remove">✕</button>
            </div>` : ''}

          <div class="quick-meal-box">
            <textarea id="meal-text" rows="2" maxlength="300" placeholder="Ne yedin? Yaz veya fotoğraf ekle — kaydederken kalori ve makrolar otomatik hesaplanır...">${escapeHtml(draftText)}</textarea>
            <div class="quick-meal-bar">
              <label class="btn-chip" for="meal-photo-input" style="cursor:pointer">
                ${draftPhoto ? 'Fotoğrafı Değiştir' : '📷 Fotoğraf Ekle'}
              </label>
              <input type="file" id="meal-photo-input" accept="image/*" capture="environment" class="hidden" />
              <button type="submit" class="btn-primary quick-save-btn" ${aiLoading ? 'disabled' : ''}>
                ${aiLoading ? 'Analiz ediliyor...' : 'Kaydet'}
              </button>
            </div>
          </div>
          ${!Store.getApiKey() ? `<p class="muted small" style="margin-top:8px">Otomatik analiz için <button type="button" class="link-inline" id="btn-go-apikey">Profil'den Gemini anahtarı ekle</button>.</p>` : ''}
        </form>`;
    } else if (addTab === 'water') {
      tabBody = `
        <div class="row-between" style="margin-bottom:8px">
          <span class="water-title">Günlük Su <b>${waterLiters.toFixed(2).replace(/\.00$/, '')} / ${waterTarget} L</b></span>
          <span class="water-pts">${log.water ? '✓ +5p' : 'Hedef dolunca +5p'}</span>
        </div>
        <div class="progress thin" style="margin-bottom:10px"><div class="water-fill" style="width:${waterPct}%"></div></div>
        <div class="water-controls">
          <button type="button" class="w-btn" data-wadd="-0.25">−250 ml</button>
          <button type="button" class="w-btn primary" data-wadd="0.25">+250 ml</button>
          <button type="button" class="w-btn primary" data-wadd="0.5">+500 ml</button>
        </div>
        <div class="water-manual">
          <input id="water-input" type="number" inputmode="decimal" step="0.1" min="0" max="10" value="${waterLiters || ''}" placeholder="Litre gir (örn: 2.5)" />
          <button type="button" class="btn-chip" id="btn-water-set">Kaydet</button>
        </div>`;
    } else {
      tabBody = `
        <form id="form-sport" autocomplete="off">
          <label class="fitness-scan-btn" for="fitness-ss-input">
            ${sportAiLoading ? 'Ekran görüntüsü okunuyor...' : 'Apple Fitness / Sağlık Ekran Görüntüsü Oku'}
          </label>
          <input type="file" id="fitness-ss-input" accept="image/*" class="hidden" ${sportAiLoading ? 'disabled' : ''} />

          <div class="sport-chips">
            ${SPORTS.map(s => `<button type="button" class="slot-chip ${activeSport === s.id ? 'sel' : ''}" data-sport="${s.id}">${s.label}</button>`).join('')}
          </div>

          <div class="grid-3" style="margin-top:10px">
            <label class="field" style="margin-bottom:8px"><span>Süre (dk)</span>
              <input name="minutes" type="number" inputmode="numeric" min="0" max="600" placeholder="45" /></label>
            <label class="field" style="margin-bottom:8px"><span>Adım</span>
              <input name="steps" type="number" inputmode="numeric" min="0" max="100000" placeholder="9000" /></label>
            <label class="field" style="margin-bottom:8px"><span>kcal</span>
              <input name="burn" type="number" inputmode="numeric" min="0" max="5000" placeholder="Oto" /></label>
          </div>
          <button type="submit" class="btn-primary" style="padding:10px">Sporu Kaydet</button>
        </form>
        ${workouts.length ? `
          <div class="workout-list">
            ${workouts.map(w => `
              <div class="workout-row">
                <div>
                  <b>${escapeHtml(w.label)}</b>
                  <span class="muted small">
                    ${w.steps ? ` · ${w.steps.toLocaleString('tr-TR')} adım` : ''}
                    ${w.minutes ? ` · ${w.minutes} dk` : ''}
                    · <b>−${w.burn} kcal</b>
                  </span>
                </div>
                <button type="button" class="meal-del" data-exdel="${w.id}" title="Sil">✕</button>
              </div>`).join('')}
          </div>` : ''}`;
    }

    return `
      <div class="date-bar">
        <button type="button" class="icon-btn" id="date-prev" title="Önceki gün">‹</button>
        <div class="date-center">
          <h1>${formatDateLabel(date)}</h1>
          <p class="muted small">${date}</p>
        </div>
        <button type="button" class="icon-btn" id="date-next" title="Sonraki gün" ${isToday ? 'disabled' : ''}>›</button>
      </div>

      ${pendingObjections.length ? `
        <div class="card alert-card" id="jump-pending" data-date="${pendingObjections[0].date}">
          <b>${pendingObjections.length} bekleyen itirazın var</b> (${pendingObjections[0].date}) — görmek için dokun ›
        </div>` : ''}

      <!-- KART 1: Kompakt Bugün Özeti (Kalori, Makrolar, Otomatik Puanlar) -->
      <div class="card">
        <div class="row-between" style="margin-bottom:10px">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="today-pts ${pts > 0 ? 'pos' : pts < 0 ? 'neg' : ''}">${pts > 0 ? '+' : ''}${pts} p</span>
            ${deficit != null
              ? `<span class="deficit-pill ${deficit >= 0 ? 'good' : 'bad'}">${deficit >= 0 ? `−${deficit} açık` : `+${Math.abs(deficit)} fazla`}</span>`
              : ''}
          </div>
          <span class="muted small">
            <b>${eatenCal}</b>${effectiveBudget ? ` / ${effectiveBudget}` : ''} kcal
            ${burnCal ? ` · −${burnCal} spor` : ''}
          </span>
        </div>

        <div class="macro-grid" style="margin-bottom:12px">
          <div class="macro-col">
            <div class="row-between small"><span>Protein</span><b>${totalP}g</b></div>
            <div class="progress thin"><div style="width:${Math.min(100, Math.round((totalP / proteinTarget) * 100))}%;background:#f43f5e"></div></div>
          </div>
          <div class="macro-col">
            <div class="row-between small"><span>Karb</span><b>${totalC}g</b></div>
            <div class="progress thin"><div style="width:${Math.min(100, Math.round((totalC / carbsTarget) * 100))}%;background:#ff9f0a"></div></div>
          </div>
          <div class="macro-col">
            <div class="row-between small"><span>Yağ</span><b>${totalF}g</b></div>
            <div class="progress thin"><div style="width:${Math.min(100, Math.round((totalF / fatTarget) * 100))}%;background:#38bdf8"></div></div>
          </div>
        </div>

        <!-- 4 Otomatik / Hızlı Puan Çipi -->
        <div class="auto-chips">
          <button type="button" class="auto-chip ${log.cleanMeals ? 'on' : (log.cheat ? 'bad' : '')}" id="chip-clean" title="Tüm öğünler girilince AI onaylar">
            <span>Temiz</span><b>${log.cleanMeals ? '✓' : (log.cheat ? (log.cheat === 'heavy' ? '−25' : '−15') : '+15')}</b>
          </button>
          <button type="button" class="auto-chip ${log.noLateEating ? 'on' : ''}" id="chip-late" title="20:30 sonrası mutfağı kapatma">
            <span>20:30</span><b>${log.noLateEating ? '✓' : '+5'}</b>
          </button>
          <button type="button" class="auto-chip ${log.exercise ? 'on' : ''}" id="chip-sport" title="Spor veya 8.000+ adım">
            <span>Spor</span><b>${log.exercise ? '✓' : '+10'}</b>
          </button>
          <button type="button" class="auto-chip ${log.water ? 'on' : ''}" id="chip-water" title="Su hedefi">
            <span>Su</span><b>${log.water ? '✓' : `${waterLiters}L`}</b>
          </button>
        </div>

        <!-- Günü AI ile Onayla şeridi (sadece öğün varsa görünür) -->
        ${myMealsToday.length ? `
          <div class="day-approve-bar">
            ${log.aiDayComment ? `<p class="muted small" style="margin-bottom:6px">${escapeHtml(log.aiDayComment)}</p>` : ''}
            <button type="button" class="${log.cleanMeals ? 'btn-secondary' : 'btn-ai-day'}" id="btn-eval-day" style="margin-top:0" ${dayEvalLoading ? 'disabled' : ''}>
              ${dayEvalLoading
                ? 'Gün değerlendiriliyor...'
                : (log.cleanMeals ? 'Günü Yeniden Değerlendir' : `Günü Kapat · ${myMealsToday.length} Öğünü Onayla (+15p)`)}
            </button>
          </div>` : ''}
      </div>

      <!-- KART 2: Sekmeli Hızlı Ekle (Öğün | Su | Spor) -->
      <div class="card">
        <div class="add-tabs">
          <button type="button" class="${addTab === 'meal' ? 'sel' : ''}" data-addtab="meal">Öğün</button>
          <button type="button" class="${addTab === 'water' ? 'sel' : ''}" data-addtab="water">Su (${waterLiters}L)</button>
          <button type="button" class="${addTab === 'sport' ? 'sel' : ''}" data-addtab="sport">Spor${burnCal ? ` (−${burnCal})` : ''}</button>
        </div>
        ${tabBody}
      </div>

      ${otherWorkouts.length ? `
        <div class="card" style="padding:11px 14px">
          <p class="small muted">Bugün spor yapanlar: ${otherWorkouts.map(({ p, log: ol }) =>
            `${p.avatar} <b>${escapeHtml(p.name)}</b> (−${ol.burnCalories} kcal${ol.steps ? `, ${ol.steps.toLocaleString('tr-TR')} adım` : ''})`
          ).join(' · ')}</p>
        </div>` : ''}

      <!-- Günün Akışı -->
      <div class="row-between" style="margin:16px 0 10px">
        <h2 style="font-size:.96rem">Akış (${visibleMeals.length})</h2>
        <div class="filter-pills">
          <button type="button" class="${feedFilter === 'all' ? 'sel' : ''}" data-filter="all">Tümü</button>
          <button type="button" class="${feedFilter === 'me' ? 'sel' : ''}" data-filter="me">Ben</button>
          <button type="button" class="${feedFilter === 'others' ? 'sel' : ''}" data-filter="others">Diğerleri</button>
        </div>
      </div>

      <div class="meal-feed">
        ${visibleMeals.length
          ? visibleMeals.map(m => renderMealCard(m, me)).join('')
          : `<div class="card placeholder" style="padding:24px 16px"><p class="muted small">Bu gün için henüz öğün yok.</p></div>`}
      </div>`;
  }

  function bind(me, { rerender, navigate, toast }) {
    const date = getDate();
    const myPlayer = Store.getPlayer(me);
    const waterTarget = Body.analyze(myPlayer.profile, Store.getCurrentWeight(me))?.water || 2.5;

    $('#date-prev').onclick = () => { shiftDate(-1); objectingMealId = null; rerender(); };
    $('#date-next').onclick = () => { shiftDate(1); objectingMealId = null; rerender(); };

    const jump = $('#jump-pending');
    if (jump) jump.onclick = () => { selectedDate = jump.dataset.date; feedFilter = 'me'; rerender(); };

    // Üst özet çipleri
    $('#chip-late').onclick = () => {
      const cur = Store.getDayLog(me, date);
      Store.setDayLog(me, date, { noLateEating: !cur.noLateEating });
      rerender();
    };
    $('#chip-sport').onclick = () => { addTab = 'sport'; rerender(); };
    $('#chip-water').onclick = () => { addTab = 'water'; rerender(); };
    $('#chip-clean').onclick = () => {
      const btn = $('#btn-eval-day');
      if (btn) btn.click();
      else toast('Önce öğünlerini ekle, gün sonunda AI onaylar');
    };

    // Sekme değiştir (Öğün | Su | Spor)
    document.querySelectorAll('[data-addtab]').forEach(b => {
      b.onclick = () => { addTab = b.dataset.addtab; rerender(); };
    });

    const btnKey = $('#btn-go-apikey');
    if (btnKey) btnKey.onclick = () => navigate('profile');

    // Günü AI ile onayla (+15p + 20:30 kuralını otomatik kontrol et)
    const btnEvalDay = $('#btn-eval-day');
    if (btnEvalDay) {
      btnEvalDay.onclick = async () => {
        if (!Store.getApiKey()) return toast('Önce Profil sekmesinden Gemini anahtarını gir');
        const myMeals = Store.getMealsByDate(date).filter(m => m.playerId === me);
        if (!myMeals.length) return toast('Önce bugün yediğin öğünleri ekle');
        dayEvalLoading = true;
        rerender();
        try {
          const targetCalories = Body.analyze(myPlayer.profile, Store.getCurrentWeight(me))?.dietCalories || null;
          const res = await AI.evaluateCleanDay({ date, meals: myMeals, targetCalories });
          const cur = Store.getDayLog(me, date);
          const autoLate = cur.noLateEating || isAllBefore2030(myMeals);
          Store.setDayLog(me, date, {
            cleanMeals: res.clean,
            cheat: res.cheat,
            noLateEating: autoLate,
            aiDayVerified: true,
            aiDayComment: res.comment,
          });
          toast(res.clean
            ? 'Gün onaylandı · Temiz Beslenme +15p'
            : (res.cheat === 'heavy' ? 'Ağır kaçamak işlendi (−25p)' : 'Temiz gün onaylanmadı'));
        } catch (err) {
          toast(err.message || 'Değerlendirme yapılamadı');
        } finally {
          dayEvalLoading = false;
          rerender();
        }
      };
    }

    // Öğün sekmesi olayları
    if (addTab === 'meal') {
      document.querySelectorAll('[data-slot]').forEach(btn => {
        btn.onclick = () => {
          activeSlot = btn.dataset.slot;
          document.querySelectorAll('[data-slot]').forEach(b => b.classList.toggle('sel', b === btn));
        };
      });

      const textEl = $('#meal-text');
      if (textEl) textEl.oninput = () => { draftText = textEl.value; };

      const photoInput = $('#meal-photo-input');
      if (photoInput) {
        photoInput.onchange = async () => {
          const file = photoInput.files?.[0];
          if (!file) return;
          try {
            draftPhoto = await AI.compressImage(file);
            toast(`Fotoğraf hazır (${draftPhoto.sizeKB} KB)`);
            rerender();
          } catch (err) { toast(err.message || 'Fotoğraf yüklenemedi'); }
        };
      }

      const btnPhotoDel = $('#btn-photo-remove');
      if (btnPhotoDel) btnPhotoDel.onclick = () => { draftPhoto = null; rerender(); };

      $('#form-meal').addEventListener('submit', async (e) => {
        e.preventDefault();
        let text = (textEl?.value || '').trim();
        if (!text && !draftPhoto) return toast('Ne yediğini yaz veya fotoğraf ekle');
        if (!Store.getApiKey()) return toast('Önce Profil sekmesinden Gemini anahtarını gir');

        aiLoading = true;
        rerender();
        let aiRes;
        try {
          aiRes = await AI.analyzeMeal({
            base64: draftPhoto?.base64 || null,
            mimeType: draftPhoto?.mimeType || null,
            note: text,
          });
        } catch (err) {
          aiLoading = false;
          rerender();
          toast(err.message || 'Analiz başarısız, tekrar dene');
          return;
        }
        aiLoading = false;

        Store.addMeal({
          playerId: me,
          date,
          slot: activeSlot,
          text: text || aiRes.summary || 'Öğün',
          calories: aiRes.calories || null,
          protein: aiRes.protein ?? null,
          carbs: aiRes.carbs ?? null,
          fat: aiRes.fat ?? null,
          photo: draftPhoto?.dataUrl || null,
          aiVerdict: aiRes.verdict || null,
          aiComment: aiRes.comment || null,
        });

        const cur = Store.getDayLog(me, date);
        const patch = {};
        if (aiRes.verdict === 'heavy_cheat') patch.cheat = 'heavy';
        else if (aiRes.verdict === 'light_cheat' && cur.cheat !== 'heavy') patch.cheat = 'light';
        if (cur.aiDayVerified || cur.cleanMeals) {
          patch.cleanMeals = false;
          patch.aiDayVerified = false;
          patch.aiDayComment = null;
        }
        if (Object.keys(patch).length) Store.setDayLog(me, date, patch);

        resetDraft();
        toast(`Kaydedildi · ${aiRes.calories ? `${aiRes.calories} kcal · ` : ''}${AI.VERDICTS[aiRes.verdict]?.badge || ''}`);
        rerender();
      });
    }

    // Su sekmesi olayları
    if (addTab === 'water') {
      const setWater = (nextL) => {
        const val = Math.max(0, Math.min(10, Math.round(nextL * 100) / 100));
        const prev = Store.getDayLog(me, date);
        const reached = val >= waterTarget;
        Store.setDayLog(me, date, { waterLiters: val, water: reached });
        if (reached && !prev.water) toast(`Su hedefi tamamlandı (${val} L) · +5p`);
        rerender();
      };
      document.querySelectorAll('[data-wadd]').forEach(btn => {
        btn.onclick = () => {
          const cur = Store.getDayLog(me, date);
          const curL = cur.waterLiters || (cur.water ? waterTarget : 0);
          setWater(curL + parseFloat(btn.dataset.wadd));
        };
      });
      const btnWSet = $('#btn-water-set');
      if (btnWSet) {
        btnWSet.onclick = () => {
          const raw = parseFloat(String($('#water-input').value || '').replace(',', '.'));
          if (isNaN(raw) || raw < 0 || raw > 10) return toast('0 ile 10 arası litre gir');
          setWater(raw);
        };
      }
    }

    // Spor sekmesi olayları
    if (addTab === 'sport') {
      document.querySelectorAll('[data-sport]').forEach(b => {
        b.onclick = () => {
          activeSport = b.dataset.sport;
          document.querySelectorAll('[data-sport]').forEach(x => x.classList.toggle('sel', x === b));
        };
      });
      document.querySelectorAll('[data-exdel]').forEach(b => {
        b.onclick = () => { Store.deleteWorkout(me, date, b.dataset.exdel); toast('Silindi'); rerender(); };
      });
      const fitInput = $('#fitness-ss-input');
      if (fitInput) {
        fitInput.onchange = async () => {
          const file = fitInput.files?.[0];
          if (!file) return;
          if (!Store.getApiKey()) return toast('Önce Profil\'den Gemini anahtarını gir');
          sportAiLoading = true;
          rerender();
          try {
            const img = await AI.compressImage(file, 720, 0.75);
            const res = await AI.parseFitnessScreenshot({ base64: img.base64, mimeType: img.mimeType });
            const w = Store.getCurrentWeight(me) || myPlayer.profile?.startWeight || 80;
            const burn = res.burnCalories || Math.round(res.steps * 0.045 * (w / 75)) || Math.round(res.minutes * 6);
            if (!res.steps && !burn && !res.minutes) {
              toast('Görüntüde adım veya kalori okunamadı');
            } else {
              Store.addWorkout(me, date, {
                type: 'fitness_ss', label: res.activityName,
                steps: res.steps, minutes: res.minutes, burn, source: 'ai_screenshot',
              });
              toast(`Eklendi: ${res.steps ? `${res.steps.toLocaleString('tr-TR')} adım · ` : ''}−${burn} kcal`);
            }
          } catch (err) { toast(err.message || 'Ekran görüntüsü okunamadı'); }
          finally { sportAiLoading = false; rerender(); }
        };
      }
      $('#form-sport').addEventListener('submit', (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const minutes = parseInt(f.get('minutes') || '0', 10) || 0;
        const steps = parseInt(f.get('steps') || '0', 10) || 0;
        const manualBurn = parseInt(f.get('burn') || '0', 10) || 0;
        if (!minutes && !steps && !manualBurn) return toast('Süre, adım veya kalori gir');

        const sportMeta = SPORTS.find(s => s.id === activeSport) || SPORTS[0];
        const weightKg = Store.getCurrentWeight(me) || myPlayer.profile?.startWeight || 80;
        const calcBurn = manualBurn
          || (minutes ? Math.round(sportMeta.met * weightKg * (minutes / 60)) : 0)
          || Math.round(steps * 0.045 * (weightKg / 75));

        Store.addWorkout(me, date, {
          type: sportMeta.id, label: sportMeta.label, minutes, steps, burn: calcBurn, source: 'manual',
        });
        toast(`Spor kaydedildi (−${calcBurn} kcal)`);
        rerender();
      });
    }

    // Akış olayları
    document.querySelectorAll('[data-filter]').forEach(btn => {
      btn.onclick = () => { feedFilter = btn.dataset.filter; rerender(); };
    });
    document.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = () => {
        if (confirm('Bu öğünü silmek istiyor musun?')) {
          Store.deleteMeal(btn.dataset.del);
          const cur = Store.getDayLog(me, date);
          if (cur.aiDayVerified || cur.cleanMeals) {
            Store.setDayLog(me, date, { cleanMeals: false, aiDayVerified: false, aiDayComment: null });
          }
          toast('Öğün silindi');
          rerender();
        }
      };
    });
    document.querySelectorAll('[data-react]').forEach(btn => {
      btn.onclick = () => {
        const [mealId, emoji] = btn.dataset.react.split(':');
        Store.toggleMealReaction(mealId, me, emoji);
        rerender();
      };
    });
    document.querySelectorAll('[data-obj-open]').forEach(btn => {
      btn.onclick = () => { objectingMealId = btn.dataset.objOpen; rerender(); };
    });
    document.querySelectorAll('[data-obj-cancel]').forEach(btn => {
      btn.onclick = () => { objectingMealId = null; rerender(); };
    });
    document.querySelectorAll('[data-obj-form]').forEach(form => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const mealId = form.dataset.objForm;
        const f = new FormData(form);
        const reason = String(f.get('reason') || '').trim();
        const penalty = parseInt(f.get('penalty'), 10) || -15;
        if (!reason) return;
        Store.addMealObjection(mealId, { by: me, reason, penalty });
        objectingMealId = null;
        toast('İtiraz gönderildi');
        rerender();
      });
    });
    document.querySelectorAll('[data-obj-resolve]').forEach(btn => {
      btn.onclick = () => {
        const [mealId, status] = btn.dataset.objResolve.split(':');
        Store.resolveMealObjection(mealId, status);
        toast(status === 'accepted' ? 'Ceza işlendi' : 'İtiraz reddedildi');
        rerender();
      };
    });
  }

  return { render, bind };
})();
