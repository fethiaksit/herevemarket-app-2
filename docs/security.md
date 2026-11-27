# Güvenlik Mimarisi ve Altyapı Raporu (Security Architecture)

Bu doküman Her Eve Market sisteminde FAZ 00, FAZ 00.1 ve FAZ 00.2 kapsamında hem **Go/Gin Backend (`herevemarket-backend-fixed`)** hem de **React Native / Expo Mobil Uygulaması (`herevemarket-app-2`)** üzerinde uygulanan güvenlik kontrollerini belgeler.

---

## 1. Kimlik Doğrulama, Parola Politikası ve Geriye Dönük Uyumluluk

1. **Bcrypt Parola Doğrulaması ve 72-Byte Sınır Koruması:**
   - Parolalar `golang.org/x/crypto/bcrypt` (cost 10) ile hashlenir.
   - Yeni kayıtlarda minimum parola uzunluğu **8 karakter**, maksimum uzunluk **72 bayt** (`len([]byte(password)) <= 72`) olarak zorunlu tutulur (`ValidateNewPassword`). 72 baytı aşan parolalar Bcrypt sessiz kesilme (truncation) açığını önlemek için `400 Bad Request (PASSWORD_TOO_LONG)` ile reddedilir.
   - Giriş (`POST /auth/login` ve `POST /admin/login`) sırasında da 72 bayt üstü girdiler reddedilerek DoS ve çakışma saldırıları engellenir.
2. **`users` ve `customers` Koleksiyonları Geriye Uyumlu `UnifiedAccount` Katmanı:**
   - Mevcut MongoDB veritabanındaki `users` ve `customers` koleksiyonları yıkıcı şekilde birleştirilmemiştir.
   - `internal/handlers/auth_customer.go` içindeki `UnifiedAccount` (`findAccountByEmail`, `findAccountByID`) katmanı her iki koleksiyondaki mevcut hesapları ve `bcrypt` parola hash'lerini koruyarak giriş, token yenileme, profil, adres ve favori işlemlerini çalıştırır.
3. **Hassas Logların Temizlenmesi:**
   - `Register`, `Login`, `CreateOrder` ve `UpdateProduct` içerisinde istek gövdesini (`raw body`), düz metin parolaları veya JWT secret bilgilerini terminale yazdıran tüm debug logları kaldırılmıştır.

---

## 2. JWT Güvenliği ve Atomik Refresh Token Rotation

1. **Açık `HS256` Algoritma ve İmza Doğrulaması:**
   - `internal/middleware/auth.go` içerisindeki `ParseAndValidateHS256Token` fonksiyonu `jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()})` kullanarak `alg: none` ve algoritma değiştirme saldırılarını kesin olarak reddeder.
   - Tutarlı kimlik doğrulaması için access token içerisine hem `userId` hem de `sub` claim'i yazılır ve her ikisi de doğrulanır (`ExtractUserIDFromClaims`).
2. **Admin ve Kullanıcı Yetki Ayrımı (`AdminAuth` vs `UserAuth`):**
   - `UserAuth`: Geçerli `HS256` access token zorunluluğu uygular (`401 Unauthorized`).
   - `AdminAuth`: Token yoksa veya geçersizse `401 Unauthorized`, token geçerli ancak `role != "admin"` ise `403 Forbidden` döndürür.
3. **Atomik Refresh Token Rotation, Hash Saklama ve Token Family Reuse Detection:**
   - Refresh token'lar veritabanında düz metin olarak saklanmaz; `sha256` özeti (`tokenHash`) ile `refresh_tokens` koleksiyonunda tutulur.
   - Her refresh token bir `familyId` ve benzersiz `jti` taşır.
   - `POST /auth/refresh` çağrısında token tüketimi MongoDB `FindOneAndUpdate` ile **tek atomik adımda** gerçekleşir:
     `{"tokenHash": hash, "revoked": false, "expiresAt": {"$gt": now}}` -> `{"$set": {"revoked": true, "revokedAt": now, "revokeReason": "rotated"}}`.
   - Eş zamanlı iki refresh isteğinden yalnızca biri başarılı olur (`200 OK`); diğeri zaten tüketilmiş token'a çarpar.
   - **Reuse Detection:** Tüketilmiş (`revoked: true`) bir refresh token tekrar kullanıldığında sistem `TOKEN_REUSE_DETECTED` olarak algılar ve ilgili `familyId` ile kullanıcıya ait **tüm aktif refresh token'ları anında iptal eder (`UpdateMany`)**.
   - **Stateless Access Token Notu:** Daha önce üretilmiş kısa ömürlü (`AccessTokenTTL`) access token'lar stateless JWT yapıları gereği süreleri dolana kadar geçerlidir; tüm refresh zinciri iptal edildiği için yeni access token üretilemez.

---

## 3. Sipariş Veri Sızıntısının Giderilmesi ve Yetkilendirme

- Korumasız `GET /orders` listelemesi tamamen kapatılmıştır.
- `GET /orders` ve `GET /user/orders` rotaları `middleware.UserAuth` arkasına alınmış olup yalnızca `{"userId": authenticatedUserID}` filtresiyle kullanıcının kendi siparişlerini döndürür.
- Tüm siparişlerin listelenmesi (`GET /admin/api/orders`) ve tekil sipariş detayı (`GET /admin/api/orders/:id`) `middleware.AdminAuth` koruması altındadır.
- Acil durumlar için `POST /orders` sipariş oluşturma akışını kesintiye uğratmadan yalnızca yetkisiz `GET`/`HEAD` isteklerini engelleyen Nginx kuralı [docs/go-backend-patch-plan.md](file:///Volumes/KIOXIA/herevemarket-app-2/docs/go-backend-patch-plan.md) dosyasında belgelenmiştir.

---

## 4. Sipariş Fiyat, Stok, Ödeme ve Transactional Idempotency Güvenliği

1. **Sunucu Tarafı Kuruş Bazlı Fiyat Hesaplaması:**
   - İstemciden gelen `price` ve `totalPrice` değerleri sipariş tutarı hesaplamasında **asla kullanılmaz**.
   - Ürün fiyatları MongoDB `products` koleksiyonundan okunur, `toKurus(amount)` ile `int64` kuruş değerine çevrilir.
   - `saleEnabled == true` ise `salePrice > 0 && salePrice < price` şartı doğrulanır; geçersiz kampanya fiyatı varsa sipariş reddedilir.
   - Pasif (`isActive: false`) veya silinmiş (`isDeleted: true`) ürünler siparişe eklenemez.
2. **Tek MongoDB Transaction İçinde Koşullu Atomik Stok Düşümü ve Idempotency:**
   - `session.WithTransaction` içerisinde her kalem için:
     `db.Collection("products").UpdateOne(sessCtx, bson.M{"_id": productID, "isDeleted": bson.M{"$ne": true}, "isActive": bson.M{"$ne": false}, "stock": bson.M{"$gte": qty}}, bson.M{"$inc": bson.M{"stock": -qty}})`
     çalıştırılır.
   - Herhangi bir üründe stok yetersizse (`MatchedCount == 0`) transaction otomatik rollback yapar; hiçbir ürünün stoğu düşmez ve sipariş kaydı oluşmaz.
   - Sipariş (`orders`) ve `idempotency_keys` tamamlanma durumu (`status: "completed"`, `responseBody`) aynı transaction içinde yazılır.
   - Yarım kalan (`status: "pending"` ve `lockedUntil <= now`) idempotency kayıtları kilit süresi dolduğunda atomik olarak devralınarak kurtarılır (crash recovery).
   - Aynı `Idempotency-Key` farklı bir sipariş içeriği (`requestHash`) ile gönderilirse `409 Conflict (IDEMPOTENCY_CONFLICT)` döner.
3. **Sipariş İptalinde Tek Seferlik Atomik Stok İadesi (`CancelOrderTransactional`):**
   - `status: "delivered"` olmuş siparişlerin iptal edilmesi `409 Conflict (ORDER_ALREADY_DELIVERED)` ile engellenir.
   - İptal işlemi `{"_id": orderID, "status": {"$ne": "delivered"}, "stockRestored": {"$ne": true}}` koşuluyla atomik `FindOneAndUpdate` kullanarak `stockRestored: true` işaretler ve ürün stoklarını tek transaction içinde yalnızca **1 kez** iade eder.
4. **Kapıda Nakit / Kapıda Kart Ödeme Doğrulaması ve Ham Kart Engeli:**
   - Ödeme yöntemi yalnızca `.id` alanı üzerinden `"cash"` veya `"card"` enum değerleriyle doğrulanır (etiket metni üzerinden `"kapı"` araması yapılmaz).
   - İstek gövdesinde `cardNumber`, `cvv`, `cvc`, `expiry`, `pan` gibi ham kart alanları bulunursa istek loglanmadan `400 Bad Request (INSECURE_CARD_PAYLOAD)` ile reddedilir.
