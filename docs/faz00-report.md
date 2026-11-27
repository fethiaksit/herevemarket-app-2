# FAZ 00 & FAZ 00.1: Güvenlik ve Altyapı Kapsamlı Denetim Raporu

**Tarih:** 27 Kasım 2026  
**Proje:** Her Eve Market  
**Repository:** `fethiaksit/herevemarket-app-2`  
**Branch:** `feat/faz00-security`  
**Faz Durumu:** FAZ 00.1 Tamamlandı (FAZ 01'e Geçilmemiştir)  

---

## 1. Yönetici Özeti

FAZ 00.1 kapsamında, önceki güvenlik sertleştirmesinin üzerine bağımsız kod incelemesinde tespit edilen kritik mimari, oturum, stok, ödeme ve ortam açıkları ele alınmıştır.

Başlıca çıktılar:
- **Backend Kararı:** Node.js backend'e geçiş kararı, mağaza içi ZeytinERP, POS donanımları ve HTML admin paneli bağımlılıkları göz önüne alınarak **"Öneri / Doğrulama Bekliyor"** statüsüne getirilmiştir. Canlı Go backend silinmemiş veya kapatılmamıştır.
- **SecureStore Güvenliği:** Token'ların `AsyncStorage`'a yazılması fallback'i tamamen kaldırılmıştır. Donanımsal şifreleme olmayan ortamlarda token'lar yalnızca uçucu bellekte tutulmaktadır.
- **Veritabanı Kesintisinde Güvenli Başarısızlık (Fail-Fast):** MongoDB bağlantısı kesildiğinde in-memory Map içerisine kullanıcı veya refresh token yazma davranışı engellenmiş; sistem 503 Service Unavailable dönecek şekilde sertleştirilmiştir.
- **Atomik Refresh Token Rotation & Token Family:** Eş zamanlı refresh isteklerinde yarış durumunu (race condition) engelleyen veritabanı transaction tabanlı atomik rotasyon uygulanmıştır.
- **Kalıcı Idempotency Sistemi:** Bellek tabanlı önbellek yerine `IdempotencyKey` MongoDB koleksiyonu kurulmuş, isteklerin SHA-256 canonical hash'i ile doğrulanması sağlanmıştır.
- **Ödeme Yöntemi Düzeltmesi:** `normalizePaymentMethod` içerisindeki hatalı `kapı` substring kontrolü kaldırılarak `cash` ve `card` enum ayrımı kesinleştirilmiştir.
- **Koşullu Atomik Stok:** Stok düşümleri MongoDB koşullu sorgusu (`stock: { $gte: qty }`) ile atomik hale getirilmiş, teslim edilmiş siparişlerin iptali ve mükerrer stok iadeleri engellenmiştir.
- **Gerçek Test Doğrulaması:** 21 backend birim testi, 12 gerçek MongoDB replica set integration testi, 4 frontend birim testi, 0 TypeScript hatası ve 18/18 Expo Doctor kontrolüyle eksiksiz doğrulanmıştır.

---

## 2. Tespit Edilen Güvenlik Açıkları ve Düzeltmeler

### 2.1. Token Saklama Güvenliği (`tokenStorage.ts`)
- **Açık:** SecureStore kullanılamadığında access ve refresh token unencrypted `AsyncStorage`'a yazılıyordu.
- **Düzeltme:** AsyncStorage token yazma ve okuma fallback'i kaldırıldı. Yalnızca SecureStore veya uçucu bellek kullanılmaktadır. Eski unencrypted token anahtarları temizlenirken sepet verileri (`@cart_items`) korunmaktadır.

### 2.2. In-Memory Test Belleği Sızıntısı (`authStore.js`)
- **Açık:** MongoDB bağlantısı kesildiğinde kullanıcılar ve refresh token'lar in-memory `Map`'e yazılıyordu. Bu durum sunucu yeniden başladığında veri kaybına ve çoklu sunucularda tutarsızlığa yol açıyordu.
- **Düzeltme:** In-memory store yalnızca açıkça tanımlanan `APP_ENV === 'test'` modunda çalışmaktadır. Canlı veya geliştirme ortamında DB kesilirse sistem 503 fırlatmaktadır.

### 2.3. Refresh Token Rotation Yarış Durumu (Race Condition)
- **Açık:** Token kontrolü ve iptali ayrı adımlarda yapılıyordu; eş zamanlı isteklerde aynı token birden fazla kez kullanılabilirdi.
- **Düzeltme:** Koşullu MongoDB atomik güncellemesi ve transaction desteği ile token tüketimi ve yenisinin üretimi atomik hale getirilmiştir.

### 2.4. Idempotency Kalıcılığı
- **Açık:** Idempotency anahtarları geçici bellekte tutuluyordu; sunucu yeniden başladığında çift sipariş riski doğuyordu.
- **Düzeltme:** MongoDB `IdempotencyKey` modeli ve TTL index (24 saat) eklendi. Aynı anahtarla farklı istek gelirse `409 IDEMPOTENCY_CONFLICT` dönmektedir.

### 2.5. Ödeme Yöntemi Normalizasyonu Hatası
- **Açık:** `normalizePaymentMethod` açıklama metninde önce `kapı` ifadesini arıyordu. "Kapıda Kart ile Ödeme" nakit (`cash`) olarak etiketleniyordu.
- **Düzeltme:** Substring arama kaldırıldı; nesne içerisindeki `.id` alanı doğrulanarak `cash` ve `card` enum eşleştirmesi yapıldı.

### 2.6. Koşullu Atomik Stok Azaltma ve İptal/İade
- **Açık:** Ürün okunup `product.save({ session })` yapılıyordu; araya giren isteklerde yarış riski vardı.
- **Düzeltme:** `Product.findOneAndUpdate({ _id, stock: { $gte: qty } }, { $inc: { stock: -qty } })` ile koşullu atomik düşüm sağlandı. Sipariş iptalinde (`cancelOrderAndRestock`), teslim edilmiş siparişlerin iptali ve çift stok iadesi engellendi.

---

## 3. Daha Önce GitHub'a Yüklenmiş Secret Değerleri ve Rotasyon Planı

Git geçmişi taraması (`git log -S`) sonucunda:
- **Etkilenen Commit'ler:** `4a61ca01656d61ea138963d1b750f097706e2d29` ve `03cc9b6bd563f30b3b6c7205e2cf14476cf7c425`
- **Etkilenen Dosya:** `backend/src/index.js` (Eski commit'lerde MongoDB Atlas bağlantı dizesi yer almıştır).
- **Kural Uyumu:** Zorunlu kural gereği git geçmişi yeniden yazılmamış ve force push yapılmamıştır.

### Güvenli Secret Rotasyon Planı:
1. **MongoDB Atlas Kullanıcı Rotasyonu:**
   - Atlas paneline girilerek geçmiş commit'te ifşa olmuş veritabanı kullanıcısı için yeni güçlü bir parola oluşturulmalı veya kullanıcı tamamen silinip yeni bir kullanıcı açılmalıdır.
   - Yeni bağlantı dizesi yalnızca sunucunun `.env` veya hosting ortam değişkenlerine girilmelidir.
2. **JWT Secret Rotasyonu:**
   - Canlı ortamdaki `ACCESS_TOKEN_SECRET` ve `REFRESH_TOKEN_SECRET` değerleri en az 32 karakterlik yeni rastgele değerlerle güncellenmelidir.
   - *Not:* JWT secret değiştirildiğinde mevcut kullanıcıların aktif token'ları geçersiz olacağı için kullanıcıların mobil uygulamaya 1 kez yeniden giriş yapması gerekecektir.

---

## 4. Canlı Go Backend Güvenlik Açığı ve Yama Planı

- `https://api.herevemarket.com` üzerinde çalışan Go uygulamasında `GET /orders` rotasının korumasız olduğu kaynak kod düzeyinde (`fethiaksit/herevemarket-backend/main.go` satır 74) doğrulanmıştır.
- Go backend silinmemiş veya canlıda yetkisiz kapatılmamıştır.
- Kullanıcının doğrudan uygulayabilmesi için acil Nginx kuralı ve minimal Go yama kodu hazırlanmıştır: [docs/go-backend-patch-plan.md](file:///home/antigravity/fethiaksit/herevemarket-app-2/docs/go-backend-patch-plan.md).

---

## 5. Doğrulama ve Test Matrisi

### 5.1. Backend Birim Testleri (In-Memory / Mock)
- **Komut:** `cd backend && npm run test:unit`
- **Sonuç:** **21/21 BAŞARILI (0 Hata, 0 Atlanan)**

### 5.2. Gerçek MongoDB Replica Set Integration Testleri (Docker Mongo 7.0 rs0)
- **Komut:** `cd backend && npm run test:integration`
- **Sonuç:** **12/12 BAŞARILI (0 Hata, 0 Atlanan)**
  1. Eş zamanlı atomik refresh token rotasyonu ve token reuse tespiti: **GEÇTİ**
  2. Eş zamanlı aynı idempotency key ile sipariş oluşturma (tek sipariş garantisi): **GEÇTİ**
  3. Aynı idempotency key ile farklı payload gönderildiğinde 409 Conflict: **GEÇTİ**
  4. Backend yeniden başlatma sonrası MongoDB'den önbelleklenen sipariş yanıtı: **GEÇTİ**
  5. Çoklu belge transaction rollback (yetersiz stokta hiçbir ürünün düşülmemesi): **GEÇTİ**
  6. Kalan tek ürüne eş zamanlı istek (yalnızca bir alıcının alması, diğerinin 409 alması): **GEÇTİ**
  7. Sipariş iptali, atomik stok iadesi ve teslim edilmiş siparişin iptal edilememesi: **GEÇTİ**
  8. Ödeme yöntemi doğrulaması (kapıda kart, kapıda nakit, geçersiz reddi): **GEÇTİ**
  9. Eski kullanıcı bcrypt parola doğrulaması (10 tur geriye dönük uyum): **GEÇTİ**
  10. Staging varsayılan secret reddi ve prod DB bağlantı engeli: **GEÇTİ**
  11. Veritabanı kesintisinde 503 DATABASE_UNAVAILABLE fail-fast koruması: **GEÇTİ**
  12. Uçtan uca gerçek veritabanı misafir sipariş akışı: **GEÇTİ**

### 5.3. Mobil Frontend Birim Testleri
- **Komut:** `npm test`
- **Sonuç:** **4/4 BAŞARILI (0 Hata, 0 Atlanan)**

### 5.4. TypeScript ve Expo Proje Sağlığı
- **TypeScript (`npx tsc --noEmit`):** **0 Hata**
- **Expo Doctor (`npx expo-doctor`):** **18/18 Kontrol Başarılı**
- **Expo Bağımlılık Denetimi (`npx expo install --check`):** **Dependencies are up to date**

---

## 6. Kullanıcının Manuel Yapması Gereken İşlemler

1. **MongoDB Atlas Parola Değişikliği:** Geçmiş commit'te yer alan Atlas kullanıcısının şifresi Atlas konsolundan değiştirilmelidir.
2. **Nginx /orders Güvenlik Kuralı:** Canlı sunucuda [docs/go-backend-patch-plan.md](file:///home/antigravity/fethiaksit/herevemarket-app-2/docs/go-backend-patch-plan.md) dosyasındaki Nginx kuralı uygulanmalıdır.
3. **Backend Geçiş Kararı:** ZeytinERP ve HTML admin paneli gereksinimleri değerlendirilerek Seçenek A (Go backend sertleştirme) veya Seçenek B (Node.js backend'e geçiş) için karar verilmelidir.
