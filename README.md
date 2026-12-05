# Parça Atölyesi — 3D baskı araç parçası satış sitesi

Statik (sunucusuz) site. Ürünler `data/urunler.json` dosyasında tutulur; **yonetim.html** paneli bu dosyadan tüm sayfaları üretir. Ödeme Shopier'de, iletişim WhatsApp'tan yapılır.

---

## 1. İlk kurulum (bir kez) — site kendi deposunda

Site, ayrı bir GitHub deposunun **ana klasöründe** durmalı. Başka bir deponun alt klasöründe (ör. `deniz/parca-sitesi`) kalırsa `.github/workflows` çalışmaz ve Namecheap'e otomatik yayın olmaz (GitHub iş akışlarını yalnız depo kökünde arar).

1. GitHub'da **New repository** → ad: `parca-sitesi` → *Private* (Namecheap'e geçince gizli olabilir; GitHub Pages denemesi için *Public* gerekir) → **Create**.
2. **GitHub Desktop** → *File › Clone repository* → `parca-sitesi` → bilgisayara indir.
3. Bu zip'in **içindekileri** (gizli `.github`, `.htaccess`, `.nojekyll` dahil) indirilen klasörün içine kopyala. `index.html` klasörün hemen içinde olmalı.
4. GitHub Desktop → özet yaz → **Commit to main** → **Push origin**.
5. (Deneme dönemi) depo › **Settings › Pages** → *Branch: main / (root)* → **Save**. Eski `deniz/parca-sitesi` klasörünü artık kullanmayın; isterseniz silin.

## 2. Günlük kullanım: ürün ekleme

1. Depo klasörünü **VS Code** ile açın → `yonetim.html` üzerinde sağ tık → **Open with Live Server**.
   (Panel **Chrome veya Edge** ister; Firefox klasöre yazamaz.)
2. **📁 Site klasörünü seç** → depo klasörünü seçin → *Düzenlemeye izin ver*. Panel klasörü hatırlar.
3. Ürünü ekleyin:
   - **En kolay yol — Claude'un ürün paketi:** Claude'a "<parça> ürününü siteye ekle" deyin (fiyat ve varsa Shopier linkiyle). Claude STL'den 6 görünüm + 36 karelik 360° render ve `urun.json` içeren `urun-paketi_<adres>_vN.zip` verir. Panel › **Ürünler** › **📦 Ürün paketi yükle** alanına zip'i bırakın → ürün taslak olarak eklenir, görseller WebP'ye çevrilir → Shopier linkini yapıştırın, **Taslak** işaretini kaldırın → **💾 Kaydet**. Aynı adresli ürün varsa panel "güncellensin mi?" diye sorar; Shopier linki, sıra ve taslak durumu korunur, eski görseller yenileriyle değişir.
   - **JSON içe aktar** sekmesi → **📋 Claude talimatını kopyala** → Claude'a parça bilgisiyle yapıştırın → dönen JSON'u kutuya yapıştırın → **Kontrol et** → **İçe aktar**.
   - Açılan formda **fotoğrafları sürükleyin** (WebP'ye çevrilir, küçültülür, EXIF silinir).
   - İsterseniz **360° karelerini** yükleyin (aşağıya bakın).
   - **Taslak** işaretini kaldırın → **💾 Kaydet**.
4. **⚙️ Siteyi oluştur** → hatalar/uyarılar listelenir.
5. **👁️ Siteyi önizle** ile kontrol edin.
6. GitHub Desktop → **Commit to main** → **Push origin**. Site birkaç dakikada güncellenir.

### Shopier linki
Shopier uygulamasında ürünü listeleyin → ürünün altındaki linki (ör. `https://www.shopier.com/655165`) paneldeki **Shopier ürün linki** alanına yapıştırın. Link boşsa düğme **“WhatsApp ile sipariş”** olur.
Shopier ürün açıklamasına renk notunu da yazın: *“Parçalar siyah renkte gönderilir. Aracınıza uygun boyamayı kaportacıda ya da sprey boyayla kendiniz yaptırmalısınız.”* (Sitede bu not Ayarlar › **Renk / boya notu** alanından gelir; ürün sayfası, satın alma penceresi, SSS ve mesafeli satış sözleşmesinde görünür.)

### Akıllı “Satın al” ve Shopier sipariş notu
- Ziyaretçi aracını seçmişse ve parça **uyumluysa**, “Satın al” doğrudan Shopier'i açar.
- Araç seçilmemişse ya da uyum belirsizse küçük bir panel açılır: **Aracını seç** · **WhatsApp'tan uyum sor** · **Yine de satın al**.
- **Shopier'de bir kez yapın:** her ürünün listeleme ekranındaki *sipariş özelleştirme notu* alanını açıp “Araç marka / model / yıl” sorusunu yazın. Böylece panelden geçmeden alan müşterinin araç bilgisi de siparişe gelir; basmadan önce kontrol edersiniz.
- GA4'te olaylar: `satin_al_panel_ac`, `satin_al_tikla` (durum: uyumlu / arac-yok / hayir / yil / liste-yok), `whatsapp_tikla`.

### 360° fotoğraf (STL çalınmadan döndürme)
Sitede 3D model dosyası **yoktur**; döndürme, basılmış parçanın fotoğraflarından yapılır.
- Parçayı döner tablaya (veya üzerine açı işaretlediğiniz bir kartona) koyun, telefonu sabitleyin.
- **24 kare** (15°'de bir) yeterli; daha akıcı için 36 veya 72.
- Sabit ışık, düz arka plan; dosya adları sıralı olsun (`IMG_001`, `IMG_002`…).
- Panelde **🔄 360° karelerini yükle** → hepsini seçin.

## 3. Ayarlar sekmesi (ilk girişte doldurun)
- **Site adresi**: deneme döneminde `https://KULLANICIADI.github.io/parca-sitesi/`, kalıcıda `https://www.alanadiniz.com/`.
- **WhatsApp**: `905056279048` (hazır). **E-posta**: hazır.
- **Firma unvanı, adres, vergi no**: yasal sayfalarda sarı **[doldurun]** işaretleri bunlar girilince kalkar.
- **GA4 ölçüm kimliği** (`G-…`): girilince çerez bandı otomatik açılır; ziyaretçi **kabul etmeden** Google kodu yüklenmez.
- **Filigran**: ör. `alanadiniz.com` — yeni yüklenen fotoğraflara eklenir.

## 4. Yayına almadan önce yapılacaklar (yasal)
- [ ] **ETBİS kaydı** (e-Devlet › Elektronik Ticaret Bilgi Sistemi) — faaliyete başlamadan önce zorunlu. Doğrulama linkini Ayarlar'a girin.
- [ ] Vergi mükellefiyeti / esnaf muafiyeti durumunuzu mali müşavirle netleştirin.
- [ ] `iade`, `mesafeli-satis`, `kvkk`, `cerez` sayfaları **taslaktır** — bir hukukçuya kontrol ettirin.
- [ ] Ürün metinlerinde araç markasını yalnız **“… uyumlu”** biçiminde kullanın; logo/amblem içeren parça satmayın. Panel “orijinal ürün / logolu” gibi ifadeleri uyarır.

## 5. Namecheap'e geçiş (kalıcı yayın)

**Önerilen: otomatik yayın (GitHub Actions).** Bir kez kurulur; sonra her **Push**'ta yalnız değişen dosyalar FTPS ile sunucuya gider. Panel ve kaynak JSON'lar sunucuya gitmez.

1. Namecheap'te alan adı + paylaşımlı hosting alın (aynı hesapta alınca alan adı hostinge kendiliğinden bağlanır).
2. cPanel › **SSL/TLS Status** → alan adının yanında yeşil kilit (ücretsiz AutoSSL) olduğunu kontrol edin.
3. cPanel › **FTP Accounts** → yeni hesap: kullanıcı adı `yayin`, güçlü şifre, **Directory**: `public_html` → **Create FTP Account**. Tam kullanıcı adı `yayin@alanadiniz.com` olur.
4. GitHub › `parca-sitesi` › **Settings › Secrets and variables › Actions**:
   - **Secrets** sekmesi › *New repository secret*: `FTP_SUNUCU` = `ftp.alanadiniz.com`, `FTP_KULLANICI` = `yayin@alanadiniz.com`, `FTP_SIFRE` = şifre
   - **Variables** sekmesi › *New repository variable*: `NAMECHEAP_AKTIF` = `true`
   - FTP hesabını `public_html` olarak açtıysanız ayrıca `FTP_KLASOR` = `./` ekleyin (hesap zaten public_html içinde açılır). cPanel ana kullanıcısıyla bağlanıyorsanız bu değişkeni eklemeyin (varsayılan `./public_html/`).
5. Panel › **Ayarlar**: *Site adresi* = `https://alanadiniz.com/`, *Google indekslesin* = açık → **💾 Ayarları kaydet** → **⚙️ Siteyi oluştur** → GitHub Desktop **Commit → Push**.
6. GitHub › **Actions** sekmesi → "Namecheap'e yayınla" yeşil tik = site yayında. İlk seferde tüm dosyalar yüklenir (birkaç dakika), sonrakilerde yalnız değişenler. Kırmızı çarpı çıkarsa üstüne tıklayıp hatayı okuyun (çoğunlukla şifre veya `FTP_KLASOR`).
7. **Google Search Console** → alan adını ekleyin (HTML etiketi yöntemi: kodu Ayarlar › *Search Console doğrulama kodu*na yazıp siteyi yeniden oluşturun) → **Sitemaps** › `sitemap.xml` gönderin.
8. GitHub Pages'i kapatın: depo › Settings › Pages › **Unpublish**. Depoyu *Private* yapabilirsiniz (Settings › General › Danger Zone › Change visibility).

**Yedek yol: elle zip (internet kesintisi, Actions hatası vb.).**
1. Panel › **Siteyi oluştur & yayınla** sekmesi › **🌐 Yayın zip'i indir** (yalnız ziyaretçinin göreceği dosyalar; `index.html` zip'in kökünde).
2. cPanel › **File Manager** › `public_html` klasörüne girin › **Upload** › zip'i seçin, yükleme bitince geri dönün.
3. Zip'e sağ tık › **Extract** › yol `/public_html` › **Extract File(s)** → üzerine yazmayı onaylayın.
4. Zip dosyasını silin. Bu yolda silinen ürünlerin eski klasörleri (`parca/…`, `img/…`) sunucuda kalır; File Manager’dan elle silin.

## Dosya yapısı
```
index.html, parca/…, arac/…, kategori/…, 404.html,     ← PANEL ÜRETİR, elle düzenlemeyin
iletisim/, hakkimizda/, sss/, iade/, mesafeli-satis/, kvkk/, cerez/
sitemap.xml, robots.txt, site.webmanifest, data/katalog.json
data/urunler.json      ← ürünler (tek kaynak)
data/ayarlar.json      ← site ayarları
data/araclar.json      ← “Aracını seç” listesi
data/uretilen.json     ← panelin ürettiği dosyaların listesi (eski sayfaları silmek için)
img/<ürün kodu>/       ← 1.webp, 2.webp …  ve spin/01.webp …
assets/                ← site.css, site.js, spin.js, fuse.min.mjs (Fuse.js 7.5.0, Apache-2.0), uretici.js ve zip.js (yalnız panel)
yonetim.html           ← panel (sunucuya yüklenmez)
.github/workflows/namecheap-yayinla.yml, .htaccess
```

## Notlar
- Bir ürünün **adresini (slug) yayından sonra değiştirmeyin**; Google'daki bağlantı kırılır.
- Örnek ürünler (P0001–P0003, “ÖRNEK”) yalnız gösterim içindir; panelden silin.
- İngilizce / dolar ile yurt dışı satış sonradan eklenebilir: tüm arayüz metinleri `assets/uretici.js` ve `assets/site.js` içinde toplu durur.
