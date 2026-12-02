import React, { useMemo } from "react";
import {
  Image,
  ImageSourcePropType,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { COLORS } from "../../theme";

const DEFAULT_ASPECT_RATIO = 1536 / 1024;

export default function HomeSlider({
  dailyDeals,
  sliderRef,
  setActiveDealIndex,
  onUserInteraction,
}: {
  dailyDeals: ImageSourcePropType[];
  sliderRef: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
  itemWidth?: number;
  sidePeek?: number;
  gap?: number;
  snapInterval?: number;
  setActiveDealIndex: (value: number) => void;
  onUserInteraction: () => void;
}) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const slideWidth = Math.max(Math.round(windowWidth), 320);

  const slideHeight = useMemo(() => {
    let ratio = DEFAULT_ASPECT_RATIO;
    if (dailyDeals.length > 0) {
      const ratios = dailyDeals.map((src) => {
        try {
          const resolved = Image.resolveAssetSource(src);
          const w = resolved?.width;
          const h = resolved?.height;
          if (typeof w === "number" && w > 0 && typeof h === "number" && h > 0) {
            return w / h;
          }
        } catch {
          // ignore
        }
        return DEFAULT_ASPECT_RATIO;
      });
      ratio = Math.min(...ratios);
    }
    const naturalHeight = Math.round(slideWidth / ratio);
    return Math.min(naturalHeight, Math.round(Math.max(windowHeight * 0.42, 220)));
  }, [dailyDeals, slideWidth, windowHeight]);

  return (
    <View style={[localStyles.sliderContainer, { width: slideWidth, height: slideHeight }]}>
      <ScrollView
        ref={sliderRef}
        horizontal
        pagingEnabled
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        disableIntervalMomentum
        onScrollBeginDrag={onUserInteraction}
        onMomentumScrollEnd={(e) => {
          const offsetX = e.nativeEvent.contentOffset.x;
          const next = Math.round(offsetX / slideWidth);
          setActiveDealIndex(Math.max(0, Math.min(next, dailyDeals.length - 1)));
        }}
      >
        {dailyDeals.map((img, i) => (
          <View
            key={i}
            style={[localStyles.slideItem, { width: slideWidth, height: slideHeight }]}
          >
            <Image
              source={img}
              style={localStyles.slideImage}
              resizeMode="contain"
              fadeDuration={0}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const localStyles = StyleSheet.create({
  sliderContainer: {
    overflow: "hidden",
    backgroundColor: COLORS.primary,
  },
  slideItem: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.primary,
  },
  slideImage: {
    width: "100%",
    height: "100%",
  },
});
