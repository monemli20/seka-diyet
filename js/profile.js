/* ==========================================================
   Profile — Profil, Vücut Analizi Göstergesi ve Ayarlar
   ========================================================== */
const Profile = (() => {
  const $ = (s) => document.querySelector(s);
  const AVATARS = ['🦁','🐺','🐻','🐯','🦍','🐗','🦅','🐉','🦈','🐂','🐼','🦊','🔥','💪','⚡','🏋️'];
  let editing = false;

  function analysisCard(p) {
    const a = Body.analyze(p.profile, Store.getCurrentWeight(p.id));
    if (!a) {
      return `
        <div class="card highlight-card">
          <h2>📊 Vücut Analizi</h2>
          <p class="muted">Yaş, boy, cinsiyet ve başlangıç kilonu aşağıdan girdiğinde
          <b>olman gereken ideal kilo</b>, VKİ durumun ve günlük kalori/su rehberin burada belirecek.</p>
        </div>`;
    }
    // VKİ çubuğunda konum (15 - 40 aralığı)
    const pos = Math.max(0, Math.min(100, ((a.bmi - 15) / 25) * 100));
    return `
      <div class="card highlight-card">
        <div class="row-between">
          <h2>Vücut Analizi</h2>
          <span class="chip" style="--chip:${a.category.color}">${a.category.label}</span>
        </div>

        <div class="ideal-box">
          <div>
            <p class="muted small">Şu anki kilon</p>
            <p class="big-num">${a.weight}<small> kg</small></p>
          </div>
          <div class="arrow">➜</div>
          <div class="right">
            <p class="muted small">${a.hasCustomGoal ? 'Hedef kilon' : 'İdeal kilon'}</p>
            <p class="big-num accent">${a.goalWeight}<small> kg</small></p>
          </div>
        </div>
        <p class="muted small center">
          İdeal kilo: <b>${a.idealWeight} kg</b> · Sağlıklı aralık: <b>${a.healthyMin} – ${a.healthyMax} kg</b>
        </p>

        <div class="bmi-bar">
          <div class="bmi-track"></div>
          <div class="bmi-marker" style="left:${pos}%"><span>${a.bmi}</span></div>
        </div>
        <div class="bmi-labels"><span>15</span><span>18.5</span><span>25</span><span>30</span><span>35</span><span>40</span></div>

        <div class="progress-wrap">
          <div class="row-between small"><span>Hedefe yakınlık</span><b>%${a.progress}</b></div>
          <div class="progress"><div style="width:${a.progress}%"></div></div>
          <p class="muted small">${a.lost > 0 ? `Başlangıçtan beri <b>${a.lost} kg</b> verdin 🔥` : 'Yolculuk yeni başlıyor 💪'}</p>
        </div>

        <div class="stat-grid">
          <div class="stat"><span>🎯</span><b>${a.remaining} kg</b><small>Hedefe kalan</small></div>
          <div class="stat"><span>📅</span><b>~${a.weeksEstimate} hafta</b><small>Haftada 0.5 kg ile</small></div>
          <div class="stat"><span>🍽️</span><b>${a.dietCalories} kcal</b><small>Günlük diyet kalorisi</small></div>
          <div class="stat"><span>💧</span><b>${a.water} L</b><small>Günlük su hedefi</small></div>
        </div>
        <p class="note">ℹ️ Bu göstergeler sadece rehberdir, <b>yarışma puanını etkilemez</b>.
          Bazal metabolizma: ${a.bmr} kcal · Günlük harcama: ~${a.tdee} kcal.</p>
      </div>`;
  }

  function render(me) {
    const p = Store.getPlayer(me);
    const pr = p.profile || {};
    const isComplete = !!(pr.age && pr.height && pr.startWeight && pr.gender);
    const showForm = !isComplete || editing;
    const key = Store.getApiKey();
    const actOptions = Object.entries(Body.ACTIVITY)
      .map(([k, v]) => `<option value="${k}" ${pr.activity === k ? 'selected' : ''}>${v.label}</option>`).join('');

    const profileSummary = `
      <div class="card">
        <div class="row-between">
          <div class="topbar-user">
            <span class="avatar-sm">${p.avatar}</span>
            <div>
              <p class="topbar-name">${escapeHtml(p.name)}</p>
              <p class="muted small">${pr.age} yaş · ${pr.height} cm · Başlangıç ${pr.startWeight} kg</p>
            </div>
          </div>
          <button type="button" class="btn-chip" id="btn-edit-profile">✏️ Düzenle</button>
        </div>
      </div>`;

    const profileForm = `
      <form class="card" id="form-profile" autocomplete="off">
        <div class="row-between" style="margin-bottom:12px">
          <h2 style="margin:0">👤 Kişisel Bilgiler</h2>
          ${isComplete ? '<button type="button" class="btn-chip" id="btn-cancel-edit">✕ Kapat</button>' : ''}
        </div>
        <label class="field"><span>İsim / Lakap</span>
          <input name="name" maxlength="20" value="${escapeHtml(p.name)}" required /></label>

        <div class="field"><span>Avatar</span>
          <div class="avatar-grid" id="avatar-grid">
            ${AVATARS.map(a => `<button type="button" data-a="${a}" class="${a === p.avatar ? 'sel' : ''}">${a}</button>`).join('')}
          </div>
        </div>

        <div class="field"><span>Cinsiyet</span>
          <div class="segmented">
            <label><input type="radio" name="gender" value="male" ${pr.gender === 'male' ? 'checked' : ''}/><span>👨 Erkek</span></label>
            <label><input type="radio" name="gender" value="female" ${pr.gender === 'female' ? 'checked' : ''}/><span>👩 Kadın</span></label>
          </div>
        </div>

        <div class="grid-2">
          <label class="field"><span>Yaş</span>
            <input name="age" type="number" inputmode="numeric" min="14" max="99" value="${pr.age ?? ''}" placeholder="30" /></label>
          <label class="field"><span>Boy (cm)</span>
            <input name="height" type="number" inputmode="numeric" min="120" max="230" value="${pr.height ?? ''}" placeholder="178" /></label>
        </div>

        <div class="grid-2">
          <label class="field"><span>Başlangıç Kilosu (kg)</span>
            <input name="startWeight" type="number" inputmode="decimal" step="0.1" min="35" max="300" value="${pr.startWeight ?? ''}" placeholder="93" /></label>
          <label class="field"><span>Hedef Kilo (kg)</span>
            <input name="targetWeight" type="number" inputmode="decimal" step="0.1" min="35" max="250" value="${pr.targetWeight ?? ''}" placeholder="Opsiyonel (örn: 80)" /></label>
        </div>

        <label class="field"><span>Günlük Hareket Seviyesi</span>
          <select name="activity">${actOptions}</select></label>

        <button class="btn-primary" type="submit">Kaydet</button>
      </form>`;

    const badges = Badges.evaluate(me);
    const earnedCount = badges.filter(b => b.unlocked).length;

    return `
      <h1 class="section-title">Profil</h1>
      ${analysisCard(p)}
      ${showForm ? profileForm : profileSummary}

      <!-- Kalıcı Rozetler (Başarımlar) -->
      <div class="card">
        <div class="row-between" style="margin-bottom:10px">
          <h2 style="margin:0">Rozetler</h2>
          <span class="muted small"><b>${earnedCount}</b> / ${badges.length}</span>
        </div>
        <div class="badge-grid">
          ${badges.map(b => `
            <div class="ach-badge ${b.unlocked ? 'unlocked' : ''}">
              <span class="ach-icon">${b.icon}</span>
              <b>${b.name}</b>
              <small>${b.desc}</small>
            </div>`).join('')}
        </div>
      </div>

      <div class="card">
        <h2>Gemini API Anahtarı</h2>
        <p class="muted small">Tabak fotoğraflarını yorumlamak için. Anahtar <b>sadece bu cihazda</b> saklanır,
          GitHub'a veya veritabanına asla gitmez. İkiniz aynı anahtarı kullanabilirsiniz.</p>
        <div class="key-row">
          <input id="api-key" type="password" placeholder="AIza..." value="${escapeHtml(key)}" autocomplete="off" spellcheck="false" />
          <button type="button" class="icon-btn" id="btn-eye" title="Göster/Gizle">👁️</button>
        </div>
        <div class="btn-row">
          <button type="button" class="btn-secondary" id="btn-key-save">Kaydet</button>
          <button type="button" class="btn-secondary" id="btn-key-test">Test Et</button>
        </div>
        <p class="small" id="key-status">${key ? '✅ Bu cihazda kayıtlı bir anahtar var.' : ''}</p>
        <p class="muted small">Anahtarın yok mu? <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>
          → Gmail ile gir → <b>Create API key</b>. Ücretsizdir, kredi kartı istemez.</p>
      </div>

      <div class="card">
        <h2>Hatırlatıcı Bildirimler</h2>
        <p class="muted small" style="margin-bottom:10px">
          Öğün, su ve gün sonu saatlerinde hatırlatma al (zaten girmişsen rahatsız etmez).
        </p>
        ${(() => {
          const rcfg = Reminders.loadConfig();
          const active = rcfg.enabled && Reminders.getPermission() === 'granted';
          return `
            <div class="btn-row">
              <button type="button" class="${active ? 'btn-secondary' : 'btn-primary'}" id="btn-rem-toggle">
                ${active ? 'Bildirimler Açık · Kapat' : 'Bildirimleri Aç'}
              </button>
              <button type="button" class="btn-secondary" id="btn-rem-test">Test Gönder</button>
            </div>
            <div class="rem-list">
              ${rcfg.slots.map(s => `
                <div class="rem-row">
                  <label class="rem-check">
                    <input type="checkbox" data-rem-en="${s.id}" ${s.enabled ? 'checked' : ''} />
                    <span>${s.label}</span>
                  </label>
                  <input type="time" class="rem-time" data-rem-time="${s.id}" value="${s.time}" />
                </div>`).join('')}
            </div>
            <button type="button" class="btn-secondary" id="btn-rem-ics" style="margin-top:10px">
              Telefon Takvimine Günlük Alarm Ekle (.ics)
            </button>
            <p class="muted small" style="margin-top:8px">
              Not: Tarayıcı bildirimleri uygulama açıkken/arka plandayken çalışır. Telefon kapalıyken bile kesin çalması için üstteki <b>.ics Takvim Alarmı</b> dosyasını indirip takvimine ekleyebilirsin.
            </p>`;
        })()}
      </div>

      <div class="card">
        <h2>Apple Fitness Kestirmesi</h2>
        <p class="muted small">iPhone'daki <b>Kestirmeler</b> uygulamasıyla Apple Sağlık adım & aktif kalorini tek dokunuşla Seka Diyet'e aktarabilirsin:</p>
        <ol class="shortcut-steps">
          <li><b>Kestirmeler</b> → <b>+</b> → <i>Sağlık Örneklerini Bul</i> (Adımlar, Bugün) → <i>İstatistikleri Hesapla: Toplam</i></li>
          <li><i>Sağlık Örneklerini Bul</i> (Aktif Enerji, Bugün) → <i>İstatistikleri Hesapla: Toplam</i></li>
          <li><i>URL'yi Aç</i> ekle ve aşağıdaki linki yapıştır (<code>ADIM</code> ve <code>KALORI</code> yerine üstteki sonuçları seç):</li>
        </ol>
        <div class="key-row" style="margin-top:8px">
          <input id="shortcut-url" type="text" readonly value="${escapeHtml(location.origin + location.pathname)}#meals?steps=ADIM&burn=KALORI" />
          <button type="button" class="icon-btn" id="btn-copy-shortcut" title="Kopyala">📋</button>
        </div>
        <p class="muted small">Kestirmeyi kurmakla uğraşmak istemezsen <b>Öğünler → Spor Ekle → 📸 Ekran Görüntüsü Oku</b> ile Apple Fitness halkalarının fotoğrafını atman da yeterli!</p>
      </div>

      <form class="card" id="form-pin" autocomplete="off">
        <h2>PIN Değiştir</h2>
        <div class="grid-2">
          <label class="field"><span>Mevcut PIN</span>
            <input name="old" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required /></label>
          <label class="field"><span>Yeni PIN</span>
            <input name="new" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required /></label>
        </div>
        <button class="btn-secondary" type="submit">PIN'i Güncelle</button>
      </form>

      <div class="card">
        <h2>${Store.getMode() === 'live' ? '🟢 Canlı Firebase Bağlantısı' : '🛠️ Demo Modu (Yerel)'}</h2>
        <p class="muted small" style="margin-bottom:12px">
          ${Store.getMode() === 'live'
            ? 'Veriler Firebase Firestore ile iki cihaz arasında anlık senkronize ediliyor.'
            : 'Veriler şimdilik sadece bu cihazda tutuluyor. Canlı senkronizasyon için <b>js/firebase-config.js</b> dosyasını doldur (bkz. FIREBASE_KURULUM.md).'}
        </p>
        <button class="btn-danger" id="btn-reset">Tüm verileri sıfırla</button>
      </div>`;
  }

  function bind(me, { rerender, toast, refreshUser, logout }) {
    let avatar = Store.getPlayer(me).avatar;

    const btnEdit = $('#btn-edit-profile');
    if (btnEdit) btnEdit.onclick = () => { editing = true; rerender(); };
    const btnCancel = $('#btn-cancel-edit');
    if (btnCancel) btnCancel.onclick = () => { editing = false; rerender(); };

    const grid = $('#avatar-grid');
    if (grid) {
      grid.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-a]'); if (!b) return;
        avatar = b.dataset.a;
        document.querySelectorAll('#avatar-grid button').forEach(x => x.classList.toggle('sel', x === b));
      });
    }

    const formProfile = $('#form-profile');
    if (formProfile) {
      formProfile.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const num = (k) => { const v = parseFloat(String(f.get(k)).replace(',', '.')); return isNaN(v) ? null : v; };
        const name = String(f.get('name')).trim() || Store.getPlayer(me).name;
        const age = num('age'), height = num('height'), startWeight = num('startWeight'), targetWeight = num('targetWeight');

        if (age !== null && (age < 14 || age > 99)) return toast('Yaş 14-99 arası olmalı');
        if (height !== null && (height < 120 || height > 230)) return toast('Boy 120-230 cm arası olmalı');
        if (startWeight !== null && (startWeight < 35 || startWeight > 300)) return toast('Kilo 35-300 kg arası olmalı');
        if (targetWeight !== null && (targetWeight < 35 || targetWeight > 250)) return toast('Hedef kilo 35-250 kg arası olmalı');

        Store.updatePlayer(me, { name, avatar });
        Store.updateProfile(me, { age, height, startWeight, targetWeight, gender: f.get('gender') || null, activity: f.get('activity') });
        editing = false;
        refreshUser();
        toast('Profil kaydedildi ✅');
        rerender();
      });
    }

    $('#btn-eye').onclick = () => {
      const i = $('#api-key'); i.type = i.type === 'password' ? 'text' : 'password';
    };
    $('#btn-key-save').onclick = () => {
      const v = $('#api-key').value.trim();
      Store.setApiKey(v);
      $('#key-status').textContent = v ? '✅ Anahtar bu cihaza kaydedildi.' : '🗑️ Anahtar silindi.';
      toast(v ? 'API anahtarı kaydedildi' : 'API anahtarı silindi');
    };
    $('#btn-key-test').onclick = async () => {
      const v = $('#api-key').value.trim();
      const st = $('#key-status');
      if (!v) { st.textContent = '⚠️ Önce bir anahtar gir.'; return; }
      st.textContent = '⏳ Test ediliyor...';
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(v)}`);
        if (r.ok) {
          const data = await r.json().catch(() => ({}));
          const picked = AI.pickModelsFromList(data.models || []);
          Store.setApiKey(v);
          st.textContent = picked.length
            ? `✅ Bağlantı başarılı! Aktif model: ${picked[0]} (${picked.length} model)`
            : '⚠️ Anahtar geçerli ama aktif Gemini modeli bulunamadı.';
        } else {
          const err = await r.json().catch(() => ({}));
          st.textContent = `❌ Hata (${r.status}): ${err?.error?.message || 'Anahtar geçersiz veya izin yok.'}`;
        }
      } catch { st.textContent = '❌ İnternet bağlantısı yok ya da istek engellendi.'; }
    };

    // Hatırlatıcı bildirim ayarları
    const btnRemToggle = $('#btn-rem-toggle');
    if (btnRemToggle) {
      btnRemToggle.onclick = async () => {
        const cfg = Reminders.loadConfig();
        if (cfg.enabled && Reminders.getPermission() === 'granted') {
          Reminders.disable();
          toast('Bildirimler kapatıldı');
          rerender();
        } else {
          try {
            await Reminders.requestEnable();
            toast('Bildirimler açıldı');
            rerender();
          } catch (err) {
            toast(err.message || 'Bildirim açılamadı');
          }
        }
      };
    }
    const btnRemTest = $('#btn-rem-test');
    if (btnRemTest) {
      btnRemTest.onclick = async () => {
        try { await Reminders.sendTest(); toast('Test bildirimi gönderildi'); rerender(); }
        catch (err) { toast(err.message || 'Bildirim gönderilemedi'); }
      };
    }
    const btnRemIcs = $('#btn-rem-ics');
    if (btnRemIcs) {
      btnRemIcs.onclick = () => {
        Reminders.downloadCalendarICS();
        toast('Takvim alarmları indirildi (.ics)');
      };
    }
    document.querySelectorAll('[data-rem-en]').forEach(chk => {
      chk.onchange = () => { Reminders.updateSlot(chk.dataset.remEn, { enabled: chk.checked }); };
    });
    document.querySelectorAll('[data-rem-time]').forEach(inp => {
      inp.onchange = () => { Reminders.updateSlot(inp.dataset.remTime, { time: inp.value }); toast('Saat güncellendi'); };
    });

    const btnCopySc = $('#btn-copy-shortcut');
    if (btnCopySc) {
      btnCopySc.onclick = async () => {
        const val = $('#shortcut-url').value;
        try { await navigator.clipboard.writeText(val); toast('Kestirme linki kopyalandı 📋'); }
        catch { $('#shortcut-url').select(); toast('Link seçildi, kopyalayabilirsin'); }
      };
    }

    $('#form-pin').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const oldPin = String(f.get('old')), newPin = String(f.get('new'));
      if (!Store.checkPin(me, oldPin)) return toast('Mevcut PIN yanlış ❌');
      if (!/^\d{4}$/.test(newPin)) return toast('Yeni PIN 4 haneli rakam olmalı');
      Store.setPin(me, newPin);
      e.target.reset();
      toast('PIN güncellendi 🔒');
    });

    $('#btn-reset').onclick = () => {
      if (confirm('Tüm demo verisi (PIN\'ler dahil) silinsin mi?')) { Store.resetAll(); logout(); }
    };
  }

  return { render, bind };
})();
