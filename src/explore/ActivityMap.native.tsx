import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Text, View } from "react-native";
import WebView, { type WebViewMessageEvent } from "react-native-webview";
import { activityMapHtml } from "./activityMapHtml";
import type { ActivityMapProps } from "./activityTypes";

const mapDocument = { html: activityMapHtml };

export function ActivityMap({ origin, destination, coordinates, selected, center, onSelect, preview = false }: ActivityMapProps) {
  const webView = useRef<WebView<unknown>>(null);
  const [documentReady, setDocumentReady] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const mapState = JSON.stringify({ origin, destination, coordinates, selected, center, preview, canSelect: !!onSelect });

  useEffect(() => {
    if (documentReady) webView.current?.injectJavaScript("window.updateActivityMap(" + mapState + "); true;");
  }, [documentReady, mapState]);

  useEffect(() => {
    if (status !== "loading") return;
    const timeout = setTimeout(() => setStatus("error"), 20000);
    return () => clearTimeout(timeout);
  }, [status]);

  function receiveMessage(event: WebViewMessageEvent) {
    let message;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (message?.type === "ready") setDocumentReady(true);
    if (message?.type === "loaded") setStatus("ready");
    if (message?.type === "error") setStatus("error");
    if (message?.type === "pick") {
      const { lat, lng } = message;
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        onSelect?.({ lat, lng });
      }
    }
  }

  return (
    <View className={(preview ? "flex-1" : "h-64") + " overflow-hidden rounded-2xl bg-forest-soft"}>
      <WebView<unknown>
        ref={webView}
        source={mapDocument}
        accessibilityLabel="Activity route map"
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={({ url }) => {
          if (url === "about:blank") return true;
          if (/^https:\/\/(?:openfreemap\.org|www\.openmaptiles\.org|www\.openstreetmap\.org)(?:\/|$)/.test(url)) {
            void Linking.openURL(url).catch(() => {});
          }
          return false;
        }}
        setSupportMultipleWindows={false}
        mixedContentMode="never"
        scrollEnabled={false}
        onMessage={receiveMessage}
        onError={() => setStatus("error")}
        style={{ backgroundColor: "#E9EEDD" }}
      />
      {status !== "ready" && !preview && (
        <View pointerEvents="none" accessibilityLiveRegion="polite"
          className="absolute inset-0 items-center justify-center gap-2 bg-forest-soft px-4">
          {status === "loading" ? <ActivityIndicator color="#176B50" /> : (
            <Text className="text-center text-forest-deep">
              {onSelect ? "Map unavailable. Enter coordinates below." : "Map unavailable. You can still use the route details below."}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}
