# 0005. UI kit: Expo UI (SwiftUI and Jetpack Compose), with custom surfaces on React Native

- Status: Proposed
- Date: 2026-12-11
- Issue: #1
- Depends on: 0001

## Context

ADR 0001 makes the client one Expo app for iOS and the web, with Android later. jin should feel native on the phone: system controls, sheets, lists and navigation. It also has screens no kit provides: character tiles, flashcards, sentence reconstruction by drag, the handwriting canvas, and answer feedback. shadcn/ui and Fluid Functionalism need the DOM, so they cannot be the UI (ADR 0001).

The options:

- **React Native Reusables on Uniwind:** shadcn's look, built from React Native views.
- **Expo UI (`@expo/ui`):** real SwiftUI and Jetpack Compose components, driven from React ([docs](https://docs.expo.dev/versions/latest/sdk/ui/)).

Marius chose Expo UI, for native controls over a web-style look.

## What Expo UI is

There are three tiers ([package README](https://github.com/expo/expo/tree/main/packages/expo-ui)):

| Tier | Import | iOS | Android | Web |
| --- | --- | --- | --- | --- |
| Platform | `@expo/ui/swift-ui`, `@expo/ui/jetpack-compose` | Full SwiftUI set: NavigationStack, Form, List, Menu, ContextMenu, Picker, DatePicker, BottomSheet, Popover, TabView, Gauge, Chart, glass effect, and more | The Jetpack Compose set (Material 3) | No |
| Universal | `@expo/ui` | Delegates to SwiftUI | Delegates to Compose | JS versions on `react-dom` or React Native Web |
| Drop-in | `@expo/ui/community/*` | Native versions of bottom-sheet, picker, slider, menu, pager and others | Same | Per component |

The universal tier is small: BottomSheet, Button, Checkbox, Collapsible, Column, Row, FieldGroup, Host, Icon, List (with recycling `List.ForEach`), ListItem, Picker, ScrollView, Slider, Spacer, Switch, Text and TextInput (SDK 58).

Expo UI components live inside a `Host`, the bridge into SwiftUI (`UIHostingController`) or Compose. React Native views can sit inside a SwiftUI layout (`RNHostView`, wrapped automatically), and Expo UI can sit inside React Native layouts. Expo's own docs advise clear boundaries between the two.

## Decision

**Expo UI is the kit for standard UI. Custom React Native surfaces handle what no kit provides.**

| Part of the app | Built with |
| --- | --- |
| Navigation chrome, settings, profile, lesson lists, forms, pickers, sheets, menus, the review screen for extracted items (#10) | Expo UI, **universal tier first** |
| iOS polish that the universal tier lacks (NavigationStack details, ContextMenu, glass effect, charts on the progress view) | Expo UI SwiftUI tier, in `.ios.tsx` files, with a universal fallback for the other platforms |
| Exercise surfaces: character tiles, cards, drag-to-rebuild, tone picker, answer feedback | React Native views, with Reanimated and Gesture Handler |
| Handwriting canvas | Skia (ADR 0001), as a React Native view |

### iOS, Android and the web

- **iOS:** everything above, natively.
- **Android later:** the universal tier maps to Compose (Material 3) with no extra code. Each `.ios.tsx` screen needs an `.android.tsx` counterpart, or falls back to its universal version. Keeping SwiftUI-only code to polish keeps the Android cost small.
- **Web:** the universal tier renders as JS components, and React Native views render through React Native Web. The SwiftUI and Compose tiers do not exist on the web. Where a web screen needs something the universal tier lacks, it gets a `.web.tsx` version. Such a file can use React DOM directly, so shadcn/ui components can fill gaps there. That stays the exception, because every `.web.tsx` is a second implementation to maintain. The web will look less native than iOS. That is accepted: the phone is the main device.

### Styling and Tailwind

- **No Tailwind.** Yoga (flexbox) stops at the `Host`: inside it, layout is SwiftUI stacks or universal `Row`/`Column`, and appearance is set through modifiers (`@expo/ui/swift-ui/modifiers`) and props such as `textStyle`. Tailwind (Uniwind) could style only our React Native views, so each screen would mix two styling systems.
- **One token module** in `packages/ui` defines colours, the type scale, spacing, radii and motion (durations, springs). It feeds SwiftUI and Compose modifiers, and `StyleSheet` for our own views, so native controls and custom surfaces match.
- In Better-T-Stack, the frontend is `native-bare` (React Native with `StyleSheet`), not `native-uniwind`.

### Motion

- **Inside Expo UI:** SwiftUI's own animations. The `animation` modifier, `withAnimation` (its body is a worklet that runs on the UI thread; completion callbacks need iOS 17), `matchedGeometryEffect`, `contentTransition` and SF Symbol effects. These give native sheet, list and control motion for free.
- **On custom surfaces:** Reanimated, which works on iOS, Android and the web.
- The two systems do not share a timeline. One transition should not span a `Host` boundary. Both read their timings from the motion tokens, so they feel alike.

### Maturity and risks

- **The API is still moving.** The changelog has 15 sections of breaking changes. SDK 58 itself broke `Host` layout and stack spacing, including in a patch release (58.0.6, 2026-09-23). Expect changes at every SDK upgrade.
- **The universal tier is young.** It is about 18 components. SDK 59 only just made universal components create their own `Host` automatically. Web support comes with web-specific fixes in each release.
- **Some features need iOS 26** (the glass effect), so each one needs a fallback.
- **Mitigations:**
  - App code imports jin's own components from `packages/ui`, never `@expo/ui` directly, so a breaking change is fixed in one place.
  - The Expo SDK is pinned and upgraded deliberately, one SDK at a time.
  - If a missing control blocks us, the fallback is a React Native view, or our own SwiftUI view through Expo UI's custom component and modifier API.

## Consequences

- Native look and behaviour on iOS (and later Android) for standard UI, with little code of our own.
- jin's character comes from the exercise surfaces and the tokens, since the system controls look like iOS.
- Three styling paths to keep consistent: SwiftUI modifiers, Compose modifiers, and `StyleSheet`. The token module is what keeps them aligned.
- Some screens need per-platform files. Their number is what to watch.
- shadcn/ui and Fluid Functionalism survive only in `.web.tsx` gap fillers, if at all.

## Reopen if

- Expo UI's breaking changes cost more than a day per SDK upgrade for two upgrades running.
- The web needs so many `.web.tsx` files that the web is effectively a second app. A shared React Native view kit (React Native Reusables) would then be the alternative.
