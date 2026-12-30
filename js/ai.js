/* ==========================================================
   AI — Fotoğraf Sıkıştırma & Gemini Flash "AI Hakem" Modülü
   Tarayıcı içinde fotoğrafı ~40-60 KB'a küçültür ve
   cihazdaki Gemini API anahtarıyla tabağı yorumlatır.
   ========================================================== */
const AI = (() => {
  const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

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
      'Sen iki arkadaş arasındaki 1 yıllık "Göbek Eritme ve Zindelik" diyet yarışmasının tarafsız, esprili ama adil Yapay Zeka Hakemisin.',
      'Görev: Verilen yemek fotoğrafını (ve varsa notu) incele.',
      'Diyet kuralları:',
      '- "clean": Protein, sebze, salata, yoğurt, yumurta, yulaf, az porsiyon sağlıklı karbonhidrat (bulgur/tam buğday) gibi temiz, şekersiz, kızartmasız öğünler.',
      '- "light_cheat": Küçük tatlı, 2+ dilim beyaz ekmek, börek/poğaça, şekerli içecek veya hafif yağlı kaçamaklar.',
      '- "heavy_cheat": Fast-food menü, burger+patates, pizza, bol kızartma, ağır şerbetli tatlı, gece abur cubur baskını.',
      note ? `Kullanıcının ek notu: "${note}"` : '',
      'SADECE şu JSON formatında yanıt ver (başka metin ekleme):',
      '{"summary":"Tabakta ne olduğunu 1 kısa Türkçe cümleyle yaz","calories":450,"verdict":"clean veya light_cheat veya heavy_cheat","comment":"1-2 cümlelik esprili, tarafsız Türkçe hakem yorumu"}',
    ].filter(Boolean).join('\n');
  }

  async function callModel(model, apiKey, parts) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.4,
        },
      }),
    });
    return res;
  }

  function parseJsonSafe(raw) {
    const cleaned = String(raw || '').replace(/```json|```/gi, '').trim();
    const obj = JSON.parse(cleaned);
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

    let lastErr = null;
    for (const model of MODELS) {
      let res;
      try {
        res = await callModel(model, apiKey, parts);
      } catch {
        throw new Error('İnternet bağlantısı yok veya Gemini sunucusuna ulaşılamadı.');
      }

      if (res.status === 404) { lastErr = 'Model bulunamadı'; continue; }
      if (res.status === 400 || res.status === 403) {
        throw new Error('Gemini API anahtarı geçersiz. Profil sekmesinden kontrol et.');
      }
      if (res.status === 429) {
        throw new Error('Ücretsiz kota geçici olarak doldu. 1 dakika sonra tekrar dene.');
      }
      if (!res.ok) {
        lastErr = `Sunucu hatası (${res.status})`;
        continue;
      }

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('AI Hakem yanıt üretemedi, tekrar dene.');
      return parseJsonSafe(text);
    }

    throw new Error(lastErr || 'AI Hakem şu an yanıt veremedi.');
  }

  return { VERDICTS, compressImage, analyzeMeal, parseJsonSafe };
})();
