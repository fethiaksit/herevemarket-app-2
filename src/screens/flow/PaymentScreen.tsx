import React from "react";
import { View, Text, ScrollView, TouchableOpacity, Alert } from "react-native";
import { styles } from "../styles";
import { PaymentMethod } from "../../types/home";
import AppHeader from "../../components/AppHeader";

type PaymentScreenProps = {
  methods: PaymentMethod[];
  selectedId: string;
  onSelect: (id: string) => void;
  onBack: () => void;
  onContinue: () => void;
  onAddCard?: () => void;
  onDelete?: (id: string) => void;
};

export default function PaymentScreen({
  methods,
  selectedId,
  onSelect,
  onBack,
  onContinue,
  onAddCard,
  onDelete,
}: PaymentScreenProps) {
  const handleAddNewCard = () => {
    if (onAddCard) {
      onAddCard();
      return;
    }
    Alert.alert(
      "Online Ödeme Yakında",
      "Güvenli online kartla ödeme altyapımız (PayTR) yakında hizmete sunulacaktır. Şu anda siparişlerinizde Kapıda Nakit ve Kapıda Kart ile Ödeme seçeneklerini kullanabilirsiniz."
    );
  };

  return (
    <View style={styles.container}>
      <AppHeader title="Ödeme Yöntemi" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.sectionHeader}>Ödeme Yöntemi Seçin</Text>
        {methods.map((method: PaymentMethod) => {
          const isSelected = selectedId === method.id;
          const isSystemMethod = method.id === "cash" || method.id === "card";

          return (
            <TouchableOpacity
              key={method.id}
              style={[styles.selectionCard, isSelected && styles.selectionCardActive]}
              onPress={() => onSelect(method.id)}
            >
              <View style={styles.selectionHeader}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text style={styles.radioIcon}>{isSelected ? "◉" : "○"}</Text>
                  <Text style={styles.selectionTitle}>{method.label}</Text>
                </View>
                {!isSystemMethod && onDelete ? (
                  <TouchableOpacity onPress={() => onDelete(method.id)}>
                    <Text style={styles.deleteText}>Sil</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <Text style={styles.selectionDetail}>{method.description}</Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity style={styles.dashedButton} onPress={handleAddNewCard}>
          <Text style={styles.dashedButtonText}>+ Online Kart Ekle (Yakında)</Text>
        </TouchableOpacity>
      </ScrollView>

      <View style={styles.footerSimple}>
        <TouchableOpacity style={styles.primaryButton} onPress={onContinue}>
          <Text style={styles.primaryButtonText}>Onayla ve İlerle</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
