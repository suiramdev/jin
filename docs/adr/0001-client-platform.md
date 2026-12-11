# 0001. Client platform: React Native with Expo, on iOS and the web

- Status: Proposed
- Date: 2026-12-11
- Issue: #1

## Context

jin needs one codebase that ships on iOS and on the web, with Android later. The web is a full target, not a companion (product doc, R4). The client has to do these things on both:

- a handwriting canvas that takes trackpad, touch and Apple Pencil input, with stroke-by-stroke checking (#19)
- audio playback (TTS, listening, tones) and audio recording with tone feedback (#21/#22)
- OCR of photos and PDFs (#8, #9)
- on-device AI where it is cheaper or works offline (ADR 0004)
- a local database, because all practice works offline (ADR 0003)
- local notifications for reminders (#24), and Sign in with Apple (#4)

jin is a phone-first habit app (5–10 minutes a day, playful, Duolingo-like), so native feel on iOS weighs a lot. The Better-T-Stack config we started from includes the `tauri` addon, so Tauri 2 mobile was the default to beat.

## Options

| | Tauri 2 (iOS) | Capacitor 9 | Expo / React Native |
| --- | --- | --- | --- |
| UI on iOS | WKWebView | WKWebView | Native views, animations on the UI thread (Reanimated) |
| Web target | The same web app | The same web app | React Native Web: app-like, not a classic website |
| Native code per feature | Swift inside a Rust plugin crate, plus JS bindings | Swift and TypeScript | Swift and TypeScript (Expo Modules API) |
| Handwriting canvas | `<canvas>` with Pointer Events | Same as Tauri | Skia, with Pencil pressure and tilt from Gesture Handler's `stylusData`. On the web, Skia needs CanvasKit WASM. |
| Audio playback and recording | Web Audio in the WebView. Recording through `getUserMedia` or a plugin. | Same as Tauri | `expo-audio`, and `react-native-audio-api`: the Web Audio API on native, with recording (no web recorder: the web uses the browser's own API) |
| OCR | Plugin over Apple Vision | Plugin over Apple Vision or ML Kit | Expo module over Apple Vision, or ML Kit modules |
| On-device AI | WebGPU/WASM in the WebView, Swift, or Rust crates | WebGPU/WASM in the WebView, or Swift | In-process native runtimes: `react-native-executorch`, `whisper.rn`, ONNX Runtime |
| Local SQLite with sync (ADR 0003) | PowerSync Tauri SDK (alpha) | PowerSync Capacitor SDK (beta) | PowerSync React Native SDK (GA on iOS; React Native Web support is beta) |
| Notifications, Apple sign-in | Official notification plugin; community Sign in with Apple plugins | Official and community plugins | `expo-notifications`, `expo-apple-authentication` (first-party) |
| Can use shadcn/ui and Fluid Functionalism | Yes | Yes | No (they need the DOM). Expo UI offers native SwiftUI and Compose controls instead (ADR 0005). |
| Desktop app | Yes | No | No |

A fully native SwiftUI app plus a separate web app was dropped at once: it means two codebases.

### Tauri mobile

Tauri covers iOS, with more work per feature. Each capability exists somewhere: official plugins cover notifications, SQL, deep links and haptics ([plugins-workspace](https://github.com/tauri-apps/plugins-workspace#plugins)). Community plugins cover audio recording ([tauri-plugin-audio-recorder](https://github.com/brenogonzaga/tauri-plugin-audio-recorder)), Sign in with Apple ([tauri-plugin-siwa](https://github.com/GavynStanley/tauri-plugin-siwa)) and Vision OCR ([tauri-plugin-device-ai-apis](https://github.com/hypothesi/tauri-plugin-device-ai-apis)). The difference is the cost and the ecosystem:

- **Cost per native feature.** A Tauri iOS plugin is a Swift class packaged in a Rust plugin crate. Its commands can be called from JS directly, but the crate, the Cargo build and the Rust toolchain come with it ([mobile plugin guide](https://v2.tauri.app/develop/plugins/develop-mobile/)). That is three toolchains, where Capacitor and Expo need two.
- **Ecosystem size.** The community plugins above have between 1 and 19 stars each. When one breaks, we maintain it ourselves.
- **Open iOS issues, in areas we touch.** None is proven to block us. [tauri#9907](https://github.com/tauri-apps/tauri/issues/9907) (keyboard moves the WebView off screen) has been open since 2024-05, and pinyin input would meet it. [tauri#12068](https://github.com/tauri-apps/tauri/issues/12068) (iOS mic access) is untriaged. WKWebView got a permission handler only in June 2026 ([wry#1654](https://github.com/tauri-apps/wry/pull/1654)); the follow-up bugs filed since are for Android and macOS. [tauri#15066](https://github.com/tauri-apps/tauri/issues/15066) (Xcode 26 link error) has not been reproduced by a maintainer. Per its author, [tauri#16442](https://github.com/tauri-apps/tauri/issues/16442) does not affect default apps.

Tauri's real advantages are a desktop app and Rust for heavy local compute. Neither is an MVP need.

### Capacitor against Expo

Capacitor keeps one real web app, and with it shadcn/ui and Fluid Functionalism as they are. Expo wins where jin is hardest:

- **Handwriting:** Skia draws natively, and with Gesture Handler and Reanimated a stroke can be drawn on the UI thread without a JS round trip. A WebView is not short of input data: WebKit has pointer `pressure`, and `getCoalescedEvents`/`getPredictedEvents` since 18.2. Gesture Handler gives pressure (`stylusData`) but neither coalesced nor predicted touches. Full-rate or predicted Pencil input would need our own small Expo module over `UITouch`.
- **Audio and tones:** `react-native-audio-api` implements the Web Audio API natively, with recording. The pitch tracker is plain TypeScript over `Float32Array`, fed by that recorder on iOS and by the browser's audio API on the web (ADR 0004).
- **On-device AI:** models run in-process through native runtimes. Audio does not cross a WebView bridge.
- **Feel:** a playful daily app on a phone benefits from native gestures, haptics and UI-thread animation.
- **Sync, on iOS only:** PowerSync's React Native SDK is GA, while its Capacitor SDK is beta. On the web, React Native Web support is beta too, so neither client has the advantage there (ADR 0003).

## Decision

**One Expo app (React Native, Expo Router) is the only client.** It builds for iOS and, through React Native Web, for the web. Android later is the same app. Tauri and Capacitor are not used. Starting from Better-T-Stack, the frontend is `native-bare` instead of `tanstack-router` plus the `tauri` addon.

- **Web:** Expo Router's single-page output (`web.output: "single"`), served as static files, with no server rendering. The export has no service worker, so we add one, generated with Workbox after `expo export`. It precaches the HTML, JS bundles, `canvaskit.wasm` and the PowerSync and SQLite worker and WASM files, so the web app boots offline after its first visit. CanvasKit is not in the startup bundle: the service worker fetches it in the background after install, and the handwriting screen loads it from the cache. Reference data is not precached: it is imported into OPFS (ADR 0003). **Updates:** a new service worker installs in the background and waits. The app offers "Update ready" and switches on the next launch or when the learner accepts, never mid-session, because a new bundle can carry a new sync schema version.
- **UI kit:** Expo UI (`@expo/ui`, native SwiftUI and Jetpack Compose components) for standard UI. React Native views, Reanimated and Skia for the exercise surfaces. See ADR 0005.
- **Handwriting:** Skia on all platforms. On the web, CanvasKit is left out of the startup bundle and loaded by the handwriting screen, from the service worker's cache. Stroke data and checking live in `packages/core`, so a plain `<canvas>` web version (`.web.tsx`) stays a cheap fallback if CanvasKit costs too much.
- **Device capabilities** (recorder, text recognition, local database, notifications, Apple sign-in, secure storage) sit behind TypeScript ports, with native and web adapters. Native code is Expo modules in Swift, written only where no maintained module fits. OCR over Apple Vision is the first one we expect to write.

## Consequences

- One codebase for iOS, the web and later Android, with native feel on the phone.
- The web is app-like rather than a classic website. That suits a learning app behind sign-in or local data; it is not built for SEO.
- shadcn/ui and Fluid Functionalism cannot be the UI. Standard controls are native SwiftUI through Expo UI (ADR 0005).
- Some features need a web-specific adapter: recording, OCR (cloud on the web), on-device models (WASM/WebGPU on the web).
- On the web, CanvasKit adds a multi-megabyte download to the handwriting screen.
- There is no desktop app. The web covers desktop browsers.
- Builds and store submissions go through EAS (or local Xcode builds). OTA updates through `expo-updates` are possible, within App Store rules.

## Reopen if

- The web build is not good enough for daily use: too slow, inaccessible, or failing on trackpad handwriting.
- Expo UI cannot carry the standard UI (see ADR 0005's reopen conditions).
