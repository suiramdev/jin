import { describe, expect, test } from "bun:test";

import doop from "./doop-tokens.json" with { type: "json" };
import { fromDoop } from "./from-doop";
import { color, fontSize, hue, radius, space } from "./tokens";

describe("tokens from the Doop export", () => {
  test("reads every token the canvas exports, so none is silently dropped", () => {
    expect(fromDoop(doop.tokens).read).toBe(doop.tokens.length);
  });

  test("keeps colours as the canvas writes them", () => {
    expect(color.accent).toBe("#E5483B");
    expect(color.inkSecondary).toBe("#6E6E73");
    expect(color.scrim).toBe("rgba(0,0,0,0.4)");

    expect(hue.jade).toEqual({
      solid: "#1FA26B",
      edge: "#17814F",
      tint: "#E3F5EC",
    });
  });

  test("turns px into points", () => {
    expect(radius).toEqual({
      tile: 8,
      field: 12,
      button: 16,
      card: 18,
      pill: 999,
    });

    expect(space).toEqual({ 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 });
    expect(fontSize.caption).toBe(12);
    expect(fontSize.largeTitle).toBe(34);
  });

  test("fails on a missing token", () => {
    const withoutAccent = doop.tokens.filter(
      (token) => token.name !== "--color-accent"
    );

    expect(() => fromDoop(withoutAccent)).toThrow(
      "The Doop export has no --color-accent token"
    );
  });

  test("fails on a size that is not in px", () => {
    const inRem = doop.tokens.map((token) =>
      token.name === "--radius-card" ? { ...token, value: "1rem" } : token
    );

    expect(() => fromDoop(inRem)).toThrow("--radius-card is not in px: 1rem");
  });
});
