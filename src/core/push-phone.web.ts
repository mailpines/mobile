import type { PushPhone } from "./push-phone";

export type { PushPermission, PushPhone } from "./push-phone";

export const phone: PushPhone = {
  unsupported: "Available in the phone app.",
  prepare: async () => {},
  permission: async () => "denied",
  ask: async () => "denied",
  token: async () => Promise.reject(new Error("Available in the phone app.")),
  onTokenChange: () => () => {},
  useTap: () => null,
  clearTap: () => {},
  dismiss: async () => {},
  forget: async () => {},
};
