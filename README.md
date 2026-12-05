# School Life Simulator

Tarayıcıda çalışan 3D voxel okul ve yaşam simülasyonu. **Three.js + TypeScript + Vite**; masaüstü ve mobilde çalışır.

## Çalıştırma
```bash
npm install
npm run dev        # geliştirme
npm run build      # üretim derlemesi (tsc + vite)
npm run preview    # derlemeyi yerelde aç
npm test           # birim testleri (çarpışma, trafik, basketbol, görevler, yarış, yerleşim)
```
Render: Static Site, `render.yaml` otomatik okunur (build `npm ci && npm run build`, publish `dist`). `package-lock.json` repoda olmalı.

## Oynanış
- **Giriş ekranı:** ad, cinsiyet, kıyafet (tişört/kazak/okul önlüğü/elbise), kıyafet-ten-saç renkleri, saç stili, aksesuar. Canlı 3D önizleme, seçimler tarayıcıda hatırlanır.
- **NPC'ler (18):** Anne, Baba, Ayşe Öğretmen, sınıf arkadaşları, antrenör, kasiyer, trafik polisi, postacı, yarış görevlisi vb. Hepsiyle seçenekli diyalog kurulur (E, 1-3 tuşları veya dokunma).
- **Günlük görevler:** Anne ve Baba her gün yeni görev verir. Hedef ve ödül her 2 günde bir artar; yarış görevinde istenen sıra yükselir. Ödül için görev sahibiyle konuşulur.
- **Öğretmenin günün sorusu:** 5. sınıf düzeyi işlem sorusu; doğru cevap ders puanı ve para verir.
- **Basketbol:** Spor salonunda topu al, potaya bak (nişan yeşile döner), E ile şut at. Gerçek fizik: yerçekimi, sekme, panya ve halka çarpması, sayı algılama. Yakından atmak kolay, uzaktan zor.
- **Bisiklet yarışı:** Kendi bisikletinle Yarış Görevlisi Selin ile konuş. 2 tur, 3 rakip, geri sayım, sıra göstergesi, ödül (1.: ₺100…). Rakipler günler geçtikçe hızlanır, çite çarparsan zaman kaybedersin.
- **Bank:** Yaklaşıp E ile otur; enerji azar azar dolar.
- **Harita (M / 🗺️):** Yollar, binalar, pist ve konumun/yönün. Binadaysan kapı konumu gösterilir.
- **Trafik:** Kavşakta ve okul geçidinde trafik ışıkları (araçlara bağlı), yaya geçidi ve yaya ışığı, dur çizgileri, tabelalar, yol yazıları. Araçlar yürüme/koşma/bisikletten hızlıdır (13.5–15.5), kırmızıda durur, kuyruk olur, yayaya frenler.

## Kayıt, yıldızlar ve ayarlar

- Oyun aynı tarayıcıda ve aynı site adresinde tek kayıt kullanır. Oyun düzenli olarak ve sayfadan ayrılırken otomatik kaydedilir. **Ayarlar → Şimdi kaydet** ile istediğin zaman kaydedebilirsin. Açılışta **Devam et** düğmesini kullan.
- Günlük görevleri tamamladıkça yıldız, ilk önemli başarılarında rozet kazanırsın. Üstteki yıldız düğmesinden koleksiyonu aç. İki yıldızda kulüp ceketi, üç yıldızda altın madalya ve Kulüp Evi açılır. Yıldızlar harcanmaz.
- Mini haritaya tıklayarak şehir haritasını açabilirsin. Ayarlarda efekt sesi, grafik kalitesi ve mini harita görünürlüğü bulunur.
- Devam ederken oyunun ilerlemesi ve konumun geri gelir. Yarım kalan yarışlar ve anlık fizik hareketleri sıfırlanır.

## Dersler ve mini oyunlar

- Ayşe Öğretmen ile konuşup **Derse katıl** seçeneğini kullan veya sınıfın önündeki **akıllı tahtaya** yaklaş. Matematik, Türkçe, İngilizce, gözlemli fen deneyleri, mini sınav ve bilgi yarışması bulunur.
- Akıllı tahtadan **Hafıza kartları** ve **Örüntü bulmacası** oynanır. Eşleşmeler, cevap açıklamaları ve sonuçlar etkinlik ekranında görünür.
- Sınıfın sol kapısından okul kütüphanesine geç. Okuma masasında üç kısa metin ve okuduğunu anlama soruları var.
- Başarılı bir etkinlik ilk tamamlandığında günlük ders puanı ve para ödülü verir. Aynı gün pratik yapmaya devam edebilirsin. Ödüller otomatik oyuna kaydedilir.

## Okul ve arkadaşlık

- Sınıf 5-A’nın yan kapılarından fen sınıfına, dil sınıfına, kütüphaneye, kantine ve teneffüs salonuna geçebilirsin. Yeni sınıfların kendi etkinlik masaları var.
- **Okul ve arkadaşlar** düğmesi günün derslerini ve teneffüs saatlerini gösterir. Okuldayken bir sonraki zili bekleyebilirsin. Öğrenciler ders, teneffüs, öğle arası ve okul çıkışında yer değiştirir.
- Dört sınıf arkadaşının kendi ilgi alanı ve yardım görevi var. Sohbet, görev ve birlikte oynamak arkadaşlığı güçlendirir. Arkadaşlık seviyeleri kaydedilir.
- Teneffüs salonunda renk bayrağı oyununu takım olarak ya da dostluk yarışı şeklinde oynayabilirsin. Cumanın son teneffüsünde sınıf kutlaması var. Kantinden alınan yiyecekler tokluğu artırır.

## Şehir, spor ve etkinlikler

- **Şehir rehberi** haftalık hedefleri, hazine ipuçlarını, turnuva sonuçlarını ve etkinlik takvimini açar. Dört yer keşfet, iki spor hedefini tamamla ve iki çevre veya bakım etkinliği yaparak haftalık ödülü al.
- Şehirde park, açık sahalar, koşu ve zıplama parkuru, lunapark, hayvanat bahçesi, dükkanlar, kütüphane ve bilim merkezi var. Servis durakları okul, mağazalar ve park arasında yolculuk sağlar.
- Futbol, basketbol, koşu, parkur, bowling, saklambaç, yakalamaca ve masa tenisi istasyonlardan açılır. Turnuva panosundan takım yarışına katılabilir, üç branşın hedefini geçerek kupa kazanabilirsin.
- Bakım merkezinde bir kedi veya köpek sahiplen. Parkta hayvanları besle, bahçeye ağaç veya çiçek dik, su ver ve çöpleri ayır. Mevsim yedi oyun gününde bir değişir.
- Festival, sanat, robotik ve diğer özel etkinlikler 14 oyun günlük takvimde belirli günlerde açılır. Fen sınıfındaki robot masası ile bilim merkezindeki laboratuvar gün boyu kullanılabilir.
- Sınıftaki kayıp eşya kutusundan bir arama görevi başlatabilir veya Ayşe Öğretmen’den günlük ders görevi alabilirsin. Ders puanı arttıkça sınıf seviyen yükselir.

## Kontroller
- Masaüstü: WASD / oklar, Shift koş, Space zıpla, E etkileşim, C kamera, M harita. Fare: tıkla = kamera döndür.
- Mobil: sol altta yön tuşu (çapraz dahil), boş yerde sürükle = kamera (çok parmaklı), ZIPLA, KOŞ, ETKİLEŞ, 📷, 🗺️.

## Mimari
```
src/core/    collision (AABB, kayma, ışın) · trafficSim · ball (basketbol fiziği) · quests · race · input
src/world/   layout (şehir, iç mekan, pist, trafik, NPC verisi) · colliders
src/render/  materials (doku + birleştirilmiş geometri) · town · roadside · interiors · atmosphere
src/entities/ character (görünüm seçenekleri, oturma pozu) · npc · bike · traffic
src/game/    game (ana döngü) · dialogues/dialogueUi · mapUi · creator · hud
tests/       Vitest: oyun sistemleri, dünya, kayıt ve dersler
legacy/      Eski prototipler (derlemeye dahil değil)
```

## Henüz yapılmadı
TV ve bilgisayar uygulamaları, ayrıntılı market sepeti ve okul dışında genel NPC günlük rutinleri. Karakterler ve binalar prosedürel voxel modelleri kullanır.
