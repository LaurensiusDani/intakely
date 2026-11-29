import type { ViewStyle } from "react-native";

export const exploreFeatures = [
  {
    id: "activity-routes",
    title: "Activity Routes",
    description: "See route distance, duration, and estimated calories.",
    background: "#E7F1CB",
    artwork: require("../Design/Explore_Asset/Explore_ActivityRoutes_Background.png"),
    // Crop the transparent padding baked into the artwork.
    artworkFrame: { position: "absolute", left: "-6%", top: "-11%", width: "112%", height: "120%" },
  },
  {
    id: "nutrition-health",
    title: "Nutrition & Health",
    description: "Learn about nutrition and test your knowledge with quizzes.",
    background: "#FDF0D7",
    artwork: require("../Design/Explore_Asset/Explore_Nutritions-Health_Background.png"),
    artworkFrame: { position: "absolute", left: "-5%", top: "-24%", width: "110%", height: "138%" },
  },
] as const satisfies readonly {
  id: string;
  title: string;
  description: string;
  background: string;
  artwork: number;
  artworkFrame: ViewStyle;
}[];
