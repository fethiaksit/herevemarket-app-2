import React, { useEffect, useState } from "react";
import { Image, ImageStyle, StyleProp, View, ViewStyle } from "react-native";

const fallbackLogo = require("../../assets/logo.png");

type Props = {
  uri?: string;
  style?: StyleProp<ImageStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  resizeMode?: "contain" | "cover" | "stretch" | "center";
};

export function ProductImage({ uri, style, containerStyle, resizeMode = "contain" }: Props) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  if (!uri || failed) {
    return (
      <View
        style={[
          {
            backgroundColor: "#FFFFFF",
            alignItems: "center",
            justifyContent: "center",
          },
          containerStyle,
        ]}
      >
        <Image source={fallbackLogo} style={style} resizeMode="contain" />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={style}
      resizeMode={resizeMode}
      onError={() => setFailed(true)}
    />
  );
}
