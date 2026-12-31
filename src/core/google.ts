import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { ApiError } from "./backend";
import { API_ORIGIN } from "./config";
import { base64url, GOOGLE_RETURN, googleStartUrl, readGoogleReturn } from "./google-link";
import { call } from "./live";

const MESSAGES = {
  account_exists:
    "This email already has a workspace with a password. Sign in with that password, or connect Google in Account settings on the web.",
  failed: "Google sign-in could not be completed. Please try again.",
};

const random = (bytes: number) => Array.from(Crypto.getRandomBytes(bytes), (b) => b.toString(16).padStart(2, "0")).join("");

/** Whether this server offers Google sign-in. */
export const googleAvailable = async () => (await call("/api/config", {})).google === true;

/**
 * Signs in through the system browser and returns a session token, or null when
 * the person closes it. The browser only sees a code that works once and is
 * useless without `verifier`, which never leaves this function except to the server.
 */
export async function googleToken(): Promise<string | null> {
  if (Platform.OS === "android" && Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    throw new ApiError(0, "Google sign-in needs the installed MailPines app. It can't return to Expo Go on Android.");
  }
  const verifier = random(32);
  const state = random(16);
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  const result = await WebBrowser.openAuthSessionAsync(googleStartUrl(API_ORIGIN, state, base64url(hash)), GOOGLE_RETURN);
  if (result.type !== "success") return null;
  const back = readGoogleReturn(result.url, state);
  if ("error" in back) {
    if (back.error === "cancelled") return null;
    throw new ApiError(401, MESSAGES[back.error]);
  }
  const { token } = await call("/api/desktop/google/exchange", { body: { code: back.code, verifier } });
  if (typeof token !== "string" || token.length < 32) throw new ApiError(502, MESSAGES.failed);
  return token;
}
