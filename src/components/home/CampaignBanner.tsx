import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  ImageSourcePropType,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { dailyDeals } from "../../constants/mockData";
import { COLORS, SPACING } from "../../theme";

const DEFAULT_SLIDER_ASPECT_RATIO = 1536 / 1024; // 3:2 exact ratio of slider4..slider9 assets

type Props = {
  banners?: ImageSourcePropType[];
  onPressBanner?: (index: number) => void;
};

function resolveBannerAspectRatio(source: ImageSourcePropType | undefined): number {
  if (!source) return DEFAULT_SLIDER_ASPECT_RATIO;
  try {
    const resolved = Image.resolveAssetSource(source);
    const w = resolved?.width;
    const h = resolved?.height;
    if (typeof w === "number" && w > 0 && typeof h === "number" && h > 0) {
      return w / h;
    }
  } catch {
    // Fallback to default 3:2 ratio
  }
  return DEFAULT_SLIDER_ASPECT_RATIO;
}

export const CampaignBanner: React.FC<Props> = ({
  banners = dailyDeals,
  onPressBanner,
}) => {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const slideWidth = Math.max(Math.round(windowWidth), 320);

  // Use the real aspect ratio of the source campaign assets so images never crop or stretch
  const bannerAspectRatio = useMemo(() => {
    if (!banners.length) return DEFAULT_SLIDER_ASPECT_RATIO;
    const ratios = banners.map((src) => resolveBannerAspectRatio(src));
    // Use the narrowest (tallest) aspect ratio among slides so `contain` never clips any slide
    return Math.min(...ratios);
  }, [banners]);

  const slideHeight = useMemo(() => {
    const naturalHeight = Math.round(slideWidth / bannerAspectRatio);
    // Keep landscape / very short viewports usable while preserving full proportion in portrait
    const maxAllowed = Math.round(Math.max(windowHeight * 0.42, 220));
    return Math.min(naturalHeight, maxAllowed);
  }, [slideWidth, bannerAspectRatio, windowHeight]);

  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeIndexRef = useRef(0);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  // Keep current slide aligned cleanly whenever screen width changes
  useEffect(() => {
    scrollRef.current?.scrollTo({
      x: activeIndexRef.current * slideWidth,
      animated: false,
    });
  }, [slideWidth]);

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
      const next =
        activeIndexRef.current >= banners.length - 1
          ? 0
          : activeIndexRef.current + 1;
      activeIndexRef.current = next;
      setActiveIndex(next);
      scrollRef.current?.scrollTo({
        x: next * slideWidth,
        animated: true,
      });
    }, 4500);
  }, [banners.length, slideWidth, stopTimer]);

  useEffect(() => {
    startTimer();
    return stopTimer;
  }, [startTimer, stopTimer]);

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / slideWidth);
    const clamped = Math.max(0, Math.min(index, banners.length - 1));
    activeIndexRef.current = clamped;
    setActiveIndex(clamped);
    startTimer();
  };

  if (!banners.length) return null;

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.carouselViewport,
          { width: slideWidth, height: slideHeight },
        ]}
      >
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          disableIntervalMomentum
          scrollEventThrottle={16}
          onScrollBeginDrag={stopTimer}
          onMomentumScrollEnd={handleMomentumEnd}
          contentContainerStyle={styles.scrollContent}
        >
          {banners.map((imgSource, idx) => (
            <TouchableOpacity
              key={idx}
              activeOpacity={0.96}
              onPress={() => onPressBanner?.(idx)}
              style={[
                styles.slideFrame,
                { width: slideWidth, height: slideHeight },
              ]}
            >
              <Image
                source={imgSource}
                style={styles.bannerImage}
                resizeMode="contain"
                fadeDuration={0}
              />
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Page Indicator Dots */}
      {banners.length > 1 ? (
        <View style={styles.dotsRow}>
          {banners.map((_, idx) => {
            const active = idx === activeIndex;
            return (
              <TouchableOpacity
                key={idx}
                accessibilityRole="button"
                accessibilityLabel={`Kampanya ${idx + 1}`}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                onPress={() => {
                  stopTimer();
                  activeIndexRef.current = idx;
                  setActiveIndex(idx);
                  scrollRef.current?.scrollTo({
                    x: idx * slideWidth,
                    animated: true,
                  });
                  startTimer();
                }}
                style={[styles.dot, active && styles.dotActive]}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
    marginTop: SPACING.sm,
  },
  carouselViewport: {
    overflow: "hidden",
    backgroundColor: COLORS.primary,
  },
  scrollContent: {
    paddingHorizontal: 0,
  },
  slideFrame: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.primary,
    overflow: "hidden",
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
