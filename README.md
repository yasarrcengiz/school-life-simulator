# School Life Simulator

Tarayıcıda çalışan 3D voxel okul ve yaşam simülasyonu. **Three.js + TypeScript + Vite**; masaüstü ve mobilde çalışır.

## Çalıştırma
```bash
npm install
npm run dev        # geliştirme
npm run build      # üretim derlemesi (tsc + vite)
npm run preview    # derlemeyi yerelde aç
npm test           # çarpışma + dünya erişilebilirlik testleri
```

## Render'a dağıtım
Static Site; `render.yaml` otomatik okunur: build `npm ci && npm run build`, publish `dist`. (`package-lock.json` repoda olmalı.)

## Kontroller
- Masaüstü: WASD / oklar, Shift koş, Space zıpla, E etkileşim, C kamera (3. / 1. şahıs). Tıkla → fare kamerayı döndürür (ESC bırakır). Fare kilitli değilken sürükleyerek de döndürülür.
- Mobil: sol altta yön tuşu (D-pad/joystick, çapraz dahil), ekranın boş yerinde sürükle = kamera (çok parmaklı), ZIPLA, KOŞ (aç/kapa), ETKİLEŞ, kamera.

## Mimari
```
src/
  core/collision.ts     Saf çarpışma motoru (AABB, silindir, kayma, basamak, ışın)
  core/input.ts         Klavye, fare, dokunmatik D-pad, çok parmaklı bakış
  world/layout.ts       Şehir ve iç mekan düzeni (yalnızca veri)
  world/colliders.ts    Aynı veriden çarpışma dünyası kurar
  render/               Dokular, birleştirilmiş (batched) voxel geometri, şehir, iç mekan, gün/gece
  entities/             Eklemli karakter, bisiklet, trafik
  game/                 Oyun döngüsü, kamera, etkileşimler, HUD
tests/                  Vitest: çarpışma ve erişilebilirlik testleri
legacy/                 Eski prototipler (silinmedi, derlemeye dahil değil)
```

## Durum (1. aşama tamamlandı)
- Dokulu voxel şehir, gölgeler, gün/gece döngüsü, sis, bulut, uzak tepeler
- Çarpışma: binalar, ağaçlar, banklar, lambalar, çit, iç mekan duvarları ve mobilyaları; duvar boyunca kayma; alçak engellere çıkma
- Bina giriş/çıkışları (ev, market, okul, spor salonu): E ile gir, kapı boşluğundan yürüyerek çık
- Eklemli karakter animasyonları: bekleme, yürüme, koşma, zıplama, bisiklet
- Market (raf → sepet → kasa), ev (uyku, ders, konsol), okul panosu, spor ekipmanları
- Bisiklet ve trafik (araca çarpma)

## Yol haritası (henüz yapılmadı)
2. Geniş şehir haritası · 3. Daha detaylı iç mekanlar ve etkileşimli mobilyalar (TV, bilgisayar uygulaması) · 4. Market sepet arayüzü, miktar · 5. Gelişmiş trafik/fizik · 6. NPC, diyalog, rutin, görevler · 7. 5.–8. sınıf ilerlemesi · 8. Kayıt/yükleme

Modeller şimdilik prosedürel voxel kutulardır; ileride optimize glTF varlıklarıyla değiştirilebilir.
