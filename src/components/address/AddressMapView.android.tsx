import React, {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Image,
  LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { AddressMapRef, AddressMapRegion, AddressMapViewProps } from "./AddressMapView";

const TILE_SIZE = 256;
const MIN_ZOOM = 5;
const MAX_ZOOM = 18;

// Allow operator to point Android OSM tiles to a dedicated/commercial OSM tile server via env
// so public OSM tile servers are never used as an unlimited commercial tile host.
const OSM_TILE_TEMPLATE =
  (process.env.EXPO_PUBLIC_OSM_TILE_URL || "").trim() ||
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

function clampLat(lat: number): number {
  return Math.max(-85.0511, Math.min(85.0511, lat));
}

function wrapLng(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

function latLngToWorldPixel(lat: number, lng: number, zoom: number) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((clampLat(lat) * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldPixelToLatLng(x: number, y: number, zoom: number) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = wrapLng((x / scale) * 360 - 180);
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = clampLat((180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
  return { lat, lng };
}

function deltaToZoom(latDelta: number): number {
  const safeDelta = Math.max(0.0005, Math.min(60, latDelta || 0.04));
  const z = Math.round(Math.log2(360 / safeDelta) - 1);
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

function zoomToDelta(zoom: number): number {
  return 360 / Math.pow(2, zoom + 1);
}

/**
 * Android OpenStreetMap tile-based interactive map.
 * - Real-device scroll isolation via `onInteractionChange` & `onPanResponderTerminationRequest: () => false`
 * - Stable tile keys (`z-x-y`) so tiles stay cached in memory during pan without re-fetching
 * - Mandatory "© OpenStreetMap contributors" attribution and bounded zoom limits (5..18)
 */
export const AddressMapView = forwardRef<AddressMapRef, AddressMapViewProps>(
  ({ initialRegion, onRegionChangeComplete, onInteractionChange, style }, ref) => {
    const [viewport, setViewport] = useState({ width: 340, height: 220 });
    const [center, setCenter] = useState({
      lat: initialRegion.latitude,
      lng: initialRegion.longitude,
      zoom: deltaToZoom(initialRegion.latitudeDelta),
    });
    const [dragOffset, setDragOffset] = useState({ dx: 0, dy: 0 });
    const [tileErrorCount, setTileErrorCount] = useState(0);

    const centerRef = useRef(center);
    centerRef.current = center;
    const onRegionCompleteRef = useRef(onRegionChangeComplete);
    onRegionCompleteRef.current = onRegionChangeComplete;
    const onInteractionRef = useRef(onInteractionChange);
    onInteractionRef.current = onInteractionChange;

    useImperativeHandle(ref, () => ({
      animateToRegion: (region: AddressMapRegion) => {
        const nextZoom = deltaToZoom(region.latitudeDelta);
        const next = {
          lat: clampLat(region.latitude),
          lng: wrapLng(region.longitude),
          zoom: nextZoom,
        };
        centerRef.current = next;
        setDragOffset({ dx: 0, dy: 0 });
        setCenter(next);
      },
    }));

    const commitPan = (dx: number, dy: number) => {
      const current = centerRef.current;
      const px = latLngToWorldPixel(current.lat, current.lng, current.zoom);
      const nextLatLng = worldPixelToLatLng(px.x - dx, px.y - dy, current.zoom);
      const next = {
        lat: nextLatLng.lat,
        lng: nextLatLng.lng,
        zoom: current.zoom,
      };
      centerRef.current = next;
      setDragOffset({ dx: 0, dy: 0 });
      setCenter(next);
      onInteractionRef.current?.(false);

      const delta = zoomToDelta(next.zoom);
      onRegionCompleteRef.current({
        latitude: next.lat,
        longitude: next.lng,
        latitudeDelta: delta,
        longitudeDelta: delta,
      });
    };

    const panResponder = useMemo(
      () =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onStartShouldSetPanResponderCapture: () => false,
          onMoveShouldSetPanResponder: (_, gesture) =>
            Math.abs(gesture.dx) > 2 || Math.abs(gesture.dy) > 2,
          onPanResponderTerminationRequest: () => false,
          onShouldBlockNativeResponder: () => true,
          onPanResponderGrant: () => {
            onInteractionRef.current?.(true);
          },
          onPanResponderMove: (_, gesture) => {
            setDragOffset({ dx: gesture.dx, dy: gesture.dy });
          },
          onPanResponderRelease: (_, gesture) => {
            commitPan(gesture.dx, gesture.dy);
          },
          onPanResponderTerminate: (_, gesture) => {
            commitPan(gesture.dx, gesture.dy);
          },
        }),
      []
    );

    const handleLayout = (e: LayoutChangeEvent) => {
      const { width, height } = e.nativeEvent.layout;
      if (width > 0 && height > 0) {
        setViewport({ width, height });
      }
    };

    const tiles = useMemo(() => {
      const { lat, lng, zoom } = center;
      const worldCenter = latLngToWorldPixel(lat, lng, zoom);
      const centerTileX = Math.floor(worldCenter.x / TILE_SIZE);
      const centerTileY = Math.floor(worldCenter.y / TILE_SIZE);
      const maxIndex = Math.pow(2, zoom);

      const halfCols = Math.ceil(viewport.width / TILE_SIZE / 2) + 1;
      const halfRows = Math.ceil(viewport.height / TILE_SIZE / 2) + 1;

      const seenKeys = new Set<string>();
      const list: Array<{ key: string; uri: string; left: number; top: number }> = [];
      for (let dx = -halfCols; dx <= halfCols; dx++) {
        for (let dy = -halfRows; dy <= halfRows; dy++) {
          const tileY = centerTileY + dy;
          if (tileY < 0 || tileY >= maxIndex) continue;
          const tileX = (((centerTileX + dx) % maxIndex) + maxIndex) % maxIndex;
          const key = `${zoom}-${tileX}-${tileY}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);

          const left = Math.round(
            viewport.width / 2 + (centerTileX + dx) * TILE_SIZE - worldCenter.x + dragOffset.dx
          );
          const top = Math.round(
            viewport.height / 2 + (centerTileY + dy) * TILE_SIZE - worldCenter.y + dragOffset.dy
          );
          const uri = OSM_TILE_TEMPLATE.replace("{z}", String(zoom))
            .replace("{x}", String(tileX))
            .replace("{y}", String(tileY));

          list.push({ key, uri, left, top });
        }
      }
      return list;
    }, [center, viewport, dragOffset]);

    return (
      <View
        style={[styles.container, style]}
        onLayout={handleLayout}
        collapsable={false}
        {...panResponder.panHandlers}
      >
        {tiles.map((t) => (
          <Image
            key={t.key}
            source={{
              uri: t.uri,
              cache: "force-cache",
              headers: {
                "User-Agent": "HerEveMarketMobile/1.0 (https://herevemarket.com)",
              },
            }}
            style={[styles.tile, { left: t.left, top: t.top }]}
            fadeDuration={0}
            onError={() => setTileErrorCount((c) => c + 1)}
          />
        ))}

        {tileErrorCount > 8 ? (
          <View pointerEvents="none" style={styles.offlineBanner}>
            <Text style={styles.offlineText}>
              Harita katmanı geçici olarak yüklenemedi; koordinat seçimi ve manuel adres aktif.
            </Text>
          </View>
        ) : null}

        <View pointerEvents="none" style={styles.attributionBadge}>
          <Text style={styles.attributionText}>© OpenStreetMap contributors</Text>
        </View>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
    backgroundColor: "#E5ECE6",
  },
  tile: {
    position: "absolute",
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  offlineBanner: {
    position: "absolute",
    top: 8,
    left: 8,
    right: 52,
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  offlineText: {
    fontSize: 10.5,
    color: "#475569",
    fontWeight: "600",
  },
  attributionBadge: {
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
