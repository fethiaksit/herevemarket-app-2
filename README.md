# Her Eve Market — Mobil Uygulama ve Backend

Her Eve Market mobil alışveriş uygulaması (React Native / Expo SDK 54 / TypeScript) ve Node.js / Express yetkili backend altyapısı.

---

## 🚀 Proje Mimarisi

- **Mobil Uygulama:** React Native, Expo SDK 54, TypeScript, React Navigation, Expo Secure Store
- **Yetkili Backend:** Node.js, Express, Mongoose ODM
- **Veritabanı:** MongoDB 7.0 (Replica Set destekli)
- **Konteynerizasyon:** Docker & Docker Compose
- **Ortamlar:** Development (Local/Docker), Staging (`staging.api.herevemarket.com`), Production (`api.herevemarket.com`)

---

## 🛠️ Hızlı Başlangıç

### 1. Bağımlılıkları Yükleme
```bash
# Mobil bağımlılıklar
npm install

# Backend bağımlılıklar
cd backend && npm install && cd ..
```

### 2. Yerel Backend & MongoDB'yi Başlatma
Kök dizindeki Docker Compose ile MongoDB replica set'i ve backend servisini tek komutla başlatabilirsiniz:
```bash
docker compose up -d
```
Backend servisi `http://localhost:5001` üzerinde çalışacaktır.

### 3. Test Verisi Tohumlama (Seed)
```bash
cd backend
npm run seed
cd ..
```

### 4. Mobil Uygulamayı Çalıştırma
```bash
npx expo start
```

---

## 🧪 Test ve Sağlık Kontrolleri

Tüm testleri ve kod kontrollerini çalıştırmak için:

```bash
# Frontend birim testleri
npm test

# Backend güvenlik ve entegrasyon testleri
cd backend && npm test && cd ..

# TypeScript derleme kontrolü
npx tsc --noEmit

# Expo proje sağlık denetimi
npx expo-doctor
```

---

## 📚 Dokümantasyon

Detaylı teknik dokümanlara `docs/` dizininden erişebilirsiniz:

- [Backend Mimari Kararı (ADR)](docs/backend-architecture-decision.md)
- [Ortam Kurulum ve Yönetim Kılavuzu](docs/environment-setup.md)
- [API Sözleşmesi ve Uç Noktalar](docs/api-contract.md)
- [OpenAPI 3.0 Spesifikasyonu](docs/openapi.yaml)
- [Güvenlik Mimarisi Raporu](docs/security.md)
- [FAZ 00 Denetim ve Teslim Raporu](docs/faz00-report.md)
