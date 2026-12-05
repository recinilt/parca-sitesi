/*!
 * uretici.js — Site üretici (yonetim.html ve test betiği kullanır)
 * Girdi : { ayarlar, urunler, araclar, tarih }
 * Çıktı : { dosyalar: { "yol": "içerik" }, uyarilar: [] }
 * Tüm dosyalar UTF-8. Ziyaretçiye gönderilmez (yalnız panel için).
 */
(function (kok, fabrika) {
  if (typeof module === "object" && module.exports) module.exports = fabrika();
  else kok.Uretici = fabrika();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------------- yardımcılar ---------------- */
  const TR_HARF = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u", "â": "a", "î": "i", "û": "u" };

  function sadelestir(s) {
    return String(s == null ? "" : s)
      .toLocaleLowerCase("tr")
      .replace(/[çğıöşüâîû]/g, (h) => TR_HARF[h])
      .normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  }
  function slugla(s) {
    return sadelestir(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function jsonGom(obj) {
    // <script> içine güvenli gömme
    return JSON.stringify(obj).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  }
  function tl(n) {
    const sayi = Number(n) || 0;
    return new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: sayi % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(sayi);
  }
  function sonEgik(u) {
    u = String(u || "").trim();
    if (!u) return "";
    return u.endsWith("/") ? u : u + "/";
  }
  function waNo(s) {
    return String(s || "").replace(/\D/g, "").replace(/^00/, "");
  }
  function waLink(ayarlar, mesaj) {
    const no = waNo(ayarlar.whatsapp);
    return "https://wa.me/" + no + (mesaj ? "?text=" + encodeURIComponent(mesaj) : "");
  }
  function aracAdi(a) {
    return [a.marka, a.model].filter(Boolean).join(" ").trim();
  }
  function yilMetni(a) {
    const b = Number(a.yil_bas) || 0, s = Number(a.yil_bit) || 0;
    if (b && s) return b === s ? String(b) : b + "–" + s;
    if (b) return b + " ve sonrası";
    if (s) return s + " ve öncesi";
    return "";
  }
  const STOK = {
    stokta: { ad: "Stokta", schema: "https://schema.org/InStock", sinif: "stokta" },
    uretimde: { ad: "Siparişe üretim", schema: "https://schema.org/MadeToOrder", sinif: "uretimde" },
    tukendi: { ad: "Tükendi", schema: "https://schema.org/OutOfStock", sinif: "tukendi" },
  };
  const MALZEMELER = ["PLA", "PETG", "TPU"];
  const RENK_NOTU = "Parçalar siyah renkte gönderilir. Aracınıza uygun boyamayı kaportacıda ya da sprey boyayla kendiniz yaptırmalısınız.";
  function stokBilgi(u) { return STOK[u.stok] || STOK.uretimde; }

  /* ---------------- şablon & doğrulama ---------------- */
  function urunSablonu() {
    return {
      id: "", slug: "", baslik: "", kisa_aciklama: "", aciklama: "",
      kategori: "", etiketler: [], fiyat: 0, eski_fiyat: null,
      stok: "uretimde", uretim_suresi_gun: 3,
      oem_no: [], malzeme: "PETG", renk: "Siyah", olcu_mm: "", agirlik_g: 0,
      uyumlu: [{ marka: "", model: "", yil_bas: 0, yil_bit: 0, kasa: "", not: "" }],
      shopier_url: "", gorseller: [], spin_kare_sayisi: 0, gorsel_turu: "foto",
      sss: [{ soru: "", cevap: "" }],
      seo_baslik: "", seo_aciklama: "", guncelleme: ""
    };
  }

  function claudeTalimati() {
    return [
      "Aşağıdaki JSON şablonunu, verdiğim parça bilgisine göre doldur. SADECE geçerli JSON döndür (açıklama yazma).",
      "Birden fazla parça varsa JSON dizisi ([...]) döndür.",
      "",
      "Kurallar:",
      "- id ve gorseller alanlarını BOŞ bırak (panel dolduracak). spin_kare_sayisi: 0.",
      "- slug: Türkçe karaktersiz, küçük harf, tireli (ör. fiat-egea-bardak-tutucu-kapagi).",
      "- baslik: \"<Marka Model> uyumlu <parça adı>\" biçiminde, en fazla 90 karakter.",
      "- Araç markasını yalnız uyumluluk belirtmek için kullan; \"orijinal\", \"OEM kalitesinde\", logo/amblem ifadesi YAZMA.",
      "- kisa_aciklama: 1-2 cümle, en fazla 160 karakter.",
      "- aciklama: 2-4 paragraf, düz metin; paragraf arası boş satır. Montaj ipucu ekle.",
      "- kategori: tek kelime/iki kelime (ör. \"İç Trim\", \"Klips & Bağlantı\", \"Kapak\", \"Tutucu\", \"Kol & Düğme\").",
      "- fiyat ve eski_fiyat: TL, sayı (ör. 249.9). eski_fiyat yoksa null.",
      "- stok: \"stokta\" | \"uretimde\" | \"tukendi\". uretim_suresi_gun: tam sayı.",
      "- oem_no: bildiğin orijinal parça numaraları (emin değilsen boş dizi).",
      "- malzeme: yalnız PLA, PETG veya TPU (yazıcı yalnız bunları basar). Kabin içi, gölgedeki parça: PETG.",
      "- renk: \"Siyah\" (parçalar siyah gönderilir, boyası alıcıya aittir; metinlerde başka renk vaat etme).",
      "- gorsel_turu: görseller STL render'ı ise \"render\", gerçek fotoğrafsa \"foto\".",
      "- uyumlu: her araç ayrı satır; yil_bas/yil_bit sayı, bilinmiyorsa 0. kasa: Sedan/Hatchback/Station/Van... bilinmiyorsa \"\".",
      "- sss: 2-4 kısa soru-cevap (montaj, dayanıklılık, renk gibi).",
      "- seo_baslik: en fazla 60 karakter. seo_aciklama: en fazla 155 karakter.",
      "- shopier_url: verdiysem yaz (https://www.shopier.com/123456), vermediysem \"\".",
      "",
      "Şablon:",
      JSON.stringify(urunSablonu(), null, 2),
    ].join("\n");
  }

  function dogrula(u, tum) {
    const hata = [], uyari = [];
    if (!u.id) hata.push("id boş");
    if (!u.baslik || u.baslik.trim().length < 5) hata.push("Başlık çok kısa");
    if (!u.slug) hata.push("slug boş");
    else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(u.slug)) hata.push("slug yalnız a-z, 0-9 ve tire içermeli");
    if (tum) {
      const ayniSlug = tum.filter((x) => x !== u && x.slug === u.slug && x.id !== u.id);
      if (ayniSlug.length) hata.push("Aynı slug başka üründe var: " + ayniSlug.map((x) => x.id).join(", "));
      const ayniId = tum.filter((x) => x !== u && x.id === u.id);
      if (ayniId.length) hata.push("Aynı id iki kez var");
    }
    if (!(Number(u.fiyat) > 0)) hata.push("Fiyat 0 veya boş");
    if (u.eski_fiyat != null && u.eski_fiyat !== "" && Number(u.eski_fiyat) <= Number(u.fiyat)) uyari.push("Eski fiyat, fiyattan büyük değil (üstü çizili gösterilmeyecek)");
    if (!STOK[u.stok]) hata.push("stok değeri geçersiz: " + u.stok);
    if (!u.kategori) uyari.push("Kategori boş");
    if (!u.gorseller || !u.gorseller.length) hata.push("En az 1 görsel gerekli (Google ürün sonuçları için zorunlu)");
    const uy = (u.uyumlu || []).filter((a) => a.marka && a.model);
    if (!uy.length) uyari.push("Uyumlu araç girilmemiş — araç aramasında çıkmaz");
    (u.uyumlu || []).forEach((a, i) => {
      if ((a.marka && !a.model) || (!a.marka && a.model)) uyari.push("Uyumlu satır " + (i + 1) + ": marka ve model birlikte girilmeli");
      const b = Number(a.yil_bas) || 0, s = Number(a.yil_bit) || 0;
      if (b && s && b > s) hata.push("Uyumlu satır " + (i + 1) + ": başlangıç yılı bitişten büyük");
      if (b && (b < 1950 || b > 2100)) hata.push("Uyumlu satır " + (i + 1) + ": yıl geçersiz");
    });
    if (u.shopier_url) {
      if (!/^https:\/\/(www\.)?shopier\.com\/[A-Za-z0-9_\-\/]+$/.test(u.shopier_url)) hata.push("Shopier linki https://www.shopier.com/... biçiminde olmalı");
    } else if (u.stok !== "tukendi") uyari.push("Shopier linki yok — Satın Al yerine 'WhatsApp ile sipariş' gösterilecek");
    if (u.seo_baslik && u.seo_baslik.length > 60) uyari.push("SEO başlık 60 karakteri aşıyor (" + u.seo_baslik.length + ")");
    if (u.seo_aciklama && u.seo_aciklama.length > 155) uyari.push("SEO açıklama 155 karakteri aşıyor (" + u.seo_aciklama.length + ")");
    if (u.malzeme && !MALZEMELER.includes(String(u.malzeme).trim().toUpperCase())) uyari.push("Malzeme " + u.malzeme + " — yazıcı yalnız PLA / PETG / TPU basar");
    if (u.gorsel_turu && !["foto", "render"].includes(u.gorsel_turu)) hata.push("gorsel_turu \"foto\" veya \"render\" olmalı");
    if (!u.aciklama || u.aciklama.length < 80) uyari.push("Açıklama kısa (SEO için 80+ karakter önerilir)");
    // "orijinal parçanın taraması" gibi betimleyici kullanım serbest; ürünü orijinal gibi sunan ifadeler uyarılır
    const yasakli = /\b(orijinal (urun|yedek parca|parca)\b(?! degil)|original (part|product)\b|oem kalitesinde|logolu|amblemli|birebir orijinal)/;
    const metin = sadelestir([u.baslik, u.kisa_aciklama, u.aciklama, u.seo_baslik, u.seo_aciklama].join(" "));
    if (yasakli.test(metin))
      uyari.push("Metin ürünü orijinal/logolu gibi sunuyor — marka hakkı riski, 'uyumlu' ifadesini kullanın");
    return { hata, uyari };
  }

  /* ---------------- ortak sayfa iskeleti ---------------- */
  function ikonlar() {
    return {
      arama: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 3a7.5 7.5 0 0 1 5.96 12.05l4.25 4.24-1.42 1.42-4.24-4.25A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z"/></svg>',
      wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.66 15l-1.3 4.76 4.88-1.28A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-2.9.76.78-2.83-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.14c-.25-.12-1.47-.72-1.7-.8-.23-.09-.4-.13-.56.12-.17.25-.64.8-.79.97-.14.16-.29.18-.54.06a6.7 6.7 0 0 1-3.32-2.9c-.25-.43.25-.4.71-1.33.08-.16.04-.3-.02-.42l-.76-1.83c-.2-.48-.4-.41-.56-.42h-.48a.92.92 0 0 0-.66.31 2.8 2.8 0 0 0-.87 2.07 4.86 4.86 0 0 0 1.02 2.58 11.1 11.1 0 0 0 4.25 3.76c1.58.68 2.2.74 3 .62.48-.07 1.47-.6 1.68-1.18.2-.58.2-1.08.14-1.18-.06-.1-.22-.16-.47-.28Z"/></svg>',
      garaj: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11h1a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1v1.5a1.5 1.5 0 0 1-3 0V18H8v1.5a1.5 1.5 0 0 1-3 0V18H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1h1Zm2.1 0h9.8l-1.2-3.6a.5.5 0 0 0-.47-.4H8.77a.5.5 0 0 0-.47.4L7.1 11ZM7 13.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm10 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z"/></svg>',
      tema: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9Z"/></svg>',
      paylas: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 16a3 3 0 0 0-2.4 1.2l-6.7-3.4a3 3 0 0 0 0-1.6l6.7-3.4A3 3 0 1 0 15 7l-6.7 3.4a3 3 0 1 0 0 3.2L15 17a3 3 0 1 0 3-1Z"/></svg>',
      kamera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l1.5 2H20a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3.5L9 4Zm3 4.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm0 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z"/></svg>',
    };
  }

  function sayfa(o, ctx) {
    const a = ctx.ayarlar, kok = o.kok, ik = ikonlar();
    const siteUrl = sonEgik(a.site_url);
    const kanonik = siteUrl ? siteUrl + (o.yol || "") : "";
    const baslik = o.baslik ? o.baslik + " | " + a.site_adi : a.site_adi + " — " + (a.slogan || "");
    const robots = a.indekslensin && !o.noindex ? "index,follow,max-image-preview:large" : "noindex,follow";
    const ogResim = o.ogResim ? (siteUrl ? siteUrl + o.ogResim : kok + o.ogResim) : (siteUrl ? siteUrl + "assets/og.png" : kok + "assets/og.png");
    const genelAyar = {
      kok, site_adi: a.site_adi, whatsapp: waNo(a.whatsapp), ga_id: a.ga_id || "",
      shopier_dukkan: a.shopier_dukkan || "", sayfa: o.tip || "genel",
    };
    const ld = (o.jsonld || []).map((j) => '<script type="application/ld+json">' + jsonGom(j) + "</script>").join("\n");
    return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(baslik)}</title>
<meta name="description" content="${esc(o.aciklama || a.slogan || "")}">
<meta name="robots" content="${robots}">
${kanonik ? `<link rel="canonical" href="${esc(kanonik)}">` : ""}
${a.google_dogrulama ? `<meta name="google-site-verification" content="${esc(a.google_dogrulama)}">` : ""}
<meta name="theme-color" content="#0f766e">
<meta property="og:type" content="${o.ogTip || "website"}">
<meta property="og:site_name" content="${esc(a.site_adi)}">
<meta property="og:title" content="${esc(o.baslik || a.site_adi)}">
<meta property="og:description" content="${esc(o.aciklama || a.slogan || "")}">
${kanonik ? `<meta property="og:url" content="${esc(kanonik)}">` : ""}
<meta property="og:image" content="${esc(ogResim)}">
<meta property="og:locale" content="tr_TR">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${kok}assets/ikon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${kok}assets/ikon-192.png">
<link rel="manifest" href="${kok}site.webmanifest">
<link rel="stylesheet" href="${kok}assets/site.css?v=${ctx.surum}">
<script>try{var t=localStorage.getItem("tema");if(t)document.documentElement.dataset.tema=t}catch(e){}</script>
${ld}
<script type="application/json" id="site-ayar">${jsonGom(genelAyar)}</script>
<script type="module" src="${kok}assets/site.js?v=${ctx.surum}"></script>
</head>
<body class="sayfa-${o.tip || "genel"}">
<a class="atla" href="#icerik">İçeriğe geç</a>
<header class="ust">
  <div class="kap ust-ic">
    <a class="logo" href="${kok}" aria-label="${esc(a.site_adi)} ana sayfa">
      <img src="${kok}assets/ikon.svg" alt="" width="28" height="28"><span>${esc(a.site_adi)}</span>
    </a>
    <nav class="menu" aria-label="Ana menü">
      <a href="${kok}#parcalar">Parçalar</a>
      <a href="${kok}sss/">SSS</a>
      <a href="${kok}iletisim/">İletişim</a>
    </nav>
    <div class="ust-sag">
      <button class="garaj-cip" type="button" data-garaj-ac hidden>${ik.garaj}<span data-garaj-metin>Aracım</span></button>
      <button class="ikon-btn" type="button" data-tema-degistir aria-label="Açık/koyu tema">${ik.tema}</button>
    </div>
  </div>
</header>
<main id="icerik">
${o.icerik}
</main>
<footer class="alt">
  <div class="kap alt-ic">
    <div>
      <strong>${esc(a.site_adi)}</strong>
      <p>${esc(a.slogan || "")}</p>
      <p class="kucuk">Satılan ürünler orijinal yedek parça değildir; ilgili araçlarla uyumlu, 3D modelleme ve 3D baskı ile üretilmiş muadil parçalardır. Araç marka ve model adları yalnızca uyumluluğu belirtmek için kullanılır ve sahiplerine aittir.</p>
    </div>
    <div>
      <strong>Kurumsal</strong>
      <a href="${kok}hakkimizda/">Hakkımızda</a>
      <a href="${kok}iletisim/">İletişim</a>
      <a href="${kok}sss/">Sık sorulan sorular</a>
    </div>
    <div>
      <strong>Yasal</strong>
      <a href="${kok}mesafeli-satis/">Mesafeli satış sözleşmesi</a>
      <a href="${kok}iade/">İade ve değişim</a>
      <a href="${kok}kvkk/">KVKK aydınlatma metni</a>
      <a href="${kok}cerez/">Çerez politikası</a>
      ${a.ga_id ? `<button type="button" class="bag-btn" data-cerez-tercih>Çerez tercihleri</button>` : ""}
    </div>
    <div>
      <strong>İletişim</strong>
      ${a.telefon ? `<a href="tel:${esc(a.telefon.replace(/\s/g, ""))}">${esc(a.telefon)}</a>` : ""}
      ${a.eposta ? `<a href="mailto:${esc(a.eposta)}">${esc(a.eposta)}</a>` : ""}
      <a href="${esc(waLink(a, "Merhaba, bilgi almak istiyorum."))}" target="_blank" rel="noopener" data-olay="whatsapp_tikla" data-olay-yer="altbilgi">WhatsApp</a>
      ${a.instagram ? `<a href="${esc(a.instagram)}" target="_blank" rel="noopener">Instagram</a>` : ""}
    </div>
  </div>
  <div class="kap alt-son kucuk">© ${ctx.yil} ${esc(a.firma_unvan || a.site_adi)} · Ödemeler Shopier güvenli ödeme altyapısı ile alınır.</div>
</footer>

<button class="yuzen-btn" type="button" data-istek-ac aria-haspopup="dialog">${ik.kamera}<span>Parçanı bulamadın mı?</span></button>

<dialog class="pencere" id="istek-pencere" aria-labelledby="istek-baslik">
  <form method="dialog" class="pencere-ic" id="istek-form">
    <div class="pencere-ust"><h2 id="istek-baslik">Parça isteği</h2><button class="kapat" value="iptal" formnovalidate aria-label="Kapat">×</button></div>
    <p class="kucuk">Aradığın parçanın fotoğrafını gönder; uygunluğunu ve fiyatını WhatsApp'tan bildirelim.</p>
    <label>Araç (marka model)<input name="arac" autocomplete="off" placeholder="ör. Fiat Egea" required></label>
    <div class="iki-sutun">
      <label>Model yılı<input name="yil" inputmode="numeric" maxlength="4" placeholder="ör. 2019"></label>
      <label>Parça adı<input name="parca" required placeholder="ör. torpido kapağı mandalı"></label>
    </div>
    <label>Not (isteğe bağlı)<textarea name="not" rows="2" placeholder="Kırık yer, ölçü, renk..."></textarea></label>
    <label>Parçanın fotoğrafı<input name="foto" type="file" accept="image/*"></label>
    <div class="istek-adimlar">
      <button class="btn btn-wa" type="submit" value="gonder" data-istek-gonder>${ik.wa}<span>1. WhatsApp'ta mesajı aç</span></button>
      <button class="btn btn-ikincil" type="button" data-istek-foto hidden>${ik.paylas}<span>2. Fotoğrafı paylaş</span></button>
    </div>
    <p class="kucuk" data-istek-not></p>
  </form>
</dialog>

<dialog class="pencere" id="garaj-pencere" aria-labelledby="garaj-baslik">
  <form method="dialog" class="pencere-ic" id="garaj-form">
    <div class="pencere-ust"><h2 id="garaj-baslik">Aracını seç</h2><button class="kapat" value="iptal" formnovalidate aria-label="Kapat">×</button></div>
    <label>Marka<select name="marka" required><option value="">Seçin</option></select></label>
    <label>Model<select name="model" required disabled><option value="">Önce marka seçin</option></select></label>
    <label>Model yılı (isteğe bağlı)<select name="yil"><option value="">Farketmez</option></select></label>
    <div class="istek-adimlar">
      <button class="btn" type="submit" value="kaydet">Kaydet</button>
      <button class="btn btn-ikincil" type="button" data-garaj-temizle>Aracı kaldır</button>
    </div>
  </form>
</dialog>

<dialog class="pencere" id="satin-pencere" aria-labelledby="satin-baslik">
  <form method="dialog" class="pencere-ic">
    <div class="pencere-ust"><h2 id="satin-baslik">Satın almadan önce</h2><button class="kapat" value="iptal" formnovalidate aria-label="Kapat">×</button></div>
    <p class="sa-urun" data-sa-urun></p>
    <p class="kucuk" data-sa-uyumlu></p>
    <div class="uyum-kutu" data-sa-durum-kutu><p data-sa-durum></p></div>
    <div class="sa-btnler">
      <button type="button" class="btn" data-sa-arac>Aracını seç</button>
      <a class="btn btn-wa" href="#" target="_blank" rel="noopener" data-sa-wa data-olay="whatsapp_tikla" data-olay-yer="satin-panel">${ik.wa}<span>WhatsApp'tan uyum sor</span></a>
      <a class="btn btn-ikincil" href="#" target="_blank" rel="noopener" data-sa-shopier>Yine de satın al →</a>
    </div>
    <p class="kucuk">Ödeme Shopier'in güvenli sayfasında yapılır. Ödeme sayfasında araç bilginiz sorulursa marka, model ve yılını yazın; göndermeden önce uyumu kontrol ederiz.${a.renk_notu ? " " + esc(a.renk_notu) : ""}</p>
  </form>
</dialog>

${a.ga_id ? `<div class="cerez" id="cerez-bandi" role="region" aria-label="Çerez tercihi" hidden>
  <p>Sitemizi geliştirmek için, <strong>izin verirseniz</strong> analitik çerezler (Google Analytics) kullanıyoruz. Zorunlu olmayan hiçbir çerez izniniz olmadan çalışmaz. <a href="${kok}cerez/">Çerez politikası</a></p>
  <div class="cerez-btnler">
    <button class="btn btn-ikincil" type="button" data-cerez="red">Tümünü reddet</button>
    <button class="btn btn-ikincil" type="button" data-cerez="tercih">Tercihler</button>
    <button class="btn" type="button" data-cerez="kabul">Tümünü kabul et</button>
  </div>
  <div class="cerez-tercih" hidden>
    <label><input type="checkbox" checked disabled> Zorunlu (her zaman açık)</label>
    <label><input type="checkbox" name="analitik"> Analitik (Google Analytics)</label>
    <button class="btn" type="button" data-cerez="kaydet">Seçimi kaydet</button>
  </div>
</div>` : ""}
</body>
</html>
`;
  }

  /* ---------------- parçalar ---------------- */
  function resimYol(kok, g) { return kok + g; }

  function uyumOzet(u) {
    const l = (u.uyumlu || []).filter((a) => a.marka && a.model);
    if (!l.length) return "";
    const ilk = l[0];
    const y = yilMetni(ilk);
    return aracAdi(ilk) + (y ? " (" + y + ")" : "") + (l.length > 1 ? " +" + (l.length - 1) : "");
  }

  function satinAlBtn(u, ctx, yer) {
    const a = ctx.ayarlar;
    if (u.stok === "tukendi") {
      return `<a class="btn btn-ikincil" href="${esc(waLink(a, "Merhaba, \"" + u.baslik + "\" (" + u.id + ") tekrar ne zaman üretilir?"))}" target="_blank" rel="noopener" data-olay="whatsapp_tikla" data-olay-yer="${yer}" data-urun="${esc(u.id)}">Gelince haber ver</a>`;
    }
    if (u.shopier_url) {
      // Akıllı satın al: araç uyumu belliyse doğrudan Shopier, değilse site.js uyum panelini açar
      return `<a class="btn" href="${esc(u.shopier_url)}" target="_blank" rel="noopener" data-satin-al data-yer="${yer}" data-urun="${esc(u.id)}" data-baslik="${esc(u.baslik)}" data-fiyat="${Number(u.fiyat) || 0}">Satın al</a>`;
    }
    return `<a class="btn" href="${esc(waLink(a, "Merhaba, \"" + u.baslik + "\" (" + u.id + ") sipariş vermek istiyorum."))}" target="_blank" rel="noopener" data-olay="whatsapp_tikla" data-olay-yer="${yer}" data-urun="${esc(u.id)}">WhatsApp ile sipariş</a>`;
  }

  function kart(u, kok, ctx) {
    const st = stokBilgi(u);
    const kapak = u.gorseller && u.gorseller[0];
    const eski = Number(u.eski_fiyat) > Number(u.fiyat) ? `<s>${tl(u.eski_fiyat)}</s>` : "";
    return `<article class="kart" data-id="${esc(u.id)}">
  <a class="kart-resim" href="${kok}parca/${esc(u.slug)}/" tabindex="-1" aria-hidden="true">
    ${kapak ? `<img src="${resimYol(kok, kapak)}" alt="" loading="lazy" decoding="async" width="600" height="600">` : `<span class="resim-yok">Görsel yok</span>`}
    <span class="rozet rozet-${st.sinif}">${st.ad}</span>
    <span class="rozet rozet-uyum" hidden>✓ Aracına uygun</span>
  </a>
  <div class="kart-govde">
    <h3><a href="${kok}parca/${esc(u.slug)}/">${esc(u.baslik)}</a></h3>
    ${uyumOzet(u) ? `<p class="kart-uyum">Uyumlu: ${esc(uyumOzet(u))}</p>` : ""}
    <div class="kart-alt">
      <span class="fiyat">${tl(u.fiyat)} ${eski}</span>
      ${satinAlBtn(u, ctx, "kart")}
    </div>
  </div>
</article>`;
  }

  function izgara(urunler, kok, ctx, bosMetin) {
    if (!urunler.length) return `<p class="bos">${esc(bosMetin || "Henüz ürün yok.")}</p>`;
    return `<div class="izgara" data-izgara>${urunler.map((u) => kart(u, kok, ctx)).join("\n")}</div>
<p class="bos" data-izgara-bos hidden>Bu seçime uygun parça bulunamadı. <button type="button" class="bag-btn" data-istek-ac>Fotoğrafını gönder, fiyat verelim →</button></p>`;
  }

  function filtreCubugu(ctx, kategoriler, kok) {
    const malzemeler = Array.from(new Set(ctx.urunler.map((u) => u.malzeme).filter(Boolean))).sort((x, y) => x.localeCompare(y, "tr"));
    return `<div class="filtre" data-filtre>
  <div class="cipler" role="list">
    <a role="listitem" class="cip etkin" href="${kok}#parcalar" data-kategori="">Tümü</a>
    ${kategoriler.map((k) => `<a role="listitem" class="cip" href="${kok}kategori/${slugla(k)}/" data-kategori="${esc(k)}">${esc(k)}</a>`).join("")}
  </div>
  <div class="filtre-sag">
    <label class="gizli-etiket" for="f-stok">Stok</label>
    <select id="f-stok" data-f-stok><option value="">Tüm stok durumları</option><option value="stokta">Stokta</option><option value="uretimde">Siparişe üretim</option></select>
    ${malzemeler.length > 1 ? `<label class="gizli-etiket" for="f-malzeme">Malzeme</label><select id="f-malzeme" data-f-malzeme><option value="">Tüm malzemeler</option>${malzemeler.map((m) => `<option>${esc(m)}</option>`).join("")}</select>` : ""}
    <label class="gizli-etiket" for="f-sira">Sırala</label>
    <select id="f-sira" data-f-sira><option value="">Önerilen</option><option value="fiyat-artan">Fiyat: düşükten yükseğe</option><option value="fiyat-azalan">Fiyat: yüksekten düşüğe</option><option value="yeni">En yeni</option></select>
  </div>
</div>
<div class="garaj-filtre" data-garaj-filtre hidden>
  <span data-garaj-filtre-metin></span>
  <label class="anahtar"><input type="checkbox" data-yalniz-uyumlu checked> Yalnız aracıma uyanlar</label>
</div>`;
  }

  function breadcrumbLd(ctx, adimlar) {
    const s = sonEgik(ctx.ayarlar.site_url);
    if (!s) return null;
    return {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: adimlar.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x[0], item: s + x[1] })),
    };
  }
  function breadcrumbHtml(kok, adimlar) {
    return `<nav class="kirinti" aria-label="Konum"><ol>${adimlar.map((x, i) =>
      i === adimlar.length - 1 ? `<li aria-current="page">${esc(x[0])}</li>` : `<li><a href="${kok}${x[1]}">${esc(x[0])}</a></li>`).join("")}</ol></nav>`;
  }

  function orgLd(ctx) {
    const a = ctx.ayarlar, s = sonEgik(a.site_url);
    const org = {
      "@context": "https://schema.org", "@type": "OnlineStore",
      name: a.site_adi, description: a.slogan || undefined,
      url: s || undefined, logo: s ? s + "assets/ikon-512.png" : undefined,
      email: a.eposta || undefined, telephone: a.telefon || undefined,
      address: a.firma_adres ? { "@type": "PostalAddress", streetAddress: a.firma_adres, addressCountry: "TR" } : undefined,
      sameAs: a.instagram ? [a.instagram] : undefined,
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "TR",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: Number(a.iade_gun) || 14,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: a.iade_kargo_alici ? "https://schema.org/ReturnShippingFees" : "https://schema.org/FreeReturn",
        merchantReturnLink: s ? s + "iade/" : undefined,
      },
    };
    return JSON.parse(JSON.stringify(org));
  }

  function urunLd(u, ctx) {
    const a = ctx.ayarlar, s = sonEgik(a.site_url);
    if (!s) return null;
    const st = stokBilgi(u);
    const ld = {
      "@context": "https://schema.org", "@type": "Product",
      name: u.baslik, sku: u.id,
      description: u.kisa_aciklama || (u.aciklama || "").slice(0, 300),
      image: (u.gorseller || []).map((g) => s + g),
      category: u.kategori || undefined,
      brand: { "@type": "Brand", name: a.site_adi },
      material: u.malzeme || undefined, color: u.renk || undefined,
      weight: Number(u.agirlik_g) ? { "@type": "QuantitativeValue", value: Number(u.agirlik_g), unitCode: "GRM" } : undefined,
      additionalProperty: (u.oem_no || []).length ? [{ "@type": "PropertyValue", name: "Uyumlu OEM parça no", value: u.oem_no.join(", ") }] : undefined,
      isAccessoryOrSparePartFor: (u.uyumlu || []).filter((x) => x.marka && x.model).map((x) => ({
        "@type": "Vehicle", name: aracAdi(x) + (yilMetni(x) ? " " + yilMetni(x) : ""), brand: { "@type": "Brand", name: x.marka }, model: x.model,
      })),
      offers: {
        "@type": "Offer", url: s + "parca/" + u.slug + "/", priceCurrency: "TRY",
        price: Number(u.fiyat).toFixed(2), availability: st.schema,
        itemCondition: "https://schema.org/NewCondition",
        seller: { "@type": "Organization", name: a.firma_unvan || a.site_adi },
      },
    };
    return JSON.parse(JSON.stringify(ld));
  }

  function paragraflar(metin) {
    return String(metin || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>").join("\n");
  }

  /* ---------------- sayfalar ---------------- */
  function anaSayfa(ctx) {
    const a = ctx.ayarlar, kok = "";
    const kategoriler = ctx.kategoriler;
    const icerik = `
<section class="kahraman">
  <div class="kap">
    <h1>${esc(a.slogan || "Aracına uygun 3D baskı yedek parça")}</h1>
    <p class="alt-baslik">Kırılan, bulunamayan, üretimden kalkmış plastik parçaları 3D tarayıp yeniden üretiyoruz. Aracını yaz, uyan parçaları gör.</p>
    <div class="arama" data-arama>
      <label for="ara" class="gizli-etiket">Araç veya parça ara</label>
      <div class="arama-kutu">
        ${ikonlar().arama}
        <input id="ara" type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ara-oneri" autocomplete="off" placeholder="Araç (ör. Egea) veya parça / OEM no ara" enterkeyhint="search">
      </div>
      <ul id="ara-oneri" class="oneri" role="listbox" hidden></ul>
    </div>
    <p class="kucuk kahraman-alt"><button type="button" class="bag-btn" data-garaj-ac-zorla>Aracını listeden seç</button> · <button type="button" class="bag-btn" data-istek-ac>Parçanı bulamadın mı? Fotoğraf gönder</button></p>
  </div>
</section>

<section class="kap" id="parcalar" aria-labelledby="parcalar-baslik">
  <h2 id="parcalar-baslik">Parçalar</h2>
  ${filtreCubugu(ctx, kategoriler, kok)}
  ${izgara(ctx.urunler, kok, ctx, "Ürünler çok yakında.")}
</section>

<section class="kap adimlar" aria-labelledby="nasil-baslik">
  <h2 id="nasil-baslik">Nasıl çalışıyoruz?</h2>
  <ol>
    <li><strong>Ölç</strong><span>Parçayı (kırık olsa bile) kumpasla ölçüp birebir 3D modelini çıkarıyoruz.</span></li>
    <li><strong>Üret</strong><span>Kullanım yerine uygun malzemeyle (PETG, PLA veya esnek TPU) 3D yazıcıda basıyoruz.</span></li>
    <li><strong>Gönder</strong><span>Kontrol edip kargoluyoruz. Listede yoksa fotoğrafını gönder, fiyat verelim.</span></li>
  </ol>
</section>

${ctx.araclarListesi.length ? `<section class="kap" aria-labelledby="arac-baslik">
  <h2 id="arac-baslik">Araca göre parçalar</h2>
  <div class="cipler">${ctx.araclarListesi.map((x) => `<a class="cip" href="${kok}arac/${x.slug}/">${esc(x.ad)} <small>(${x.adet})</small></a>`).join("")}</div>
</section>` : ""}
`;
    return sayfa({
      kok, yol: "", tip: "ana", icerik,
      aciklama: a.site_aciklama || a.slogan,
      jsonld: [orgLd(ctx), sonEgik(a.site_url) ? { "@context": "https://schema.org", "@type": "WebSite", name: a.site_adi, url: sonEgik(a.site_url) } : null].filter(Boolean),
    }, ctx);
  }

  function urunSayfasi(u, ctx) {
    const a = ctx.ayarlar, kok = "../../";
    const st = stokBilgi(u);
    const g = u.gorseller || [];
    const spinN = Number(u.spin_kare_sayisi) || 0;
    const eski = Number(u.eski_fiyat) > Number(u.fiyat) ? `<s>${tl(u.eski_fiyat)}</s><span class="indirim">%${Math.round((1 - u.fiyat / u.eski_fiyat) * 100)}</span>` : "";
    const uy = (u.uyumlu || []).filter((x) => x.marka && x.model);
    const benzer = ctx.urunler.filter((x) => x.id !== u.id).map((x) => {
      let puan = 0;
      if (x.kategori && x.kategori === u.kategori) puan += 2;
      (x.uyumlu || []).forEach((v) => { if (uy.some((w) => sadelestir(aracAdi(w)) === sadelestir(aracAdi(v)))) puan += 3; });
      return [puan, x];
    }).filter((p) => p[0] > 0).sort((p, q) => q[0] - p[0]).slice(0, 4).map((p) => p[1]);
    const adimlar = [["Ana sayfa", ""]];
    if (u.kategori) adimlar.push([u.kategori, "kategori/" + slugla(u.kategori) + "/"]);
    adimlar.push([u.baslik, "parca/" + u.slug + "/"]);
    const uyumData = uy.map((x) => ({ m: sadelestir(x.marka), o: sadelestir(x.model), b: Number(x.yil_bas) || 0, s: Number(x.yil_bit) || 0 }));
    const soruMesaj = "Merhaba, \"" + u.baslik + "\" (" + u.id + ") hakkında soru sormak istiyorum.";
    const icerik = `
<div class="kap">
  ${breadcrumbHtml(kok, adimlar)}
  <div class="urun" data-urun-id="${esc(u.id)}">
    <section class="galeri" aria-label="Ürün görselleri">
      <div class="galeri-ana">
        ${g.length ? `<img data-galeri-ana src="${kok}${g[0]}" alt="${esc(u.baslik)}" width="900" height="900" fetchpriority="high">` : `<span class="resim-yok">Görsel yok</span>`}
        ${spinN ? `<div class="spin" data-spin data-kok="${kok}img/${esc(u.id)}/spin/" data-adet="${spinN}" hidden></div>` : ""}
      </div>
      ${(g.length > 1 || spinN) ? `<div class="galeri-kucuk" role="list">
        ${g.map((x, i) => `<button type="button" role="listitem" class="galeri-btn${i === 0 ? " etkin" : ""}" data-galeri="${kok}${x}" aria-label="Görsel ${i + 1}"><img src="${kok}${x}" alt="" loading="lazy" width="80" height="80"></button>`).join("")}
        ${spinN ? `<button type="button" role="listitem" class="galeri-btn galeri-360" data-galeri-360 aria-label="360 derece döndür">360°</button>` : ""}
      </div>` : ""}
      ${u.gorsel_turu === "render" && (g.length || spinN) ? `<p class="render-notu kucuk">Görseller 3D modelden üretilmiştir; basılan parçanın rengi ve yüzey dokusu farklı görünebilir.</p>` : ""}
    </section>
    <section class="urun-bilgi">
      <h1>${esc(u.baslik)}</h1>
      <p class="urun-kod kucuk">Ürün kodu: ${esc(u.id)}${u.kategori ? ` · <a href="${kok}kategori/${slugla(u.kategori)}/">${esc(u.kategori)}</a>` : ""}</p>
      <p class="fiyat buyuk">${tl(u.fiyat)} ${eski}</p>
      <p class="stok-satir"><span class="rozet rozet-${st.sinif}">${st.ad}</span>${u.stok !== "tukendi" && Number(u.uretim_suresi_gun) ? ` <span class="kucuk">Kargoya veriliş: ${Number(u.uretim_suresi_gun)} iş günü içinde</span>` : ""}</p>
      ${a.renk_notu ? `<p class="renk-notu"><strong>Renk:</strong> ${esc(a.renk_notu)}</p>` : ""}
      <div class="uyum-kutu" data-uyum-kutu data-uyum='${esc(JSON.stringify(uyumData))}'>
        <p data-uyum-metin>${uy.length ? "Aracınızla uyumunu görmek için aracınızı seçin." : "Uyumlu araç bilgisi için bize yazın."}</p>
        <button type="button" class="bag-btn" data-garaj-ac-zorla>Aracını seç</button>
      </div>
      <div class="urun-btnler">
        ${satinAlBtn(u, ctx, "urun")}
        <a class="btn btn-wa" href="${esc(waLink(a, soruMesaj))}" target="_blank" rel="noopener" data-olay="whatsapp_tikla" data-olay-yer="urun-soru" data-urun="${esc(u.id)}">${ikonlar().wa}<span>Soru sor</span></a>
        <button type="button" class="ikon-btn" data-paylas aria-label="Paylaş">${ikonlar().paylas}</button>
      </div>
      ${u.kisa_aciklama ? `<p class="ozet">${esc(u.kisa_aciklama)}</p>` : ""}
      <p class="uyari kucuk">Bu ürün orijinal parça değildir; listelenen araçlarla uyumlu, 3D baskı ile üretilmiş muadil parçadır. Sipariş öncesi parçanızı karşılaştırmak için fotoğraf gönderebilirsiniz.</p>
      <ul class="guven kucuk">
        <li>Güvenli ödeme: Shopier</li>
        <li>${Number(a.iade_gun) || 14} gün içinde iade (koşullar için <a href="${kok}iade/">iade sayfası</a>)</li>
        ${a.kargo_bilgi ? `<li>${esc(a.kargo_bilgi)}</li>` : ""}
      </ul>
    </section>
  </div>

  <div class="urun-detay">
    <section aria-labelledby="d-aciklama"><h2 id="d-aciklama">Açıklama</h2>${paragraflar(u.aciklama) || "<p>—</p>"}</section>
    ${uy.length ? `<section aria-labelledby="d-uyum"><h2 id="d-uyum">Uyumlu araçlar</h2>
      <div class="tablo-kap"><table><thead><tr><th>Marka</th><th>Model</th><th>Yıl</th><th>Kasa</th><th>Not</th></tr></thead><tbody>
      ${uy.map((x) => `<tr><td data-e="Marka">${esc(x.marka)}</td><td data-e="Model"><a href="${kok}arac/${slugla(aracAdi(x))}/">${esc(x.model)}</a></td><td data-e="Yıl">${esc(yilMetni(x) || "—")}</td><td data-e="Kasa">${esc(x.kasa || "—")}</td>${x.not ? `<td data-e="Not">${esc(x.not)}</td>` : `<td class="bos-not"></td>`}</tr>`).join("")}
      </tbody></table></div></section>` : ""}
    <section aria-labelledby="d-teknik"><h2 id="d-teknik">Teknik bilgiler</h2>
      <dl class="teknik">
        ${(u.oem_no || []).length ? `<dt>Uyumlu OEM no</dt><dd>${esc(u.oem_no.join(", "))}</dd>` : ""}
        ${u.malzeme ? `<dt>Malzeme</dt><dd>${esc(u.malzeme)}</dd>` : ""}
        ${u.renk ? `<dt>Renk</dt><dd>${esc(u.renk)}</dd>` : ""}
        ${u.olcu_mm ? `<dt>Ölçü</dt><dd>${esc(u.olcu_mm)} mm</dd>` : ""}
        ${Number(u.agirlik_g) ? `<dt>Ağırlık</dt><dd>${Number(u.agirlik_g)} g</dd>` : ""}
        <dt>Üretim</dt><dd>Ölçülü 3D modelleme + 3D baskı</dd>
      </dl>
    </section>
    ${(u.sss || []).filter((x) => x.soru && x.cevap).length ? `<section aria-labelledby="d-sss"><h2 id="d-sss">Sık sorulanlar</h2>
      ${(u.sss || []).filter((x) => x.soru && x.cevap).map((x) => `<details><summary>${esc(x.soru)}</summary><p>${esc(x.cevap)}</p></details>`).join("")}
    </section>` : ""}
  </div>

  ${benzer.length ? `<section aria-labelledby="d-benzer"><h2 id="d-benzer">Benzer parçalar</h2><div class="izgara">${benzer.map((x) => kart(x, kok, ctx)).join("")}</div></section>` : ""}
</div>`;
    return sayfa({
      kok, yol: "parca/" + u.slug + "/", tip: "urun", ogTip: "product",
      baslik: u.seo_baslik || u.baslik,
      aciklama: u.seo_aciklama || u.kisa_aciklama || (u.aciklama || "").slice(0, 155),
      ogResim: g[0] || "",
      jsonld: [urunLd(u, ctx), breadcrumbLd(ctx, adimlar)].filter(Boolean),
      icerik,
    }, ctx);
  }

  function listeSayfasi(ctx, o) {
    const kok = "../../";
    const adimlar = [["Ana sayfa", ""], [o.ad, o.yol]];
    const icerik = `
<div class="kap">
  ${breadcrumbHtml(kok, adimlar)}
  <h1>${esc(o.h1)}</h1>
  <p class="alt-baslik">${esc(o.giris)}</p>
  ${izgara(o.urunler, kok, ctx)}
  <p class="kucuk">Aradığın parça burada yok mu? <button type="button" class="bag-btn" data-istek-ac>Fotoğrafını gönder</button>, inceleyip fiyat verelim.</p>
</div>`;
    return sayfa({
      kok, yol: o.yol, tip: o.tip, baslik: o.baslik, aciklama: o.giris,
      ogResim: (o.urunler[0] && o.urunler[0].gorseller && o.urunler[0].gorseller[0]) || "",
      jsonld: [breadcrumbLd(ctx, adimlar)].filter(Boolean), icerik,
    }, ctx);
  }

  /* --- yasal / bilgi sayfaları (taslak: avukat kontrolü önerilir) --- */
  function doldur(v, etiket) {
    return v ? esc(v) : `<mark class="doldur">[${esc(etiket)} — yonetim.html › Ayarlar'dan doldurun]</mark>`;
  }
  function bilgiSayfasi(ctx, yol, baslik, govde, aciklama) {
    const kok = "../";
    const adimlar = [["Ana sayfa", ""], [baslik, yol]];
    return sayfa({
      kok, yol, tip: "bilgi", baslik, aciklama: aciklama || baslik,
      jsonld: [breadcrumbLd(ctx, adimlar)].filter(Boolean),
      icerik: `<div class="kap metin">${breadcrumbHtml(kok, adimlar)}<h1>${esc(baslik)}</h1>${govde}</div>`,
    }, ctx);
  }
  function saticiBlok(a) {
    return `<ul>
<li>Unvan / Ad Soyad: ${doldur(a.firma_unvan, "Firma unvanı")}</li>
<li>Adres: ${doldur(a.firma_adres, "Adres")}</li>
<li>Vergi dairesi / no: ${doldur(a.vergi_no, "Vergi bilgisi")}</li>
${a.mersis_no ? `<li>MERSİS no: ${esc(a.mersis_no)}</li>` : ""}
<li>Telefon: ${doldur(a.telefon, "Telefon")}</li>
<li>E-posta: ${doldur(a.eposta, "E-posta")}</li>
${a.etbis_url ? `<li>ETBİS kaydı: <a href="${esc(a.etbis_url)}" target="_blank" rel="noopener">Doğrula</a></li>` : ""}
</ul>`;
  }
  function yasalSayfalar(ctx) {
    const a = ctx.ayarlar, gun = Number(a.iade_gun) || 14;
    const not = `<p class="uyari kucuk">Bu metin genel bir taslaktır; yayına almadan önce bir hukukçuya kontrol ettirmeniz önerilir.</p>`;
    const s = {};
    s["iletisim/index.html"] = bilgiSayfasi(ctx, "iletisim/", "İletişim", `
<p>Sipariş, uyumluluk veya özel parça istekleri için en hızlı yol WhatsApp'tır.</p>
<p><a class="btn btn-wa" href="${esc(waLink(a, "Merhaba, bilgi almak istiyorum."))}" target="_blank" rel="noopener" data-olay="whatsapp_tikla" data-olay-yer="iletisim">${ikonlar().wa}<span>WhatsApp'tan yaz</span></a></p>
<h2>Satıcı bilgileri</h2>${saticiBlok(a)}`, "İletişim ve satıcı bilgileri");
    s["hakkimizda/index.html"] = bilgiSayfasi(ctx, "hakkimizda/", "Hakkımızda", `
${a.hakkimizda ? paragraflar(a.hakkimizda) : `<p>${esc(a.site_adi)}, bulunması zor ya da üretimden kalkmış araç plastik parçalarını 3D modelleme ve 3D baskı ile yeniden üretir. Her parçayı gerçek örneğinden ölçer, kullanım yerine uygun malzemeyle basar ve göndermeden önce kontrol ederiz.</p>`}
<p>Ürünlerimiz orijinal yedek parça değildir; uyumlu muadil parçalardır.</p>`);
    s["sss/index.html"] = bilgiSayfasi(ctx, "sss/", "Sık sorulan sorular", `
<details open><summary>Parçalar orijinal mi?</summary><p>Hayır. Parçalarımız orijinal parça kumpasla ölçülüp modellenerek üretilen, listelenen araçlarla uyumlu muadil parçalardır.</p></details>
${a.renk_notu ? `<details><summary>Parçalar hangi renkte gönderiliyor?</summary><p>${esc(a.renk_notu)}</p></details>` : ""}
<details><summary>Aradığım parça listede yok, ne yapmalıyım?</summary><p>Sağ alttaki “Parçanı bulamadın mı?” düğmesinden aracınızı, parça adını ve fotoğrafını gönderin. Üretilebilirliğini ve fiyatını WhatsApp'tan bildiririz.</p></details>
<details><summary>Hangi malzemeyi kullanıyorsunuz?</summary><p>Parçanın kullanım yerine göre seçiyoruz; her ürünün malzemesi ürün sayfasındaki “Teknik bilgiler” bölümünde yazar.</p></details>
<details><summary>Ödeme nasıl yapılıyor?</summary><p>“Satın al” düğmesi sizi Shopier'in güvenli ödeme sayfasına götürür; kartla ödeme orada yapılır.</p></details>
<details><summary>Ne zaman kargolanır?</summary><p>Stoktaki ürünler ve siparişe üretilen ürünler için süre, ürün sayfasında “Kargoya veriliş” satırında yazar.</p></details>
<details><summary>İade edebilir miyim?</summary><p>Koşullar için <a href="../iade/">iade ve değişim</a> sayfasına bakın.</p></details>`);
    s["iade/index.html"] = bilgiSayfasi(ctx, "iade/", "İade ve değişim", `${not}
<p>Teslim aldığınız ürünü, teslim tarihinden itibaren <strong>${gun} gün</strong> içinde gerekçe göstermeden iade edebilirsiniz (cayma hakkı).</p>
<ul>
<li>İade talebinizi WhatsApp veya e-posta ile sipariş numaranızla bildirin.</li>
<li>Ürün kullanılmamış ve montajı yapılmamış olmalıdır.</li>
<li>İade kargo ücreti: ${a.iade_kargo_alici ? "alıcıya aittir." : "tarafımızca karşılanır."}</li>
<li>Ücret iadesi, ürün bize ulaştıktan sonra yasal süre içinde ödeme yaptığınız yönteme yapılır.</li>
<li><strong>Kişiye özel üretilen</strong> (fotoğraf/örnek üzerinden size özel ölçülendirilen) ürünlerde cayma hakkı mevzuat gereği kullanılamayabilir; bu durum sipariş öncesinde ayrıca bildirilir.</li>
<li>Üretim hatası olan ürünler ücretsiz değiştirilir veya bedeli iade edilir.</li>
</ul>
<h2>Satıcı bilgileri</h2>${saticiBlok(a)}`, "İade, cayma hakkı ve değişim koşulları");
    s["mesafeli-satis/index.html"] = bilgiSayfasi(ctx, "mesafeli-satis/", "Mesafeli satış sözleşmesi", `${not}
<h2>1. Taraflar</h2><p><strong>Satıcı:</strong></p>${saticiBlok(a)}
<p><strong>Alıcı:</strong> Shopier ödeme sayfasında adı, adresi ve iletişim bilgileri girilen kişi.</p>
<h2>2. Konu</h2><p>Bu sözleşme, alıcının sitede nitelikleri ve satış fiyatı belirtilen ürünü Shopier ödeme altyapısı üzerinden satın almasına ilişkin tarafların hak ve yükümlülüklerini, 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği hükümlerine göre düzenler.</p>
<h2>3. Ürün ve fiyat</h2><p>Ürünün adı, özellikleri, uyumlu araçları, vergiler dahil satış fiyatı ve teslim süresi ürün sayfasında ve ödeme sayfasında belirtildiği gibidir. Ürünler orijinal yedek parça değildir; uyumlu muadil parçalardır.${a.renk_notu ? " " + esc(a.renk_notu) : ""}</p>
<h2>4. Teslimat</h2><p>Ürün, ürün sayfasında belirtilen süre içinde kargoya verilir; yasal azami süre 30 gündür. ${a.kargo_bilgi ? esc(a.kargo_bilgi) : ""}</p>
<h2>5. Cayma hakkı</h2><p>Alıcı, teslimden itibaren ${gun} gün içinde gerekçe göstermeksizin cayma hakkına sahiptir. Ayrıntılar <a href="../iade/">iade ve değişim</a> sayfasındadır. Alıcının istekleri veya kişisel ihtiyaçları doğrultusunda hazırlanan ürünlerde cayma hakkı, yönetmelikte sayılan istisnalar kapsamında kullanılamayabilir.</p>
<h2>6. Uyuşmazlık</h2><p>Uyuşmazlıklarda, Ticaret Bakanlığınca ilan edilen parasal sınırlar dahilinde tüketicinin yerleşim yerindeki Tüketici Hakem Heyetleri, aşan durumlarda Tüketici Mahkemeleri yetkilidir.</p>`, "Mesafeli satış sözleşmesi");
    s["kvkk/index.html"] = bilgiSayfasi(ctx, "kvkk/", "KVKK aydınlatma metni", `${not}
<p>6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında veri sorumlusu ${doldur(a.firma_unvan, "Firma unvanı")} olarak, kişisel verilerinizi aşağıda açıklanan şekilde işliyoruz.</p>
<h2>İşlenen veriler ve amaçlar</h2>
<ul>
<li><strong>WhatsApp/e-posta ile ilettiğiniz bilgiler</strong> (ad, telefon, araç bilgisi, parça fotoğrafı): parça isteğinizi yanıtlamak ve sipariş sürecini yürütmek için; sözleşmenin kurulması ve ifası hukuki sebebine dayanarak.</li>
<li><strong>Sipariş ve ödeme bilgileri</strong>: ödeme Shopier üzerinde alınır; kart bilgileriniz bize iletilmez. Sipariş, teslimat ve fatura bilgileri yasal yükümlülükler kapsamında saklanır.</li>
<li><strong>Analitik veriler</strong>: yalnızca açık rızanız varsa Google Analytics ile toplanır (bkz. <a href="../cerez/">çerez politikası</a>).</li>
</ul>
<h2>Aktarım</h2><p>Veriler; ödeme için Shopier'e, teslimat için kargo şirketine, rıza vermeniz halinde analitik için Google'a (yurt dışı aktarım) aktarılabilir.</p>
<h2>Haklarınız</h2><p>KVKK m.11 kapsamındaki haklarınız için ${doldur(a.eposta, "E-posta")} adresine başvurabilirsiniz.</p>`, "Kişisel verilerin işlenmesine ilişkin aydınlatma metni");
    s["cerez/index.html"] = bilgiSayfasi(ctx, "cerez/", "Çerez politikası", `${not}
<p>Sitemiz, zorunlu olanlar dışında hiçbir çerezi izniniz olmadan kullanmaz.</p>
<div class="tablo-kap"><table><thead><tr><th>Ad</th><th>Tür</th><th>Amaç</th><th>Süre</th></tr></thead><tbody>
<tr><td>cerez_tercihi (tarayıcı deposu)</td><td>Zorunlu</td><td>Çerez seçiminizi hatırlamak</td><td>Siz silene kadar</td></tr>
<tr><td>garaj, tema (tarayıcı deposu)</td><td>İşlevsel</td><td>Seçtiğiniz aracı ve tema tercihinizi hatırlamak; sunucuya gönderilmez</td><td>Siz silene kadar</td></tr>
${a.ga_id ? `<tr><td>_ga, _ga_*</td><td>Analitik (rızaya bağlı)</td><td>Google Analytics ile ziyaret istatistikleri</td><td>Google'ın belirlediği süre</td></tr>` : ""}
</tbody></table></div>
${a.ga_id ? `<p><button type="button" class="btn btn-ikincil" data-cerez-tercih>Çerez tercihlerimi değiştir</button></p>` : ""}`, "Çerez politikası");
    return s;
  }

  function sayfa404(ctx) {
    // 404 sayfası farklı derinliklerde açılabileceği için kök belirtilmez: site.js mutlak kök tahmini yapar
    const a = ctx.ayarlar;
    const kok = sonEgik(a.site_url) ? new URL(sonEgik(a.site_url)).pathname : "/";
    return sayfa({
      kok, yol: "404.html", tip: "bulunamadi", noindex: true, baslik: "Sayfa bulunamadı",
      icerik: `<div class="kap metin"><h1>Sayfa bulunamadı</h1><p>Aradığınız sayfa kaldırılmış ya da adresi değişmiş olabilir.</p>
<p><a class="btn" href="${kok}">Ana sayfaya dön</a> <button type="button" class="btn btn-ikincil" data-istek-ac>Parça isteği gönder</button></p></div>`,
    }, ctx);
  }

  /* ---------------- ana üretim ---------------- */
  function uret(veri) {
    const ayarlar = Object.assign({
      site_adi: "Parça Atölyesi", slogan: "Aracına uygun 3D baskı yedek parça", site_url: "",
      indekslensin: false, whatsapp: "", iade_gun: 14,
    }, veri.ayarlar || {});
    if (ayarlar.renk_notu == null) ayarlar.renk_notu = RENK_NOTU;
    const tarih = veri.tarih || new Date().toISOString().slice(0, 10);
    const uyarilar = [];
    const urunler = (veri.urunler || []).filter((u) => u && u.id && u.slug && !u.taslak);
    (veri.urunler || []).forEach((u) => {
      const d = dogrula(u, veri.urunler);
      d.hata.forEach((h) => uyarilar.push({ tur: "hata", urun: u.id, mesaj: h }));
      d.uyari.forEach((h) => uyarilar.push({ tur: "uyari", urun: u.id, mesaj: h }));
    });
    if (!waNo(ayarlar.whatsapp)) uyarilar.push({ tur: "hata", urun: "-", mesaj: "Ayarlar: WhatsApp numarası boş" });
    if (!ayarlar.site_url) uyarilar.push({ tur: "uyari", urun: "-", mesaj: "Ayarlar: site_url boş — canonical, sitemap ve Google ürün verisi (JSON-LD) üretilmedi" });
    if (ayarlar.indekslensin && !ayarlar.site_url) uyarilar.push({ tur: "hata", urun: "-", mesaj: "İndeksleme açık ama site_url boş" });
    ["firma_unvan", "firma_adres", "telefon", "eposta", "vergi_no"].forEach((k) => {
      if (!ayarlar[k]) uyarilar.push({ tur: "uyari", urun: "-", mesaj: "Ayarlar: " + k + " boş — yasal sayfalarda [doldurun] işareti görünür" });
    });

    // sıralama: önce elle verilen sıra, sonra güncelleme tarihi
    urunler.sort((x, y) => (Number(x.sira) || 9999) - (Number(y.sira) || 9999) || String(y.guncelleme || "").localeCompare(String(x.guncelleme || "")));

    const kategoriler = Array.from(new Set(urunler.map((u) => u.kategori).filter(Boolean))).sort((x, y) => x.localeCompare(y, "tr"));
    const aracMap = new Map();
    urunler.forEach((u) => (u.uyumlu || []).forEach((x) => {
      if (!x.marka || !x.model) return;
      const ad = aracAdi(x), sl = slugla(ad);
      if (!aracMap.has(sl)) aracMap.set(sl, { slug: sl, ad, marka: x.marka, model: x.model, urunler: [] });
      const kayit = aracMap.get(sl);
      if (!kayit.urunler.includes(u)) kayit.urunler.push(u);
    }));
    const araclarListesi = Array.from(aracMap.values()).map((x) => ({ slug: x.slug, ad: x.ad, adet: x.urunler.length }))
      .sort((x, y) => x.ad.localeCompare(y.ad, "tr"));

    const ctx = { ayarlar, urunler, kategoriler, araclarListesi, yil: tarih.slice(0, 4), surum: veri.surum || (tarih.replace(/-/g, "") + "-" + urunler.length) };
    const dosyalar = {};

    dosyalar["index.html"] = anaSayfa(ctx);
    urunler.forEach((u) => { dosyalar["parca/" + u.slug + "/index.html"] = urunSayfasi(u, ctx); });
    aracMap.forEach((x) => {
      dosyalar["arac/" + x.slug + "/index.html"] = listeSayfasi(ctx, {
        tip: "arac", yol: "arac/" + x.slug + "/", ad: x.ad,
        h1: x.ad + " uyumlu yedek parçalar",
        baslik: x.ad + " uyumlu 3D baskı yedek parçalar",
        giris: x.ad + " ile uyumlu, 3D modelleme ve 3D baskı ile üretilen " + x.urunler.length + " parça.",
        urunler: x.urunler,
      });
    });
    kategoriler.forEach((k) => {
      const l = urunler.filter((u) => u.kategori === k);
      dosyalar["kategori/" + slugla(k) + "/index.html"] = listeSayfasi(ctx, {
        tip: "kategori", yol: "kategori/" + slugla(k) + "/", ad: k,
        h1: k, baslik: k + " — 3D baskı araç parçaları",
        giris: k + " kategorisinde " + l.length + " uyumlu parça.",
        urunler: l,
      });
    });
    Object.assign(dosyalar, yasalSayfalar(ctx));
    dosyalar["404.html"] = sayfa404(ctx);

    // ziyaretçi tarafı arama/filtre verisi (kompakt)
    const marka = new Map();
    (veri.araclar || []).forEach((m) => { if (m && m.marka) marka.set(m.marka, new Set(m.modeller || [])); });
    urunler.forEach((u) => (u.uyumlu || []).forEach((x) => {
      if (!x.marka || !x.model) return;
      if (!marka.has(x.marka)) marka.set(x.marka, new Set());
      marka.get(x.marka).add(x.model);
    }));
    dosyalar["data/katalog.json"] = JSON.stringify({
      surum: ctx.surum,
      urunler: urunler.map((u) => ({
        id: u.id, s: u.slug, b: u.baslik, k: u.kategori || "", f: Number(u.fiyat) || 0, st: u.stok,
        m: u.malzeme || "", g: (u.gorseller || [])[0] || "", t: u.guncelleme || "",
        o: (u.oem_no || []).join(" "), e: (u.etiketler || []).join(" "),
        u: (u.uyumlu || []).filter((x) => x.marka && x.model).map((x) => [x.marka, x.model, Number(x.yil_bas) || 0, Number(x.yil_bit) || 0]),
      })),
      araclar: Array.from(marka.entries()).map(([m, set]) => ({ marka: m, modeller: Array.from(set).sort((x, y) => x.localeCompare(y, "tr")) }))
        .sort((x, y) => x.marka.localeCompare(y.marka, "tr")),
      arac_sayfalari: araclarListesi.map((x) => x.slug),
    });

    const site = sonEgik(ayarlar.site_url);
    dosyalar["robots.txt"] = "User-agent: *\nDisallow: /yonetim.html\nDisallow: /assets/uretici.js\n" + (site ? "\nSitemap: " + site + "sitemap.xml\n" : "");
    if (site) {
      const yollar = [["", tarih]].concat(
        urunler.map((u) => ["parca/" + u.slug + "/", (u.guncelleme || tarih).slice(0, 10)]),
        Array.from(aracMap.values()).map((x) => ["arac/" + x.slug + "/", tarih]),
        kategoriler.map((k) => ["kategori/" + slugla(k) + "/", tarih]),
        ["iletisim/", "hakkimizda/", "sss/", "iade/", "mesafeli-satis/", "kvkk/", "cerez/"].map((y) => [y, tarih])
      );
      dosyalar["sitemap.xml"] = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        yollar.map((y) => "  <url><loc>" + esc(site + y[0]) + "</loc><lastmod>" + y[1] + "</lastmod></url>").join("\n") + "\n</urlset>\n";
    }
    dosyalar["site.webmanifest"] = JSON.stringify({
      name: ayarlar.site_adi, short_name: ayarlar.site_adi.slice(0, 12), lang: "tr", start_url: "./", scope: "./",
      display: "standalone", background_color: "#ffffff", theme_color: "#0f766e",
      icons: [{ src: "assets/ikon-192.png", sizes: "192x192", type: "image/png" }, { src: "assets/ikon-512.png", sizes: "512x512", type: "image/png" }],
    }, null, 2);
    return { dosyalar, uyarilar, ozet: { urun: urunler.length, arac: aracMap.size, kategori: kategoriler.length, dosya: Object.keys(dosyalar).length } };
  }

  return { uret, dogrula, urunSablonu, claudeTalimati, slugla, sadelestir, esc, tl, waLink, waNo, yilMetni, aracAdi, STOK, MALZEMELER, RENK_NOTU };
});
