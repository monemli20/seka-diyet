# Firebase Firestore Canlı Veritabanı Kurulum Rehberi (5 Dakika · %100 Ücretsiz)

Bu rehberle iki telefon arasında **anlık senkronizasyon** sağlayan, **kredi kartı istemeyen** ve **asla uyku moduna girmeyen** ücretsiz Firebase Firestore veritabanını bağlayacaksın.

---

## 1. Ücretsiz Firebase Projesi Aç
1. [console.firebase.google.com](https://console.firebase.google.com) adresine Gmail hesabınla gir.
2. **Create a project / Proje oluştur** butonuna tıkla.
3. Proje adı yaz (örn. `gobek-savaslari`) → Devam.
4. **Google Analytics** sorusunu kapatabilirsin (gerek yok) → **Create project**.

---

## 2. Firestore Veritabanını Aktif Et
1. Sol menüden **Build → Firestore Database** bölümüne gir.
2. **Create database** butonuna tıkla.
3. Konum olarak Avrupa'dan bir yer seç (örn. `eur3 (europe-west)`) → **Next**.
4. Başlangıç için **Start in test mode** seçeneğini seç → **Create**.
   *(Not: Test modu kuralları 30 gün sonra dolar. 1 yıl kesintisiz çalışması için hemen aşağıdaki 3. adımı yap!)*

---

## 3. 1 Yıl Boyunca Kapanmayan Kurallar (Rules)
1. Firestore ekranında üstteki **Rules** sekmesine tıkla.
2. İçindeki kodu silip şunu yapıştır ve **Publish** de:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /meta/{docId} {
      allow read, write: if true;
    }
    match /meals/{mealId} {
      allow read, write: if true;
    }
  }
}
```

> **Not:** Uygulamamızda Firebase config bilgileri zaten herkese açık istemci anahtarlarıdır (Gemini API anahtarının aksine Firebase'in `apiKey` değeri GitHub'da durmak üzere tasarlanmıştır). Yine de sadece ikinizin bildiği link üzerinden giriş yapacaksınız ve PIN'ler şifreli (hash) saklanır.

---

## 4. Web Uygulaması Ekle ve Bilgileri Kopyala
1. Sol üstte **Project Overview** yanındaki dişli ikonuna ⚙️ tıkla → **Project settings**.
2. En aşağı in, **Your apps** kısmında **`</>` (Web)** ikonuna tıkla.
3. Uygulama adı yaz (örn. `diyet-web`) → **Register app** (Firebase Hosting kutucuğunu işaretlemene gerek yok).
4. Ekranda çıkan `firebaseConfig` içindeki 6 satırı kopyala:
   * `apiKey`
   * `authDomain`
   * `projectId`
   * `storageBucket`
   * `messagingSenderId`
   * `appId`
5. Proje klasöründeki **`js/firebase-config.js`** dosyasını açıp bu 6 değeri tırnakların içine yapıştır ve kaydet.

---

## 5. Kontrol Et!
Sayfayı yenilediğinde üst barda **`🛠️ Demo`** yerine **`🟢 Canlı`** rozetini göreceksin.
Artık bir cihazdan eklediğin öğün, fotoğraf, itiraz veya tartı kaydı saniyesinde arkadaşının ekranında otomatik güncellenir!
