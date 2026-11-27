# API Sözleşmesi ve Uç Nokta Dokümantasyonu (API Contract)

Bu doküman Her Eve Market Node.js yetkili backend servisinin sunduğu tüm uç noktaları, yetki düzeylerini, istek/yanıt şemalarını ve hata kodlarını tanımlar.

---

## 1. Yetki Düzeyleri (Authorization Levels)

1. **Public (Herkese Açık):** Kimlik doğrulama gerektirmez. (Ürün listeleme, kategoriler, kayıt, giriş, misafir siparişi, sağlık kontrolleri).
2. **Authenticated User (Oturum Açmış Kullanıcı):** `Authorization: Bearer <access_token>` başlığı zorunludur. Kullanıcı yalnızca kendi kaynaklarına erişebilir.
3. **Admin (Yönetici):** `x-admin-key: <ADMIN_SECRET_KEY>` veya admin rolüne sahip kullanıcı token'ı zorunludur.

---

## 2. API Uç Noktaları Özeti

### 2.1. Kimlik Doğrulama & Oturum (`/auth`)

#### `POST /auth/register` (Public)
Kullanıcı kaydı oluşturur.
- **Rate Limit:** 10 istek / 15 dakika
- **İstek Gövdesi:**
  ```json
  {
    "name": "Ahmet Yılmaz",
    "email": "ahmet@example.com",
    "password": "GucluSifre123"
  }
  ```
- **Başarılı Yanıt (201 Created):**
  ```json
  {
    "success": true,
    "user": { "id": "67...", "name": "Ahmet Yılmaz", "email": "ahmet@example.com", "role": "customer" },
    "token": "eyJhbGciOi...",
    "refreshToken": "eyJhbGciOi..."
  }
  ```
- **Hata Yanıtları:**
  - `400 Bad Request`: `{"success": false, "error": "Geçerli bir ad soyad giriniz."}`
  - `409 Conflict`: `{"success": false, "error": "Bu e-posta adresiyle kayıtlı bir hesap zaten var."}`

#### `POST /auth/login` (Public)
Kullanıcı girişi yapar.
- **Rate Limit:** 10 istek / 15 dakika
- **İstek Gövdesi:**
  ```json
  {
    "email": "ahmet@example.com",
    "password": "GucluSifre123"
  }
  ```
- **Başarılı Yanıt (200 OK):**
  ```json
  {
    "success": true,
    "user": { "id": "67...", "name": "Ahmet Yılmaz", "email": "ahmet@example.com", "role": "customer" },
    "token": "eyJhbGciOi...",
    "refreshToken": "eyJhbGciOi..."
  }
  ```
- **Hata Yanıtları:**
  - `401 Unauthorized`: `{"success": false, "error": "E-posta veya şifre hatalı."}`

#### `POST /auth/refresh` (Public)
Süresi dolan access token'ı geçerli bir refresh token ile yeniler. Tek kullanımlık token rotasyonu (rotation) uygular.
- **İstek Gövdesi:**
  ```json
  {
    "refreshToken": "eyJhbGciOi..."
  }
  ```
- **Başarılı Yanıt (200 OK):**
  ```json
  {
    "success": true,
    "token": "yeni_access_token",
    "refreshToken": "yeni_refresh_token"
  }
  ```
- **Hata Yanıtı (401 Unauthorized):**
  - Token süresi dolmuş veya kullanılmışsa: `{"success": false, "error": "Geçersiz veya süresi dolmuş oturum. Lütfen tekrar giriş yapın."}`

#### `GET /auth/me` (Authenticated User)
Giriş yapmış kullanıcının profil bilgilerini getirir.
- **Başarılı Yanıt (200 OK):**
  ```json
  {
    "success": true,
    "user": { "id": "67...", "name": "Ahmet Yılmaz", "email": "ahmet@example.com", "role": "customer" }
  }
  ```

#### `POST /auth/logout` (Authenticated User)
Kullanıcının refresh token'ını iptal eder ve oturumunu sonlandırır.
- **İstek Gövdesi:** `{"refreshToken": "..."}` (opsiyonel)
- **Başarılı Yanıt (200 OK):** `{"success": true, "message": "Çıkış yapıldı."}`

---

### 2.2. Ürünler & Kategoriler (`/products`, `/categories`)

#### `GET /products` (Public)
Ürün kataloğunu listeler.
- **Query Parametreleri:**
  - `category`: Kategoriye göre filtrele
  - `search`: Başlık ve açıklamada arama yap
  - `featured`: `true` ise öne çıkan veya kampanyalı ürünleri getir
  - `page`: Sayfa numarası (varsayılan: 1)
  - `limit`: Sayfa başı ürün adedi (varsayılan: 50, maks: 100)
- **Başarılı Yanıt (200 OK):**
  ```json
  {
    "success": true,
    "count": 24,
    "total": 120,
    "page": 1,
    "data": [
      {
        "_id": "6745...",
        "id": "6745...",
        "name": "Tam Yağlı Süt 1L",
        "price": 38.50,
        "salePrice": 34.90,
        "saleEnabled": true,
        "stock": 150,
        "unit": "adet",
        "category": "Süt & Kahvaltılık",
        "imageUrl": "https://..."
      }
    ]
  }
  ```

#### `GET /categories` (Public)
Tüm aktif kategorileri ve alt kategorileri listeler.

---

### 2.3. Sipariş Yönetimi (`/orders`)

#### `POST /orders` (Authenticated User)
Giriş yapmış kullanıcı adına sipariş oluşturur.
- **Güvenlik Kuralı:** İstemciden gelen `price` bilgileri yok sayılır. Fiyatlar ve ara toplamlar veritabanındaki güncel ürün kayıtlarından kuruş hassasiyetinde (`Math.round(price * 100)`) hesaplanır.
- **İstek Başlığı:** `Idempotency-Key: <UUID>` (isteğe bağlı ancak mükerrer sipariş önleme için önerilir)
- **İstek Gövdesi:**
  ```json
  {
    "items": [
      { "productId": "6745...", "quantity": 2 }
    ],
    "deliveryAddress": {
      "addressTitle": "Evim",
      "fullAddress": "Örnek Mah. Çiçek Sok. No:5 D:3",
      "city": "İstanbul",
      "district": "Kadıköy"
    },
    "paymentMethod": "cash",
    "orderNotes": "Lütfen zili çalmayın."
  }
  ```
- **Başarılı Yanıt (201 Created):**
  ```json
  {
    "success": true,
    "order": {
      "id": "ORD-1732...",
      "status": "pending",
      "totalAmount": 69.80,
      "items": [ ... ],
      "deliveryAddress": { ... },
      "paymentMethod": "cash"
    }
  }
  ```

#### `GET /orders` (Authenticated User)
Kullanıcının geçmiş siparişlerini listeler.
- **Güvenlik Kuralı:** Kullanıcı yalnızca kendi siparişlerini görebilir. Başka kullanıcıların siparişlerine erişim engellenmiştir.

#### `GET /orders/:id` (Authenticated User)
Belirli bir siparişin detayını döner. Kullanıcı siparişin sahibi değilse `403 Forbidden` veya `404 Not Found` döner.

#### `POST /orders/guest` (Public)
Kullanıcı hesabı oluşturmadan misafir siparişi verilmesini sağlar.
- **Rate Limit:** 5 istek / 15 dakika
- **İstek Gövdesi:**
  ```json
  {
    "customer": {
      "name": "Mehmet Kaya",
      "phone": "05551234567"
    },
    "items": [
      { "productId": "6745...", "quantity": 1 }
    ],
    "deliveryAddress": {
      "addressTitle": "İş Yeri",
      "fullAddress": "Barbaros Bulvarı No:12 Levent",
      "city": "İstanbul",
      "district": "Beşiktaş"
    },
    "paymentMethod": "card"
  }
  ```

---

### 2.4. Kullanıcı Profil & Adres & Favoriler (`/user`)

- `GET /user/addresses` (Authenticated): Kullanıcının kayıtlı adresleri.
- `POST /user/addresses` (Authenticated): Yeni adres ekler.
- `DELETE /user/addresses/:id` (Authenticated): Adres siler.
- `GET /user/favorites` (Authenticated): Kullanıcının favori ürünleri.
- `POST /user/favorites/:productId` (Authenticated): Favorilere ekler.
- `DELETE /user/favorites/:productId` (Authenticated): Favorilerden çıkarır.

---

### 2.5. Yönetici Uç Noktaları (`/admin`)

- `GET /admin/orders`: Tüm siparişleri filtreli ve sayfalanmış olarak listeler.
- `GET /admin/orders/:id`: Herhangi bir siparişin tam detayını görüntüler.
- `PATCH /admin/orders/:id/status`: Sipariş durumunu günceller (`pending`, `processing`, `shipped`, `delivered`, `cancelled`).
- `POST /admin/orders/:id/cancel`: Siparişi iptal eder ve stokları iade eder.
- `POST /products`: Yeni ürün oluşturur (Admin rolü gereklidir).
- `PUT /products/:id`: Ürün bilgilerini ve stok miktarını günceller.
- `DELETE /products/:id`: Ürünü pasife alır veya siler.
