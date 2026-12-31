/** iPhones and browsers don't let apps read the light sensor. Android has its own file. */
export const lightSensor: {
  available: () => Promise<boolean>;
  /** Calls back about twice a second with the brightness in lux. Returns a stop function. */
  watch: (fn: (lux: number) => void) => () => void;
} = { available: async () => false, watch: () => () => {} };
