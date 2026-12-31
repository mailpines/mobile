import { LightSensor } from "expo-sensors";
import type { lightSensor as Contract } from "./light-sensor";

export const lightSensor: typeof Contract = {
  available: () => LightSensor.isAvailableAsync().catch(() => false),
  watch(fn) {
    LightSensor.setUpdateInterval(500);
    const sub = LightSensor.addListener(({ illuminance }) => fn(illuminance));
    return () => sub.remove();
  },
};
