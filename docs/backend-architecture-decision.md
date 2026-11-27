# Backend Mimari Karar Dokümanı (ADR: Backend Architecture Decision)

**Tarih:** 27 Kasım 2026  
**Durum:** Kabul Edildi (Accepted)  
**Faz:** FAZ 00 — Güvenlik ve Altyapı  
**Kapsam:** Her Eve Market Mobil Uygulaması & Backend Servisleri  

---

## 1. Bağlam ve Problem Tanımı

Her Eve Market projesinde iki farklı backend yapısı mevcuttu:
1. **Go / Gin Tabanlı Backend (`herevemarket-backend` ve `herevemarket-backend-fixed`):**
   - Canlı production sunucusunda (`https://api.herevemarket.com`) Nginx reverse proxy arkasında çalışan ve ERP sistemleriyle (`zeytinerp-backend`) entegre olan Go servisi.
2. **Node.js / Express Tabanlı Backend (`herevemarket-app-2/backend`):**
   - Mobil repo içerisinde yer alan, Mongoose ODM kullanan, mobil uygulamanın tüm gereksinimlerine (favoriler, sepet, adresler, kullanıcı profilleri, kampanyalar, misafir siparişleri) uygun olarak tasarlanmış Node.js servisi.

FAZ 00 kapsamında, bu iki backend mimarisinin güvenlik, veri bütünlüğü, mobil uygulama bağımlılıkları ve sürdürülebilirlik açısından incelenmesi ve **Tek Yetkili Backend** mimari kararının verilmesi hedeflenmiştir.

---

## 2. Karşılaştırmalı Analiz

| Özellik / Kriter | Go / Gin Backend (`herevemarket-backend`) | Node.js / Express Backend (`backend/`) | Değerlendirme & Güvenlik Etkisi |
| :--- | :--- | :--- | :--- |
| **Kimlik Doğrulama (Auth)** | Sabit veya yetersiz token kontrolleri; token yenileme (refresh rotation) bulunmuyor. | JWT HS256 + SHA-256 veritabanı kayıtlı Refresh Token Rotation ve tek kullanımlık token politikası. | **Node.js üstün.** Çalınan token tespitinde tüm oturumları geçersiz kılar. |
| **Yetkilendirme & Sipariş Güvenliği** | **KRİTİK GÜVENLİK AÇIĞI:** `GET /orders` endpoint'i unauthenticated (herkese açık) çalışıyor ve tüm müşterilerin ad, telefon, adres ve sipariş dökümünü ifşa ediyor. | `GET /orders` endpoint'i `UserAuth` middleware arkasında; kullanıcı sadece kendi siparişlerini görür. Admin siparişleri `AdminAuth` ile korunur. | **Node.js güvenli.** Go backend'deki KVKK/GDPR ihlali ve veri sızıntısı riski Node.js ile bertaraf edildi. |
| **Fiyat & Stok Güvenliği** | İstemci tarafından gönderilen fiyat manipülasyonlarına açık riskler; tam atomik kontrol sınırlı. | İstemciden gelen birim fiyatlar yok sayılır; DB'den çekilen güncel fiyatlar ve kuruş bazlı tamsayı (`Math.round`) aritmetiği kullanılır. Atomik stok düşümü yapılır. | **Node.js güvenli.** Fiyat sahteciliği (tampering) imkansız hale getirildi. |
| **Misafir Sipariş (Guest Checkout)** | Sınırlı doğrulama; telefon ve adres şeması gevşek. | Detaylı Türkiye telefon regex formatı (`05XXXXXXXXX`), zorunlu ad-soyad, açık adres ve rate limiting desteği. | **Node.js üstün.** Bot ve sahte sipariş ataklarına karşı korumalı. |
| **Mobil Uygulama Uyumluluğu** | Endpoint adlandırmaları ve veri modelleri mobil uygulamanın favori/adres/profil modelleriyle uyuşmazlıklar içeriyor. | Mobil uygulamanın TypeScript tipleri (`src/types.ts`) ve API istemcisi (`src/services/api/`) ile birebir uyumlu. | **Node.js tam uyumlu.** Ek adaptör katmanına ihtiyaç duyulmaz. |
| **Ortam Yönetimi & Gizlilik** | Go kodlarında hardcoded JWT secret ve DB URI tespit edildi. | `backend/src/config/env.js` ile katı doğrulama; production'da eksik secret veya default anahtar varsa uygulama ayağa kalkmaz (Fail-Fast). | **Node.js güvenli.** |

---

## 3. Mimari Karar: Tek Yetkili Backend Olarak Node.js / Express Seçimi

Mobil uygulamanın birincil ve tek yetkili backend'i olarak `herevemarket-app-2` repository'si içindeki **Node.js / Express / Mongoose** backend mimarisi seçilmiştir.

### Seçim Gerekçeleri:
1. **Kritik Güvenlik Açıklarının Kapatılması:** Go backend'de tespit edilen açık `GET /orders` müşteri PII sızıntısı derhal engellenmiştir.
2. **Uçtan Uca Tip ve Model Bütünlüğü:** Mobil uygulamanın TypeScript modelleri ile Express servisinin veri şemaları eşleştirilmiş, eksik model uyuşmazlıkları giderilmiştir.
3. **Güçlü Oturum ve Token Mimarisi:** Bcrypt parola hashleme, HS256 JWT, Refresh Token Rotation, expo-secure-store token saklama ve otomatik 401 interceptor mutex yapısı kurulmuştur.
4. **Konteyner ve Test Edilebilirlik:** Docker Compose ile MongoDB replica set (`rs0`) üzerinde tam test edilebilir ve izole ortamlarda ayağa kaldırılabilir hale getirilmiştir.

---

## 4. Tespit Edilen Riskler ve Azaltma Stratejisi (Mitigation)

1. **Canlıda Çalışan Go ERP Servisleri (`api.herevemarket.com`):**
   - *Risk:* Mevcut Nginx üzerinde çalışan Go servisi ERP veya mağaza içi donanımlara (barkod, fiş vb.) veri sağlıyor olabilir.
   - *Azaltma:* Go backend doğrudan kapatılmamalıdır. Nginx ters vekili (reverse proxy) üzerinden mobil API yolları (`/api/v1/` veya ilgili rotalar) Node.js servisine yönlendirilmeli; Go backend'deki açık `GET /orders` rotası acilen Nginx seviyesinde veya Go kodu seviyesinde yetkilendirme arkasına alınmalıdır.
2. **Veritabanı Senkronizasyonu:**
   - *Risk:* Go backend farklı bir MongoDB koleksiyon şeması veya harici bir ERP veritabanı kullanıyorsa veri tutarsızlığı oluşabilir.
   - *Azaltma:* `backend/src/models/` şemaları incelenmiş; Mongoose şemalarında esnek alan desteği ve kuruş bazlı hesaplama kurgulanmıştır.

---

## 5. Geçiş Planı (Migration Roadmap)

1. **Adım 1 (FAZ 00 - Tamamlandı):**
   - Node.js backend tüm güvenlik standartlarına (JWT, bcrypt, rate limit, kuruş hesabı, yetkilendirme) kavuşturuldu.
   - Mobil uygulamanın API istemcisi bu yetkili backend rotalarına bağlandı.
2. **Adım 2 (Staging Ortamında Doğrulama):**
   - `staging.api.herevemarket.com` üzerinde Node.js backend izole MongoDB ile devreye alınır.
   - Mobil uygulamanın Preview/Staging build'i ile gerçek cihaz testleri tamamlanır.
3. **Adım 3 (Production Nginx Yönlendirmesi):**
   - Production Nginx konfigürasyonunda mobil uygulama rotaları Node.js container'ına yönlendirilir.
   - Eski Go servisindeki açık endpoint'ler kapatılır veya ERP entegrasyonu için sadece dahili ağa sınırlandırılır.
