import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, BackHandler, KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeInLeft, FadeInRight, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError } from "@/core/backend";
import { googleAvailable } from "@/core/google";
import { useSession } from "@/core/session";
import { CODE_LENGTH, CodeInput } from "@/features/auth/code-input";
import { GoogleButton } from "@/features/auth/google-button";
import { ease, enter, spring } from "@/motion";
import { haptic } from "@/motion/haptics";
import { space, useTheme } from "@/theme";
import { Button, IconButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";

type Step = "password" | "code" | "recovery";

export default function SignIn() {
  const { c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const sending = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState("");
  const [step, setStep] = useState<Step>("password");
  /** 1 when the new step comes from the right, -1 from the left, 0 on first show. */
  const [direction, setDirection] = useState<-1 | 0 | 1>(0);
  const [error, setError] = useState<string | null>(null);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [busy, setBusy] = useState<false | "password" | "google">(false);
  const google = useQuery({ queryKey: ["server", "google"], queryFn: googleAvailable, staleTime: Infinity });
  const shake = useSharedValue(0);
  const shaking = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const go = (next: Step, from: -1 | 1) => {
    setDirection(from);
    setStep(next);
    setError(null);
  };
  const backToPassword = () => {
    setCode("");
    setRecovery("");
    go("password", -1);
  };

  const fail = (message: string, show = setError) => {
    show(message);
    haptic.error();
    shake.value = withSpring(0, { ...spring.bouncy, velocity: 900 });
    AccessibilityInfo.announceForAccessibility(message);
  };

  const submit = async (second?: string) => {
    if (sending.current) return;
    if (!email.trim() || !password) return fail("Enter your email and password.");
    if (step !== "password" && !second) return fail(step === "code" ? "Enter the six digit code." : "Enter a recovery code.");
    sending.current = true;
    setBusy("password");
    setError(null);
    setGoogleError(null);
    try {
      // The route guard moves on by itself.
      await useSession.getState().signIn(email, password, second);
    } catch (e) {
      sending.current = false;
      setBusy(false);
      if (e instanceof ApiError && e.totpRequired && !second) return go("code", 1);
      setCode("");
      fail(e instanceof ApiError ? e.message : "Could not reach MailPines. Check your connection and try again.");
    }
  };

  const withGoogle = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy("google");
    setError(null);
    setGoogleError(null);
    try {
      if (await useSession.getState().signInWithGoogle()) return;
    } catch (e) {
      fail(e instanceof ApiError ? e.message : "Google sign-in could not be completed. Please try again.", setGoogleError);
    }
    sending.current = false;
    setBusy(false);
  };

  const second = step === "code" ? code : step === "recovery" ? recovery.trim() : undefined;

  // The Android back button steps back to the password first.
  useEffect(() => {
    if (step === "password") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      backToPassword();
      return true;
    });
    return () => sub.remove();
  });

  const entering = direction === 0 ? undefined : (direction === 1 ? FadeInRight : FadeInLeft).duration(280).easing(ease.out);
  const pad = { paddingLeft: insets.left + space.xl, paddingRight: insets.right + space.xl };

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.fill, { backgroundColor: c.bg }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical={false}
        contentContainerStyle={[styles.content, pad, { paddingTop: insets.top + space.sm }]}
      >
        <View style={styles.column}>
          <IconButton
            icon={ArrowLeft}
            label={step === "password" ? "Back" : "Back to email and password"}
            onPress={() => {
              if (step !== "password") backToPassword();
              else if (router.canGoBack()) router.back();
              else router.replace("/welcome");
            }}
            style={styles.back}
          />
          <Animated.View key={step} entering={entering} style={styles.step}>
            <View style={styles.heading}>
              <Txt variant="title" accessibilityRole="header">
                {step === "password" ? "Sign in" : step === "code" ? "Enter your code" : "Recovery code"}
              </Txt>
              <Txt tone="muted">
                {step === "password"
                  ? "Use the email and password for your workspace."
                  : step === "code"
                    ? "Open your authenticator app and type the six digits."
                    : "Type one of the recovery codes you saved. Each one works once."}
              </Txt>
            </View>

            <Animated.View style={[styles.form, shaking]}>
              {step === "password" && (
                <>
                  <Field
                    label="Email"
                    value={email}
                    onChangeText={(v) => {
                      setEmail(v);
                      setError(null);
                    }}
                    textContentType="username"
                    autoComplete="email"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => passwordInput.current?.focus()}
                  />
                  <Field
                    ref={passwordInput}
                    label="Password"
                    secure
                    value={password}
                    error={error}
                    onChangeText={(v) => {
                      setPassword(v);
                      setError(null);
                    }}
                    textContentType="password"
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="go"
                    onSubmitEditing={() => void submit()}
                  />
                  {google.data && (
                    // Below the fields, so arriving late never moves what is being typed in.
                    <Animated.View entering={enter(0)} style={styles.google}>
                      <View style={styles.or}>
                        <View style={[styles.rule, { backgroundColor: c.line }]} />
                        <Txt variant="small" tone="muted">
                          or
                        </Txt>
                        <View style={[styles.rule, { backgroundColor: c.line }]} />
                      </View>
                      <GoogleButton onPress={() => void withGoogle()} busy={busy === "google"} disabled={!!busy} />
                      {!!googleError && (
                        <Txt variant="small" tone="danger" accessibilityLiveRegion="polite" style={styles.center}>
                          {googleError}
                        </Txt>
                      )}
                    </Animated.View>
                  )}
                </>
              )}

              {step === "code" && (
                <>
                  <CodeInput
                    value={code}
                    error={!!error}
                    onChange={(digits) => {
                      setCode(digits);
                      if (digits) setError(null);
                      if (digits.length === CODE_LENGTH && digits !== code) void submit(digits);
                    }}
                  />
                  {!!error && (
                    <Txt variant="small" tone="danger" accessibilityLiveRegion="polite" style={styles.center}>
                      {error}
                    </Txt>
                  )}
                </>
              )}

              {step === "recovery" && (
                <Field
                  label="Recovery code"
                  autoFocus
                  value={recovery}
                  error={error}
                  onChangeText={(v) => {
                    setRecovery(v);
                    setError(null);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="off"
                  returnKeyType="go"
                  onSubmitEditing={() => void submit(recovery.trim())}
                />
              )}
            </Animated.View>

            {step !== "password" && (
              <Press onPress={() => go(step === "code" ? "recovery" : "code", step === "code" ? 1 : -1)} style={styles.switch}>
                <Txt variant="label" tone="accent" style={styles.underline}>
                  {step === "code" ? "Use a recovery code" : "Use a code from your app"}
                </Txt>
              </Press>
            )}
          </Animated.View>
        </View>
      </ScrollView>

      {/* Outside the scroll view, so the keyboard can never cover it. */}
      <View style={[styles.footer, pad, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
        <View style={styles.column}>
          <Button title="Sign in" busy={busy === "password"} disabled={busy === "google"} onPress={() => void submit(second)} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, alignItems: "center", paddingBottom: space.lg },
  column: { width: "100%", maxWidth: 460 },
  back: { marginLeft: -10 },
  step: { gap: space.xl, marginTop: space.md },
  heading: { gap: space.sm },
  form: { gap: space.md },
  google: { gap: space.lg, marginTop: space.sm },
  or: { flexDirection: "row", alignItems: "center", gap: space.md },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  switch: { minHeight: 44, alignSelf: "center", justifyContent: "center", paddingHorizontal: space.md },
  underline: { textDecorationLine: "underline" },
  center: { textAlign: "center" },
  footer: { alignItems: "center", paddingTop: space.sm },
});
