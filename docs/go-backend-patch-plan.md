# Canlı Go Backend Güvenlik Düzeltme ve Nginx Koruma Planı (Go Backend Patch Plan)

**Hedef Repository'ler:**
- `fethiaksit/herevemarket-backend-fixed` (`feat/faz00-security` branch — en güncel Go backend)
- `fethiaksit/herevemarket-backend` (`feat/faz00-security` branch — eski Go backend yedeği)

**Canlı Sunucu:** `https://api.herevemarket.com`  
**Kritik Problem:** Eski Go backend sürümünde (`herevemarket-backend/main.go:74`) `GET /orders` rotası kimlik doğrulama olmadan tüm müşterilerin siparişlerini döndürmekteydi. Ayrıca FAZ 00.1'de önerilen geçici Nginx `location = /orders { return 403; }` kuralı hem `GET` hem de `POST /orders` (sipariş oluşturma) isteklerini engellediği için **düzeltilmiştir**.

---

## 1. Go Kaynak Kodunda Uygulanan Kalıcı Düzeltme (`feat/faz00-security`)

Go backend (`main.go`, `internal/handlers/order_query.go`, `internal/handlers/public_order.go`) üzerinde aşağıdaki kalıcı düzeltmeler uygulanmış ve test edilmiştir:

1. **Korumasız `GET /orders` Kaldırıldı:**
   - `r.GET("/orders", middleware.UserAuth(env.JWTSecret), handlers.GetMyOrders(db))` olarak güncellendi. Artık `Authorization: Bearer <token>` olmadan çağrıldığında `401 Unauthorized` döner; geçerli kullanıcı token'ı ile çağrıldığında yalnızca `{"userId": authenticatedUserID}` filtresiyle ilgili kullanıcının kendi siparişlerini döndürür.
2. **Admin Sipariş Yönetimi (`AdminAuth`):**
   - `GET /admin/api/orders` -> `middleware.AdminAuth` arkasında tüm siparişleri sayfalı ve filtreli döndürür.
   - `GET /admin/api/orders/:id` -> `middleware.AdminAuth` arkasında sipariş detayını döndürür.
   - `PUT /admin/api/orders/:id/status` -> `middleware.AdminAuth` arkasında durum geçiş kurallarını (`pending` -> `approved`/`processing`/`shipped`/`delivered`/`cancelled`) uygular; `cancelled` durumunda stokları tek seferlik atomik transaction ile iade eder.
   - `DELETE /admin/api/orders/:id` -> `middleware.AdminAuth` arkasında siparişi iptal edip stok iadesi sağlar (`delivered` siparişlerin iptali `409 Conflict` ile engellenir).
   - Admin paneli arayüzü (`public/admin/orders.js`) halihazırda `const ORDERS_API_URL = "/admin/api/orders"` kullandığı için admin paneli `%100` uyumludur.
3. **Müşteri ve Misafir Sipariş Oluşturma (`POST` Rotaları Korundu):**
   - `POST /orders` -> Üye veya misafir siparişi oluşturur (sunucu tarafı kuruş bazlı fiyat doğrulaması, atomik stok düşümü, kalıcı `Idempotency-Key` desteği).
   - `POST /public/orders` ve `POST /orders/guest` -> IP rate-limit (`15 istek / dakika`) korumalı misafir sipariş uç noktaları.
   - `POST /orders/:id/cancel` ve `POST /user/orders/:id/cancel` -> Kullanıcının kendi siparişini güvenli şekilde iptal etmesini ve stokların tek seferlik iade edilmesini sağlar.

---

## 2. Düzeltilmiş Acil Nginx Katmanı Koruması (`POST /orders` İsteklerini Bozmadan)

> **ÖNEMLİ DÜZELTME:** `location = /orders` bloğunda doğrudan `return 403;` kullanmak `POST /orders` sipariş oluşturma isteklerini de engeller. Acil geçici Nginx koruması gerektiğinde **yalnızca yetkisiz `GET` ve `HEAD` istekleri** engellenmeli, `POST /orders` ve `OPTIONS` (CORS preflight) istekleri ile mevcut proxy header ve timeout ayarları birebir korunmalıdır.

### Adım 1: Mevcut Nginx Konfigürasyonunun Yedeklenmesi
Canlı sunucuda herhangi bir değişiklik yapmadan önce mevcut dosyayı zaman damgalı olarak yedekleyin:

```bash
sudo cp -a /etc/nginx/sites-available/herevemarket /etc/nginx/sites-available/herevemarket.bak.$(date +%Y%m%d_%H%M%S)
```

### Adım 2: Güvenli Nginx Konfigürasyon Diff / Yaması
`/etc/nginx/sites-available/herevemarket` (veya ilgili vhost dosyası) içerisindeki `server` bloğuna aşağıdaki `location = /orders` kuralını ekleyin:

```diff
 server {
     listen 443 ssl http2;
     server_name api.herevemarket.com;

+    # ACİL GEÇİCİ KORUMA: /orders üzerinde yalnızca Authorization başlığı olmayan
+    # GET ve HEAD sipariş listeleme isteklerini 401 ile reddet.
+    # POST /orders (sipariş oluşturma) ve OPTIONS (CORS) istekleri kesintisiz çalışır.
+    location = /orders {
+        set $block_unauth_orders_get 0;
+        if ($request_method = GET) {
+            set $block_unauth_orders_get 1;
+        }
+        if ($request_method = HEAD) {
+            set $block_unauth_orders_get 1;
+        }
+        if ($http_authorization != "") {
+            set $block_unauth_orders_get 0;
+        }
+        if ($block_unauth_orders_get = 1) {
+            add_header Content-Type application/json always;
+            return 401 '{"error":"unauthorized","message":"Giriş yapmanız gerekmektedir."}';
+        }
+
+        proxy_pass http://127.0.0.1:8080;
+        proxy_http_version 1.1;
+        proxy_set_header Host $host;
+        proxy_set_header X-Real-IP $remote_addr;
+        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
+        proxy_set_header X-Forwarded-Proto $scheme;
+        proxy_connect_timeout 60s;
+        proxy_send_timeout 60s;
+        proxy_read_timeout 60s;
+    }

     location / {
         proxy_pass http://127.0.0.1:8080;
         proxy_http_version 1.1;
         proxy_set_header Host $host;
         proxy_set_header X-Real-IP $remote_addr;
         proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
         proxy_set_header X-Forwarded-Proto $scheme;
         proxy_connect_timeout 60s;
         proxy_send_timeout 60s;
         proxy_read_timeout 60s;
     }
 }
```

### Adım 3: Konfigürasyon Doğrulama ve Yükleme (`nginx -t`)
```bash
sudo nginx -t && sudo systemctl reload nginx
```

### Adım 4: Doğrulama Test Komutları
1. **Yetkisiz `GET /orders` isteğinin reddedildiğini doğrulama (`401 Unauthorized`):**
   ```bash
   curl -i -X GET https://api.herevemarket.com/orders
   ```
2. **`POST /orders` sipariş oluşturma rotasının erişilebilir kaldığını doğrulama (`400 Bad Request` - boş body doğrulaması, 403/401 değil):**
   ```bash
   curl -i -X POST https://api.herevemarket.com/orders \
     -H "Content-Type: application/json" \
     -d '{}'
   ```
3. **Admin paneli sipariş rotasının (`GET /admin/api/orders`) yetkisiz erişime kapalı, admin token ile açık olduğunu doğrulama:**
   ```bash
   curl -i -X GET https://api.herevemarket.com/admin/api/orders
   ```

### Adım 5: Acil Rollback (Geri Alma) Komutları
Herhangi bir beklenmeyen durumda yedeklenen konfigürasyona saniyeler içinde dönmek için:

```bash
# En son yedeği geri yükle ve Nginx'i reload et
sudo cp -a /etc/nginx/sites-available/herevemarket.bak.* /etc/nginx/sites-available/herevemarket
sudo nginx -t && sudo systemctl reload nginx
```
