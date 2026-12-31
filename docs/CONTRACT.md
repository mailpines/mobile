# How this app is put together

MailPines for phones is a business inbox in your pocket: see new mail at once, sort it with one thumb, read it safely, and answer from your own domain. Domain setup, DNS and billing stay on the web and desktop.

This repository is public. It only knows the public HTTP API. Never add server code, real addresses, credentials or internal host details.

## Layers

| Folder | Holds |
|---|---|
| `src/core` | API, session, vault, mail cache, outbox. No JSX. |
| `src/theme`, `src/motion`, `src/ui` | Colours, type, motion and shared components. |
| `src/features/<name>` | Components that belong to one part of the app. |
| `src/app` | Routes. Keep them thin. |

Screens never call `fetch` or a backend directly. They use these:

- `useSession` from `@/core/session`: `status, mode, workspace, mailbox, unlocked, signIn, startDemo, signOut, refresh, unlock, lock, selectMailbox, setDisplayName`. Also `primaryMailboxes(workspace)` and `useIdentities()`.
- `signInWithGoogle()` on the same store runs the whole browser flow; `googleAvailable()` from `@/core/google` says whether to offer it.
- `@/core/mail`: `useMessages(folder, search)`, `useFolders()`, `useMessage(id)`, `usePrefetch()`, `useMailActions()` (`setStarred, setSeen, move, archive, trash`; move, archive and trash already show an Undo toast), `useLiveMail()`.
- `@/core/push`: `usePush` (`status, note`), `turnOnPush()`, `turnOffPush()`. `push-sync.ts` holds the rules and is tested on its own; `push-phone.ts` is the only file that touches `expo-notifications`. Ask for permission only from a tap, and only when `status` is `off`.
- `@/core/outbox`: `useOutbox` (`item, queue, undo, reopen, dismiss`), `outboxBusy()`.
- `@/core/compose`: `draftFrom, draftProblem, parseRecipients, isAddress`.
- `@/core/files`: `pickFile, fetchAttachment, openAttachment, imageType`.
- `@/core/format`, `@/core/prefs` (`usePrefs`: theme, appLock, haptics, signature).

## Routes

`/` inbox, or the welcome screen when signed out · `/message/[id]` · `/search` · `/compose?mode=reply|replyAll|forward|edit&id=…` (no params: new message; `?restore=1`: take the draft from `src/features/compose/restore.ts`) · `/mailboxes` switch and unlock sheet · `/settings` · `/workspace` · `/sessions` · `/sign-in`. The root layout guards signed-in and signed-out routes and falls back to `/` by itself: never navigate after `signIn`, `startDemo` or `signOut`.

## Look

- Colours only from `useTheme().c`. Sun yellow is for moments and primary actions, not for text on light backgrounds.
- `Txt` for all text. The `hero`, `title` and `brush` variants cover Latin letters only: use them for our own words, never for names, subjects or addresses.
- Icons from `lucide-react-native`. Buttons: `Button`, `IconButton`, `Press`. Input: `Field`. Also `Avatar`, `Skeleton`, `Empty`, `Pine`, `Plane`, `toast`.
- Short, plain words. Sentence case. No exclamation marks. Say what happened and what to do next.

## Motion

- Use `spring`, `timing`, `ease`, `enter(index)`, `reflow`, `fadeIn`, `fadeOut` from `@/motion`. Do not invent new curves.
- Animate `transform` and `opacity` only. Everything runs on the UI thread through Reanimated 4: no `setState` per frame, no React Native `Animated`.
- Motion explains something: where a thing came from, where it went, or what a gesture will do. If it explains nothing, leave it out.
- Never block a tap. An interrupted gesture must settle cleanly from where it is.
- Haptics from `@/motion/haptics`: `notch` once when a swipe crosses its threshold, `success` when something is finished, `select` when moving between options.
- `withTiming` and `withSpring` follow the system Reduce Motion setting on their own. Check `useReducedMotion()` before endless loops, `useFrameCallback`, or anything that delays the person.

## Technical notes

- The automatic themes are decided in `src/theme/auto.tsx` from the tested rules in `auto-rules.ts`. `expo-sensors` is left out of iOS builds (`expo.autolinking` in `package.json`): iPhones have no light sensor API, and including it would mean asking for motion access. Import it only from `.android` files.
- Expo SDK 58, React Native 0.88, React 19 with `ref` as a prop. Read the installed types when unsure: `node_modules/<package>`.
- Gestures: `Gesture.Pan()` with `GestureDetector`. Return to JS with `scheduleOnRN(fn, ...args)` from `react-native-worklets`; `runOnJS` is deprecated.
- Set shared values with `.value`. Do not read them during render.
- Read shared values directly inside `useAnimatedStyle`, or through `useDerivedValue`. A helper function that reads one hides it from Reanimated, and the style never updates.
- For a custom entrance distance use `shortRise` from `@/motion`, not `withInitialValues`: on web that leaves the view at `position: absolute`.
- `onLayout` is not called on web when a view only moves. Work out positions from sizes.
- `StyleSheet.create` for static styles. Use `boxShadow` and put `pointerEvents` in `style`.
- Every icon-only control needs a label, touch targets are at least 44 pt, text must survive 1.8× scaling, and swipe actions need `accessibilityActions`.
- Respect safe areas with `useSafeAreaInsets`. Layouts must hold from 320 pt wide phones to tablets.
- Must also run on web, which is how the demo is previewed: guard native-only modules or add a `.web.tsx` file.

## Checks

`npm run typecheck`, `npm run lint`, `npm test`.
