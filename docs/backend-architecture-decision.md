# Backend Mimari Karar Dokümanı (ADR: Backend Architecture Decision)

**Tarih:** 27 Kasım 2026  
**Durum:** Öneri / Doğrulama Bekliyor (Proposal Awaiting User Verification)  
**Faz:** FAZ 00.1 — Güvenlik Denetimi ve Kritik Düzeltmeler  
**Kapsam:** Her Eve Market Mobil Uygulaması & Backend Servisleri  

---

## 1. Bağlam ve Yeniden Değerlendirme

Önceki FAZ 00 çalışmasında mobil repo içerisindeki Node.js/Express backend'inin tek yetkili backend olarak seçilmesi önerilmiştir. Ancak yapılan derin sistem analizi sonucunda, canlı production sunucusunda (`api.herevemarket.com`) çalışan **Go/Gin backend'in (`fethiaksit/herevemarket-backend`)** yalnızca bir API sunucusu olmadığı, işletmenin fiziksel operasyonları ile doğrudan entegre olduğu tespit edilmiştir:

1. **ZeytinERP ve POS Entegrasyonları:**
   - Go backend, market içi barkod okuyucular, yazar kasa POS cihazları ve ZeytinERP yazılımı ile çift yönlü stok/fiyat senkronizasyonu yürütmektedir.
2. **Server-Side Rendered (SSR) HTML Admin Paneli:**
   - Go backend içerisinde `templates/` ve `public/` dizinleri altında çalışan bir HTML/CSS yönetim paneli bulunmaktadır (`/admin/login`, `/admin/products`, `/admin/categories`, `/admin/orders`). Mağaza personeli sipariş takibini ve ürün yönetimini bu panelden gerçekleştirmektedir.
3. **Ürün Görselleri Dizin Yapısı:**
   - Ürün fotoğrafları Go backend'in yerel `./public/uploads` disk dizininde barındırılmakta ve Nginx üzerinden statik olarak servis edilmektedir.
4. **Veritabanı Koleksiyonları ve Şema:**
   - Go backend MongoDB üzerinde `users`, `products`, `categories` ve `orders` koleksiyonlarını kullanmaktadır.

Bu nedenlerle, **Node.js backend'e geçiş kesinleşmiş bir karar olarak kabul edilmemeli; production backend değişikliği kullanıcının açık onayına bağlanmalıdır.**

---

## 2. İki Mimari Seçeneğinin Karşılaştırmalı Analizi

| İnceleme Alanı | Seçenek A: Mevcut Go/Gin Backend'in Sertleştirilmesi | Seçenek B: Node.js/Express Backend'e Geçiş |
| :--- | :--- | :--- |
| **ZeytinERP & POS Bağlantıları** | **Avantaj:** Mevcut ERP ve mağaza içi donanım entegrasyonu kesintiye uğramaz, sıfır entegrasyon riski. | **Risk:** ERP entegrasyon kodlarının Node.js ortamına baştan yazılması ve mağazada canlı test edilmesi gerekir. |
| **Admin Paneli Bağımlılığı** | **Avantaj:** `templates/` altında çalışan mevcut web admin paneli personelin alıştığı haliyle çalışmaya devam eder. | **Risk:** Node.js backend'de hazır bir SSR admin arayüzü bulunmamaktadır; ayrı bir React/Vue admin paneli yapılması gerekir. |
| **Ürün ve Stok Senkronizasyonu** | **Avantaj:** Mağaza içi barkod ve satışlarla gerçek zamanlı stok mutabakatı korunur. | **Risk:** İki ayrı backend çalışırsa MongoDB koleksiyonları üzerinde eşzamanlı stok yarışı (race condition) doğabilir. |
| **Kullanıcı Modelleri ve Parola Uyumu** | **Uyumlu:** Go backend şifreleri `bcrypt` (10 tuzlama turu) ile hashlemektedir. Her iki sistem de aynı `users` koleksiyonunu okuyabilir. | **Uyumlu:** Node.js backend de aynı `bcrypt` hash yapısını desteklemektedir. Mevcut kullanıcıların parolası bozulmaz. |
| **Adresler ve Favoriler** | **Uyumlu:** Go backend `users.addresses` subdocument dizisini ve `users.favorites` ObjectID dizisini kullanır. | **Uyumlu:** Node.js backend aynı şemayı destekler. |
| **Görsel Depolama** | **Uyumlu:** `./public/uploads` dizininden Nginx reverse proxy ile servis edilmektedir. | **Risk:** Node.js sunucusuna geçerken upload dizini ve Nginx alias kurallarının güncellenmesi gerekir. |
| **Kritik Güvenlik Açığı (`GET /orders`)** | **Açık Mevcut:** `main.go` içindeki `r.GET("/orders", handlers.GetOrders(db))` rotası korumasızdır. Minimal bir Go patch'i veya Nginx kuralı ile hemen kapatılabilir. | **Güvenli:** Node.js backend'de `GET /orders` rotası `UserAuth` middleware'i arkasındadır ve kullanıcı sadece kendi siparişini görür. |
| **Deployment ve Rollback Kolaylığı** | **Avantaj:** Canlı Nginx konfigürasyonunu değiştirmeye gerek yoktur; Go binary'si tek dosya olarak güncellenir ve geri alınabilir. | **Risk:** Node.js PM2/Docker ayağa kaldırılması ve Nginx routing kurallarının güncellenmesi gerekir; rollback daha karmaşıktır. |

---

## 3. Seçeneklerin Ayrıntılı Değerlendirmesi

### Seçenek A: Go/Gin Backend'in Korunması ve Sertleştirilmesi (Önerilen Geçici/Kalıcı Strateji)
- **Gerekçe:** İşletmenin ZeytinERP ve mağaza içi operasyonlarını riske atmadan, mobil uygulamanın ihtiyaç duyduğu güvenlik seviyesine en hızlı ve risksiz şekilde ulaşılmasını sağlar.
- **Yapılacak İşlemler:**
  1. `fethiaksit/herevemarket-backend` repository'sindeki `main.go` dosyasında yer alan `r.GET("/orders", handlers.GetOrders(db))` rotası `admin := r.Group("/admin/api")` grubuna taşınır veya önüne `middleware.AdminAuth(config.AppEnv.JWTSecret)` eklenir.
  2. Nginx üzerinde `/orders` genel rotası dış dünyaya kapatılır veya IP sınırlandırılması getirilir.
  3. Go kodunda hardcoded secret'lar temizlenir ve environment değişkenine bağlanır.
  4. Müşteri siparişi oluşturmada fiyat manipülasyonunu engelleyen veritabanı fiyat kontrolü Go seviyesinde pekiştirilir.

### Seçenek B: Node.js/Express Backend'e Tam Geçiş
- **Gerekçe:** Mobil uygulamanın TypeScript tipleriyle tam entegre, modern Refresh Token Rotation, atomik stok azaltma ve MongoDB replica set transaction desteğine sahip eksiksiz bir API sağlar.
- **Riskler ve Ön Koşullar:**
  1. ZeytinERP entegrasyonu incelenmeli ve Node.js backend içerisine taşınmalıdır.
  2. Mağaza personelinin kullandığı admin paneli web arayüzü Node.js servisinde ayağa kaldırılmalıdır.
  3. `api.herevemarket.com` sunucusunda Nginx konfigürasyonu güncellenerek istekler Node.js servisine yönlendirilmelidir.
  4. Geçiş öncesinde staging ortamında gerçek POS ve cihazlarla uçtan uca kabul testleri yapılmalıdır.

---

## 4. Karar Durumu ve Sonuç

**Nihai Karar:** Kullanıcı Onayı Beklenmektedir.  
- Production ortamında Go backend kapatılmayacak veya silinmeyecektir.
- Node.js backend production'a yetkisiz deploy edilmeyecektir.
- Nginx kuralları kullanıcı onayı olmadan değiştirilmeyecektir.
- Canlı Go backend üzerindeki `GET /orders` sızıntısı için kullanıcıya acil uygulanabilir minimal Go yaması ve Nginx kuralı sunulacaktır (Bkz: [docs/go-backend-patch-plan.md](file:///home/antigravity/fethiaksit/herevemarket-app-2/docs/go-backend-patch-plan.md)).
