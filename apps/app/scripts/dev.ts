/**
 * `bun run dev` for the app: prepares the web worker assets, then runs the iOS
 * simulator build when Xcode is available, or the web app alone when it is not.
 * Both are served by the same Metro server, so the web app is at http://localhost:8081 either way.
 */
import { $ } from "bun";

const webOnly = process.argv.includes("--web");

await $`bun run assets`.quiet();

const simulatorCheck = webOnly
  ? null
  : await $`xcrun simctl help`.quiet().nothrow();

const hasSimulator = simulatorCheck?.exitCode === 0;

if (!hasSimulator && !webOnly) {
  console.warn(
    "Xcode or its iOS simulator is not installed, so only the web app runs. Install Xcode, then run `bun run dev` again."
  );
}

const command = hasSimulator ? ["expo", "run:ios"] : ["expo", "start", "--web"];

const child = Bun.spawn(["bunx", ...command], {
  stdio: ["inherit", "inherit", "inherit"],
});

process.exit(await child.exited);
