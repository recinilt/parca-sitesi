// spin.js — 360° fotoğraf döndürücü (bağımlılıksız). Sayfaya 3D model dosyası gönderilmez.
const iki = (i) => String(i).padStart(2, "0");

export function spinBaslat(el) {
  if (el.dataset.hazir) return;
  el.dataset.hazir = "1";
  const adet = Math.max(0, parseInt(el.dataset.adet, 10) || 0);
  const kok = el.dataset.kok || "";
  if (!adet) return;
  const azHareket = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const kareler = Array.from({ length: adet }, (_, i) => kok + iki(i + 1) + ".webp");
  const resimler = new Array(adet);
  let sira = 0, yuklenen = 0, oynuyor = false, zamanlayici = null, dokunuldu = false;

  el.tabIndex = 0;
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", "360 derece ürün görünümü. Döndürmek için sürükleyin veya ok tuşlarını kullanın.");
  el.innerHTML = `<img alt="" draggable="false">
    <div class="spin-yukleniyor"><i></i></div>
    <span class="spin-ipucu">↔ Döndürmek için sürükle</span>
    <div class="spin-kontrol">
      <button type="button" data-y="-1" aria-label="Sola döndür">◀</button>
      <button type="button" data-oynat aria-label="Otomatik döndür">⏯</button>
      <button type="button" data-y="1" aria-label="Sağa döndür">▶</button>
    </div>`;
  const img = el.querySelector("img");
  const cubuk = el.querySelector(".spin-yukleniyor");
  const cubukIc = cubuk.querySelector("i");
  const ipucu = el.querySelector(".spin-ipucu");

  function goster(i) {
    sira = ((i % adet) + adet) % adet;
    const r = resimler[sira];
    if (r) img.src = r.src;
  }
  function dur() { oynuyor = false; clearInterval(zamanlayici); }
  function oynat(birTur) {
    dur(); oynuyor = true;
    let kalan = birTur ? adet : Infinity;
    zamanlayici = setInterval(() => {
      goster(sira + 1);
      if (--kalan <= 0) dur();
    }, 70);
  }
  function etkilesim() {
    if (!dokunuldu) { dokunuldu = true; ipucu.hidden = true; }
    dur();
  }

  kareler.forEach((src, i) => {
    const r = new Image();
    r.decoding = "async";
    r.onload = r.onerror = () => {
      yuklenen++;
      cubukIc.style.width = Math.round((yuklenen / adet) * 100) + "%";
      if (i === 0) goster(0);
      if (yuklenen === adet) {
        cubuk.hidden = true;
        if (!azHareket && !dokunuldu) oynat(true);
      }
    };
    r.src = src;
    resimler[i] = r;
  });

  // sürükleme
  let basX = null, basSira = 0;
  el.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    etkilesim();
    basX = e.clientX; basSira = sira;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (basX === null) return;
    const adim = Math.max(4, el.clientWidth / adet);
    goster(basSira - Math.round((e.clientX - basX) / adim));
  });
  const birak = () => { basX = null; };
  el.addEventListener("pointerup", birak);
  el.addEventListener("pointercancel", birak);
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  el.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { etkilesim(); goster(sira - 1); e.preventDefault(); }
    if (e.key === "ArrowRight") { etkilesim(); goster(sira + 1); e.preventDefault(); }
  });
  el.querySelectorAll("[data-y]").forEach((b) => b.addEventListener("click", () => { etkilesim(); goster(sira + Number(b.dataset.y)); }));
  el.querySelector("[data-oynat]").addEventListener("click", () => { if (oynuyor) dur(); else { dokunuldu = true; ipucu.hidden = true; oynat(false); } });
}
