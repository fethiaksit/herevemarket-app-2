# Güvenlik Mimarisi ve Altyapı Raporu (Security Architecture)

Bu doküman Her Eve Market sisteminde FAZ 00 kapsamında uygulanan güvenlik sertleştirme önlemlerini, kimlik doğrulama modellerini, veri koruma ilkelerini ve kredi kartı güvenliği standartlarını belgeler.

---

## 1. Kimlik Doğrulama ve Parola Güvenliği (Authentication)

1. **Parola Hashleme (Bcrypt):**
   - Düz metin (plaintext) parola saklama ve doğrulama tamamen kaldırılmıştır.
   - Parolalar `bcryptjs` kütüphanesi kullanılarak en az 10 salt round ile hashlenmektedir (`backend/src/authStore.js`).
   - Parola minimum uzunluğu 6 karakter olarak sunucu tarafında zorunlu tutulmuştur.
2. **E-Posta Normalizasyonu ve Çift Kayıt Engeli:**
   - E-posta adresleri `.toLowerCase().trim()` ile normalize edilir.
   - Aynı e-posta adresiyle kayıt yapılmak istendiğinde veritabanı sorgusuyla kontrol edilir ve `409 Conflict` dönülerek mükerrer hesap oluşturulması engellenir.
3. **Rol İzolasyonu:**
   - İstemciden gelen `role` alanı kayıt ve profil güncellemelerinde ezilir; kullanıcıların kendi rollerini `admin` yapması sunucu tarafında imkansızdır.
4. **Hassas Bilgi Gizliliği:**
   - Parolalar yanıt nesnelerinden (`delete user.password`) temizlenir; hata mesajlarında kullanıcı varlığına dair ipucu sızdırılmaz ("E-posta veya şifre hatalı" genel mesajı verilir).

---

## 2. JWT Mimarisi ve Refresh Token Rotation

1. **İmza ve Algoritma Doğrulaması:**
   - Token'lar `HS256` algoritması ile imzalanır.
   - İmza kontrollerinde zamanlama saldırılarını (timing attack) önlemek amacıyla `crypto.timingSafeEqual` kullanılır (`backend/src/utils/tokens.js`).
2. **Access Token & Refresh Token Ayrımı:**
   - Access token geçerlilik süresi 15 dakikadır (`JWT_EXPIRES_IN=15m`).
   - Refresh token geçerlilik süresi 7 gündür (`REFRESH_TOKEN_EXPIRES_IN=7d`).
   - Tutarlı claim standardı belirlenmiş olup hem `sub` hem de `userId` alanlarına kullanıcı tekil kimliği atanır.
3. **Refresh Token Rotation (Tek Kullanımlık Yenileme):**
   - Refresh token'lar veritabanında düz metin olarak değil, `crypto.createHash('sha256')` ile SHA-256 özeti olarak saklanır (`backend/src/models/refreshToken.js`).
   - Her token yenileme isteğinde eski refresh token iptal edilir (`revoked = true`) ve yeni bir çift (access + refresh) üretilir.
   - **Reuse Detection (Token Hırsızlığı Koruması):** İptal edilmiş bir refresh token tekrar kullanılmak istendiğinde sistem alarm verir ve o kullanıcıya ait tüm aktif refresh token'lar iptal edilerek oturumu derhal sonlandırılır.
4. **Mobil Güvenli Depolama (Expo Secure Store):**
   - Mobil uygulamada token'lar `expo-secure-store` içerisinde donanımsal şifreli alanda saklanır (`src/services/auth/tokenStorage.ts`). Desteklenmeyen ortamlarda (web vb.) AsyncStorage fallback'i kontrollü olarak devreye girer.
5. **Eş Zamanlı İstek ve Mutex Yönetimi:**
   - 401 hatası alındığında mobil API istemcisi (`src/services/api/authedClient.ts`) aynı anda tek bir refresh isteği tetikler (`refreshAccessToken` mutex). Diğer bekleyen istekler yeni token ile sıraya alınıp tek seferde güvenle yinelenir.

---

## 3. Yetkilendirme ve Veri İzolasyonu (Authorization)

1. **Uç Nokta Seviyeleri:**
   - `Public`: Ürün ve kategori listeleme, kampanya görüntüleme, kayıt, giriş ve kontrollü misafir siparişi.
   - `UserAuth`: Profil, adresler, favoriler ve kendi siparişleri. Başka kullanıcıların sipariş veya adres kimlikleriyle sorgu yapılması durumunda `403 Forbidden` / `404 Not Found` döner.
   - `AdminAuth`: Ürün ekleme/düzenleme/silme, tüm siparişleri listeleme ve sipariş durumu güncelleme.
2. **Eski Go Backend Açığının Bertaraf Edilmesi:**
   - Eski Go servisinde tespit edilen korumasız `GET /orders` rotası Node.js backend'de `UserAuth` zorunluluğuna bağlanmıştır. Tüm siparişlerin genel listesi ise sadece `GET /admin/orders` altında admin anahtarıyla erişilebilir kılınmıştır.

---

## 4. Sipariş, Fiyat ve Stok Güvenliği

1. **Fiyat Manipülasyonunun Önlenmesi:**
   - Mobil istemciden gönderilen birim fiyatlar sunucu tarafından **kesinlikle dikkate alınmaz**.
   - Fiyatlar doğrudan veritabanındaki `Product` kayıtlarından okunur. Ürün kampanyada ise (`saleEnabled: true` ve `salePrice > 0`), kampanya fiyatı geçerli sayılır.
2. **Kuruş Hassasiyetinde Tamsayı Aritmetiği:**
   - Ondalıklı sayı yuvarlama hatalarını (`0.1 + 0.2 = 0.30000000000000004`) önlemek amacıyla tüm tutarlar kuruş tamsayısına dönüştürülerek toplanır (`Math.round(price * 100)`), ardından toplam 100'e bölünür.
3. **Atomik Stok Güncellemesi:**
   - Sipariş oluşturulurken ürün stokları MongoDB üzerinden atomik `$inc: { stock: -qty }` operasyonu ile düşülür. Yetersiz stok durumunda sipariş engellenir ve `409 Conflict` döner.
4. **Idempotency (Mükerrer İstek Koruması):**
   - Ağ kesintisi veya kullanıcının butona çift basması sonucu oluşabilecek mükerrer siparişleri önlemek için `Idempotency-Key` başlığı desteklenir. Aynı anahtarla gelen ikinci istek siparişi tekrar oluşturmaz, mevcut sipariş özetini döner.

---

## 5. Ödeme ve Kredi Kartı Güvenliği (PCI-DSS Uyumu)

1. **Ham Kart Bilgisi Toplanmasının Kaldırılması:**
   - Uygulama içerisinde daha önce yer alan kart numarası, son kullanma tarihi ve CVV giriş alanları kapatılmıştır (`src/screens/flow/AddCardScreen.tsx`).
   - Kullanıcıya PayTR lisanslı ödeme altyapısının yakında ekleneceği ve şu anda **Kapıda Nakit** ve **Kapıda Kart ile Ödeme** seçeneklerinin geçerli olduğu açıkça belirtilmektedir.
2. **Cihaz Depolama Temizliği (Storage Sanitizer):**
   - Uygulama başlatılırken `src/utils/sanitizeStorage.ts` devreye girer; yerel `AsyncStorage` ve `SecureStore` taranarak geçmiş sürümlerden kalmış olabilecek kart numaraları (`@saved_cards`, `card_number`, `cvv` vb.) kalıcı olarak silinir.
   - Sepet, tema ve kullanıcı oturum token'ları bu temizlikten kesinlikle etkilenmez.
3. **Sunucu Tarafı Güvencesi:**
   - Sipariş ve ödeme modellerinde hiçbir kart numarası, son kullanma tarihi veya güvenlik kodu alanı bulunmaz. Kabul edilen değerler yalnızca `cash` ve `card` (kapıda ödeme) ile sınırlıdır.
