import { Redirect, router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Image, Pressable, Text, View } from "react-native";
import { Screen } from "../../components/Screen";
import { exploreFeatures } from "../../exploreFeatures";

export default function ExploreFeatureScreen() {
  const { feature: id } = useLocalSearchParams<{ feature: string }>();
  const feature = exploreFeatures.find(item => item.id === id);
  if (!feature) return <Redirect href="/explore" />;

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/explore");
  }

  return (
    <Screen title={feature.title} leading={
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Explore"
        onPress={goBack} className="h-11 w-11 items-center justify-center">
        <SymbolView name={{ android: "arrow_back", ios: "arrow.left", web: "arrow_back" }} size={24} tintColor="#0F4D39" />
      </Pressable>
    }>
      <View className="w-full max-w-[520px] self-center gap-4">
        <Image source={feature.artwork} accessible={false} resizeMode="cover"
          className="aspect-[1.5] w-full rounded-3xl" style={{ backgroundColor: feature.background }} />
        <Text accessibilityRole="header" className="text-center text-2xl font-bold text-forest-deep">Coming Soon</Text>
        <Text className="text-center text-base text-forest-deep">{feature.description}</Text>
      </View>
    </Screen>
  );
}
