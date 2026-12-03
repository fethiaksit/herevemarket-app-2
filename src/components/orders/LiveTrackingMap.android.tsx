import React, { useMemo } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LiveTrackingMapProps } from "./LiveTrackingMap";

const TILE_SIZE = 256;
const ZOOM = 15;
const OSM_TILE_TEMPLATE =
  (process.env.EXPO_PUBLIC_OSM_TILE_URL || "").trim() ||
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

function latLngToPixel(lat: number, lng: number, zoom: number) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const sinLat = Math.sin((clamped * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

/**
 * Android OpenStreetMap tile-based live courier tracking map (ZERO Google Maps SDK/API).
 * Supports dedicated commercial tile server override via EXPO_PUBLIC_OSM_TILE_URL.
 */
export function LiveTrackingMap({
  courierLocation,
  deliveryLocation,
  style,
}: LiveTrackingMapProps) {
  const center = courierLocation || deliveryLocation;
  const width = 320;
  const height = 190;

  const { tiles, courierPos, deliveryPos } = useMemo(() => {
    if (!center) {
      return { tiles: [], courierPos: null, deliveryPos: null };
    }
    const worldCenter = latLngToPixel(center.latitude, center.longitude, ZOOM);
    const centerTileX = Math.floor(worldCenter.x / TILE_SIZE);
    const centerTileY = Math.floor(worldCenter.y / TILE_SIZE);
    const maxIdx = Math.pow(2, ZOOM);

    const list: Array<{ key: string; uri: string; left: number; top: number }> = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const ty = centerTileY + dy;
        if (ty < 0 || ty >= maxIdx) continue;
        const tx = (((centerTileX + dx) % maxIdx) + maxIdx) % maxIdx;
        list.push({
          key: `${ZOOM}-${tx}-${ty}`,
          uri: OSM_TILE_TEMPLATE.replace("{z}", String(ZOOM))
            .replace("{x}", String(tx))
            .replace("{y}", String(ty)),
          left: Math.round(width / 2 + (centerTileX + dx) * TILE_SIZE - worldCenter.x),
          top: Math.round(height / 2 + (centerTileY + dy) * TILE_SIZE - worldCenter.y),
        });
      }
    }

    const project = (pt?: { latitude: number; longitude: number } | null) => {
      if (!pt) return null;
      const p = latLngToPixel(pt.latitude, pt.longitude, ZOOM);
      return {
        left: Math.round(width / 2 + (p.x - worldCenter.x)),
        top: Math.round(height / 2 + (p.y - worldCenter.y)),
      };
    };

    return {
      tiles: list,
      courierPos: project(courierLocation),
      deliveryPos: project(deliveryLocation),
    };
  }, [
    center?.latitude,
    center?.longitude,
    courierLocation?.latitude,
    courierLocation?.longitude,
    deliveryLocation?.latitude,
    deliveryLocation?.longitude,
  ]);

  if (!center) return null;

  return (
    <View style={[styles.container, style]}>
      {tiles.map((t) => (
        <Image
          key={t.key}
          source={{
            uri: t.uri,
            cache: "force-cache",
            headers: { "User-Agent": "HerEveMarketMobile/1.0 (https://herevemarket.com)" },
          }}
          style={[styles.tile, { left: t.left, top: t.top }]}
        />
      ))}

      {deliveryPos ? (
        <View style={[styles.homePin, { left: deliveryPos.left - 14, top: deliveryPos.top - 14 }]}>
          <Ionicons name="home" size={14} color="#FFFFFF" />
        </View>
      ) : null}

      {courierPos ? (
        <View style={[styles.courierPin, { left: courierPos.left - 16, top: courierPos.top - 16 }]}>
          <Ionicons name="bicycle" size={16} color="#FFFFFF" />
        </View>
      ) : null}

      <View style={styles.attribution}>
        <Text style={styles.attributionText}>© OpenStreetMap contributors</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    height: 190,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#E5ECE6",
  },
  tile: {
    position: "absolute",
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  courierPin: {
    position: "absolute",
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
    position: "absolute",
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#14532D",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  attribution: {
    position: "absolute",
    right: 6,
    bottom: 6,
    backgroundColor: "rgba(255,255,255,0.9)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  attributionText: {
    fontSize: 9.5,
    fontWeight: "600",
    color: "#334155",
  },
});
