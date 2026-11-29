import type { ComponentRef, ReactNode, Ref } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export function Screen({ title, leading, children, scrollRef }: { title: string; leading?: ReactNode; children: ReactNode; scrollRef?: Ref<ComponentRef<typeof ScrollView>> }) {
  return (
    <SafeAreaView edges={["top", "left", "right"]} className="flex-1 bg-cream">
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerStyle={{ padding: 24, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row items-center gap-2">
          {leading}
          <Text accessibilityRole="header" className="flex-shrink text-3xl font-bold text-forest-deep">
            {title}
          </Text>
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
