import React, { memo, useEffect, useRef, useState } from "react";
import {
  Animated,
  Image,
  ImageSourcePropType,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, RADIUS } from "../../theme";
import { buildImageUrl } from "../../utils/buildImageUrl";
import { Skeleton } from "../ui/Skeleton";

const fallbackLogo = require("../../../assets/newlogo1.png");

// In-memory cache of verified loaded URIs for instant screen transitions without re-flashing skeletons
const loadedUriCache = new Set<string>();
const failedUriCache = new Set<string>();

export type ProductImageVariant = "list" | "detail" | "category" | "thumb";

type Props = {
  imagePath?: string;
  imageUrl?: string;
  fallbackSource?: ImageSourcePropType;
  productName?: string;
  categoryName?: string;
  variant?: ProductImageVariant;
  size?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
};

export const ProductImage: React.FC<Props> = memo(
  ({
    imagePath,
    imageUrl,
    fallbackSource,
    productName,
    variant = "list",
    size,
    borderRadius = RADIUS.sm,
    style,
  }) => {
    const resolvedUri = React.useMemo(() => {
      if (imagePath && imagePath.trim().length > 0) {
        return buildImageUrl(imagePath.trim());
      }
      if (imageUrl && imageUrl.trim().length > 0) {
        const trimmed = imageUrl.trim();
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
          return trimmed;
        }
        return buildImageUrl(trimmed);
      }
      return "";
    }, [imagePath, imageUrl]);

    const alreadyLoaded = Boolean(resolvedUri && loadedUriCache.has(resolvedUri));
    const alreadyFailed = Boolean(resolvedUri && failedUriCache.has(resolvedUri));

    const [loading, setLoading] = useState<boolean>(Boolean(resolvedUri && !alreadyLoaded && !alreadyFailed));
    const [hasError, setHasError] = useState<boolean>(alreadyFailed);
    const fadeAnim = useRef(new Animated.Value(alreadyLoaded ? 1 : 0)).current;

    useEffect(() => {
      if (!resolvedUri) {
        setLoading(false);
        setHasError(false);
        return;
      }
      if (loadedUriCache.has(resolvedUri)) {
        setLoading(false);
        setHasError(false);
        fadeAnim.setValue(1);
        return;
      }
      if (failedUriCache.has(resolvedUri)) {
        setLoading(false);
        setHasError(true);
        return;
      }
      setLoading(true);
      setHasError(false);
      fadeAnim.setValue(0);
    }, [resolvedUri, fadeAnim]);

    const handleLoadEnd = () => {
      if (resolvedUri) {
        loadedUriCache.add(resolvedUri);
      }
      setLoading(false);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }).start();
    };

    const handleError = () => {
      if (resolvedUri) {
        failedUriCache.add(resolvedUri);
      }
      setLoading(false);
      setHasError(true);
    };

    const containerDimensions: ViewStyle = size
      ? { width: size, height: size, borderRadius }
      : { width: "100%", height: "100%", borderRadius };

    // Local require() asset source (e.g. AI category WebP assets)
    if (!resolvedUri && fallbackSource) {
      return (
        <View style={[styles.container, containerDimensions, style]}>
          <Image
            source={fallbackSource}
            style={styles.image}
            resizeMode="contain"
          />
        </View>
      );
    }

    // Fallback when no URI or broken URI
    if (!resolvedUri || hasError) {
      return (
        <View style={[styles.container, styles.fallbackContainer, containerDimensions, style]}>
          {fallbackSource ? (
            <Image
              source={fallbackSource}
              style={styles.image}
              resizeMode="contain"
            />
          ) : (
            <View style={styles.brandFallbackInner}>
              <Image
                source={fallbackLogo}
                style={variant === "detail" ? styles.fallbackLogoLarge : styles.fallbackLogoSmall}
                resizeMode="contain"
              />
              {productName && variant !== "thumb" ? (
                <View style={styles.fallbackLabelRow}>
                  <Ionicons name="cube-outline" size={11} color={COLORS.primary} />
                  <Text style={styles.fallbackCaption} numberOfLines={1}>
                    {productName}
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </View>
      );
    }

    return (
      <View style={[styles.container, containerDimensions, style]}>
        {loading ? (
          <View style={styles.skeletonOverlay}>
            <Skeleton width="100%" height="100%" borderRadius={borderRadius} />
          </View>
        ) : null}

        <Animated.Image
          source={{ uri: resolvedUri, cache: "force-cache" }}
          style={[
            styles.image,
            variant === "detail" && styles.detailImagePadding,
            { opacity: fadeAnim },
          ]}
          resizeMode="contain"
          onLoad={handleLoadEnd}
          onError={handleError}
        />
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    position: "relative",
  },
  fallbackContainer: {
    backgroundColor: COLORS.primarySoft,
  },
  skeletonOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1,
  },
  image: {
    width: "92%",
    height: "92%",
  },
  detailImagePadding: {
    width: "86%",
    height: "86%",
  },
  brandFallbackInner: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  fallbackLogoSmall: {
    width: 58,
    height: 32,
    opacity: 0.88,
  },
  fallbackLogoLarge: {
    width: 110,
    height: 58,
    opacity: 0.9,
  },
  fallbackLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
    gap: 3,
    maxWidth: 110,
  },
  fallbackCaption: {
    fontSize: 9.5,
    fontWeight: "600",
    color: COLORS.primary,
  },
});
