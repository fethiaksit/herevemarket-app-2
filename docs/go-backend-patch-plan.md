# Canlı Go Backend Güvenlik Düzeltme ve Yama Planı (Go Backend Patch Plan)

**Hedef Repository:** `fethiaksit/herevemarket-backend`  
**Canlı Sunucu:** `https://api.herevemarket.com`  
**Problem:** `GET /orders` rotası herhangi bir kimlik doğrulama gerektirmeden çağrılabilmekte ve tüm müşterilerin kişisel verilerini (ad, soyad, telefon, teslimat adresi) döndürmektedir.  

---

## 1. Minimal Go Kaynak Kod Yaması

`main.go` dosyası içerisinde yer alan açık rota admin yetkilendirmesi arkasına alınmalı veya kullanıcı grubuna taşınmalıdır.

### Mevcut Güvensiz Kod (`main.go`):
```go
r.GET("/orders", handlers.GetOrders(db))
```

### Önerilen Güvenli Yama (`main.go`):
1. **Adım 1:** Genel `r.GET("/orders", ...)` satırını kaldırın veya admin grubuna taşıyın:
```go
// KORUMASIZ ROTAYI KALDIRIN:
// r.GET("/orders", handlers.GetOrders(db)) // <-- BU SATIR SİLİNMELİDİR!

// Admin grubuna yetkili olarak ekleyin:
admin := r.Group("/admin/api")
admin.Use(middleware.AdminAuth(config.AppEnv.JWTSecret))
{
    // Mevcut admin rotaları...
    admin.GET("/orders", handlers.GetOrders(db)) // <-- SADECE ADMİN ERİŞEBİLİR
}
```

2. **Adım 2:** Kullanıcıların kendi siparişlerini görebilmesi için `user` grubuna ekleyin:
```go
user := r.Group("/user")
user.Use(middleware.UserAuth(config.AppEnv.JWTSecret))
{
    user.GET("/orders", handlers.GetUserOrders(db)) // <-- Kullanıcının sadece kendi siparişleri
}
```

---

## 2. Acil Nginx Katmanı Koruması (Kod Deploy Etmeden Hemen Uygulanabilir)

Eğer Go kodunu derleyip deploy etmek zaman alacaksa, canlı sunucudaki Nginx yapılandırma dosyasına (`/etc/nginx/sites-available/...`) aşağıdaki kural eklenerek genel internetten gelen yetkisiz istekler sunucu seviyesinde anında 403 Forbidden ile engellenebilir:

```nginx
# Canlı /orders endpoint'ini dış dünyaya kapatın
location = /orders {
    # Yalnızca şirket ofisi / VPN IP adresine izin verin:
    # allow 1.2.3.4;
    # deny all;

    # Veya tamamen 403 dönün:
    return 403 '{"error": "Unauthorized endpoint access", "success": false}';
    add_header Content-Type application/json;
}
```

Nginx konfigürasyonunu test etmek ve yeniden yüklemek için:
```bash
sudo nginx -t
sudo systemctl reload nginx
```

---

## 3. Log Güvenliği ve Bilgi Sızıntısını Önleme

Go backend içerisinde token veya şifreleri konsola yazdıran log ifadelerinin kaldırılması gerekmektedir:
- `handlers/auth_customer.go` ve `handlers/admin_auth.go` içerisindeki `log.Println("Token:", token)` veya şifre logları temizlenmelidir.
- Veritabanı bağlantı hatası durumlarında hata mesajı içerisindeki bağlantı dizesi istemciye döndürülmemeli; genel bir hata kodu verilmelidir.
