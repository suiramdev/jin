# 0001. Client platform: one web client, Capacitor for iOS

- Status: Proposed
- Date: 2026-12-11
- Issue: #1

## Context

jin needs one codebase that ships on iOS and on the web, with Android later. The web is a full target, not a companion (product doc, R4). The client has to do these things on both:

- a handwriting canvas that takes trackpad, touch and Apple Pencil input, with stroke-by-stroke checking (#19)
- audio playback (TTS, listening, tones) and audio recording (pronunciation, #21/#22)
- OCR of photos and PDFs (#8, #9)
- on-device AI where it is cheaper or works offline (ADR 0004)
- a local database, because all practice works offline (ADR 0003)
- local notifications for reminders (#24), and Sign in with Apple (#4)

The Better-T-Stack config we started from includes the `tauri` addon, so Tauri 2 mobile is the default to beat.

## Options

| | Tauri 2 (iOS) | Capacitor 9 | Expo / React Native |
| --- | --- | --- | --- |
| UI on iOS | WKWebView | WKWebView | Native views |
| Web target | The same app | The same app | React Native Web, a second-class target |
| Native code | Swift plugin, plus a Rust command layer, plus JS bindings | Swift plugin and JS bindings | Swift/Kotlin modules, large ecosystem |
| Handwriting canvas | Pointer Events on `<canvas>` | Same as Tauri | Skia: native on iOS; on the web it needs the CanvasKit WASM bundle, several MB |
| Audio playback | Web Audio / `<audio>` | Same as Tauri | `expo-audio` |
| Audio recording | WebView `getUserMedia` is unreliable (see below), so we write a Swift plugin | Maintained plugins, and `getUserMedia` | `expo-audio` |
| OCR | Our own Swift plugin over Apple Vision | Same plugin, or community ML Kit plugins | ML Kit / Vision modules |
| On-device AI | WebGPU/WASM in the WebView, Swift plugin, or Rust crates | WebGPU/WASM in the WebView, or Swift plugin | `react-native-executorch`, `whisper.rn`: the best of the three |
| Local SQLite | `tauri-plugin-sql` (iOS ✅) | `@capacitor-community/sqlite` | `expo-sqlite` |
| Notifications | `tauri-plugin-notification` (iOS ✅) | `@capacitor/local-notifications` | `expo-notifications` |
| Sign in with Apple | No official plugin | `@capacitor-community/apple-sign-in` | `expo-apple-authentication` |
| Desktop app | Yes | No (Electron community port) | No |

A fully native SwiftUI app plus a separate web app was dropped at once: it means two codebases.

### Does Tauri mobile cover iOS well enough?

It is workable, but it is the weakest choice for iOS. Tauri and Capacitor render the same WKWebView, so the canvas, audio playback and WebGPU behave the same in both. They differ in the native glue and in how mature the iOS shell is. Evidence:

- **Plugins.** The official plugin table ([plugins-workspace](https://github.com/tauri-apps/plugins-workspace#plugins)) marks `notification`, `sql`, `deep-link`, `haptics` and `store` as supported on iOS. It has nothing for audio capture, text recognition or Sign in with Apple, and `fs` on iOS is marked "?". We would write and maintain all three missing plugins ourselves.
- **Microphone in the WebView.** [tauri#12068](https://github.com/tauri-apps/tauri/issues/12068) ("iOS Microphone Access") has been open since 2024-12. wry only gained a permission handler for WKWebView in June 2026 ([wry#1654](https://github.com/tauri-apps/wry/pull/1654)), and permission bugs are still being filed against it ([wry#1918](https://github.com/tauri-apps/wry/issues/1918), [wry#1917](https://github.com/tauri-apps/wry/issues/1917)).
- **iOS shell bugs in areas we need.** The keyboard pushes the WebView off screen ([tauri#9907](https://github.com/tauri-apps/tauri/issues/9907), open since 2024-05), which hurts pinyin and translation input. iOS builds fail to link with Xcode 26 ([tauri#15066](https://github.com/tauri-apps/tauri/issues/15066), open). Release builds can open blank on WebKit when the CSP header goes over 16 KiB ([tauri#16442](https://github.com/tauri-apps/tauri/issues/16442), 2026-11).
- **Volume of open iOS issues.** Tauri has 48 open issues labelled `platform: iOS`; Capacitor has 11 labelled `platform: ios`. The count alone proves little, but it points the same way as the items above.
- **Cost of each native feature.** A Tauri iOS plugin is a Swift class, called through Rust, exposed to JS ([mobile plugin guide](https://v2.tauri.app/develop/plugins/develop-mobile/)). That is three languages per feature. A Capacitor plugin is Swift and TypeScript.

Tauri's real advantages are a desktop app and Rust for heavy local compute. Neither is an MVP need: the web app covers desktop browsers, and ADR 0004 runs on-device models either in the WebView or through Swift.

### Why not Expo

Expo has the best native capabilities of the three, especially for on-device AI. But the web would run on React Native Web: the UI is written in React Native primitives, and the canvas ships CanvasKit WASM. The web UI ecosystem (shadcn/ui, TanStack Router, ordinary CSS) does not apply. Better-T-Stack itself treats native and web as two separate frontend apps. For a solo developer who needs the web as a full target, that means either a weak web app or two UIs.

## Decision

**One React single-page app (Vite + TanStack Router) is the only client.** It runs as the web app and, wrapped by **Capacitor**, as the iOS app. Android later uses the same wrapper. Tauri is not used. The `tauri` addon is dropped from the Better-T-Stack config.

- There is no server-side rendering: the app has to boot from static files inside the iOS bundle, and boot offline.
- Device capabilities (recorder, text recognition, local DB, notifications, Apple sign-in, secure storage) sit behind TypeScript ports in the client. Each port has a web adapter and a Capacitor adapter, and nothing above the port knows which one it got.
- The handwriting canvas is plain `<canvas>` with Pointer Events (`pointerType`, `pressure`, `touch-action: none`). It is the same code on trackpad, touch and Pencil.
- Native code is Swift-only Capacitor plugins, written only where no maintained plugin fits. OCR over Apple Vision is the first one we expect to write.

## Consequences

- One UI codebase, and the web has the same features as iOS.
- Android later is a well-trodden Capacitor path (Chromium WebView).
- The WebView UI has to be made to feel native: safe areas, keyboard handling (`@capacitor/keyboard`), haptics, gesture feel. This is ongoing work.
- Pencil latency in a WebView is higher than in PencilKit, and there is no stroke prediction. That is fine for checking stroke order; if a prototype shows it is not, we reopen this decision.
- There is no desktop app. If an all-in-one desktop build is wanted later, a Tauri desktop shell can wrap the same SPA. Tauri desktop does not have the iOS problems listed above.
- App Store review is stricter for WebView apps that are only websites. jin works offline and uses native features, which answers that.

## Reopen if

- A canvas prototype on iPad with Pencil feels laggy.
- An on-device model that #21 needs cannot be reached from a Swift plugin or from the WebView.
- Tauri ships iOS plugins for audio and text recognition, and the shell issues above are closed, and we want a desktop app.
