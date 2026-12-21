import { ImageBackground, StyleSheet, View, type ImageSourcePropType } from "react-native";

import { COVER_HEIGHT } from "@/constants/cover";

const TOP_SHADOW_HEIGHT = 90;
const DEFAULT_COVER = require("../../assets/images/default-cover.jpg") as ImageSourcePropType;

type Props = {
  uri?: string | null;
};

export function CoverPhoto({ uri }: Props) {
  return (
    <ImageBackground
      source={uri ? { uri } : DEFAULT_COVER}
      resizeMode="cover"
      style={styles.photo}
      accessibilityRole="image"
      accessibilityLabel="대문 사진"
    >
      <View pointerEvents="none" style={styles.topShadow} />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  photo: {
    height: COVER_HEIGHT,
    justifyContent: "flex-start",
  },
  topShadow: {
    height: TOP_SHADOW_HEIGHT,
    backgroundImage:
      "linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0) 100%)",
  },
});
