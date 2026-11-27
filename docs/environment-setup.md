# Ortam Yapılandırma ve Kurulum Dokümanı (Environment Setup Guide)

Bu doküman Her Eve Market projesinin Development, Staging ve Production ortamlarının kurulumunu, ortam değişkenlerini, veri tohumlama (seed) ve güvenlik politikalarını açıklar.

---

## 1. Ortam Mimarisi Özeti

| Ortam (Environment) | API URL | Veritabanı | Güvenlik & Secret Politikası | Mobil EAS Profili |
| :--- | :--- | :--- | :--- | :--- |
| **Development** | `http://localhost:5001` veya `http://<LAN_IP>:5001` | Yerel MongoDB Replica Set (`rs0`) Docker veya yerel DB | Geliştirme secret'ları kullanılabilir; test kullanıcıları aktiftir. | `development` |
| **Staging** | `https://staging.api.herevemarket.com` | İzole Staging MongoDB Atlas / Cloud Cluster | Production'dan bağımsız güçlü secret'lar; HTTPS zorunlu. | `preview` |
| **Production** | `https://api.herevemarket.com` | Canlı MongoDB Atlas Cluster (Yedekli) | Katı secret zorunluluğu; varsayılan değerlerle başlatılamaz; fail-fast koruması. | `production` / `apk` |

---

## 2. Ortam Değişkenleri (Environment Variables)

### 2.1. Mobil Uygulama (`.env` ve `eas.json`)

Mobil uygulamada gizli API anahtarları veya veritabanı şifreleri **kesinlikle yer almaz**. Yalnızca `EXPO_PUBLIC_` önekli genel değişkenler kullanılır:

- `EXPO_PUBLIC_APP_ENV`: `development`, `staging`, veya `production`.
- `EXPO_PUBLIC_API_BASE_URL`: API uç noktası (örn: `https://staging.api.herevemarket.com`).

> **Önemli Kural:** `src/config/env.ts` dosyasında uygulanan mantık uyarınca:
> - `production` ve `staging` ortamlarında protokol **HTTPS** olmak zorundadır.
> - Eksik veya hatalı API URL'i durumunda uygulama sessizce production adresine **asla fallback yapmaz**; kontrollü hata fırlatır.

### 2.2. Backend Servisi (`backend/.env`)

Backend servisinin yapılandırması `backend/src/config/env.js` tarafından doğrulanır:

- `PORT`: Servisin dinleyeceği port (Varsayılan: `5001`).
- `NODE_ENV`: `development` | `staging` | `production` | `test`.
- `APP_ENV`: Ortam kimliği (`development` | `staging` | `production`).
- `MONGO_URI`: MongoDB bağlantı dizesi (Replica Set destekli URI önerilir).
- `JWT_SECRET`: Access token imzalamada kullanılan en az 32 karakterlik güçlü anahtar.
- `JWT_EXPIRES_IN`: Access token süresi (Örn: `15m`).
- `REFRESH_TOKEN_SECRET`: Refresh token imzalamada kullanılan bağımsız anahtar.
- `REFRESH_TOKEN_EXPIRES_IN`: Refresh token geçerlilik süresi (Örn: `7d`).
- `ADMIN_SECRET_KEY`: Admin API'lerine yetkili erişim için gizli anahtar.
- `CORS_ORIGIN`: İzin verilen origin listesi veya virgülle ayrılmış URL'ler.

> **Fail-Fast Koruması:** `APP_ENV === 'production'` veya `NODE_ENV === 'production'` olduğunda:
> - Varsayılan test anahtarları (`dev-jwt-secret`, `dev-refresh-token-secret`, `supersecretkey`) kullanılıyorsa,
> - `MONGO_URI` eksik veya geçersizse,
> - Veya geliştirme ortamında yanlışlıkla canlı Atlas kümesine bağlanılmaya çalışılıyorsa backend **başlatılmaz ve anında kapanır (exit code 1)**.

---

## 3. Yerel Geliştirme Ortamı Kurulumu (Local Development)

### Gereksinimler:
- Docker ve Docker Compose
- Node.js v20+ ve npm

### Adım 1: Depoyu Klonlayın ve Bağımlılıkları Yükleyin
```bash
git clone https://github.com/fethiaksit/herevemarket-app-2.git
cd herevemarket-app-2

# Mobil bağımlılıklar
npm install

# Backend bağımlılıklar
cd backend && npm install && cd ..
```

### Adım 2: Docker Compose ile MongoDB ve Backend'i Başlatın
Kök dizindeki `docker-compose.yml` dosyası tek komutla MongoDB 7.0 replica set'ini ve backend servisini başlatır:

```bash
docker compose up -d
```

### Adım 3: Test Verisi Tohumlama (Database Seeding)
Backend için başlangıç kategorilerini ve örnek ürünleri yüklemek için:

```bash
cd backend
npm run seed
```
*(Not: `seed.js` betiğinde production ortamı koruması bulunmaktadır; canlı veritabanında çalıştırılamaz).*

### Adım 4: Mobil Uygulamayı Başlatın
```bash
npx expo start
```

---

## 4. Staging Ortamı Dağıtımı ve DNS Gereksinimleri

Staging ortamının yayına alınabilmesi için aşağıdaki altyapı adımları gereklidir:

1. **DNS Kaydı:**
   - Alan adı sağlayıcısında `staging.api.herevemarket.com` için staging sunucusu IP adresine bir `A` kaydı oluşturulmalıdır.
2. **SSL Sertifikası:**
   - Let's Encrypt / Certbot veya Cloudflare aracılığıyla geçerli bir HTTPS sertifikası tanımlanmalıdır.
3. **İzole Veritabanı:**
   - MongoDB Atlas üzerinde `herevemarket-staging` isimli ayrı bir veritabanı kümesi açılmalı ve connection string backend `.env` dosyasına girilmelidir.
4. **Nginx Reverse Proxy:**
   - Gelen istekler SSL sonlandırması yapılarak yerel Node.js backend container'ına yönlendirilir.

---

## 5. Sağlık ve Hazırlık Kontrolleri (Health Checks)

Backend servisi monitoring ve load balancer entegrasyonu için iki adet güvenli uç nokta sunar:
- `GET /health`: Servisin çalıştığını doğrular (Dönen yanıt: `{"status":"ok","uptime":...}`).
- `GET /ready`: MongoDB bağlantı durumunu doğrular (Dönen yanıt: `{"ready":true,"database":"connected"}`).
- *Güvenlik Notu:* Bu uç noktalar hiçbir sistem detayı, DB şifresi veya hassas konfigürasyon sızdırmaz.

---

## 6. Mobil Cihaz ve Simülatör Test Yöntemleri

### 6.1. iOS Simulator (macOS & Xcode)
```bash
# Metro geliştirme sunucusunu iOS hedefiyle başlatın
npx expo start --ios
```
- Simulator, `http://localhost:8080` adresine doğrudan erişebilir (`EXPO_PUBLIC_API_BASE_URL=http://localhost:8080`).

### 6.2. Android Emulator (Android Studio)
```bash
# Metro geliştirme sunucusunu Android hedefiyle başlatın
npx expo start --android
```
- Android Emulator yerel makineye `10.0.2.2` IP adresi üzerinden bağlanır. Geliştirme ortamında `.env` dosyasında:
  `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8080` kullanılabilir.

### 6.3. Gerçek iPhone / Android Cihaz ile Test
1. Bilgisayarınız ve telefonunuzun **aynı Wi-Fi ağına** bağlı olduğundan emin olun.
2. Bilgisayarınızın yerel IP adresini öğrenin (örn: `192.168.1.35`).
3. Kök dizindeki `.env` dosyasında API adresini bu IP ile tanımlayın:
   ```env
   EXPO_PUBLIC_APP_ENV=development
   EXPO_PUBLIC_API_BASE_URL=http://192.168.1.35:8080
   ```
4. Metro sunucusunu LAN modunda başlatın:
   ```bash
   npx expo start --tunnel # veya npx expo start --lan
   ```
5. iPhone kamerasından veya Android Expo Go uygulamasından ekrandaki QR kodu taratın.
