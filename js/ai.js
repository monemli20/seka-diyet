/* ==========================================================
   AI — Fotoğraf Sıkıştırma & Gemini Flash "AI Hakem" Modülü
   Kullanıcının API anahtarıyla aktif Gemini modellerini otomatik
   keşfeder (model adı değişse bile 1 yıl boyunca sorunsuz çalışır).
   ========================================================== */
const AI = (() => {
  const FALLBACK_MODELS = [
    'gemini-flash-latest',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
    'gemini-1.5-flash',
  ];

  let cachedModels = null;

  const VERDICTS = {
    clean:       { label: '✅ Temiz Öğün',   color: '#22c55e', badge: 'Temiz' },
    light_cheat: { label: '🍩 Hafif Kaçamak', color: '#facc15', badge: 'Hafif Kaçamak (-15p)' },
    heavy_cheat: { label: '🍔 Ağır Kaçamak',  color: '#ef4444', badge: 'Ağır Kaçamak (-25p)' },
  };

  // Fotoğrafı canvas ile en fazla 720px ve JPEG %72 kaliteye küçült (~35-65 KB)
  function compressImage(file, maxSide = 720, quality = 0.72) {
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
      '{"summary":"Yenilenleri 1 kısa Türkçe cümleyle özetle","calories":450,"verdict":"clean veya light_cheat veya heavy_cheat","comment":"1-2 cümlelik esprili, tarafsız Türkçe hakem yorumu"}',
    ].filter(Boolean).join('\n');
  }

  // Hesaptaki aktif generateContent modellerini otomatik listele ve en uygun flash modellerini öne al
  function pickModelsFromList(models) {
    const usable = (models || [])
      .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => String(m.name || '').replace(/^models\//, ''))
      .filter(n => n.startsWith('gemini-') && !/tts|audio|image|embedding|aqa|robotics|computer-use|deep-research|veo|imagen/i.test(n));

    const score = (name) => {
      if (name === 'gemini-flash-latest') return 100;
      if (/^gemini-.*flash(?!-lite)/.test(name) && !/preview|exp|thinking/i.test(name)) return 90;
      if (/^gemini-.*flash-lite/.test(name) && !/preview|exp/i.test(name)) return 85;
      if (/^gemini-.*flash/.test(name)) return 75;
      if (/^gemini-.*pro/.test(name) && !/preview|exp/i.test(name)) return 60;
      return 40;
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

  async function callModel(model, apiKey, parts, version = 'v1beta') {
    const url = `https://generativelanguage.googleapis.com/${version}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = { contents: [{ parts }] };
    if (version === 'v1beta') {
      body.generationConfig = { responseMimeType: 'application/json', temperature: 0.4 };
    }
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  function parseJsonSafe(raw) {
    const cleaned = String(raw || '').replace(/```json|```/gi, '').trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    const obj = JSON.parse(match ? match[0] : cleaned);
    const verdict = VERDICTS[obj.verdict] ? obj.verdict : 'clean';
    const calories = Math.max(10, Math.min(4000, parseInt(obj.calories, 10) || 0)) || null;
    return {
      summary: String(obj.summary || '').trim(),
      calories,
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

    for (const model of models.slice(0, 6)) {
      let res;
      try {
        res = await callModel(model, apiKey, parts, 'v1beta');
        if (res.status === 404) {
          res = await callModel(model, apiKey, parts, 'v1');
        }
      } catch {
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

  return { VERDICTS, compressImage, analyzeMeal, parseJsonSafe, pickModelsFromList };
})();
