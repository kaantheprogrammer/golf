# Golf

Telefonun golf sopası olduğu, tarayıcıda çalışan çok oyunculu golf oyunu. Saha büyük ekranda (PC, TV ya da başka bir telefon) görünür; oyuncular telefonlarını sallayarak vurur.

## Çalıştırma

```
npm install
npm start
```

1. Bilgisayarda `http://localhost:8080` adresini aç, **Yeni oyun aç** de.
2. Telefonu aynı Wi-Fi ağına bağla, ekrandaki QR kodu okut.
3. Tarayıcı güvenlik uyarısı verirse **Gelişmiş → siteye ilerle** de. Hareket sensörü yalnızca HTTPS'te çalıştığı için sunucu yerel ağa özel bir sertifika üretir; uyarı bundan gelir.
4. Adını yaz, katıl, 3, 6 ya da 9 delik seç, oyunu başlat.

Sahada 9 delik var (par 35). Kısa oyunlar kalınan yerden sürer: 3 delik oynayıp yeniden başlatınca 4, 5 ve 6. delikler gelir.

Telefon sayfaya ulaşamıyorsa Windows Güvenlik Duvarı'nda Node.js'in 8443 portuna izin ver.

## Vuruş

- **Vuruşa geç** de, telefonu sopa gibi kavra (üst kenar yere baksın) ve sabit dur. Telefon titreyince hazır.
- Geriye aç, topa vurur gibi salla. Güç, adres noktasından geçerkenki hızdan; yön sapması bileğin dönüşünden hesaplanır.
- **Deneme** ile oyunu etkilemeden alıştırma yapılır. Zorluk ve parmakla vuruş **Ayarlar**'dadır.

## Yapı

| Yol | Görev |
| --- | --- |
| `server/index.js` | HTTP/HTTPS, QR kod, WebSocket |
| `server/room.js` | Oda, sıra, skor. Tek doğru kaynak |
| `public/shared/` | Saha geometrisi, sopalar, top fiziği. Sunucu ve ekran birlikte kullanır |
| `public/js/play/swing.js` | Jiroskop verisinden vuruş algılama ve zorluk ayarları |
| `public/js/watch/` | Three.js sahnesi, kameralar, skor tabelası |

Yeni delik eklemek için `public/shared/course.js` içindeki `HOLES` listesine bir kayıt ekle; yükselti, ağaç sıklığı ve ada green gibi isteğe bağlı alanlar listenin başında açıklanır. Oyun uzunlukları `ROUND_SIZES` listesindedir. `npm test` yeni deliğin oynanabilir olduğunu da denetler. Zemin renkleri `public/js/watch/terrain.js` içinde aynı formüllerin GLSL karşılığıyla çizilir; `wobble` ya da `sd*` fonksiyonlarını değiştirirsen iki yeri birlikte güncelle.

## İnternete açmak

Render'ın ücretsiz planı için `render.yaml` hazır:

1. Projeyi bir GitHub deposuna gönder (özel depo olabilir).
2. render.com'da GitHub ile giriş yap, **New → Blueprint** ile depoyu seç ve onayla.
3. Verilen `https://….onrender.com` adresini bilgisayarda aç. Telefonların aynı ağda olması gerekmez, sertifika uyarısı da çıkmaz.

Ücretsiz sunucu 15 dakika trafik olmazsa uyur, ilk açılış yaklaşık bir dakika sürer. Odalar bellekte tutulur; sunucu yeniden başlarsa süren oyun kaybolur. Bu yüzden tek kopya (instance) çalışmalıdır.

Başka bir barındırmada herkese açık adresi `PUBLIC_URL`, portu `PORT` değişkeniyle ver; sunucu yalnızca HTTP dinler, HTTPS'i barındırma sağlar.

## Test

```
npm test
```
