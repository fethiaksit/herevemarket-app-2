# Backend Mimari Karar Dokümanı (ADR: Backend Architecture Decision)

**Tarih:** 28 Kasım 2026  
**Durum:** Doğrulama Bekleyen Öneri — Go Backend'in Korunması ve Sertleştirilmesi Önerilmektedir (Production Değişikliği Kullanıcı Onayına Bağlıdır)  
**Faz:** FAZ 00.2 — Go Backend Güvenliği ve Final Entegrasyon  
**İlgili Repository'ler:**
- Mobil Uygulama: `fethiaksit/herevemarket-app-2` (`feat/faz00-security`)
- Birincil Güncel Go Backend: `fethiaksit/herevemarket-backend-fixed` (`feat/faz00-security`)
- Eski Go Backend: `fethiaksit/herevemarket-backend` (`feat/faz00-security`)

---

## 1. Yönetici Özeti ve Mimari Öneri

FAZ 00 ve FAZ 00.1 kapsamında Node.js/Express (`herevemarket-app-2/backend`) üzerinde geliştirilen tüm kurumsal güvenlik kontrolleri (atomik refresh token rotation, token family & reuse detection, sunucu tarafı kuruş bazlı fiyat doğrulaması, MongoDB transaction içinde koşullu atomik stok düşümü, kalıcı veritabanı tabanlı idempotency, sipariş iptalinde tek seferlik stok iadesi, kapıda kart/nakit enum doğrulaması ve katı ortam izolasyonu) FAZ 00.2 kapsamında **mevcut Go/Gin backend (`herevemarket-backend-fixed`) içerisine eksiksiz olarak uygulanmış ve gerçek MongoDB Replica Set (`rs0`) üzerinde doğrulanmıştır.**

**Önerilen Mimari Karar:**
- **Go/Gin Backend'in (`herevemarket-backend-fixed`) korunması ve güvenli hale getirilmiş `feat/faz00-security` sürümünün ana backend olarak kullanılması önerilen mimari karardır.**
- Mobil repo içerisindeki Node.js backend (`herevemarket-app-2/backend`) silinmemiş, güvenlik referans uygulaması olarak korunmuştur; ancak canlıya **deploy edilmemelidir**.
- Canlı sunucuda (`api.herevemarket.com`) kullanıcı onayı olmadan hiçbir otomatik deployment veya Nginx değişikliği yapılmamıştır.

---

## 2. Go Backend Repository ve Canlı Sunucu İnceleme Bulguları

### 2.1. `herevemarket-backend` vs `herevemarket-backend-fixed` Karşılaştırması
Her iki Go repository'si commit geçmişi ve kaynak kod düzeyinde incelenmiştir:

| Kriter | `fethiaksit/herevemarket-backend` | `fethiaksit/herevemarket-backend-fixed` |
| :--- | :--- | :--- |
| **Son Commit (`main`)** | `f171a0c` (25 Ocak 2026 02:42 +0300) | `89eaa58` (27 Şubat 2026 04:18 +0300) |
| **Geliştirme Geçmişi** | 25 Ocak 2026'da durdurulmuş (PR #25). | 25 Ocak 2026 02:50'de `herevemarket-backend`'in son halinden başlatılmış, üzerine **32 ek PR (PR #1 .. PR #32)** merge edilmiş. |
| **Admin Sipariş Yönetimi** | Eski: `r.GET("/orders")` korumasız, `admin/orders.html` yok. | `GET /admin/api/orders`, `GET /admin/api/orders/:id`, `PUT /admin/api/orders/:id/status` ve `templates/admin/orders.html` mevcut. |
| **Kampanya / İndirim (`saleEnabled`, `salePrice`)** | Yok (`price` tek alan). | `saleEnabled`, `salePrice`, `isOnSale` ve `effectiveProductPrice` mevcut. |
| **Görsel Yükleme Dizini** | `/app/public/uploads/products` (`docker-compose.yml`: `/var/lib/herevemarket/uploads:/app/public/uploads`). | Aynı dizin ve güvenli dosya doğrulama (`product_upload.go`). |

**Sonuç:** `fethiaksit/herevemarket-backend-fixed` açık şekilde en güncel ve aktif geliştirilen Go backend repository'sidir. FAZ 00.2 güvenlik sertleştirmeleri `herevemarket-backend-fixed` üzerinde `feat/faz00-security` branch'inde tamamlanmış, ayrıca olası deployment karışıklıklarını önlemek amacıyla aynı güvenli branch `herevemarket-backend` repository'sine de `feat/faz00-security` olarak push edilmiştir (`main` branch'lerine dokunulmamıştır).

### 2.2. Canlı Sunucu (`api.herevemarket.com`) Doğrulama ve Belirsizlik Raporu
Canlı ortamda hiçbir müşteri verisi çekilmeden yalnızca zararsız durum uç noktaları (`/health`, `/products`, `/admin/login`) kontrol edilmiştir:
- `api.herevemarket.com` ve `zeytinerp.herevemarket.com` alan adlarının her ikisi de şu anda `18.196.143.141` (`nginx/1.24.0 (Ubuntu)`) IP adresine yönlenmektedir (eski EC2 IP'si `52.57.82.30` kapalıdır).
- `https://api.herevemarket.com/health` isteği `{"success":true,"data":{"status":"ok"}}` ve `https://api.herevemarket.com/products` isteği `404 {"success":false,"error":"endpoint not found"}` yanıtı dönmektedir. Bu yanıt formatı MongoDB tabanlı Go market backend'ine değil, aynı sunucuda çalışan PostgreSQL/GORM tabanlı **`zeytinerp-backend`** servisine (`internal/handlers/response.go`) aittir.
- **Belirsizlik Uyarısı:** Canlı sunucudaki (`18.196.143.141`) Nginx reverse proxy şu anda `api.herevemarket.com` trafiğini Go market container'ı (`herevemarket-backend`, port `8080`) yerine ZeytinERP container'ına yönlendirmektedir veya Go market container'ı sunucuda farklı bir portta/durumda beklemektedir. Bu nedenle kural gereği canlı sunucuda hiçbir otomatik işlem yapılmamış; belirsizlik kullanıcıya raporlanmıştır.

---

## 3. Veri Modelleri, BSON Şeması ve Geriye Dönük Uyumluluk

### 3.1. `users` ve `customers` Koleksiyonları (`UnifiedAccount` Katmanı)
Go backend geçmişinde iki farklı kayıt akışı (`registerUser` -> `users` koleksiyonu, `registerCustomer` -> `customers` koleksiyonu) bulunduğu tespit edilmiştir:
- `users` koleksiyonu: `_id`, `email`, `passwordHash`, `name`, `phone`, `role`, `addresses`, `favorites`, `createdAt`, `updatedAt`.
- `customers` koleksiyonu: `_id`, `email`, `passwordHash`, `firstName`, `lastName`, `phone`, `isActive`, `createdAt`, `updatedAt`.
- **Çözüm:** İki koleksiyon veritabanında körü körüne birleştirilmemiş (veri kaybı riski sıfırlanmıştır). Bunun yerine Go backend'de `UnifiedAccount` (`findAccountByEmail`, `findAccountByID`) katmanı oluşturularak hem `users` hem de `customers` koleksiyonundaki mevcut hesapların mevcut `bcrypt` parola hash'leriyle kesintisiz giriş yapması, profil görüntülemesi/düzenlemesi, adres ve favori işlemlerini kullanabilmesi sağlanmıştır.

### 3.2. Sipariş (`orders`) BSON Şeması Uyumluluğu
Mevcut sipariş kayıtlarını ve admin panelini bozmamak için tüm mevcut BSON alanları (`_id`, `userId`, `items`, `totalPrice`, `customer.title`, `customer.detail`, `customer.note`, `paymentMethod`, `status`, `createdAt`, `updatedAt`) birebir korunmuş; yeni güvenlik alanları (`isGuest`, `idempotencyKey`, `idempotencyScope`, `requestHash`, `subtotal`, `discount`, `total`, `stockRestored`, `cancelledAt`, `items[].unitPrice`, `items[].totalLinePrice`) `omitempty` ile geriye uyumlu olarak eklenmiştir.

---

## 4. Onay ve Geçiş Süreci

1. `herevemarket-backend-fixed` repository'sindeki `feat/faz00-security` branch'i incelenir.
2. Canlı sunucuda (`18.196.143.141`) `herevemarket-backend` Docker container'ının durumu ve Nginx upstream yönlendirmesi kontrol edilir.
3. Kullanıcı onayı sonrasında `feat/faz00-security` branch'inden derlenen Go imajı devreye alınır.
