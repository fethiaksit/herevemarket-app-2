import { StyleProp, ViewStyle } from "react-native";

export type AddressMapRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

export type AddressMapRef = {
  animateToRegion: (region: AddressMapRegion, durationMs?: number) => void;
};

export type AddressMapViewProps = {
  initialRegion: AddressMapRegion;
  onRegionChangeComplete: (region: AddressMapRegion) => void;
  onInteractionChange?: (interacting: boolean) => void;
  style?: StyleProp<ViewStyle>;
};

// Platform-specific implementations live in AddressMapView.ios.tsx (native Apple Maps)
// and AddressMapView.android.tsx (OpenStreetMap tile-based interactive map).
export { AddressMapView } from "./AddressMapView.ios";
