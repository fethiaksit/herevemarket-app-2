import React from "react";
import { View, Text, ScrollView, TouchableOpacity, Image } from "react-native";
import { styles } from "../styles";
import AppHeader from "../../components/AppHeader";

export default function AddCardScreen({ onCancel }: { onSave?: (data: unknown) => void; onCancel: () => void }) {
  return (
    <View style={styles.container}>
      <AppHeader title="Kart Bilgileri" onBack={onCancel} />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.summaryCard}>
          <Text style={styles.summarySectionTitle}>Online Kart Ödemesi Bilgilendirmesi</Text>
          <Text style={[styles.summaryText, { marginTop: 8, lineHeight: 22 }]}>
            Kart güvenliğiniz için mobil uygulama üzerinden doğrudan kredi kartı bilgisi toplanmamaktadır.
          </Text>
          <Text style={[styles.summaryText, { marginTop: 8, lineHeight: 22 }]}>
            Güvenli online ödeme (PayTR) altyapımız yakında hizmete sunulacaktır.
          </Text>
          <Text style={[styles.summaryText, { marginTop: 8, lineHeight: 22, fontWeight: "600" }]}>
            Şu anda siparişlerinizde Kapıda Nakit ve Kapıda Kart ile Ödeme seçeneklerini güvenle kullanabilirsiniz.
          </Text>
        </View>

        <View style={[styles.legalLogosRow, { marginTop: 24 }]}>
          <Image source={require("../../../assets/visa.png")} style={styles.paymentLogo} resizeMode="contain" />
          <Image source={require("../../../assets/mastercard.png")} style={styles.paymentLogo} resizeMode="contain" />
        </View>
      </ScrollView>

      <View style={styles.footerSimple}>
        <TouchableOpacity style={styles.primaryButton} onPress={onCancel}>
          <Text style={styles.primaryButtonText}>Geri Dön</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
