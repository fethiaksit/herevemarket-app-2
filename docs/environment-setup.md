# Ortam Yapılandırma ve Kurulum Dokümanı (Environment Setup Guide)

Bu doküman Her Eve Market projesinin **Go/Gin Backend (`herevemarket-backend-fixed`)** ve **React Native / Expo Mobil Uygulaması (`herevemarket-app-2`)** için Development, Test, Staging ve Production ortamlarının kurulumunu, katı ortam izolasyonu kurallarını ve Mac üzerinde iOS/Android test adımlarını açıklar.

---

## 1. Ortam İzolasyonu Mimarisi

| Ortam (`APP_ENV`) | Mobil API Base URL | MongoDB Veritabanı Adı (`DB_NAME`) | MongoDB Bağlantı Kuralı | Secret Politikası |
| :--- | :--- | :--- | :--- | :--- |
| **development** | iOS Sim: `http://127.0.0.1:8080`<br>Android Emu: `http://10.0.2.2:8080`<br>Fiziksel Cihaz: `http://<MAC_LAN_IP>:8080` | `herevemarket_dev` | Yalnızca yerel host allowlist (`127.0.0.1`, `localhost`, `mongodb`); `mongodb+srv://` ve canlı DB kesinlikle engellenir. | Yerel geliştirme secret'ları kullanılabilir (`JWT_SECRET != REFRESH_TOKEN_SECRET`). |
| **test** | `http://127.0.0.1:8080` | `herevemarket_test` | Yalnızca yerel izole Replica Set (`127.0.0.1:27017`); canlı/staging DB engellenir. | İzole test secret'ları. |
| **staging** | `https://staging.api.herevemarket.com` (HTTPS zorunlu) | `herevemarket_staging` | İzole staging MongoDB kullanıcısı (`root`/`admin`/`prod` kullanıcıları engellenir). | En az 32 karakterli, yüksek entropili ve birbirinden farklı secret'lar zorunludur. |
| **production** | `https://api.herevemarket.com` (HTTPS zorunlu) | `heremarket` (veya `herevemarket_prod`) | En az yetkili (least-privilege) uygulama DB kullanıcısı (`root`/`admin`/`dev`/`test` engellenir). | En az 32 karakterli, yüksek entropili ve birbirinden farklı secret'lar zorunludur; varsayılan secret ile başlatılamaz. |

---

## 2. Go Backend Ortam Değişkenleri (`internal/config/config.go`)

Go backend başlangıçta `ValidateConfig` fonksiyonunu çalıştırır ve kurallara uymayan yapılandırmada **fail-fast** olarak çalışmayı reddeder:

- `APP_ENV`: `development` | `test` | `staging` | `production` (Bilinmeyen değerde servis başlamaz).
- `PORT`: HTTP dinleme portu (Varsayılan: `8080`).
- `MONGO_URI`: MongoDB bağlantı dizesi (Transaction desteği için Replica Set `rs0` gereklidir).
- `DB_NAME`: Ortama göre izin verilen veritabanı adı (`herevemarket_dev`, `herevemarket_test`, `herevemarket_staging`, `heremarket`).
- `JWT_SECRET`: Access token imzalama anahtarı (`HS256`, staging/production'da min 32 karakter).
- `REFRESH_TOKEN_SECRET`: Refresh token için ayrı gizli anahtar (`JWT_SECRET` ile aynı olamaz).
- `ACCESS_TOKEN_TTL`: Access token süresi (dakika, varsayılan `20`).
- `REFRESH_TOKEN_TTL`: Refresh token süresi (gün, varsayılan `7`).

### Yerel Docker MongoDB Güvenliği (`docker-compose.yml`)
Yerel MongoDB Replica Set (`rs0`) portu dış ağa açılmaz, yalnızca yerel loopback arayüzüne bağlanır:
```yaml
ports:
  - "127.0.0.1:27017:27017"
```

---

## 3. Mobil Uygulama Ortam İzolasyonu (`src/config/env.ts`)

1. **Platform Duyarlı Geliştirme URL'i:**
   - `EXPO_PUBLIC_APP_ENV=development` iken `EXPO_PUBLIC_API_BASE_URL` verilmemişse:
     - **iOS Simulator:** `http://127.0.0.1:8080`
     - **Android Emulator:** `http://10.0.2.2:8080`
   - Fiziksel cihazda test ederken `.env` dosyasında `EXPO_PUBLIC_API_BASE_URL=http://<MAC_LAN_IP>:8080` tanımlanır.
2. **Canlı API Koruması:**
   - `APP_ENV === "development"` iken yanlışlıkla `https://api.herevemarket.com` adresine bağlanılması engellenmiştir.
3. **Ortam Bazlı Depolama Anahtarları (`getEnvScopedStorageKey`):**
   - `SecureStore` içindeki token anahtarları (`herevemarket_access_token_<env>`, `herevemarket_refresh_token_<env>`) ve `AsyncStorage` içindeki sepet anahtarı (`herevemarket_cart_<env>`) ortam adına göre ayrıştırılmıştır. Böylece yerel test oturumu ile canlı oturum verileri birbirine karışmaz.

---

## 4. Mac Üzerinde Yerel Kurulum ve Test Komutları

### Adım 1: Yerel İzole MongoDB Replica Set (`rs0`) Başlatma
```bash
docker run -d --name herevemarket-mongo-local \
  -p 127.0.0.1:27017:27017 \
  mongo:7.0 --replSet rs0 --bind_ip_all

docker exec herevemarket-mongo-local mongosh --quiet \
  --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"
```

### Adım 2: Go Backend'i Yerelde Çalıştırma (`herevemarket-backend-fixed`)
```bash
cd herevemarket-backend-fixed
git checkout feat/faz00-security

APP_ENV=development \
DB_NAME=herevemarket_dev \
MONGO_URI="mongodb://127.0.0.1:27017/herevemarket_dev?replicaSet=rs0&directConnection=true" \
PORT=8080 \
go run .
```

### Adım 3: Go Backend Testlerini Çalıştırma
```bash
cd herevemarket-backend-fixed
go vet ./...
go build ./...
go test -v ./...
go test -race ./...
```

### Adım 4: Mobil Uygulamayı Çalıştırma (`herevemarket-app-2`)
```bash
cd herevemarket-app-2
git checkout feat/faz00-security
npm ci

# 1. iOS Simulator ile çalıştırma (127.0.0.1:8080)
EXPO_PUBLIC_APP_ENV=development npx expo start --ios

# 2. Android Emulator ile çalıştırma (10.0.2.2:8080)
EXPO_PUBLIC_APP_ENV=development npx expo start --android

# 3. Fiziksel iPhone / Android cihaz ile aynı Wi-Fi üzerinden çalıştırma
EXPO_PUBLIC_APP_ENV=development \
EXPO_PUBLIC_API_BASE_URL=http://$(ipconfig getifaddr en0):8080 \
npx expo start --lan
```
