<p align="center"><img src="assets/icon.png" alt="MailPines" width="112" /></p>

# MailPines for iOS and Android

Your business inbox, in your pocket. See new mail as it arrives, sort it with one thumb, read it safely and answer from your own domain.

Domains, DNS and billing stay on [MailPines for the web](https://mailpines.trqsh.uz).

## Try it

You need [Node.js](https://nodejs.org) 22.18 or newer and the [Expo Go](https://expo.dev/go) app on your phone.

```bash
npm install
npx expo start
```

Scan the code with your phone. Choose **Try the demo inbox** to look around without an account: it is made of invented people and never uses the network.

`npx expo start --web` opens the same demo in a browser. Signing in works only on a phone, because the MailPines API refuses app sign-ins that come from web pages. On Android, Google sign-in also needs an installed build instead of Expo Go.

## What it does

- Sign in with a password, an authenticator code or Google
- Live inbox with swipe to archive, delete or mark as read, and undo for each move
- Several mailboxes and aliases, each with its own sender name
- Replies that stay in their thread, one attachment up to 5 MB, and five seconds to take a sent message back
- Search across all mail
- Workspace health, signed-in devices and remote sign-out
- Light and dark themes, set by hand, by your phone, by hours you choose or, on Android, by the light in the room
- Large text, screen reader actions and reduced motion
- Alerts for new mail while the app is closed, when your server and build are [set up for them](#alerts-for-new-mail)

## Security

- The session token and mailbox passwords are kept in the iOS Keychain or Android Keystore. They are readable only while the phone is unlocked, and are left out of backups.
- Credentials are sent only over HTTPS, in headers, never in a URL. No cookies are used.
- Formatted mail is sanitised with DOMPurify, then shown in an isolated web view whose content policy blocks the network, forms and any script that is not ours. Remote images and trackers never load.
- Google sign-in runs in the system browser. The app receives a code that works once and only together with a secret it kept.
- Links show their real destination before they open.
- Mail is held in memory only and is gone when the app closes. Attachments you open are kept in the app's private cache.
- An alert says only "New mail". It never carries a sender, subject, address or text, so Expo, Apple and Google can't see them either.
- Optional app lock with Face ID, fingerprint or passcode.

Found a problem? Please report it privately to the maintainers, not in a public issue.

## Development

```bash
npm run typecheck
npm run lint
npm test
```

[docs/CONTRACT.md](docs/CONTRACT.md) explains the structure, the design rules and the motion language. To use another MailPines server, copy `.env.example` to `.env.local`.

Installable builds are made with [EAS Build](https://docs.expo.dev/build/introduction/), which needs a free Expo account:

```bash
npx eas-cli@latest build --profile preview --platform android
```

### Alerts for new mail

The app offers alerts only when the server sends them and the build can receive them. Without the steps below, Settings says why they are unavailable and everything else works as usual. Expo Go can't receive them.

1. Run `npx eas-cli@latest init` to create an Expo project. It adds the project ID to `app.json`.
2. **Android:** create a Firebase project with the Android app `uz.mailpines.app`. Save its `google-services.json` in this folder and add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`. Then give Expo the [FCM V1 key](https://docs.expo.dev/push-notifications/fcm-credentials/).
3. **iOS:** with a paid Apple Developer account, `eas build` offers to create the push key.
4. Turn alerts on at the MailPines server.
5. Make a new build. Alerts don't reach builds made earlier.

## Licence

[MIT](LICENSE). The MailPines name and logo are not covered by it. Inter, Inter Tight and Caveat Brush are used under the [SIL Open Font License](assets/fonts/LICENSE.txt).
