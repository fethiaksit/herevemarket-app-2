import React from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { styles as sharedStyles } from "../screens/styles";

export default function PaymentMethodsScreen() {
  return (
    <SafeAreaView style={sharedStyles.container} edges={["bottom"]}>
      <AppHeader title="Ödeme Yöntemleri" showBack />
      <ScrollView contentContainerStyle={sharedStyles.scrollContent}>
        <View style={sharedStyles.summaryCard}>
          <Text style={sharedStyles.summarySectionTitle}>Aktif Ödeme Yöntemleri</Text>
          <Text style={[sharedStyles.summaryText, { marginTop: 8, fontWeight: "600" }]}>
            • Kapıda Nakit Ödeme
          </Text>
          <Text style={[sharedStyles.summaryText, { marginTop: 4, color: "#666" }]}>
            Siparişinizi teslim alırken nakit olarak ödeyebilirsiniz.
          </Text>

          <Text style={[sharedStyles.summaryText, { marginTop: 16, fontWeight: "600" }]}>
            • Kapıda Kart ile Ödeme
          </Text>
          <Text style={[sharedStyles.summaryText, { marginTop: 4, color: "#666" }]}>
            Siparişinizi teslim alırken kuryenin getireceği güvenli POS cihazı ile banka/kredi kartınızla ödeyebilirsiniz.
          </Text>
        </View>

        <View style={[sharedStyles.summaryCard, { marginTop: 16 }]}>
          <Text style={sharedStyles.summarySectionTitle}>Online Kartla Ödeme</Text>
          <Text style={[sharedStyles.summaryText, { marginTop: 8, lineHeight: 20 }]}>
            Güvenliğiniz için ham kart bilgisi girişi devre dışı bırakılmıştır. Doğrudan BDDK lisanslı PayTR online ödeme altyapısı bir sonraki güncellemede hizmete sunulacaktır.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
