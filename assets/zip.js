/*!
 * zip.js — bağımlılıksız ZIP okuma/yazma (yalnız panel kullanır; sunucuya yüklenmez)
 * oku(blob)  -> [{ ad, boyut, blob: async () => Blob }]   (yöntem 0 = saklı, 8 = deflate)
 * yaz(liste) -> Blob   liste: [{ ad: "klasor/dosya.webp", veri: Blob | Uint8Array | string }]
 * Yazarken sıkıştırma yapılmaz (WebP/PNG zaten sıkışık); ZIP64 desteklenmez (4 GB / 65535 dosya sınırı).
 */
(function (kok, fabrika) {
  if (typeof module === "object" && module.exports) module.exports = fabrika();
  else kok.Zip = fabrika();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const TD = new TextDecoder("utf-8"), TE = new TextEncoder();

  async function oku(kaynak) {
    const tampon = new Uint8Array(await kaynak.arrayBuffer());
    const dv = new DataView(tampon.buffer, tampon.byteOffset, tampon.byteLength);
    // Merkez dizin sonu (EOCD) imzası: 0x06054b50 — dosyanın son 64 KB'ında aranır
    let eocd = -1;
    for (let i = tampon.length - 22; i >= Math.max(0, tampon.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("ZIP dosyası değil ya da bozuk (merkez dizin bulunamadı).");
    const adet = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    if (p === 0xffffffff || adet === 0xffff) throw new Error("ZIP64 desteklenmiyor.");
    const liste = [];
    for (let n = 0; n < adet; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("ZIP merkez dizini bozuk.");
      const yontem = dv.getUint16(p + 10, true);
      const sikiBoy = dv.getUint32(p + 20, true), acikBoy = dv.getUint32(p + 24, true);
      const adBoy = dv.getUint16(p + 28, true), ekBoy = dv.getUint16(p + 30, true), notBoy = dv.getUint16(p + 32, true);
      const yerel = dv.getUint32(p + 42, true);
      const ad = TD.decode(tampon.subarray(p + 46, p + 46 + adBoy)).replace(/\\/g, "/");
      p += 46 + adBoy + ekBoy + notBoy;
      if (ad.endsWith("/")) continue; // klasör kaydı
      if (dv.getUint32(yerel, true) !== 0x04034b50) throw new Error("ZIP yerel başlığı bozuk: " + ad);
      const veriBas = yerel + 30 + dv.getUint16(yerel + 26, true) + dv.getUint16(yerel + 28, true);
      const ham = tampon.subarray(veriBas, veriBas + sikiBoy);
      liste.push({
        ad, boyut: acikBoy,
        async blob() {
          if (yontem === 0) return new Blob([ham]);
          if (yontem !== 8) throw new Error(ad + ": desteklenmeyen sıkıştırma yöntemi " + yontem);
          const akis = new Blob([ham]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
          return await new Response(akis).blob();
        },
      });
    }
    return liste;
  }

  let CRC_TABLO = null;
  function crc32(b) {
    if (!CRC_TABLO) {
      CRC_TABLO = new Uint32Array(256);
      for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_TABLO[i] = c >>> 0; }
    }
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = CRC_TABLO[(c ^ b[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function dosTarih(d) {
    const saat = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const gun = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return [saat, gun];
  }

  async function yaz(dosyalar) {
    const parcalar = [], merkez = [];
    const [saat, gun] = dosTarih(new Date());
    let ofset = 0;
    for (const f of dosyalar) {
      const veri = f.veri instanceof Uint8Array ? f.veri : typeof f.veri === "string" ? TE.encode(f.veri) : new Uint8Array(await f.veri.arrayBuffer());
      const ad = TE.encode(f.ad), crc = crc32(veri);
      const yb = new DataView(new ArrayBuffer(30));
      yb.setUint32(0, 0x04034b50, true); yb.setUint16(4, 20, true); yb.setUint16(6, 0x0800, true); yb.setUint16(8, 0, true);
      yb.setUint16(10, saat, true); yb.setUint16(12, gun, true); yb.setUint32(14, crc, true);
      yb.setUint32(18, veri.length, true); yb.setUint32(22, veri.length, true); yb.setUint16(26, ad.length, true); yb.setUint16(28, 0, true);
      parcalar.push(yb.buffer, ad, veri);
      const mb = new DataView(new ArrayBuffer(46));
      mb.setUint32(0, 0x02014b50, true); mb.setUint16(4, 20, true); mb.setUint16(6, 20, true); mb.setUint16(8, 0x0800, true); mb.setUint16(10, 0, true);
      mb.setUint16(12, saat, true); mb.setUint16(14, gun, true); mb.setUint32(16, crc, true);
      mb.setUint32(20, veri.length, true); mb.setUint32(24, veri.length, true); mb.setUint16(28, ad.length, true);
      mb.setUint32(42, ofset, true);
      merkez.push(mb.buffer, ad);
      ofset += 30 + ad.length + veri.length;
      if (ofset > 0xfffffff0) throw new Error("ZIP 4 GB sınırını aşıyor.");
    }
    const merkezBoy = merkez.reduce((t, x) => t + x.byteLength, 0);
    const son = new DataView(new ArrayBuffer(22));
    son.setUint32(0, 0x06054b50, true); son.setUint16(8, dosyalar.length, true); son.setUint16(10, dosyalar.length, true);
    son.setUint32(12, merkezBoy, true); son.setUint32(16, ofset, true);
    return new Blob(parcalar.concat(merkez, [son.buffer]), { type: "application/zip" });
  }

  return { oku, yaz, crc32 };
});
