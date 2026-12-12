# 0005. UI kit: Expo UI (SwiftUI and Jetpack Compose), with custom surfaces on React Native

- Status: Proposed
- Date: 2026-12-11
- Issue: #1
- Depends on: 0001

## Context

ADR 0001 makes the client one Expo app for iOS and the web, with Android later. jin should feel native on the phone: system controls, sheets, lists and navigation. It also has screens no kit provides: character tiles, exercise cards, sentence reconstruction by drag, the handwriting canvas, and answer feedback. shadcn/ui and Fluid Functionalism need the DOM, so they cannot be the UI (ADR 0001).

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

The universal tier has no navigation, Menu, ContextMenu, DatePicker, SegmentedControl, Alert or TabView. Some components degrade on the web (see below).

Expo UI components live inside a `Host`, the bridge into SwiftUI (`UIHostingController`) or Compose. React Native views can sit inside a SwiftUI layout (`RNHostView`, wrapped automatically), and Expo UI can sit inside React Native layouts. Expo's own docs advise clear boundaries between the two.

## Decision

**Expo UI is the kit for standard UI. Custom React Native surfaces handle what no kit provides.**

| Part of the app | Built with |
| --- | --- |
| Navigation: stacks, tabs, modals, deep links, web URLs | **Expo Router**, with its native stack and `expo-router/native-tabs`. It is not Expo UI: the universal tier has no navigation, and SwiftUI's `NavigationStack`/`TabView` would be a second navigation system with no URLs on the web. |
| Inside screens: settings, profile, the vocabulary list, forms, pickers, sheets, the review screen for extracted items (#10) | Expo UI, **universal tier first**, through jin's wrappers in `packages/ui` |
| iOS polish the universal tier lacks (ContextMenu, Menu, DatePicker, segmented control, glass effect, charts on the progress view) | Expo UI SwiftUI tier, in `.ios.tsx` files, each with a version for the other platforms |
| Exercise surfaces: character tiles, cards, drag-to-rebuild, tone picker, answer feedback | React Native views, with Reanimated and Gesture Handler |
| Handwriting canvas | Skia (ADR 0001), as a React Native view |

### iOS, Android and the web

- **iOS:** everything above, natively. **The minimum is iOS 17.** SDK 58 and `@expo/ui` need 16.4. We take 17 so that `withAnimation` completion callbacks and SF Symbol effects work without fallbacks. Newer features need a fallback in the wrapper: some symbol effects need iOS 18; the glass effect and `lineHeight` need iOS 26; some toolbar options need later versions.
- **Android later:** the universal tier maps to Compose (Material 3) with no extra code. Each `.ios.tsx` screen needs an `.android.tsx` counterpart, or falls back to its universal version. Keeping SwiftUI-only code to polish keeps the Android cost small.
- **Web:** only the universal tier exists, as JS components on React Native Web. The SwiftUI and Compose tiers, and all `modifiers`, are native-only. The gaps, and what fills them:

| Gap on the web | jin's wrapper on the web |
| --- | --- |
| Universal `Icon` renders nothing | `@expo/vector-icons` (already in the `native-bare` template). SF Symbols on iOS. |
| No Menu, ContextMenu; the drop-in `MenuView` only warns | A popover menu, in `.web.tsx` |
| No DatePicker, SegmentedControl, Alert | A native `<input type="date">`, a button group and a dialog, in `.web.tsx` |
| Drop-in `PagerView` throws | A horizontally snapping `ScrollView` |
| No TabView | Not needed: tabs are Expo Router's |

  Every wrapper in `packages/ui` has a web version from the start, so a screen never imports a component that breaks on the web. Web-only versions are React DOM or React Native Web components, styled from the tokens. They are built on unstyled primitives (Radix or Base UI) where a primitive helps, such as menus and dialogs. The web will look less native than iOS. That is accepted: the phone is the main device.

### Styling and Tailwind

- **No Tailwind, on any platform.** Yoga (flexbox) stops at the `Host`: inside it, layout is SwiftUI stacks or universal `Row`/`Column`, and appearance is set through modifiers (`@expo/ui/swift-ui/modifiers`) and props such as `textStyle`. Tailwind (Uniwind) could style only our React Native views, so each screen would mix two systems. That rules out shadcn/ui, which is built on Tailwind. Web gap fillers use unstyled primitives and the tokens instead.
- **One token module** in `packages/ui` defines colours, the type scale, spacing, radii and motion (durations, springs). It reaches each target differently:
  - iOS: SwiftUI modifiers and the controls' tint.
  - Android: Compose modifiers, and `seedColor` for the Material palette.
  - Web: universal components take only `style`, `textStyle`, `seedColor` and the `--expo-ui-*` CSS variables, which a web-only stylesheet sets from the tokens.
  - Our own views: `StyleSheet`.
- Native controls follow the tokens only in part (mostly tint, text and spacing). That fits: they should look like iOS.
- In Better-T-Stack, the frontend is `native-bare` (React Native with `StyleSheet`), not `native-uniwind`. It already depends on `@expo/ui` (~58.1), Reanimated, Gesture Handler, `@expo/vector-icons` and `@better-auth/expo`.

### Motion

- **Inside Expo UI:** SwiftUI's own animations. The `animation` modifier, `withAnimation` (its body is a worklet that runs on the UI thread), `matchedGeometryEffect`, `contentTransition` and SF Symbol effects. These give native sheet, list and control motion for free.
- **On custom surfaces:** Reanimated, which works on iOS, Android and the web.
- The two systems do not share a timeline. One transition should not span a `Host` boundary. Both read their timings from the motion tokens. SwiftUI's `interpolatingSpring` uses the same spring physics as Reanimated, so one spring token drives both.

### Maturity and risks

- **The API is still moving.** SDK 58.0.0 broke `Host` layout and stack spacing, and patch 58.0.6 broke `frame()`. Since 58.0.9 the changelog has had no "Breaking" heading, yet 59.0.0 lists a signature change to `onDateSelected` under "Patch Changes". So each upgrade means reading the whole changelog, not just the breaking headings.
- **The universal tier is young.** It has about 18 components and arrived in SDK 56. SDK 59 only just made universal components create their own `Host` automatically. Each release brings web-specific fixes.
- **Mitigations:**
  - App code imports jin's own components from `packages/ui`, never `@expo/ui` directly, so a breaking change is fixed in one place.
  - The Expo SDK is pinned and upgraded deliberately, one SDK at a time.
  - If a missing control blocks us, the fallback is a React Native view, or our own SwiftUI view through Expo UI's custom component and modifier API.

## Consequences

- Native look and behaviour on iOS (and later Android) for standard UI, with little code of our own.
- jin's character comes from the exercise surfaces and the tokens, since the system controls look like iOS.
- Three styling paths to keep consistent: SwiftUI modifiers, Compose modifiers, and `StyleSheet`. The token module is what keeps them aligned.
- Some screens need per-platform files.
- shadcn/ui and Fluid Functionalism are not used. Web gap fillers use unstyled primitives and the tokens.
- Every `packages/ui` wrapper costs a web version, and its number is what to watch.

## Reopen if

- Expo UI's breaking changes cost more than a day per SDK upgrade for two upgrades running.
- The web needs so many `.web.tsx` files that the web is effectively a second app. A shared React Native view kit (React Native Reusables) would then be the alternative.
