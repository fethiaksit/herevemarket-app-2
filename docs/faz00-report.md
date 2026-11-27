# FAZ 00: Güvenlik ve Altyapı Denetim ve Teslim Raporu (Handover Report)

**Tarih:** 27 Kasım 2026  
**Proje:** Her Eve Market  
**Repository:** `fethiaksit/herevemarket-app-2`  
**Branch:** `feat/faz00-security`  
**Faz Durumu:** Tamamlandı (FAZ 00)  

---

## 1. Yönetici Özeti (Executive Summary)

Her Eve Market mobil uygulaması ve backend altyapısı üzerinde FAZ 00 kapsamında uçtan uca güvenlik denetimi, ortam izolasyonu ve mimari standartlaştırma çalışmaları gerçekleştirilmiştir. 

Yapılan çalışmalar sonucunda:
- Harici Go backend'de yer alan ve müşteri ad, telefon, adres ve sipariş dökümlerini yetkisiz kişilere ifşa eden kritik `GET /orders` güvenlik açığı tespit edilmiş ve Node.js yetkili backend servisine geçilerek yetkilendirme arkasına alınmıştır.
- Düz metin (in-memory) test kullanıcıları kaldırılarak `bcrypt` parola hashleme, `HS256` algoritma zorunlu JWT, `Refresh Token Rotation` ve `expo-secure-store` tabanlı oturum güvenliği kurulmuştur.
- İstemci taraflı fiyat manipülasyonu engellenmiş; fiyat hesaplamaları kuruş hassasiyetinde sunucu tarafına çekilmiş ve atomik stok düşümü sağlanmıştır.
- PCI-DSS kurallarına aykırı olarak ham kredi kartı toplayan alanlar kapatılmış, cihaz hafızasındaki eski kart verilerini temizleyen otomatik sanitizer devreye alınmış ve güvenli kapıda ödeme seçenekleri tanımlanmıştır.
- Mobil ortam yönetimi `development`, `staging` ve `production` olarak ayrıştırılmış, `eas.json` profilleri ve Expo kanal yapılandırmaları izole edilmiştir.
- Tüm backend testleri (21/21), frontend birim testleri (3/3), Expo Doctor denetimleri (18/18) ve TypeScript derlemesi (0 hata) başarıyla tamamlanmıştır.

---

## 2. Gerçekleştirilen Görevler ve Bulgular

### Görev 00.01: Backend Analizi ve Tek Yetkili Backend Kararı
- **Bulgular:**
  - `https://api.herevemarket.com` Nginx 1.24 reverse proxy arkasında çalışan ve ERP sistemlerine bağlı Go uygulamasını barındırmaktadır.
  - Harici Go backend reposunda (`fethiaksit/herevemarket-backend`) `GET /orders` rotasının hiçbir kimlik doğrulama gerektirmeden çalıştığı, tüm müşteri siparişlerini ve kişisel verilerini (ad, soyad, telefon, teslimat adresi) döndürdüğü doğrulanmıştır.
  - Ayrıca Go backend'de sabit JWT secret kullanıldığı ve mobil modellerle uyumsuzluklar olduğu saptanmıştır.
- **Uygulanan Çözüm:**
  - Mobil uygulamanın veri modellerine, Mongoose ODM yapısına ve TypeScript sözleşmelerine tam uyum sağlayan `herevemarket-app-2/backend` (Node.js/Express) **Tek Yetkili Backend** olarak belirlenmiştir.
  - `docs/backend-architecture-decision.md` mimari karar dokümanı hazırlanmıştır.

### Görev 00.02: Kimlik Doğrulama ve Yetkilendirme Güvenliği
- **Kullanıcı Güvenliği:**
  - Sabit test kullanıcıları kaldırılmıştır.
  - Parolalar `bcryptjs` ile en az 10 tur hashlenerek saklanmaktadır.
  - E-posta adresleri `.toLowerCase().trim()` ile normalize edilmekte ve mükerrer kayıtlar engellenmektedir (`409 Conflict`).
- **JWT ve Oturum Güvenliği:**
  - HS256 algoritması ve `crypto.timingSafeEqual` ile imza doğrulaması zorunlu tutulmuştur.
  - Access token (15 dk) ve Refresh token (7 gün) ayrımı yapılmıştır.
  - SHA-256 ile veritabanında hashlenmiş tek kullanımlık Refresh Token Rotation mekanizması kurulmuştur. Tekrar kullanım (token reuse) anında tüm oturumlar iptal edilir.
  - Mobil tarafta `expo-secure-store` ve eş zamanlı 401 isteklerini kuyruğa alıp tek refresh ile çözümleyen mutex mekanizması (`src/services/api/authedClient.ts`) uygulanmıştır.
  - Ağ kesintisinde oturumun silinmesi engellenmiş, offline durum toleransı sağlanmıştır.
- **Yetkilendirme:**
  - Uç noktalar Public, Authenticated ve Admin olarak üçe ayrılmıştır.
  - Kullanıcılar sadece kendi profillerini, siparişlerini ve adreslerini görüntüleyebilir.

### Görev 00.03: Development, Staging ve Production Ortamları
- **Mobil Ortam Ayrımı:**
  - `src/config/env.ts` ile `development`, `staging`, `production` profilleri oluşturulmuştur.
  - Staging ve production için HTTPS protokolü zorunlu kılınmış, eksik URL durumunda production'a sessiz fallback engellenmiştir.
  - `app.json` dosyasından `NSAllowsArbitraryLoads: true` kaldırılmış, iOS ve Android için güvenli ağ politikası belirlenmiştir.
  - `eas.json` içerisinde `development`, `preview`, `production` ve `apk` build profilleri ile izole Expo Update kanalları yapılandırılmıştır.
- **Backend Ortam Ayrımı:**
  - `backend/src/config/env.js` ile Fail-Fast mekanizması oluşturulmuştur. Production'da eksik veya varsayılan JWT secret tespit edildiğinde sunucu başlatılmaz.
  - Yerel geliştirme için MongoDB 7.0 replica set (`rs0`) destekli `docker-compose.yml` ve Dockerfile hazırlanmıştır.
  - `npm run seed` komutuna production koruma kilidi eklenmiştir.
  - `GET /health` ve `GET /ready` uç noktaları hassas bilgi sızdırmayacak şekilde hizmete alınmıştır.

### Görev 00.04: API Sözleşmesi ve Sipariş Güvenliği
- **Fiyat Bütünlüğü:**
  - İstemciden gelen fiyat bilgileri yok sayılmaktadır.
  - Ürün fiyatları doğrudan veritabanındaki aktif `Product` kayıtlarından okunmakta; varsa `salePrice` dikkate alınmaktadır.
  - Fiyatlar kuruş tamsayısı (`Math.round(price * 100)`) ile toplanıp 100'e bölünerek ondalık hassasiyet hataları giderilmiştir.
- **Stok Bütünlüğü:**
  - Sipariş oluşturulurken ürün stokları MongoDB üzerinden atomik işlemle düşürülmektedir.
  - Sepette aynı üründen birden fazla satır bulunması halinde satırlar sunucuda birleştirilmektedir.
- **Idempotency:**
  - `Idempotency-Key` başlığı ve gövde alanı desteklenerek ağ kopması durumunda mükerrer sipariş ve çift stok düşümü önlenmiştir.
- **Misafir Siparişi:**
  - Misafir siparişleri için Türkiye telefon formatı (`05XXXXXXXXX`), ad soyad ve adres doğrulaması getirilmiş; rate limiter (15 dk'da 5 istek) eklenmiştir.

### Görev 00.05: Kredi Kartı ve Ödeme Güvenliği (PCI-DSS)
- **Ham Kart Bilgisi Toplanmasının Kaldırılması:**
  - `AddCardScreen.tsx`, `PaymentScreen.tsx` ve `PaymentMethodsScreen.tsx` ekranlarında ham kart numarası, son kullanma tarihi ve CVV alanları devre dışı bırakılmıştır.
  - Kullanıcıya PayTR lisanslı online ödeme altyapısının FAZ 02 kapsamında devreye alınacağı açık bir bilgilendirme kartıyla bildirilmiştir.
  - Ödeme seçenekleri **Kapıda Nakit Ödeme** ve **Kapıda Kredi Kartı ile Ödeme** olarak yapılandırılmıştır.
- **Cihaz Depolama Temizliği (Storage Sanitizer):**
  - Uygulama başlatılırken `src/utils/sanitizeStorage.ts` devreye girerek yerel `AsyncStorage` ve `SecureStore` üzerinde önceki sürümlerden kalma kart anahtarlarını temizlemektedir. Sepet ve oturum verileri korunmaktadır.

---

## 3. Doğrulama ve Test Matrisi

| Kapsam | Araç / Komut | Sonuç | Durum |
| :--- | :--- | :--- | :--- |
| **Backend Birim & Güvenlik Testleri** | `cd backend && npm test` | **21/21 Başarılı** (0 hata, 0 atlanan) | ✅ GEÇTİ |
| **Frontend Yardımcı & Güvenlik Testleri**| `npm test` | **3/3 Başarılı** (0 hata, 0 atlanan) | ✅ GEÇTİ |
| **TypeScript Derleme Kontrolü** | `npx tsc --noEmit` | **0 Hata** (Tam tip güvenliği) | ✅ GEÇTİ |
| **Expo Proje Sağlığı** | `npx expo-doctor` | **18/18 Kontrol Başarılı** | ✅ GEÇTİ |

---

## 4. Kalan Riskler ve Sonraki Faz Geçiş Önerileri

1. **Canlı Sunucu Nginx Yönlendirmesi (Go -> Node.js):**
   - Canlı sunucu `api.herevemarket.com` üzerinde Nginx konfigürasyonu güncellenerek mobil API istekleri Node.js container'ına yönlendirilmelidir.
   - Go backend'deki açık `GET /orders` rotası canlı sunucuda acilen Nginx katmanında IP kısıtlamasına veya kimlik doğrulamasına bağlanmalıdır.
2. **Staging Alan Adı DNS Kaydı:**
   - `staging.api.herevemarket.com` için DNS `A` kaydı ve Let's Encrypt SSL sertifikası tanımlanmalıdır.
3. **PayTR Entegrasyonu (Gelecek Faz):**
   - Kredi kartı ile online ödeme ihtiyacı için PayTR iFrame / Tokenized API entegrasyonu sonraki fazda doğrudan servis sağlayıcı üzerinden güvenle tamamlanmalıdır.
