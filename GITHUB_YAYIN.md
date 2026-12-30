# GitHub Pages Yayını & Telefona Uygulama Olarak Ekleme Rehberi

Uygulaman hazır! Hiçbir derleme/sunucu kurulumu gerekmeden **3 dakikada ücretsiz GitHub linkinden** yayınlayabilirsin.

---

## 1. GitHub'a Yükle ve Yayınla
1. [github.com/new](https://github.com/new) adresinde yeni bir **Public** repo aç (örnek ad: `diyet-yarisi`).
2. `C:\Users\User\.gemini\antigravity\scratch\diyet-yarisi` klasöründeki **tüm dosya ve klasörleri** (`index.html`, `manifest.webmanifest`, `sw.js`, `.nojekyll`, `css/`, `js/`, `icons/`) repoya yükle:
   * **Tarayıcıdan (En Kolayı):** Repo sayfasında **"uploading an existing file"** linkine tıkla, tüm dosya ve klasörleri sürükleyip bırak → **Commit changes**.
   * **Terminalden (Git ile):**
     ```bash
     cd C:\Users\User\.gemini\antigravity\scratch\diyet-yarisi
     git init
     git add .
     git commit -m "Gobek Savaslari v1"
     git branch -M main
     git remote add origin https://github.com/KULLANICI_ADIN/diyet-yarisi.git
     git push -u origin main
     ```
3. Repo içinde üstten **Settings → Pages** bölümüne gir.
4. **Build and deployment → Source:** `Deploy from a branch` seç.
5. **Branch:** `main` ve klasör `/ (root)` seç → **Save**.
6. 1-2 dakika içinde üstte canlı linkin çıkacak:
   `https://KULLANICI_ADIN.github.io/diyet-yarisi/`

---

## 2. Telefona Uygulama Gibi Ekle (PWA)
Linki ikiniz de telefonunuzda açın:
* **iPhone (Safari):** Alttaki **Paylaş (⬆️)** ikonuna bas → **Ana Ekrana Ekle (Add to Home Screen)** → **Ekle**.
* **Android (Chrome):** Sağ üstteki **⋮** menüsüne bas → **Ana ekrana ekle / Uygulamayı yükle**.

Artık ana ekranınızda ikonu olan tam ekran mobil uygulama gibi açılacak!

---

## 3. İlk Kullanım Kontrol Listesi
- [ ] Üst barda **`🟢 Canlı`** rozetinin göründüğünden emin olun.
- [ ] İkiniz de kendi profilinizi seçip 4 haneli PIN oluşturun.
- [ ] **Profil** sekmesinden isim, avatar, yaş, boy ve başlangıç kilonuzu kaydedin.
- [ ] Tabak fotoğrafı yorumlatmak için **Profil → Gemini AI Hakem Anahtarı** kısmına [aistudio.google.com/apikey](https://aistudio.google.com/apikey) adresinden aldığınız ücretsiz anahtarı 1 kez yapıştırıp **Test Et** deyin.
- [ ] **1 yıllık maraton başlasın! 🔥**
