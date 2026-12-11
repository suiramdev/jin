import { withVarlockMetroConfig } from "@varlock/expo-integration/metro-config";
import { getDefaultConfig } from "expo/metro-config";

export default withVarlockMetroConfig(getDefaultConfig(import.meta.dirname));
