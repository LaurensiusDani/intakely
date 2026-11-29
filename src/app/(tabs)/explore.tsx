import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Screen } from "../../components/Screen";
import { exploreFeatures } from "../../exploreFeatures";

export default function ExploreScreen() {
  return (
    <Screen title="Explore">
      {exploreFeatures.map(feature => (
        <Pressable key={feature.id} accessibilityRole="button" accessibilityLabel={feature.title}
          accessibilityHint={feature.description}
          onPress={() => router.push({ pathname: "/explore-feature/[feature]", params: { feature: feature.id } })}
          className="min-h-[208px] w-full max-w-[520px] self-center justify-center overflow-hidden rounded-3xl px-5 py-6 active:opacity-80"
          style={{ backgroundColor: feature.background }}>
          <Image source={feature.artwork} accessible={false} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} />
          <View className="w-[54%] gap-2">
            <Text className="text-2xl font-bold leading-tight text-[#102127]">{feature.title}</Text>
            <Text className="text-sm leading-5 text-[#102127]">{feature.description}</Text>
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
