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
import { SliderItemDto } from "../../services/api/marketing";
import { COLORS, SPACING } from "../../theme";
import { buildImageUrl } from "../../utils/buildImageUrl";

const DEFAULT_SLIDER_ASPECT_RATIO = 1536 / 1024; // 3:2 exact ratio of 1536x1024 slides

type Props = {
  banners?: ImageSourcePropType[];
  sliderItems?: SliderItemDto[];
  onPressBanner?: (index: number) => void;
  onPressSliderItem?: (item: SliderItemDto, index: number) => void;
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
  sliderItems,
  onPressBanner,
  onPressSliderItem,
}) => {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const slideWidth = Math.max(Math.round(windowWidth), 320);

  // Build unified slide entries: use dynamic backend sliders when available, otherwise fallback to local dailyDeals
  const slides = useMemo(() => {
    const validDynamic = (sliderItems || [])
      .map((s) => {
        const uri = buildImageUrl(s.imageUrl || s.imagePath || "");
        if (!uri) return null;
        const ratio =
          typeof s.aspectRatio === "number" && s.aspectRatio > 0.4
            ? s.aspectRatio
            : DEFAULT_SLIDER_ASPECT_RATIO;
        return {
          key: s.id,
          source: { uri } as ImageSourcePropType,
          aspectRatio: ratio,
          sliderItem: s,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (validDynamic.length > 0) {
      return validDynamic;
    }

    return banners.map((src, idx) => ({
      key: `fallback-${idx}`,
      source: src,
      aspectRatio: resolveBannerAspectRatio(src),
      sliderItem: undefined as SliderItemDto | undefined,
    }));
  }, [sliderItems, banners]);

  const bannerAspectRatio = useMemo(() => {
    if (!slides.length) return DEFAULT_SLIDER_ASPECT_RATIO;
    const ratios = slides.map((s) => s.aspectRatio || DEFAULT_SLIDER_ASPECT_RATIO);
    return Math.min(...ratios);
  }, [slides]);

  const slideHeight = useMemo(() => {
    const naturalHeight = Math.round(slideWidth / bannerAspectRatio);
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

  useEffect(() => {
    if (activeIndex >= slides.length && slides.length > 0) {
      setActiveIndex(0);
      activeIndexRef.current = 0;
    }
  }, [slides.length, activeIndex]);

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
    if (slides.length <= 1) return;
    timerRef.current = setInterval(() => {
      const next =
        activeIndexRef.current >= slides.length - 1
          ? 0
          : activeIndexRef.current + 1;
      activeIndexRef.current = next;
      setActiveIndex(next);
      scrollRef.current?.scrollTo({
        x: next * slideWidth,
        animated: true,
      });
    }, 4500);
  }, [slides.length, slideWidth, stopTimer]);

  useEffect(() => {
    startTimer();
    return stopTimer;
  }, [startTimer, stopTimer]);

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / slideWidth);
    const clamped = Math.max(0, Math.min(index, slides.length - 1));
    activeIndexRef.current = clamped;
    setActiveIndex(clamped);
    startTimer();
  };

  if (!slides.length) return null;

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
          {slides.map((slide, idx) => (
            <TouchableOpacity
              key={slide.key}
              activeOpacity={0.96}
              onPress={() => {
                if (slide.sliderItem && onPressSliderItem) {
                  onPressSliderItem(slide.sliderItem, idx);
                } else {
                  onPressBanner?.(idx);
                }
              }}
              style={[
                styles.slideFrame,
                { width: slideWidth, height: slideHeight },
              ]}
            >
              <Image
                source={slide.source}
                style={styles.bannerImage}
                resizeMode="contain"
                fadeDuration={0}
              />
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {slides.length > 1 ? (
        <View style={styles.dotsRow}>
          {slides.map((slide, idx) => {
            const active = idx === activeIndex;
            return (
              <TouchableOpacity
                key={slide.key}
                accessibilityRole="button"
                accessibilityLabel={slide.sliderItem?.title || `Kampanya ${idx + 1}`}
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
