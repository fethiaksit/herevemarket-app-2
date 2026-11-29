import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { dailyDeals } from "../../constants/mockData";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../../theme";

type Props = {
  banners?: number[];
  onPressBanner?: (index: number) => void;
};

export const CampaignBanner: React.FC<Props> = ({ banners = dailyDeals, onPressBanner }) => {
  const { width } = Dimensions.get("window");
  const cardWidth = width - SPACING.md * 2;
  const cardHeight = Math.round(cardWidth * 0.44);

  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    if (banners.length <= 1) return;
    timerRef.current = setInterval(() => {
      setActiveIndex((prev) => {
        const next = prev >= banners.length - 1 ? 0 : prev + 1;
        scrollRef.current?.scrollTo({
          x: next * cardWidth,
          animated: true,
        });
        return next;
      });
    }, 4500);
  }, [banners.length, cardWidth, stopTimer]);

  useEffect(() => {
    startTimer();
    return stopTimer;
  }, [startTimer, stopTimer]);

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / cardWidth);
    setActiveIndex(Math.max(0, Math.min(index, banners.length - 1)));
    startTimer();
  };

  if (!banners.length) return null;

  return (
    <View style={styles.wrapper}>
      <View style={[styles.carouselCard, SHADOWS.sm, { width: cardWidth, height: cardHeight }]}>
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          onScrollBeginDrag={stopTimer}
          onMomentumScrollEnd={handleMomentumEnd}
        >
          {banners.map((imgSource, idx) => (
            <TouchableOpacity
              key={idx}
              activeOpacity={0.94}
              onPress={() => onPressBanner?.(idx)}
              style={{ width: cardWidth, height: cardHeight }}
            >
              <Image
                source={imgSource}
                style={styles.bannerImage}
                resizeMode="cover"
              />
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Page Indicator Dots */}
      <View style={styles.dotsRow}>
        {banners.map((_, idx) => {
          const active = idx === activeIndex;
          return (
            <View
              key={idx}
              style={[styles.dot, active && styles.dotActive]}
            />
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: SPACING.md,
    marginTop: SPACING.md,
  },
  carouselCard: {
    borderRadius: RADIUS.lg,
    overflow: "hidden",
    backgroundColor: COLORS.primary,
  },
  bannerImage: {
    width: "100%",
    height: "100%",
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: COLORS.border,
  },
  dotActive: {
    width: 22,
    backgroundColor: COLORS.primary,
  },
});
