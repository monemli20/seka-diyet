# 1 Yıllık Diyet & Zindelik Yarışması — Proje Planı

İki arkadaşın 1 yıl (12 ay) boyunca göbek eritme ve zinde kalma hedefiyle günlük yediklerini (ister elle yazarak ister fotoğrafını çekip **Yapay Zeka Hakeme** yorumlatarak) girdiği, aylık puan tablosuna göre kaybedenin kazanana **Cheat Day yemeği** ısmarladığı mobil uyumlu web uygulaması (PWA).

> **Not (Göstergeler vs. Puanlama Ayrımı):** Yaş, boy ve mevcut kiloya göre hesaplanan **İdeal Kilo Hedefi**, **VKİ (BMI)** ve **Yağ/Bel Değişimi** yalnızca kişisel gelişim göstergesidir; yarışma puanına doğrudan etki etmez. Puanlar tamamen günlük disiplin, alışkanlıklar ve öğün temizliğinden kazanılır.

---

## 1. Sistem Mimarisi
- **Arayüz (Frontend):** Mobil öncelikli (Mobile-First) modern arayüz, HTML5 + Tailwind CSS + Modüler JavaScript + Chart.js (Grafikler).
- **Mobil Uygulama Deneyimi (PWA):** Telefonda tarayıcıdan *"Ana Ekrana Ekle"* dendiğinde tam ekran uygulama gibi açılır.
- **Veritabanı:** **Google Firebase Firestore (Spark Plan)** — Ücretsiz, uyku moduna girmez, canlı senkronizasyon sağlar.
- **Yapay Zeka Hakem:** **Google Gemini Flash API** — Ücretsiz Google AI Studio anahtarı kullanılır. GitHub güvenliği için anahtar koda gömülmez; telefonun Ayarlar ekranından bir kez girilip yalnızca cihaz hafızasında (`localStorage`) tutulur.

---

## 2. Özellikler ve Modüller

### A. Profil & Vücut Analizi Göstergesi (Puandan Bağımsız)
- İsim/Lakap, 4 haneli giriş PIN'i, **Yaş**, **Boy (cm)**, **Cinsiyet**, **Başlangıç Kilosu (kg)** + Cihaz içi **Gemini API Anahtarı**.
- Boy ve yaşa göre otomatik **Olması Gereken İdeal Kilo**, **VKİ (BMI)**, hedefe yakınlık çubuğu (`%`) ve günlük su/kalori rehberi.

### B. Günlük Puanlama & Rekabet Kuralları
- **Öğün Kaydı & Temiz Beslenme:** `+15 Puan`
- **Gece Mutfağı Kapatma (20:30 sonrası):** `+5 Puan`
- **Hareket & Zindelik (8.000+ adım / spor):** `+10 Puan`
- **Su Hedefi (2.5 - 3L):** `+5 Puan`
- **7 Günlük Seri (Streak) Bonusu:** `+20 Puan`
- **Hafif Kaçamak Cezası:** `-15 Puan`
- **Ağır Kaçamak Cezası:** `-25 Puan`

### C. Gemini AI Hakem & Fotoğraflı Öğün Girişi
- Manuel yazma veya kameradan tabak fotoğrafı çekme/yükleme seçeneği.
- Tarayıcı içinde otomatik fotoğraf küçültme (~40-50 KB) ile hızlı gönderim ve akışta önizleme.
- Gemini Flash ile otomatik tabak içeriği, tahmini kalori ve tarafsız puan/kaçamak kararı + hakem yorumu.

### D. Sosyal Etkileşim & "İtiraz Et" Sistemi
- Arkadaşının günlük öğünlerini, tabak fotoğraflarını ve AI Hakem yorumunu görme, emoji bırakma ve manuel öğünlere **Kaçamak İhbarı (İtiraz Et)** gönderme.

### E. Haftalık Tartı, Yağ Oranı ve Göbek Çevresi Takibi
- Haftalık **Kilo (kg)** + opsiyonel **Yağ Oranı (%)** ve **Bel / Göbek Çevresi (cm)** girişi ve gelişim grafikleri.

### F. 12 Aylık Maraton & Cheat Day Arşivi
- Aylık geri sayım, canlı *"Yemeği Kim Ismarlıyor?"* kartı, 12 aylık kazananlar & ısmarlanan yemekler arşivi ve 1 yıllık genel liderlik.

---

## 3. Adım Adım Yapım Yol Haritası

- [x] **Adım 1:** Proje İskeleti, Modern Arayüz Tasarımı ve PIN Giriş Ekranı
- [x] **Adım 2:** Profil Ayarları, Yaş/Boy Bazlı "İdeal Kilo Göstergesi" & API Key Ayarı
- [x] **Adım 3:** Ana Ekran (Dashboard) & Aylık Cheat Day Rekabet Panosu
- [x] **Adım 4:** Günlük Yemek Girişi (Manuel), Alışkanlık Puanlama & Arkadaş Akışı ("İtiraz Et")
- [x] **Adım 5:** Gemini AI Hakem & Fotoğraflı Tabak Analizi
- [x] **Adım 6:** Haftalık Tartı, Yağ Oranı (%) ve Göbek Çevresi (cm) Grafikleri
- [x] **Adım 7:** 12 Aylık Şampiyonlar Takvimi & Cheat Day Yemek Kaydı
- [x] **Adım 8:** Firebase Firestore Canlı Veritabanı Entegrasyonu
- [x] **Adım 9:** PWA Kurulumu & GitHub Pages Yayını
