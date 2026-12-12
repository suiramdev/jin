import { useEffect, useId } from "react";
import Animated, {
  Easing,
  cancelAnimation,
  createAnimatedComponent,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import Svg, { ClipPath, Defs, G, Mask, Path, Rect } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import {
  LOGO,
  STROKES,
  TIMING,
  strokeProgress,
} from "./foundations/logo-strokes";
import { color } from "./foundations/tokens";
import { LOGO_TONE, Logo } from "./logo";

const AnimatedPath = createAnimatedComponent(Path);

type Stroke = (typeof STROKES)[number];

const PenStroke = ({
  stroke,
  index,
  time,
  clipId,
}: {
  stroke: Stroke;
  index: number;
  time: SharedValue<number>;
  clipId: string;
}) => {
  const ease = Easing.bezierFn(...stroke.easing);
  const { start, end, length } = stroke;

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset:
      length * (1 - ease(strokeProgress(start, end, time.get()))),
  }));

  return (
    <AnimatedPath
      d={stroke.d}
      strokeWidth={stroke.width}
      strokeDasharray={[length, length * 2]}
      clipPath={stroke.clip ? `url(#${clipId}-${index})` : undefined}
      animatedProps={animatedProps}
    />
  );
};

export interface LogoWriteProps {
  tone?: keyof typeof LOGO_TONE;
  /** Width in points; the height follows the glyph. */
  size: number;
  /** once writes the logo and keeps it (splash). loop writes, holds, fades and writes again every 3.4 s (loading). */
  mode?: "once" | "loop";
  /** In once mode, called when the logo is written. With Reduce Motion, after as long as writing takes. */
  onFinish?: () => void;
}

/**
 * The 进 logo writing itself in its six strokes, in stroke order: a pen-width line per stroke,
 * drawn along its centre, uncovers the filled glyph through a mask. With Reduce Motion it is the
 * finished logo.
 */
export const LogoWrite = ({
  tone = "ink",
  size,
  mode = "loop",
  onFinish,
}: LogoWriteProps) => {
  const reduceMotion = useReducedMotion();
  const time = useSharedValue(0);
  const id = `logo-write-${useId().replaceAll(":", "")}`;

  useEffect(() => {
    if (reduceMotion) {
      const written = setTimeout(() => onFinish?.(), TIMING.written * 1000);

      return () => clearTimeout(written);
    }

    const finish = () => onFinish?.();

    time.set(
      mode === "once"
        ? withTiming(
            TIMING.written,
            { duration: TIMING.written * 1000, easing: Easing.linear },
            (finished) => {
              if (finished) {
                scheduleOnRN(finish);
              }
            }
          )
        : withRepeat(
            withTiming(TIMING.cycle, {
              duration: TIMING.cycle * 1000,
              easing: Easing.linear,
            }),
            -1
          )
    );

    return () => cancelAnimation(time);
  }, [mode, onFinish, reduceMotion, time]);

  const fade = useAnimatedStyle(() => ({
    opacity:
      mode === "loop"
        ? 1 - strokeProgress(TIMING.fade.start, TIMING.fade.end, time.get())
        : 1,
  }));

  if (reduceMotion) {
    return <Logo tone={tone} size={size} />;
  }

  return (
    <Animated.View
      style={fade}
      accessible
      accessibilityRole="image"
      accessibilityLabel="jin"
    >
      <Svg width={size} height={size / LOGO.aspectRatio} viewBox={LOGO.viewBox}>
        <Defs>
          {STROKES.map((stroke, index) =>
            stroke.clip ? (
              <ClipPath key={stroke.d} id={`${id}-${index}`}>
                <Rect {...stroke.clip} />
              </ClipPath>
            ) : null
          )}
          <Mask
            id={id}
            maskUnits="userSpaceOnUse"
            x={290}
            y={290}
            width={680}
            height={680}
          >
            <G
              fill="none"
              stroke={color.ground}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {STROKES.map((stroke, index) => (
                <PenStroke
                  key={stroke.d}
                  stroke={stroke}
                  index={index}
                  time={time}
                  clipId={id}
                />
              ))}
            </G>
          </Mask>
        </Defs>
        <G mask={`url(#${id})`}>
          <G transform={LOGO.transform} fill={LOGO_TONE[tone]}>
            <Path d={LOGO.path} />
          </G>
        </G>
      </Svg>
    </Animated.View>
  );
};
