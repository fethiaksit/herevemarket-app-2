import React, { forwardRef, useImperativeHandle, useRef } from "react";
import MapView, { Region } from "react-native-maps";
import { AddressMapRef, AddressMapViewProps } from "./AddressMapView";

/**
 * iOS native Apple Maps (MapKit) implementation — zero Google Maps SDK or API keys.
 */
export const AddressMapView = forwardRef<AddressMapRef, AddressMapViewProps>(
  ({ initialRegion, onRegionChangeComplete, style }, ref) => {
    const innerRef = useRef<MapView | null>(null);

    useImperativeHandle(ref, () => ({
      animateToRegion: (region, durationMs = 400) => {
        innerRef.current?.animateToRegion(region as Region, durationMs);
      },
    }));

    return (
      <MapView
        ref={innerRef}
        style={style}
        initialRegion={initialRegion}
        onRegionChangeComplete={(region) => onRegionChangeComplete(region)}
        showsUserLocation
        showsMyLocationButton={false}
        rotateEnabled={false}
      />
    );
  }
);
