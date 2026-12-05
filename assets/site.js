// site.js — ziyaretçi tarafı (ES modülü). Ürün listesi HTML'de hazır gelir; bu dosya yalnız etkileşim ekler.
import Fuse from "./fuse.min.mjs";

const AYAR = JSON.parse(document.getElementById("site-ayar").textContent);
const KOK = AYAR.kok || "";

/* ---------- yardımcılar ---------- */
const $ = (s, k = document) => k.querySelector(s);
const $$ = (s, k = document) => Array.from(k.querySelectorAll(s));
const TR = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u", "â": "a", "î": "i", "û": "u" };
const sade = (s) => String(s ?? "").toLocaleLowerCase("tr").replace(/[çğıöşüâîû]/g, (h) => TR[h]).normalize("NFKD").replace(/[̀-ͯ]/g, "");
const alnum = (s) => sade(s).replace(/[^a-z0-9]/g, "");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tl = (n) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);
const depo = {
  al(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  yaz(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* gizli sekme vb. */ } },
  sil(k) { try { localStorage.removeItem(k); } catch { /* yok say */ } },
};
// Her WhatsApp mesajının sonuna, mesajın gönderildiği sayfanın adresi eklenir
const sayfaAdresi = () => location.origin + location.pathname + location.search;
const sayfaEki = (mesaj) => (mesaj ? mesaj.trim() + "\n\n" : "") + "Sayfa: " + sayfaAdresi();
const waLink = (mesaj) => "https://wa.me/" + AYAR.whatsapp + "?text=" + encodeURIComponent(sayfaEki(mesaj));
function waSayfaEkle(a) {
  // HTML'de hazır gelen wa.me bağlantıları: tıklama anında sayfa adresini ekle (bir kez)
  try {
    const u = new URL(a.href);
    const metin = u.searchParams.get("text") || "";
    if (metin.includes(sayfaAdresi())) return;
    a.href = "https://wa.me" + u.pathname + "?text=" + encodeURIComponent(sayfaEki(metin));
  } catch { /* geçersiz bağlantı: dokunma */ }
}
function bildir(metin) {
  const d = document.createElement("div");
  d.className = "bildirim"; d.setAttribute("role", "status"); d.textContent = metin;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 2600);
}

/* ---------- çerez onayı + GA4 (rıza yoksa hiçbir Google kodu yüklenmez) ---------- */
let analitikAcik = false;
function gaYukle() {
  if (!AYAR.ga_id || window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" });
  window.gtag("consent", "update", { analytics_storage: "granted" });
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(AYAR.ga_id);
  document.head.appendChild(s);
  window.gtag("js", new Date());
  window.gtag("config", AYAR.ga_id);
  analitikAcik = true;
}
function olay(ad, param = {}) {
  if (analitikAcik && window.gtag) window.gtag("event", ad, param);
}
function cerezKur() {
  const bant = $("#cerez-bandi");
  if (!AYAR.ga_id || !bant) return;
  const tercih = depo.al("cerez_tercihi");
  if (tercih && tercih.analitik) gaYukle();
  if (!tercih) bant.hidden = false;
  const kaydet = (analitik) => {
    const onceki = depo.al("cerez_tercihi");
    depo.yaz("cerez_tercihi", { analitik, t: new Date().toISOString() });
    bant.hidden = true;
    if (analitik) gaYukle();
    else if (onceki && onceki.analitik) {
      // rıza geri çekildi: GA çerezlerini sil, sayfayı yenile
      document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter((n) => /^_ga/.test(n))
        .forEach((n) => { document.cookie = n + "=; Max-Age=0; path=/; domain=" + location.hostname.replace(/^www\./, ".") ; document.cookie = n + "=; Max-Age=0; path=/"; });
      location.reload();
    }
  };
  bant.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cerez]");
    if (!b) return;
    const t = b.dataset.cerez;
    if (t === "kabul") kaydet(true);
    else if (t === "red") kaydet(false);
    else if (t === "tercih") $(".cerez-tercih", bant).hidden = false;
    else if (t === "kaydet") kaydet($('input[name="analitik"]', bant).checked);
  });
  $$("[data-cerez-tercih]").forEach((b) => b.addEventListener("click", () => {
    const t = depo.al("cerez_tercihi");
    $('input[name="analitik"]', bant).checked = !!(t && t.analitik);
    $(".cerez-tercih", bant).hidden = false;
    bant.hidden = false;
  }));
}

/* ---------- katalog (arama/filtre verisi) ---------- */
let katalogSoz = null;
function katalog() {
  if (!katalogSoz) {
    katalogSoz = fetch(KOK + "data/katalog.json", { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error("katalog " + r.status);
      return r.json();
    }).then((k) => {
      k.harita = new Map(k.urunler.map((u) => [u.id, u]));
      k.fuse = new Fuse(k.urunler.map((u) => ({
        id: u.id, ad: sade(u.b), oem: alnum(u.o) + " " + sade(u.o), etk: sade(u.e + " " + u.k + " " + u.m),
        arac: sade(u.u.map((x) => x[0] + " " + x[1]).join(" | ")),
      })), {
        keys: [{ name: "ad", weight: 3 }, { name: "arac", weight: 2 }, { name: "oem", weight: 2 }, { name: "etk", weight: 1 }],
        threshold: 0.3, ignoreLocation: true, includeScore: true, minMatchCharLength: 2,
      });
      const araclar = [];
      k.araclar.forEach((m) => m.modeller.forEach((mo) => araclar.push({ marka: m.marka, model: mo, ad: m.marka + " " + mo, sade: sade(m.marka + " " + mo) })));
      k.aracListe = araclar;
      return k;
    });
  }
  return katalogSoz;
}

// Çok kelimeli arama: her kelime ayrı bulanık aranır, sonuçların kesişimi alınır (VE mantığı)
function urunAra(k, q) {
  const kelimeler = sade(q).split(/\s+/).filter((x) => x.length >= 2);
  let ids = null;
  const puan = new Map();
  for (const t of kelimeler) {
    const r = k.fuse.search(t);
    const s = new Set(r.map((x) => x.item.id));
    r.forEach((x) => puan.set(x.item.id, (puan.get(x.item.id) || 0) + x.score));
    ids = ids ? new Set([...ids].filter((i) => s.has(i))) : s;
  }
  return [...(ids || [])].sort((a, b) => puan.get(a) - puan.get(b));
}

/* ---------- garaj (seçili araç) ---------- */
let garaj = depo.al("garaj");
function uyumlu(liste, g = garaj) {
  if (!g || !g.marka || !g.model) return null;
  const m = sade(g.marka), o = sade(g.model), y = Number(g.yil) || 0;
  let modelVar = false;
  for (const x of liste) {
    const xm = sade(x[0] ?? x.m), xo = sade(x[1] ?? x.o);
    const b = Number(x[2] ?? x.b) || 0, s = Number(x[3] ?? x.s) || 0;
    // ham veri sadeleştirilmiş de olabilir
    if ((xm === m || sade(xm) === m) && (xo === o || sade(xo) === o)) {
      modelVar = true;
      if (!y || ((!b || y >= b) && (!s || y <= s))) return "evet";
    }
  }
  return modelVar ? "yil" : "hayir";
}
function garajMetni(g = garaj) { return g ? [g.marka, g.model, g.yil].filter(Boolean).join(" ") : ""; }
function garajKaydet(g) {
  garaj = g && g.marka && g.model ? g : null;
  if (garaj) depo.yaz("garaj", garaj); else depo.sil("garaj");
  garajGuncelle();
  if (garaj) olay("arac_secildi", { marka: garaj.marka, model: garaj.model, yil: garaj.yil || "" });
}
async function garajGuncelle() {
  $$("[data-garaj-ac]").forEach((b) => {
    b.hidden = !garaj;
    const s = $("[data-garaj-metin]", b);
    if (s) s.textContent = garaj ? garajMetni() : "Aracım";
  });
  // ürün sayfası uyum kutusu
  const kutu = $("[data-uyum-kutu]");
  if (kutu) {
    const liste = JSON.parse(kutu.dataset.uyum || "[]");
    const p = $("[data-uyum-metin]", kutu);
    kutu.classList.remove("uyumlu", "uyumsuz");
    const sonuc = uyumlu(liste);
    if (!garaj) p.textContent = liste.length ? "Aracınızla uyumunu görmek için aracınızı seçin." : "Uyumlu araç bilgisi için bize yazın.";
    else if (sonuc === "evet") { kutu.classList.add("uyumlu"); p.textContent = "✓ " + garajMetni() + " ile uyumlu."; }
    else {
      kutu.classList.add("uyumsuz");
      p.innerHTML = (sonuc === "yil" ? "⚠ " + esc(garaj.marka + " " + garaj.model) + " için yıl aralığı farklı; tabloyu kontrol edin." : "⚠ Bu parça " + esc(garajMetni()) + " için listede yok.")
        + ' <a href="' + esc(waLink("Merhaba, \"" + document.title + "\" " + garajMetni() + " aracıma uyar mı?")) + '" target="_blank" rel="noopener" data-olay="whatsapp_tikla" data-olay-yer="uyum-sor">Uyar mı diye sorun →</a>';
    }
  }
  // kart rozetleri + filtre
  if ($(".kart")) {
    let k = null;
    try { k = await katalog(); } catch { return; }
    $$(".kart").forEach((el) => {
      const u = k.harita.get(el.dataset.id);
      const r = $(".rozet-uyum", el);
      if (r) r.hidden = !(u && uyumlu(u.u) === "evet");
    });
    filtreUygula();
  }
}
async function garajPenceresi() {
  const dlg = $("#garaj-pencere");
  if (!dlg) return;
  const form = $("#garaj-form");
  const sMarka = form.elements.marka, sModel = form.elements.model, sYil = form.elements.yil;
  let k;
  try { k = await katalog(); } catch { bildir("Araç listesi yüklenemedi"); return; }
  if (!sMarka.dataset.dolu) {
    sMarka.insertAdjacentHTML("beforeend", k.araclar.map((m) => `<option>${esc(m.marka)}</option>`).join(""));
    const buYil = new Date().getFullYear() + 1;
    let yillar = "";
    for (let y = buYil; y >= 1975; y--) yillar += `<option>${y}</option>`;
    sYil.insertAdjacentHTML("beforeend", yillar);
    sMarka.dataset.dolu = "1";
    sMarka.addEventListener("change", () => modelDoldur());
  }
  function modelDoldur(secili) {
    const m = k.araclar.find((x) => x.marka === sMarka.value);
    sModel.innerHTML = '<option value="">' + (m ? "Model seçin" : "Önce marka seçin") + "</option>" + (m ? m.modeller.map((x) => `<option>${esc(x)}</option>`).join("") : "");
    sModel.disabled = !m;
    if (secili) sModel.value = secili;
  }
  sMarka.value = garaj?.marka || "";
  modelDoldur(garaj?.model);
  sYil.value = garaj?.yil || "";
  dlg.showModal();
}

/* ---------- filtre / sıralama (yalnız ana sayfa) ---------- */
const durum = { kategori: "", stok: "", malzeme: "", sira: "", aramaIds: null, aramaMetni: "", yalnizUyumlu: true };
let filtreKatalog = null;
async function filtreUygula() {
  const izg = $("[data-izgara]");
  if (!izg || !$("[data-filtre]")) return;
  if (!filtreKatalog) { try { filtreKatalog = await katalog(); } catch { return; } }
  const k = filtreKatalog;
  const kartlar = $$(".kart", izg);
  const gf = $("[data-garaj-filtre]");
  if (gf) {
    gf.hidden = !garaj;
    if (garaj) $("[data-garaj-filtre-metin]", gf).textContent = "Aracın: " + garajMetni();
  }
  const gorunen = [];
  kartlar.forEach((el) => {
    const u = k.harita.get(el.dataset.id);
    let goster = !!u;
    if (u) {
      if (durum.kategori && u.k !== durum.kategori) goster = false;
      if (durum.stok && u.st !== durum.stok) goster = false;
      if (durum.malzeme && u.m !== durum.malzeme) goster = false;
      if (durum.aramaIds && !durum.aramaIds.has(u.id)) goster = false;
      if (garaj && durum.yalnizUyumlu && uyumlu(u.u) !== "evet") goster = false;
    }
    el.hidden = !goster;
    if (goster) gorunen.push([el, u]);
  });
  const ilkSira = new Map(kartlar.map((el, i) => [el, i]));
  const sirala = {
    "fiyat-artan": (a, b) => a[1].f - b[1].f,
    "fiyat-azalan": (a, b) => b[1].f - a[1].f,
    "yeni": (a, b) => String(b[1].t).localeCompare(String(a[1].t)),
  }[durum.sira] || (durum.aramaIds ? (a, b) => durum.aramaSira.get(a[1].id) - durum.aramaSira.get(b[1].id) : (a, b) => ilkSira.get(a[0]) - ilkSira.get(b[0]));
  gorunen.sort(sirala).forEach(([el]) => izg.appendChild(el));
  kartlar.filter((el) => el.hidden).forEach((el) => izg.appendChild(el));
  const bos = $("[data-izgara-bos]");
  if (bos) bos.hidden = gorunen.length > 0;
  const etiket = $("[data-arama-etiket]");
  if (etiket) etiket.hidden = !durum.aramaIds;
}
function filtreKur() {
  const f = $("[data-filtre]");
  if (!f) return;
  const p = new URLSearchParams(location.search);
  if (p.get("kategori")) durum.kategori = p.get("kategori");
  $$(".cip[data-kategori]", f).forEach((c) => {
    c.classList.toggle("etkin", c.dataset.kategori === durum.kategori);
    c.addEventListener("click", (e) => {
      e.preventDefault();
      durum.kategori = c.dataset.kategori;
      $$(".cip[data-kategori]", f).forEach((x) => x.classList.toggle("etkin", x === c));
      const u = new URL(location.href);
      if (durum.kategori) u.searchParams.set("kategori", durum.kategori); else u.searchParams.delete("kategori");
      history.replaceState(null, "", u);
      filtreUygula();
    });
  });
  const bag = (sec, alan) => { const s = $(sec, f); if (s) s.addEventListener("change", () => { durum[alan] = s.value; filtreUygula(); }); };
  bag("[data-f-stok]", "stok"); bag("[data-f-malzeme]", "malzeme"); bag("[data-f-sira]", "sira");
  const yu = $("[data-yalniz-uyumlu]");
  if (yu) yu.addEventListener("change", () => { durum.yalnizUyumlu = yu.checked; filtreUygula(); });
  // arama etiketi
  f.insertAdjacentHTML("afterend", '<p class="garaj-filtre" data-arama-etiket hidden><span data-arama-etiket-metin></span><button type="button" class="bag-btn" data-arama-temizle>Aramayı temizle ✕</button></p>');
  $("[data-arama-temizle]").addEventListener("click", () => { durum.aramaIds = null; durum.aramaMetni = ""; const i = $("#ara"); if (i) i.value = ""; filtreUygula(); });
  filtreUygula();
}

/* ---------- arama kutusu (combobox) ---------- */
function aramaKur() {
  const girdi = $("#ara"), liste = $("#ara-oneri");
  if (!girdi || !liste) return;
  let ogeler = [], secili = -1, zaman = null;
  const kapat = () => { liste.hidden = true; girdi.setAttribute("aria-expanded", "false"); secili = -1; girdi.removeAttribute("aria-activedescendant"); };
  const vurgula = (metin, q) => {
    const t = sade(metin), i = q ? t.indexOf(q) : -1;
    if (i < 0) return esc(metin);
    return esc(metin.slice(0, i)) + "<mark>" + esc(metin.slice(i, i + q.length)) + "</mark>" + esc(metin.slice(i + q.length));
  };
  async function oner() {
    const q = sade(girdi.value.trim());
    if (q.length < 2) { kapat(); return; }
    let k; try { k = await katalog(); } catch { return; }
    const parcalar = q.split(/\s+/).filter(Boolean);
    const araclar = k.aracListe.filter((a) => parcalar.every((p) => a.sade.includes(p))).slice(0, 5);
    const sonuc = urunAra(k, q).slice(0, 6).map((id) => k.harita.get(id)).filter(Boolean);
    ogeler = [];
    let html = "";
    if (araclar.length) {
      html += '<li class="grup" role="presentation">Araçlar</li>';
      araclar.forEach((a) => { ogeler.push({ tur: "arac", a }); html += `<li role="option" id="oneri-${ogeler.length - 1}" data-i="${ogeler.length - 1}">🚗 ${vurgula(a.ad, q)}</li>`; });
    }
    if (sonuc.length) {
      html += '<li class="grup" role="presentation">Parçalar</li>';
      sonuc.forEach((u) => { ogeler.push({ tur: "urun", u }); html += `<li role="option" id="oneri-${ogeler.length - 1}" data-i="${ogeler.length - 1}">${u.g ? `<img src="${KOK + esc(u.g)}" alt="" loading="lazy">` : ""}<span>${vurgula(u.b, q)}</span><small>${tl(u.f)}</small></li>`; });
    }
    if (!ogeler.length) html = `<li class="grup" role="presentation">Sonuç yok</li><li role="option" id="oneri-0" data-i="0">📷 Parçanı bulamadın mı? Fotoğraf gönder</li>`, ogeler = [{ tur: "istek" }];
    liste.innerHTML = html;
    liste.hidden = false;
    girdi.setAttribute("aria-expanded", "true");
    secili = -1;
  }
  function sec(i) {
    const o = ogeler[i];
    if (!o) return;
    kapat();
    if (o.tur === "arac") {
      garajKaydet({ marka: o.a.marka, model: o.a.model, yil: "" });
      girdi.value = "";
      durum.aramaIds = null;
      bildir(o.a.ad + " seçildi. Yıl eklemek için üstteki araç düğmesine dokunun.");
      $("#parcalar")?.scrollIntoView({ block: "start" });
    } else if (o.tur === "urun") {
      location.href = KOK + "parca/" + o.u.s + "/";
    } else {
      istekAc();
    }
  }
  async function metinleAra() {
    const q = sade(girdi.value.trim());
    if (q.length < 2) return;
    const k = await katalog();
    const r = urunAra(k, q);
    durum.aramaIds = new Set(r);
    durum.aramaSira = new Map(r.map((id, i) => [id, i]));
    durum.aramaMetni = girdi.value.trim();
    const m = $("[data-arama-etiket-metin]");
    if (m) m.textContent = "“" + durum.aramaMetni + "” için " + r.length + " sonuç";
    olay("search", { search_term: durum.aramaMetni });
    filtreUygula();
    $("#parcalar")?.scrollIntoView({ block: "start" });
  }
  girdi.addEventListener("input", () => { clearTimeout(zaman); zaman = setTimeout(oner, 90); });
  girdi.addEventListener("focus", () => { katalog().catch(() => {}); if (girdi.value.trim().length >= 2) oner(); });
  girdi.addEventListener("keydown", (e) => {
    const n = ogeler.length;
    if (e.key === "ArrowDown" && !liste.hidden) { secili = (secili + 1) % n; e.preventDefault(); }
    else if (e.key === "ArrowUp" && !liste.hidden) { secili = (secili - 1 + n) % n; e.preventDefault(); }
    else if (e.key === "Enter") { e.preventDefault(); if (!liste.hidden && secili >= 0) sec(secili); else { kapat(); metinleAra(); } return; }
    else if (e.key === "Escape") { kapat(); return; }
    else return;
    $$('[role="option"]', liste).forEach((li) => li.setAttribute("aria-selected", String(Number(li.dataset.i) === secili)));
    girdi.setAttribute("aria-activedescendant", "oneri-" + secili);
    $("#oneri-" + secili)?.scrollIntoView({ block: "nearest" });
  });
  liste.addEventListener("mousedown", (e) => { const li = e.target.closest('[role="option"]'); if (li) { e.preventDefault(); sec(Number(li.dataset.i)); } });
  document.addEventListener("click", (e) => { if (!e.target.closest("[data-arama]")) kapat(); });
}

/* ---------- akıllı satın al ---------- */
// Uyum belliyse (seçili araç ✓) doğrudan Shopier; değilse uyum paneli açılır.
let katalogHazir = null;
let bekleyenSatis = null, aracaGecis = false;
function satinDurum(id) {
  const u = katalogHazir && katalogHazir.harita.get(id);
  if (!u) return "bilinmiyor";
  if (!u.u.length) return "liste-yok";
  if (!garaj) return "arac-yok";
  return uyumlu(u.u); // evet | yil | hayir
}
function yilYaz(b, s) { return b && s ? (b === s ? String(b) : b + "–" + s) : b ? b + "+" : s ? "–" + s : ""; }
// Aynı marka-model satırlarını (ör. sedan/hatchback) tek satırda, en geniş yıl aralığıyla göster
function aracOzet(liste) {
  const m = new Map();
  liste.forEach(([marka, model, b, s]) => {
    const k = marka + " " + model, o = m.get(k);
    if (!o) m.set(k, { b, s });
    else { o.b = o.b && b ? Math.min(o.b, b) : 0; o.s = o.s && s ? Math.max(o.s, s) : 0; }
  });
  return Array.from(m, ([k, v]) => k + (yilYaz(v.b, v.s) ? " (" + yilYaz(v.b, v.s) + ")" : "")).join(", ");
}
function satinPaneliAc(s) {
  const dlg = $("#satin-pencere");
  if (!dlg) { window.open(s.href, "_blank", "noopener"); return; }
  const durum = satinDurum(s.id);
  const u = katalogHazir && katalogHazir.harita.get(s.id);
  $("[data-sa-urun]", dlg).textContent = s.baslik + (s.fiyat ? " — " + tl(s.fiyat) : "");
  $("[data-sa-uyumlu]", dlg).textContent = u && u.u.length
    ? "Uyumlu araçlar: " + aracOzet(u.u)
    : "";
  const metin = {
    "evet": "✓ " + garajMetni() + " ile uyumlu.",
    "yil": "⚠ " + (garaj ? garaj.marka + " " + garaj.model : "") + " için yıl aralığı farklı. Emin değilseniz bize sorun.",
    "hayir": "⚠ Bu parça " + garajMetni() + " için listede yok. Uyar mı diye sorabilirsiniz.",
    "arac-yok": "Parçanın aracınıza uyduğundan emin olmak için aracınızı seçin ya da bize sorun.",
    "liste-yok": "Bu parçanın uyumlu araç listesi yok. Aracınıza uyup uymadığını WhatsApp'tan sorabilirsiniz.",
    "bilinmiyor": "Uyumdan emin değilseniz satın almadan önce bize sorun.",
  }[durum];
  const kutu = $("[data-sa-durum-kutu]", dlg);
  $("[data-sa-durum]", dlg).textContent = metin;
  kutu.classList.toggle("uyumlu", durum === "evet");
  kutu.classList.toggle("uyumsuz", durum === "yil" || durum === "hayir");
  kutu.classList.toggle("bilgi", !["evet", "yil", "hayir"].includes(durum));
  const bArac = $("[data-sa-arac]", dlg), bWa = $("[data-sa-wa]", dlg), bSh = $("[data-sa-shopier]", dlg);
  const aracli = garaj ? " Aracım: " + garajMetni() + "." : "";
  bWa.href = waLink("Merhaba, \"" + s.baslik + "\" (" + s.id + ") aracıma uyar mı?" + aracli);
  bWa.dataset.urun = s.id;
  bSh.href = s.href;
  bArac.textContent = garaj ? "Aracı değiştir" : "Aracını seç";
  bArac.hidden = durum === "liste-yok";
  if (durum === "evet") {
    bSh.className = "btn"; bSh.textContent = "✓ Uyumlu — Shopier'de satın al";
    bSh.style.order = "1"; bWa.style.order = "2"; bArac.style.order = "3"; bArac.className = "btn btn-ikincil"; bWa.className = "btn btn-ikincil";
  } else {
    bSh.className = "btn btn-ikincil"; bSh.textContent = "Yine de satın al →";
    bArac.className = "btn"; bWa.className = "btn btn-wa"; bArac.style.order = "1"; bWa.style.order = "2"; bSh.style.order = "3";
  }
  dlg.dataset.urun = s.id; dlg.dataset.durum = durum;
  dlg._satis = s;
  olay("satin_al_panel_ac", { urun_id: s.id, durum });
  if (!dlg.open) dlg.showModal();
}
function satinKur() {
  const dlg = $("#satin-pencere");
  if (!dlg) return;
  $("[data-sa-arac]", dlg).addEventListener("click", () => {
    bekleyenSatis = dlg._satis; aracaGecis = true;
    dlg.close();
    garajPenceresi();
  });
  $("[data-sa-shopier]", dlg).addEventListener("click", () => {
    const s = dlg._satis;
    olay("satin_al_tikla", { yer: "panel", urun_id: s.id, durum: dlg.dataset.durum, value: s.fiyat || undefined, currency: "TRY" });
    setTimeout(() => dlg.close(), 50);
  });
  dlg.addEventListener("close", () => { if (!aracaGecis) bekleyenSatis = null; aracaGecis = false; });
  const gd = $("#garaj-pencere");
  if (gd) gd.addEventListener("close", () => {
    if (!bekleyenSatis) return;
    const s = bekleyenSatis; bekleyenSatis = null;
    satinPaneliAc(s);
  });
}
function satinTikla(e, a) {
  const s = { id: a.dataset.urun, href: a.href, baslik: a.dataset.baslik || "", fiyat: Number(a.dataset.fiyat) || 0 };
  const durum = satinDurum(s.id);
  if (durum === "evet") {
    olay("satin_al_tikla", { yer: a.dataset.yer || "", urun_id: s.id, durum, value: s.fiyat || undefined, currency: "TRY" });
    return; // bağlantı normal açılır: doğrudan Shopier
  }
  e.preventDefault();
  satinPaneliAc(s);
}

/* ---------- parça isteği (WhatsApp) ---------- */
function istekAc() {
  const dlg = $("#istek-pencere");
  if (!dlg) return;
  const f = $("#istek-form");
  if (garaj && !f.elements.arac.value) { f.elements.arac.value = [garaj.marka, garaj.model].join(" "); f.elements.yil.value = garaj.yil || ""; }
  $("[data-istek-foto]", f).hidden = true;
  $("[data-istek-not]", f).textContent = "";
  dlg.showModal();
}
function istekKur() {
  const f = $("#istek-form");
  if (!f) return;
  f.addEventListener("submit", (e) => {
    const gonderen = e.submitter;
    if (!gonderen || gonderen.value !== "gonder") return; // kapat düğmesi
    e.preventDefault();
    if (!f.reportValidity()) return;
    const d = f.elements;
    const foto = d.foto.files && d.foto.files[0];
    const mesaj = ["Merhaba, parça isteğim var:", "Araç: " + d.arac.value.trim(), d.yil.value.trim() ? "Model yılı: " + d.yil.value.trim() : "",
      "Parça: " + d.parca.value.trim(), d.not.value.trim() ? "Not: " + d.not.value.trim() : "", foto ? "(Fotoğrafı bir sonraki mesajda gönderiyorum.)" : ""].filter(Boolean).join("\n");
    const link = waLink(mesaj);
    const w = window.open(link, "_blank", "noopener");
    if (!w) location.href = link;
    olay("istek_gonder", { arac: d.arac.value.trim() });
    const not = $("[data-istek-not]", f), fb = $("[data-istek-foto]", f);
    if (foto) {
      if (navigator.canShare && navigator.canShare({ files: [foto] })) {
        fb.hidden = false;
        not.textContent = "Mesajı gönderdikten sonra “2. Fotoğrafı paylaş”a dokunun, açılan menüde WhatsApp'ı ve aynı sohbeti seçin.";
      } else {
        not.textContent = "WhatsApp sohbetinde ataç (📎) simgesine tıklayıp seçtiğiniz fotoğrafı ekleyin.";
      }
    } else not.textContent = "WhatsApp açıldı. Fotoğraf eklemeyi unutmayın.";
  });
  $("[data-istek-foto]", f).addEventListener("click", async () => {
    const foto = f.elements.foto.files[0];
    try { await navigator.share({ files: [foto], text: "Parça fotoğrafı — " + f.elements.parca.value.trim() }); }
    catch (err) { if (err && err.name !== "AbortError") bildir("Paylaşım açılamadı; fotoğrafı WhatsApp'tan ekleyin."); }
  });
}

/* ---------- galeri + 360° ---------- */
function galeriKur() {
  const ana = $("[data-galeri-ana]"), spinEl = $("[data-spin]");
  $$("[data-galeri]").forEach((b) => b.addEventListener("click", () => {
    if (ana) { ana.src = b.dataset.galeri; ana.hidden = false; }
    if (spinEl) spinEl.hidden = true;
    $$(".galeri-btn").forEach((x) => x.classList.toggle("etkin", x === b));
  }));
  const b360 = $("[data-galeri-360]");
  if (b360 && spinEl) b360.addEventListener("click", async () => {
    $$(".galeri-btn").forEach((x) => x.classList.toggle("etkin", x === b360));
    spinEl.hidden = false;
    const { spinBaslat } = await import("./spin.js" + new URL(import.meta.url).search);
    spinBaslat(spinEl);
    spinEl.focus({ preventScroll: true });
    olay("spin_360_ac", {});
  });
  if (ana) ana.addEventListener("contextmenu", (e) => e.preventDefault());
}

/* ---------- genel ---------- */
function genelKur() {
  $$("[data-tema-degistir]").forEach((b) => b.addEventListener("click", () => {
    const koyuMu = document.documentElement.dataset.tema ? document.documentElement.dataset.tema === "koyu" : matchMedia("(prefers-color-scheme: dark)").matches;
    const yeni = koyuMu ? "acik" : "koyu";
    document.documentElement.dataset.tema = yeni;
    try { localStorage.setItem("tema", yeni); } catch { /* yok say */ }
  }));
  document.addEventListener("click", (e) => {
    const sa = e.target.closest("[data-satin-al]");
    if (sa) { satinTikla(e, sa); return; }
    const wa = e.target.closest('a[href^="https://wa.me/"]');
    if (wa) waSayfaEkle(wa);
    const o = e.target.closest("[data-olay]");
    if (o) olay(o.dataset.olay, { yer: o.dataset.olayYer || "", urun_id: o.dataset.urun || "", value: Number(o.dataset.fiyat) || undefined, currency: o.dataset.fiyat ? "TRY" : undefined });
    if (e.target.closest("[data-istek-ac]")) istekAc();
    if (e.target.closest("[data-garaj-ac],[data-garaj-ac-zorla]")) garajPenceresi();
  });
  const gf = $("#garaj-form");
  if (gf) {
    gf.addEventListener("submit", (e) => {
      if (e.submitter && e.submitter.value === "kaydet") {
        if (!gf.reportValidity()) { e.preventDefault(); return; }
        garajKaydet({ marka: gf.elements.marka.value, model: gf.elements.model.value, yil: gf.elements.yil.value });
      }
    });
    $("[data-garaj-temizle]", gf).addEventListener("click", () => { garajKaydet(null); $("#garaj-pencere").close(); });
  }
  document.addEventListener("auxclick", (e) => { const wa = e.target.closest('a[href^="https://wa.me/"]'); if (wa) waSayfaEkle(wa); });
  document.addEventListener("contextmenu", (e) => { const wa = e.target.closest('a[href^="https://wa.me/"]'); if (wa) waSayfaEkle(wa); });
  $$("dialog.pencere").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) d.close("iptal"); }));
  $$("[data-paylas]").forEach((b) => b.addEventListener("click", async () => {
    const veri = { title: document.title, url: location.href };
    if (navigator.share) { try { await navigator.share(veri); } catch { /* vazgeçildi */ } return; }
    try { await navigator.clipboard.writeText(location.href); bildir("Bağlantı kopyalandı"); } catch { bildir(location.href); }
  }));
}

katalog().then((k) => { katalogHazir = k; }).catch(() => { /* çevrimdışı: panel genel metinle açılır */ });
cerezKur();
genelKur();
satinKur();
filtreKur();
aramaKur();
istekKur();
galeriKur();
garajGuncelle();
