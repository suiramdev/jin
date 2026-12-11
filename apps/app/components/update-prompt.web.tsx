import { Button } from "@jin/ui/button";
import { color, space, type } from "@jin/ui/tokens";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

const SERVICE_WORKER = "/service-worker.js";

/**
 * Registers the service worker (production builds only) and offers a new version once it has
 * installed. The new worker waits: the app switches when the learner accepts here, or on the next
 * launch, never mid-session, because a new bundle can carry a new sync schema version (ADR 0001).
 */
export const UpdatePrompt = () => {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (__DEV__) {
      return;
    }

    const register = async () => {
      const registration =
        await navigator.serviceWorker.register(SERVICE_WORKER);

      const offerWaiting = () => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          setWaiting(registration.waiting);
        }
      };

      offerWaiting();

      registration.addEventListener("updatefound", () => {
        registration.installing?.addEventListener("statechange", offerWaiting);
      });
    };

    void register();
  }, []);

  if (!waiting) {
    return null;
  }

  const update = () => {
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      globalThis.location.reload();
    });

    waiting.postMessage("jin:update", []);
  };

  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <Text style={styles.text}>Update ready</Text>
      <Button label="Restart to update" variant="text" onPress={update} />
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.lg,
    backgroundColor: color.surfaceMuted,
  },
  text: { ...type.caption, color: color.text },
});
