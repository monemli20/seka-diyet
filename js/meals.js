/* ==========================================================
   Meals — Günlük Yemek Girişi, Alışkanlık Puanlama,
           Arkadaş Akışı, Emoji Tepkileri ve "İtiraz Et" Sistemi
   ========================================================== */
const Meals = (() => {
  const $ = (s) => document.querySelector(s);

  const SLOTS = [
    { id: 'breakfast', label: '🍳 Sabah' },
    { id: 'lunch',     label: '🍽️ Öğle' },
    { id: 'dinner',    label: '🌙 Akşam' },
    { id: 'snack',     label: '🍎 Ara' },
  ];
  const EMOJIS = ['🔥', '💪', '👀', '🍔'];

  const SPORTS = [
    { id: 'walk',     label: '🚶 Yürüyüş',  met: 4.3, stepMode: true },
    { id: 'weights',  label: '🏋️ Ağırlık',  met: 5.5, stepMode: false },
    { id: 'run',      label: '🏃 Koşu',     met: 9.0, stepMode: false },
    { id: 'cardio',   label: '⚽ Spor/Maç', met: 7.5, stepMode: false },
    { id: 'other',    label: '🔥 Diğer',    met: 5.0, stepMode: false },
  ];

  let selectedDate = null;
  let activeSlot = 'lunch';
  let activeSport = 'walk';
  let showSportForm = false;
  let sportAiLoading = false;
  let feedFilter = 'all';     // 'all' | 'me' | 'others'
  let objectingMealId = null; // İtiraz formu açık olan öğün

  // Öğün ekleme taslak durumu (fotoğraf + AI Hakem)
  let draftPhoto = null;      // { dataUrl, base64, mimeType, sizeKB }
  let draftText = '';
  let draftCalories = '';
  let draftAI = null;         // { summary, calories, verdict, comment }
  let aiLoading = false;
  let dayEvalLoading = false;

  function resetDraft() {
    draftPhoto = null;
    draftText = '';
    draftCalories = '';
    draftAI = null;
    aiLoading = false;
  }

  function getDate() {
    if (!selectedDate) selectedDate = Scoring.toDateStr();
    return selectedDate;
  }

  function shiftDate(delta) {
    const [y, m, d] = getDate().split('-').map(Number);
    const dt = new Date(y, m - 1, d + delta);
    const next = Scoring.toDateStr(dt);
    if (next > Scoring.toDateStr()) return; // Geleceğe gitme
    selectedDate = next;
  }

  function formatDateLabel(dateStr) {
    const today = Scoring.toDateStr();
    if (dateStr === today) return 'Bugün';
    const [y, m, d] = today.split('-').map(Number);
    const yest = Scoring.toDateStr(new Date(y, m - 1, d - 1));
    if (dateStr === yest) return 'Dün';
    const [yy, mm, dd] = dateStr.split('-').map(Number);
    const dt = new Date(yy, mm - 1, dd);
    return dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'short' });
  }

  function slotLabel(id) {
    return SLOTS.find(s => s.id === id)?.label || '🍽️ Öğün';
  }

  function formatTime(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }

  function renderMealCard(m, me) {
    const author = Store.getPlayer(m.playerId);
    const isMine = m.playerId === me;
    const obj = m.objection;
    const isObjOpen = objectingMealId === m.id;

    let objectionHtml = '';
    if (obj) {
      const byName = escapeHtml(Store.getPlayer(obj.by)?.name || 'Arkadaşın');
      if (obj.status === 'pending') {
        objectionHtml = `
          <div class="obj-box pending">
            <p class="obj-title">🚨 ${byName} bu öğüne itiraz etti (${obj.penalty}p)</p>
            <p class="small">"${escapeHtml(obj.reason)}"</p>
            ${isMine ? `
              <div class="btn-row" style="margin-top:8px;margin-bottom:0">
                <button type="button" class="btn-obj-accept" data-obj-resolve="${m.id}:accepted">✅ Kabul Et (${obj.penalty}p)</button>
                <button type="button" class="btn-obj-reject" data-obj-resolve="${m.id}:rejected">🛡️ Reddet</button>
              </div>` : `<p class="muted small" style="margin-top:4px">⏳ ${escapeHtml(author.name)} yanıtı bekleniyor...</p>`}
          </div>`;
      } else if (obj.status === 'accepted') {
        objectionHtml = `
          <div class="obj-box accepted">
            ⚖️ Kaçamak itirazı kabul edildi: <b>${obj.penalty} puan</b> · <span>"${escapeHtml(obj.reason)}"</span>
          </div>`;
      } else {
        objectionHtml = `
          <div class="obj-box rejected">
            🛡️ İtiraz reddedildi · <span>"${escapeHtml(obj.reason)}"</span>
          </div>`;
      }
    } else if (!isMine && isObjOpen) {
      objectionHtml = `
        <form class="obj-form" data-obj-form="${m.id}">
          <p class="small" style="font-weight:700;margin-bottom:6px">🚨 Kaçamak İhbarı Gönder</p>
          <input name="reason" maxlength="120" required placeholder="Örn: O lahmacun diyet sayılmaz!" />
          <div class="segmented" style="margin:8px 0">
            <label><input type="radio" name="penalty" value="-15" checked /><span>🍩 Hafif (-15p)</span></label>
            <label><input type="radio" name="penalty" value="-25" /><span>🍔 Ağır (-25p)</span></label>
          </div>
          <div class="btn-row" style="margin-bottom:0">
            <button type="submit" class="btn-danger" style="padding:9px">İtirazı Gönder</button>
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
                ${m.calories ? `<span class="cal-tag">~${m.calories} kcal</span>` : ''}
              </div>
            </div>
          </div>
          ${isMine ? `<button type="button" class="meal-del" data-del="${m.id}" title="Sil">🗑️</button>` : ''}
        </div>

        <p class="meal-text">${escapeHtml(m.text)}</p>
        ${(m.protein != null || m.carbs != null || m.fat != null) ? `
          <div class="macro-mini">
            ${m.protein != null ? `<span>🥩 ${m.protein}g P</span>` : ''}
            ${m.carbs != null ? `<span>🍞 ${m.carbs}g K</span>` : ''}
            ${m.fat != null ? `<span>🥑 ${m.fat}g Y</span>` : ''}
          </div>` : ''}

        ${m.photo ? `<img class="meal-photo" src="${m.photo}" alt="Öğün fotoğrafı" loading="lazy" />` : ''}
        ${m.aiComment ? `
          <div class="ai-verdict ${m.aiVerdict || ''}">
            <div class="row-between" style="margin-bottom:4px">
              <b>🤖 AI Hakem</b>
              ${AI.VERDICTS[m.aiVerdict] ? `<span class="ai-pill" style="--vc:${AI.VERDICTS[m.aiVerdict].color}">${AI.VERDICTS[m.aiVerdict].label}</span>` : ''}
            </div>
            <p>${escapeHtml(m.aiComment)}</p>
          </div>` : ''}

        ${objectionHtml}

        <div class="meal-foot">
          <div class="react-row">
            ${EMOJIS.map(em => {
              const list = m.reactions?.[em] || [];
              const active = list.includes(me);
              return `<button type="button" class="react-btn ${active ? 'active' : ''}" data-react="${m.id}:${em}">
                ${em}${list.length ? ` <span>${list.length}</span>` : ''}
              </button>`;
            }).join('')}
          </div>
          ${!isMine && !obj && !isObjOpen
            ? `<button type="button" class="btn-object" data-obj-open="${m.id}">🚨 İtiraz Et</button>`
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
    const visibleMeals = allMeals.filter(m =>
      feedFilter === 'me' ? m.playerId === me :
      feedFilter === 'others' ? m.playerId !== me : true
    );

    const pendingObjections = Store.getMeals().filter(
      m => m.playerId === me && m.objection?.status === 'pending' && m.date !== date
    );

    const myPlayer = Store.getPlayer(me);
    const myMealsToday = allMeals.filter(m => m.playerId === me);
    const myAnalysis = Body.analyze(myPlayer.profile, Store.getCurrentWeight(me));
    const waterTarget = myAnalysis?.water || 2.5;
    const waterLiters = Math.round((log.waterLiters || (log.water ? waterTarget : 0)) * 100) / 100;
    const waterPct = Math.min(100, Math.round((waterLiters / waterTarget) * 100));

    // Günlük Kalori, Açık (Deficit) ve Makro Toplamları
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
    const calBarPct = effectiveBudget ? Math.min(100, Math.round((eatenCal / effectiveBudget) * 100)) : 0;
    const proteinTarget = myAnalysis ? Math.round(myAnalysis.idealWeight * 1.6) : 120;
    const carbsTarget = dietTarget ? Math.round((dietTarget * 0.4) / 4) : 180;
    const fatTarget = dietTarget ? Math.round((dietTarget * 0.25) / 9) : 60;

    // Diğer oyuncuların bugün yaptığı sporlar
    const otherWorkouts = Store.getPlayers()
      .filter(p => p.id !== me)
      .map(p => ({ p, log: Store.getDayLog(p.id, date) }))
      .filter(x => (x.log.workouts?.length || 0) > 0);

    const habits = [
      { key: 'noLateEating', icon: '🌙', name: '20:30 Kuralı',   sub: 'Gece mutfağı kapalı',   pts: '+5',  on: log.noLateEating },
      { key: 'exercise',     icon: '🏃', name: 'Hareket / Spor', sub: burnCal ? `${burnCal} kcal yakıldı` : '8.000+ adım veya spor', pts: '+10', on: log.exercise },
    ];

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
          🚨 <b>${pendingObjections.length} bekleyen kaçamak itirazın</b> var (${pendingObjections[0].date}) — görmek için dokun ›
        </div>` : ''}

      <!-- Günlük Kalori, Kalori Açığı (Deficit) & Makrolar -->
      <div class="card cal-card">
        <div class="row-between" style="margin-bottom:10px">
          <h2 style="margin:0">🔥 Kalori & Açık</h2>
          ${deficit != null
            ? `<span class="deficit-pill ${deficit >= 0 ? 'good' : 'bad'}">${deficit >= 0 ? `−${deficit} kcal açık` : `+${Math.abs(deficit)} kcal fazla`}</span>`
            : `<span class="muted small">Profilini doldur</span>`}
        </div>

        <div class="cal-stats">
          <div class="cal-stat">
            <small>Alınan</small>
            <b>${eatenCal}</b>
            <span>kcal</span>
          </div>
          <div class="cal-stat">
            <small>Spor Yakımı</small>
            <b style="color:var(--p2)">${burnCal ? `−${burnCal}` : '0'}</b>
            <span>${totalSteps ? `${totalSteps.toLocaleString('tr-TR')} adım` : 'kcal'}</span>
          </div>
          <div class="cal-stat">
            <small>Hedefe Kalan</small>
            <b style="color:${remainingBudget != null && remainingBudget < 0 ? 'var(--red)' : 'var(--green)'}">
              ${remainingBudget != null ? remainingBudget : '—'}
            </b>
            <span>${effectiveBudget ? `/ ${effectiveBudget}` : 'kcal'}</span>
          </div>
        </div>

        ${effectiveBudget ? `
          <div class="progress thin" style="margin:10px 0 12px">
            <div style="width:${calBarPct}%;background:${remainingBudget < 0 ? 'var(--red)' : 'linear-gradient(90deg,var(--p1),var(--green))'}"></div>
          </div>` : ''}

        <div class="macro-grid">
          <div class="macro-col">
            <div class="row-between small"><span>🥩 Protein</span><b>${totalP}g</b></div>
            <div class="progress thin"><div style="width:${Math.min(100, Math.round((totalP / proteinTarget) * 100))}%;background:#f43f5e"></div></div>
          </div>
          <div class="macro-col">
            <div class="row-between small"><span>🍞 Karb</span><b>${totalC}g</b></div>
            <div class="progress thin"><div style="width:${Math.min(100, Math.round((totalC / carbsTarget) * 100))}%;background:#facc15"></div></div>
          </div>
          <div class="macro-col">
            <div class="row-between small"><span>🥑 Yağ</span><b>${totalF}g</b></div>
            <div class="progress thin"><div style="width:${Math.min(100, Math.round((totalF / fatTarget) * 100))}%;background:#22d3ee"></div></div>
          </div>
        </div>
      </div>

      <!-- Günlük Alışkanlık & Puanlama Kartı -->
      <div class="card">
        <div class="row-between" style="margin-bottom:12px">
          <h2 style="margin:0">✅ Günlük Puanların</h2>
          <span class="today-pts ${pts > 0 ? 'pos' : pts < 0 ? 'neg' : ''}">${pts > 0 ? '+' : ''}${pts} puan</span>
        </div>

        <!-- AI Onaylı Temiz Beslenme Kutusu (Elle tıklanamaz, tüm öğünler sonrası AI onaylar) -->
        <div class="clean-ai-box ${log.cleanMeals ? 'approved' : (log.aiDayVerified && !log.cleanMeals ? 'rejected' : '')}">
          <div class="row-between">
            <span class="clean-ai-title">🥗 Temiz Beslenme <small class="muted">(AI Hakem Onaylı)</small></span>
            <span class="clean-ai-pts">${log.cleanMeals ? '✓ +15p' : (log.aiDayVerified ? '✕ Onaylanmadı' : '🔒 +15p')}</span>
          </div>
          ${log.aiDayComment ? `<p class="small" style="margin-top:6px">🤖 ${escapeHtml(log.aiDayComment)}</p>` : `
            <p class="muted small" style="margin-top:5px">
              ${myMealsToday.length
                ? `Bugün <b>${myMealsToday.length} öğün</b> kaydettin. Tüm öğünlerin bitince AI Hakeme onaylat.`
                : 'Önce aşağıdan öğünlerini AI Hakeme yorumlatıp kaydet, gün sonunda onay al.'}
            </p>`}
          <button type="button" class="btn-ai-day" id="btn-eval-day" ${(dayEvalLoading || !myMealsToday.length) ? 'disabled' : ''}>
            ${dayEvalLoading
              ? '⏳ AI Hakem tüm günü inceliyor...'
              : (log.cleanMeals ? '🔄 Günü Yeniden AI\'ya Değerlendir' : `🤖 Bugünkü ${myMealsToday.length || ''} Öğünü AI'ya Onaylat (+15p)`)}
          </button>
        </div>

        <div class="habit-toggle-grid" style="margin-top:10px">
          ${habits.map(h => `
            <button type="button" class="habit-toggle ${h.on ? 'on' : ''}" data-habit="${h.key}">
              <div class="ht-top"><span>${h.icon}</span><b>${h.on ? '✓' : h.pts}</b></div>
              <div class="ht-name">${h.name}</div>
              <div class="ht-sub">${h.sub}</div>
            </button>`).join('')}
        </div>

        <!-- Hızlı Su Sayacı & Litre Girişi -->
        <div class="water-box ${log.water ? 'done' : ''}">
          <div class="row-between">
            <span class="water-title">💧 Su Takibi <b>${waterLiters.toFixed(2).replace(/\.00$/, '')} / ${waterTarget} L</b></span>
            <span class="water-pts">${log.water ? '✓ +5p' : '+5p'}</span>
          </div>
          <div class="progress thin" style="margin:8px 0 10px"><div class="water-fill" style="width:${waterPct}%"></div></div>
          <div class="water-controls">
            <button type="button" class="w-btn" data-wadd="-0.25">−250 ml</button>
            <button type="button" class="w-btn primary" data-wadd="0.25">+1 Bardak</button>
            <button type="button" class="w-btn primary" data-wadd="0.5">+500 ml</button>
          </div>
          <div class="water-manual">
            <input id="water-input" type="number" inputmode="decimal" step="0.1" min="0" max="10" value="${waterLiters || ''}" placeholder="Örn: 2.5 L" />
            <button type="button" class="btn-chip" id="btn-water-set">Litre Kaydet</button>
          </div>
        </div>

        <div class="cheat-row">
          <button type="button" class="cheat-btn ${log.cheat === 'light' ? 'on' : ''}" data-cheat="light">
            🍩 Hafif Kaçamak <b>-15p</b>
          </button>
          <button type="button" class="cheat-btn ${log.cheat === 'heavy' ? 'on' : ''}" data-cheat="heavy">
            🍔 Ağır Kaçamak <b>-25p</b>
          </button>
        </div>
      </div>

      <!-- Spor, Adım & Apple Fitness Kartı -->
      <div class="card">
        <div class="row-between">
          <div>
            <h2 style="margin:0">🏃 Spor & Adım</h2>
            <p class="muted small">${burnCal ? `Bugün <b>${burnCal} kcal</b> yaktın${totalSteps ? ` · ${totalSteps.toLocaleString('tr-TR')} adım` : ''}` : '30+ dk spor veya 8.000+ adım → +10p otomatik açılır'}</p>
          </div>
          <button type="button" class="btn-chip" id="btn-toggle-sport">${showSportForm ? '✕ Kapat' : '+ Spor Ekle'}</button>
        </div>

        ${workouts.length ? `
          <div class="workout-list">
            ${workouts.map(w => `
              <div class="workout-row">
                <div>
                  <b>${escapeHtml(w.label)}</b>
                  <span class="muted small">
                    ${w.steps ? ` · ${w.steps.toLocaleString('tr-TR')} adım` : ''}
                    ${w.minutes ? ` · ${w.minutes} dk` : ''}
                    · <b style="color:var(--p2)">−${w.burn} kcal</b>
                  </span>
                </div>
                <button type="button" class="meal-del" data-exdel="${w.id}" title="Sil">🗑️</button>
              </div>`).join('')}
          </div>` : ''}

        ${otherWorkouts.length ? `
          <div class="other-workouts">
            ${otherWorkouts.map(({ p, log: ol }) => `
              <span>${p.avatar} <b>${escapeHtml(p.name)}</b>: −${ol.burnCalories} kcal${ol.steps ? ` (${ol.steps.toLocaleString('tr-TR')} adım)` : ''}</span>
            `).join(' · ')}
          </div>` : ''}

        ${showSportForm ? `
          <form class="sport-form" id="form-sport" autocomplete="off">
            <!-- Apple Fitness / Sağlık Ekran Görüntüsü Oku -->
            <label class="fitness-scan-btn" for="fitness-ss-input">
              ${sportAiLoading ? '⏳ Ekran görüntüsü okunuyor...' : '📸 Apple Fitness / Sağlık Ekran Görüntüsü Oku (AI)'}
            </label>
            <input type="file" id="fitness-ss-input" accept="image/*" class="hidden" ${sportAiLoading ? 'disabled' : ''} />

            <div class="sport-chips">
              ${SPORTS.map(s => `
                <button type="button" class="slot-chip ${activeSport === s.id ? 'sel' : ''}" data-sport="${s.id}">${s.label}</button>
              `).join('')}
            </div>

            <div class="grid-3" style="margin-top:10px">
              <label class="field" style="margin-bottom:8px"><span>Süre (dk)</span>
                <input name="minutes" type="number" inputmode="numeric" min="0" max="600" placeholder="45" /></label>
              <label class="field" style="margin-bottom:8px"><span>Adım</span>
                <input name="steps" type="number" inputmode="numeric" min="0" max="100000" placeholder="9000" /></label>
              <label class="field" style="margin-bottom:8px"><span>Yakılan kcal</span>
                <input name="burn" type="number" inputmode="numeric" min="0" max="5000" placeholder="Oto" /></label>
            </div>
            <button type="submit" class="btn-primary" style="padding:11px">Sporu Kaydet 🔥</button>
          </form>` : ''}
      </div>

      <!-- Öğün Ekleme Formu (Manuel + AI Hakem) -->
      <form class="card" id="form-meal" autocomplete="off">
        <div class="row-between" style="margin-bottom:10px">
          <h2 style="margin:0">🍽️ Öğün Ekle</h2>
          ${Store.getApiKey()
            ? `<span class="ai-ready-badge">🤖 AI Hakem Hazır</span>`
            : `<button type="button" class="ai-setup-btn" id="btn-go-apikey">🔑 AI Anahtarı Ekle</button>`}
        </div>

        <div class="slot-row">
          ${SLOTS.map(s => `
            <button type="button" class="slot-chip ${activeSlot === s.id ? 'sel' : ''}" data-slot="${s.id}">${s.label}</button>
          `).join('')}
        </div>

        <!-- Fotoğraf Alanı -->
        <div class="photo-area">
          ${draftPhoto ? `
            <div class="photo-preview">
              <img src="${draftPhoto.dataUrl}" alt="Tabak önizleme" />
              <span class="photo-size">${draftPhoto.sizeKB} KB</span>
              <button type="button" class="photo-remove" id="btn-photo-remove" title="Fotoğrafı kaldır">✕</button>
            </div>` : `
            <label class="photo-drop" for="meal-photo-input">
              <span>📸</span>
              <div>
                <b>Tabak Fotoğrafı Çek / Seç</b>
                <p class="muted small">Otomatik küçültülür · Gemini AI yorumlar</p>
              </div>
            </label>`}
          <input type="file" id="meal-photo-input" accept="image/*" capture="environment" class="hidden" />
        </div>

        <button type="button" class="btn-ai ${aiLoading ? 'loading' : ''}" id="btn-ai-analyze" ${aiLoading ? 'disabled' : ''}>
          ${aiLoading ? '⏳ AI Hakem tabağı inceliyor...' : (draftPhoto ? '🤖 Fotoğrafı AI Hakeme Yorumlat' : '🤖 Yazdığımı AI Hakeme Sor')}
        </button>

        ${draftAI ? `
          <div class="ai-verdict ${draftAI.verdict}" style="margin-top:10px;margin-bottom:0">
            <div class="row-between" style="margin-bottom:4px">
              <b>🤖 AI Hakem Öğün Yorumu</b>
              <span class="ai-pill" style="--vc:${AI.VERDICTS[draftAI.verdict].color}">${AI.VERDICTS[draftAI.verdict].label}</span>
            </div>
            <p class="small">${escapeHtml(draftAI.comment)}</p>
          </div>` : ''}

        <label class="field" style="margin-top:12px">
          <span>Ne yedin?</span>
          <textarea id="meal-text" name="text" rows="2" maxlength="300" required placeholder="Elle yaz veya fotoğraf çek — kaydederken AI Hakem yorumlar...">${escapeHtml(draftText)}</textarea>
        </label>

        <div class="meal-submit-row">
          <input id="meal-calories" name="calories" type="number" inputmode="numeric" min="10" max="5000" value="${escapeHtml(draftCalories)}" placeholder="~kcal (opsiyonel)" />
          <button type="submit" class="btn-primary" ${aiLoading ? 'disabled' : ''}>${aiLoading ? '⏳ Yorumluyor...' : '+ AI ile Kaydet'}</button>
        </div>
      </form>

      <!-- Günün Akışı -->
      <div class="row-between" style="margin:18px 0 10px">
        <h2 style="font-size:1.1rem">📜 Günün Akışı (${visibleMeals.length})</h2>
        <div class="filter-pills">
          <button type="button" class="${feedFilter === 'all' ? 'sel' : ''}" data-filter="all">Tümü</button>
          <button type="button" class="${feedFilter === 'me' ? 'sel' : ''}" data-filter="me">Ben</button>
          <button type="button" class="${feedFilter === 'others' ? 'sel' : ''}" data-filter="others">Diğerleri</button>
        </div>
      </div>

      <div class="meal-feed">
        ${visibleMeals.length
          ? visibleMeals.map(m => renderMealCard(m, me)).join('')
          : `<div class="card placeholder" style="padding:26px 16px">
               <p class="muted">Bu gün için henüz öğün kaydı yok. İlk öğünü yukarıdan ekle! 🥗</p>
             </div>`}
      </div>`;
  }

  function bind(me, { rerender, navigate, toast }) {
    const date = getDate();

    $('#date-prev').onclick = () => { shiftDate(-1); objectingMealId = null; rerender(); };
    $('#date-next').onclick = () => { shiftDate(1); objectingMealId = null; rerender(); };

    const btnKey = $('#btn-go-apikey');
    if (btnKey) btnKey.onclick = () => navigate('profile');

    const textEl = $('#meal-text');
    const calEl = $('#meal-calories');
    if (textEl) textEl.oninput = () => { draftText = textEl.value; };
    if (calEl) calEl.oninput = () => { draftCalories = calEl.value; };

    // Fotoğraf seç & sıkıştır
    const photoInput = $('#meal-photo-input');
    if (photoInput) {
      photoInput.onchange = async () => {
        const file = photoInput.files?.[0];
        if (!file) return;
        try {
          draftPhoto = await AI.compressImage(file);
          draftAI = null;
          toast(`Fotoğraf hazır (${draftPhoto.sizeKB} KB) 📸`);
          rerender();
        } catch (err) {
          toast(err.message || 'Fotoğraf yüklenemedi');
        }
      };
    }

    const btnPhotoDel = $('#btn-photo-remove');
    if (btnPhotoDel) btnPhotoDel.onclick = () => { draftPhoto = null; draftAI = null; rerender(); };

    // Günün tüm öğünlerini AI Hakeme topluca değerlendirt (+15p Temiz Beslenme onayı)
    const btnEvalDay = $('#btn-eval-day');
    if (btnEvalDay) {
      btnEvalDay.onclick = async () => {
        if (!Store.getApiKey()) {
          toast('Önce Profil sekmesinden Gemini API anahtarını gir 🔑');
          return;
        }
        const myMeals = Store.getMealsByDate(date).filter(m => m.playerId === me);
        if (!myMeals.length) {
          toast('Önce bugün yediğin öğünleri kaydet 🍽️');
          return;
        }
        dayEvalLoading = true;
        rerender();
        try {
          const p = Store.getPlayer(me);
          const targetCalories = Body.analyze(p.profile, Store.getCurrentWeight(me))?.dietCalories || null;
          const res = await AI.evaluateCleanDay({ date, meals: myMeals, targetCalories });
          Store.setDayLog(me, date, {
            cleanMeals: res.clean,
            cheat: res.cheat,
            aiDayVerified: true,
            aiDayComment: res.comment,
          });
          toast(res.clean
            ? '🤖 AI Hakem günü onayladı! Temiz Beslenme +15 puan 🔥'
            : (res.cheat === 'heavy' ? '🤖 Ağır kaçamak tespit edildi (-25p) 🍔' : '🤖 Temiz gün onaylanmadı 🍩'));
        } catch (err) {
          toast(err.message || 'AI Hakem günü değerlendiremedi');
        } finally {
          dayEvalLoading = false;
          rerender();
        }
      };
    }

    // AI Hakem Analiz Butonu
    const btnAI = $('#btn-ai-analyze');
    if (btnAI) {
      btnAI.onclick = async () => {
        if (!Store.getApiKey()) {
          toast('Önce Profil sekmesinden Gemini API anahtarını gir 🔑');
          return;
        }
        if (!draftPhoto && !draftText.trim()) {
          toast('Önce fotoğraf seç veya ne yediğini yaz 📸');
          return;
        }
        aiLoading = true;
        rerender();
        try {
          const result = await AI.analyzeMeal({
            base64: draftPhoto?.base64 || null,
            mimeType: draftPhoto?.mimeType || null,
            note: draftText.trim(),
          });
          draftAI = result;
          if (result.summary) draftText = result.summary;
          if (result.calories) draftCalories = String(result.calories);
          toast(`AI Hakem: ${AI.VERDICTS[result.verdict].label}`);
        } catch (err) {
          toast(err.message || 'AI Hakem yanıt veremedi');
        } finally {
          aiLoading = false;
          rerender();
        }
      };
    }

    const jump = $('#jump-pending');
    if (jump) jump.onclick = () => { selectedDate = jump.dataset.date; feedFilter = 'me'; rerender(); };

    // Alışkanlık butonları
    document.querySelectorAll('[data-habit]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.habit;
        const log = Store.getDayLog(me, date);
        Store.setDayLog(me, date, { [key]: !log[key] });
        rerender();
      };
    });

    // Hızlı su sayacı ve litre girişi
    const myPlayer = Store.getPlayer(me);
    const waterTarget = Body.analyze(myPlayer.profile, Store.getCurrentWeight(me))?.water || 2.5;
    const setWater = (nextL) => {
      const val = Math.max(0, Math.min(10, Math.round(nextL * 100) / 100));
      const prev = Store.getDayLog(me, date);
      const reached = val >= waterTarget;
      Store.setDayLog(me, date, { waterLiters: val, water: reached });
      if (reached && !prev.water) toast(`Su hedefi tamamlandı (${val} L) · +5 puan 💧`);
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

    // Spor & Apple Fitness formu
    const btnToggleSport = $('#btn-toggle-sport');
    if (btnToggleSport) btnToggleSport.onclick = () => { showSportForm = !showSportForm; rerender(); };

    document.querySelectorAll('[data-sport]').forEach(b => {
      b.onclick = () => {
        activeSport = b.dataset.sport;
        document.querySelectorAll('[data-sport]').forEach(x => x.classList.toggle('sel', x === b));
      };
    });

    document.querySelectorAll('[data-exdel]').forEach(b => {
      b.onclick = () => {
        Store.deleteWorkout(me, date, b.dataset.exdel);
        toast('Spor kaydı silindi');
        rerender();
      };
    });

    const fitInput = $('#fitness-ss-input');
    if (fitInput) {
      fitInput.onchange = async () => {
        const file = fitInput.files?.[0];
        if (!file) return;
        if (!Store.getApiKey()) return toast('Önce Profil\'den Gemini API anahtarını gir 🔑');
        sportAiLoading = true;
        rerender();
        try {
          const img = await AI.compressImage(file, 720, 0.75);
          const res = await AI.parseFitnessScreenshot({ base64: img.base64, mimeType: img.mimeType });
          const w = Store.getCurrentWeight(me) || myPlayer.profile?.startWeight || 80;
          const burn = res.burnCalories || Math.round(res.steps * 0.045 * (w / 75)) || Math.round(res.minutes * 6);
          if (!res.steps && !burn && !res.minutes) {
            toast('Ekran görüntüsünde adım/kalori bulunamadı');
          } else {
            Store.addWorkout(me, date, {
              type: 'fitness_ss',
              label: `📸 ${res.activityName}`,
              steps: res.steps,
              minutes: res.minutes,
              burn,
              source: 'ai_screenshot',
            });
            showSportForm = false;
            toast(`Fitness okundu: ${res.steps ? `${res.steps.toLocaleString('tr-TR')} adım · ` : ''}${burn} kcal 🔥`);
          }
        } catch (err) {
          toast(err.message || 'Ekran görüntüsü okunamadı');
        } finally {
          sportAiLoading = false;
          rerender();
        }
      };
    }

    const formSport = $('#form-sport');
    if (formSport) {
      formSport.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const minutes = parseInt(f.get('minutes') || '0', 10) || 0;
        const steps = parseInt(f.get('steps') || '0', 10) || 0;
        const manualBurn = parseInt(f.get('burn') || '0', 10) || 0;
        if (!minutes && !steps && !manualBurn) return toast('Süre, adım veya kalori gir');

        const sportMeta = SPORTS.find(s => s.id === activeSport) || SPORTS[0];
        const weightKg = Store.getCurrentWeight(me) || myPlayer.profile?.startWeight || 80;
        // MET formülü: kcal = MET * kilo * (dakika / 60); adım varsa 0.045 * kilo/75
        const calcBurn = manualBurn
          || (minutes ? Math.round(sportMeta.met * weightKg * (minutes / 60)) : 0)
          || Math.round(steps * 0.045 * (weightKg / 75));

        Store.addWorkout(me, date, {
          type: sportMeta.id,
          label: sportMeta.label,
          minutes,
          steps,
          burn: calcBurn,
          source: 'manual',
        });
        showSportForm = false;
        toast(`Spor kaydedildi (−${calcBurn} kcal) 🏃`);
        rerender();
      });
    }

    // Kaçamak butonları
    document.querySelectorAll('[data-cheat]').forEach(btn => {
      btn.onclick = () => {
        const type = btn.dataset.cheat;
        const log = Store.getDayLog(me, date);
        const next = log.cheat === type ? null : type;
        Store.setDayLog(me, date, { cheat: next });
        toast(next ? (next === 'heavy' ? 'Ağır kaçamak işlendi (-25p) 🍔' : 'Hafif kaçamak işlendi (-15p) 🍩') : 'Kaçamak kaldırıldı');
        rerender();
      };
    });

    // Öğün slot seçimi
    document.querySelectorAll('[data-slot]').forEach(btn => {
      btn.onclick = () => {
        activeSlot = btn.dataset.slot;
        document.querySelectorAll('[data-slot]').forEach(b => b.classList.toggle('sel', b === btn));
      };
    });

    // Öğün ekleme formu — henüz AI yorumlatılmadıysa kaydederken otomatik AI Hakemden geçirir
    $('#form-meal').addEventListener('submit', async (e) => {
      e.preventDefault();
      let text = (textEl?.value || '').trim();
      if (!text && !draftPhoto) return;

      if (!draftAI) {
        if (!Store.getApiKey()) {
          toast('Öğün kaydı için Profil\'den Gemini API anahtarını gir 🔑');
          return;
        }
        aiLoading = true;
        rerender();
        try {
          draftAI = await AI.analyzeMeal({
            base64: draftPhoto?.base64 || null,
            mimeType: draftPhoto?.mimeType || null,
            note: text,
          });
          if (!text && draftAI.summary) text = draftAI.summary;
          if (!calEl?.value && draftAI.calories) draftCalories = String(draftAI.calories);
        } catch (err) {
          aiLoading = false;
          rerender();
          toast(err.message || 'AI Hakem yorumlayamadı, tekrar dene');
          return;
        }
        aiLoading = false;
      }

      const calRaw = parseInt((calEl?.value || draftCalories || ''), 10);
      const calories = isNaN(calRaw) ? (draftAI?.calories || null) : calRaw;

      Store.addMeal({
        playerId: me,
        date,
        slot: activeSlot,
        text: text || draftAI?.summary || 'Öğün',
        calories,
        protein: draftAI?.protein ?? null,
        carbs: draftAI?.carbs ?? null,
        fat: draftAI?.fat ?? null,
        photo: draftPhoto?.dataUrl || null,
        aiVerdict: draftAI?.verdict || null,
        aiComment: draftAI?.comment || null,
      });

      // Yeni öğün eklenince önceki gün sonu AI onayı sıfırlanır (anti-hile: son öğünden sonra tekrar onaylat)
      const cur = Store.getDayLog(me, date);
      if (cur.aiDayVerified || cur.cleanMeals) {
        Store.setDayLog(me, date, { cleanMeals: false, aiDayVerified: false, aiDayComment: null });
        toast('Öğün kaydedildi · Son öğünden sonra günü tekrar AI\'ya onaylat 🤖');
      } else {
        toast(`Öğün AI yorumuyla kaydedildi (${AI.VERDICTS[draftAI.verdict]?.label || '🍽️'})`);
      }

      resetDraft();
      rerender();
    });

    // Akış filtresi
    document.querySelectorAll('[data-filter]').forEach(btn => {
      btn.onclick = () => { feedFilter = btn.dataset.filter; rerender(); };
    });

    // Silme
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

    // Emoji tepkisi
    document.querySelectorAll('[data-react]').forEach(btn => {
      btn.onclick = () => {
        const [mealId, emoji] = btn.dataset.react.split(':');
        Store.toggleMealReaction(mealId, me, emoji);
        rerender();
      };
    });

    // İtiraz aç / kapat / gönder / yanıtla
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
        toast('Kaçamak itirazı gönderildi 🚨');
        rerender();
      });
    });
    document.querySelectorAll('[data-obj-resolve]').forEach(btn => {
      btn.onclick = () => {
        const [mealId, status] = btn.dataset.objResolve.split(':');
        Store.resolveMealObjection(mealId, status);
        toast(status === 'accepted' ? 'Dürüstlük kazanır, ceza işlendi ⚖️' : 'İtiraz reddedildi 🛡️');
        rerender();
      };
    });
  }

  return { render, bind };
})();
