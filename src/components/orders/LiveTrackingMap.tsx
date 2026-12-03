import { StyleProp, ViewStyle } from "react-native";

export type LiveTrackingPoint = {
  latitude: number;
  longitude: number;
};

export type LiveTrackingMapProps = {
  courierLocation?: LiveTrackingPoint | null;
  deliveryLocation?: LiveTrackingPoint | null;
  courierName?: string;
  style?: StyleProp<ViewStyle>;
};

export { LiveTrackingMap } from "./LiveTrackingMap.android";
