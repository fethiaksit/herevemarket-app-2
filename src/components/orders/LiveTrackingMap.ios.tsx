import React, { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { Ionicons } from "@expo/vector-icons";
import { LiveTrackingMapProps } from "./LiveTrackingMap";

/**
 * iOS native Apple Maps (MapKit) live courier tracking map — ZERO Google Maps SDK or API keys.
 */
export function LiveTrackingMap({
  courierLocation,
  deliveryLocation,
  courierName,
  style,
}: LiveTrackingMapProps) {
  const mapRef = useRef<MapView | null>(null);
  const center = courierLocation || deliveryLocation;

  useEffect(() => {
    if (!mapRef.current) return;
    const coords = [courierLocation, deliveryLocation].filter(
      (p): p is { latitude: number; longitude: number } => Boolean(p)
    );
    if (coords.length === 2) {
      mapRef.current.fitToCoordinates(coords, {
        edgePadding: { top: 44, right: 44, bottom: 44, left: 44 },
        animated: true,
      });
    } else if (coords.length === 1) {
      mapRef.current.animateToRegion(
        {
          latitude: coords[0].latitude,
          longitude: coords[0].longitude,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        },
        350
      );
    }
  }, [
    courierLocation?.latitude,
    courierLocation?.longitude,
    deliveryLocation?.latitude,
    deliveryLocation?.longitude,
  ]);

  if (!center) {
    return null;
  }

  return (
    <MapView
      ref={mapRef}
      style={[styles.map, style]}
      initialRegion={{
        latitude: center.latitude,
        longitude: center.longitude,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015,
      }}
      rotateEnabled={false}
    >
      {courierLocation ? (
        <Marker
          coordinate={courierLocation}
          title={courierName ? `Kurye: ${courierName}` : "Kurye"}
          description="Canlı kurye konumu"
        >
          <View style={styles.courierPin}>
            <Ionicons name="bicycle" size={16} color="#FFFFFF" />
          </View>
        </Marker>
      ) : null}

      {deliveryLocation ? (
        <Marker
          coordinate={deliveryLocation}
          title="Teslimat Adresi"
          pinColor="#14532D"
        >
          <View style={styles.homePin}>
            <Ionicons name="home" size={14} color="#FFFFFF" />
          </View>
        </Marker>
      ) : null}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: {
    width: "100%",
    height: 190,
    borderRadius: 14,
    overflow: "hidden",
  },
  courierPin: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#0284C7",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  homePin: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#14532D",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
});
