/* ==========================================================
   AI — Fotoğraf Sıkıştırma & Gemini Flash "AI Hakem" Modülü
   Kullanıcının API anahtarıyla aktif Gemini modellerini otomatik
   keşfeder (model adı değişse bile 1 yıl boyunca sorunsuz çalışır).
   ========================================================== */
const AI = (() => {
  const FALLBACK_MODELS = [
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
    'gemini-2.5-flash',
    'gemini-flash-latest',
  ];

  let cachedModels = null;

  const VERDICTS = {
    clean:       { label: '✅ Temiz Öğün',   color: '#22c55e', badge: 'Temiz' },
    light_cheat: { label: '🍩 Hafif Kaçamak', color: '#facc15', badge: 'Hafif Kaçamak (-15p)' },
    heavy_cheat: { label: '🍔 Ağır Kaçamak',  color: '#ef4444', badge: 'Ağır Kaçamak (-25p)' },
  };

  // Fotoğrafı canvas ile en fazla 560px ve JPEG %68 kaliteye küçült (~20-40 KB, çok hızlı gider)
  function compressImage(file, maxSide = 560, quality = 0.68) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Fotoğraf okunamadı.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Geçersiz görsel dosyası.'));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxSide || height > maxSide) {
            const ratio = Math.min(maxSide / width, maxSide / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64 = dataUrl.split(',')[1];
          const sizeKB = Math.round((base64.length * 3) / 4 / 1024);
          resolve({ dataUrl, base64, mimeType: 'image/jpeg', sizeKB });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function buildPrompt(note) {
    return [
      'Sen arkadaşlar arasındaki 1 yıllık "Fit ve Zinde Olma" diyet yarışmasının tarafsız, esprili ama adil Yapay Zeka Hakemisin.',
      'Görev: Verilen yemek fotoğrafını ve/veya yazılı öğün açıklamasını incele.',
      'Diyet kuralları:',
      '- "clean": Protein, sebze, salata, yoğurt, cacık, çorba, yumurta, yulaf, makul porsiyon ev yemeği ve az pilav/bulgur gibi dengeli, şekersiz, kızartmasız öğünler.',
      '- "light_cheat": Küçük tatlı, 2+ dilim beyaz ekmek, börek/poğaça, şekerli içecek veya fazla karbonhidrat/yağlı kaçamaklar.',
      '- "heavy_cheat": Fast-food menü, burger+patates, pizza, bol kızartma, ağır şerbetli tatlı, gece abur cubur baskını.',
      note ? `Kullanıcının yazdığı öğün / not: "${note}"` : '',
      'SADECE şu JSON formatında yanıt ver (başka metin ekleme):',
      '{"summary":"Yenilenleri 1 kısa Türkçe cümleyle özetle","calories":450,"protein":32,"carbs":45,"fat":14,"verdict":"clean veya light_cheat veya heavy_cheat","comment":"1-2 cümlelik esprili, tarafsız Türkçe hakem yorumu"}',
    ].filter(Boolean).join('\n');
  }

  // Hesaptaki aktif generateContent modellerini otomatik listele ve en uygun flash modellerini öne al
  function pickModelsFromList(models) {
    const usable = (models || [])
      .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => String(m.name || '').replace(/^models\//, ''))
      .filter(n => n.startsWith('gemini-') && !/tts|audio|image|embedding|aqa|robotics|computer-use|deep-research|veo|imagen/i.test(n));

    // En hızlı modelleri en öne al (flash-lite ve 2.0-flash 1-2 saniyede döner)
    const score = (name) => {
      if (name === 'gemini-2.5-flash-lite') return 110;
      if (name === 'gemini-2.0-flash') return 105;
      if (name === 'gemini-2.0-flash-lite') return 102;
      if (/^gemini-.*flash-lite/.test(name) && !/preview|exp/i.test(name)) return 98;
      if (name === 'gemini-2.5-flash') return 92;
      if (name === 'gemini-flash-latest') return 85;
      if (/^gemini-.*flash/.test(name) && !/preview|exp|thinking/i.test(name)) return 80;
      if (/^gemini-.*flash/.test(name)) return 70;
      if (/^gemini-.*pro/.test(name) && !/preview|exp/i.test(name)) return 50;
      return 30;
    };

    return usable.sort((a, b) => score(b) - score(a) || b.localeCompare(a));
  }

  async function discoverModels(apiKey) {
    if (cachedModels && cachedModels.length) return cachedModels;
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
      if (!res.ok) return FALLBACK_MODELS;
      const data = await res.json();
      const picked = pickModelsFromList(data.models);
      if (picked.length) {
        cachedModels = picked;
        return picked;
      }
    } catch { /* fallback'e geç */ }
    return FALLBACK_MODELS;
  }

  async function callModel(model, apiKey, parts, { version = 'v1beta', disableThinking = true, timeoutMs = 15000 } = {}) {
    const url = `https://generativelanguage.googleapis.com/${version}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = { contents: [{ parts }] };
    if (version === 'v1beta') {
      body.generationConfig = {
        responseMimeType: 'application/json',
        temperature: 0.4,
        maxOutputTokens: 300,
      };
      // 2.5 / latest modellerde varsayılan "düşünme" gecikmesini kapat (1-2 sn hız için)
      if (disableThinking && /2\.5|latest|3\./i.test(model)) {
        body.generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  function parseJsonSafe(raw) {
    const cleaned = String(raw || '').replace(/```json|```/gi, '').trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    const obj = JSON.parse(match ? match[0] : cleaned);
    const verdict = VERDICTS[obj.verdict] ? obj.verdict : 'clean';
    const clamp = (v, max) => { const n = Math.round(parseFloat(v)); return isNaN(n) || n < 0 ? null : Math.min(max, n); };
    const calories = Math.max(10, Math.min(4000, parseInt(obj.calories, 10) || 0)) || null;
    return {
      summary: String(obj.summary || '').trim(),
      calories,
      protein: clamp(obj.protein, 300),
      carbs: clamp(obj.carbs, 500),
      fat: clamp(obj.fat, 250),
      verdict,
      comment: String(obj.comment || '').trim(),
    };
  }

  async function analyzeMeal({ base64, mimeType, note }) {
    const apiKey = Store.getApiKey();
    if (!apiKey) {
      throw new Error('Önce Profil sekmesinden ücretsiz Gemini API anahtarını kaydetmelisin.');
    }
    if (!base64 && !note) {
      throw new Error('Analiz için tabak fotoğrafı seç veya ne yediğini yaz.');
    }

    const parts = [{ text: buildPrompt(note) }];
    if (base64) {
      parts.push({ inline_data: { mime_type: mimeType || 'image/jpeg', data: base64 } });
    }

    const models = await discoverModels(apiKey);
    let lastErr = null;

    for (const model of models.slice(0, 5)) {
      let res;
      try {
        res = await callModel(model, apiKey, parts, { version: 'v1beta', disableThinking: true });
        // thinkingConfig desteklemeyen model 400 dönerse thinkingConfig olmadan hemen tekrar dene
        if (res.status === 400) {
          const clone = await res.clone().json().catch(() => ({}));
          if (/thinking/i.test(clone?.error?.message || '')) {
            res = await callModel(model, apiKey, parts, { version: 'v1beta', disableThinking: false });
          }
        }
        if (res.status === 404) {
          res = await callModel(model, apiKey, parts, { version: 'v1', disableThinking: false });
        }
      } catch (err) {
        if (err?.name === 'AbortError') {
          lastErr = `${model} zaman aşımına uğradı (15 sn), sonraki deneniyor...`;
          continue;
        }
        throw new Error('İnternet bağlantısı yok veya Gemini sunucusuna ulaşılamadı.');
      }

      if (res.status === 404) {
        const errData = await res.json().catch(() => ({}));
        lastErr = `Model desteklenmiyor (${model}): ${errData?.error?.message || '404'}`;
        continue;
      }
      if (res.status === 400 || res.status === 403) {
        const errData = await res.json().catch(() => ({}));
        const msg = errData?.error?.message || '';
        if (/API key/i.test(msg)) {
          throw new Error('Gemini API anahtarı geçersiz. Profil sekmesinden kontrol et.');
        }
        lastErr = msg || `İstek hatası (${res.status})`;
        continue;
      }
      if (res.status === 429) {
        lastErr = 'Ücretsiz kota geçici olarak doldu, diğer model deneniyor...';
        continue;
      }
      if (!res.ok) {
        lastErr = `Sunucu hatası (${res.status})`;
        continue;
      }

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) { lastErr = 'Boş yanıt döndü'; continue; }
      return parseJsonSafe(text);
    }

    cachedModels = null;
    throw new Error(lastErr || 'AI Hakem şu an yanıt veremedi, tekrar dene.');
  }

  async function generateWeeklyReport(payload) {
    const apiKey = Store.getApiKey();
    if (!apiKey) {
      throw new Error('Önce Profil sekmesinden ücretsiz Gemini API anahtarını kaydetmelisin.');
    }
    const prompt = [
      'Sen samimi, esprili ama adil bir Türkçe diyet ve zindelik koçusun.',
      `Oyuncu: ${payload.name}`,
      `Son 7 gün özeti: ${payload.loggedDays} aktif kayıt günü, ${payload.cleanDays} temiz gün, ${payload.lateRuleDays} gün 20:30 kuralı, ${payload.exerciseDays} spor günü, ${payload.waterDays} su hedefi günü, ${payload.cheats} kaçamak günü.`,
      payload.weightText ? `Kilo durumu: ${payload.weightText}` : '',
      payload.mealsSample.length ? `Son 7 günde yenilenler: ${payload.mealsSample.join(' | ')}` : 'Son 7 günde öğün metni girilmemiş.',
      payload.challenge ? `BU HAFTANIN MEYDAN OKUMASI (+25 puan): "${payload.challenge.title}" — Kural: ${payload.challenge.desc}` : '',
      payload.challenge ? 'ÖNEMLİ: Yukarıdaki 7 günlük verilere ve öğün listesine bakarak oyuncunun bu haftalık meydan okumayı gerçekten tamamlayıp tamamlamadığına karar ver (en az 3 aktif kayıt günü yoksa challengeCompleted=false olmalı).' : '',
      'SADECE şu JSON formatında yanıt ver (başka metin ekleme):',
      '{"summary":"2 cümlelik samimi haftalık değerlendirme","strength":"1 kısa cümleyle bu haftaki en güçlü yanı","tip":"Gelecek hafta için 1 somut altın tavsiye","challengeCompleted":false,"challengeReason":"1 kısa cümleyle meydan okuma kararı"}',
    ].filter(Boolean).join('\n');

    const models = await discoverModels(apiKey);
    const parts = [{ text: prompt }];
    let lastErr = null;

    for (const model of models.slice(0, 4)) {
      let res;
      try {
        res = await callModel(model, apiKey, parts, { version: 'v1beta', disableThinking: true });
        if (res.status === 400) {
          const clone = await res.clone().json().catch(() => ({}));
          if (/thinking/i.test(clone?.error?.message || '')) {
            res = await callModel(model, apiKey, parts, { version: 'v1beta', disableThinking: false });
          }
        }
        if (res.status === 404) {
          res = await callModel(model, apiKey, parts, { version: 'v1', disableThinking: false });
        }
      } catch (err) {
        if (err?.name === 'AbortError') { lastErr = 'Zaman aşımı'; continue; }
        throw new Error('İnternet bağlantısı yok veya Gemini sunucusuna ulaşılamadı.');
      }
      if (!res.ok) { lastErr = `Hata (${res.status})`; continue; }
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;
      const cleaned = String(raw).replace(/```json|```/gi, '').trim();
      const match = cleaned.match(/\{[\s\S]*\}/);
      const obj = JSON.parse(match ? match[0] : cleaned);
      return {
        summary: String(obj.summary || '').trim(),
        strength: String(obj.strength || '').trim(),
        tip: String(obj.tip || '').trim(),
        challengeCompleted: !!obj.challengeCompleted,
        challengeReason: String(obj.challengeReason || '').trim(),
        createdAt: new Date().toISOString(),
      };
    }
    throw new Error(lastErr || 'AI Koç şu an yanıt veremedi, tekrar dene.');
  }

  // Günün tüm öğünlerine topluca bakıp "Temiz Beslenme (+15p)" onayını veren AI Hakem
  async function evaluateCleanDay({ date, meals, targetCalories }) {
    const apiKey = Store.getApiKey();
    if (!apiKey) {
      throw new Error('Önce Profil sekmesinden ücretsiz Gemini API anahtarını kaydetmelisin.');
    }
    if (!meals || !meals.length) {
      throw new Error('Günü onaylatmak için önce bugün yediğin öğünleri kaydetmelisin.');
    }

    const slotNames = { breakfast: 'Sabah', lunch: 'Öğle', dinner: 'Akşam', snack: 'Ara Öğün' };
    const totalCal = meals.reduce((s, m) => s + (m.calories || 0), 0);
    const listText = meals.map((m, i) =>
      `${i + 1}) [${slotNames[m.slot] || 'Öğün'}] ${m.text}${m.calories ? ` (~${m.calories} kcal)` : ''}${m.aiVerdict ? ` [Öğün kararı: ${m.aiVerdict}]` : ''}`
    ).join('\n');

    const prompt = [
      'Sen arkadaşlar arasındaki 1 yıllık "Fit ve Zinde Olma" diyet yarışmasının tarafsız Yapay Zeka Hakemisin.',
      `Tarih: ${date}`,
      targetCalories ? `Oyuncunun günlük hedef diyet kalorisi: ~${targetCalories} kcal (Tahmini toplam: ~${totalCal} kcal).` : '',
      'Oyuncunun bugün yediği TÜM öğünler:',
      listText,
      'Görev: Bugünün TAMAMINI topluca değerlendir. "Temiz Beslenme (+15 puan)" onayını hak ediyor mu?',
      '- Eğer gün genel olarak dengeli, makul porsiyonlu, şekersiz/kızartmasız ve kaçamaksızsa: clean=true, cheat=null.',
      '- Eğer hafif kaçamak (tatlı, fazla ekmek/hamur işi, şekerli içecek) varsa: clean=false, cheat="light".',
      '- Eğer ağır kaçamak (fast-food, bol kızartma, ağır tatlı, aşırı kalori) varsa: clean=false, cheat="heavy".',
      '- Eğer sadece 1 küçük öğün girilmişse ama o temizse bile adilce değerlendir; kaçamak yoksa onaylayabilirsin.',
      'SADECE şu JSON formatında yanıt ver:',
      '{"clean":true,"cheat":null,"comment":"1-2 cümlelik esprili, adil gün sonu hakem kararı"}',
    ].filter(Boolean).join('\n');

    const models = await discoverModels(apiKey);
    const parts = [{ text: prompt }];
    let lastErr = null;

    for (const model of models.slice(0, 4)) {
      let res;
      try {
        res = await callModel(model, apiKey, parts, { version: 'v1beta', disableThinking: true });
        if (res.status === 400) {
          const clone = await res.clone().json().catch(() => ({}));
          if (/thinking/i.test(clone?.error?.message || '')) {
            res = await callModel(model, apiKey, parts, { version: 'v1beta', disableThinking: false });
          }
        }
        if (res.status === 404) {
          res = await callModel(model, apiKey, parts, { version: 'v1', disableThinking: false });
        }
      } catch (err) {
        if (err?.name === 'AbortError') { lastErr = 'Zaman aşımı'; continue; }
        throw new Error('İnternet bağlantısı yok veya Gemini sunucusuna ulaşılamadı.');
      }
      if (!res.ok) { lastErr = `Hata (${res.status})`; continue; }
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;
      const cleaned = String(raw).replace(/```json|```/gi, '').trim();
      const match = cleaned.match(/\{[\s\S]*\}/);
      const obj = JSON.parse(match ? match[0] : cleaned);
      const cheat = (obj.cheat === 'light' || obj.cheat === 'heavy') ? obj.cheat : null;
      return {
        clean: !!obj.clean && !cheat,
        cheat,
        comment: String(obj.comment || '').trim(),
      };
    }
    throw new Error(lastErr || 'AI Hakem günü değerlendiremedi, tekrar dene.');
  }

  // Apple Fitness / Sağlık / Samsung Health / Google Fit ekran görüntüsünden adım, dakika ve kalori oku
  async function parseFitnessScreenshot({ base64, mimeType }) {
    const apiKey = Store.getApiKey();
    if (!apiKey) {
      throw new Error('Önce Profil sekmesinden ücretsiz Gemini API anahtarını kaydetmelisin.');
    }
    const prompt = [
      'Bu ekran görüntüsü bir fitness/sağlık uygulamasından (Apple Fitness, Apple Sağlık, Samsung Health, Google Fit, Garmin vb.).',
      'Görüntüdeki günlük veya antrenman verilerini oku:',
      '- steps: Toplam adım sayısı (görünmüyorsa 0)',
      '- burnCalories: Aktif yakılan kalori / Hareket (Move) kalorisi kcal (görünmüyorsa 0)',
      '- minutes: Egzersiz / antrenman süresi dakika (görünmüyorsa 0)',
      '- activityName: Kısa Türkçe başlık (örn. "Apple Fitness", "Koşu", "Yürüyüş", "Ağırlık")',
      'SADECE şu JSON formatında yanıt ver:',
      '{"steps":9450,"burnCalories":420,"minutes":45,"activityName":"Apple Fitness"}',
    ].join('\n');

    const models = await discoverModels(apiKey);
    const parts = [
      { text: prompt },
      { inline_data: { mime_type: mimeType || 'image/jpeg', data: base64 } },
    ];
    let lastErr = null;

    for (const model of models.slice(0, 4)) {
      let res;
      try {
        res = await callModel(model, apiKey, parts, { version: 'v1beta', disableThinking: true });
        if (res.status === 400) {
          const clone = await res.clone().json().catch(() => ({}));
          if (/thinking/i.test(clone?.error?.message || '')) {
            res = await callModel(model, apiKey, parts, { version: 'v1beta', disableThinking: false });
          }
        }
        if (res.status === 404) {
          res = await callModel(model, apiKey, parts, { version: 'v1', disableThinking: false });
        }
      } catch (err) {
        if (err?.name === 'AbortError') { lastErr = 'Zaman aşımı'; continue; }
        throw new Error('İnternet bağlantısı yok veya Gemini sunucusuna ulaşılamadı.');
      }
      if (!res.ok) { lastErr = `Hata (${res.status})`; continue; }
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;
      const cleaned = String(raw).replace(/```json|```/gi, '').trim();
      const match = cleaned.match(/\{[\s\S]*\}/);
      const obj = JSON.parse(match ? match[0] : cleaned);
      return {
        steps: Math.max(0, Math.min(100000, parseInt(obj.steps, 10) || 0)),
        burnCalories: Math.max(0, Math.min(5000, parseInt(obj.burnCalories, 10) || 0)),
        minutes: Math.max(0, Math.min(600, parseInt(obj.minutes, 10) || 0)),
        activityName: String(obj.activityName || 'Fitness Kaydı').trim().slice(0, 40),
      };
    }
    throw new Error(lastErr || 'Ekran görüntüsü okunamadı, tekrar dene.');
  }

  return { VERDICTS, compressImage, analyzeMeal, evaluateCleanDay, parseFitnessScreenshot, generateWeeklyReport, parseJsonSafe, pickModelsFromList };
})();
