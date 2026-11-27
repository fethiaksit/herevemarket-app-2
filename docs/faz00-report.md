# FAZ 00, FAZ 00.1 & FAZ 00.2: Go Backend Güvenliği ve Final Entegrasyon Raporu

**Tarih:** 28 Kasım 2026  
**Projeler:**
- Mobil Uygulama: `fethiaksit/herevemarket-app-2` (`feat/faz00-security`)
- Birincil Güncel Go Backend: `fethiaksit/herevemarket-backend-fixed` (`feat/faz00-security`)
- Eski Go Backend: `fethiaksit/herevemarket-backend` (`feat/faz00-security`)
**Faz Durumu:** FAZ 00.2 Tamamlandı (FAZ 01'e Geçilmemiştir)

---

## 1. Yönetici Özeti

FAZ 00.2 kapsamında, FAZ 00 ve FAZ 00.1'de Node.js referans backend'inde geliştirilen tüm güvenlik mimarisi mevcut **Go/Gin (`herevemarket-backend-fixed`)** altyapısına taşınmış, mobil uygulama (`herevemarket-app-2`) Go backend sözleşmeleriyle `%100` uyumlu hale getirilmiş ve gerçek MongoDB 7.0 Replica Set (`rs0`) üzerinde hem birim hem entegrasyon hem de `-race` (veri yarışı) testleriyle doğrulanmıştır.

---

## 2. Go Backend Repository ve Canlı Sunucu Analizi

1. **Repository Farklılıkları:**
   - `fethiaksit/herevemarket-backend` (`main` HEAD: `f171a0c`, 25 Ocak 2026 02:42) üzerinde geliştirme durmuş; aynı gün 8 dakika sonra `fethiaksit/herevemarket-backend-fixed` başlatılarak 27 Şubat 2026'ya kadar (`89eaa58`) 32 ek PR ile admin sipariş paneli (`templates/admin/orders.html`), kampanya fiyatları (`saleEnabled`, `salePrice`), güvenli görsel yükleme (`product_upload.go`) ve müşteri/kullanıcı modelleri eklenmiştir.
   - En güncel ve aktif Go backend olan `herevemarket-backend-fixed` üzerinde `feat/faz00-security` branch'i oluşturulmuş, ayrıca `herevemarket-backend` deposuna da aynı `feat/faz00-security` branch'i push edilmiştir (`main` branch'lerine dokunulmamıştır).
2. **Canlı Sunucu (`api.herevemarket.com`) Durumu:**
   - `api.herevemarket.com` ve `zeytinerp.herevemarket.com` şu anda `18.196.143.141` IP'sine çözünmektedir.
   - `https://api.herevemarket.com/health` yanıtı (`{"success":true,"data":{"status":"ok"}}`) ve `/products` yanıtı (`404 {"success":false,"error":"endpoint not found"}`), aynı sunucudaki PostgreSQL/GORM tabanlı `zeytinerp-backend` servisinden dönmektedir.
   - Canlı sunucuda Nginx upstream yönlendirmesinin Go market backend container'ı (`port 8080`) yerine ZeytinERP servisine baktığı tespit edilmiş, kural gereği canlıda otomatik değişiklik yapılmadan bu durum raporlanmıştır.

---

## 3. Eski ve Yeni MongoDB BSON Şeması Karşılaştırması (Anonimleştirilmiş)

### 3.1. `users` ve `customers` Koleksiyonları
```json
// Eski `users` BSON Belgesi (Korundu)
{
  "_id": "ObjectId('...')",
  "email": "user@example.com",
  "passwordHash": "$2a$10$...",
  "name": "Örnek Kullanıcı",
  "phone": "05550000000",
  "addresses": [
    { "_id": "ObjectId('...')", "title": "Ev", "detail": "Örnek Mah. No:1", "note": "", "isDefault": true }
  ],
  "favorites": ["ObjectId('...')"],
  "createdAt": "2026-01-20T10:00:00Z"
}

// Eski `customers` BSON Belgesi (Korundu - UnifiedAccount ile Tam Uyumlu)
{
  "_id": "ObjectId('...')",
  "firstName": "Örnek",
  "lastName": "Müşteri",
  "email": "customer@example.com",
  "phone": "05551111111",
  "passwordHash": "$2a$10$...",
  "isActive": true,
  "addresses": [],
  "favorites": [],
  "createdAt": "2026-02-15T10:00:00Z",
  "updatedAt": "2026-02-15T10:00:00Z"
}
```

### 3.2. `orders` Koleksiyonu
```json
// FAZ 00.2 Sonrası Geriye Uyumlu `orders` BSON Belgesi
{
  "_id": "ObjectId('...')",
  "userId": "ObjectId('...')",
  "isGuest": false,
  "idempotencyKey": "1732740000-abc12345",
  "idempotencyScope": "user:6b0a008fc95deed79c752b56",
  "requestHash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "items": [
    {
      "productId": "ObjectId('...')",
      "name": "Örnek Ürün",
      "price": 349.90,
      "unitPrice": 349.90,
      "totalLinePrice": 699.80,
      "quantity": 2
    }
  ],
  "subtotal": 800.00,
  "discount": 100.20,
  "total": 699.80,
  "totalPrice": 699.80,
  "customer": {
    "title": "Ev",
    "detail": "Örnek Sokak No:5",
    "note": "Zile basmayın",
    "phone": "05550000000"
  },
  "paymentMethod": "card",
  "status": "pending",
  "stockRestored": false,
  "createdAt": "2026-11-28T01:00:00Z"
}
```

---

## 4. Git Geçmişi Secret Taraması ve Rotasyon Planı

> **Güvenlik Kuralı:** Tespit edilen hiçbir secret değeri bu raporda veya terminalde açık olarak yazdırılmamıştır. Git geçmişi yeniden yazılmamış ve force-push yapılmamıştır.

| Repository | Commit Hash | Tarih | Dosya Yolu | Sızan Secret Türü |
| :--- | :--- | :--- | :--- | :--- |
| `fethiaksit/herevemarket-app-2` | `b282cba96a50cedeca7f981ee963bd592d9fcb0a` | 2026-01-26 | `backend/src/index.js` | MongoDB Atlas SRV Bağlantı Dizesi (Kullanıcı & Parola) |
| `fethiaksit/herevemarket-app-2` | `ed36b15c46f06160f2df31ee4cbf6abd66131b42` | 2026-02-21 | `backend/src/index.js` | MongoDB Atlas SRV Bağlantı Dizesi |
| `fethiaksit/herevemarket-app-2` | `03cc9b6bd563f30b3b6c7205e2cf14476cf7c425` | 2026-02-21 | `backend/src/index.js` | MongoDB Atlas SRV Bağlantı Dizesi |
| `fethiaksit/herevemarket-backend` | `dc9252eb36f686e06e1f0e0a37941350ac73efbd` | 2026-01-11 | `herevemarket-app-main/backend/src/index.js` | MongoDB Atlas SRV Bağlantı Dizesi |
| `fethiaksit/herevemarket-backend` | `f8e7524c1b6a7aeaa9455c7095cdb5e850717938` | 2025-12-14 | `internal/config/env.go` | Hardcoded Fallback JWT Secret |
| `fethiaksit/herevemarket-backend` | `9f0041908899f22162ec9339cdd2f6f92df4f4f8` | 2025-12-20 | `internal/config/env.go` | Hardcoded Fallback JWT Secret |
| `fethiaksit/herevemarket-backend` | `32429998ab41e781340d169d0f2c296ef57bd3a3` | 2025-12-20 | `internal/config/env.go` | Hardcoded Fallback JWT Secret |

### Adım Adım Secret Rotasyon Planı:
1. **MongoDB Atlas Kullanıcı Rotasyonu:**
   - MongoDB Atlas -> *Database Access* menüsünden yalnızca ilgili veritabanında (`heremarket`) `readWrite` yetkisine sahip yeni bir kullanıcı (`herevemarket_prod_app`) oluşturun.
   - Canlı sunucudaki `.env` dosyasını yeni `MONGO_URI` ile güncelleyip Go servisini yeniden başlatın.
   - Eski Atlas kullanıcısının parolasını değiştirin veya kullanıcıyı silin.
2. **JWT ve Refresh Secret Rotasyonu:**
   - `openssl rand -hex 32` komutuyla iki ayrı 64 karakterlik anahtar üretip canlı sunucu `.env` dosyasında `JWT_SECRET` ve `REFRESH_TOKEN_SECRET` olarak tanımlayın.
   - **Etki:** Secret değiştiğinde mevcut açık mobil ve admin oturumları sonlanır; kullanıcıların bir kez yeniden giriş yapması gerekir.

---

## 5. Doğrulama ve Test Sonuçları

1. **Go Backend (`herevemarket-backend-fixed` — Commit `07a7e74`):**
   - `go vet ./...` -> **0 Uyarı / Başarılı**
   - `go build ./...` -> **Başarılı**
   - `go test -v ./...` -> **22/22 Test Başarılı (0 Hata, 0 Atlanan — Config + Handler Unit + 9 Gerçek MongoDB Replica Set Integration Test Fonksiyonu / 16 Uçtan Uca Senaryo)**
   - `go test -race ./...` -> **PASS (0 Veri Yarışı)**
2. **Mobil Uygulama (`herevemarket-app-2`):**
   - `npm ci` -> **Başarılı (743 Paket)**
   - `npm test` -> **5/5 Birim Test Başarılı (0 Hata, 0 Atlanan)**
   - `npx tsc --noEmit` -> **0 TypeScript Hatası**
   - `npx expo-doctor` -> **18/18 Kontrol Başarılı (Expo SDK 54 Uyumlu)**
   - `npx expo install --check` -> **Dependencies are up to date**
   - `npx expo export --platform ios --platform android` -> **Başarılı**
3. **Referans Node.js Backend (`herevemarket-app-2/backend`):**
   - `npm run test:unit` -> **21/21 Başarılı**
   - `npm run test:integration` -> **12/12 Başarılı**
