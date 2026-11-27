# Güvenlik Mimarisi ve Altyapı Raporu (Security Architecture)

Bu doküman Her Eve Market sisteminde FAZ 00 ve FAZ 00.1 kapsamında uygulanan güvenlik sertleştirme önlemlerini, kimlik doğrulama modellerini, veri koruma ilkelerini ve kredi kartı güvenliği standartlarını belgeler.

---

## 1. Kimlik Doğrulama ve Parola Güvenliği (Authentication)

1. **Parola Hashleme ve Bcrypt Sınır Koruması:**
   - Düz metin (plaintext) parola saklama ve doğrulama tamamen kaldırılmıştır.
   - Parolalar `bcryptjs` kütüphanesi kullanılarak 10 salt round ile hashlenmektedir (`backend/src/authStore.js`).
   - Yeni kayıtlarda minimum parola uzunluğu **8 karakter** olarak belirlenmiştir.
   - Bcrypt algoritmasının 72 baytlık sessiz kesilme (truncation) açığına karşı `Buffer.byteLength(password, "utf8") <= 72` kontrolü eklenmiştir. 72 baytı aşan girdiler `400 Bad Request` ile reddedilir.
   - Mevcut kullanıcıların parolaları bozulmamış, geriye dönük uyumluluk korunmuştur.
2. **E-Posta Normalizasyonu ve Çift Kayıt Engeli:**
   - E-posta adresleri `.toLowerCase().trim()` ile normalize edilir.
   - Aynı e-posta adresiyle kayıt yapılmak istendiğinde `409 Conflict` dönülerek mükerrer hesap oluşturulması engellenir.
3. **Rol İzolasyonu:**
   - İstemciden gelen `role` alanı kayıt ve profil güncellemelerinde ezilir; kullanıcıların kendi rollerini `admin` yapması sunucu tarafında engellenmiştir.
4. **Hassas Bilgi Gizliliği:**
   - Parolalar yanıt nesnelerinden (`delete user.password`) temizlenir; hata mesajlarında kullanıcı varlığına dair ipucu sızdırılmaz.

---

## 2. JWT Mimarisi ve Atomik Refresh Token Rotation

1. **İmza ve Algoritma Doğrulaması:**
   - Token'lar `HS256` algoritması ile imzalanır.
   - İmza kontrollerinde zamanlama saldırılarını (timing attack) önlemek amacıyla `crypto.timingSafeEqual` kullanılır (`backend/src/utils/tokens.js`).
2. **Access Token & Refresh Token Ayrımı:**
   - Access token geçerlilik süresi 15 dakikadır (`JWT_EXPIRES_IN=15m`).
   - Refresh token geçerlilik süresi 7 gündür (`REFRESH_TOKEN_EXPIRES_IN=7d`).
   - Tutarlı claim standardı belirlenmiş olup hem `sub` hem de `userId` alanlarına kullanıcı tekil kimliği atanır.
3. **Atomik Refresh Token Rotation & Token Family:**
   - Refresh token'lar veritabanında düz metin olarak değil, `crypto.createHash('sha256')` ile SHA-256 özeti olarak saklanır (`backend/src/models/refreshToken.js`).
   - Token tüketimi MongoDB transaction ve koşullu sorgu (`findOneAndUpdate({ tokenHash: oldHash, revoked: false, expiresAt: { $gt: now } })`) ile **tamamen atomik** hale getirilmiştir. Eş zamanlı iki istekte yalnızca biri başarılı olur.
   - **Reuse Detection (Token Hırsızlığı Koruması):** İptal edilmiş bir refresh token tekrar kullanılmak istendiğinde sistem alarm verir ve o kullanıcıya/token ailesine ait tüm aktif refresh token'lar anında iptal edilir (`revoked = true`).
   - **Access Token Geçerlilik Durumu Notu:** Önceden verilmiş olan 15 dakikalık access token'lar süreleri dolana kadar çalışır (dağıtık sistemlerde stateless JWT mantığı gereği). İleriki fazlarda anında küresel iptal gerekiyorsa Redis tabanlı bir access token kara listesi (denylist) eklenebilir.
4. **Mobil Güvenli Depolama (Expo Secure Store - Sıfır AsyncStorage Fallback):**
   - Mobil uygulamada token'lar donanımsal şifreli `expo-secure-store` içerisinde saklanır (`src/services/auth/tokenStorage.ts`).
   - **Kritik Düzeltme:** Güvensiz `AsyncStorage`'a token fallback yazımı tamamen kaldırılmıştır. SecureStore donanımsal olarak desteklenmiyorsa (web vb.), oturum diske yazılmaksızın yalnızca geçici bellekte (in-memory) tutulur.
   - Uygulama başlangıcında unencrypted AsyncStorage taranarak eski token kayıtları (`herevemarket_access_token`, `@auth_token` vb.) hedeflenmiş olarak silinir. Sepet (`@cart_items`) ve adres verileri kesinlikle korunur.

---

## 3. Yetkilendirme ve Veri İzolasyonu (Authorization)

1. **Uç Nokta Seviyeleri:**
   - `Public`: Ürün ve kategori listeleme, kampanya görüntüleme, kayıt, giriş ve kontrollü misafir siparişi.
   - `UserAuth`: Profil, adresler, favoriler ve kendi siparişleri. Başka kullanıcıların sipariş veya adres kimlikleriyle sorgu yapılması engellenmiştir (`403 Forbidden` / `404 Not Found`).
   - `AdminAuth`: Ürün ekleme/düzenleme/silme, tüm siparişleri listeleme ve sipariş durumu güncelleme.
2. **Canlı Go Backend Açığı ve Önlem:**
   - Canlı Go backend üzerinde `GET /orders` endpoint'inin kimlik doğrulamasız çalıştığı tespit edilmiştir. Node.js backend'de bu rota `UserAuth` zorunluluğuna bağlanmıştır. Go backend için de uygulanabilir yama ve Nginx kuralı hazırlanmıştır ([docs/go-backend-patch-plan.md](file:///home/antigravity/fethiaksit/herevemarket-app-2/docs/go-backend-patch-plan.md)).

---

## 4. Sipariş, Fiyat, Stok ve Kalıcı Idempotency Güvenliği

1. **Sunucu Taraflı Fiyat Bütünlüğü:**
   - İstemciden gelen birim fiyatlar yok sayılır; fiyatlar doğrudan MongoDB `Product` kayıtlarından okunur.
   - Aktif ve geçerli kampanya fiyatı varsa (`saleEnabled: true` ve `0 < salePrice < price`), indirimli fiyat uygulanır.
   - Fiyatlar kuruş tamsayısına dönüştürülerek (`Math.round(price * 100)`) hesaplanır ve ondalık yuvarlama hataları engellenir.
2. **Koşullu Atomik Stok Azaltma:**
   - Ürün stokları MongoDB üzerinden koşullu atomik sorgu ile düşülür:
     `Product.findOneAndUpdate({ _id: id, stock: { $gte: qty }, isActive: true }, { $inc: { stock: -qty } })`.
   - Yetersiz stokta işlem `409 Conflict` ile reddedilir ve tüm transaction geri alınır (rollback).
3. **Kalıcı Veritabanı Tabanlı Idempotency:**
   - Bellek tabanlı geçici önbellek yerine `IdempotencyKey` MongoDB koleksiyonu oluşturulmuştur.
   - İstek içeriğinin SHA-256 canonical hash'i (`requestHash`) saklanır.
   - Aynı anahtarla farklı istek gönderilirse `409 Conflict (IDEMPOTENCY_CONFLICT)` fırlatılır.
   - Aynı anahtarla yapılan mükerrer isteklerde işlem tekrarlanmaz; veritabanındaki sipariş özeti döner.
   - Mobil uygulamada ağ kesintisi sonrasında aynı sipariş anahtarı korunur; başarılı sipariş sonrası anahtar temizlenir.
4. **Sipariş İptali ve Güvenli Stok İadesi:**
   - `cancelOrderAndRestock` servisi sipariş durumunu tek transaction'da `cancelled` yapar ve stokları `$inc` ile iade eder.
   - Zaten iptal edilmiş siparişin mükerrer iptali (`ALREADY_CANCELLED`) ve teslim edilmiş siparişin iptali (`DELIVERED_CANNOT_BE_CANCELLED`) engellenmiştir.

---

## 5. Ödeme ve Kredi Kartı Güvenliği (PCI-DSS Uyumu)

1. **Ham Kart Bilgisi Girişinin Kapatılması:**
   - Kart numarası, son kullanma tarihi ve CVV giriş alanları kapatılmıştır.
   - İstek gövdesinde `cardNumber`, `cvv` gibi alanlar gönderilirse backend isteği `400 Bad Request (INSECURE_CARD_PAYLOAD)` ile reddeder ve kesinlikle loglamaz.
2. **Ödeme Yöntemi Normalizasyon Düzeltmesi:**
   - Metin arama (`kapı` kontrolü) kaldırılmış; `cash` (Kapıda Nakit) ve `card` (Kapıda Kart) olarak net enum ayrımı yapılmıştır. "Kapıda Kart ile Ödeme"nin yanlışlıkla nakit olarak kaydedilmesi engellenmiştir.
3. **Cihaz Depolama Temizliği (Storage Sanitizer):**
   - Uygulama açılışında `sanitizeCardStorage` çalışarak eski sürümlerden kalmış olabilecek kart anahtarlarını siler.
