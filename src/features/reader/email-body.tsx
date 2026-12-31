import { File } from "expo-file-system";
import { useRef } from "react";
import { StyleSheet } from "react-native";
import { WebView } from "react-native-webview";
import { fetchAttachment } from "@/core/files";
import { useEmailPage, type EmailBodyProps } from "./email-body-shared";
import { escapeForScript } from "./html";

export function EmailBody(props: EmailBodyProps) {
  const web = useRef<WebView<object>>(null);
  const { document, height, receive } = useEmailPage(props, {
    send: (images) => web.current?.injectJavaScript(`window.mpImages&&window.mpImages(${escapeForScript(images)});true;`),
    load: async (mailbox, a) => new File(await fetchAttachment(mailbox, a)).base64(),
  });
  return (
    <WebView<object>
      ref={web}
      source={{ html: document, baseUrl: "about:blank" }}
      // Everything must reach the handler below. With a narrower list the library
      // opens other addresses in the browser on its own, without asking.
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={(request) => {
        if (request.url === "about:blank") return true;
        props.onLink(request.url, "");
        return false;
      }}
      onMessage={(event) => receive(event.nativeEvent.data)}
      onContentProcessDidTerminate={props.onFailed}
      onRenderProcessGone={props.onFailed}
      // Only the two scripts that carry the nonce can run.
      javaScriptEnabled
      javaScriptCanOpenWindowsAutomatically={false}
      domStorageEnabled={false}
      allowFileAccess={false}
      allowFileAccessFromFileURLs={false}
      allowUniversalAccessFromFileURLs={false}
      allowsInlineMediaPlayback={false}
      mediaPlaybackRequiresUserAction
      allowsLinkPreview={false}
      dataDetectorTypes="none"
      geolocationEnabled={false}
      setSupportMultipleWindows={false}
      mixedContentMode="never"
      thirdPartyCookiesEnabled={false}
      sharedCookiesEnabled={false}
      incognito
      cacheEnabled={false}
      scrollEnabled={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      webviewDebuggingEnabled={false}
      containerStyle={[styles.container, { height: Math.max(height, 1) }]}
      style={styles.web}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 0, backgroundColor: "transparent" },
  // Below full opacity Android skips the white frame before first paint.
  web: { backgroundColor: "transparent", opacity: 0.99 },
});
