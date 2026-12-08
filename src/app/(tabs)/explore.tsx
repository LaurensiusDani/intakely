import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Screen } from "../../components/Screen";
import { exploreFeatures } from "../../exploreFeatures";

export default function ExploreScreen() {
  return (
    <Screen title="Explore">
      {exploreFeatures.map(feature => (
        <Pressable key={feature.id} accessibilityRole="button" accessibilityLabel={feature.title}
          accessibilityHint={feature.description}
          onPress={() => router.push({ pathname: "/explore-feature/[feature]", params: { feature: feature.id } })}
          className="min-h-[200px] w-full max-w-[440px] self-center overflow-hidden rounded-3xl active:opacity-80"
          style={{ backgroundColor: feature.background, aspectRatio: feature.cardAspectRatio }}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image source={feature.artwork} accessible={false} contentFit="cover"
              contentPosition="left center" style={StyleSheet.absoluteFill} />
          </View>
          <View className="flex-1 justify-center px-5 py-6">
            <View className="max-w-[48%] gap-2.5">
              <Text className="text-[28px] font-bold leading-[30px] text-forest-deep">{feature.cardTitle}</Text>
              <Text className="text-sm leading-5 text-forest-deep">{feature.description}</Text>
            </View>
          </View>
          <View className="absolute bottom-3 right-3 h-10 w-10 items-center justify-center rounded-full bg-[#FFFCF7]">
            <SymbolView name={{ android: "arrow_forward", ios: "arrow.right", web: "arrow_forward" }}
              size={22} tintColor="#0F4D39" />
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}
